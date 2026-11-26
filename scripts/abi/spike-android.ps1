<#
  spike-android.ps1 — S2/S3：Android NDK 与 HarmonyOS 原生工具链交叉编译验证。

  验证三件事（全部只读，产物落 -OutDir）：
    1) swisseph 的 9 个 .c 能否被 Android NDK clang 编成 arm64-v8a / armeabi-v7a 的 .so；
       arm32 需 API>=24（fseeko/ftello 在 API21 头里被标为 introduced in 24）。
    2) rust workspace 能否为 aarch64-linux-android 与 aarch64-unknown-linux-ohos 交叉编译
       （用 horosa-contract 作代表 crate，连带其全部底层依赖一起编）。
    3) HarmonyOS SDK 的原生 clang 能否直接编同一份 C。

  用法：
    pwsh -File scripts/abi/spike-android.ps1
    pwsh -File scripts/abi/spike-android.ps1 -SkipCargo
  退出码：0 = 全部通过；1 = 有失败（失败项仍会打印，便于判断是否为预期失败）。
#>
param(
  [string]$OutDir = "",
  [string]$Ndk = "C:/Users/mi/AppData/Local/Android/Sdk/ndk/28.0.12433566",
  [string]$OhosSdk = "C:/Program Files/Huawei/DevEco Studio/sdk/default/openharmony/native",
  [string]$Cargo = "C:/Users/mi/.cargo/bin/cargo.exe",
  [switch]$SkipCargo
)

$ErrorActionPreference = "Stop"
$repo = (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path
if ([string]::IsNullOrWhiteSpace($OutDir)) { $OutDir = Join-Path $repo ".artifacts/toolchain-spike" }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$OutDir = (Resolve-Path $OutDir).Path
$vendor = Join-Path $repo "rust/horosa-ephe/vendor/swisseph"
$sources = @("swecl.c","swedate.c","swehel.c","swehouse.c","swejpl.c","swemmoon.c","swemplan.c","sweph.c","swephlib.c")
$srcPaths = $sources | ForEach-Object { Join-Path $vendor $_ }
$bin = Join-Path $Ndk "toolchains/llvm/prebuilt/windows-x86_64/bin"
$clang = Join-Path $bin "clang.exe"
if (-not (Test-Path $clang)) { Write-Host "NDK_CLANG_MISSING $clang"; exit 1 }
$androidOut = Join-Path $OutDir "android"
New-Item -ItemType Directory -Force -Path $androidOut | Out-Null
$failed = @()

Write-Host "[1] android arm64 (API21)"
& $clang --target=aarch64-linux-android21 -O2 -fPIC -shared -I $vendor @srcPaths -o (Join-Path $androidOut "libspike_arm64.so") 2>&1 | Select-Object -Last 4
if ($LASTEXITCODE -ne 0) { $failed += "arm64" } else {
  $f = Get-Item (Join-Path $androidOut "libspike_arm64.so")
  $m = (& (Join-Path $bin "llvm-readelf.exe") -h $f.FullName | Select-String "Machine").Line.Trim()
  Write-Host ("  OK size={0}B {1}" -f $f.Length, $m)
}

Write-Host "[2] android arm32 (API21 -> 预期失败; API24 -> 预期通过)"
& $clang --target=armv7a-linux-androideabi21 -O2 -fPIC -shared -I $vendor @srcPaths -o (Join-Path $androidOut "libspike_arm_api21.so") 2>&1 | Out-File (Join-Path $androidOut "arm32-api21-errors.txt")
Write-Host ("  API21 exit={0} (errors in android/arm32-api21-errors.txt)" -f $LASTEXITCODE)
& $clang --target=armv7a-linux-androideabi24 -O2 -fPIC -shared -I $vendor @srcPaths -o (Join-Path $androidOut "libspike_arm.so") 2>&1 | Select-Object -Last 3
if ($LASTEXITCODE -ne 0) { $failed += "arm32-api24" } else {
  $f = Get-Item (Join-Path $androidOut "libspike_arm.so")
  $m = (& (Join-Path $bin "llvm-readelf.exe") -h $f.FullName | Select-String "Machine").Line.Trim()
  Write-Host ("  API24 OK size={0}B {1}" -f $f.Length, $m)
}

Write-Host "[3] harmony aarch64-linux-ohos (swisseph)"
$ohosClang = Join-Path $OhosSdk "llvm/bin/clang.exe"
if (Test-Path $ohosClang) {
  & $ohosClang --target=aarch64-linux-ohos -O2 -fPIC -shared -I $vendor @srcPaths -o (Join-Path $androidOut "libspike_ohos_arm64.so") 2>&1 | Select-Object -Last 4
  if ($LASTEXITCODE -ne 0) { $failed += "ohos-c" } else {
    Write-Host ("  OK size={0}B" -f (Get-Item (Join-Path $androidOut "libspike_ohos_arm64.so")).Length)
  }
} else { Write-Host "  SKIP: no ohos native clang at $ohosClang" }

if (-not $SkipCargo) {
  Write-Host "[4] cargo cross builds (horosa-contract)"
  $env:CARGO_TARGET_DIR = Join-Path $OutDir "cargo-target"
  $env:CARGO_TARGET_AARCH64_LINUX_ANDROID_LINKER = Join-Path $bin "aarch64-linux-android21-clang.cmd"
  $env:CC_aarch64_linux_android = $env:CARGO_TARGET_AARCH64_LINUX_ANDROID_LINKER
  $env:AR_aarch64_linux_android = Join-Path $bin "llvm-ar.exe"
  $env:CARGO_TARGET_AARCH64_UNKNOWN_LINUX_OHOS_LINKER = $ohosClang
  $env:CC_aarch64_unknown_linux_ohos = $ohosClang
  $env:AR_aarch64_unknown_linux_ohos = Join-Path $OhosSdk "llvm/bin/llvm-ar.exe"
  foreach ($t in @("aarch64-linux-android","aarch64-unknown-linux-ohos")) {
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    & $Cargo build -p horosa-contract --target $t --release --manifest-path (Join-Path $repo "Cargo.toml") 2>&1 | Select-Object -Last 3
    $dt = [Math]::Round($sw.Elapsed.TotalSeconds, 1)
    if ($LASTEXITCODE -ne 0) { $failed += "cargo:$t"; Write-Host "  FAIL $t" } else {
      $rlib = Get-ChildItem (Join-Path $env:CARGO_TARGET_DIR "$t/release") -Filter "*.rlib" | Sort-Object Length -Desc | Select-Object -First 1
      Write-Host ("  OK {0} {1}s {2} {3}B" -f $t, $dt, $rlib.Name, $rlib.Length)
    }
  }
}

if ($failed.Count -gt 0) { Write-Host ("RESULT=FAILED " + ($failed -join ",")); exit 1 }
Write-Host "RESULT=ALL_OK"
exit 0
