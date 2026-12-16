param(
    [Parameter(Mandatory=$true)][string]$SkillRoot,
    [ValidateRange(1,65535)][int]$Port = 8766,
    [string]$JavaOrigin = 'http://127.0.0.1:9999',
    [string]$ChartOrigin = 'http://127.0.0.1:8899'
)
$ErrorActionPreference = 'Stop'
$script:SkillPilotPort = $Port
. (Join-Path $PSScriptRoot 'skill-pilot-lifecycle.ps1')
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$entry = Join-Path $workspace 'backend\skill-bridge\bridge.py'
$executable = Join-Path $workspace 'backend\skill-bridge\.venv\Scripts\python.exe'
$supervisor = (Get-Command python -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
if (-not (Test-Path -LiteralPath $executable -PathType Leaf)) { throw 'Run scripts/install-skill-pilot.py first.' }
$source = (Resolve-Path -LiteralPath $SkillRoot).Path
$lock = Enter-XuanyuLocalLock $workspace
try {
    foreach ($record in @(Get-XuanyuProcessRecords $workspace)) {
        $live = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + [int]$record.pid) -ErrorAction SilentlyContinue
        if ($live -and -not (Test-ProcessOwnership $record $live $workspace)) { throw 'Saved Skill process ownership changed; refusing replacement.' }
    }
    Stop-XuanyuOwnedProcesses $workspace
    if (@(Get-XuanyuProcessRecords $workspace).Count -gt 0) { throw 'Previous Skill service was not safely stopped.' }
    Wait-XuanyuPortsReleased @($Port) -TimeoutSeconds 5
    try {
        $record = Start-XuanyuOwnedProcess $workspace 'skill-pilot' $executable @('-X','utf8',$entry,'--skill-root',$source,'--port',[string]$Port,'--java-origin',$JavaOrigin,'--chart-origin',$ChartOrigin) $workspace -Supervisor $supervisor -Port $Port
        Wait-XuanyuHttp "http://127.0.0.1:$Port/health/ready" 60
        Confirm-SkillPilotListener $record $workspace $Port
        Complete-XuanyuLocalHandoffs
        Write-Host "Horosa Skill pilot ready at http://127.0.0.1:$Port/"
    } catch { Stop-XuanyuOwnedProcesses $workspace; throw }
} finally { try { Close-XuanyuLocalHandoffs } finally { Exit-XuanyuLocalLock $lock } }
