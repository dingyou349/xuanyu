# 塔罗 Etteilla 原生移动端工作区与 TXT 报告导出阶段验收

日期：2026-10-11；项目：horosa-mobile；分支：master。

## 本阶段新增功能

1. 新增 `web/src/renderers/tarot/etteillaNative.ts`。仅通过既有 Tauri 2 `universal_backend_rpc` 发起 `tarot/etteilla-full-report`；请求携带真实牌组标识 `etteilla`、源牌阵、种子、逆位、指示牌、计时、大牌覆盖等原版设置及澄清牌参数。对返回结果执行严格结构、牌组、种子、牌阵和预期张数校验，禁止网页模式模拟出牌。
2. 新增 `web/src/renderers/tarot/EtteillaNativePanel.tsx`：支持原版七种牌阵（单张、三张、三张情境、马蹄、凯尔特十字、关系、首张逆位）。可设置问题、指示牌性别、逆位模式、底牌、切牌、大牌覆盖、计时方式、澄清牌和可复现种子；展示真实 Rust `reading.draws` 和原版格式 `reportPreview`。
3. 现有 `TarotSpreadBoard` 增加 Grand Etteilla 选项及返回入口。新牌系采用独立原生工作区，不让已有 RWS / Marseille / Thoth 随机演示抽牌覆盖 Etteilla 源真值。保存当前原生结果至页面 Chart 状态，其他牌系仍沿用原 UI。
4. 原版完整报告可直接复制（失败时保留可手动复制的只读报告框），也可导出为 UTF-8 TXT。支持文件分享的 WebView 优先使用原生 Web Share API；其他环境尝试浏览器 Blob 下载。系统最终保存位置取决于 WebView / 操作系统权限，**未在真机验收，不将导出触发等同于真机保存成功**。
5. 参数变化时自动清除旧报告并拒绝延迟响应，RPC 失败时明确展示错误，没有假成功 / 模拟降级。

## 源真值依据

后端继续使用上一阶段已独立测试、与星阙原始 `reading.js`、`reportText.js` 逐字一致的 Rust 完整报告实现（累计 532 份原版黄金报告）；本阶段不修改原生计算结果，不把 UI 的测试用模拟响应当成算法验收。

## 已执行验收

- 新增 `web/tests/tarot-etteilla-native-ui.test.tsx`：**8/8 通过**。覆盖原生 RPC 入参、源响应契约、网页模式禁止伪造、原生牌位展示、复制与 TXT 下载、移动文件分享、设置变更时阻断迟到响应、后端异常处理、入口切换。
- 与旧塔罗 PC 基准按 `-t 'Etteilla|Tarot Spread Board'` 定向运行：**10/10 通过**，6 项非目标测试跳过。
- TypeScript `tsc --noEmit`：通过。
- Vite production build：通过，输出仅包含现存动态/静态导入和大包体积提示。
- Rust 原生 Etteilla RPC 测试和 168 份独立完整报告文本黄金回归：**2/2 通过**（不代表本次重新执行了全部 211 项 Rust 库测试）。

## 已知未完成及限制

- 对现有综合测试文件 `pc-fenzhi-tarot-fengshui-astro.test.tsx` 执行未过滤的回归时，该文件 8 项中 3 项失败，具体为风水罗盘界面及目录导航集成相关断言。Etteilla 定向和既有 Tarot Spread Board 专项全部通过。本阶段没有修改罗盘或模块目录代码，暂不声称全前端套件通过。
- 尚未执行 Android/iOS 安装包编译、实体设备上 Tauri IPC、文件分享 / 下载目录落盘验证，不应将模拟 jsdom 导出点击当作真机验收。Android 构建及原工作区已有改动保持原状。
- 当前保存的 `Chart.result.tarot` 带有完整原生输出，但跨会话恢复和导出功能的不同移动系统权限组合仍需后续实机专项。
- 其他历史牌组以及完整塔罗移动端统一流程仍处于待对齐范围，保持 `pendingRustTechniques: tarot` 不变。

## 下阶段目标

在 Android 真机复核来源识别、原生 IPC、长牌阵性能、文件分享 / TXT 导出；结合其他牌组的源真值样本继续移植其原生报告及统一状态恢复。