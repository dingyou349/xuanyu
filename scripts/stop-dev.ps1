param(
    [ValidateRange(1, 65535)][int]$Port = 5173
)
$ErrorActionPreference = 'Stop'

& (Join-Path $PSScriptRoot 'stop-web-preview.ps1') -Port $Port

. (Join-Path $PSScriptRoot 'local-processes.ps1')
function Get-XuanyuStatePath { param([string]$Workspace) return Join-Path $Workspace '.data\owned-dev-cloud.json' }
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$lock = Enter-XuanyuLocalLock $workspace
try {
    Stop-XuanyuOwnedProcesses $workspace
} finally {
    Exit-XuanyuLocalLock $lock
}
Write-Host "Stopped unified dev stack (web:$Port + xuanyu-cloud)."
