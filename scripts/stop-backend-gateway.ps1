$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'backend-gateway-lifecycle.ps1')
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$lock = Enter-XuanyuLocalLock $workspace
try { Stop-XuanyuOwnedProcesses $workspace }
finally { Exit-XuanyuLocalLock $lock }
