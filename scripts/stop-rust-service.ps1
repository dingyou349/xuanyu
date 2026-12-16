param(
    [string]$DataDirectory = '',
    [ValidateRange(1, 65535)][int]$Port = 8090,
    [switch]$Release
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'rust-service-lifecycle.ps1')
$taskWorkspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskExecutable = Join-Path $taskWorkspace $(if ($Release) { 'target/release/xuanyu-service.exe' } else { 'target/debug/xuanyu-service.exe' })
$taskData = if ($DataDirectory.Trim()) { [IO.Path]::GetFullPath($DataDirectory) } else { Join-Path $taskWorkspace '.data' }
Stop-XuanyuRustManaged -Workspace $taskWorkspace -DataDirectory $taskData -Port $Port -Executable $taskExecutable
