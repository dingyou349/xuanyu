# Web 公共桥与玄学史服务驱动验证

## 范围

本记录覆盖浏览器公共桥 `invokeUniversalBackendRpc`、玄学史 HTTP 驱动与 Tauri 健康状态。本批将 29 个参考技法的 canonical 名称及 8 个显式别名接到浏览器 `POST /api/v1/predict/native`，支持与共享 Rust 分发一致的前导斜线；未登记的名称仍按原有行为拒绝。参考技法参数整体作为 `params` 发送，包括 `wangji/xinyi` 的业务 `method` 和可能存在的 `params` 字段；既有预测端点仍保持原先的两种请求拆包语义。参考计算与服务端路由的来源和独立样本见 [参考技法的共享路由与协议验证](2026-11-16-backend-reference-routes.md) 和各领域验证记录。

玄学史增加显式 `rust-service` 驱动，向配置的本地服务发送 `POST /api/v1/xuanshi/{action}`，成功值原样返回，网络与 HTTP 错误直接报告。`tauri-rust` 保持原生通道语义；两种 Rust 驱动均保留非对象参数以便真实后端拒绝。缓存按驱动及服务基址区分，请求开始时固定目标。缺省驱动仍是 `local-fast`；`python-remote` 保留既有兼容行为。

健康检查对选中的 `rust-service` 或可用的 `tauri-rust` 发真实 `summary` 请求，15 秒内结果失败或超时报告不可用。HTTP 请求达到截止时间时通过 `AbortController` 中止；Tauri IPC 没有取消接口，超时仅停止等待，原生操作可能继续运行。`offlineReady` 描述存在离线实现，不代表当前驱动自动回退或资源已经过探测。

## 实际运行

本批测试由主代理在 2026-11-16 主工作区串行调度，以下命令的工作目录均为仓库的 `web/`。公共桥和原生健康检查实现前的 RED：

```powershell
node node_modules/vitest/vitest.mjs run tests/tauriBridge-predictive-payload.test.ts tests/xuanshi-rust-backend-and-themes.test.tsx -t '参考技法公共桥|原生健康探测' --pool=threads --maxWorkers=1 --reporter=verbose
```

该命令退出码 1，用时 8.28 秒：49 项失败、2 项通过、40 项按过滤条件未执行；失败表现为浏览器落入非 Tauri 错误或健康检查没有查询原生摘要。该统计针对筛选范围，不代表完整套件的失败数量。

接线后的 GREEN 命令：

```powershell
node node_modules/vitest/vitest.mjs run tests/tauriBridge-predictive-payload.test.ts tests/xuanshi-rust-backend-and-themes.test.tsx tests/xuanshi-backend-wasm.test.ts tests/native-capability-consistency.test.ts --pool=threads --maxWorkers=1 --reporter=dot
```

主代理报告该命令退出码 0，4 个文件、149 项通过，用时 15.15 秒。覆盖 37 个参考端点名称的公共桥选择、服务基址与参数；保留 `method` / `params`、无效对象错误、失败信封、未知端点、Tauri 路由；玄学史本地与 Rust 驱动切换、跨来源缓存、错误透传，以及 HTTP 和原生摘要健康检查的成功、失败与截止时间。测试在 fetch 和 Tauri IPC 边界使用替身与假时钟，验证实际 Web 桥的请求和状态行为，并不证明真实浏览器连接 Rust 进程、真实桌面 IPC 或所有算法输出。

`git -c core.whitespace=cr-at-eol diff --check` 已对本批相关代码和测试退出 0；`tauriBridge.ts` 保留原有 CRLF。此前的 TypeScript 检查发生在本批后续 Web 修改之前，不能作为当前代码的检查结果；当前类型检查、真实 Web/Rust HTTP 与桌面联调仍待统一执行。该专项也不等同前端全量套件或完整构建。

## 七个参考端点扩展

`predict/zr`、`predict/pd`、`qimen/pan`、`liureng/runyear`、`qizheng/moira`、`chart3d/state` 和 `chart3d/python/state` 的领域内核与服务入口已由主代理验证后，补入 Web 公共桥参考端点集合；原有移动端 `chart3d` 入口不变。这七项的完整 `method` / `params` 业务字段仍原样传入服务。当前公共桥集合与 `reference_techniques::canonical` 静态比较均有 44 个名称，差集为空；此静态比较不代替运行时联调。

实现前主代理在 `web/` 执行：

```powershell
node node_modules/vitest/vitest.mjs run tests/tauriBridge-predictive-payload.test.ts -t '新增参考端点' --pool=threads --maxWorkers=1 --reporter=verbose
```

实际退出码 1，7 项失败、59 项按过滤条件未执行，用时 2.35 秒；七项均落入非 Tauri 环境错误。接线后的四套 GREEN、当前 TypeScript 检查和真实浏览器联调尚待统一复跑；上文 149 项通过发生在这一扩展之前，不能作为扩展后通过的证据。


## 最终复跑（2026-11-17）

44 个端点名称接线后的最终十套组合实际退出 0，10 个文件、287/287 通过，54.57 秒。范围包含本报告四套桥接/驱动/能力测试、源目录阴阳历，以及本轮维护的四个界面来源套件和 AI 确认回归。原始日志和 JSON 分别为 `.scratch/backend-technique-completion/final-web-targeted.log`、`final-web-targeted-report.json`；不能将组合总数说成全部来自这四套。

当前 `node scripts/typecheck.mjs` 与 `node node_modules/vite/bin/vite.js build` 均退出 0，构建耗时 34.44 秒并复用 `web/dist/`。主题令牌和 UI sharing 守卫也通过。最新 Rust 进程的真实 TCP 对照共 128/128（见总报告），但 fetch/IPC 替身的桥接测试仍不代表真实浏览器发起这些全部请求，也不代表 WebView IPC 已验证。
