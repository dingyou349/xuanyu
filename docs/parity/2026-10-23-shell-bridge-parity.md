# 2026-10-23 · 三壳桥接一致性审计（web ↔ Tauri / Android / Harmony）

**一句话结论**：三壳注入面（HorosaNative 9 操作）已字段级一致；**算盘通道只有 Tauri 有**，而 web 侧 tauriBridge 的非 Tauri 分支用相对路径 fetch，在 Android/Harmony 的虚拟域下必然失败且不回退离线引擎 → 原 P0，2026-10-23 已修复（见四）。深链三壳均无，本版不提供。

## 〇、口径与取证

- 审计对象：web/src/platform/tauriBridge.ts（439 行）、web/src/bridge.ts（114 行）、web/src/api.ts、web/src/offline.ts、web/src/App.tsx、web/src-tauri/{src/lib.rs, Cargo.toml, capabilities/default.json, tauri.conf.json}、apps/android/app/src/main/java/com/horosa/mobile/MainActivity.kt（127 行）+ NavigationPolicy/ArchiveTransferPolicy/NativePayments/AndroidArchiveFiles、apps/harmony/entry/src/main/ets/pages/Index.ets（136 行）+ archive/ArchiveFiles.ets、scripts/sync-web-assets.py。
- 只读静态审计：未构建、未运行任何壳；所有结论为源码级证据（file:line）。「未提供」= 三壳中确实不存在该能力，不是没查。
- 机器门禁：web/tests/shell-bridge-parity.test.ts（16 用例 = 12 静态契约 + 3 非 Tauri 基址 + 1 harmony；任一侧漂移即红，本文 ≤120 行也由它守护）。

## 一、能力 × 三壳矩阵（8 行）

| 能力 | Tauri 桌面 | Android | Harmony |
| --- | --- | --- | --- |
| RPC 通道 | 7 命令 web/src-tauri/src/lib.rs:966-974（chart_rpc / calculate_chart / universal_backend_rpc / astro_predictive_native / xuanshi_rpc / pc_operation / get_backend_info） | 未提供（只有 9 op 桥，MainActivity.kt:80-100） | 未提供（Index.ets:37-61） |
| 注入名 | window.__TAURI_INTERNALS__（tauriBridge.ts:16-18） | HorosaNative（MainActivity.kt:71） | HorosaNative（Index.ets:93） |
| 回传方式 | invoke() Promise | reply.postMessage（MainActivity.kt:80-99）→ bridge.onmessage（bridge.ts:83） | runJavaScript 派发 horosa:native-response（Index.ets:66-69）→ window 事件（bridge.ts:61-63） |
| 拦截请求 | 无（自定义协议 + frontendDist ../dist，tauri.conf.json） | WebViewAssetLoader /assets/ + /data/ /astrodata/ /planetarium/ /vendor/（MainActivity.kt:29-55）；**/api/* 不拦 → 落到真实网络** | onInterceptRequest 全部 horosa.local → rawfile（Index.ets:95-121）；未命中 404 空体 |
| 离线资源 | bundle.resources ephe/ + dist | assets/web（asset loader 唯一入口） | rawfile/web（getRawFileContentSync） |
| 时钟时区 | calculate_chart 注入 chrono::Utc::now（lib.rs:367） | 无注入 → 离线引擎用设备时钟（web/src/platform/offlineCalculationEngine.ts:139/:172） | 同 Android |
| 文件读写 | 未提供（无 tauri-plugin-fs，capabilities 仅 core:default） | 仅归档导入导出，50 MiB / 24 KiB（ArchiveTransferPolicy.kt:15-16） | 仅归档（ArchiveFiles.ets:12-13，同值 52428800/24576） |
| 支付回调 | 未提供 | alipay PayTask + wechat PayReq（NativePayments.kt） | 未提供：PAYMENT_SDK_UNAVAILABLE（Index.ets:50-51） |

## 二、注入契约逐条 vs tauriBridge 调用点

| 契约项 | 三壳实现 | web 调用点 | 判定 |
| --- | --- | --- | --- |
| getPlatform | Android MainActivity.kt:81；Harmony Index.ets:38-39（platform:harmony） | tauriBridge.ts:26-36 getPlatform() | 一致（2026-10-23 补 harmony：tauriBridge.ts:15、:48） |
| 9 操作桥 | 两壳同 9 种（Android :80-100 / Harmony :37-61） | bridge.ts:70-114 bridgeCall（65536 上限 :108、id 1..128 :86-90） | 一致 |
| pay | Android :93-98；Harmony 显式拒绝 :50-51 | web/src/Membership.tsx pay() → bridgeCall("pay") | 能力差异（P2，见四） |
| openExternal | Android :87-92；Harmony :52-61（8 域 allowlist） | bridge.ts:12-25 trustedPaymentUrl（同 8 域） | 一致 |
| 6 个 archive op | Android :82 → AndroidArchiveFiles；Harmony :40-49 → ArchiveFiles | bridge.ts:92-95、:108-109 | 一致（常量同值） |
| chart_rpc | 仅 Tauri（lib.rs:212-215） | tauriBridge.ts:281；非 Tauri :275 fallbackApiBase()+相对路径 | **P0 已修** |
| calculate_chart | 仅 Tauri（lib.rs:365-367） | tauriBridge.ts:428；非 Tauri :433 fallbackApiBase()+相对路径 | **P0 已修** |
| universal_backend_rpc / astro_predictive_native | 仅 Tauri（lib.rs:528-531 / :333-334） | tauriBridge.ts:404 与 web/src/direction/astroPredictiveNativeRpc.ts:25-29；非 Tauri :399 fallbackApiBase()+相对路径 | **P0 已修** |
| 错误形态 | Android/Harmony 均回 {id, ok, error:{code,message}}；Tauri 抛 Error | normalizeNativeInvocationError:196-206；bridge.receive :35-59 解 error.message | 一致（可区分） |
| HorosaBridge 兼容名 | 无任何壳实现 | bridge.ts:66、:77 | P2 死兼容 |

## 三、深链与刷新

- 深链：**无**。AndroidManifest.xml 无 android:scheme / VIEW data；apps/harmony/entry/src/main/module.json5:1 skills 仅 entity.system.home + ohos.want.action.home；web/src 全量 grep「horosa://」0 命中。→ 本版不提供。
- 刷新：三壳都加载静态入口（Android MainActivity.kt:105 /assets/web/index.html；Harmony Index.ets:88 https://horosa.local/web/index.html），URL 只带 hash；hash 由前端解析（App.tsx:591-601，routeHash(stored)===location.hash 才用，否则 readRoute()）→ 刷新可恢复。
- 前进后退：Android onBackPressed canGoBack→goBack（MainActivity.kt:115）；Harmony onBackPress accessBackward→backward（Index.ets:82-85）；pushState 条目在 WebView 历史内，goBack 触发 popstate。
- 唯一 pushState 在 web/src/App.tsx:405（history.pushState + routeHash），web/src 无任何 location.pathname 赋值（测试全量校验）。正因为是 hash 路由，路径不会交给静态拦截；若改 path 路由：Harmony 未命中 rawfile → 404 空体（Index.ets:117-119），Android asset loader miss → return null → 真实网络失败 → onReceivedError 显示「页面加载失败，请重试」（MainActivity.kt:63-65）。

## 四、P0 / P1 / P2

**P0（2026-10-23 已修复；修复前壳内直连面板必现失败，Android/Harmony）**

- 原证据（修复前）：tauriBridge.ts:258、:382、:416 都是 fetch("/api/v1/...") 相对路径；壳内 origin = https://appassets.androidplatform.net 或 https://horosa.local ⇒ 请求落虚拟域（Android 不拦→真实网络失败；Harmony 当 rawfile 查→404 空体）。这两条分支不回退离线引擎（只有 api.ts:288-291 有 calculateChartOffline / pcOperationOffline 兜底）。
- 受影响调用点（绕过 api.ts 直连）：web/src/direction/AstroDirectBoard.tsx:199-201、:299；web/src/components/result/AstroOriginalSynastryNative.tsx:51；WesternClassicalDegreesPanel.tsx:56；WesternSixTechniquesPanel.tsx:86；WesternTimeLordsPanel.tsx:152；web/src/ai/original/predictive/zrSnapshot.ts:465；web/src/direction/astroPredictiveNativeRpc.ts:29。
- 已落地（lead 批准，仅动非 Tauri 分支）：tauriBridge.ts:28-33 `fallbackApiBase()`（读 window.HOROSA_API_BASE_URL、trim、去尾斜杠、空串/未设置返回空串），Window 声明 :11；三处 fetch 改为 `fallbackApiBase() + "/api/v1/..."`（:275 chart-rpc、:399 predict/native、:433 calculate）。isTauri 分支、命令名、payload 与错误语义未动。
- 与 api.ts:6-17 同源；空串保持相对 ⇒ 浏览器直连、dev 代理与既有测试行为不变。刻意未搬 api.ts:10-16 的「正式环境必须 HTTPS」强校验：模拟器 debug 态 http://10.0.2.2:8088 合法，强校验会打断联调（release 由同步脚本拦非 https）。
- 红→绿证据：新增 3 例（未设置→相对 / https://horosa.local→绝对 / 末尾斜杠→无双斜杠）。修复前 2 红 1 绿（空串守卫本应绿），修复后 3 绿；同一文件 16/16 通绿。

**P1**

- ~~getPlatform 无 harmony 分支~~ → **已修复**：PlatformType 加 harmony（tauriBridge.ts:15），判定 /harmony|arkweb/i（:48）且早于 linux（ArkWeb UA 也含 Linux 片段）；测试 1 例（UA = OpenHarmony 5.0 + ArkWeb/4.1.6.1）。
- Tauri 的第三方登录通过 `open_github_authorization`、`open_google_authorization` 和 `open_discord_authorization` 校验各平台授权地址，再用 `tauri-plugin-opener` 的 Rust API 打开系统浏览器。关闭链接点击脚本，WebView 能力为 `core:default`。Android 和 Harmony 也核对发起页和授权地址后调用系统浏览器。通用 `openExternalUrl` 沿用 DOM 链接回退。
- 提交态是 debug 包：两壳 native-config.js = HOROSA_NATIVE_DEBUG=true + http://10.0.2.2:8088，native-build.json release:false（scripts/sync-web-assets.py 产物，两壳 web/ 目录均已 gitignore）；release 必须 --release + https（脚本会拦非 https）。10.0.2.2 仅模拟器宿主网关，真机需 LAN/HTTPS。

**P2**

- Harmony 支付本版不提供（PAYMENT_SDK_UNAVAILABLE），Android 提供 → 需产品声明差异。
- bridge.ts:60 (window as any).horosaReceive 赋值两壳都不调用（死码，仅单测引用）。
- pcOperationNative 无非 Tauri 分支（tauriBridge.ts:434-438）；api.ts:254 只在 isTauri 内调用，正常路径不受影响。
- HorosaBridge 兼容名无任何壳实现（bridge.ts:66、:77）。
- 两壳 web/ 目录被 ignore（apps/android/.gitignore:5、apps/harmony/.gitignore:6，git ls-files 各 0），构建前必须跑同步脚本；缺 native-config.js 时 api.ts base 为空 → 与 P0 同症状。

## 五、本版不提供（诚实声明）

- 深链 / URL Scheme：三壳都无（无 android:scheme、无 skills uris、web 无 horosa://）。
- Harmony 支付：未验证鸿蒙官方支付 SDK，仅网页支付 + 订单查询兜底。
- 桌面（Tauri）支付与归档导入导出：未提供（无对应命令）。
- Android/Harmony 原生算盘：未提供（只能 HTTP 或离线 TS 引擎；无壳内自适应）。
- Service Worker 离线缓存：壳内永不注册（offline.ts:63-85，检测到 HorosaNative/HorosaBridge/HOROSA_NATIVE_DEBUG/HOROSA_API_BASE_URL 即 return）。

## 六、复跑与验收

- cd web && npx vitest run tests/shell-bridge-parity.test.ts（16 用例全绿；tsc --noEmit 0 错）。
- grep -rn "HorosaNative" 三处：apps/android/app/src/main/java/com/horosa/mobile/MainActivity.kt:71、apps/harmony/entry/src/main/ets/pages/Index.ets:93、web/src/bridge.ts:66（另 bridge.ts:77 兼容名；apps/harmony/entry/build/default/cache/.../Index.ts:191 为构建缓存生成物）。
- 矩阵 8 行；2026-10-23 本轮只改 web/src/platform/tauriBridge.ts + 本测试 + 本文（P0 与 getPlatform P1 落地），未提交。
