function Wait-HorosaRustReady {
    param(
        [Parameter(Mandatory=$true)]$Process,
        [Parameter(Mandatory=$true)][string]$Url,
        [ValidateRange(0, 3600)][int]$TimeoutSeconds = 90
    )
    $taskTimer = [Diagnostics.Stopwatch]::StartNew()
    do {
        $Process.Refresh()
        if ($Process.HasExited) {
            throw "Rust service exited before becoming ready (PID $($Process.Id))."
        }
        $taskIsReady = $false
        try {
            $taskState = Invoke-RestMethod -Uri $Url -TimeoutSec 2
            $taskIsReady = $taskState.readiness -eq $true -and $taskState.ephemeris -eq 'ready'
        } catch {
            # Connection refusal and HTTP 503 are normal while startup is in
            # progress. The next iteration also checks whether the child died.
        }
        if ($taskIsReady) {
            $Process.Refresh()
            if ($Process.HasExited) {
                throw "Rust service exited before becoming ready (PID $($Process.Id))."
            }
            return
        }
        if ($taskTimer.Elapsed.TotalSeconds -ge $TimeoutSeconds) { break }
        Start-Sleep -Milliseconds 300
    } while ($true)
    throw "Rust service did not become ready within $TimeoutSeconds seconds (PID $($Process.Id))."
}
