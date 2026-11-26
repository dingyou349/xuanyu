. (Join-Path $PSScriptRoot '..\rust-service-readiness.ps1')
. (Join-Path $PSScriptRoot '..\rust-service-lifecycle.ps1')

Describe 'Rust service startup readiness' {
    BeforeEach {
        $script:process = [pscustomobject]@{ Id = 12345; HasExited = $false }
        $script:process | Add-Member -MemberType ScriptMethod -Name Refresh -Value {}
        Mock Start-Sleep {}
    }

    It 'waits through connection errors and incomplete readiness before returning' {
        $script:attempts = 0
        Mock Invoke-RestMethod {
            $script:attempts++
            if ($script:attempts -eq 1) { throw 'connection refused' }
            if ($script:attempts -eq 2) { return @{ readiness = $false; ephemeris = 'error' } }
            return @{ readiness = $true; ephemeris = 'ready' }
        }
        Wait-HorosaRustReady -Process $script:process -Url 'http://127.0.0.1:9999/health/ready' -TimeoutSeconds 2
        $script:attempts | Should Be 3
        Assert-MockCalled Invoke-RestMethod -Times 3 -Exactly -Scope It
    }

    It 'does not report success if the service never becomes ready' {
        Mock Invoke-RestMethod { return @{ readiness = $false; ephemeris = 'error' } }
        { Wait-HorosaRustReady -Process $script:process -Url 'http://127.0.0.1:9999/health/ready' -TimeoutSeconds 0 } | Should Throw 'did not become ready'
        Assert-MockCalled Invoke-RestMethod -Times 1 -Exactly -Scope It
    }

    It 'reports an exited child instead of waiting until timeout' {
        $script:process.HasExited = $true
        Mock Invoke-RestMethod { throw 'must not probe an exited child' }
        { Wait-HorosaRustReady -Process $script:process -Url 'http://127.0.0.1:9999/health/ready' -TimeoutSeconds 2 } | Should Throw 'exited'
        Assert-MockCalled Invoke-RestMethod -Times 0 -Exactly -Scope It
    }

    It 'rejects a response if the child exits during the probe' {
        Mock Invoke-RestMethod {
            $script:process.HasExited = $true
            return @{ readiness = $true; ephemeris = 'ready' }
        }
        { Wait-HorosaRustReady -Process $script:process -Url 'http://127.0.0.1:9999/health/ready' -TimeoutSeconds 2 } | Should Throw 'exited'
    }
}

Describe 'Rust service development logs' {
    It 'reuses the same pair on restart and separates ports' {
        $script:logPaths = @()
        Mock Invoke-HorosaRustLocked { & $Action }
        Mock Read-HorosaRustRecord { $null }
        Mock Wait-HorosaPortsReleased {}
        Mock New-HorosaHandoff {
            [pscustomobject]@{
                parentId = $PID
                parentStarted = 'fixture'
                commitName = 'fixture-commit'
                acceptedName = 'fixture-accepted'
                stopName = 'fixture-stop'
                commit = [Threading.ManualResetEvent]::new($false)
                accepted = [Threading.ManualResetEvent]::new($true)
                stop = [Threading.ManualResetEvent]::new($false)
            }
        }
        Mock Save-HorosaRustRecord {}
        Mock Start-Process {
            $script:logPaths += [pscustomobject]@{ output = $RedirectStandardOutput; error = $RedirectStandardError }
            $process = [pscustomobject]@{ Id = 12345; Handle = 1; StartTime = [datetime]::UtcNow }
            $process | Add-Member -MemberType ScriptMethod -Name Dispose -Value {}
            $process
        }

        $workspace = Join-Path (Get-PSDrive TestDrive).Root 'workspace'
        $options = @{
            Workspace = $workspace
            DataDirectory = Join-Path (Get-PSDrive TestDrive).Root 'isolated-data'
            Supervisor = (Get-Process -Id $PID).Path
            Executable = (Get-Process -Id $PID).Path
            WaitReady = {}
        }
        $first = Start-HorosaRustManaged @options -Port 39081
        $next = Start-HorosaRustManaged @options -Port 39081
        $other = Start-HorosaRustManaged @options -Port 39082

        $first.errorLog | Should Be (Join-Path $workspace '.data\logs\rust-service-39081.err.log')
        $next.errorLog | Should Be $first.errorLog
        $other.errorLog | Should Not Be $first.errorLog
        $script:logPaths[0].output | Should Be (Join-Path $workspace '.data\logs\rust-service-39081.out.log')
        $script:logPaths[1].output | Should Be $script:logPaths[0].output
        $script:logPaths[2].output | Should Not Be $script:logPaths[0].output
    }
}
