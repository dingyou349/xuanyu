# 玄语（Xuanyu）工程脚本目录说明

本目录承载本地开发编排、构建发布、契约校验、共享层审计与自动化测试维护脚本。

## 目录结构

### 一、活跃自动化入口（日常开发与 CI 门禁）

| 目录 / 入口 | 职责说明 |
| --- | --- |
| `scripts/`（根层活跃入口） | 被 `package.json`、`AGENTS.md` 与日常开发直接调用的核心脚本：如前台进程托管 `run-owned.py`、服务启停 `start-*` / `stop-*`、技法测试路由 `test-technique.mjs`、AI 挂载校验 `test-ai-mount.mjs`、工作树清理 `clean-worktree-builds.py` 与 Rust 构建辅助。 |
| `scripts/audit/` | 现行静态门禁与生成器：`gen-tokens.mjs`（令牌同步）、`check-ui-sharing.mjs`（共享 UI 门禁）、`check-unused.mjs`（Knip 死代码零容忍）、`check-public-assets.mjs`（静态资产与仓库卫生门禁），及历史对拍审计脚本。 |
| `scripts/ci/` | 统一本地与 CI 验收门禁（`verify-all.mjs`、`m0.sh`）。 |
| `scripts/contract/` | OpenAPI 契约校验（`validate-contract.mjs`）与 TypeScript 客户端生成（`gen-ts-client.mjs`）。 |
| `scripts/test-maintenance/` | 智能测试维护与暂存区钩子（`cli.mjs`、`hook.mjs`）。 |
| `scripts/reference-test-workflow/` | 参考端回放与状态对比测试工作流。 |
| `scripts/conclusion-assertions/` | 技法结论断言生成与校验门禁。 |
| `scripts/tests/` | 脚本自身的 Node / Python 单元测试。 |

### 二、按需工具与历史归档目录（非默认 CI 门禁）

| 目录 / 入口 | 职责说明 |
| --- | --- |
| `scripts/generators/` | 按需运行的星历、表盘、术数及数据表生成脚本（`generate-*` / `gen-*`）。 |
| `scripts/importers/` | 语料、历典、名人库与参考数据抽取/导入脚本（`import-*` / `extract-*`）。 |
| `scripts/ai-oracle/` | AI 原版快照对拍与提示词回归校验脚本。 |
| `scripts/parity/` / `scripts/abi/` | 专项对拍与 C/WASM ABI 回归入口。 |
| `scripts/archive/legacy-backend/` | 已归档：历史后端迁移期的端点探测与对拍脚本（`backend-*`）。 |
| `scripts/archive/spike/` | 已归档：2026-10 WASM 星历预研实验脚本。 |

## 高频命令速查

所有日常高频脚本均已封装为根目录 `package.json` 命令，优先通过 `pnpm` 调用：

- **设计令牌同步检查**：`node scripts/audit/gen-tokens.mjs --check`
- **共享 UI 层门禁**：`pnpm check:sharing`（暂存区增量：`pnpm check:sharing --staged`）
- **JS/TS 死代码零容忍门禁**：`pnpm check:unused`（生产可达性审计：`pnpm check:unused:prod`）
- **静态资产与仓库卫生门禁**：`pnpm check:assets`
- **OpenAPI 契约与客户端检查**：`pnpm check:contract`
- **Windows 本地前台进程托管**：`python scripts/run-owned.py --replace port-<端口> -- <可执行文件> <参数>`
- **工作树构建产物回收预览**：`pnpm clean:worktrees`
