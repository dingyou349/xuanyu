param(
    [Parameter(Mandatory)][ValidateSet('python', 'java', 'assets')][string]$Service,
    [ValidateSet('v3.14.0', 'v3.15.0')][string]$ReferenceVersion = 'v3.14.0',
    [string]$Runtime = $env:XUANYU_REFERENCE_RUNTIME,
    [ValidateSet('Fast', 'Fresh')][string]$EphemerisPathMode = 'Fresh',
    [ValidateRange(1024, 65535)][int]$PythonPort = 18899,
    [ValidateRange(1024, 65535)][int]$JavaPort = 19999,
    [ValidateSet('Off', 'Observe', 'ClearPhasis', 'TraceWorkers')][string]$ChartOrderDiagnostic = 'Off',
    [switch]$ResetSwissBeforeChart,
    [switch]$TraceFixtureInputs
)
$ErrorActionPreference = 'Stop'
$isDiagnostic = $ChartOrderDiagnostic -ne 'Off'
if ($isDiagnostic -and ($Service -ne 'python' -or $PythonPort -eq 18899)) {
    throw 'Chart order diagnostics require a dedicated reference Python port other than 18899.'
}
if ($isDiagnostic -and $ReferenceVersion -ne 'v3.15.0') {
    throw 'Chart order diagnostics require the v3.15.0 reference release.'
}
if ($ResetSwissBeforeChart -and $ChartOrderDiagnostic -notin @('Observe', 'ClearPhasis')) {
    throw 'Swiss reset requires the single-worker chart order diagnostics.'
}
if ($TraceFixtureInputs -and $ChartOrderDiagnostic -ne 'TraceWorkers') {
    throw 'Recording fixture inputs requires the dedicated worker trace.'
}
if ($Service -eq 'java' -and $JavaPort -eq $PythonPort) {
    throw 'The reference Java and Python listeners need distinct ports.'
}
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
if (-not $Runtime) {
    $Runtime = if ($ReferenceVersion -eq 'v3.15.0') {
        Join-Path $env:LOCALAPPDATA 'HorosaDesktop/embedded-runtime/9c23334f6c5a429bccbcb69b0d0e1e6e9e563be3'
    } else {
        Join-Path $workspace 'target/reference-ai-mount/runtime-v314/resources/rt'
    }
}
$runtimeRoot = (Resolve-Path -LiteralPath $Runtime).Path
$owned = Join-Path $workspace 'scripts/run-owned.py'
$supervisor = (Get-Command python.exe -CommandType Application | Select-Object -First 1).Source
$bundle = Join-Path $runtimeRoot 'rt/bundle'

Push-Location -LiteralPath $workspace
try {
    switch ($Service) {
        'python' {
            $env:XUANYU_TRACE_FIXTURE_INPUTS = if ($TraceFixtureInputs) { '1' } else { '0' }
            $project = Join-Path $runtimeRoot 'project'
            $ephemeris = Join-Path $project 'flatlib-ctrad2/flatlib/resources/swefiles'
            $env:HOROSA_CHART_PORT = [string]$PythonPort
            $env:HOROSA_SWISSEPH_PATH = $ephemeris
            $env:HOROSA_SWEPH_PATH = $ephemeris
            $env:SE_EPHE_PATH = $ephemeris
            $pathMode = @('Fast', 'Fresh') -eq $EphemerisPathMode
            $chartMode = @('Off', 'Observe', 'ClearPhasis', 'TraceWorkers') -eq $ChartOrderDiagnostic
            $swissMode = if ($ResetSwissBeforeChart) { 'ResetSwiss' } else { 'KeepSwiss' }
            $profile = "${pathMode}:${chartMode}:${swissMode}"
            if ($ReferenceVersion -eq 'v3.15.0' -or $isDiagnostic) {
                $stateName = if ($isDiagnostic) { 'python-chart-order-diagnostic' } else { 'python-state-v315' }
                if ($PythonPort -ne 18899) { $stateName = "$stateName-port-$PythonPort" }
                $pythonState = Join-Path $workspace "target/reference-ai-mount/$stateName"
                New-Item -ItemType Directory -Force -Path $pythonState | Out-Null
                $env:XUANYU_MOUNT_PYTHON_STATE = $pythonState
            }
            $bootstrap = Join-Path $PSScriptRoot 'run-reference-python.py'
            Write-Host "Reference Python $ReferenceVersion, launch profile $profile, port $PythonPort"
            $ownership = if ($PythonPort -ne 18899) { '--claim' } else { '--replace' }
            & $supervisor $owned $ownership "port-$PythonPort" -- (Join-Path $runtimeRoot 'rt/python/python.exe') -E -s -B -X utf8 $bootstrap "--horosa-reference-project=$project" "--horosa-reference-profile=$profile"
        }
        'java' {
            $stateName = if ($ReferenceVersion -eq 'v3.15.0') { 'java-state-v315' } else { 'java-state' }
            if ($JavaPort -ne 19999) { $stateName = "$stateName-port-$JavaPort" }
            $state = Join-Path $workspace "target/reference-ai-mount/$stateName"
            New-Item -ItemType Directory -Force -Path $state | Out-Null
            $env:HOROSA_DESKTOP_MONGO_OPTIONAL = '1'
            $env:HOROSA_DESKTOP_MONGO_SKIP_PING = '1'
            $env:HOROSA_MONGO_FALLBACK_DIR = Join-Path $state 'mongo-fallback'
            $classes = Join-Path $bundle 'astrostudyboot-exploded/BOOT-INF'
            $java = Join-Path $runtimeRoot 'rt/java/bin/java.exe'
            $jvm = @('-Duser.language=zh', '-Duser.country=CN', '-Duser.timezone=Asia/Shanghai', "-Duser.home=$state", '-Djava.awt.headless=true',
                '-Dhorosa.desktop.fastPath=true', '-Dhorosa.trustedRuntime=true', '-Dhorosa.mongo.serverSelectionTimeoutMS=180',
                '-Dhorosa.mongo.connectTimeoutMS=180', '-Dhorosa.mongo.readTimeoutMS=220', "-Dhorosa.log.basedir=$state",
                "-Dparamhash.cache.local.dir=$state/paramhash", '-Dparamhash.cache.enable=false', '-Dparamhash.cache.redis.enable=false',
                '-Dparamhash.cache.local.enable=false', '-Dcachehelper.needcache=false', '-Dlog4j2.disable.jmx=true', '-XX:+UseSerialGC', '-Xmx512m')
            $server = @('--server.address=127.0.0.1', "--server.port=$JavaPort", "--astrosrv=http://127.0.0.1:$PythonPort",
                '--mongodb.ip=127.0.0.1', '--mongodb.host=127.0.0.1', '--redis.ip=127.0.0.1', '--redis.pool.timeout=400',
                '--cachehelper.needcache=false', '--paramhash.cache.enable=false', '--paramhash.cache.redis.enable=false', '--paramhash.cache.local.enable=false',
                '--needtranslog=false', '--spring.main.log-startup-info=false', '--mongo.statement.log=false')
            $ownership = if ($JavaPort -ne 19999) { '--claim' } else { '--replace' }
            & $supervisor $owned $ownership "port-$JavaPort" -- $java @jvm -cp "$classes/horosa-classes.jar;$classes/lib/*" spacex.astrostudyboot.AstroStudyProgram @server
        }
        'assets' {
            & $supervisor $owned --replace port-18004 -- $supervisor -m http.server 18004 --bind 127.0.0.1 --directory (Join-Path $bundle 'dist-file')
        }
    }
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
