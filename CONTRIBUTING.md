# 参与贡献 · Contributing to Xuanyu

感谢你关注并愿意参与 **玄语（Xuanyu）** 的开源共建！本项目遵循 **GNU Affero General Public License v3.0（`AGPL-3.0-only`）**，欢迎所有围绕传统术数计算精度、天文星历、古典文献校勘、移动端与桌面阅读体验、以及自托管工程化的贡献。

## 一、开发环境准备

- **Node.js**：见根目录 `.nvmrc`（推荐使用 `fnm` / `nvm` / `volta` 对齐版本）
- **pnpm**：通过 `corepack enable` 启用 `package.json` 指定的 `packageManager`
- **Rust**（仅修改 `rust/` 引擎或编译 Tauri 桌面/移动壳时需要）：最新 Stable 工具链

```bash
# 1. 安装前端与官网依赖
pnpm install

# 2. 启动前端开发服务（本地优先，浏览器 WASM 离线计算）
pnpm dev:web

# 3. 启动静态品牌官网本地预览
pnpm dev:site

# 4. 启动 Tauri 桌面端开发（需已安装 Rust）
pnpm tauri:dev
```

## 二、提交前必跑校验

请确保在提交 Pull Request 前，以下与你改动相关的检查全部通过：

```bash
pnpm typecheck                                 # TypeScript 类型检查
pnpm lint:css                                  # Stylelint 样式检查（全量语义令牌）
node scripts/audit/gen-tokens.mjs --check      # 跨端设计令牌同步校验
pnpm build && pnpm build:site                  # 前端与官网生产构建
cargo xtask check-layers                       # 若改动 rust/，检查 24 Crate 分层依赖
```

## 三、视觉与代码规范摘要

1. **视觉与交互以 [`DESIGN.md`](DESIGN.md) 为准**：
   - 默认主视觉为 **宣纸（宋刻暖笺）**，并保持 **素白** 与 **松墨** 三套外观一致可用。
   - 一律使用 `--xy-*` 语义令牌，禁止写死裸 `#hex` 颜色与裸 `!important`。
   - 所有移动端触控热区 `≥ 44×44px`，支持 `prefers-reduced-motion: reduce`。
2. **文件精炼**：新增 TS/TSX 模块建议控制在 **450 行以内**，按职责拆分组件与逻辑 Hook。
3. **隐私与数据红线**：
   - 严禁提交真实个人生辰信息、本地 `.data/` 目录或任何 AI API Key。
   - 测试与示例数据请使用匿名或公开历史名人样例。
4. **中文界面文案**：面向对象为普通用户，保持温和自然的中文表达，统一称谓为「你」，避免暴露内部实现术语。

## 四、贡献流程

1. Fork 本仓库并基于 `main` 创建特性分支（例如 `feat/mobile-gesture` 或 `fix/bazi-solar-term`）。
2. 保持每个 Commit 语义清晰，尽量附带对应单测或桌面/手机双主题验证截图。
3. 提交 Pull Request 并填写模板中的验证清单。

## 五、许可协议

提交至本仓库的所有代码均按 **`AGPL-3.0-only`** 协议发布（详见 [`LICENSE`](LICENSE) 与 [`OPEN_SOURCE_NOTICES.md`](OPEN_SOURCE_NOTICES.md)）。
