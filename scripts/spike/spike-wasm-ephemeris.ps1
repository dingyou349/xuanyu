<#
  spike-wasm-ephemeris.ps1 — S4：Emscripten MEMFS 预载 .se1 后，wasm 里的 Swiss Ephemeris 能否走 SWIEPH，
  并与 MSVC native（同 C 源、同批 .se1）做 %.17g 逐字节对拍。

  只读：不改 rust/ 生产代码、不改 web/src-tauri/resources/ephe；产物全落 -OutDir（默认 .artifacts/wasm-ephe）。
  用法：pwsh -File scripts/spike/spike-wasm-ephemeris.ps1 [-Clean]
  退出码：0 = wasm(SWIEPH) 与 native(SWIEPH) stdout 逐字节相同；1 = 有差异或构建失败。
#>
param(
  [string]$OutDir = "",
  [string]$Emcc = "C:/emsdk/upstream/emscripten/emcc.bat",
  [string]$Vcvars = "C:\Program Files\Microsoft Visual Studio\18\Community\VC\Auxiliary\Build\vcvars64.bat",
  [switch]$Clean
)

$ErrorActionPreference = "Stop"
$repo = (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path
if ([string]::IsNullOrWhiteSpace($OutDir)) { $OutDir = Join-Path $repo ".artifacts/wasm-ephe" }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$OutDir = (Resolve-Path $OutDir).Path

$vendor  = Join-Path $repo "rust/horosa-ephe/vendor/swisseph"
$epheSrc = Join-Path $repo "web/src-tauri/resources/ephe"
$sources = @("swecl.c","swedate.c","swehel.c","swehouse.c","swejpl.c","swemmoon.c","swemplan.c","sweph.c","swephlib.c")
foreach ($s in $sources) { if (-not (Test-Path (Join-Path $vendor $s))) { throw "missing vendor source: $s" } }

if ($Clean) {
  Get-ChildItem $OutDir -Filter "wasm_*" -ErrorAction SilentlyContinue | Remove-Item -Force
  Get-ChildItem $OutDir -Filter "native_*" -ErrorAction SilentlyContinue | Remove-Item -Force
  Get-ChildItem $OutDir -Filter "*.out.txt" -ErrorAction SilentlyContinue | Remove-Item -Force
  Remove-Item (Join-Path $OutDir "preload") -Recurse -Force -ErrorAction SilentlyContinue
}

$probe = @'
#include <stdio.h>
#include <string.h>
#include "swephexp.h"

static double jd_ut(int y, int m, int d, double h) { return swe_julday(y, m, d, h, SE_GREG_CAL); }

static void calc(int ipl, const char *tag, double jd, int iflag) {
  char serr[256]; double xx[6];
  memset(xx, 0, sizeof xx); memset(serr, 0, sizeof serr);
  int ret = swe_calc_ut(jd, ipl, iflag, xx, serr);
  if (ret < 0) { printf("ERR %s code=%d msg=%s\n", tag, ret, serr); return; }
  printf("%s lon=%.17g lat=%.17g dist=%.17g speed=%.17g\n", tag, xx[0], xx[1], xx[2], xx[3]);
}

static void cross(double x2, const char *tag, double jd0, int iflag) {
  char serr[256]; memset(serr, 0, sizeof serr);
  double jd = swe_solcross_ut(x2, jd0, iflag, serr);
  if (jd <= 0) { printf("ERR %s msg=%s\n", tag, serr); return; }
  int y = 0, mo = 0, d = 0; double hh = 0.0;
  swe_revjul(jd, SE_GREG_CAL, &y, &mo, &d, &hh);
  int total = (int)(hh * 3600.0 + 0.5);
  printf("%s jd=%.17g utc=%04d-%02d-%02dT%02d:%02d:%02d\n", tag, jd, y, mo, d,
         total / 3600, (total % 3600) / 60, total % 60);
}

int main(int argc, char **argv) {
  const char *path = (argc > 1) ? argv[1] : "/ephe";
  int iflag = (argc > 2 && strcmp(argv[2], "mosh") == 0) ? SEFLG_MOSEPH : SEFLG_SWIEPH;
  char serr[256]; memset(serr, 0, sizeof serr);
  printf("MODE %s\n", (iflag == SEFLG_MOSEPH) ? "mosh" : "swieph");
  printf("EPHE_PATH %s\n", path);
  swe_set_ephe_path((char *)path);
  printf("VERSION %s\n", swe_version(serr));

  cross(315.0, "S1_lichun1984", jd_ut(1984, 2, 1, 0.0), iflag);
  cross(315.0, "S2_lichun2024", jd_ut(2024, 2, 1, 0.0), iflag);
  cross(270.0, "S4_dongzhi2024", jd_ut(2024, 12, 15, 0.0), iflag);

  /* b13 出生时刻：2024-02-04 16:26 +08:00 = 08:26 UT */
  double jd = jd_ut(2024, 2, 4, 8.0 + 26.0 / 60.0);
  calc(SE_SUN,     "S3_sun_1990T12Z", jd_ut(1990, 1, 1, 12.0), iflag);
  calc(SE_SUN,     "P_sun_b13",  jd, iflag);
  calc(SE_MOON,    "P_moon_b13", jd, iflag);
  calc(SE_MERCURY, "P_merc_b13", jd, iflag);
  calc(SE_MARS,    "P_mars_b13", jd, iflag);
  calc(SE_JUPITER, "P_jup_b13",  jd, iflag);
  return 0;
}
'@
$probePath = Join-Path $OutDir "spike_ephe.c"
Set-Content -Path $probePath -Value $probe -Encoding UTF8

$srcArgs = @($sources | ForEach-Object { Join-Path $vendor $_ })
$common  = @("-O2","-fno-fast-math","-ffp-contract=off","-I",$vendor)

# 预载目录：min = sepl_18 + semo_18；plonly = 只 sepl_18（用于证明 semo 必需）
$preMin = Join-Path $OutDir "preload/min/ephe"
$prePl  = Join-Path $OutDir "preload/plonly/ephe"
New-Item -ItemType Directory -Force -Path $preMin, $prePl | Out-Null
Copy-Item (Join-Path $epheSrc "sepl_18.se1") $preMin -Force
Copy-Item (Join-Path $epheSrc "semo_18.se1") $preMin -Force
Copy-Item (Join-Path $epheSrc "sepl_18.se1") $prePl -Force

Write-Host "[1/4] emcc -> wasm (SWIEPH, min preload)"
Push-Location $OutDir
& $Emcc @common $probePath @srcArgs -o wasm_swieph.js --preload-file "$preMin@/ephe" -sEXIT_RUNTIME=1 --no-wasm-opt
$e1 = $LASTEXITCODE
Write-Host "[1b/4] emcc -> wasm (缺 semo_18 的对照)"
& $Emcc @common $probePath @srcArgs -o wasm_plonly.js --preload-file "$prePl@/ephe" -sEXIT_RUNTIME=1 --no-wasm-opt
$e2 = $LASTEXITCODE
Pop-Location

Write-Host "[2/4] MSVC -> native"
$bat = Join-Path $OutDir "build-native.bat"
$cl = "cl /nologo /O2 /fp:precise /I " + [char]34 + $vendor + [char]34 + " " + [char]34 + $probePath + [char]34 + " " + (($srcArgs | ForEach-Object { [char]34 + $_ + [char]34 }) -join " ") + " /Fe:native_ephe.exe"
@("@echo off", ("call " + [char]34 + $Vcvars + [char]34 + " >nul"), "cd /d %~dp0", $cl, "echo NATIVE_EXIT=%ERRORLEVEL%") | Set-Content -Path $bat -Encoding ASCII
& cmd /c ([char]34 + $bat + [char]34) | Out-Null
$e3 = $LASTEXITCODE

if ($e1 -ne 0) { Write-Host "EMCC_FAILED(min) exit=$e1"; exit 1 }
if ($e2 -ne 0) { Write-Host "EMCC_FAILED(plonly) exit=$e2"; exit 1 }
if ($e3 -ne 0) { Write-Host "NATIVE_FAILED exit=$e3"; exit 1 }

Write-Host "[3/4] run"
Push-Location $OutDir
$nativeSwieph = & .\native_ephe.exe $epheSrc swieph 2>&1
$nativeMosh  = & .\native_ephe.exe "__no_ephe_files__" mosh 2>&1
$wasmSwieph  = & node .\wasm_swieph.js /ephe swieph 2>&1
$wasmMosh    = & node .\wasm_swieph.js /ephe mosh 2>&1
$wasmPlOnly  = & node .\wasm_plonly.js /ephe swieph 2>&1
Pop-Location

$nativeSwieph | Set-Content (Join-Path $OutDir "native-swieph.out.txt")
$nativeMosh   | Set-Content (Join-Path $OutDir "native-mosh.out.txt")
$wasmSwieph   | Set-Content (Join-Path $OutDir "wasm-swieph.out.txt")
$wasmMosh     | Set-Content (Join-Path $OutDir "wasm-mosh.out.txt")
$wasmPlOnly   | Set-Content (Join-Path $OutDir "wasm-plonly.out.txt")

Write-Host "[4/4] compare"
Write-Host "--- native SWIEPH ---"; $nativeSwieph | ForEach-Object { Write-Host ("  " + $_) }
Write-Host "--- wasm SWIEPH (MEMFS preload) ---"; $wasmSwieph | ForEach-Object { Write-Host ("  " + $_) }
Write-Host "--- wasm SWIEPH 缺 semo_18 ---"; $wasmPlOnly | ForEach-Object { Write-Host ("  " + $_) }

$shaN = (Get-FileHash (Join-Path $OutDir "native-swieph.out.txt") -Algorithm SHA256).Hash
$shaW = (Get-FileHash (Join-Path $OutDir "wasm-swieph.out.txt") -Algorithm SHA256).Hash
Write-Host ("native_swieph_sha256=" + $shaN)
Write-Host ("wasm_swieph_sha256=" + $shaW)
Write-Host ("sizes: wasm=" + (Get-Item (Join-Path $OutDir "wasm_swieph.wasm")).Length + "B js=" + (Get-Item (Join-Path $OutDir "wasm_swieph.js")).Length + "B data=" + (Get-Item (Join-Path $OutDir "wasm_swieph.data")).Length + "B native=" + (Get-Item (Join-Path $OutDir "native_ephe.exe")).Length + "B")

$diff = Compare-Object $nativeSwieph $wasmSwieph
if ($diff) {
  Write-Host "RESULT=DIFF"
  $diff | ForEach-Object { Write-Host ("  " + $_.SideIndicator + " " + $_.InputObject) }
  exit 1
}
Write-Host "RESULT=BYTE_IDENTICAL"
exit 0
