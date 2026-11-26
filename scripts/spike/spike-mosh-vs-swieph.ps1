# S4 补充：MOSEPH 与 SWIEPH 在节气交节时刻上的逐条差异（决定「wasm 若退化到 Moshier」的代价）。
# 做法：用 repo 的 9 个未改动 swisseph .c + MSVC 编一个探针，dump 1990..2030 全部 24 节气
#       两套星历的 UT 交节 JD，然后用 python 统计秒级/分钟桶翻转。
# 产物：.artifacts/wasm-ephe/solcross-dump.txt、solcross-scan.txt
param(
  [string]$OutDir = ".artifacts/wasm-ephe",
  [string]$YearFrom = "1990",
  [string]$YearTo = "2030",
  [string]$EpheSource = "web/src-tauri/resources/ephe",
  [string]$Vcvars = "C:/Program Files/Microsoft Visual Studio/18/Community/VC/Auxiliary/Build/vcvars64.bat"
)
$ErrorActionPreference = "Stop"
$repo = (Get-Location).Path
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$Out = (Resolve-Path $OutDir).Path
$vendor = Join-Path $repo "rust/horosa-ephe/vendor/swisseph"
$sources = @("swecl.c","swedate.c","swehel.c","swehouse.c","swejpl.c","swemmoon.c","swemplan.c","sweph.c","swephlib.c")
$q = [char]34
$args = @($sources | ForEach-Object { $q + (Join-Path $vendor $_) + $q })
$bat = Join-Path $Out "build-solcross.bat"
@(
  "@echo off",
  ("call " + $q + $Vcvars + $q + " >nul"),
  "cd /d %~dp0",
  ("cl /nologo /O2 /fp:precise /I " + $q + $vendor + $q + " " + $q + (Join-Path $repo "scripts/spike/probe_solcross_dump.c") + $q + " " + ($args -join " ") + " /Fe:solcross_dump.exe"),
  "echo SOLCROSS_BUILD_EXIT=%ERRORLEVEL%"
) | Set-Content -Path $bat -Encoding ASCII
& cmd /c $bat 2>&1 | Select-Object -Last 2
$exe = Join-Path $Out "solcross_dump.exe"
if (-not (Test-Path $exe)) { throw "solcross_dump.exe 未生成" }
& $exe (Join-Path $repo $EpheSource) $YearFrom $YearTo | Set-Content (Join-Path $Out "solcross-dump.txt")
"DUMP_LINES=" + (Get-Content (Join-Path $Out "solcross-dump.txt")).Count
python -X utf8 (Join-Path $repo "scripts/spike/analyze-solcross.py")
