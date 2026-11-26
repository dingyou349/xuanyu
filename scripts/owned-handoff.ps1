Set-StrictMode -Version Latest

function New-HorosaHandoff {
    # The caller retains these handles until it has saved the process identity
    # and confirmed readiness. If it dies earlier, the supervisor observes the
    # original caller's process handle and tears down the pending job.
    $token = [guid]::NewGuid().ToString('N')
    $prefix = 'Global\HorosaOwned-' + $token
    $commit = [Threading.EventWaitHandle]::new($false, [Threading.EventResetMode]::ManualReset, ($prefix + '-commit'))
    try {
        $accepted = [Threading.EventWaitHandle]::new($false, [Threading.EventResetMode]::ManualReset, ($prefix + '-accepted'))
        try {
            $stop = [Threading.EventWaitHandle]::new($false, [Threading.EventResetMode]::ManualReset, ($prefix + '-stop'))
        } catch { $accepted.Dispose(); throw }
    } catch { $commit.Dispose(); throw }
    $parent = [Diagnostics.Process]::GetCurrentProcess()
    try {
        return [pscustomobject]@{
            parentId = $parent.Id
            parentStarted = $parent.StartTime.ToUniversalTime().ToFileTimeUtc().ToString()
            commitName = $prefix + '-commit'; acceptedName = $prefix + '-accepted'; stopName = $prefix + '-stop'
            commit = $commit; accepted = $accepted; stop = $stop
        }
    } catch {
        $commit.Dispose(); $accepted.Dispose(); $stop.Dispose()
        throw
    } finally { $parent.Dispose() }
}

function Get-HorosaHandoffArguments {
    param($Handoff)
    return @('--handoff', [string]$Handoff.parentId, [string]$Handoff.parentStarted,
             [string]$Handoff.commitName, [string]$Handoff.acceptedName, '--stop-signal', [string]$Handoff.stopName)
}

function Complete-HorosaHandoff {
    param($Handoff)
    if (-not $Handoff.commit.Set()) { throw 'Could not commit service ownership.' }
    if (-not $Handoff.accepted.WaitOne([TimeSpan]::FromSeconds(10))) {
        throw 'Service supervisor did not acknowledge ownership; startup was not completed.'
    }
}

function Close-HorosaHandoff {
    param($Handoff)
    if ($Handoff) {
        $Handoff.commit.Dispose()
        $Handoff.accepted.Dispose()
        $Handoff.stop.Dispose()
    }
}

function Stop-HorosaSupervisor {
    param([Diagnostics.Process]$Process, [string]$SignalName)
    if ($SignalName -notmatch '^Global\\HorosaOwned-[0-9a-f]{32}-stop$') { throw 'Invalid supervisor stop signal.' }
    try { $signal = [Threading.EventWaitHandle]::OpenExisting($SignalName) }
    catch {
        $Process.Refresh()
        if ($Process.HasExited) { return }
        throw 'The verified supervisor has no stop signal; it was not terminated.'
    }
    try {
        if (-not $signal.Set()) { throw 'Could not signal the service supervisor.' }
        if (-not $Process.WaitForExit(15000)) { throw 'Service supervisor did not finish its cleanup.' }
        if ($Process.ExitCode -ne 0) { throw 'Service supervisor reported that its cleanup failed.' }
    } finally { $signal.Dispose() }
}

function Wait-HorosaPortsReleased {
    param([int[]]$Ports, [int]$TimeoutSeconds=5)
    $deadline = [datetime]::UtcNow.AddSeconds($TimeoutSeconds)
    foreach ($port in $Ports) {
        do {
            # Do not treat a failed or unavailable PowerShell networking
            # provider as evidence that the port is free.
            $listeners = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
            $occupied = @($listeners | Where-Object { $_.Port -eq $port })
            if ($occupied.Count -eq 0) { break }
            if ([datetime]::UtcNow -ge $deadline) { throw ('Port still in use: ' + $port + '; no unknown process was stopped.') }
            Start-Sleep -Milliseconds 100
        } while ($true)
    }
}
