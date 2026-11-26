# S4 补充探针：standalone wasm（无 Emscripten JS glue）能否拿到 .se1 字节。
# 两个构建：
#   A. -sSTANDALONE_WASM=1 + --preload-file  -> 观察 --preload-file 在无 glue 时的实际行为
#   B. -sSTANDALONE_WASM=1（不预载）        -> 验证 fmemopen 从 Rust 侧 include_bytes! 的内存字节供档
# 输出到 .artifacts/wasm-ephe/standalone/
param(
  [string]$OutDir = ".artifacts/wasm-ephe/standalone",
  [string]$Emcc = "C:/emsdk/upstream/emscripten/emcc.bat",
  [string]$Node = "node",
  [string]$EpheSource = "web/src-tauri/resources/ephe"
)
$ErrorActionPreference = "Stop"
$repo = (Get-Location).Path
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$Out = (Resolve-Path $OutDir).Path
$probe = Join-Path $repo "scripts/spike/probe_standalone_fs.c"
$runner = Join-Path $repo "scripts/spike/run-standalone-probe.mjs"
$min = Join-Path $Out "ephe"
New-Item -ItemType Directory -Force -Path $min | Out-Null
foreach ($f in @("sepl_18.se1", "semo_18.se1")) {
  Copy-Item (Join-Path $repo (Join-Path $EpheSource $f)) (Join-Path $min $f) -Force
}

"=== A. standalone + --preload-file ==="
$wasmA = Join-Path $Out "probe_preload_standalone.wasm"
& $Emcc $probe -O2 -o $wasmA --no-entry "-sSTANDALONE_WASM=1" "-sALLOW_MEMORY_GROWTH=1" "-sEXPORTED_FUNCTIONS=_probe_fopen_size,_probe_fmemopen,_malloc" ("--preload-file=" + $min + "@\ephe") 2>&1 | ForEach-Object { "  $_" }
"BUILD_A_EXIT=$LASTEXITCODE  exists=$(Test-Path $wasmA)"
& $Node $runner $wasmA memfs 2>&1 | ForEach-Object { "  $_" }
"A_RUN_EXIT=$LASTEXITCODE"

"=== B. standalone + fmemopen（无 FS、无预载） ==="
$wasmB = Join-Path $Out "probe_fmemopen_standalone.wasm"
& $Emcc $probe -O2 -o $wasmB --no-entry "-sSTANDALONE_WASM=1" "-sALLOW_MEMORY_GROWTH=1" "-sEXPORTED_FUNCTIONS=_probe_fmemopen,_probe_fopen_size,_malloc" 2>&1 | ForEach-Object { "  $_" }
"BUILD_B_EXIT=$LASTEXITCODE  exists=$(Test-Path $wasmB)"
& $Node $runner $wasmB fmemopen 2>&1 | ForEach-Object { "  $_" }
"B_RUN_EXIT=$LASTEXITCODE"
"--- sizes ---"
Get-ChildItem $Out -Filter "*.wasm" | ForEach-Object { "  " + $_.Name + " " + $_.Length + " B" }
