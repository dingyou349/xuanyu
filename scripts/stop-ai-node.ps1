param()
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'local-processes.ps1')
function Get-XuanyuStatePath { param([string]$Workspace) return Join-Path $Workspace '.data\owned-ai-node.json' }
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$lock = Enter-XuanyuLocalLock $workspace
try { Stop-XuanyuOwnedProcesses $workspace }
finally { Exit-XuanyuLocalLock $lock }
