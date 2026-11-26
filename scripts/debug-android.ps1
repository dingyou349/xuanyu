param(
    [string]$Avd = 'Pixel_2_API_30',
    [int]$Port = 5556,
    [string]$Sdk = "$env:LOCALAPPDATA\Android\Sdk"
)
$ErrorActionPreference = 'Stop'
$nativeRoot = Split-Path $PSScriptRoot -Parent
$nativeAdb = Join-Path $Sdk 'platform-tools/adb.exe'
$nativeEmulator = Join-Path $Sdk 'emulator/emulator.exe'
$nativeApk = Join-Path $nativeRoot 'apps/android/app/build/outputs/apk/debug/app-debug.apk'
if ($Port -lt 5554 -or $Port -gt 5682 -or $Port % 2) { throw 'Use an even emulator port between 5554 and 5682' }
if (!(Test-Path -LiteralPath $nativeApk)) { throw 'Build the Android debug APK first' }
$nativeAvds = @(& $nativeEmulator -list-avds)
if ($Avd -notin $nativeAvds) { throw "Requested AVD is not installed: $Avd" }
$nativeSerial = "emulator-$Port"
$nativeDevices = @(& $nativeAdb devices)
if ($nativeDevices | Where-Object { $_ -match "^$nativeSerial\s+" }) {
    $nativeExistingAvd = (& $nativeAdb -s $nativeSerial emu avd name | Select-Object -First 1).Trim()
    if ($nativeExistingAvd -ne $Avd) { throw "Port $Port belongs to a different AVD" }
    Write-Output "Reusing $nativeSerial ($Avd)"
} else {
    foreach ($nativeLine in $nativeDevices) {
        if ($nativeLine -match '^(emulator-\d+)\s+device') {
            $nativeCandidate = $Matches[1]
            $nativeCandidateAvd = (& $nativeAdb -s $nativeCandidate emu avd name | Select-Object -First 1).Trim()
            if ($nativeCandidateAvd -eq $Avd) { throw "$Avd already runs as $nativeCandidate; rerun with its port to reuse it" }
        }
    }
    $nativeProcess = Start-Process -FilePath $nativeEmulator -ArgumentList @('-avd', $Avd, '-port', "$Port", '-no-audio', '-no-snapshot-load', '-no-snapshot-save', '-gpu', 'swiftshader_indirect') -WindowStyle Normal -PassThru
    $nativeProcess.Id | Set-Content -LiteralPath (Join-Path $nativeRoot 'apps/android/emulator-owned.pid')
    Write-Output "Started visible $Avd PID $($nativeProcess.Id) serial $nativeSerial"
}
$nativeDeadline = (Get-Date).AddMinutes(4)
do {
    $nativeBoot = & $nativeAdb -s $nativeSerial shell getprop sys.boot_completed 2>$null
    if ($nativeBoot -eq '1') { break }
    Start-Sleep -Seconds 2
} while ((Get-Date) -lt $nativeDeadline)
if ($nativeBoot -ne '1') { throw "Emulator $nativeSerial did not finish booting within four minutes" }
& $nativeAdb -s $nativeSerial install -r $nativeApk
if ($LASTEXITCODE) { throw 'APK installation failed' }
& $nativeAdb -s $nativeSerial shell am start -n com.horosa.mobile/.MainActivity
if ($LASTEXITCODE) { throw 'Application launch failed' }
Write-Output "Ready: $nativeSerial; emulator API address http://10.0.2.2:8088. Leave this emulator running for interactive debugging."
