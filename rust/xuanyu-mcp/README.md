# xuanyu-mcp

「玄语」官方独立离线 MCP（Model Context Protocol）服务器与通用 Agent Skill 安装器。基于 Rust 单二进制封装，内置完整的 `xuanyu-service` + `xuanyu-core` + Swiss Ephemeris 排盘与历算引擎，支持离线调用 40 种专业排盘技法、精确二十四节气、186 部术数典籍全文检索、中国玄学史、Astro-Databank 名人星盘库及与桌面端共享的本地 SQLite 档案库。

兼容 **Claude Code**、**Claude Desktop**、**Codex**、**Antigravity** 以及所有支持标准 Stdio MCP（`2025-11-25` / `2025-06-18` / `2025-03-26` / `2024-11-05`）与 Agent Skill 的 AI 客户端。

## 从源码编译与一键接入

```powershell
# 1. 编译单二进制
cargo build --release -p xuanyu-mcp

# 2. 预览四端配置与 Skill 安装路径（不修改任何文件）
.\target\release\xuanyu-mcp.exe install --target all --dry-run

# 3. 一键接入 Claude Code / Claude Desktop / Codex / Antigravity
.\target\release\xuanyu-mcp.exe install --target all

# 如需禁用 AI 写入本地档案库，可启用只读模式
.\target\release\xuanyu-mcp.exe install --target all --read-only

# 4. 运行环境自检
.\target\release\xuanyu-mcp.exe doctor
```

## 打包给其他用户的独立离线分发包

```powershell
python scripts/package-mcp-bundle.py
```

脚本会在 `artifacts/0.3.0/` 生成自包含压缩包 `玄语_MCP_0.3.0_windows-x64.zip`（内置 `xuanyu-mcp.exe`、瑞士星历、186 部典籍库、中国玄学史、名人档案库、通用 `SKILL.md` 及中文双击一键接入/卸载脚本），并自动更新 `artifacts/0.3.0/SHA256SUMS.txt`。

## CLI 子命令速查

| 命令 | 说明 |
| --- | --- |
| `xuanyu-mcp serve [--read-only] [--data-dir <dir>] [--resources-dir <dir>]` | 启动标准 Stdio MCP 服务（stdout 严格仅输出 JSON-RPC 帧） |
| `xuanyu-mcp install [--target all\|claude-code\|claude-desktop\|codex\|antigravity] [--read-only] [--dry-run] [--uninstall]` | 幂等安全合并客户端 MCP 配置并安装 `xuanyu-astrology` Skill |
| `xuanyu-mcp uninstall [--target all\|...]` | 精准移除 `xuanyu` MCP 注册项与 Skill，保留其余配置和档案数据 |
| `xuanyu-mcp call <tool_name> [--json '<payload>' \| --file <path> \| --stdin] [--pretty]` | 从命令行直接调用任意一个 MCP 工具 |
| `xuanyu-mcp doctor [--json] [--read-only] [--data-dir <dir>] [--resources-dir <dir>]` | 校验星历、典籍、玄学史、名人库、SQLite 档案库、八字内核与各客户端接入状态 |
| `xuanyu-mcp tools [--json] [--read-only]` | 打印全部 19 个 MCP 工具的只读/写入属性与简要说明 |

## 测试

```powershell
cargo test -p xuanyu-mcp
```
