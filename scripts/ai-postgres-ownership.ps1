# Compose's legacy project name is shared across checkouts. Serialize operations
# across workspaces and prove ownership before changing a container or volume.
function Enter-XuanyuAiPostgresLock {
    $mutex = [Threading.Mutex]::new($false, 'Global\XuanyuAiPostgresCompose')
    try {
        try { $acquired = $mutex.WaitOne(0) }
        catch [Threading.AbandonedMutexException] { $acquired = $true }
        if (-not $acquired) { throw 'Another AI PostgreSQL operation is in progress.' }
        return $mutex
    } catch { $mutex.Dispose(); throw }
}

function Exit-XuanyuAiPostgresLock([Threading.Mutex]$Mutex) {
    try { $Mutex.ReleaseMutex() } finally { $Mutex.Dispose() }
}

function Get-XuanyuDockerEndpoint {
    # Capture the effective target once; pin every subsequent Docker call to the
    # resolved local socket even if another terminal changes the active context.
    $context = [Environment]::GetEnvironmentVariable('DOCKER_CONTEXT', 'Process')
    $hostOverride = [Environment]::GetEnvironmentVariable('DOCKER_HOST', 'Process')
    try {
        if (-not [string]::IsNullOrWhiteSpace($context)) {
            $selected = $context
        } elseif (-not [string]::IsNullOrWhiteSpace($hostOverride)) {
            $endpoint = $hostOverride
        } else {
            $selected = @(& docker context show 2>$null)
            if ($LASTEXITCODE -ne 0 -or $selected.Count -ne 1) { throw 'Docker context unavailable' }
            $selected = [string]$selected[0]
        }
        if (-not $endpoint) {
            if ([string]::IsNullOrWhiteSpace($selected)) { throw 'Docker context unavailable' }
            $result = @(& docker context inspect $selected --format '{{json .Endpoints.docker.Host}}' 2>$null)
            if ($LASTEXITCODE -ne 0 -or $result.Count -ne 1) { throw 'Docker endpoint unavailable' }
            $endpoint = [string](ConvertFrom-Json -InputObject ([string]$result[0]))
        }
    } catch { throw 'Cannot resolve the local Docker endpoint; AI PostgreSQL was not changed.' }
    if ($endpoint -notmatch '^npipe:/{2,4}\./pipe/[a-zA-Z0-9._-]+$' -and $endpoint -notmatch '^unix:///[^\r\n]+$') {
        throw 'AI PostgreSQL requires a local Docker socket; the selected Docker endpoint was not changed.'
    }
    return $endpoint
}

function Invoke-XuanyuDockerProbe([string]$Endpoint, [string[]]$Arguments) {
    $oldContext = [Environment]::GetEnvironmentVariable('DOCKER_CONTEXT', 'Process')
    $oldHost = [Environment]::GetEnvironmentVariable('DOCKER_HOST', 'Process')
    [Environment]::SetEnvironmentVariable('DOCKER_CONTEXT', $null, 'Process')
    [Environment]::SetEnvironmentVariable('DOCKER_HOST', $null, 'Process')
    try { $lines = @(& docker --host $Endpoint @Arguments 2>$null) }
    catch { throw 'Cannot inspect Docker; AI PostgreSQL was not changed.' }
    finally {
        [Environment]::SetEnvironmentVariable('DOCKER_CONTEXT', $oldContext, 'Process')
        [Environment]::SetEnvironmentVariable('DOCKER_HOST', $oldHost, 'Process')
    }
    if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect Docker; AI PostgreSQL was not changed.' }
    return $lines
}

function Test-XuanyuAiPostgresOwner {
    param([Parameter(Mandatory=$true)][string]$Workspace, [Parameter(Mandatory=$true)][string]$Endpoint, [switch]$ForStart, [switch]$ReturnContainerId)
    $project = 'xuanyu-ai-chat'
    $volume = 'xuanyu-ai-chat_ai_pgdata'
    $expectedDirectory = [IO.Path]::GetFullPath((Join-Path $Workspace 'deploy\ai-postgres')).TrimEnd('\', '/')
    $engine = @(Invoke-XuanyuDockerProbe $Endpoint @('info', '--format', '{{.ID}}'))
    if ($engine.Count -ne 1 -or [string]::IsNullOrWhiteSpace([string]$engine[0])) {
        throw 'Docker did not identify its server; AI PostgreSQL was not changed.'
    }
    $containers = @(Invoke-XuanyuDockerProbe $Endpoint @('ps', '-a', '--no-trunc', '--filter', "label=com.docker.compose.project=$project", '--format', '{{.ID}}'))
    $containers = @($containers | Where-Object { -not [string]::IsNullOrWhiteSpace([string]$_) })
    if ($containers.Count -gt 1) { throw 'The AI PostgreSQL Compose project has multiple containers; inspect ownership before continuing.' }
    $namedVolumes = @(Invoke-XuanyuDockerProbe $Endpoint @('volume', 'ls', '--filter', "name=$volume", '--format', '{{.Name}}'))
    $projectVolumes = @(Invoke-XuanyuDockerProbe $Endpoint @('volume', 'ls', '--filter', "label=com.docker.compose.project=$project", '--format', '{{.Name}}'))
    if (@($projectVolumes | Where-Object { $_ -cne $volume -and -not [string]::IsNullOrWhiteSpace([string]$_) }).Count -gt 0) {
        throw 'The AI PostgreSQL Compose project has unexpected volumes; inspect ownership before continuing.'
    }
    $hasVolume = @($namedVolumes | Where-Object { $_ -ceq $volume }).Count -eq 1
    if ($containers.Count -eq 0) {
        if ($ForStart -and $hasVolume) {
            throw 'An existing AI PostgreSQL volume has no container proving its workspace. It was preserved; inspect ownership before starting.'
        }
        return $false
    }

    $id = [string]$containers[0]
    if ($id -notmatch '^[a-fA-F0-9]{64}$') { throw 'Docker returned an invalid AI PostgreSQL container identifier.' }
    $labelJson = @(Invoke-XuanyuDockerProbe $Endpoint @('inspect', '--format', '{{json .Config.Labels}}', $id))
    try { $labels = ConvertFrom-Json -InputObject ($labelJson -join "`n") }
    catch { throw 'Cannot inspect AI PostgreSQL labels; the container was not changed.' }
    if ($labels.'com.docker.compose.project' -cne $project -or
        $labels.'com.docker.compose.service' -cne 'ai-postgres' -or
        $labels.'com.docker.compose.oneoff' -ne 'False' -or
        [string]::IsNullOrWhiteSpace([string]$labels.'com.docker.compose.config-hash')) {
        throw 'The AI PostgreSQL container has unexpected Compose labels; it was not changed.'
    }
    try { $actualDirectory = [IO.Path]::GetFullPath([string]$labels.'com.docker.compose.project.working_dir').TrimEnd('\', '/') }
    catch { throw 'The AI PostgreSQL container has no usable workspace label; it was not changed.' }
    if (-not [string]::Equals($actualDirectory, $expectedDirectory, [StringComparison]::OrdinalIgnoreCase)) {
        throw 'The AI PostgreSQL container belongs to another workspace; it was not changed.'
    }
    $mountJson = @(Invoke-XuanyuDockerProbe $Endpoint @('inspect', '--format', '{{json .Mounts}}', $id))
    try { $mounts = @(ConvertFrom-Json -InputObject ($mountJson -join "`n")) }
    catch { throw 'Cannot inspect AI PostgreSQL mounts; the container was not changed.' }
    $dataMounts = @($mounts | Where-Object { $_.Destination -ceq '/var/lib/postgresql/data' })
    if (-not $hasVolume -or $dataMounts.Count -ne 1 -or $dataMounts[0].Type -cne 'volume' -or $dataMounts[0].Name -cne $volume) {
        throw 'The AI PostgreSQL data volume is not the expected owned volume; the container was not changed.'
    }
    $volumeJson = @(Invoke-XuanyuDockerProbe $Endpoint @('volume', 'inspect', '--format', '{{json .Labels}}', $volume))
    try { $volumeLabels = ConvertFrom-Json -InputObject ($volumeJson -join "`n") }
    catch { throw 'Cannot inspect AI PostgreSQL volume labels; the container was not changed.' }
    if ($volumeLabels.'com.docker.compose.project' -cne $project -or $volumeLabels.'com.docker.compose.volume' -cne 'ai_pgdata') {
        throw 'The AI PostgreSQL volume has unexpected ownership labels; it was preserved.'
    }
    $users = @(Invoke-XuanyuDockerProbe $Endpoint @('ps', '-a', '--no-trunc', '--filter', "volume=$volume", '--format', '{{.ID}}'))
    $otherUsers = @($users | Where-Object { -not [string]::IsNullOrWhiteSpace([string]$_) -and $_ -cne $id })
    if ($otherUsers.Count -gt 0) { throw 'Another container uses the AI PostgreSQL volume; it was preserved.' }
    if ($ReturnContainerId) { return $id }
    return $true
}

function Invoke-XuanyuAiPostgresCompose {
    param([string]$Endpoint, [string]$Secrets, [string]$Compose, [string[]]$Action)
    # Ambient substitutions could silently override the workspace env file;
    # Compose must not remove any unrelated orphan containers either.
    $names = @('XUANYU_AI_PG_PASSWORD', 'XUANYU_AI_PG_PORT', 'COMPOSE_REMOVE_ORPHANS', 'DOCKER_CONTEXT', 'DOCKER_HOST')
    $saved = @{}
    foreach ($name in $names) { $saved[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
    try {
        Remove-Item -LiteralPath Env:XUANYU_AI_PG_PASSWORD -ErrorAction SilentlyContinue
        Remove-Item -LiteralPath Env:XUANYU_AI_PG_PORT -ErrorAction SilentlyContinue
        [Environment]::SetEnvironmentVariable('COMPOSE_REMOVE_ORPHANS', 'false', 'Process')
        Remove-Item -LiteralPath Env:DOCKER_CONTEXT -ErrorAction SilentlyContinue
        Remove-Item -LiteralPath Env:DOCKER_HOST -ErrorAction SilentlyContinue
        & docker --host $Endpoint compose --project-name xuanyu-ai-chat --env-file $Secrets --file $Compose @Action
        if ($LASTEXITCODE -ne 0) { throw 'The local AI PostgreSQL operation failed.' }
    } finally {
        foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $saved[$name], 'Process') }
    }
}
