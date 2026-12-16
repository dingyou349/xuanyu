Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'local-processes.ps1')

function Get-XuanyuStatePath {
    param([string]$Workspace)
    return Join-Path $Workspace '.data\owned-backend-gateway.json'
}

function Test-ProcessOwnership {
    param($Record, $Live, [string]$Workspace)
    if (-not $Record -or -not $Live -or -not $Live.CommandLine -or -not $Live.ExecutablePath) { return $false }
    if ($Record.name -ne 'backend-gateway' -or [int]$Record.pid -ne [int]$Live.ProcessId) { return $false }
    if (-not [string]::Equals([IO.Path]::GetFullPath($Record.exe), [IO.Path]::GetFullPath($Live.ExecutablePath), [StringComparison]::OrdinalIgnoreCase)) { return $false }
    $difference = [Math]::Abs((([datetime]$Live.CreationDate).ToUniversalTime() - ([datetime]$Record.startedAt).ToUniversalTime()).TotalSeconds)
    if ($difference -gt 0.001 -or -not $Record.PSObject.Properties['stopEvent'] -or
        [string]$Record.stopEvent -notmatch '^Global\\XuanyuOwned-[0-9a-f]{32}-stop$') { return $false }
    $root = [IO.Path]::GetFullPath($Workspace)
    $line = [string]$Live.CommandLine
    return $line.IndexOf((Join-Path $root 'scripts\run-owned.py'), [StringComparison]::OrdinalIgnoreCase) -ge 0 -and
        $line.IndexOf((Join-Path $root 'backend\gateway\main.mjs'), [StringComparison]::OrdinalIgnoreCase) -ge 0 -and
        $line.IndexOf([string]$Record.stopEvent, [StringComparison]::Ordinal) -ge 0
}

function Confirm-XuanyuGatewayListener {
    param($Record, [string]$Executable, [string]$Entry, [int]$Port)
    $listeners = @(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
    foreach ($listener in $listeners) {
        if ($listener.LocalAddress -ne '127.0.0.1') { continue }
        $live = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + [int]$listener.OwningProcess) -ErrorAction SilentlyContinue
        if ($live -and [int]$live.ParentProcessId -eq [int]$Record.pid -and $live.ExecutablePath -and $live.CommandLine -and
            [string]::Equals([IO.Path]::GetFullPath($live.ExecutablePath), [IO.Path]::GetFullPath($Executable), [StringComparison]::OrdinalIgnoreCase) -and
            $live.CommandLine.IndexOf($Entry, [StringComparison]::OrdinalIgnoreCase) -ge 0) { return }
    }
    throw 'The gateway listener is not the launched child; refusing handoff.'
}
