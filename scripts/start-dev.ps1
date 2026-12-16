param(
    [ValidateRange(1, 65535)][int]$Port = 5173,
    [ValidateRange(1, 65535)][int]$BackendPort = 8091,
    [switch]$SkipBuild,
    [switch]$Preview
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'local-processes.ps1')
function Get-XuanyuStatePath { param([string]$Workspace) return Join-Path $Workspace '.data\owned-dev-cloud.json' }

$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$cloudDir = Join-Path $workspace 'backend\cloud-go'
$entry = Join-Path $cloudDir 'dist\xuanyu-cloud.exe'
$go = (Get-Command go.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$python = (Get-Command python -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source

if (-not $SkipBuild -or -not (Test-Path -LiteralPath $entry -PathType Leaf)) {
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $entry) | Out-Null
    & $go -C $cloudDir build -o $entry ./cmd/xuanyu-cloud
    if ($LASTEXITCODE -ne 0) { throw 'xuanyu-cloud build failed.' }
}
if (-not (Test-Path -LiteralPath $entry -PathType Leaf)) {
    throw 'xuanyu-cloud binary is missing.'
}

$lock = Enter-XuanyuLocalLock $workspace
try {
    $records = @(Get-XuanyuProcessRecords $workspace)
    foreach ($record in $records) {
        $live = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + [int]$record.pid) -ErrorAction SilentlyContinue
        if ($live -and -not (Test-ProcessOwnership $record $live $workspace)) {
            throw 'Saved xuanyu-cloud ownership changed; refusing replacement.'
        }
    }
    if ($records.Count -gt 0) {
        Stop-XuanyuOwnedProcesses $workspace
        if (@(Get-XuanyuProcessRecords $workspace).Count -gt 0) {
            throw 'Previous xuanyu-cloud instance was not safely stopped.'
        }
    }
    try {
        Wait-XuanyuPortsReleased @($BackendPort) -TimeoutSeconds $(if ($records.Count -gt 0) { 5 } else { 0 })
    } catch {
        if (-not (Test-XuanyuHttpHealth "http://127.0.0.1:$BackendPort/api/v1/health" 'xuanyu-cloud')) {
            # Preferred port is held by a third-party app; never stop it — select a clean fallback port instead.
            Write-Warning ('Preferred backend port ' + $BackendPort + ' is held by another process; selecting fallback port.')
        }
    }
$chosenBackendPort = $BackendPort
$reusedHealthyBackend = $false
if (-not (Test-XuanyuLoopbackPortFree $BackendPort)) {
    if (Test-XuanyuHttpHealth "http://127.0.0.1:$BackendPort/api/v1/health" 'xuanyu-cloud') {
        $reusedHealthyBackend = $true
        Write-Host "Reusing healthy unified backend (xuanyu-cloud) at http://127.0.0.1:$BackendPort/"
    } else {
        $fallbackEnabled = -not ($env:XUANYU_PORT_FALLBACK -in @('0', 'false', 'off', 'no'))
        $fallbackRange = 20
        if ($env:XUANYU_PORT_FALLBACK_RANGE -match '^\d+$') { $fallbackRange = [int]$env:XUANYU_PORT_FALLBACK_RANGE }
        $chosenBackendPort = Resolve-XuanyuLoopbackPort -PreferredPort $BackendPort -Fallback $fallbackEnabled -Range $fallbackRange -AllowEphemeral $true -ExcludePorts @($Port)
        Write-Warning ("Preferred backend port $BackendPort is occupied; using fallback http://127.0.0.1:$chosenBackendPort/")
    }
}
if (-not $reusedHealthyBackend) {
    $backendEnv = @{
        NODE_ENV = 'development'
        HOST = '127.0.0.1'
        XUANYU_BIND_ADDRESS = '127.0.0.1'
        PORT = [string]$chosenBackendPort
        XUANYU_PORT = [string]$chosenBackendPort
        XUANYU_PORT_FALLBACK = 'off'
        XUANYU_LOCAL_MODEL_TRANSPORT = '1'
        XUANYU_DEV_SANDBOX_PAY = '1'
    }
    try {
        $backendRecord = Start-XuanyuOwnedProcess $workspace 'dev-xuanyu-cloud' $entry @() $workspace -Environment $backendEnv -Supervisor $python -Port $chosenBackendPort
        Wait-XuanyuHttp "http://127.0.0.1:$chosenBackendPort/api/v1/health" 45
        $null = Write-XuanyuEndpointManifest -Workspace $workspace -Service 'xuanyu-cloud' -PreferredPort $BackendPort -Port $chosenBackendPort -OwnerPid ([int]$backendRecord.pid)
        Complete-XuanyuLocalHandoffs
        Write-Host "Unified backend (xuanyu-cloud) ready at http://127.0.0.1:$chosenBackendPort/"
    } catch {
        Stop-XuanyuOwnedProcesses $workspace
        throw
    }
}
} finally {
    try { Close-XuanyuLocalHandoffs } finally { Exit-XuanyuLocalLock $lock }
}

$webArgs = @{ Port = $Port; GatewayOrigin = "http://127.0.0.1:$chosenBackendPort" }
if (-not $Preview) { $webArgs['Development'] = $true }
& (Join-Path $PSScriptRoot 'start-web-preview.ps1') @webArgs
if ($LASTEXITCODE -ne 0) { throw 'Failed to start web preview/dev server.' }
