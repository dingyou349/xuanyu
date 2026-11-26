param([ValidateRange(1,65535)][int]$Port = 5176)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'local-processes.ps1')
function Get-HorosaStatePath { param([string]$Workspace) return Join-Path $Workspace ('.data\owned-web-preview-' + $Port + '.json') }
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$lock = Enter-HorosaLocalLock $workspace
try { Stop-HorosaOwnedProcesses $workspace }
finally { Exit-HorosaLocalLock $lock }
