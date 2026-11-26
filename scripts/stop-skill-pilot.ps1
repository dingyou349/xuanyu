param([ValidateRange(1,65535)][int]$Port = 8766)
$ErrorActionPreference = 'Stop'
$script:SkillPilotPort = $Port
. (Join-Path $PSScriptRoot 'skill-pilot-lifecycle.ps1')
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$lock = Enter-HorosaLocalLock $workspace
try { Stop-HorosaOwnedProcesses $workspace }
finally { Exit-HorosaLocalLock $lock }
