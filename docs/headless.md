# 玄语本地无界面服务

CLI、REST 和 MCP 共用一个工具目录、参数校验、审批和 SQLite 存储。排盘调用本机 Rust 服务并复用 Web 的快照与导出实现。服务和终端都可以在浏览器及桌面应用关闭时运行。

## 启动

在仓库根目录用项目要求的 Node、pnpm 和 Rust 工具链构建。Windows 上可用仓库的 Rust 服务启动及停止脚本。

```powershell
pnpm headless:build
powershell -File scripts/build-rust-service.ps1
powershell -File scripts/start-rust-service.ps1
```

配置 `HOROSA_HEADLESS_TOKEN` 后运行 `pnpm headless serve`。默认在 `127.0.0.1:39981` 监听，计算入口默认为 `http://127.0.0.1:8090`。自定义端口时同时设置客户端的 `HOROSA_HEADLESS_URL`，使用其他本机 Rust 端口时设置 `HOROSA_HEADLESS_CORE_URL`。

| 入口 | 用法 |
| --- | --- |
| CLI | `pnpm headless tools`、`pnpm headless describe cast_technique`、`pnpm headless call get_lunar_month month=2026-02 --data` |
| CLI 进程内执行 | `pnpm headless --local call list_techniques --data` |
| 批量 / 校验 | `pnpm headless batch --help`、`pnpm headless verify --help`。校验支持固定时刻、案例指纹和 `--check` 复核。 |
| REST | `GET /api/v1/tools`、`GET /api/v1/openapi.json`、`POST /api/v1/tools/{name}`。发送 `Authorization: Bearer …`。`?stream=1` 以 SSE 返回进度，`?text=0` 只保留结构化成功结果。 |
| MCP HTTP | 向 `http://127.0.0.1:39981/mcp` 发送携带工具令牌的 MCP 请求。支持工具、资料、提示及参数补全。 |
| MCP stdio | 在 MCP 客户端以 `node` 启动 `backend/cloud-node/dist/headless/cli.js mcp`，指定所需环境变量。运行中的 HTTP 守护服务可选。 |

`serve --no-rest` 可仅启用 MCP 和本机管理 API。前台服务用 Ctrl+C 结束，长期运行的 Rust 服务用 `scripts/stop-rust-service.ps1` 配对停止。

## 数据与权限

Windows 默认使用 `%LOCALAPPDATA%\HorosaMobile\headless`，其他系统使用 `$XDG_DATA_HOME/horosa-mobile/headless`，缺省为 `~/.local/share/horosa-mobile/headless`。可用 `HOROSA_HEADLESS_DATA_DIR` 指定目录。这里存放无界面服务的数据库和 `exports/`，已有的 Web、桌面和云端档案通过显式导入接入。

| 环境变量 | 行为 |
| --- | --- |
| `HOROSA_HEADLESS_TOKEN`、`HOROSA_HEADLESS_ADMIN_TOKEN` | 使用不同的高强度令牌。工具令牌可发起调用，管理令牌用于导入、写入审批、采纳提案、手动调度和撤销。 |
| `HOROSA_HEADLESS_POLICY` | 默认 `on-request`。可用 `read-only` 限制为读取，或用 `auto` 允许普通增量操作。代摇、续问、文件导出等仍需人工确认。 |
| `HOROSA_HEADLESS_PRIVATE_READ=1` | 允许工具显式读取已导入档案、对话、记忆和择日方案。也控制私有 MCP 资源、提示和补全。 |
| `HOROSA_HEADLESS_EXPORT_DOCUMENTS=1` | 允许经确认后导出 Markdown、文本、PDF、Word。文件由服务生成名称并写入固定导出目录。 |
| `HOROSA_HEADLESS_SCHEDULER=1`、`HOROSA_HEADLESS_GOALS=1` | 启用常驻调度和可选的目标任务。任务创建后等待操作员开始，可暂停、恢复或取消。 |
| `HOROSA_HEADLESS_MODEL_ALLOW_CONVERSATIONS=1` | 使用本机显式配置的模型，可在确认后续问。配置 `HOROSA_HEADLESS_MODEL_BASE_URL`、`_API_KEY`、`_MODEL`、`_LABEL`，均使用 `HOROSA_HEADLESS_MODEL_` 前缀。 |
| `HOROSA_HEADLESS_MODEL_ALLOW_SCHEDULER=1` | 允许已启用的后台任务使用模型。目标费用按配置的 `HOROSA_HEADLESS_MODEL_INPUT_USD_PER_MILLION`、`HOROSA_HEADLESS_MODEL_OUTPUT_USD_PER_MILLION` 和模型返回的用量估算。 |

计算只请求本机回环地址。可选的版本查询只读取官方发布信息。开启模型功能后，显式选中的对话或任务资料会送往配置的模型地址。续问、导出和随机起课等操作可用 `Idempotency-Key` 取得原执行收据。

管理令牌可调用 `/admin/records/import`、`/admin/conversations/import`、`/admin/zeri/import`。工具返回 `E_APPROVAL_REQUIRED` 时，在可信终端检查 `/admin/approvals`，确认后用 `POST /admin/approvals/{id}/accept` 或 `reject`。提案另由 `/admin/proposals/{id}/accept` 采纳。工具、MCP 和管理 API 都绑定本机回环地址。

## 回归

先启动本机 Rust 服务并完成构建，再运行以下命令。集成样例只使用合成档案和合成模型回包。

```powershell
$env:HOROSA_TEST_HEADLESS_CORE = 'http://127.0.0.1:8090'
node --test scripts/tests/headless-v315-runtime.test.mjs
pnpm --filter @horosa/cloud-node test test/headless
```
