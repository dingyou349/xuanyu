$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'ai-postgres-ownership.ps1')
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$schema = Join-Path $PSScriptRoot 'initialize-ai-postgres.sql'
$schemaItem = Get-Item -LiteralPath $schema -Force
if ($schemaItem.PSIsContainer -or ($schemaItem.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Linked or invalid database initialization SQL is not supported.' }
$lock = Enter-XuanyuAiPostgresLock
try {
    $endpoint = Get-XuanyuDockerEndpoint
    $containerId = Test-XuanyuAiPostgresOwner -Workspace $workspace -Endpoint $endpoint -ReturnContainerId
    if (-not $containerId) {
        throw 'No owned AI PostgreSQL container was found; no database was initialized.'
    }
    $oldContext = [Environment]::GetEnvironmentVariable('DOCKER_CONTEXT', 'Process')
    $oldHost = [Environment]::GetEnvironmentVariable('DOCKER_HOST', 'Process')
    try {
        [Environment]::SetEnvironmentVariable('DOCKER_CONTEXT', $null, 'Process')
        [Environment]::SetEnvironmentVariable('DOCKER_HOST', $null, 'Process')
        Get-Content -Raw -Encoding UTF8 -LiteralPath $schema | & docker --host $endpoint exec -i ([string]$containerId) psql -X -v ON_ERROR_STOP=1 -U xuanyu_ai -d xuanyu_ai
        if ($LASTEXITCODE -ne 0) { throw 'AI PostgreSQL initialization failed.' }
    } finally {
        [Environment]::SetEnvironmentVariable('DOCKER_CONTEXT', $oldContext, 'Process')
        [Environment]::SetEnvironmentVariable('DOCKER_HOST', $oldHost, 'Process')
    }
} finally { Exit-XuanyuAiPostgresLock $lock }
Write-Host 'AI PostgreSQL initialization completed; existing tables were retained.'
