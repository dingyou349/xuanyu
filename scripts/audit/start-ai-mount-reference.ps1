param(
    [Parameter(Mandatory)][ValidateSet('python', 'java', 'assets')][string]$Service,
    [ValidateSet('v3.14.0', 'v3.15.0')][string]$ReferenceVersion = 'v3.14.0',
    [string]$Runtime = $env:HOROSA_REFERENCE_RUNTIME
)
$ErrorActionPreference = 'Stop'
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
            $project = Join-Path $runtimeRoot 'project'
            $ephemeris = Join-Path $project 'flatlib-ctrad2/flatlib/resources/swefiles'
            $env:HOROSA_CHART_PORT = '18899'
            $env:HOROSA_EPHE_PATH_FASTPATH = '0'
            $env:HOROSA_SWISSEPH_PATH = $ephemeris
            $env:HOROSA_SWEPH_PATH = $ephemeris
            $env:SE_EPHE_PATH = $ephemeris
            $env:HOROSA_MOUNT_PINNED_PROJECT = $project
            if ($ReferenceVersion -eq 'v3.15.0') {
                $pythonState = Join-Path $workspace 'target/reference-ai-mount/python-state-v315'
                New-Item -ItemType Directory -Force -Path $pythonState | Out-Null
                $env:HOROSA_MOUNT_PYTHON_STATE = $pythonState
            }
            # Use only the packaged Python modules and keep browser MIME lookup
            # independent of the machine's Windows registry.
            $bootstrap = @'
import mimetypes, os, runpy, sys
from pathlib import Path
mimetypes.MimeTypes.read_windows_registry = lambda self, strict=True: None
project = Path(os.environ['HOROSA_MOUNT_PINNED_PROJECT'])
os.chdir(os.environ.get('HOROSA_MOUNT_PYTHON_STATE') or project)
sys.path[:] = [item for item in sys.path if item not in ('', os.getcwd(), str(project))]
sys.path[0:0] = [str(project / item) for item in ('astropy', 'flatlib-ctrad2', 'vendor')]
runpy.run_path(str(project / 'astropy/websrv/webchartsrv.py'), run_name='__main__')
'@
            & $supervisor $owned --replace port-18899 -- (Join-Path $runtimeRoot 'rt/python/python.exe') -E -s -B -X utf8 -c $bootstrap
        }
        'java' {
            $stateName = if ($ReferenceVersion -eq 'v3.15.0') { 'java-state-v315' } else { 'java-state' }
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
            $server = @('--server.address=127.0.0.1', '--server.port=19999', '--astrosrv=http://127.0.0.1:18899',
                '--mongodb.ip=127.0.0.1', '--mongodb.host=127.0.0.1', '--redis.ip=127.0.0.1', '--redis.pool.timeout=400',
                '--cachehelper.needcache=false', '--paramhash.cache.enable=false', '--paramhash.cache.redis.enable=false', '--paramhash.cache.local.enable=false',
                '--needtranslog=false', '--spring.main.log-startup-info=false', '--mongo.statement.log=false')
            & $supervisor $owned --replace port-19999 -- $java @jvm -cp "$classes/horosa-classes.jar;$classes/lib/*" spacex.astrostudyboot.AstroStudyProgram @server
        }
        'assets' {
            & $supervisor $owned --replace port-18004 -- $supervisor -m http.server 18004 --bind 127.0.0.1 --directory (Join-Path $bundle 'dist-file')
        }
    }
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
