param(
    [string]$DataDirectory = '',
    [ValidateRange(1, 65535)][int]$Port = 8090,
    [switch]$Release
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'rust-service-lifecycle.ps1')
$taskWorkspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskExecutable = Join-Path $taskWorkspace $(if ($Release) { 'target/release/horosa-service.exe' } else { 'target/debug/horosa-service.exe' })
$taskData = if ($DataDirectory.Trim()) { [IO.Path]::GetFullPath($DataDirectory) } else { Join-Path $taskWorkspace '.data' }
Stop-HorosaRustManaged -Workspace $taskWorkspace -DataDirectory $taskData -Port $Port -Executable $taskExecutable
