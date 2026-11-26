# Build the local Rust service (horosa-service).
#
# WHY THIS SCRIPT EXISTS
# ----------------------
# On this machine a *clean* MSVC build of the C dependencies (horosa-ephe /
# libsqlite3-sys) fails with:
#
#   cl : Command line error D8050 : cannot execute "<...>\c1.dll":
#        failed to parse the command line semicolon record
#
# cc-rs only forwards stderr while MSVC writes its errors to stdout, so cargo
# reports "exit code 2" with an empty stderr and no hint. Everything that could
# be controlled was ruled out experimentally: header directories (the identical
# cl command line succeeds when run by hand), PATH length, TEMP/TMP, INCLUDE/LIB
# contents, Git Bash environment variables, a minimal environment block, -Z7
# debug info, jobserver variables, the sandbox, and the working directory.
#
# WORKAROUND
# ----------
# Build the C dependencies with clang-cl, which does not spawn c1.dll. Verified
# end to end on this machine:
#   * cargo test -p horosa-service --lib          -> 29 passed / 0 failed
#   * cargo test -p horosa-service --test storage -> 8 passed / 0 failed
#   * the service serves real traffic (SQLite + Swiss Ephemeris + all endpoints)
#
# USAGE
# -----
#   powershell -File scripts/build-rust-service.ps1
#   powershell -File scripts/build-rust-service.ps1 -Test
#   powershell -File scripts/build-rust-service.ps1 -Release  # optimized service
#   powershell -File scripts/build-rust-service.ps1 -Msvc   # plain MSVC instead
param(
    [switch]$Test,
    [switch]$Msvc,
    [switch]$Release
)
$ErrorActionPreference = 'Stop'
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))

function Find-VcVars {
    $candidates = @(
        'C:\Program Files\Microsoft Visual Studio\18\Community\VC\Auxiliary\Build\vcvars64.bat',
        'C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat',
        'C:\Program Files\Microsoft Visual Studio\2022\Professional\VC\Auxiliary\Build\vcvars64.bat',
        'C:\Program Files\Microsoft Visual Studio\2022\Enterprise\VC\Auxiliary\Build\vcvars64.bat',
        'C:\Program Files\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat',
        'C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat'
    )
    foreach ($c in $candidates) { if (Test-Path -LiteralPath $c) { return $c } }
    throw 'vcvars64.bat not found; install the "Desktop development with C++" workload.'
}

$vcvars = Find-VcVars

# Import the MSVC developer environment into this process.
& cmd.exe /c "call `"$vcvars`" >nul && set" | ForEach-Object {
    if ($_ -match '^([^=]+)=(.*)$') {
        [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process')
    }
}

if (-not $Msvc) {
    $vsRoot = Split-Path (Split-Path (Split-Path (Split-Path $vcvars -Parent) -Parent) -Parent) -Parent
    $llvmBin = Join-Path $vsRoot 'VC\Tools\Llvm\x64\bin'
    if (-not (Test-Path -LiteralPath $llvmBin)) {
        throw "clang-cl not found at $llvmBin; install the 'C++ Clang tools for Windows' component or pass -Msvc."
    }
    $env:CC = 'clang-cl'
    $env:CXX = 'clang-cl'
    $env:AR = 'llvm-lib'
    $env:CC_PREFER_CLANG_CL_OVER_MSVC = '1'
    $env:PATH = "$llvmBin;$env:PATH"
    Write-Host "C dependencies will be built with clang-cl ($llvmBin)"
}

$targetDirectory = Join-Path $workspace 'target'
$cargoOutputArgs = @('--target-dir', $targetDirectory)
if ($Release) { $cargoOutputArgs += '--release' }
$previousBuildDirectory = $env:CARGO_BUILD_BUILD_DIR

Push-Location $workspace
try {
    $env:CARGO_BUILD_BUILD_DIR = $targetDirectory
    cargo build -p horosa-service @cargoOutputArgs
    if ($LASTEXITCODE -ne 0) { throw "cargo build failed ($LASTEXITCODE)" }
    if ($Test) {
        cargo test -p horosa-service --lib @cargoOutputArgs
        if ($LASTEXITCODE -ne 0) { throw "cargo test --lib failed ($LASTEXITCODE)" }
        cargo test -p horosa-service --test storage @cargoOutputArgs
        if ($LASTEXITCODE -ne 0) { throw "cargo test --test storage failed ($LASTEXITCODE)" }
    }
} finally {
    [Environment]::SetEnvironmentVariable('CARGO_BUILD_BUILD_DIR', $previousBuildDirectory, 'Process')
    Pop-Location
}

Write-Host ''
if ($Release) { Write-Host 'Built: target\release\horosa-service.exe' }
else { Write-Host 'Built: target\debug\horosa-service.exe' }
Write-Host 'Start it with the project data dir (the plain default is NOT the one this project uses):'
if ($Release) {
    Write-Host '  powershell -File scripts/start-rust-service.ps1 -Release'
    Write-Host 'Stop the same profile with: powershell -File scripts/stop-rust-service.ps1 -Release'
} else {
    Write-Host '  powershell -File scripts/start-rust-service.ps1'
}
