#requires -Version 5.1
<#
.SYNOPSIS
  多技法批量验证：fast=仅改动技法; batch=全部本批技法和相关前端; final=唯一完整验收。
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/verify-technique-batch.ps1 -Stage fast -RustFilters "india_rectification_scan::tests,india_prashna::tests"
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/verify-technique-batch.ps1 -Stage batch -RustFilters "india_rectification_scan::tests,india_prashna::tests" -FrontendTests "tests/vedic-rectification-scan-native.test.tsx,tests/vedic-prashna-unified-native.test.tsx"
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/verify-technique-batch.ps1 -Stage final -FrontendTests "tests/vedic-rectification-scan-native.test.tsx,tests/vedic-prashna-unified-native.test.tsx"
#>
[CmdletBinding()]
param(
    [ValidateSet("fast", "batch", "final")]
    [string]$Stage = "batch",
    [string[]]$RustFilters = @(),
    [string[]]$FrontendTests = @(),
    [switch]$FullFrontend,
    [switch]$PlanOnly,
    [string]$ReportPath = "",
    [string]$CargoPath = ""
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$repo = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$manifest = Join-Path $repo "web/src-tauri/Cargo.toml"
$web = Join-Path $repo "web"
if (!(Test-Path -LiteralPath $manifest) -or !(Test-Path -LiteralPath (Join-Path $web "package.json"))) {
    throw "找不到 Cargo.toml/package.json：请使用本仓库内的验证脚本。"
}

function Normalize-Selections([string[]]$items) {
    $out = New-Object 'System.Collections.Generic.List[string]'
    foreach ($item in $items) {
        foreach ($part in ($item -split '[,;]')) {
            $value = $part.Trim()
            if ($value.Length -gt 0 -and !$out.Contains($value)) { $out.Add($value) }
        }
    }
    return $out.ToArray()
}
$rustTests = @(Normalize-Selections $RustFilters)
$uiTests = @(Normalize-Selections $FrontendTests)
if ($Stage -ne "final" -and $rustTests.Count -eq 0 -and $uiTests.Count -eq 0) {
    throw "fast/batch 须传入 -RustFilters 或 -FrontendTests，不会误运行全库。"
}
if ($Stage -eq "final" -and !$FullFrontend -and $uiTests.Count -eq 0) {
    throw "final 必须选择 -FrontendTests，或显式 -FullFrontend。"
}
if ($FullFrontend -and $uiTests.Count -gt 0) {
    throw "不能同时选择 -FullFrontend 与 -FrontendTests，避免重复运行。"
}
if ($CargoPath -ne "") {
    $cargo = $CargoPath
} elseif (Get-Command cargo -ErrorAction SilentlyContinue) {
    $cargo = (Get-Command cargo).Source
} elseif (Test-Path -LiteralPath (Join-Path $env:USERPROFILE ".cargo/bin/cargo.exe")) {
    $cargo = Join-Path $env:USERPROFILE ".cargo/bin/cargo.exe"
} else {
    throw "未找到 Cargo；请传入 -CargoPath。"
}
$pnpm = (Get-Command pnpm -ErrorAction SilentlyContinue)
if ($null -eq $pnpm -and ($Stage -eq "final" -or $Stage -eq "batch" -or $uiTests.Count -gt 0)) {
    throw "未找到 pnpm，请安装并确认 web 目录依赖。"
}
$pnpmExe = if ($null -ne $pnpm) { $pnpm.Source } else { "" }
$started = (Get-Date).ToUniversalTime().ToString("o")
$steps = New-Object 'System.Collections.Generic.List[object]'
$success = $false
$total = [Diagnostics.Stopwatch]::StartNew()

function Run-Step([string]$name, [string]$exe, [string[]]$arguments) {
    $printable = ($arguments | ForEach-Object {
        if ($_ -match '\s') { '"' + $_ + '"' } else { $_ }
    }) -join " "
    Write-Host ("[{0}] {1} {2}" -f $Stage, $exe, $printable)
    if ($PlanOnly) { return }
    $clock = [Diagnostics.Stopwatch]::StartNew()
    & $exe @arguments
    $code = $LASTEXITCODE
    $clock.Stop()
    $steps.Add([pscustomobject]@{
        phase = $name
        seconds = [Math]::Round($clock.Elapsed.TotalSeconds, 2)
        exitCode = $code
    })
    Write-Host ("[{0}] {1}: {2:n2}s; exit={3}" -f $Stage, $name, $clock.Elapsed.TotalSeconds, $code)
    if ($code -ne 0) { throw ("{0} 失败 (exit={1})，停止后续步骤。" -f $name, $code) }
}
# cargo test --lib <typo> exits 0 with "running 0 tests".
# Resolve requested substring filters against the actual libtest registry,
# once per batch, before accepting any targeted test result.
function Validate-Rust-Names() {
    if ($PlanOnly -or $rustTests.Count -eq 0) { return }
    Write-Host ("[{0}] 正在验证 {1} 个 Rust 过滤器确实匹配测试用例" -f $Stage, $rustTests.Count)
    $clock = [Diagnostics.Stopwatch]::StartNew()
    $listing = @(& $cargo test --manifest-path $manifest --lib -- --list)
    $code = $LASTEXITCODE
    if ($code -ne 0) { throw ("列出 Rust 测试失败: exit={0}" -f $code) }
    $names = @($listing | Where-Object { $_ -match ': test$' } | ForEach-Object {
        $_.Substring(0, $_.Length - 6)
    })
    if ($names.Count -eq 0) { throw "Rust 测试清单为空；拒绝零测试通过。" }
    foreach ($filter in $rustTests) {
        $matched = $false
        foreach ($name in $names) {
            if ($name.Contains($filter)) { $matched = $true; break }
        }
        if (!$matched) { throw ("Rust 过滤器未命中任何测试: {0}" -f $filter) }
    }
    $clock.Stop()
    $steps.Add([pscustomobject]@{
        phase = "rust-filter-inventory"
        seconds = [Math]::Round($clock.Elapsed.TotalSeconds, 2)
        exitCode = 0
        registeredTests = $names.Count
    })
}
try {
    if ($Stage -eq "final") {
        # One entire library regression, not one per implemented technique.
        Run-Step "rust-all" $cargo @("test", "--manifest-path", $manifest, "--lib")
    } else {
        # Cargo reuses the same target/debug and test binary across filters.
        Validate-Rust-Names
        foreach ($filter in $rustTests) {
            Run-Step ("rust:" + $filter) $cargo @("test", "--manifest-path", $manifest, "--lib", $filter)
        }
    }
    if ($Stage -eq "batch") {
        Run-Step "typescript" $pnpmExe @("--dir", $web, "typecheck")
    }
    if ($FullFrontend) {
        Run-Step "vitest-all" $pnpmExe @("--dir", $web, "exec", "vitest", "run")
    } elseif ($uiTests.Count -gt 0) {
        Run-Step "vitest-scoped" $pnpmExe (@("--dir", $web, "exec", "vitest", "run") + $uiTests)
    }
    if ($Stage -eq "final") {
        # web/package.json build already does tsc --noEmit; do not repeat.
        Run-Step "typescript-and-production-build" $pnpmExe @("--dir", $web, "build")
    }
    $success = $true
} finally {
    $total.Stop()
    $summary = [ordered]@{
        stage = $Stage
        dryRun = [bool]$PlanOnly
        startedUtc = $started
        completedUtc = (Get-Date).ToUniversalTime().ToString("o")
        passed = ($success -and !$PlanOnly)
        durationSeconds = [Math]::Round($total.Elapsed.TotalSeconds, 2)
        rustFilters = @($rustTests)
        frontendTests = @($uiTests)
        fullFrontend = [bool]$FullFrontend
        steps = @($steps.ToArray())
    }
    if ($ReportPath.Trim().Length -gt 0) {
        $dest = if ([IO.Path]::IsPathRooted($ReportPath)) {
            $ReportPath
        } else { Join-Path $repo $ReportPath }
        $folder = Split-Path -Parent $dest
        if ($folder -and !(Test-Path -LiteralPath $folder)) {
            New-Item -ItemType Directory -Path $folder -Force | Out-Null
        }
        ($summary | ConvertTo-Json -Depth 6) | Set-Content -LiteralPath $dest -Encoding UTF8
        Write-Host ("报告: " + $dest)
    }
    $label = if ($PlanOnly) { "仅列计划，未执行" } elseif ($success) { "通过" } else { "未通过" }
    Write-Host ("阶段 {0}; 总耗时 {1:n2}s; 已执行 {2} 项" -f $label, $total.Elapsed.TotalSeconds, $steps.Count)
}
