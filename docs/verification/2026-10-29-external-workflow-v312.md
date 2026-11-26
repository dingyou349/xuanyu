# v3.12 外部提案、进度、取消与幂等迁移

外部 MCP / REST / 终端使用同一个工具 schema 和执行器。原有 Node 账号 API 的路由、请求字段和响应形状不变；新增功能在独立回环 facade 中实现。现有 47 个工具加上 `propose_record_edit`、`list_proposals`、`list_actions`，共 50 个。计算工具仍调用真实核心。

## 档案修改提案与人工审批

`propose_record_edit` 参数为 `{recordId, changes:{name?,notes?}, reason}`。执行时通过账号令牌读取 `/api/v1/me` 得到稳定账号 ID，再从已有 `/charts/:id` 读取当前账号档案。提案保留修改前后值、档案版本、原因与时间，每个字段的 `accepted` 初始恒为 `false`。提出提案不写档案。

现有档案 PATCH 只接受 `name`、`notes`、`expectedRevision`。因此提案明确限制为姓名和备注；出生参数、归档和设置不会伪装成已支持的写入能力。未知字段会被 schema 拒绝。

人工管理接口除账号 Bearer 外还要求独立的 `X-Horosa-Admin-Token`：

| 接口 | 操作 |
| --- | --- |
| `GET /api/v1/admin/proposals` | 当前账号提案与状态 |
| `GET /api/v1/admin/actions` | 当前账号采纳与撤销记录 |
| `POST /api/v1/admin/proposals/:id/accept` | `{fields:["name"或"notes"]}`，至少选一项 |
| `POST /api/v1/admin/proposals/:id/reject` | `{note?:string}` |
| `POST /api/v1/admin/proposals/:id/revert` | `{}`，撤销该提案已采纳字段 |
| `POST /api/v1/admin/actions/:id/undo` | `{}`，按操作 ID 撤销 |

采纳前重新读取档案，核对版本与修改前值，再通过原有 PATCH 的 `expectedRevision` 写入所选字段。未选字段不写入。冲突提案保留为 `conflict`，不会自动覆盖。撤销也核对已采纳版本和字段值；有后续修改则返回 `409 REVISION_CONFLICT`，保留档案和操作记录。提案状态限定为 `pending/accepted/rejected/conflict/reverted`，操作状态为 `applied/reverted`。他人账号 ID 返回 404。采纳、拒绝、撤销均不进入 MCP 工具目录。

## 进度、取消与重试

REST 的 `POST /api/v1/tools/:name?stream=1` 返回 SSE `progress` 和终止 `result` 事件。`X-Request-Id` 会随响应返回；调用方也可提前指定此请求头，并通过 `POST /api/v1/requests/:id/cancel` 取消。执行登记与取消共同按已验证账号、客户端和请求 ID 隔离；取消请求需要携带执行时相同的 `X-Horosa-Client-Id`，未指定时使用兼容的默认客户端。

MCP `tools/call` 的 `params._meta.progressToken` 配合 `Accept: text/event-stream` 返回 `notifications/progress` 与最终 JSON-RPC 结果。`notifications/cancelled` 使用该 JSON-RPC `requestId` 取消；调用与取消使用相同的 `params._meta.clientId` 或 `X-Horosa-Client-Id`，元数据优先于请求头。同一账号的两个客户端可以并发复用 JSON-RPC ID，不会冲突或串取消。未请求进度的 MCP 调用仍返回普通 JSON。所有上游 fetch 使用合并的取消信号与 45 秒超时。提案持久化和远端调用前检查取消；远端写入已经成功返回时仍保存其结果，后续撤销由人工执行。

`Idempotency-Key` 按已验证账号、`X-Horosa-Client-Id`、工具名与键值隔离，有效期 30 分钟。参数以稳定键顺序计算摘要；同键不同参数返回 `409 IDEMPOTENCY_CONFLICT`；同键并发调用共用一次执行；完成结果持久化，重启与账号 token 轮换后仍可回放。MCP 可通过 `_meta.idempotencyKey` 和 `_meta.clientId` 使用同一机制。

执行前先持久化未完成标记。若进程在远端写入与结果保存之间停止，重启后的同键重试返回 `409 OPERATION_UNCERTAIN`，要求先核对服务端状态，不会再次盲目提交。此行为避免将无法确认的远端结果误报为可安全重试。

## 持久化与终端

状态文件由 `HOROSA_EXTERNAL_STATE_FILE` 指定，缺省相对于 facade 工作目录的 `.data/external-v312-state.json`。提案、操作和幂等记录通过串行写队列、同目录临时文件与原子 rename 保存。状态文件不保存账号原始 Bearer；身份来自真实 `/me`。单个 facade 进程负责此状态文件。

管理员凭据可用 `HOROSA_EXTERNAL_ADMIN_TOKEN` 指定，否则使用随机生成的 `<状态文件>.admin-token`；文件创建权限为 0600。仅本机 `external admin-token` 显示它，不进入工具目录或分析上下文。管理 UI 的账号和审批凭据只保留在面板内存中。

终端命令：

```text
external admin-token
external proposals
external actions
external proposals accept <提案ID> --fields notes --yes
external proposals reject <提案ID> --yes
external proposals revert <提案ID> --yes
external actions undo <操作ID> --yes
external call <工具名> '<JSON对象>' --idempotency-key retry-1 --request-id req-1 --client-id desktop --progress
external cancel req-1 --client-id desktop
```

缺少 `--yes` 的人工写命令不会发出请求；采纳还必须明确选择字段。管理员请求头、幂等与请求标识头已加入本机 CORS 白名单。

## 验证

新增工作流测试先观察到 6 项失败（旧入口 404、无 SSE、无法取消），实现后通过；新增终端确认与进度测试也先失败再通过。

- 外部连接四个测试文件：24/24。
- 新工作流 13 项覆盖逐字段采纳、未选字段保留、重启后撤销、独立凭据、账号隔离、冲突保留、并发重试、token 轮换、客户端隔离、未完成操作保护、REST/MCP 进度与取消、CORS，以及按现有 PATCH 契约明确清空姓名/备注。清空姓名测试先观察到 400，再修正新 schema 至与原契约一致。
- 独立审查发现请求登记遗漏客户端维度；新增 3 项工作流及 1 项 CLI 测试先复现失败，修正后验证同账号不同客户端复用 ID、MCP/REST 取消均不串客户端，CLI 取消保持原客户端身份。
- 修正后 `pnpm test` 全量：35 文件通过、1 文件跳过；440 项通过、9 项跳过、1 项待办（450 项），退出码 0。
- Node `typecheck` 与 `build` 通过；原有 38 条冻结账号 API 的实现文件未修改。

以上注入测试使用可控上游核对写入次数、版本和取消时间点。

集成阶段另以 `scripts/audit/release-external-workflow.mjs` 启动隔离的真实账号服务，实际注册、调用 Rust 排盘并保存，再通过真实 facade 与生产网页完成八项检查。姓名单字段采纳后备注未变；撤销按真实 action 恢复姓名且版本递增；并发修改会触发冲突，较新备注保持；拒绝不写档；工具不含审批能力，只有账号令牌不能管理提案；凭据未入浏览器存储。1440 / 360 / 390 / 430 px 无全页横向溢出、运行时异常零。报告 `.artifacts/v312-external-production/report.json`；该测试仅使用独立临时账号，没有修改用户的档案。
