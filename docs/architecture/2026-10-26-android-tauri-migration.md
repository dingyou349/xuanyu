# Android 改用 Tauri 承载的迁移方案（2026-10-26）

> 状态：**方案待批准**。
> 决策（2026-10-26，用户确认）：移动端保留「Web UI 一套 + 原生壳承载」，
> **Android 从手写 Kotlin WebView 宿主（`apps/android`）改用 Tauri Android**
> （`web/src-tauri`）；鸿蒙不受影响，继续用 `apps/harmony` 的 ArkTS/ArkWeb 壳
> ——**Tauri 不支持鸿蒙**，这一端无法被 Tauri 取代。

## 1. 为什么要先说清楚代价

这不是「换个壳」，是**用一个未经构建验证的脚手架替换一个已发布验证过的成品**。
两者的完成度差得很远：

| | `apps/android`（现役） | `web/src-tauri/gen/android`（目标） |
| --- | --- | --- |
| 性质 | 手写 Kotlin 宿主，8+ 次提交持续演进 | **原封未动的 Tauri 脚手架**，自 `e83ff8f7` 加入后再未改动 |
| `MainActivity.kt` | WebView 宿主 + 桥接 + 返回键 + 生命周期 | 一行 `class MainActivity : TauriActivity()` |
| SDK | compileSdk 36 / minSdk 26 | compileSdk 34 / minSdk 24 |
| 支付 | 真实支付宝 15.8.42 + 微信 6.8.34 | 无 |
| 档案 | SAF 选择器 + 50 MiB / 24 KiB 分块协议 + 策略状态机 | 无 |
| 桥接 | origin 锁定的 `WebMessageListener` | 无 |
| 测试 | 18 个 JUnit | 无 |
| 产物 | `artifacts/0.3.0/horosa-android-0.3.0-debug.apk`，已在模拟器验证 | 从未构建 |

**结论：迁移必须先补齐原生能力，不能直接切。** 好在这批原生逻辑是**与 UI 技术栈无关的**，
可以整体搬进一个 Tauri Android 插件，只换接线方式，不重写逻辑。

## 2. 目标架构

```
web/src  （唯一前端）
   │
   ├── Tauri invoke ─────► web/src-tauri（Rust）
   │                         ├─ 7 个计算命令（已有）
   │                         └─ tauri-plugin-horosa-mobile（新增，Kotlin）
   │                              get_platform / pay / open_external
   │                              archive_export_start|write|finish
   │                              archive_import_start|read|cancel
   │                       桌面 + Android 共用
   │
   └── HorosaNative.postMessage ──► apps/harmony（ArkTS/ArkWeb，不变）
```

前端在 `isTauri()` 时走 `invoke`，否则回落到现有的 `HorosaNative` 桥。两条通道暴露**同一个
能力接口**，UI 不感知差别——这正是 `web/src/bridge.ts` 现在已经在做的抽象。

## 3. 落差清单（Tauri 侧必须补的东西）

### 3.1 Tauri 命令目前只有计算

`web/src-tauri/src/lib.rs` 注册了 7 个命令，全是计算：
`xuanshi_rpc`、`chart_rpc`、`calculate_chart`、`astro_predictive_native`、`pc_operation`、
`get_backend_info`、`universal_backend_rpc`。
**没有任何**平台信息、支付、档案文件传输的命令。

### 3.2 `Cargo.toml` 里没有任何 Tauri 插件，但前端已经在调插件

`web/src-tauri/Cargo.toml` 没有声明任何 `tauri-plugin-*` 依赖，而
`web/src/platform/tauriBridge.ts:145,149` 却在 `invoke("plugin:opener|open_url")` 与
`invoke("plugin:shell|open")`。**这两条调用在 Tauri 上必然失败**（`openExternal` 目前是坏的）。
迁移时必须一并修掉：要么加 `tauri-plugin-opener`，要么把打开外链做成自建命令。

### 3.3 前端桥接不认识 Tauri

`web/src/bridge.ts` 的 `hasNative()` 只认 `window.HorosaNative?.postMessage` 与
`window.HorosaBridge?.postMessage`，**不认 Tauri**。所以当前在 Tauri 里，`getPlatform`、
`pay`、`openExternal`、`archive*` 这 9 个操作全部不可用。

### 3.4 资源打包方式不同

- 现在：`scripts/sync-web-assets.py` 把 `web/dist` 复制进 `apps/android/app/src/main/assets/web`，
  并注入 `native-config.js` / `native-build.json`；同一个脚本也喂鸿蒙。
- Tauri：`tauri.conf.json` 的 `frontendDist: ../dist` 由 Tauri 自己打包，不走该脚本。

迁移后 `sync-web-assets.py` 收窄为**鸿蒙专用**。

### 3.5 CORS 白名单要加 Tauri 的来源

后端显式允许了两个壳的来源：Android 的 `https://appassets.androidplatform.net`
与鸿蒙的 `https://horosa.local`（README:58）。Tauri Android 的页面来源**不是**这两个
（Tauri 2 移动端默认是 `tauri.localhost` 一类的虚拟域）。迁移时必须把 Tauri 的来源加进
后端 CORS，否则 API 全部被拒。**这一条最容易在联调时才发现。**

### 3.6 星历路径语义不同

`lib.rs` 的 setup 里做的是 `ephemeris::set_data_path(app.path().resource_dir()?.join("ephe"))`。
`resource_dir()` 在移动端与桌面语义不同，且 `gen/android` 已经自带
`app/src/main/assets/ephe/`（整套星历，含 `seasm*`）。这条要实测确认能读到。

## 4. 迁移设计

### 4.1 原生能力：新建 Tauri Android 插件 `tauri-plugin-horosa-mobile`

把 `apps/android` 里**与 UI 技术栈无关**的 Kotlin 整体搬过来，逻辑不改：

| 现文件 | 作用 | 迁移后 |
| --- | --- | --- |
| `NativePayments.kt` | 支付宝 `PayTask` / 微信 `IWXAPI` 真实调用 | 插件内 `pay` 命令 |
| `PendingWechatPayment.kt` | 55 s 超时、按 `transactionId` 关联回调 | 原样保留 |
| `wxapi/WXPayEntryActivity.kt` | 微信回调入口 | 注册进 Tauri 的 manifest，回调转发到插件 |
| `AndroidArchiveFiles.kt` | SAF 选择器 + 分块读写 | 插件内 `archive_*` 命令 |
| `ArchiveTransferPolicy.kt` | 50 MiB / 24 KiB / 三段超时的状态机（纯 Kotlin，无 Android 依赖） | **原样保留** |
| `NavigationPolicy.kt` | 本地来源与 8 个支付域白名单 | 保留，作为 `open_external` 的校验 |

配套的 18 个 JUnit 测试（`ArchiveTransferPolicyTest`、`PendingWechatPaymentTest`、
`NavigationPolicyTest`）**原样搬走**，它们不依赖宿主。

### 4.2 前端桥接：`bridge.ts` 增加 Tauri 分支

`web/src/bridge.ts` 的 `bridgeCall()` 在 `isTauri()` 时改为 `invoke("plugin:horosa-mobile|<cmd>")`；
`hasNative()` 增加 `isTauri()` 判定。**`HorosaNative` 通道保留给鸿蒙**。
这样同一个 `bridgeCall("pay", …)` 在 Tauri Android 与鸿蒙上都能用，鸿蒙继续返回
`PAYMENT_SDK_UNAVAILABLE`。

### 4.3 打包与配置

- Android 改用 Tauri 打包（`frontendDist`），不再经 `sync-web-assets.py`。
- `tauri.conf.json` 补 Android 相关配置（版本号、图标、权限）。
- 后端 CORS 增加 Tauri 来源（见 §3.5）。

## 5. 阶段与验收

| 阶段 | 产出 | 验收 |
| --- | --- | --- |
| **T0 脚手架冒烟** | `pnpm tauri android init` 重建生成物；debug 包装到模拟器 | 能安装、能启动、页面渲染出首页 |
| **T1 平台信息与外链** | 插件骨架 + `get_platform` / `open_external`；顺带修掉 §3.2 的插件缺失 | 前端 `getPlatform()` 返回 `android`；外链走白名单 |
| **T2 档案通道** | SAF 选择器 + 分块协议 + 策略类 + 18 个 JUnit 测试迁移 | 小盘往返、接近 50 MiB 往返、重启保留、返回键顺序，与 0.3.0 验收同口径 |
| **T3 支付通道** | 支付宝 / 微信 SDK + `WXPayEntryActivity` 回调 | 编译期真实 SDK 可解析；有凭据时真机回调（无凭据则记为未验证，与 0.3.0 同口径） |
| **T4 桥接切换** | `bridge.ts` Tauri 分支 + `hasNative()`；CORS 加来源 | Tauri Android 与鸿蒙走同一套 `bridgeCall` 接口，各自测试通过 |
| **T5 验收与切换** | 重跑 0.3.0 验收清单；通过后删 `apps/android`；`sync-web-assets.py` 收窄为鸿蒙专用 | 原生 DOD 全绿；`apps/` 只剩 `harmony` |

## 6. 风险

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| Tauri Android 脚手架从未构建过 | T0 可能直接失败 | 工具链已核实齐备：tauri-cli 2.12.1、NDK 20/23/25、`aarch64-linux-android` 等 target、cargo-ndk 3.5.4、JDK 17。T0 就是为验证它 |
| 生成物缺失 | `settings.gradle` 引用的 `tauri.settings.gradle`、`app/tauri.properties` 等被 gitignore，工作区里可能是旧的 | T0 用 `tauri android init` 重建 |
| 支付回调在 Tauri Activity 生命周期里的转发 | 微信回调可能收不到 | `WXPayEntryActivity` 注册 + `onNewIntent`/`onActivityResult` 转发到插件，需真机验证 |
| CORS 来源 | 迁移后 API 全部被拒 | §3.5，T4 前先改后端白名单 |
| `resource_dir()` 移动端语义 | 星历读不到，排盘失败 | T0/T2 实测；必要时改为显式传 assets 路径 |
| 迁移期两个 Android 工程并存 | 维护混淆 | 明确 `apps/android` 冻结、只作回归基准，T5 删除 |

## 7. 不受影响的部分

- **鸿蒙**：`apps/harmony` 完全不动（Tauri 不支持鸿蒙）。`sync-web-assets.py` 仍需保留。
- **Web**：`web/src` 不改（只加桥接分支）。
- **计算核心**：`rust/` 不改。Tauri 已经通过 `horosa_lib` 直接链接 Rust 核心，
  桌面与 Android 共用同一份依赖图。
- **验收资产**：`acceptance/`、金标、结论断言全部照旧，T5 用同一套口径验收。

## 8. 下一步

1. 批准本方案后执行 **T0**（非破坏性：只重建生成物并冒烟）。
2. T0 结果决定是否继续——若 Tauri Android 在本机跑不起来，整个迁移的前提就不成立，
   应回到 `apps/android` 而不是硬推。
