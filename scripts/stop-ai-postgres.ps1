$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'ai-postgres-ownership.ps1')
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$runtime = Join-Path $workspace '.runtime'
$secrets = Join-Path $workspace '.runtime\ai-postgres.env'
$compose = Join-Path $workspace 'deploy\ai-postgres\compose.yml'
if (-not (Test-Path -LiteralPath $secrets -PathType Leaf)) { throw 'Local AI PostgreSQL settings were not found.' }
$runtimeItem = Get-Item -LiteralPath $runtime -Force
$secretItem = Get-Item -LiteralPath $secrets -Force
if (-not $runtimeItem.PSIsContainer -or ($runtimeItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
    $secretItem.PSIsContainer -or ($secretItem.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Linked or invalid database settings are not supported.' }
$lock = Enter-XuanyuAiPostgresLock
try {
    $endpoint = Get-XuanyuDockerEndpoint
    $found = Test-XuanyuAiPostgresOwner -Workspace $workspace -Endpoint $endpoint
    if ($found) {
        Invoke-XuanyuAiPostgresCompose -Endpoint $endpoint -Secrets $secrets -Compose $compose -Action @('stop', 'ai-postgres')
    }
} finally { Exit-XuanyuAiPostgresLock $lock }
if ($found) { Write-Host 'AI PostgreSQL stopped; its data volume was retained.' }
else { Write-Host 'No AI PostgreSQL container was found; any existing data volume was retained.' }
