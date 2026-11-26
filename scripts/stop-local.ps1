param()
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'local-processes.ps1')
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$localLock = Enter-HorosaLocalLock $workspace
try { Stop-HorosaOwnedProcesses $workspace }
finally { Exit-HorosaLocalLock $localLock }
