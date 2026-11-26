param()
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'local-processes.ps1')
function Get-HorosaStatePath { param([string]$Workspace) return Join-Path $Workspace '.data\owned-ai-node.json' }
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$lock = Enter-HorosaLocalLock $workspace
try { Stop-HorosaOwnedProcesses $workspace }
finally { Exit-HorosaLocalLock $lock }
