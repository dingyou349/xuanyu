# `apps/` 历史原生壳归档说明

> **目录状态**：历史归档参考（不参与当前主链路构建与桌面/Web/Tauri 发布）

本目录保留早期独立原生客户端外壳骨架，供架构溯源与历史迁移参考：

| 子目录 | 说明 | 现行状态 |
| --- | --- | --- |
| `apps/android/` | 早期原生 Android 壳工程 | Android 主链路已迁移至 Tauri（`web/src-tauri/`），详见 [android-tauri-migration.md](../docs/archive/architecture/2026-10-26-android-tauri-migration.md) |
| `apps/harmony/` | 早期 HarmonyOS 预研外壳 | 暂未启用，保留原始工程结构 |
| *(已移除)* `apps/user-native/` | 早期本地原生用户壳原型 | 已由 Tauri + `xuanyu-web` 取代并从工作区移除 |

请勿在此目录下新增与现行 `web/` 或 `web/src-tauri/` 重复的业务代码。
