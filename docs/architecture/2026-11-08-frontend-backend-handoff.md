# 前后端协作与本机 API 交接

本文记录当前 Web 开发的真实边界。前后端在同一个仓库、同一个主工作区协作；不要重置或清理现有未提交文件和用户数据。旧 Spring 服务已退役，Tauri 的本机调用仍保留；Vite 默认将 API 交给统一网关，由网关转发给 Rust 或 Node。

## 代码分工

| 范围 | 主要目录 | 约定 |
| --- | --- | --- |
| 前端 | `web/src/`、`web/public/`、前端样式与 UI 测试 | 负责页面、交互和消费接口；接口发生变化时先同步后端。 |
| 计算及本机档案 | `rust/horosa-service/`、`rust/horosa-contract/`、其他 `rust/` 算法库 | 负责真实排盘、预测、本机 SQLite 和服务端校验。 |
| 账号与 AI | `backend/cloud-node/`、账号与 AI 的后端脚本 | 负责认证、账号、AI 模型代理及 PostgreSQL 对话同步。 |
| 本机统一入口 | `backend/gateway/`、`scripts/*backend-gateway*` | 负责路由与流式转发；不重写计算结果或业务请求体。 |
| 共同边界 | `docs/contract/`、`web/src/api.ts`、`web/src/platform/apiTransport.ts`、`web/src-tauri/` | 统一解析地址并发送请求；接口发生变化时同步契约和测试。生成的客户端由脚本生成，不手改。 |

部分既有功能仍在浏览器内实现，包括部分派生计算、IndexedDB 定时／目标任务和本机设置；前后端按接口协作不代表它们已经迁移到服务器。Rust 本机排盘在此工作区默认还会使用 `web/src-tauri/resources/ephe/` 下的共享星历资源；前端整理该目录前须与后端协调，独立部署可通过 `HOROSA_EPHE_PATH` 指定已准备好的星历目录。现有部分 Rust 测试也使用 `web/` 中的共享测试资料。

## 本机服务与启动

| 服务 | 默认地址 | 职责 |
| --- | --- | --- |
| Rust | `http://127.0.0.1:8090` | 排盘、预测及本机 SQLite 档案 |
| Node | `http://127.0.0.1:8091` | 账号、AI、PostgreSQL 对话及其他云接口 |
| 统一入口 | `http://127.0.0.1:8092` | 把一个 API 地址分发给上述服务 |
| 前端 | `http://127.0.0.1:5173` | Vite 开发服务 |

在相应服务尚未运行时，在仓库根目录使用 PowerShell 7：

```powershell
./scripts/start-ai-postgres.ps1
# 数据库首次初始化按根目录 README 的说明执行，不覆盖已有数据。
./scripts/start-rust-service.ps1
./scripts/start-ai-node.ps1
./scripts/start-backend-gateway.ps1
```

配对停止入口是 `./scripts/stop-backend-gateway.ps1`。各组件使用独立的进程记录；启动脚本会先核对并替换它自己此前托管的实例，如果端口被其他进程占用则停止并报错。Node 中仍有进程内数据，重启 Node 前要先确认未完成任务及需要保留的数据。不要为了启动统一入口而重启其他组件。

网关与前端使用默认端口时，直接启动 Vite 即可：

```powershell
pnpm dev:web
```

浏览器默认请求同源 `/api/v1/...`，Vite 把请求发往 `http://127.0.0.1:8092`，旧 `/predict/...` 请求也默认经网关转发。独立部署的前端可以使用 `VITE_API_BASE_URL` 或壳注入的 `HOROSA_API_BASE_URL` 指定统一入口。`HOROSA_GATEWAY_TARGET` 可更改 Vite 到网关的目标；旧的 `HOROSA_API_TARGET`、`HOROSA_ACCOUNT_API_TARGET` 和 `HOROSA_PREDICT_TARGET` 若显式设置，仍会覆盖相应代理目标，不属于统一网关路径。选择旧版 `HOROSA_API_TARGET` 后，未另指定预测目标会继续使用原有的 19089 端口。已有 Vite 进程不会读取新环境变量；不要关闭其他工作区的服务。

直接从浏览器联调时也可访问 `http://127.0.0.1:8092/api/v1/...`。入口默认仅允许 `http://127.0.0.1:5173` 和 `http://localhost:5173` 两个浏览器来源，不接受 `*` 或 `null`。需要其他本机前端端口时，在启动入口的终端设置 `HOROSA_GATEWAY_ALLOWED_ORIGINS` 为逗号分隔的明确本机 origin，例如 `http://127.0.0.1:5173,http://127.0.0.1:5174`，然后重启入口。可使用 `HOROSA_GATEWAY_RUST_ORIGIN`、`HOROSA_GATEWAY_ACCOUNT_ORIGIN` 和 `HOROSA_GATEWAY_PREDICT_ORIGIN` 指定其他本机 HTTP 服务地址；入口只监听 `127.0.0.1`。

`GET /health/live` 只检查入口进程；`GET /health/ready` 同时探测 Rust 的 `/health/ready` 和 Node 的 `/healthz`，返回 `services.rust`、`services.cloud` 的 `up` 或 `down`。Node 的 `/healthz` 是进程探针，不能单凭它证明 PostgreSQL、上游模型或所有业务接口健康。

## 路由与数据

| 统一入口路径 | 接收服务 | 说明 |
| --- | --- | --- |
| `/api/v1/charts/calculate`、`/calculate`、`/chart-rpc`、`/predict/*`、`/pc/operations`、`/modules` | Rust | 计算及技术目录；`/api/v1` 前缀保留。 |
| `/api/v1/archives*`、`/profiles*`、`/tags`、`/backups/*` | Rust | SQLite 本机数据；不要当成账号跨设备云存档。 |
| `/api/v1/auth/*`、`/me`、`/ai/*` | Node | bearer 认证、AI 和账号对话。AI 流式接口逐块转发，断开客户端会取消上游连接。 |
| `/api/v1/charts`、`/charts/summaries`、`/charts/{id}` | Node | 生产云档案使用 PostgreSQL，并按登录账号隔离。保存按操作 ID 去重，修改校验版本。档案数据库不可用时返回 `503 CLOUD_CHART_STORAGE_UNAVAILABLE`。 |
| `/api/v1/products*`、`/orders*`、`/admin*`、`/payments*`、`/pc-source*` | Node | 这些是现有 Node 接口，不代表已完成生产级部署；目前订单、商品及 AI 分析作业有进程内仓储。 |
| `/predict/*` | 旧预测服务 | 兼容未加 `/api/v1` 前缀的旧请求，默认转发到 `127.0.0.1:19089`；此服务不计入网关就绪探针。 |
| 其余 `/api/v1/*` | Rust | 保留 Rust 自己的成功或错误响应。 |

账号、登录会话、云档案和 AI 对话在完成相应 PostgreSQL 配置与迁移后持久化。登录后由用户主动选择要上传的档案。AI 定时任务、目标任务及本机设置等仍可能只在当前浏览器保存。订单和 AI 分析作业需按各自的实际仓储配置确认重启后的持久性。

入口是**本机开发用途**：本机 SQLite API 没有账号隔离，不应通过端口转发、监听公网或取消来源限制来开放给其他设备。线上方案需要另行完成鉴权、用户隔离、HTTPS 与持久化验证。

## 常用接口示例

计算请求不需要登录；返回的 `result` 结构由 `kind` 决定：

```http
POST /api/v1/charts/calculate
Content-Type: application/json

{"kind":"bazi","name":"示例","params":{"date":"1990-01-01","time":"08:00:00","zone":"+08:00","latitude":31.2,"longitude":121.4,"gender":"male"}}
```

认证使用 `POST /api/v1/auth/register`（`email`、`password`、`displayName`）、`POST /api/v1/auth/login`（`email`、`password`）及 `POST /api/v1/auth/refresh`（`refreshToken`）。登录成功返回 `accessToken`、`refreshToken`、`expiresIn`、`user`；账号接口使用 `Authorization: Bearer <accessToken>`。不要把服务端模型密钥放进前端源码、请求样例或日志。

AI 对话使用 `GET /api/v1/ai/conversations` 和 `POST /api/v1/ai/conversations/{id}`。保存请求为 `{ "expectedRevision": 0, "session": { ... } }`；已有记录用服务端返回的 revision，冲突返回 `409 AI_CONVERSATION_CONFLICT`。`session` 至少包含匹配路径的 `id`、`title`、数字毫秒时间 `createdAt`／`updatedAt` 和 `messages`；每条消息包含 `id`、`role`、`content`、数字毫秒 `createdAt`。

`POST /api/v1/ai/chat/stream` 接受 `messages`（`system`、`user`、`assistant`）、可选 `temperature` 与 `top_p`，返回 `text/event-stream`。客户端需要按 `data:` 事件增量读取并识别 `data: [DONE]`，不能假定 JSON 一次性返回；中途错误可能以 `event: error` 结束。该接口需要登录并且 Node 已配置模型。

错误通常是 JSON `{ "code": "...", "message": "..." }`；客户端应处理 HTTP 状态及业务码，不把 `502 BACKEND_UNAVAILABLE`、`503 CLOUD_CHART_STORAGE_UNAVAILABLE` 或真实计算失败替换成虚构结果。请求和响应的具体校验以服务端实现及测试为准。

前端的业务 HTTP 调用统一经 `web/src/platform/apiTransport.ts` 解析和发送；账号会话、错误处理、流式响应和 Tauri 原生调用由各自的上层适配器保留。Tauri 的本机计算和数据库仍在进程内执行，不依赖网关监听端口。静态文件不属于 API；外部工具和自定义模型保留明确配置的直连或本地代理兼容路径。浏览器中的派生算法和部分数据仍未全部迁移至后端，不能把统一传输层等同于业务计算已全部迁移。

后续要实现完整分离，需逐项迁移这些剩余边界：

- 玄学史目前默认使用浏览器端 `web/src/xuanshi/xuanshiBackendEngine.ts` 和静态数据；`rust/horosa-core/src/xuanshi.rs` 对未实现的 RPC 明确返回错误，不能直接切换过去。其他前端派生算法和 IndexedDB 任务也需分别核对接口、离线行为与结果一致性。
- 本地外部工具、自定义模型的直连兼容以及 Vite 中显式配置的旧代理目标，尚未全部由网关转发。迁移时需覆盖流式响应、取消、凭据范围和现有 Tauri 无端口路径。
- 星历资源和部分 Rust 测试资料仍位于 `web/` 下；独立部署需准备服务端自己的资源，并在调整现有目录前保护正在使用这些文件的进程。
- 当前网关只适用于回环地址，且现有 OpenAPI 不覆盖所有 Rust 接口；远程部署还需要独立实现访问控制和完整契约。

`docs/contract/openapi.v1.json` 是独立维护的 API 快照，最初取自已退役的 Spring 控制器；它包含 AI 对话和流式接口，但**并未覆盖全部 Rust 和本机档案接口**。对应实现和测试分别见 `rust/horosa-service/src/lib.rs`、`rust/horosa-service/src/storage_api.rs`、`backend/cloud-node/src/ai/chatRoutes.ts`、`backend/cloud-node/test/` 和 `backend/gateway/gateway.test.mjs`。修改接口前先更新共同约定和有意义的契约测试；不要直接手改生成的 `web/src/platform/contract/api.v1.ts`。
