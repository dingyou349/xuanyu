Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'owned-handoff.ps1')

function Invoke-XuanyuRustLocked {
    param([string]$Workspace, [int]$Port, [scriptblock]$Action)
    $key = ([IO.Path]::GetFullPath($Workspace).TrimEnd('\', '/') + '|' + $Port).ToUpperInvariant()
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $hash = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($key))).Replace('-', '') }
    finally { $sha.Dispose() }
    $mutex = [Threading.Mutex]::new($false, ('Global\XuanyuRust-' + $hash))
    $acquired = $false
    try {
        try { $acquired = $mutex.WaitOne([TimeSpan]::FromSeconds(120)) }
        catch [Threading.AbandonedMutexException] { $acquired = $true }
        if (-not $acquired) { throw 'Timed out waiting for the Rust service ownership lock.' }
        & $Action
    } finally {
        if ($acquired) { $mutex.ReleaseMutex() }
        $mutex.Dispose()
    }
}

function Get-XuanyuRustRecordPath {
    param([string]$Workspace, [int]$Port)
    Join-Path (Join-Path $Workspace '.data') ("rust-service-$Port.process.json")
}

function Read-XuanyuRustRecord {
    param([string]$Workspace, [int]$Port, [string]$Executable)
    $path = Get-XuanyuRustRecordPath $Workspace $Port
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { return $null }
    $record = Get-Content -LiteralPath $path -Raw | ConvertFrom-Json
    if ($record.version -notin @(1,2) -or [int]$record.port -ne $Port -or [int]$record.pid -le 0 -or
        -not [string]::Equals([IO.Path]::GetFullPath($record.workspace), [IO.Path]::GetFullPath($Workspace), [StringComparison]::OrdinalIgnoreCase) -or
        [string]::IsNullOrWhiteSpace([string]$record.dataDirectory)) {
        throw 'Rust service record does not belong to this workspace, executable, data directory and port.'
    }
    $serviceExe = if ($record.version -eq 1) { $record.exe } else { $record.serviceExe }
    if (-not [string]::Equals([IO.Path]::GetFullPath($serviceExe), [IO.Path]::GetFullPath($Executable), [StringComparison]::OrdinalIgnoreCase)) {
        throw 'Rust service record does not match the expected executable.'
    }
    if ($record.version -eq 2 -and [string]$record.stopEvent -notmatch '^Global\\XuanyuOwned-[0-9a-f]{32}-stop$') {
        throw 'Rust service record has an invalid supervisor signal.'
    }
    $null = ([datetime]$record.startedAt).ToUniversalTime()
    return $record
}

function Test-XuanyuRustIdentity {
    param($Record, [Diagnostics.Process]$Process)
    # Opening the process handle prevents a terminated process ID from being
    # recycled while its identity is checked and the same process is stopped.
    $null = $Process.Handle
    $Process.Refresh()
    if ($Process.HasExited) { return $false }
    if (-not [string]::Equals([IO.Path]::GetFullPath($Record.exe), [IO.Path]::GetFullPath($Process.Path), [StringComparison]::OrdinalIgnoreCase) -or
        $Process.StartTime.ToUniversalTime().Ticks -ne ([datetime]$Record.startedAt).ToUniversalTime().Ticks) { return $false }
    if ($Record.version -eq 2) {
        $live = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + [int]$Record.pid) -ErrorAction SilentlyContinue
        if (-not $live -or -not $live.CommandLine) { return $false }
        $line = [string]$live.CommandLine
        if ($line.IndexOf((Join-Path $PSScriptRoot 'run-owned.py'), [StringComparison]::OrdinalIgnoreCase) -lt 0 -or
            $line.IndexOf([string]$Record.serviceExe, [StringComparison]::OrdinalIgnoreCase) -lt 0 -or
            $line.IndexOf([string]$Record.stopEvent, [StringComparison]::Ordinal) -lt 0) { return $false }
    }
    return $true
}

function Get-XuanyuRustListenerProcessId {
    param([Diagnostics.Process]$Supervisor, [string]$Executable, [int]$Port)
    $null = $Supervisor.Handle
    $Supervisor.Refresh()
    if ($Supervisor.HasExited) { throw 'Rust supervisor exited before listener verification.' }
    $listeners = @(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
    foreach ($listener in $listeners) {
        $child = Get-Process -Id ([int]$listener.OwningProcess) -ErrorAction SilentlyContinue
        if (-not $child) { continue }
        try {
            $null = $child.Handle
            $child.Refresh()
            if ($child.HasExited -or -not [string]::Equals([IO.Path]::GetFullPath($child.Path), [IO.Path]::GetFullPath($Executable), [StringComparison]::OrdinalIgnoreCase)) { continue }
            $live = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + [int]$child.Id) -ErrorAction SilentlyContinue
            if ($live -and [int]$live.ParentProcessId -eq $Supervisor.Id) { return $child.Id }
        } finally { $child.Dispose() }
    }
    throw 'The ready listener does not belong to the launched Rust service.'
}

function Save-XuanyuRustRecord {
    param([string]$Workspace, [int]$Port, $Record)
    $path = Get-XuanyuRustRecordPath $Workspace $Port
    $temporary = Join-Path ([IO.Path]::GetDirectoryName($path)) ('rust-owner-' + [guid]::NewGuid().ToString('N') + '.tmp')
    $file = $null
    $created = $false
    try {
        $file = [IO.File]::Open($temporary, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
        $created = $true
        $bytes = [Text.UTF8Encoding]::new($false).GetBytes(($Record | ConvertTo-Json -Compress))
        $file.Write($bytes, 0, $bytes.Length)
        $file.Flush($true)
        $file.Dispose(); $file = $null
        [IO.File]::Move($temporary, $path)
        $created = $false
    } catch {
        if ($file) { $file.Dispose(); $file = $null }
        if ($created) { Remove-Item -LiteralPath $temporary -ErrorAction SilentlyContinue }
        throw
    } finally {
        if ($file) { $file.Dispose() }
    }
}

function Stop-XuanyuRustRecord {
    param($Record, [string]$Workspace, [int]$Port)
    $path = Get-XuanyuRustRecordPath $Workspace $Port
    $process = Get-Process -Id ([int]$Record.pid) -ErrorAction SilentlyContinue
    if (-not $process) { Remove-Item -LiteralPath $path; return }
    try {
        if (-not (Test-XuanyuRustIdentity $Record $process)) {
            throw 'Rust service record no longer matches its process; nothing was stopped.'
        }
        if ($Record.version -eq 2) { Stop-XuanyuSupervisor $process ([string]$Record.stopEvent) }
        else {
            $process.Kill()
            if (-not $process.WaitForExit(5000)) { throw 'Rust service did not stop; its record was retained.' }
        }
        Wait-XuanyuPortsReleased @($Port)
        Remove-Item -LiteralPath $path
    } finally { $process.Dispose() }
}

function Start-XuanyuRustManaged {
    param([string]$Workspace, [string]$DataDirectory, [int]$Port, [string]$Executable,
          [string[]]$Arguments = @(), [Parameter(Mandatory=$true)][scriptblock]$WaitReady,
          [string]$Supervisor = '')
    $Workspace = [IO.Path]::GetFullPath($Workspace)
    $DataDirectory = [IO.Path]::GetFullPath($DataDirectory)
    $Executable = [IO.Path]::GetFullPath($Executable)
    if (-not $Supervisor) { $Supervisor = (Get-Command python -ErrorAction Stop).Source }
    $Supervisor = [IO.Path]::GetFullPath($Supervisor)
    $runner = Join-Path $PSScriptRoot 'run-owned.py'
    if (-not (Test-Path -LiteralPath $Supervisor -PathType Leaf) -or -not (Test-Path -LiteralPath $runner -PathType Leaf)) {
        throw 'Python and scripts/run-owned.py are required to supervise the Rust service.'
    }
    New-Item -ItemType Directory -Path $DataDirectory -Force | Out-Null
    New-Item -ItemType Directory -Path (Join-Path $Workspace '.data') -Force | Out-Null
    Invoke-XuanyuRustLocked $Workspace $Port {
        $path = Get-XuanyuRustRecordPath $Workspace $Port
        $old = Read-XuanyuRustRecord $Workspace $Port $Executable
        if ($old) { Stop-XuanyuRustRecord $old $Workspace $Port }
        Wait-XuanyuPortsReleased @($Port) -TimeoutSeconds 0
        $logs = Join-Path $Workspace '.data\logs'
        New-Item -ItemType Directory -Path $logs -Force | Out-Null
        $output = Join-Path $logs "rust-service-$Port.out.log"
        $errorLog = Join-Path $logs "rust-service-$Port.err.log"
        $process = $null
        $saved = $false
        $handoff = New-XuanyuHandoff
        try {
            . (Join-Path $PSScriptRoot 'local-processes.ps1')
            $launchArguments = @('-u', $runner) + @(Get-XuanyuHandoffArguments $handoff) + @('--', $Executable) + $Arguments
            $launch = @{FilePath=$Supervisor; WorkingDirectory=$Workspace; WindowStyle='Hidden'; PassThru=$true;
                        RedirectStandardOutput=$output; RedirectStandardError=$errorLog}
            $launch.ArgumentList = @($launchArguments | ForEach-Object { ConvertTo-WindowsProcessArgument $_ })
            $process = Start-Process @launch
            $null = $process.Handle
            $record = [pscustomobject]@{version=2; workspace=$Workspace; dataDirectory=$DataDirectory; port=$Port;
                                        pid=$process.Id; exe=$Supervisor; serviceExe=$Executable; stopEvent=$handoff.stopName;
                                        startedAt=$process.StartTime.ToUniversalTime().ToString('o'); errorLog=$errorLog}
            Save-XuanyuRustRecord $Workspace $Port $record
            $saved = $true
            & $WaitReady $process
            Complete-XuanyuHandoff $handoff
            return $record
        } catch {
            $failure = $_
            $stopped = $false
            if ($process) {
                try {
                    $process.Refresh()
                    if (-not $process.HasExited) { $null = $handoff.stop.Set() }
                    $stopped = $process.WaitForExit(5000)
                    if (-not $stopped) {
                        $process.Kill()
                        $stopped = $process.WaitForExit(5000)
                        if (-not $stopped) { Write-Warning "Could not stop failed Rust supervisor PID $($process.Id); retain its record." }
                    }
                } catch { Write-Warning "Could not stop failed Rust child PID $($process.Id): $($_.Exception.Message)" }
            }
            if ($saved -and $stopped) { Remove-Item -LiteralPath $path -ErrorAction Stop }
            throw "$($failure.Exception.Message) Check $errorLog"
        } finally {
            if ($process) { $process.Dispose() }
            Close-XuanyuHandoff $handoff
        }
    }
}

function Stop-XuanyuRustManaged {
    param([string]$Workspace, [string]$DataDirectory, [int]$Port, [string]$Executable)
    $Workspace = [IO.Path]::GetFullPath($Workspace)
    $DataDirectory = [IO.Path]::GetFullPath($DataDirectory)
    $Executable = [IO.Path]::GetFullPath($Executable)
    Invoke-XuanyuRustLocked $Workspace $Port {
        $record = Read-XuanyuRustRecord $Workspace $Port $Executable
        if (-not $record) { return }
        if (-not [string]::Equals([IO.Path]::GetFullPath($record.dataDirectory), $DataDirectory, [StringComparison]::OrdinalIgnoreCase)) {
            throw 'The recorded Rust service uses another data directory; nothing was stopped.'
        }
        Stop-XuanyuRustRecord $record $Workspace $Port
    }
}
