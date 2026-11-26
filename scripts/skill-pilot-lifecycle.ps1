Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'local-processes.ps1')

function Get-HorosaStatePath {
    param([string]$Workspace)
    return Join-Path $Workspace ('.data\owned-skill-pilot-' + $script:SkillPilotPort + '.json')
}

function Test-ProcessOwnership {
    param($Record, $Live, [string]$Workspace)
    if (-not $Record -or -not $Live -or -not $Live.CommandLine -or -not $Live.ExecutablePath) { return $false }
    if ($Record.name -ne 'skill-pilot' -or [int]$Record.pid -ne [int]$Live.ProcessId -or [int]$Record.port -ne $script:SkillPilotPort) { return $false }
    if (-not [string]::Equals([IO.Path]::GetFullPath($Record.exe), [IO.Path]::GetFullPath($Live.ExecutablePath), [StringComparison]::OrdinalIgnoreCase)) { return $false }
    $difference = [Math]::Abs((([datetime]$Live.CreationDate).ToUniversalTime() - ([datetime]$Record.startedAt).ToUniversalTime()).TotalSeconds)
    if ($difference -gt 0.001 -or -not $Record.PSObject.Properties['stopEvent'] -or
        [string]$Record.stopEvent -notmatch '^Global\\HorosaOwned-[0-9a-f]{32}-stop$') { return $false }
    $line = [string]$Live.CommandLine
    return $line.IndexOf((Join-Path $Workspace 'scripts\run-owned.py'), [StringComparison]::OrdinalIgnoreCase) -ge 0 -and
        $line.IndexOf((Join-Path $Workspace 'backend\skill-bridge\bridge.py'), [StringComparison]::OrdinalIgnoreCase) -ge 0 -and
        $line.IndexOf([string]$Record.stopEvent, [StringComparison]::Ordinal) -ge 0
}

function Confirm-SkillPilotListener {
    param($Record, [string]$Workspace, [int]$Port)
    foreach ($listener in @(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)) {
        if ($listener.LocalAddress -ne '127.0.0.1') { throw 'Skill listener is not confined to loopback.' }
        $live = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + [int]$listener.OwningProcess) -ErrorAction SilentlyContinue
        if (-not $live -or -not $live.CommandLine -or
            $live.CommandLine.IndexOf((Join-Path $Workspace 'backend\skill-bridge\bridge.py'), [StringComparison]::OrdinalIgnoreCase) -lt 0) { continue }
        # A Windows venv launcher can insert one interpreter child. Follow only
        # this listener's ancestors to the verified job supervisor.
        $ancestor = $live
        for ($depth = 0; $depth -lt 4 -and $ancestor; $depth++) {
            if ([int]$ancestor.ParentProcessId -eq [int]$Record.pid) { return }
            $ancestor = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + [int]$ancestor.ParentProcessId) -ErrorAction SilentlyContinue
        }
    }
    throw 'Skill listener does not belong to the launched process job.'
}
