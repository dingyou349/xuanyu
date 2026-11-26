<#
  spike-wasm-swisseph.ps1 — S1：把 vendored Swiss Ephemeris 编成 wasm，与 MSVC native 做 %.17g 数值对拍。

  目的：验证「WASM 交付核心」这条最高风险假设 —— 同一份 C 源码在 emscripten(wasm32) 与
  MSVC(x86-64) 下是否给出逐位相同的星历结果。

  只读：不改 rust/ 下任何文件；产物全部落在 -OutDir（默认 .artifacts/toolchain-spike）。

  用法：
    pwsh -File scripts/abi/spike-wasm-swisseph.ps1
    pwsh -File scripts/abi/spike-wasm-swisseph.ps1 -Clean -OutDir C:/tmp/spike
  退出码：0 = 两端 stdout 逐字节相同；1 = 有差异或构建失败。
#>
param(
  [string]$OutDir = "",
  [string]$Emcc = "C:/emsdk/upstream/emscripten/emcc.bat",
  [string]$Vcvars = "C:\Program Files\Microsoft Visual Studio\18\Community\VC\Auxiliary\Build\vcvars64.bat",
  [switch]$Clean
)

$ErrorActionPreference = "Stop"
$repo = (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path
if ([string]::IsNullOrWhiteSpace($OutDir)) { $OutDir = Join-Path $repo ".artifacts/toolchain-spike" }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$OutDir = (Resolve-Path $OutDir).Path

$vendor = Join-Path $repo "rust/horosa-ephe/vendor/swisseph"
$sources = @("swecl.c","swedate.c","swehel.c","swehouse.c","swejpl.c","swemmoon.c","swemplan.c","sweph.c","swephlib.c")
foreach ($s in $sources) { if (-not (Test-Path (Join-Path $vendor $s))) { throw "missing vendor source: $s" } }

if ($Clean) {
  Remove-Item (Join-Path $OutDir "spike_wasm.*"), (Join-Path $OutDir "spike_native.exe"), (Join-Path $OutDir "*.out.txt") -ErrorAction SilentlyContinue
}

# 探针程序：只用 Moshier 星历（vendor 内没有 .se1/.se2，也就不能也不需要星历文件）
$probe = @'
#include <stdio.h>
#include <string.h>
#include "swephexp.h"

static double jd_ut(int y, int m, int d, double h) { return swe_julday(y, m, d, h, SE_GREG_CAL); }

static void print_cross(const char *tag, double jd) {
  int y = 0, mo = 0, d = 0;
  double hh = 0.0;                    /* swe_revjul 的 hour 是 double*，不能传 int* */
  swe_revjul(jd, SE_GREG_CAL, &y, &mo, &d, &hh);
  int total = (int)(hh * 3600.0 + 0.5);
  printf("%s jd=%.17g utc=%04d-%02d-%02dT%02d:%02d:%02d\n", tag, jd, y, mo, d,
         total / 3600, (total % 3600) / 60, total % 60);
}

int main(void) {
  char serr[256];
  int iflag = SEFLG_MOSEPH;
  swe_set_ephe_path("__no_ephe_files__");
  memset(serr, 0, sizeof serr);
  print_cross("S1 1984-lichun", swe_solcross_ut(315.0, jd_ut(1984, 2, 1, 0.0), iflag, serr));
  memset(serr, 0, sizeof serr);
  print_cross("S2 2024-lichun", swe_solcross_ut(315.0, jd_ut(2024, 2, 1, 0.0), iflag, serr));
  memset(serr, 0, sizeof serr);
  print_cross("S4 2024-dongzhi", swe_solcross_ut(270.0, jd_ut(2024, 12, 15, 0.0), iflag, serr));
  {
    double jd = jd_ut(1990, 1, 1, 12.0), xx[6];
    memset(xx, 0, sizeof xx); memset(serr, 0, sizeof serr);
    swe_calc_ut(jd, SE_SUN, iflag, xx, serr);
    printf("S3 sun 1990-01-01T12:00Z jd=%.17g lon=%.17g lat=%.17g dist=%.17g\n", jd, xx[0], xx[1], xx[2]);
  }
  printf("SWISSEPH_VERSION=%s\n", swe_version(serr));
  return 0;
}
'@
$probePath = Join-Path $OutDir "spike_swisseph.c"
Set-Content -Path $probePath -Value $probe -Encoding UTF8

$srcArgs = $sources | ForEach-Object { '"' + (Join-Path $vendor $_) + '"' }

Write-Host "[1/4] emcc -> wasm"
Push-Location $OutDir
& $Emcc -O2 -fno-fast-math -ffp-contract=off -I $vendor $probePath @srcArgs -o spike_wasm.js -sEXIT_RUNTIME=1
$emccExit = $LASTEXITCODE

Write-Host "[2/4] MSVC -> native"
$bat = Join-Path $OutDir "build-native.bat"
$cl = "cl /nologo /O2 /fp:precise /I " + '"' + $vendor + '" ' + '"' + $probePath + '" ' + (($sources | ForEach-Object { '"' + (Join-Path $vendor $_) + '"' }) -join " ") + " /Fe:spike_native.exe"
@("@echo off", ('call "' + $Vcvars + '" >nul'), "cd /d %~dp0", $cl, "echo NATIVE_EXIT=%ERRORLEVEL%") | Set-Content -Path $bat -Encoding ASCII
& cmd /c ('"' + $bat + '"') | Out-Null
$nativeExit = $LASTEXITCODE
Pop-Location

if ($emccExit -ne 0) { Write-Host "EMCC_FAILED exit=$emccExit"; exit 1 }
if ($nativeExit -ne 0) { Write-Host "NATIVE_FAILED exit=$nativeExit"; exit 1 }

Write-Host "[3/4] run both"
Push-Location $OutDir
$wasmOut = & node .\spike_wasm.js 2>&1
$nativeOut = & .\spike_native.exe 2>&1
Pop-Location
$wasmOut | Set-Content (Join-Path $OutDir "wasm.out.txt")
$nativeOut | Set-Content (Join-Path $OutDir "native.out.txt")

Write-Host "[4/4] compare"
$diff = Compare-Object $wasmOut $nativeOut
$wasmSha = (Get-FileHash (Join-Path $OutDir "wasm.out.txt") -Algorithm SHA256).Hash
$natSha = (Get-FileHash (Join-Path $OutDir "native.out.txt") -Algorithm SHA256).Hash
Write-Host ""
$wasmOut | ForEach-Object { Write-Host ("  " + $_) }
Write-Host ""
Write-Host ("artifacts: wasm={0}B js={1}B native={2}B" -f (Get-Item (Join-Path $OutDir "spike_wasm.wasm")).Length, (Get-Item (Join-Path $OutDir "spike_wasm.js")).Length, (Get-Item (Join-Path $OutDir "spike_native.exe")).Length)
Write-Host "wasm_sha256=$wasmSha"
Write-Host "native_sha256=$natSha"
if ($diff) {
  Write-Host "RESULT=DIFF"
  $diff | ForEach-Object { Write-Host ("  " + $_.SideIndicator + " " + $_.InputObject) }
  exit 1
}
Write-Host "RESULT=BYTE_IDENTICAL"
exit 0
