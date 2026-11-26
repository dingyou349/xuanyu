param([Parameter(Mandatory=$true)][int]$ProcessId, [Parameter(Mandatory=$true)][int]$Port)
$ErrorActionPreference = 'Stop'
try {
    $process = Get-Process -Id $ProcessId -ErrorAction Stop
    if (-not $process.Path) { throw 'Executable path unavailable' }
    $path = [System.IO.Path]::GetFullPath($process.Path)
    $ticks = $process.StartTime.ToUniversalTime().Ticks.ToString()
    # The owned-runner child may have a reduced PowerShell module path where
    # Get-FileHash is unavailable. Compute the same SHA-256 directly through
    # .NET so identity verification is independent of optional cmdlets.
    $sha256 = [System.Security.Cryptography.SHA256]::Create()
    try {
        $stream = [System.IO.File]::OpenRead($path)
        try {
            $hash = ([System.BitConverter]::ToString($sha256.ComputeHash($stream))).Replace('-', '').ToLowerInvariant()
        } finally { $stream.Dispose() }
    } finally { $sha256.Dispose() }
    $listeners = @(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction Stop | ForEach-Object {
        [ordered]@{ address = [string]$_.LocalAddress; pid = [int]$_.OwningProcess; port = [int]$_.LocalPort }
    })
    $again = Get-Process -Id $ProcessId -ErrorAction Stop
    if ($again.StartTime.ToUniversalTime().Ticks.ToString() -ne $ticks -or
        [System.IO.Path]::GetFullPath($again.Path) -ne $path) { throw 'Process changed while inspected' }
    [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
    [Console]::WriteLine((([ordered]@{ pid = $ProcessId; port = $Port; startTicks = $ticks; executablePath = $path;
        sha256 = $hash; listeners = $listeners }) | ConvertTo-Json -Depth 5 -Compress))
    exit 0
} catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }
