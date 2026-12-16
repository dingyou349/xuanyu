Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'owned-handoff.ps1')
if (-not (Get-Variable -Name XuanyuPendingHandoffs -Scope Script -ErrorAction SilentlyContinue)) {
    $script:XuanyuPendingHandoffs = [Collections.Generic.List[object]]::new()
}

function Enter-XuanyuLocalLock {
    param([string]$Workspace)
    $key = [IO.Path]::GetFullPath($Workspace).TrimEnd('\', '/').ToUpperInvariant()
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $hash = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($key))).Replace('-', '') }
    finally { $sha.Dispose() }
    $mutex = [Threading.Mutex]::new($false, ('Global\XuanyuLocal-' + $hash))
    try {
        try { $acquired = $mutex.WaitOne([TimeSpan]::FromSeconds(180)) }
        catch [Threading.AbandonedMutexException] { $acquired = $true }
        if (-not $acquired) { throw 'Timed out waiting for another local service operation.' }
        return $mutex
    } catch { $mutex.Dispose(); throw }
}

function Exit-XuanyuLocalLock {
    param([Threading.Mutex]$Mutex)
    try { $Mutex.ReleaseMutex() } finally { $Mutex.Dispose() }
}

function Test-ProcessOwnership {
    param($Record, $Live, [string]$Workspace)
    if (-not $Record -or -not $Live -or -not $Live.CommandLine -or -not $Live.ExecutablePath) { return $false }
    if ([int]$Record.pid -ne [int]$Live.ProcessId) { return $false }
    if (-not [string]::Equals([IO.Path]::GetFullPath($Record.exe), [IO.Path]::GetFullPath($Live.ExecutablePath), [StringComparison]::OrdinalIgnoreCase)) { return $false }
    $difference = [Math]::Abs((([datetime]$Live.CreationDate).ToUniversalTime() - ([datetime]$Record.startedAt).ToUniversalTime()).TotalSeconds)
    # CIM rounds creation time to microseconds; allow that small conversion
    # difference without accepting a different process started within a second.
    if ($difference -gt 0.001) { return $false }
    $root = [IO.Path]::GetFullPath($Workspace).TrimEnd('\', '/')
    $line = [string]$Live.CommandLine
    if ($line.IndexOf($root + '\', [StringComparison]::OrdinalIgnoreCase) -lt 0) { return $false }
    if ($Record.PSObject.Properties['stopEvent'] -and $Record.stopEvent) {
        if ([string]$Record.stopEvent -notmatch '^Global\\XuanyuOwned-[0-9a-f]{32}-stop$' -or
            $line.IndexOf((Join-Path $root 'scripts\run-owned.py'), [StringComparison]::OrdinalIgnoreCase) -lt 0 -or
            $line.IndexOf([string]$Record.stopEvent, [StringComparison]::Ordinal) -lt 0) { return $false }
    }
    $javaOwner = $line.Contains('-Dhorosa.mobile.owner=horosa-mobile') -and ($line.Contains('horosa-core.jar') -or $line.Contains('horosa-mobile-backend'))
    $pythonOwner = $line.IndexOf($root + '\scripts\core-runner.py', [StringComparison]::OrdinalIgnoreCase) -ge 0
    $webOwner = $line.IndexOf($root + '\web\node_modules\vite\bin\vite.js', [StringComparison]::OrdinalIgnoreCase) -ge 0
    # Match the complete argument so similarly named scripts cannot be claimed.
    $cloudEntry = [regex]::Escape($root + '\backend\cloud-go\dist\xuanyu-cloud.exe')
    $cloudOwner = [regex]::IsMatch($line, '(?i)(?:^|[\s"])' + $cloudEntry + '(?=$|[\s"])')
    return ($javaOwner -or $pythonOwner -or $webOwner -or $cloudOwner)
}

function Get-XuanyuStatePath {
    param([string]$Workspace)
    return Join-Path $Workspace '.data\owned-processes.json'
}

function Save-XuanyuProcessState {
    param([string]$Workspace, [object[]]$Records)
    $state = @{workspace=[IO.Path]::GetFullPath($Workspace); processes=@($Records)}
    $destination = Get-XuanyuStatePath $Workspace
    $temporary = Join-Path ([IO.Path]::GetDirectoryName($destination)) ('owned-processes-' + [guid]::NewGuid().ToString('N') + '.tmp')
    $created = $false
    try {
        $file = [IO.File]::Open($temporary, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
        $file.Dispose()
        $created = $true
        $state | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $temporary -Encoding utf8
        if (Test-Path -LiteralPath $destination) { [IO.File]::Replace($temporary, $destination, [NullString]::Value) }
        else { [IO.File]::Move($temporary, $destination) }
        $created = $false
    } finally {
        if ($created) { Remove-Item -LiteralPath $temporary -ErrorAction SilentlyContinue }
    }
}

function Remove-XuanyuEndpointManifest {
    param([string]$Workspace, [string]$Service, [string]$InstanceId)
    $path = Get-XuanyuEndpointFilePath $Workspace $Service
    if (-not (Test-Path -LiteralPath $path)) { return }
    try {
        $parsed = Get-Content -LiteralPath $path -Raw -ErrorAction Stop | ConvertFrom-Json
        if ($InstanceId -and $parsed.instanceId -ne $InstanceId) { return }
        Remove-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue
    } catch { }
}

function Get-XuanyuProcessRecords {
    param([string]$Workspace)
    $statePath = Get-XuanyuStatePath $Workspace
    if (-not (Test-Path -LiteralPath $statePath)) { return @() }
    $state = Get-Content -Raw -LiteralPath $statePath | ConvertFrom-Json
    if (-not [string]::Equals([IO.Path]::GetFullPath($Workspace), [IO.Path]::GetFullPath($state.workspace), [StringComparison]::OrdinalIgnoreCase)) {
        throw 'Saved process state belongs to another workspace'
    }
    return @($state.processes)
}

function Stop-XuanyuOwnedProcesses {
    param([string]$Workspace)
    $records = @(Get-XuanyuProcessRecords $Workspace)
    $retained = @()
    foreach ($record in $records) {
        $process = Get-Process -Id ([int]$record.pid) -ErrorAction SilentlyContinue
        if (-not $process) { continue }
        try {
            # Hold the original handle across verification and termination so
            # an exited process ID cannot be reused for an unrelated process.
            $null = $process.Handle
            $live = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + [int]$record.pid) -ErrorAction SilentlyContinue
            if ($live -and (Test-ProcessOwnership $record $live $Workspace)) {
                $process.Refresh()
                if (-not $process.HasExited) {
                    if ($record.PSObject.Properties['stopEvent'] -and $record.stopEvent) {
                        Stop-XuanyuSupervisor $process ([string]$record.stopEvent)
                    } else {
                        $process.Kill()
                        if (-not $process.WaitForExit(5000)) { throw 'Process did not exit within five seconds' }
                    }
                }
                if ($record.PSObject.Properties['port'] -and [int]$record.port -gt 0) {
                    Wait-XuanyuPortsReleased @([int]$record.port)
                }
                Write-Host ('Stopped ' + $record.name)
                continue
            }
            $retained += $record
            Write-Warning ('Refused to stop process ' + $record.pid + ': ownership or creation time changed')
        } finally { $process.Dispose() }
    }
    if ($records.Count -gt 0) { Save-XuanyuProcessState $Workspace $retained }
}

function Complete-XuanyuLocalHandoffs {
    foreach ($handoff in $script:XuanyuPendingHandoffs) { Complete-XuanyuHandoff $handoff }
}

function Close-XuanyuLocalHandoffs {
    foreach ($handoff in $script:XuanyuPendingHandoffs) { Close-XuanyuHandoff $handoff }
    $script:XuanyuPendingHandoffs.Clear()
}

function ConvertTo-WindowsProcessArgument {
    param([string]$Value)
    if ($Value.Length -gt 0 -and $Value -notmatch '[\s"]') { return $Value }
    $escaped = [regex]::Replace($Value, '(\\*)"', '$1$1\"')
    $escaped = [regex]::Replace($escaped, '(\\+)$', '$1$1')
    return '"' + $escaped + '"'
}

function Start-XuanyuOwnedProcess {
    param([string]$Workspace, [string]$Name, [string]$Executable, [string[]]$Arguments, [string]$WorkingDirectory, [hashtable]$Environment=@{}, [string]$Supervisor='', [int]$Port=0)
    $logs = Join-Path $Workspace '.data\logs'
    New-Item -ItemType Directory -Force -Path $logs | Out-Null
    $launchExecutable = $Executable
    $launchArguments = @($Arguments)
    $handoff = $null
    if ($Supervisor) {
        $runner = Join-Path $Workspace 'scripts\run-owned.py'
        if (-not (Test-Path -LiteralPath $runner -PathType Leaf)) { throw 'Owned-process supervisor is missing' }
        if (-not (Test-Path -LiteralPath $Executable -PathType Leaf)) { throw 'Service executable is missing' }
    }
    $privateNames = @('XUANYU_CORE_SIGNATURE_KEY', 'XUANYU_ADMIN_PASSWORD', 'XUANYU_AI_API_KEY', 'XUANYU_AI_BASE_URL', 'XUANYU_AI_MODEL', 'XUANYU_AI_PROVIDER_LABEL', 'XUANYU_AI_ALLOW_LOOPBACK_HTTP', 'XUANYU_AI_ALLOWED_HTTP_BASE_URL', 'XUANYU_AI_TOKEN_LIMIT_FIELD', 'XUANYU_AI_HISTORY_JDBC_URL', 'XUANYU_AI_HISTORY_USERNAME', 'XUANYU_AI_HISTORY_PASSWORD', 'XUANYU_AI_DATABASE_URL', 'XUANYU_AI_DATABASE_USER', 'XUANYU_AI_DATABASE_PASSWORD', 'XUANYU_AI_DATABASE_CA_FILE', 'XUANYU_JWT_SECRET', 'XUANYU_AI_INTERNAL_PORT', 'XUANYU_AI_INTERNAL_SECRET', 'XUANYU_AI_POLICY_HMAC_SECRET')
    if ($Name -notin @('api', 'api-node') -and @($privateNames | Where-Object { $Environment.ContainsKey($_) }).Count -gt 0) {
        throw 'Private API environment overrides are allowed only for the API child'
    }
    if ($Supervisor) {
        $handoff = New-XuanyuHandoff
        $launchExecutable = $Supervisor
        $launchArguments = @('-u', $runner) + @(Get-XuanyuHandoffArguments $handoff) + @('--', $Executable) + $launchArguments
    }
    $quotedArguments = @($launchArguments | ForEach-Object { ConvertTo-WindowsProcessArgument $_ })
    $parentValues = @{}
    $environmentNames = @($privateNames) + @($Environment.Keys) | Select-Object -Unique
    foreach ($environmentName in $environmentNames) { $parentValues[$environmentName] = [System.Environment]::GetEnvironmentVariable($environmentName, 'Process') }
    try {
        # Start-Process on Windows PowerShell inherits the caller environment.
        # Scope overrides to this launch and strip ambient secrets from every
        # child unless the API explicitly receives its private configuration.
        foreach ($environmentName in $privateNames) { Remove-Item -LiteralPath ('Env:' + $environmentName) -ErrorAction SilentlyContinue }
        foreach ($environmentName in $Environment.Keys) {
            if ($null -eq $Environment[$environmentName]) { Remove-Item -LiteralPath ('Env:' + $environmentName) -ErrorAction SilentlyContinue }
            else { [System.Environment]::SetEnvironmentVariable($environmentName, $Environment[$environmentName], 'Process') }
        }
        $process = Start-Process -FilePath $launchExecutable -ArgumentList $quotedArguments -WorkingDirectory $WorkingDirectory -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logs ($Name + '.out.log')) -RedirectStandardError (Join-Path $logs ($Name + '.err.log'))
    } catch {
        Close-XuanyuHandoff $handoff
        throw
    } finally {
        foreach ($environmentName in $environmentNames) {
            if ($null -eq $parentValues[$environmentName]) { Remove-Item -LiteralPath ('Env:' + $environmentName) -ErrorAction SilentlyContinue }
            else { [System.Environment]::SetEnvironmentVariable($environmentName, $parentValues[$environmentName], 'Process') }
        }
    }
    try {
        # Hold a process handle before persisting ownership. If state cannot be
        # saved, stop only this exact child; never leave it unrecorded.
        $null = $process.Handle
        $process.Refresh()
        $record = [pscustomobject]@{name=$Name; pid=$process.Id; exe=[IO.Path]::GetFullPath($launchExecutable); startedAt=$process.StartTime.ToUniversalTime().ToString('o')}
        if ($handoff) { $record | Add-Member -NotePropertyName stopEvent -NotePropertyValue $handoff.stopName }
        if ($Port -gt 0) { $record | Add-Member -NotePropertyName port -NotePropertyValue $Port }
        $records = @(Get-XuanyuProcessRecords $Workspace) + @($record)
        Save-XuanyuProcessState $Workspace $records
        if ($handoff) { $script:XuanyuPendingHandoffs.Add($handoff); $handoff = $null }
        return $record
    } catch {
        $failure = $_
        try {
            $process.Refresh()
            if (-not $process.HasExited) { $process.Kill() }
            if (-not $process.WaitForExit(5000)) { Write-Warning ('Could not stop newly launched process ' + $process.Id) }
        } catch { Write-Warning ('Could not stop newly launched process ' + $process.Id + ': ' + $_.Exception.Message) }
        throw $failure
    } finally { $process.Dispose(); Close-XuanyuHandoff $handoff }
}

function Wait-XuanyuHttp {
    param([string]$Url, [int]$TimeoutSeconds=90)
    $deadline = [datetime]::UtcNow.AddSeconds($TimeoutSeconds)
    do {
        try {
            $response = Invoke-WebRequest -Uri $Url -TimeoutSec 2 -UseBasicParsing
            if ($response.StatusCode -eq 200) { return }
        } catch { }
        Start-Sleep -Milliseconds 300
    } while ([datetime]::UtcNow -lt $deadline)
    throw ('Service did not become ready: ' + $Url + '. Check .data/logs/')
}

function Test-XuanyuLoopbackPortFree {
    param([int]$Port)
    if ($Port -lt 1 -or $Port -gt 65535) { return $false }
    foreach ($entry in @(
        @{ Family = [Net.Sockets.AddressFamily]::InterNetwork; Addr = [Net.IPAddress]::Loopback },
        @{ Family = [Net.Sockets.AddressFamily]::InterNetworkV6; Addr = [Net.IPAddress]::IPv6Loopback }
    )) {
        $probe = [Net.Sockets.Socket]::new($entry.Family, [Net.Sockets.SocketType]::Stream, [Net.Sockets.ProtocolType]::Tcp)
        try {
            $probe.ExclusiveAddressUse = $true
            if ($entry.Family -eq [Net.Sockets.AddressFamily]::InterNetworkV6) {
                $probe.SetSocketOption([Net.Sockets.SocketOptionLevel]::IPv6, [Net.Sockets.SocketOptionName]::IPv6Only, $true)
            }
            $probe.Bind([Net.IPEndPoint]::new($entry.Addr, $Port))
        } catch [Net.Sockets.SocketException] {
            if ($entry.Family -eq [Net.Sockets.AddressFamily]::InterNetworkV6 -and $_.Exception.SocketErrorCode -in @(
                [Net.Sockets.SocketError]::AddressFamilyNotSupported,
                [Net.Sockets.SocketError]::AddressNotAvailable
            )) { continue }
            return $false
        } finally {
            $probe.Dispose()
        }
    }
    return $true
}

function Test-XuanyuHttpHealth {
    param([string]$Url, [string]$Service = 'xuanyu-cloud')
    try {
        $resp = Invoke-WebRequest -Uri $Url -TimeoutSec 2 -UseBasicParsing
        if ($resp.StatusCode -ne 200) { return $false }
        $data = $resp.Content | ConvertFrom-Json
        if ($Service -eq 'xuanyu-cloud') { return ($data.status -eq 'UP' -and $data.apiVersion -eq 'v1') -or ($data.status -eq 'ok') }
        return $true
    } catch {
        return $false
    }
}

function Resolve-XuanyuLoopbackPort {
    param(
        [int]$PreferredPort,
        [bool]$Fallback = $true,
        [int]$Range = 20,
        [bool]$AllowEphemeral = $true,
        [int[]]$ExcludePorts = @()
    )
    if ($PreferredPort -lt 1 -or $PreferredPort -gt 65535) { throw ('Invalid preferred port: ' + $PreferredPort) }
    $excluded = [Collections.Generic.HashSet[int]]::new()
    foreach ($p in $ExcludePorts) { if ($p -gt 0) { $null = $excluded.Add($p) } }
    if (-not $excluded.Contains($PreferredPort) -and (Test-XuanyuLoopbackPortFree $PreferredPort)) {
        return $PreferredPort
    }
    if (-not $Fallback) { throw ('Port ' + $PreferredPort + ' is occupied and fallback is disabled.') }
    $maxPort = [Math]::Min(65535, $PreferredPort + [Math]::Max(0, $Range))
    for ($candidate = $PreferredPort + 1; $candidate -le $maxPort; $candidate++) {
        if (-not $excluded.Contains($candidate) -and (Test-XuanyuLoopbackPortFree $candidate)) {
            return $candidate
        }
    }
    if ($AllowEphemeral) {
        for ($i = 0; $i -lt 5; $i++) {
            $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
            $listener.ExclusiveAddressUse = $true
            try {
                $listener.Start()
                $eph = ([Net.IPEndPoint]$listener.LocalEndpoint).Port
            } finally {
                $listener.Stop()
            }
            if (-not $excluded.Contains($eph) -and (Test-XuanyuLoopbackPortFree $eph)) {
                return $eph
            }
        }
    }
    throw ('Unable to locate an available loopback port near ' + $PreferredPort)
}

function Write-XuanyuEndpointManifest {
    param(
        [string]$Workspace,
        [string]$Service,
        [int]$PreferredPort,
        [int]$Port,
        [int]$OwnerPid,
        [string]$InstanceId = ''
    )
    if (-not $InstanceId) { $InstanceId = [guid]::NewGuid().ToString() }
    $dir = Join-Path $Workspace '.data\runtime\endpoints'
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $destination = Join-Path $dir ($Service + '.json')
    $temporary = Join-Path $dir ('.' + $Service + '.' + [guid]::NewGuid().ToString('N') + '.tmp')
    $manifest = @{
        schema = 1
        service = $Service
        instanceId = $InstanceId
        pid = $OwnerPid
        startedAt = [datetime]::UtcNow.ToString('o')
        workspace = [IO.Path]::GetFullPath($Workspace)
        bindAddress = '127.0.0.1'
        preferredPort = $PreferredPort
        port = $Port
        origin = ('http://127.0.0.1:' + $Port)
        drifted = ($Port -ne $PreferredPort)
    }
    $created = $false
    try {
        $file = [IO.File]::Open($temporary, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
        $file.Dispose()
        $created = $true
        ($manifest | ConvertTo-Json -Depth 4) | Set-Content -LiteralPath $temporary -Encoding utf8
        if (Test-Path -LiteralPath $destination) { [IO.File]::Replace($temporary, $destination, [NullString]::Value) }
        else { [IO.File]::Move($temporary, $destination) }
        $created = $false
        return $InstanceId
    } finally {
        if ($created) { Remove-Item -LiteralPath $temporary -ErrorAction SilentlyContinue }
    }
}

function Remove-XuanyuEndpointManifest {
    param([string]$Workspace, [string]$Service, [string]$InstanceId)
    $path = Get-XuanyuEndpointFilePath $Workspace $Service
    if (-not (Test-Path -LiteralPath $path)) { return }
    try {
        $parsed = Get-Content -LiteralPath $path -Raw -ErrorAction Stop | ConvertFrom-Json
        if ($InstanceId -and $parsed.instanceId -ne $InstanceId) { return }
        Remove-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue
    } catch { }
}
