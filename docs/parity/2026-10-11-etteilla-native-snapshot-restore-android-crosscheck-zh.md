# Grand Etteilla 原生报告跨会话恢复与 Android 交叉编译验收（2026-10-11）

## 阶段目标及实际实现

本阶段以已经完成 532 份原版星阙 JavaScript 报告逐字验收的 Grand Etteilla 78 张 Rust 报告为唯一运行时计算真值，补齐保存/恢复的真实链路，不产生模拟牌阵、静态替代答案，也不绕过原生 Rust。

- `web/src/renderers/tarot/etteillaSnapshot.ts`：新增 v1 原生快照契约，包含确切 `request`（牌组、牌阵、随机种子、问题、逆位方式、底牌/切牌、指示牌、计时方法、澄清牌）、`result` 及保存时间；恢复前校验 schema 与完整牌阵，再用相同参数向原生 `tarot/etteilla-full-report` 重算，比较完整 `reportPreview` 和阅读对象字段。发现任何差异拒绝展示历史报告。仅前端负责快照校验；报告仍由 Rust 动态生成。
- `web/src/renderers/tarot/EtteillaNativePanel.tsx`：新增显式“保存本机原生快照 / 从本机快照恢复并验证 / 删除本机快照”功能。使用独立的 `horosa_etteilla_native_snapshot_v1` 键，避免覆盖现有 RWS 牌组快照；恢复后将全部设置与种子准确回填到控制区；请求失败、快照损坏、无 Tauri 环境、参数变更期间迟到响应均不能冒充成功结果。
- `web/src/renderers/TarotSpread.tsx`：通过同一个 v1 快照契约保存原生请求及报告至 `chart.result.tarot.nativeSnapshot`，以便图表档案被重新载入时由原生 Rust 重新校验显示。仅在存储端确实保留并重载 `Chart.result` 时实现跨会话恢复，不把它夸大为服务端多设备同步。
- 原有 TXT 导出、分享与复制逻辑不变。已存的本地快照中包含用户输入的问题及全文，使用 WebView `localStorage`，**未加密**；共享设备建议用“删除本机快照”主动清除。不存在自动上传给远端账户的步骤。

## 实际执行的核验

- 新增/扩展 `web/tests/tarot-etteilla-native-ui.test.tsx`：版本错误、参数缺失/错误、牌数不足、报告篡改、历史结果与 Rust 结果不一致、存储/恢复/删除、图表归档回载、网页环境防伪、反复恢复后参数变更失效、历史测试的原生 RPC 与 TXT 分享/导出。共 **13 项 Etteilla 专项测试全通过**；加旧塔罗 2 项基准，定向共 **15/15 通过**。
- 原有 `pc-fenzhi-tarot-fengshui-astro.test.tsx` 中按 Etteilla/Tarot 过滤的 2 项旧塔罗基准继续保持通过；其他风水/目录项目并非本阶段验收对象。
- TypeScript `tsc --noEmit` 检查通过；Vite 生产构建通过（现存大包体积与混合导入警告，不是失败）。
- Rust `cargo test --lib` 全库回归：**211 项通过，0 失败**，包括本阶段未修改的印度占星及历法模块。
- Android SDK + NDK 已确认存在；`cargo check --lib --target aarch64-linux-android` 使用本机 NDK 29 的 `aarch64-linux-android24-clang.cmd` **通过**；不修改原有 Android Gradle wrapper 工作区改动。
- `adb devices` 返回无已连接设备，因此本阶段**未完成 Android 真机安装、Tauri IPC、系统分享文件真正落盘验证**，也未宣称已完成 APK 完整打包。Rust Android 目标交叉编译和真机/Gradle/APK 是不同验收层级。

## 边界与后续方向

1. 本机 `localStorage` 仅在当前 WebView/浏览器存储分区可读取；卸载应用、清除数据或跨设备切换不提供保证。图表归档的跨会话有效性取决于外层图表持久化层实际保存/恢复 `Chart.result`。
2. 保存的报告来自上次 Rust 推算，但每次恢复都重新 RPC 比对；星阙源码或 Rust 运行版本变化后历史结果不一致时将拒绝加载，而非静默展示旧结果。
3. 对 Android 真实设备应补做：启动 Tauri、从档案恢复、断开/重连、分享面板及 TXT 文件下载实际落盘和路径验证；现在 `adb devices` 没有设备。
4. 仍需持续对齐其他塔罗历史牌系的原生 Rust 完整报告与源输出；本阶段没有改变后端的 `pendingRustTechniques: tarot`。