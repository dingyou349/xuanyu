param(
    [switch]$CoreOnly,
    [switch]$SkipCoreVerification,
    [string]$JavaHome = 'C:\Program Files\Java\jdk-17'
)
$ErrorActionPreference = 'Stop'
if (-not $CoreOnly) { throw 'The legacy Spring stack is retired. See README.md for current Web startup; use -CoreOnly for reference comparisons.' }
. (Join-Path $PSScriptRoot 'local-processes.ps1')
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$aiCallerNames = @('HOROSA_AI_BASE_URL','HOROSA_AI_API_KEY','HOROSA_AI_MODEL','HOROSA_AI_PROVIDER_LABEL','HOROSA_AI_ALLOW_LOOPBACK_HTTP','HOROSA_AI_ALLOWED_HTTP_BASE_URL','HOROSA_AI_TOKEN_LIMIT_FIELD')
$aiCallerNames += @('HOROSA_AI_HISTORY_JDBC_URL','HOROSA_AI_HISTORY_USERNAME','HOROSA_AI_HISTORY_PASSWORD')
$aiCallerValues = @{}
foreach ($aiCallerName in $aiCallerNames) { $aiCallerValues[$aiCallerName] = [Environment]::GetEnvironmentVariable($aiCallerName, 'Process') }
$localLock = Enter-HorosaLocalLock $workspace
try {
    # Preparation and build tools must not inherit any ambient provider settings.
    foreach ($aiCallerName in $aiCallerNames) { Remove-Item -LiteralPath ('Env:' + $aiCallerName) -ErrorAction SilentlyContinue }
    $dataDir = Join-Path $workspace '.data'
    New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
    $activePath = Join-Path $workspace '.runtime\active-core.json'
    if (-not (Test-Path -LiteralPath $activePath)) { throw 'Import a core snapshot first; see README.md' }
    $active = Get-Content -Raw -LiteralPath $activePath | ConvertFrom-Json
    if ($active.fingerprint -notmatch '^[a-f0-9]{64}$') { throw 'Invalid core fingerprint' }
    $snapshot = Join-Path $workspace ('.runtime\core\' + $active.fingerprint)
    $hostPython = (Get-Command python -ErrorAction Stop).Source
    $javaBin = Join-Path $JavaHome 'bin\java.exe'
    if (-not (Test-Path -LiteralPath $javaBin)) { throw 'Java 17+ required; supply -JavaHome' }
    $records = @(Get-HorosaProcessRecords $workspace)
    foreach ($record in $records) {
        $live = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + [int]$record.pid) -ErrorAction SilentlyContinue
        if ($live -and -not (Test-ProcessOwnership $record $live $workspace)) {
            throw 'A saved service no longer matches its process; refusing to stop or replace it.'
        }
    }
    if ($records.Count -gt 0) {
        Stop-HorosaOwnedProcesses $workspace
        if (@(Get-HorosaProcessRecords $workspace).Count -gt 0) {
            throw 'A saved service could not be safely stopped; refusing to start a duplicate.'
        }
    }
    $ports = @(19089,19099)
    $portWait = if ($records.Count -gt 0) { 5 } else { 0 }
    Wait-HorosaPortsReleased $ports -TimeoutSeconds $portWait
    if (-not $SkipCoreVerification) {
        & $hostPython (Join-Path $PSScriptRoot 'import-core.py') --verify $snapshot
        if ($LASTEXITCODE -ne 0) { throw 'Core snapshot integrity verification failed' }
    }
    & $hostPython (Join-Path $PSScriptRoot 'prepare-local-config.py') --workspace $workspace
    if ($LASTEXITCODE -ne 0) { throw 'Private local configuration could not be prepared' }
    $env:JAVA_HOME = $JavaHome
    $env:PATH = (Join-Path $JavaHome 'bin') + ';' + $env:PATH
    foreach ($name in @('_JAVA_OPTIONS','JAVA_TOOL_OPTIONS','JDK_JAVA_OPTIONS','CLASSPATH')) {
        Remove-Item -LiteralPath ('Env:' + $name) -ErrorAction SilentlyContinue
    }
    try {
        $env:HOROSA_CHART_PORT = '19089'
        $env:HOROSA_LOG_ROOT = Join-Path $dataDir 'logs'
        $env:HOROSA_DIAG_DIR = Join-Path $dataDir 'diagnostics'
        $env:HOROSA_DESKTOP_MONGO_OPTIONAL = '1'
        $env:HOROSA_DESKTOP_MONGO_SKIP_PING = '1'
        $env:HOROSA_MONGO_FALLBACK_DIR = Join-Path $dataDir 'core-mongo'
        $env:HOROSA_ENABLE_STARTUP_CRON = '0'
        $env:HOROSA_ENABLE_STARTUP_TRANSGROUP_INIT = '0'
        $env:needtranslog = 'false'
        $env:PYTHONDONTWRITEBYTECODE = '1'
        $coreWork = Join-Path $dataDir 'core-java'
        New-Item -ItemType Directory -Force -Path $coreWork | Out-Null
        $null = Start-HorosaOwnedProcess $workspace 'core-python' (Join-Path $snapshot 'python\python.exe') @('-X','utf8',(Join-Path $PSScriptRoot 'core-runner.py'),'--snapshot',$snapshot,'--workspace',$workspace,'--port','19089') $workspace -Supervisor $hostPython -Port 19089
        $coreJar = Join-Path $snapshot 'java\horosa-core.jar'
        $coreArgs = @('-Dhorosa.mobile.owner=horosa-mobile','-Dfile.encoding=UTF-8','-Duser.language=zh','-Duser.country=CN','-Djava.awt.headless=true','-Dlog4j2.disableJmx=true','-Dspring.main.banner-mode=off',('-Dhorosa.log.basedir=' + (Join-Path $dataDir 'logs\core')),'-Dparamhash.cache.redis.enable=false','-Dcachehelper.needcache=false','-Dhorosa.cache.lazyinit=true','-cp',$coreJar,'spacex.astrostudyboot.AstroStudyProgram','--server.port=19099','--server.address=127.0.0.1','--astrosrv=http://127.0.0.1:19089','--mongodb.ip=127.0.0.1','--redis.ip=127.0.0.1','--paramhash.cache.redis.enable=false','--log.rawbody=false')
        $null = Start-HorosaOwnedProcess $workspace 'core-java' $javaBin $coreArgs $coreWork -Supervisor $hostPython -Port 19099
        Wait-HorosaHttp 'http://127.0.0.1:19089/healthz' 120
        Wait-HorosaHttp 'http://127.0.0.1:19099/horosaIdentity' 90
        Complete-HorosaLocalHandoffs
        Write-Host 'Independent core ready on private loopback ports 19089 / 19099'
    } catch {
        Stop-HorosaOwnedProcesses $workspace
        throw
    }
} finally {
    try {
        Close-HorosaLocalHandoffs
        foreach ($aiCallerName in $aiCallerNames) {
            if ($null -eq $aiCallerValues[$aiCallerName]) {
                Remove-Item -LiteralPath ('Env:' + $aiCallerName) -ErrorAction SilentlyContinue
            } else {
                [Environment]::SetEnvironmentVariable($aiCallerName, $aiCallerValues[$aiCallerName], 'Process')
            }
        }
    } finally { Exit-HorosaLocalLock $localLock }
}
