param(
    [string]$DataDirectory = '',
    [string]$XuanShiDirectory = '',
    [ValidateRange(1, 65535)][int]$Port = 8090,
    [switch]$Release
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'rust-service-readiness.ps1')
. (Join-Path $PSScriptRoot 'rust-service-lifecycle.ps1')
$taskWorkspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskExecutable = Join-Path $taskWorkspace $(if ($Release) { 'target/release/xuanyu-service.exe' } else { 'target/debug/xuanyu-service.exe' })
if (-not (Test-Path -LiteralPath $taskExecutable -PathType Leaf)) {
    throw "Build the service first: powershell -File scripts/build-rust-service.ps1$(if ($Release) { ' -Release' })"
}
$taskData = if ($DataDirectory.Trim()) { [IO.Path]::GetFullPath($DataDirectory) } else { Join-Path $taskWorkspace '.data' }
$taskTemporary = Join-Path $taskData '.tmp'
New-Item -ItemType Directory -Path $taskTemporary -Force | Out-Null
$taskEnvironment = @{
    XUANYU_DATA_DIR = $taskData
    XUANYU_RUST_ADDR = "127.0.0.1:$Port"
    TEMP = $taskTemporary
    TMP = $taskTemporary
}
# The bundled reference databases are immutable assets, separate from user .data.
$taskXuanShi = if ($XuanShiDirectory.Trim()) {
    [IO.Path]::GetFullPath($XuanShiDirectory)
} elseif (Test-Path Env:XUANYU_XUANSHI_DATA_DIR) {
    $env:XUANYU_XUANSHI_DATA_DIR
} else {
    Join-Path $taskWorkspace 'rust/xuanyu-core/resources/xuanshi'
}
$taskEnvironment.XUANYU_XUANSHI_DATA_DIR = $taskXuanShi
$taskDianJi = if (Test-Path Env:XUANYU_DIANJI_DATA_DIR) {
    $env:XUANYU_DIANJI_DATA_DIR
} else {
    Join-Path $taskWorkspace 'rust/xuanyu-core/resources/dianji'
}
$taskEnvironment.XUANYU_DIANJI_DATA_DIR = $taskDianJi
$taskBefore = @{}
$taskServicePid = 0
$taskServicePidRef = [ref]$taskServicePid
foreach ($taskName in $taskEnvironment.Keys) {
    $taskBefore[$taskName] = [Environment]::GetEnvironmentVariable($taskName, 'Process')
}
try {
    foreach ($taskName in $taskEnvironment.Keys) {
        [Environment]::SetEnvironmentVariable($taskName, $taskEnvironment[$taskName], 'Process')
    }
    # SQLite sort files use CREATE_NEW + DELETE_ON_CLOSE. Some Windows Temp
    # policies reject that combination even when ordinary Temp writes work.
    # A service-owned directory avoids changing the user's global environment.
    $taskRecord = Start-XuanyuRustManaged -Workspace $taskWorkspace -DataDirectory $taskData -Port $Port `
        -Executable $taskExecutable -WaitReady {
            param($process)
            Wait-XuanyuRustReady -Process $process -Url "http://127.0.0.1:$Port/health/ready"
            $taskServicePidRef.Value = Get-XuanyuRustListenerProcessId $process $taskExecutable $Port
        }
} finally {
    foreach ($taskName in $taskBefore.Keys) {
        [Environment]::SetEnvironmentVariable($taskName, $taskBefore[$taskName], 'Process')
    }
}
[PSCustomObject]@{
    ProcessId = $taskServicePid
    SupervisorProcessId = $taskRecord.pid
    Url = "http://127.0.0.1:$Port"
    DataDirectory = $taskData
    ErrorLog = $taskRecord.errorLog
}
