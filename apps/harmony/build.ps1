param([switch]$Release)
$ErrorActionPreference='Stop'
$nativeWeb=Join-Path $PSScriptRoot 'entry/src/main/resources/rawfile/web'
Get-Content -LiteralPath (Join-Path $nativeWeb 'native-build.json') -Raw | ConvertFrom-Json | Out-Null
if ($Release) {
    # Validate before Hvigor can clean the previous build when switching modes.
    $assetScript = Join-Path $PSScriptRoot '../../scripts/sync-web-assets.py'
    & python $assetScript --verify-native harmony
    if ($LASTEXITCODE -ne 0) { throw 'Harmony release Web assets failed validation' }
}
$env:PATH='C:\Program Files\Huawei\DevEco Studio\tools\node;'+$env:PATH
$env:DEVECO_SDK_HOME='C:\Program Files\Huawei\DevEco Studio\sdk'
Push-Location $PSScriptRoot
try {
    $nativeMode=if ($Release) {'release'} else {'debug'}
    & 'C:\Program Files\Huawei\DevEco Studio\tools\hvigor\bin\hvigorw.bat' --mode module -p product=default -p module=entry@default -p buildMode=$nativeMode assembleHap --no-daemon
    if ($LASTEXITCODE -ne 0) { throw "Hvigor build failed: $LASTEXITCODE" }
} finally { Pop-Location }
