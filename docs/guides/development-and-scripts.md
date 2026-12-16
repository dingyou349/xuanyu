# 开发工作流与工程脚本手册

本手册汇总 玄语日常开发、本地服务编排、构建校验与测试维护的常用命令。

---

## 1. 环境前置要求

- **Node.js & pnpm**：以根目录 [package.json](../../package.json) 中的 `packageManager` 与 `engines` 为准。
- **Rust**：版本见根目录 [Cargo.toml](../../Cargo.toml)（当前 `rust-version = "1.94"`）。
- **Python 3.11+**：用于 Windows 进程托管器与部分校验/测试脚本。
- **Windows 编译桌面/Rust**：需要 Visual Studio「使用 C++ 的桌面开发」与 Clang 组件，推荐使用 PowerShell 7。

---

## 2. 高频开发与构建命令

| 场景 | 命令 | 说明 |
| --- | --- | --- |
| 启动 Web 开发（含网关与 Rust 自动托管） | `pnpm dev` / `pnpm dev:web` | 前端监听 `http://127.0.0.1:5173/`，网关 `8092`，Rust `8090` |
| 启动官网本地开发 | `pnpm dev:site` | 官网 Vite 开发服务器 |
| 启动 Cloud-Node 账号与云 AI 服务 | `pnpm cloud:dev` | 需先配置 PostgreSQL 与 `.env` |
| 启动桌面端 Tauri 开发 | `pnpm tauri:dev` | 桌面 WebView + 原生 IPC |
| 桌面日常编译校验（不打包安装包） | `pnpm --filter xuanyu-web tauri:build --no-bundle` | 快速确认 Rust + Tauri 桌面构建无误 |
| Web 生产构建 | `pnpm build` | 运行 `typecheck` + Vite 生产打包至 `web/dist/` |
| 官网全量构建（含 SSR 与 14 预渲染页） | `pnpm build:site` | 含 `gen-tokens --check`、SSR、预渲染、Sitemap 与 OG 图 |

---

## 3. 全链路质量门禁命令

| 维度 | 命令 | 校验内容 |
| --- | --- | --- |
| 前端 TypeScript | `pnpm typecheck` | `web/` 全量严格类型检查 |
| 云端 TypeScript | `pnpm typecheck:cloud` / `pnpm typecheck:cloud:all` | `backend/cloud-node` 单测/全量类型检查 |
| 设计令牌同步 | `node scripts/audit/gen-tokens.mjs --check` | 核对 `shared/design/tokens.ts` 与 Web/官网/Tailwind 5 项产物同步（修改后加 `--write` 重写） |
| UI 共享层门禁 | `pnpm check:sharing`（暂存区：`pnpm check:sharing --staged`） | 扫描裸控件样式、断点契约、反向依赖与历史基线增量 |
| API 契约与客户端 | `pnpm check:contract` | 校验 `docs/contract/openapi.v1.json` 与生成客户端 `api.v1.ts` 一致性 |
| Rust 分层校验 | `cargo xtask check-layers` | 校验 24 个 Rust 工作区包依赖方向零违规 |
| 技法定向测试 | `pnpm test:changed` / `pnpm test:tech` | 按变更自动路由相关能力套件 |
| 云端单测 | `pnpm cloud:test` | 运行 `backend/cloud-node` Vitest 套件 |
| 统一总验收 | `pnpm verify` | 执行 `scripts/ci/verify-all.mjs` 综合验收 |

---

## 4. Windows 临时服务托管与产物清理

- **前台托管运行（防止孤儿进程占端口）**：
  ```powershell
  python scripts/run-owned.py --replace port-5173 -- node.exe web/node_modules/vite/bin/vite.js web --host 127.0.0.1 --port 5173 --strictPort
  ```
- **常驻服务启停**：使用 `scripts/start-*` 与 `scripts/stop-*` 配对脚本。
- **回收闲置工作树构建产物**：先预览 `pnpm clean:worktrees`，核对无误后再加 `--apply`。
- **绝对保护目录**：`.data/`、`模型连接配置.txt` 严禁作为临时构建产物清理。

---

## 5. `scripts/` 目录布局

完整脚本分类与职责见 [scripts/README.md](../../scripts/README.md)。
