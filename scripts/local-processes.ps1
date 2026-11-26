Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'owned-handoff.ps1')
if (-not (Get-Variable -Name HorosaPendingHandoffs -Scope Script -ErrorAction SilentlyContinue)) {
    $script:HorosaPendingHandoffs = [Collections.Generic.List[object]]::new()
}

function Enter-HorosaLocalLock {
    param([string]$Workspace)
    $key = [IO.Path]::GetFullPath($Workspace).TrimEnd('\', '/').ToUpperInvariant()
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $hash = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($key))).Replace('-', '') }
    finally { $sha.Dispose() }
    $mutex = [Threading.Mutex]::new($false, ('Global\HorosaLocal-' + $hash))
    try {
        try { $acquired = $mutex.WaitOne([TimeSpan]::FromSeconds(180)) }
        catch [Threading.AbandonedMutexException] { $acquired = $true }
        if (-not $acquired) { throw 'Timed out waiting for another local service operation.' }
        return $mutex
    } catch { $mutex.Dispose(); throw }
}

function Exit-HorosaLocalLock {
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
        if ([string]$Record.stopEvent -notmatch '^Global\\HorosaOwned-[0-9a-f]{32}-stop$' -or
            $line.IndexOf((Join-Path $root 'scripts\run-owned.py'), [StringComparison]::OrdinalIgnoreCase) -lt 0 -or
            $line.IndexOf([string]$Record.stopEvent, [StringComparison]::Ordinal) -lt 0) { return $false }
    }
    $javaOwner = $line.Contains('-Dhorosa.mobile.owner=horosa-mobile') -and ($line.Contains('horosa-core.jar') -or $line.Contains('horosa-mobile-backend'))
    $pythonOwner = $line.IndexOf($root + '\scripts\core-runner.py', [StringComparison]::OrdinalIgnoreCase) -ge 0
    $webOwner = $line.IndexOf($root + '\web\node_modules\vite\bin\vite.js', [StringComparison]::OrdinalIgnoreCase) -ge 0
    # Match the complete argument so similarly named scripts cannot be claimed.
    $nodeEntry = [regex]::Escape($root + '\backend\cloud-node\dist\main.js')
    $nodeOwner = [regex]::IsMatch($line, '(?i)(?:^|[\s"])' + $nodeEntry + '(?=$|[\s"])')
    return ($javaOwner -or $pythonOwner -or $webOwner -or $nodeOwner)
}

function Get-HorosaStatePath {
    param([string]$Workspace)
    return Join-Path $Workspace '.data\owned-processes.json'
}

function Save-HorosaProcessState {
    param([string]$Workspace, [object[]]$Records)
    $state = @{workspace=[IO.Path]::GetFullPath($Workspace); processes=@($Records)}
    $destination = Get-HorosaStatePath $Workspace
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

function Get-HorosaProcessRecords {
    param([string]$Workspace)
    $statePath = Get-HorosaStatePath $Workspace
    if (-not (Test-Path -LiteralPath $statePath)) { return @() }
    $state = Get-Content -Raw -LiteralPath $statePath | ConvertFrom-Json
    if (-not [string]::Equals([IO.Path]::GetFullPath($Workspace), [IO.Path]::GetFullPath($state.workspace), [StringComparison]::OrdinalIgnoreCase)) {
        throw 'Saved process state belongs to another workspace'
    }
    return @($state.processes)
}

function Stop-HorosaOwnedProcesses {
    param([string]$Workspace)
    $records = @(Get-HorosaProcessRecords $Workspace)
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
                        Stop-HorosaSupervisor $process ([string]$record.stopEvent)
                    } else {
                        $process.Kill()
                        if (-not $process.WaitForExit(5000)) { throw 'Process did not exit within five seconds' }
                    }
                }
                if ($record.PSObject.Properties['port'] -and [int]$record.port -gt 0) {
                    Wait-HorosaPortsReleased @([int]$record.port)
                }
                Write-Host ('Stopped ' + $record.name)
                continue
            }
            $retained += $record
            Write-Warning ('Refused to stop process ' + $record.pid + ': ownership or creation time changed')
        } finally { $process.Dispose() }
    }
    if ($records.Count -gt 0) { Save-HorosaProcessState $Workspace $retained }
}

function Complete-HorosaLocalHandoffs {
    foreach ($handoff in $script:HorosaPendingHandoffs) { Complete-HorosaHandoff $handoff }
}

function Close-HorosaLocalHandoffs {
    foreach ($handoff in $script:HorosaPendingHandoffs) { Close-HorosaHandoff $handoff }
    $script:HorosaPendingHandoffs.Clear()
}

function ConvertTo-WindowsProcessArgument {
    param([string]$Value)
    if ($Value.Length -gt 0 -and $Value -notmatch '[\s"]') { return $Value }
    $escaped = [regex]::Replace($Value, '(\\*)"', '$1$1\"')
    $escaped = [regex]::Replace($escaped, '(\\+)$', '$1$1')
    return '"' + $escaped + '"'
}

function Start-HorosaOwnedProcess {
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
    $privateNames = @('HOROSA_CORE_SIGNATURE_KEY', 'HOROSA_ADMIN_PASSWORD', 'HOROSA_AI_API_KEY', 'HOROSA_AI_BASE_URL', 'HOROSA_AI_MODEL', 'HOROSA_AI_PROVIDER_LABEL', 'HOROSA_AI_ALLOW_LOOPBACK_HTTP', 'HOROSA_AI_ALLOWED_HTTP_BASE_URL', 'HOROSA_AI_TOKEN_LIMIT_FIELD', 'HOROSA_AI_HISTORY_JDBC_URL', 'HOROSA_AI_HISTORY_USERNAME', 'HOROSA_AI_HISTORY_PASSWORD', 'HOROSA_AI_DATABASE_URL', 'HOROSA_AI_DATABASE_USER', 'HOROSA_AI_DATABASE_PASSWORD', 'HOROSA_AI_DATABASE_CA_FILE', 'HOROSA_JWT_SECRET', 'HOROSA_AI_INTERNAL_PORT', 'HOROSA_AI_INTERNAL_SECRET', 'HOROSA_AI_POLICY_HMAC_SECRET')
    if ($Name -notin @('api', 'api-node') -and @($privateNames | Where-Object { $Environment.ContainsKey($_) }).Count -gt 0) {
        throw 'Private API environment overrides are allowed only for the API child'
    }
    if ($Supervisor) {
        $handoff = New-HorosaHandoff
        $launchExecutable = $Supervisor
        $launchArguments = @('-u', $runner) + @(Get-HorosaHandoffArguments $handoff) + @('--', $Executable) + $launchArguments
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
        Close-HorosaHandoff $handoff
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
        $records = @(Get-HorosaProcessRecords $Workspace) + @($record)
        Save-HorosaProcessState $Workspace $records
        if ($handoff) { $script:HorosaPendingHandoffs.Add($handoff); $handoff = $null }
        return $record
    } catch {
        $failure = $_
        try {
            $process.Refresh()
            if (-not $process.HasExited) { $process.Kill() }
            if (-not $process.WaitForExit(5000)) { Write-Warning ('Could not stop newly launched process ' + $process.Id) }
        } catch { Write-Warning ('Could not stop newly launched process ' + $process.Id + ': ' + $_.Exception.Message) }
        throw $failure
    } finally { $process.Dispose(); Close-HorosaHandoff $handoff }
}

function Wait-HorosaHttp {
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
