param([ValidateRange(1,65535)][int]$Port = 5176, [string]$GatewayOrigin = 'http://127.0.0.1:8091', [switch]$Development)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'local-processes.ps1')
function Get-XuanyuStatePath { param([string]$Workspace) return Join-Path $Workspace ('.data\owned-web-preview-' + $Port + '.json') }
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$entry = Join-Path $workspace 'web\node_modules\vite\bin\vite.js'
$node = (Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$python = (Get-Command python -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
if (-not $Development -and -not (Test-Path -LiteralPath (Join-Path $workspace 'web\dist\index.html') -PathType Leaf)) { throw 'Build web/dist before starting the production preview.' }
$viteMode = if ($Development) { 'dev' } else { 'preview' }
$origin = [Uri]$GatewayOrigin
if ($origin.Scheme -ne 'http' -or $origin.Host -notin @('127.0.0.1','localhost','::1') -or $origin.UserInfo -or $origin.PathAndQuery -ne '/' -or $origin.Fragment) { throw 'GatewayOrigin must be a plain HTTP loopback origin.' }
$lock = Enter-XuanyuLocalLock $workspace
try {
    foreach ($record in @(Get-XuanyuProcessRecords $workspace)) {
        $live = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + [int]$record.pid) -ErrorAction SilentlyContinue
        if ($live -and -not (Test-ProcessOwnership $record $live $workspace)) { throw 'Saved preview ownership changed; refusing replacement.' }
    }
    Stop-XuanyuOwnedProcesses $workspace
    if (@(Get-XuanyuProcessRecords $workspace).Count -gt 0) { throw 'Previous preview was not safely stopped.' }
    $chosenPort = $Port
    try {
        Wait-XuanyuPortsReleased @($Port) -TimeoutSeconds 5
    } catch {
        $fallbackEnabled = -not ($env:XUANYU_PORT_FALLBACK -in @('0', 'false', 'off', 'no'))
        $fallbackRange = 20
        if ($env:XUANYU_PORT_FALLBACK_RANGE -match '^\d+$') { $fallbackRange = [int]$env:XUANYU_PORT_FALLBACK_RANGE }
        $chosenPort = Resolve-XuanyuLoopbackPort -PreferredPort $Port -Fallback $fallbackEnabled -Range $fallbackRange -AllowEphemeral $true -ExcludePorts @([int]$origin.Port)
        Write-Warning ("Preferred web port $Port is held by another process; using fallback port $chosenPort")
    }
    try {
        $viteEnv = @{ XUANYU_GATEWAY_TARGET = $GatewayOrigin }
        if ($Development) { $viteEnv.XUANYU_LOCAL_CLOUD_DEV = '1' }
        $record = Start-XuanyuOwnedProcess $workspace ('web-preview-' + $chosenPort) $node @($entry,$viteMode,'web','--host','127.0.0.1','--port',[string]$chosenPort,'--strictPort','--clearScreen','false') $workspace -Environment $viteEnv -Supervisor $python -Port $chosenPort
        Wait-XuanyuHttp "http://127.0.0.1:$chosenPort/" 30
        $matched = $false
        foreach ($listener in @(Get-NetTCPConnection -State Listen -LocalPort $chosenPort -ErrorAction SilentlyContinue)) {
            $child = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + [int]$listener.OwningProcess) -ErrorAction SilentlyContinue
            if ($listener.LocalAddress -eq '127.0.0.1' -and $child -and [int]$child.ParentProcessId -eq [int]$record.pid -and
                $child.ExecutablePath -ieq $node -and $child.CommandLine.IndexOf($entry, [StringComparison]::OrdinalIgnoreCase) -ge 0) { $matched = $true }
        }
        if (-not $matched) { throw 'Preview listener does not belong to the launched process.' }
        Complete-XuanyuLocalHandoffs
        Write-Host "Vite $viteMode ready at http://127.0.0.1:$chosenPort/ (gateway $GatewayOrigin)"
    } catch { Stop-XuanyuOwnedProcesses $workspace; throw }
} finally { try { Close-XuanyuLocalHandoffs } finally { Exit-XuanyuLocalLock $lock } }
