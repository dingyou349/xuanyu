# 测试维护闭环验证记录

日期：2026-11-14（本机）。工作范围为现有主工作区；未清理用户数据或创建独立构建目录。

## 已验证

- `node scripts/ci/verify-all.mjs --only=test-maintenance,test-health-tests`：两个门禁通过；直接运行这两个门禁涉及的六个测试文件，39 项通过。
- `pnpm test:maintain -- scan`：识别 Web、云端、Rust、工具及默认范围外的疑似测试，显示浏览器监听、PostgreSQL 集成和人工范围的排除原因。静态识别不是完整的运行时用例清单。
- 使用该工具执行 `web/tests/astrodata-dev.test.ts`（2 项通过）、`backend/cloud-node/test/health.test.ts`（6 项通过）和 `web/tests/acg-original-source-parity.test.ts`（10 项通过、1 项失败）；通过、失败和进程退出分别写入账本。ACG 失败是冻结 SHA-256 与当前文件不一致，需要核对来源及业务约定。
- 由历史 Vitest 缓存整理的 [214 个失败文件清单](2026-11-13-web-legacy-failure-files.json)已按原运行时间导入；重复导入不产生重复事件。它只标记文件级历史线索，旧报告没有足够信息证明当前结果。
- `git hook run pre-commit` 实际调用已安装的钩子：盘点暂存区并复跑一个旧问题 `web/tests/ai-action-plan.test.tsx`；2 项失败已记账，Git 钩子仍返回 0。另一次模拟钩子复跑 `web/tests/ai-account-history.test.tsx`，2 项失败；两者均有界面查找线索，尚需根据业务意图分别复核。当前钩子没有验证暂存快照。
- 历史记录中的 `web/tests/liureng-zeri-reference-options.test.tsx` 原因是测试替身缺少 `isTauri`，属于文件加载失败，当时未运行单独用例。现有替身已提供该方法，文件中两个用例在当前工作区复跑通过；对照历史文件级错误与现有用例后登记人工确认。文件级历史信息不能仅凭通过自动结案。

## 边界

这不是全项目测试通过报告。历史全量运行和后续单文件复跑之间已有代码变化；本轮没有重跑全部 214 个历史失败文件。浏览器监听测试、真实 PostgreSQL 集成、人工范围、完整工具与 Rust 门禁未在此次闭环验证中执行。失败分类是排查线索，不是根因结论。

本机 `pre-commit` 采用非阻塞提示，每次限时复跑一个默认安全文件；其他工作区需要自行安装。云效 Flow 的触发和账本持久化尚未接入，不能声称远程自动运行。事件账本保存在 `.artifacts/test-maintenance/events/`，仅为本机记录，应在需要跨机器或跨流水线追踪时妥善保存和合并。
