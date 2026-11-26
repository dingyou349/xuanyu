# 原生交付与 PC 子宿主只读审计

审计对象：`C:\Users\mi\Desktop\Horosa\horosa-mobile`，当前 HEAD `f69f5482e66607062130871e3e9d6311c45f4a0e`，提交时间 2026-10-05 19:16:51 +08:00。仅读取源码、Git 记录、文件属性及 ZIP 内资源；未构建、同步资源、连接设备、安装应用或启停服务。唯一写入为本报告。所有发现来自本次读取；历史验证文档仅用于界定其实际证明范围，不沿用其结论为当前 HEAD 的验证结果。

## 结论

当前 Web 源码、最新 Web dist、PC 子宿主和原生 APK/HAP 尚未形成一致交付。Android/Harmony 最新现有包是 10 月 3 日、来源提交 `629cc2e67f48c1b1857a2d1bca991190b41772be` 的 0.3.0 旧版；此后有 34 个提交，涉及本审计范围 56 个 Web 源文件/构建配置。新原生宿主没有额外改动，但包内 Web 未更新。当前主流程也未挂载 `PcTechniqueHost`，PC 子帧没有进入 Web、原生产物。发布包与现代 Android 系统集成仍存在明确缺陷和验证缺项。

## 明确发现

### N1 · P1 · 原生包仍交付旧 Web，10 月 5 日功能与 UI 修复没有进入 App

- 定位：`apps/android/app/src/main/assets/web/index.html:12`、`apps/harmony/entry/src/main/resources/rawfile/web/index.html:12`、`artifacts/0.3.0/build-manifest.json:3`、`scripts/sync-web-assets.py:63`。
- 原生源目录各有 6 个文件，共 364,708 bytes，更新时间 2026-10-03 07:00:49–50；两个目录逐文件 SHA-256 全部相同。
- 最新 `web/dist` 仅 4 文件，共 1,636,496 bytes，更新时间 2026-10-05 19:16:25；原生 JS 是 `index-Cne0i8U7.js`，最新 Web JS 是 `index-BB7zW20f.js`，CSS 也完全不同。
- 实际现有 APK、HAP 的全部 6 个随包 Web 文件与旧原生目录逐字节相同，与最新 Web 主 JS/CSS 不同。两个包与 `artifacts/0.3.0` 副本整包 SHA-256 相同。网站构建/发布不会更新本地随包 App。
- 构建清单的 sourceCommit 明确是 `629cc2e...`；它到当前 HEAD 有 34 个提交。本范围差异为 56 个文件，33,454 行增加、1,637 行删除。不能把同为版本号 0.3.0 当作同一实现。
- 影响：新版 25 类推运界面、重绘术数模块、塔罗快捷入口、自然语言品牌、响应式抽屉及星盘裁切等源码更新不能据此宣称已交付到现有 App。

| 实际文件 | bytes | SHA-256 |
| --- | ---: | --- |
| 最新 Web `assets/index-BB7zW20f.js` | 1,429,346 | `6f7a94eda4feaeb47f3b1eb429069edd4180f68f8bfcba1694eb055185f67ee7` |
| 原生/App 内 `assets/index-Cne0i8U7.js` | 347,000 | `ea843e2341c661d26a96e9518163b1435fc3b73cc2daf1decfd976537525c55c` |
| 最新 Web `assets/index-DhBzLJ57.css` | 204,196 | `78df236cb65da282697f8ab06256485717cd20c76f2fe6181b155d3cc11de9f9` |
| 原生/App 内 `assets/index-CEFzsgn8.css` | 14,787 | `145b819b01cee9c5a5cabd0b5b3e65fb692a76b8894f4ec55e11963f42c27cc6` |

### N2 · P1 · PC 子宿主不在生产 Web 和两套原生资源中，构建链没有闭合

- 定位：`web/src/pc/frameDocument.ts:4`、`web/vite.config.ts:46`、`scripts/sync-web-assets.py:15`、`scripts/sync-web-assets.py:27`、`deploy/README.md:16`。
- `pc-ui/dist` 有 5 个文件，共 16,388,799 bytes，时间 2026-10-04 00:19:10；其中 `frame.html` 为 9,364,831 bytes，SHA-256 `9f60217fb7faca83f61fc245a55119547bc13d216f6d3cdf8903b4025bcb8e00`。
- `web/dist/pc`、Android `assets/web/pc`、Harmony `rawfile/web/pc` 都不存在。所有真实 0.1.0、0.2.0、0.3.0 APK/HAP 内均为 0 条 `/pc/` 资源；当前两个构建输出包也为 0 条。
- PC loader 固定从父页面相对 `pc/frame.html` 读取。开发中 Vite 从独立 `pc-ui/dist` 提供；preview 则从不存在的 `web/dist/pc` 提供，因此开发目录存在不能证明生产闭包存在。
- `web/vite.config.ts` 的 PC 插件只有开发/预览 middleware，没有构建复制；同步脚本仅要求父 `index.html` 存在并复制现有 `web/dist`，既不构建 PC 子产物，也不拒绝缺失 `pc/frame.html`。
- 本工作区 `deploy/runtime` 不存在；实际 `.runtime` 存在且部署文档将它作为固定核心快照。不能把 `deploy/runtime` 的缺失误报为核心运行时被删除，也不能从当前 Caddy 配置证明运行网关已包含 PC 产物。
- 影响：即使后续将 PC 宿主挂到主 UI，现有 production/native 闭包仍无法读取子帧；必须同时验证父构建、同步目录及最终包内后代资源。

### N3 · P1 · 原 PC-source 宿主尚未进入主流程，PC 格式档案仍显式不可渲染

- 定位：`web/src/pc/PcTechniqueHost.tsx:16`、`web/src/App.tsx:288`、`web/src/ResultPanel.tsx:74`。
- `rg -n PcTechniqueHost web/src` 只命中组件自身的声明/接口；`App.tsx`、`ResultPanel.tsx` 和其他主流程无导入或挂载。
- 最新 Web bundle 中固定 loader 路径 `pc/frame.html` 出现 0 次，符合未引用代码被移除的事实。
- 本地读取到 `calculationFormat === 'pc-v1'` 时 App 清空当前视图并显示 `PC_RENDERER_UNAVAILABLE`；ResultPanel 对任何带 `calculationFormat` 自有属性的图表也直接返回该提示。
- 影响：当前绘制的新 React 术数板不等于原 PC-source iframe 已完整嵌入；不能据这些独立板宣称原 PC 全功能 UI 已进入主操作流程。

### N4 · P1 · targetSdk 36 仍只使用旧系统返回 API，Android 16 不会执行 Web 返回逻辑

- 定位：`apps/android/app/build.gradle.kts:5`、`apps/android/app/src/main/java/com/horosa/mobile/MainActivity.kt:91`、`apps/android/app/src/main/AndroidManifest.xml:4`。
- Android targetSdk 为 36，Activity 继承平台 `Activity`，唯一返回逻辑为弃用的 `onBackPressed()`；无 `OnBackInvokedCallback`、AndroidX `OnBackPressedDispatcher`，Manifest 也没有临时 `enableOnBackInvokedCallback=false`。
- Android 官方规则明确：target SDK 36 且运行 Android 16 时，默认 predictive back 下不再调用 `onBackPressed`，也不派发 `KEYCODE_BACK`。[官方 Android 16 行为变更](https://developer.android.com/about/versions/16/behavior-changes-16#predictive-back)
- 影响：在该平台条件下，保存/登录弹窗及 Web history 的返回顺序会绕过当前实现，进入系统默认 Activity 返回。历史 API 30 模拟器的“返回关闭弹窗”通过不能覆盖这一缺陷。本次未操作 Android 16 设备；这是源码与官方平台规则的确定不兼容。

### N5 · P2 · Android 横竖屏或窗口重建会重新加载入口，临时操作状态没有恢复

- 定位：`apps/android/app/src/main/AndroidManifest.xml:5`、`apps/android/app/src/main/java/com/horosa/mobile/MainActivity.kt:18`、同文件 `:81`、`:100`。
- Activity 未声明 orientation/screenSize 配置处理；`onCreate(state)` 无读取/恢复 state，总是新建 WebView 并加载固定 index；没有 `onSaveInstanceState`、WebView `saveState/restoreState` 或临时排盘状态保存。销毁时直接 `web.destroy()`。
- 平台默认在屏幕方向等配置改变后销毁并重建 Activity。[官方配置改变机制](https://developer.android.com/guide/topics/resources/runtime-changes)
- 影响：未保存的输入、临时计算结果、打开的弹窗和当前滚动位置会随 WebView 重建丢失。IndexedDB 中明确保存过的本地档案不属于这里的丢失范围。本次未旋转设备；静态缺失已确认，真实旋转/折叠/分屏路径仍待验。

### N6 · P2 · 新二级术数 BottomSheet 没接系统返回，返回会先导航或退出

- 定位：`web/src/ModuleForm.tsx:99`、`:113`、`:232`、`:356`、`apps/android/app/src/main/java/com/horosa/mobile/MainActivity.kt:91`、`apps/harmony/entry/src/main/ets/pages/Index.ets:82`。
- 二级面板的打开/关闭只更新 React `isSecondaryOpen`；它处理 Escape 和点击关闭，不写 history，也没有 popstate/hashchange 的关闭接入。
- Android/Harmony 返回均只检查 Web history，再 backward/goBack 或交给系统退出；桥接命令列表没有“先关闭当前 UI”请求。PC 子宿主提供的 `back()`/`canGoBack` 同样未在主流程消费。
- 影响：当前新版 Web 进入原生后，“更多术数”抽屉打开时系统返回不遵循先关闭面板再退出页面的顺序。现有旧包没有该新面板，旧版登录/保存弹窗的返回证据不能覆盖它。

### N7 · P1（PC-source 接入旧 Android WebView 的兼容性阻断）· 声明 chrome83 目标却保留 Object.hasOwn

- 定位：`pc-ui/vite.config.js:22`、`pc-contract/validate.ts:181`、`:186`、`:188`、`pc-ui/src/environment/frameBootstrap.js:49`、`pc-ui/src/environment/request.js:64`、`pc-ui/src/natal/NatalSurface.jsx:17`。
- PC build 明确以 `chrome83` 为目标；实际 PC JS bundle 内有 8 次 `Object.hasOwn` 调用，全部为调用，不是定义/polyfill；最新父 Web bundle 内也有 7 次。PC 源码/入口/构建未找到该 API 的兼容补丁。
- 子帧每个 operation 在发送前都调用 `validatePcOperation`，其中 operation/必填字段判断直接调用 `Object.hasOwn`；即使不恢复带 drawer 的快照，也会进入这个路径。
- 当前原生最低 SDK/桥接门槛未保证 JS 引擎具备该 API。已读取的历史实机式模拟器证据 `docs/verification/anonymous-local-cloud.md:38`、`:85` 明确 Android WebView 为 Chrome 83，并曾实际因缺少 `Object.hasOwn` 导致导入失败而修复父端；新共享 PC validator 又重新引入同一 API。
- 影响：后续将 PC-source 宿主和资源接入该已验证旧引擎时，PC operation 仍在本地校验阶段抛 TypeError，不能认为 `target:'chrome83'` 已提供运行时内置 API polyfill。当前旧 App 不含 PC-source，不能声称已在设备上复现了这条新路径。

## 平台集成缺项与发布证据边界

### P2 风险 · 现代安全区与键盘策略没有原生接入证据

- Android 直接 `setContentView(web)`，未见 WindowInsets、cutout 或 IME inset 回调；target36 在 Android15/16 的边到边显示条件需要处理覆盖区。[官方边到边规则](https://developer.android.com/develop/ui/views/layout/edge-to-edge)
- Web viewport 是 `width=device-width,initial-scale=1.0`（`web/index.html:5`），仅部分底部 CSS 使用 `env(safe-area-inset-bottom)`（`web/src/styles.css:4240`、`:7107`）；没有 top/left/right 安全区处理或 visualViewport/键盘高度处理。
- Android Manifest 未声明 windowSoftInputMode；Harmony 全屏 Web 宿主也没有 avoid-area 或键盘状态适配。现有证据没有新版抽屉在软键盘、刘海横屏、手势/三键导航、Android15/16 环境的可见与可点区域验证。
- 本次没有真机测量遮挡；因此此项是源码缺少策略及验证缺项，不把具体遮挡像素或键盘故障标成已复现。

### 发布包、文件能力、权限与网络的实际边界

- 现有 0.3.0 APK 明确 debug-signed，HAP 明确 debug unsigned；没有正式签名包。两个随包 `native-build.json:1` 均为 `release:false`、API `http://10.0.2.2:8088`。该配置在此前两模拟器被验证为宿主网关，不能直接推广到普通真机/公开网络；README 明确真机需 LAN 地址或 HTTPS 域名。
- Android 已限制 `allowFileAccess/allowContentAccess=false`，仅 INTERNET 权限；JSON 文件能力走系统 DocumentProvider 的所选 URI与24 KiB分块。Harmony 同样仅 INTERNET 权限，走 DocumentViewPicker；没有证据支持“任意文件分享、图像导出、系统分享面板”全功能已实现。没有将缺少通用 WebChromeClient 当作当前 JSON 导入故障：`ArchivePanel.tsx:342` 在原生桥存在时有独立导入按钮。
- 历史 0.3.0 有真实模拟器 JSON provider 往返与取消证据，最大已验证 52,428,799 bytes；这不能证明新 HEAD、新 PC iframe、所有真机 provider、所有错误路径或横屏/键盘行为。
- Harmony pay 在 `Index.ets:51` 明确返回 `PAYMENT_SDK_UNAVAILABLE`；实际商户交易、支付回调、生产 API CORS/TLS、真机签名/商店、生产数据库和云 AI 不在本次已验证范围。
- `artifacts/0.3.0/build-manifest.json` 的 reviewStatus 仍是 Task6/整分支控制器最终审查 pending；limits 记录全部 47,059 PC matrix anchors 当时尚未验。它是旧来源的发布证据，不能据此为当前源码解除待验状态。
- Android `verifyBundledWeb`（`app/build.gradle.kts:20` 起）只验证 index/config 存在，Release 时检查字符串包含 release/https；`sync-web-assets.py:47` 原生配置不记录 sourceCommit 或资源完整清单。现有门禁不会因为最新源码变化、缺 PC 子帧或旧 Web 包而拒绝 debug 构建。

## 当前包与构建时间证据

时间为本机文件 LastWriteTime；APK ZIP 文件时间固定为 1981-01-01，不能据此推算 APK 真实构建时间。HAP 内 Web ZIP 条目为 2026-10-03 07:03:52–54。构建输出/复制产物的 LastWriteTime 不完全相同，但整包 hash 相同，因此时间只作辅助，来源依据已读取 manifest 和实际 bytes。

| 文件 | bytes | LastWriteTime (+08:00) | SHA-256 |
| --- | ---: | --- | --- |
| `apps/android/app/build/outputs/apk/debug/app-debug.apk` | 1,835,999 | 2026-10-03 06:28:09 | `67895e6327c19bd30abac7f05ad0a6b98951a01a625e66922bd93992858133e8` |
| `artifacts/0.3.0/horosa-android-0.3.0-debug.apk` | 1,835,999 | 2026-10-03 07:08:02 | 同上 |
| `apps/harmony/entry/build/default/outputs/default/entry-default-unsigned.hap` | 435,520 | 2026-10-03 07:03:54 | `928d133b6861bea097f11d0bdf5dfa700f5f94ffa116a4c3b1ab61b998e41a31` |
| `artifacts/0.3.0/horosa-harmony-0.3.0-unsigned.hap` | 435,520 | 2026-10-03 07:08:02 | 同上 |

Android `MainActivity.kt` 与 Harmony `Index.ets` 当前文件均逐字节规范化换行后等于旧 sourceCommit 中的同路径；新问题不是“宿主已升级但未重包”，而是宿主规则与新 UI/平台要求未衔接，Web 随包资源又同时落后。

## 验证限制

本次未运行设备、浏览器/新服务、构建或自动测试；只做当前 hash/ZIP/时间/入口引用/源码策略审计。最新 Web dist 比当前 HEAD 提交时间早约26秒，且未携带自身源码指纹，因此只能确认它是最新现存 Web 构建，不能在没有新构建证据时宣称其可重现对应 HEAD。PC dist 比该 HEAD 早约两天，也没有和主产物一起发布的 sourceCommit 清单。允许的报告外没有代码、构建产物或服务修改。
