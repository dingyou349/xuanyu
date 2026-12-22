# Android 0.3.0

This README covers the Kotlin WebView host in `apps/android`. For the Tauri development target, use the [Web and Tauri guide](../../web/README.md#tauri). Check signed APKs against the [current release verification](../../deploy/public-web/README.md#安装端验收).

Java 17, Gradle 8.14.3, Android SDK 36, minimum API 26. Run from the repository root for emulator debug builds. Use the port of the local gateway if it differs from the default.

```powershell
pnpm build
python scripts/sync-web-assets.py --api-base http://10.0.2.2:8092
$env:JAVA_HOME='C:\Program Files\Java\jdk-17'
$env:ANDROID_HOME='C:\Users\mi\AppData\Local\Android\Sdk'
apps/android/gradlew.bat -p apps/android testDebugUnitTest assembleDebug
```

APK: `app/build/outputs/apk/debug/app-debug.apk`, debug signed only. Physical devices need the computer's LAN IP instead of emulator `10.0.2.2`; API must allow the bundled origin `https://appassets.androidplatform.net` in CORS. Web resources are bundled; there is no remote page update mechanism.

The 0.3.0 emulator verification used version code 3 and `artifacts/0.3.0/horosa-android-0.3.0-debug.apk`. All 18 native JUnit tests passed; the debug APK was installed with `adb install -r` on the existing Pixel_2_API_30 / `emulator-5556` without clearing application data. Its six packaged web files match the synchronized assets byte for byte. Actual anonymous calculation, explicit local save, restart/offline readback, system document-provider import/export, cancellation, modal Back ordering and account-specific cloud tabs passed. Near-limit backup/import transferred 52,428,799 bytes with complete restored-record and SHA256 checks. See [0.3 verification](../../docs/verification/anonymous-local-cloud.md) for provider timings, limits and current review status. The [0.2 verification](../../docs/verification/modules-ai.md) remains historical evidence; old artifacts are preserved.

Release: run `pnpm release:build`, then `python scripts/sync-web-assets.py --release --api-base https://api.xuanyu.app` and `assembleRelease`. The synchronizer verifies the complete Web release including the bundled calculation engine before copying assets. The HTTPS address is for account and cloud functions. Charts and searches load the engine from the app bundle. Cleartext traffic is disabled in release. Signing and the installed WebView calculation path require device verification for the prepared APK.

Only local asset origin can send main-frame bridge requests; payment pages open in an external browser without the bridge. Android System WebView must support WebMessageListener; older engines show an update instruction. Back closes the active login/save dialog before navigating local history. Local records remain on this device across logout and app restarts. SDK result is never membership confirmation: web must sync the order with the server after callback / app return. Process death loses pending bridge responses; order list refresh/sync restores server truth.

JSON backup/import uses Android's system document picker and only its selected URI. The advertised protocol limits files to 50 MiB and ordered 24 KiB raw chunks, with one active transfer, a 120-second picker deadline, 60-second idle deadline and 15-minute total lifetime. Cancelling closes the owned stream without deleting the selected file. Import validates complete strict UTF-8 JSON before the local transaction; successful export follows flush/close. Browser download fallback does not stand in for native export success. Current emulator WebView Chrome 83 was checked for decoder/own-key compatibility. Physical-device providers, every provider fault and production signing remain unverified.

WeChat SDK 6.8.34 and Alipay SDK 15.8.42 are actual downloaded Maven artifacts. WeChat requires registered app/package/debug or production certificate and merchant backend; its callback is `app.xuanyu.client.wxapi.WXPayEntryActivity`. Alipay expects `{orderString}`; WeChat expects `{appid,partnerid,prepayid,package,noncestr,timestamp,sign}`. No merchant secrets are stored in the app. Real merchant payment and device callbacks are not verified without credentials/device.

Sources consulted: [Android local content](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content), [origin-restricted bridge](https://developer.android.com/develop/ui/views/layout/webapps/native-api-access-jsbridge), [WebKit release](https://developer.android.com/jetpack/androidx/releases/webkit), [WeChat official](https://open.weixin.qq.com/), [Alipay Android integration](https://opendocs.alipay.com/open/54/104509). Some payment documentation requires an authenticated browser; do not treat build success as merchant certification.
