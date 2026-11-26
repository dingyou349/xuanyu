$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'backend-gateway-lifecycle.ps1')
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$lock = Enter-HorosaLocalLock $workspace
try { Stop-HorosaOwnedProcesses $workspace }
finally { Exit-HorosaLocalLock $lock }
