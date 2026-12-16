param([switch]$SkipBuild, [string]$CloudExecutable = '')
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'local-processes.ps1')
. (Join-Path $PSScriptRoot 'ai-config.ps1')
. (Join-Path $PSScriptRoot 'ai-history-config.ps1')
function Get-XuanyuStatePath { param([string]$Workspace) return Join-Path $Workspace '.data\owned-ai-node.json' }
function Assert-XuanyuNodeDatabaseEnvironment([hashtable]$Database) {
    # Reject unsupported settings before replacing a currently running service.
    try {
        $url = [string]$Database.XUANYU_AI_DATABASE_URL
        $uri = $null
        if ([string]::IsNullOrWhiteSpace([string]$Database.XUANYU_AI_DATABASE_USER) -or
            [string]::IsNullOrWhiteSpace([string]$Database.XUANYU_AI_DATABASE_PASSWORD) -or
            -not [Uri]::TryCreate($url, [UriKind]::Absolute, [ref]$uri)) { throw 'invalid settings' }
        $databaseName = [Uri]::UnescapeDataString($uri.AbsolutePath.TrimStart('/'))
        if (@('postgres', 'postgresql') -cnotcontains $uri.Scheme -or [string]::IsNullOrWhiteSpace($uri.Host) -or
            $uri.UserInfo -or $uri.Fragment -or $uri.AbsolutePath -cnotmatch '^/[^/]+$' -or
            $databaseName -match '[\x00/]' -or $uri.Query -cnotin @('', '?sslmode=verify-full') -or $uri.Port -eq 0) { throw 'invalid settings' }
        if ($Database.ContainsKey('XUANYU_AI_DATABASE_CA_FILE') -and $Database.XUANYU_AI_DATABASE_CA_FILE) {
            $certificate = [IO.File]::ReadAllText([string]$Database.XUANYU_AI_DATABASE_CA_FILE)
            if (-not $certificate.Contains('BEGIN CERTIFICATE')) { throw 'invalid certificate' }
        }
    } catch { throw 'AI_DATABASE_CONFIG_INVALID: PostgreSQL 地址或证书配置无效。' }
}

# Optional local integration with the admin's persistent business database.
# This is literal data, not PowerShell, and is validated before replacing a service.
function Get-XuanyuSharedNodeEnvironment([string]$Workspace) {
    $directory = Join-Path $Workspace '.runtime'
    $file = Join-Path $directory 'ai-node-shared.json'
    if (-not (Test-Path -LiteralPath $file)) { return @{} }
    $document = $null
    try {
        $dir = Get-Item -LiteralPath $directory -Force
        $item = Get-Item -LiteralPath $file -Force
        if (-not $dir.PSIsContainer -or ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
            $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $item.Length -gt 16384) { throw 'invalid file' }
        $names = @('XUANYU_AI_DATABASE_URL','XUANYU_AI_DATABASE_USER','XUANYU_AI_DATABASE_PASSWORD','XUANYU_JWT_SECRET',
            'XUANYU_AI_INTERNAL_PORT','XUANYU_AI_INTERNAL_SECRET','XUANYU_AI_POLICY_HMAC_SECRET')
        $document = [Text.Json.JsonDocument]::Parse([IO.File]::ReadAllText($file, [Text.UTF8Encoding]::new($false, $true)))
        if ($document.RootElement.ValueKind -ne [Text.Json.JsonValueKind]::Object) { throw 'invalid settings' }
        $values = @{}
        foreach ($property in $document.RootElement.EnumerateObject()) {
            if ($names -cnotcontains $property.Name -or $values.ContainsKey($property.Name) -or
                $property.Value.ValueKind -ne [Text.Json.JsonValueKind]::String) { throw 'invalid entry' }
            $value = $property.Value.GetString()
            if ([string]::IsNullOrWhiteSpace($value) -or $value.Length -gt 4096) { throw 'invalid value' }
            $values[$property.Name] = $value
        }
        if ($values.Count -ne $names.Count) { throw 'incomplete settings' }
        $db = @{ XUANYU_AI_DATABASE_URL=$values.XUANYU_AI_DATABASE_URL; XUANYU_AI_DATABASE_USER=$values.XUANYU_AI_DATABASE_USER;
            XUANYU_AI_DATABASE_PASSWORD=$values.XUANYU_AI_DATABASE_PASSWORD }
        Assert-XuanyuNodeDatabaseEnvironment $db
        $uri = [Uri]$values.XUANYU_AI_DATABASE_URL
        if ($uri.Host -cnotin @('127.0.0.1','localhost','::1') -or $uri.Query) { throw 'nonlocal database' }
        $port = [int]0
        if ($values.XUANYU_AI_INTERNAL_PORT -cnotmatch '^\d{1,5}$' -or
            -not [int]::TryParse($values.XUANYU_AI_INTERNAL_PORT, [ref]$port) -or $port -lt 1024 -or $port -gt 65535) { throw 'invalid port' }
        foreach ($name in @('XUANYU_JWT_SECRET','XUANYU_AI_INTERNAL_SECRET','XUANYU_AI_POLICY_HMAC_SECRET')) {
            if ([Text.Encoding]::UTF8.GetByteCount($values[$name]) -lt 32) { throw 'invalid secret' }
        }
        return $values
    } catch { throw 'AI_NODE_SHARED_CONFIG_INVALID: 本地共享业务数据库或模型通道配置无效。' }
    finally { if ($document) { $document.Dispose() } }
}

$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$data = Join-Path $workspace '.data'
$runtime = Join-Path $workspace '.runtime'
$cloudDir = Join-Path $workspace 'backend\cloud-go'
$entry = Join-Path $cloudDir 'dist\xuanyu-cloud.exe'
$privateNames = @('XUANYU_AI_BASE_URL','XUANYU_AI_API_KEY','XUANYU_AI_MODEL','XUANYU_AI_PROVIDER_LABEL',
    'XUANYU_AI_ALLOW_LOOPBACK_HTTP','XUANYU_AI_ALLOWED_HTTP_BASE_URL','XUANYU_AI_TOKEN_LIMIT_FIELD','XUANYU_AI_HISTORY_JDBC_URL',
    'XUANYU_AI_HISTORY_USERNAME','XUANYU_AI_HISTORY_PASSWORD','XUANYU_AI_DATABASE_URL',
    'XUANYU_AI_DATABASE_USER','XUANYU_AI_DATABASE_PASSWORD','XUANYU_AI_DATABASE_CA_FILE','XUANYU_JWT_SECRET',
    'XUANYU_AI_INTERNAL_PORT','XUANYU_AI_INTERNAL_SECRET','XUANYU_AI_POLICY_HMAC_SECRET')
$previous = @{}
foreach ($name in $privateNames) { $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
$effective = @{}
foreach ($name in $privateNames) { $effective[$name] = $previous[$name] }
$lock = Enter-XuanyuLocalLock $workspace
try {
    $provider = Get-XuanyuAiEnvironment -Workspace $workspace
    $shared = Get-XuanyuSharedNodeEnvironment $workspace
    if ($shared.Count -gt 0) {
        foreach ($name in $shared.Keys) {
            if (-not [string]::IsNullOrWhiteSpace($effective[$name]) -and $effective[$name] -cne $shared[$name]) {
                throw 'AI_NODE_SHARED_CONFIG_CONFLICT: 显式环境配置与本地共享配置不一致。'
            }
        }
        foreach ($name in @('XUANYU_AI_HISTORY_JDBC_URL','XUANYU_AI_HISTORY_USERNAME','XUANYU_AI_HISTORY_PASSWORD','XUANYU_AI_DATABASE_CA_FILE')) {
            if (-not [string]::IsNullOrWhiteSpace($effective[$name])) { throw 'AI_NODE_SHARED_CONFIG_CONFLICT: 显式环境配置与本地共享配置不一致。' }
        }
        foreach ($name in $shared.Keys) { $effective[$name] = $shared[$name] }
    }
    $database = @{}
    foreach ($name in @('XUANYU_AI_DATABASE_URL','XUANYU_AI_DATABASE_USER','XUANYU_AI_DATABASE_PASSWORD')) {
        if (-not [string]::IsNullOrWhiteSpace($effective[$name])) { $database[$name] = $effective[$name] }
    }
    if ($database.Count -gt 0 -and $database.Count -ne 3) { throw 'AI_DATABASE_CONFIG_INVALID: PostgreSQL 配置不完整。' }
    if ($database.Count -eq 0) {
        $history = Get-XuanyuAiHistoryEnvironment -Workspace $workspace
        if ($history.Count -eq 0) { throw 'AI_DATABASE_CONFIG_INVALID: 请先启动并初始化本地 AI PostgreSQL。' }
        $database.XUANYU_AI_DATABASE_URL = $history.XUANYU_AI_HISTORY_JDBC_URL.Substring(5)
        $database.XUANYU_AI_DATABASE_USER = $history.XUANYU_AI_HISTORY_USERNAME
        $database.XUANYU_AI_DATABASE_PASSWORD = $history.XUANYU_AI_HISTORY_PASSWORD
    }
    if ($effective.XUANYU_AI_DATABASE_CA_FILE) { $database.XUANYU_AI_DATABASE_CA_FILE = $effective.XUANYU_AI_DATABASE_CA_FILE }
    Assert-XuanyuNodeDatabaseEnvironment $database
    $jwt = $effective.XUANYU_JWT_SECRET
    if ([string]::IsNullOrWhiteSpace($jwt)) {
        if (Test-Path -LiteralPath $runtime) {
            if ((Get-Item -LiteralPath $runtime -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Linked runtime directory is not supported.' }
        } else { New-Item -ItemType Directory -Path $runtime | Out-Null }
        $secretFile = Join-Path $runtime 'ai-node.env'
        if (-not (Test-Path -LiteralPath $secretFile)) {
            $bytes = New-Object byte[] 48
            $random = [Security.Cryptography.RandomNumberGenerator]::Create()
            try { $random.GetBytes($bytes) } finally { $random.Dispose() }
            $generated = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
            $stream = [IO.File]::Open($secretFile, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
            try { $writer = [IO.StreamWriter]::new($stream, [Text.UTF8Encoding]::new($false)); $writer.Write("XUANYU_JWT_SECRET=$generated`n"); $writer.Flush() }
            finally { if ($writer) { $writer.Dispose() } else { $stream.Dispose() } }
        }
        $item = Get-Item -LiteralPath $secretFile -Force
        if ($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $item.Length -gt 1024) { throw 'Invalid Node service settings.' }
        $value = [IO.File]::ReadAllText($secretFile, [Text.UTF8Encoding]::new($false, $true)).Trim()
        if ($value -cnotmatch '^XUANYU_JWT_SECRET=([A-Za-z0-9_-]{32,256})$') { throw 'Invalid Node service settings.' }
        $jwt = $Matches[1]
    }
    foreach ($name in $privateNames) { Remove-Item -LiteralPath ('Env:' + $name) -ErrorAction SilentlyContinue }
    New-Item -ItemType Directory -Force -Path $data | Out-Null
    $records = @(Get-XuanyuProcessRecords $workspace)
    foreach ($record in $records) {
        $live = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + [int]$record.pid) -ErrorAction SilentlyContinue
        if ($live -and -not (Test-ProcessOwnership $record $live $workspace)) { throw 'Saved cloud service ownership changed; refusing to replace it.' }
    }
    if ($records.Count -gt 0) {
        Stop-XuanyuOwnedProcesses $workspace
        if (@(Get-XuanyuProcessRecords $workspace).Count -gt 0) { throw 'The previous cloud service could not be safely stopped.' }
    }
    Wait-XuanyuPortsReleased @(8091) -TimeoutSeconds $(if ($records.Count -gt 0) { 5 } else { 0 })
    if (-not $SkipBuild) {
        $go = (Get-Command go.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $entry) | Out-Null
        & $go -C $cloudDir build -o $entry ./cmd/xuanyu-cloud
        if ($LASTEXITCODE -ne 0) { throw 'Cloud service build failed.' }
    }
    if (-not $CloudExecutable) { $CloudExecutable = $entry }
    if (-not (Test-Path -LiteralPath $CloudExecutable -PathType Leaf)) { throw 'Cloud service executable is missing.' }
    $environment = @{ NODE_ENV = 'development'; HOST = '127.0.0.1'; XUANYU_BIND_ADDRESS = '127.0.0.1'; PORT = '8091'; XUANYU_PORT = '8091'; XUANYU_PORT_FALLBACK = 'off'; XUANYU_JWT_SECRET = $jwt;
        XUANYU_CORS_ALLOWED_ORIGINS = 'http://127.0.0.1:5173,http://localhost:5173,tauri://localhost,http://tauri.localhost,https://tauri.localhost' }
    foreach ($name in $provider.Keys) { $environment[$name] = $provider[$name] }
    foreach ($name in $database.Keys) { $environment[$name] = $database[$name] }
    foreach ($name in @('XUANYU_AI_INTERNAL_PORT','XUANYU_AI_INTERNAL_SECRET','XUANYU_AI_POLICY_HMAC_SECRET')) {
        if (-not [string]::IsNullOrWhiteSpace($effective[$name])) { $environment[$name] = $effective[$name] }
    }
    $python = (Get-Command python -ErrorAction Stop).Source
    try {
        $null = Start-XuanyuOwnedProcess $workspace 'api-node' $CloudExecutable @() $workspace -Environment $environment -Supervisor $python -Port 8091
        Wait-XuanyuHttp 'http://127.0.0.1:8091/api/v1/health' 60
        Complete-XuanyuLocalHandoffs
        Write-Host 'Cloud account and AI service ready at http://127.0.0.1:8091/'
    } catch { Stop-XuanyuOwnedProcesses $workspace; throw }
} finally {
    try {
        Close-XuanyuLocalHandoffs
        foreach ($name in $privateNames) {
            if ($null -eq $previous[$name]) { Remove-Item -LiteralPath ('Env:' + $name) -ErrorAction SilentlyContinue }
            else { [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process') }
        }
    } finally { Exit-XuanyuLocalLock $lock }
}
