param([Parameter(Mandatory=$true)][string]$TestFile, [Parameter(Mandatory=$true)][string]$Report)
$ErrorActionPreference = 'Stop'
try {
    # This project currently uses the Pester 3/4 syntax. Refuse other major
    # versions rather than pretending their result objects have this schema.
    $module = Get-Module -ListAvailable Pester | Where-Object { $_.Version.Major -ge 3 -and $_.Version.Major -lt 5 } |
        Sort-Object Version -Descending | Select-Object -First 1
    if (-not $module) { [Console]::Error.WriteLine('PESTER_COMPATIBLE_MODULE_MISSING'); exit 42 }
    Import-Module $module.Path -Force
    $result = Invoke-Pester -Script $TestFile -PassThru
    if ($null -eq $result -or $null -eq $result.TestResult) { throw 'Pester result is incomplete' }
    $cases = @($result.TestResult | ForEach-Object {
        $status = switch ($_.Result) { 'Passed' { 'passed' } 'Failed' { 'failed' } 'Skipped' { 'skipped' }
            'Pending' { 'todo' } 'Inconclusive' { 'todo' } default { throw "Unknown Pester result: $($_.Result)" } }
        [ordered]@{ name = (@($_.Describe, $_.Context, $_.Name) | Where-Object { $_ }) -join ' / '; status = $status;
            detail = if ($_.FailureMessage) { [string]$_.FailureMessage } else { '' } }
    })
    $counts = [ordered]@{ collected = [int]$result.TotalCount; passed = [int]$result.PassedCount;
        failed = [int]$result.FailedCount; skipped = [int]$result.SkippedCount;
        todo = @($cases | Where-Object { $_.status -eq 'todo' }).Count; cancelled = 0 }
    $reportValue = [ordered]@{ version = 1; complete = $true; pesterVersion = [string]$module.Version; counts = $counts; cases = $cases }
    $json = $reportValue | ConvertTo-Json -Depth 8
    $encoding = New-Object System.Text.UTF8Encoding($false)
    $stream = New-Object System.IO.FileStream($Report, [System.IO.FileMode]::CreateNew)
    try { $writer = New-Object System.IO.StreamWriter($stream, $encoding); try { $writer.Write($json); $writer.Write("`n") } finally { $writer.Dispose() } }
    finally { $stream.Dispose() }
    if ($counts.failed -gt 0) { exit 1 }
    exit 0
} catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }
