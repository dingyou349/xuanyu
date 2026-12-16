param([ValidateRange(1, 65535)][int]$Port = 8092, [string]$SkillOrigin = '')
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'backend-gateway-lifecycle.ps1')
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$entry = Join-Path $workspace 'backend\gateway\main.mjs'
$node = (Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$python = (Get-Command python -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
if (-not (Test-Path -LiteralPath $entry -PathType Leaf)) { throw 'Gateway entry is missing.' }
$lock = Enter-XuanyuLocalLock $workspace
try {
    $records = @(Get-XuanyuProcessRecords $workspace)
    foreach ($record in $records) {
        $live = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + [int]$record.pid) -ErrorAction SilentlyContinue
        if ($live -and -not (Test-ProcessOwnership $record $live $workspace)) { throw 'Saved gateway ownership changed; refusing to replace it.' }
    }
    if ($records.Count -gt 0) {
        Stop-XuanyuOwnedProcesses $workspace
        if (@(Get-XuanyuProcessRecords $workspace).Count -gt 0) { throw 'The previous gateway could not be safely stopped.' }
    }
    Wait-XuanyuPortsReleased @($Port) -TimeoutSeconds $(if ($records.Count -gt 0) { 5 } else { 0 })
    try {
        $record = Start-XuanyuOwnedProcess $workspace 'backend-gateway' $node @($entry) $workspace `
            -Environment @{ XUANYU_GATEWAY_PORT = [string]$Port; XUANYU_GATEWAY_SKILL_ORIGIN = $SkillOrigin } -Supervisor $python -Port $Port
        Wait-XuanyuHttp "http://127.0.0.1:$Port/health/live" 20
        Confirm-XuanyuGatewayListener $record $node $entry $Port
        Complete-XuanyuLocalHandoffs
        Write-Host "Backend gateway ready at http://127.0.0.1:$Port/"
    } catch { Stop-XuanyuOwnedProcesses $workspace; throw }
} finally {
    try { Close-XuanyuLocalHandoffs } finally { Exit-XuanyuLocalLock $lock }
}
