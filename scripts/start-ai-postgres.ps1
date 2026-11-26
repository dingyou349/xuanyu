$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'ai-postgres-ownership.ps1')
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$runtime = Join-Path $workspace '.runtime'
if (Test-Path -LiteralPath $runtime) {
    $runtimeItem = Get-Item -LiteralPath $runtime -Force
    if (-not $runtimeItem.PSIsContainer -or ($runtimeItem.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Linked or invalid runtime directory is not supported.' }
} else { New-Item -ItemType Directory -Path $runtime | Out-Null }
$secrets = Join-Path $runtime 'ai-postgres.env'
$compose = Join-Path $workspace 'deploy\ai-postgres\compose.yml'
$lock = Enter-HorosaAiPostgresLock
try {
    $endpoint = Get-HorosaDockerEndpoint
    $found = Test-HorosaAiPostgresOwner -Workspace $workspace -Endpoint $endpoint -ForStart
    if (Test-Path -LiteralPath $secrets) {
        $secretItem = Get-Item -LiteralPath $secrets -Force
        if ($secretItem.PSIsContainer -or ($secretItem.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Linked or invalid database settings are not supported.' }
    } else {
        if ($found) { throw 'AI PostgreSQL already exists, but its settings are missing. Restore the original credentials before starting.' }
        $bytes = New-Object byte[] 32
        $random = [Security.Cryptography.RandomNumberGenerator]::Create()
        try { $random.GetBytes($bytes) } finally { $random.Dispose() }
        $password = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
        [IO.File]::WriteAllText($secrets, "HOROSA_AI_PG_PASSWORD=$password`nHOROSA_AI_PG_PORT=55432`n", [Text.UTF8Encoding]::new($false))
    }
    Invoke-HorosaAiPostgresCompose -Endpoint $endpoint -Secrets $secrets -Compose $compose -Action @('up', '-d', '--wait', '--wait-timeout', '90', 'ai-postgres')
    if (-not (Test-HorosaAiPostgresOwner -Workspace $workspace -Endpoint $endpoint -ForStart)) {
        throw 'AI PostgreSQL started but its ownership could not be confirmed; inspect Docker before continuing.'
    }
} finally { Exit-HorosaAiPostgresLock $lock }
Write-Host 'AI PostgreSQL is healthy on 127.0.0.1; data is retained in its Docker volume.'
