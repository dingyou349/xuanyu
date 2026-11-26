# backend/cloud-node —— 云边缘 Node 服务

## 当前开发与验证

当前 Web 使用 Node 云服务、Rust 计算服务和统一网关；旧 Spring 服务已经退役。路由以维护中的 [`docs/contract/openapi.v1.json`](../../docs/contract/openapi.v1.json) 和当前实现为准，目前契约有 41 个操作。历史源码路径在契约中仅作为出处，不是运行依赖。

在工作区根目录执行：

```powershell
pnpm cloud:build             # 编译 Node 服务
pnpm typecheck:cloud          # 源码和非数据库测试的类型检查
pnpm cloud:test               # 非数据库测试
pnpm check:contract           # 检查契约快照和生成客户端
node scripts/e2e/cloud-smoke.mjs  # 启动临时服务并验证契约入口
```

`pnpm cloud:dev` 使用 `tsx watch` 监听源码，不做类型检查。Windows 临时开发服务应按[根目录说明](../../README.md)使用 `scripts/run-owned.py` 前台托管，并在结束后释放本次进程与端口。持续服务使用项目配对启动、停止脚本。

PostgreSQL 集成测试默认不执行：它们会重置专用测试库。准备独立数据库并确认对应测试要求后，设置 `HOROSA_RUN_PG_TESTS=1` 再运行目标测试；不要指向开发或用户数据库。`pnpm typecheck:cloud:all` 包含这些集成测试，目前存在一处模型接口类型差异，见[本次验证记录](../../docs/verification/2026-11-13-service-retirement-and-dev-feedback.md)。

以下保留 2026-10-23 的迁移记录供追溯，其中旧服务状态、端点数量、代码位置和测试统计均为当时的信息；当前流程以上述命令和根目录文档为准。

## 历史迁移记录

> 日期：2026-10-23
> 设计依据：`docs/superpowers/specs/2026-10-22-b8-rust-node-backend-design.md`（§3 骨架 / §4 契约 / §9 验收）
> 契约唯一真值：`docs/contract/openapi.v1.json`（32 paths / 38 operations / 1 通配代理 / 基准冻结面 162）
> 上位架构：Rust = 本地计算核心 + 本地服务 8090；Node/TS = 云边缘（账号/订单/支付/权益/AI/管理），取代 Spring Boot 8088 云边缘角色；三壳 Tauri / Android / Harmony / Web 保留。

## 1. 这是什么

`@horosa/cloud-node` 是把 `backend/`（Spring Boot 3.5.6，端口 8088）的 **38 个 BFF operations** 迁移到 Node 22 的服务（Fastify 5）。骨架由 B8-1 交付，业务按 B8-2…B8-5 批次以**域 handler 表**形式落地，**B8-6 已把这些表全部并入 `src/app.ts` 默认装配**：起服务即 38/38 真实实现，501 桩 0。

> 并行开发红线曾经是「各域不改 `src/app.ts`」；B8-6 之后默认表由本文件与 `test/contract-routes.test.ts` 共同锁定（38 条 implemented，0 桩），新增域必须同步改这两处。

| 批次 | 范围 | 契约 operation 数 | 交付状态 |
| --- | --- | --- | --- |
| B8-1 | 骨架：Fastify 装配、契约派生路由、健康探针、错误口径、测试基建 | 1 真实（GET /api/v1/health）+ 37 个 501 桩 | 已交付 |
| B8-2 | 支付回调（微信 / 支付宝），含 B8-2b 四项硬化 | 2 | 已交付 |
| B8-3 | 账号 / 商品 / 订单 / 权益 | 12 | 已交付 |
| B8-4 | charts / predict / pc / pc-source / ai / modules | 18 | 已交付（B8-6 已并入默认表，见 `docs/architecture/2026-10-23-b8-4-charts-ai-pc.md`） |
| B8-5 | 管理后台（/admin/users、/admin/orders、/admin/products、/admin/stats） | 4 | 已交付（B8-6 已并入默认表） |
| B8-6 | 默认装配收口：38 条全部接线、501 桩清零、测试计数断言同步 | 38 | 已交付 |
| B8-9 | 核心代理 502 定位 + 数值文本对齐（BigDecimal 归一、ResultCode signum、Instant 格式复用） | 4 条走核心的端点 | 已交付（见 `docs/architecture/2026-10-23-b8-9-core-proxy-fix.md`） |

`src/app.ts` 默认表现在包含 **health 1 + 支付回调 2 + 订单 8 + 鉴权 5 + 图表 8 + 预测 2 + PC 2 + AI 6 + 管理 4 = 38 条**，与契约 38 operations 一一对应（启动日志打印「已实现 38，501 桩 0」）。`buildServer({ implemented })` 仍可覆盖/注入，`...options.implemented` 保持最后展开，因此测试可以只替换自己关心的 key。Spring 8088 仍是线上真值；Node 8091 用于并行验证与契约一致性门禁，切换顺序见设计文档 §10。

## 2. 关键约束（设计文档原文口径）

1. **路由表必须从契约派生，禁手抄**：`src/contract.ts` 读 `docs/contract/openapi.v1.json`，`src/routes/contract.ts` 逐条 `app.route()`；启动断言 `已注册路由数 === x-contract.counts.operations`，不相等直接抛错退出。
2. **未实现端点一律 501**，错误体与 Spring `ApiError.java:32` 完全一致：
   ```json
   { "code": "NOT_IMPLEMENTED", "message": "POST /api/v1/orders not migrated (B8-3)" }
   ```
3. **依赖白名单**：`fastify`、`@fastify/cors`；无 ORM、无 dotenv、无 axios。
4. **测试不监听端口**：全部用 `fastify.inject()`，冷启动断言 `server.listening === false` 且零网络调用。
5. **JSON 保真**：业务 JSON 不直接 `JSON.stringify`；数字原文透传（`src/lib/rawJson.ts` 的 `rawJson()` / `serializeWithRaw()`），null 显式、undefined 省略、中文不转义。
6. **错误口径逐条对齐 Spring**：400 INVALID_INPUT「请求参数不正确」/ 404 NOT_FOUND「记录不存在」/ 405 METHOD_NOT_ALLOWED「请求方法不支持」/ 413 BODY_TOO_LARGE「请求体过大」/ 415 UNSUPPORTED_MEDIA_TYPE「请求格式不支持」/ 501 NOT_IMPLEMENTED。

## 3. 目录

```
backend/cloud-node/
├── src/
│   ├── main.ts              进程入口：loadConfig → buildServer → listen（默认 127.0.0.1:8091）
│   ├── app.ts               buildServer()：装配顺序 + 启动断言 + 错误/404 处理；导出 pathnameOf / matchRouteTemplate / allowedMethodsFor
│   ├── config.ts            环境变量解析与校验（fail fast，ConfigError）
│   ├── contract.ts          契约加载/校验（openapi 3.1、operationId 唯一、counts 断言、tag→批次）
│   ├── repo.ts              repoRoot 探测 + Cargo.toml [workspace.package].version
│   ├── errors.ts            ApiError / 错误码 / fromFastifyError（FST_ERR_* → Spring 口径）
│   ├── lib/
│   │   ├── rawJson.ts       RawJsonText、serializeWithRaw、respondJson
│   │   ├── jsonRaw.ts       保字面量 JSON 解析（RawJsonNumber：1.0 / 16 位整数 / 1e400）
│   │   ├── javaTime.ts      Instant 序列化/解析、BigDecimal canonical
│   │   ├── canonical.ts     JsonNode#toString 等价紧凑序列化、深拷贝
│   │   └── jsonTree.ts      原生 JSON 树工具
│   ├── catalog/             39 条模块目录 + ModuleInput.validate + ModuleArguments.map（B8-4）
│   ├── charts/ predict/ pc/ ai/   各域 runtime（8 / 2 / 2 / 6 条端点，B8-4）
│   ├── services/            coreProxy、coreSettings、admission、pcSourceRelease、aiFacts、aiProvider
│   ├── repositories/        charts、aiJobs（内存实现，列语义对齐 baseline SQL）
│   └── routes/
│       ├── contract.ts      registerContractRoutes()：契约逐条注册，未实现走 501
│       ├── health.ts        GET /api/v1/health 真实实现 + 非契约探针白名单
│       └── {charts,predict,pc,ai}.ts   域 handler 表薄包装
├── test/                    23 个测试文件 / 309 用例（vitest，含 9 skipped + 1 todo）
├── dist/                    tsc 构建产物（dist/main.js）
├── package.json / tsconfig.json / tsconfig.test.json / vitest.config.ts / .nvmrc
```

## 4. 命令

迁移期命令已退役，当前命令见文首及[根目录说明](../../README.md)。

## 5. 环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `PORT` / `HOROSA_PORT` | `8091` | 端口；`PORT` 优先，非法值启动失败 |
| `HOST` / `HOROSA_BIND_ADDRESS` | `127.0.0.1` | 绑定地址 |
| `NODE_ENV` | `development` | `production` 时 CORS 只允许 https、日志级别默认 info |
| `LOG_LEVEL` | dev `debug` / prod `info` | Fastify pino 级别 |
| `HOROSA_VERSION` | 根 `Cargo.toml` `[workspace.package].version` | `/api/v1/version` 的 version |
| `HOROSA_CORE_URL` + `HOROSA_CORE_SIGNATURE_KEY` | 空 | 两者都非空才算 `coreConfigured=true`（CoreTransport.java:52-59） |
| `HOROSA_CORE_VERSION` | `unconfigured` | health 的 `coreVersion` |
| `HOROSA_CORS_ALLOWED_ORIGINS` | 空（= 不启用跨域） | 逗号分隔的**纯 origin**；禁止 `*` / `null` / 带路径；production 仅 https |
| `HOROSA_JSON_LIMIT_BYTES` | `8388608`（8MiB，Limits.java:5） | JSON 体上限，上限 64MiB |
| `HOROSA_PAYMENT_BODY_LIMIT_BYTES` | `262144`（256KiB） | 支付回调路由级体限；允许 `1024`–`8388608`，非法值**启动即抛** `ConfigError`（B8-2b） |
| `HOROSA_CORE_PYTHON_URL` | `http://127.0.0.1:19089` | Python 侧核心（python 模块，如 geomancy） |
| `HOROSA_CORE_TIMEOUT_MS` | `30000` | 核心请求超时 |
| `HOROSA_PC_SOURCE_RELEASE_FILE` | 空 | `pc-source/release` 清单路径；空 = 503 `PC_SOURCE_NOT_CONFIGURED` |
| `HOROSA_AI_BASE_URL` / `_API_KEY` / `_MODEL` / `_PROVIDER_LABEL` | 空 | 任一为空 = AI 未配置（status `{configured:false}`、提交 503）；base 必须 https（或 loopback + `HOROSA_AI_ALLOW_LOOPBACK_HTTP=true`） |
| `HOROSA_AI_TOKEN_LIMIT_FIELD` | `max_tokens` | `max_tokens` 或 `max_completion_tokens` |
| `HOROSA_AI_TIMEOUT_MS` | `60000` | AI 请求超时（上限 60000） |
| `HOROSA_CONTRACT_SPEC` | `docs/contract/openapi.v1.json` | 契约路径覆盖（仅供测试/灰度） |
| `HOROSA_REPO_ROOT` | 自动探测 | 仓库根覆盖 |

### 5.1 支付回调的三道门（B8-2b，顺序固定）

| 顺序 | 门 | 触发条件 | 响应 | Java 真值 |
| --- | --- | --- | --- | --- |
| 1 | 体限（路由级 bodyLimit，parser 阶段） | 报文 > `HOROSA_PAYMENT_BODY_LIMIT_BYTES` | `413 BODY_TOO_LARGE` | Spring 全局 8MiB（`Limits.java:5`）的**有意收紧**；超限请求不进验签、sink 零副作用 |
| 2 | 参数条数（Servlet filter 层） | query 值数 + body `&` 分段数合计 > 10000 | `400 INVALID_INPUT` | `BodyLimitFilter.java:97-102`（`server.tomcat.max-parameter-count` 默认 10000） |
| 3 | 参数形态（收集参数时） | 同键多值，或单值 > 100000 字符 | `400 PAYMENT_VERIFICATION_FAILED` | `OrderController.java:92-96` |

体限只作用于两条回调路由（`registerRawBodyRoute` 的路由级 `bodyLimit`），其它契约端点仍用全局 `HOROSA_JSON_LIMIT_BYTES`；改限值时同步 `docs/architecture/2026-10-23-b8-2-payments.md` §7/§10。

## 6. 路由与探针

**契约内（38 条，全部从 `docs/contract/openapi.v1.json` 派生）**

- 默认表 **38/38 真实实现，501 桩 0**（B8-6）。构成：health 1 + 支付回调 2 + 订单域 8 + 鉴权 5 + 图表 8 + 预测 2 + PC 2 + AI 6 + 管理 4。清单由 `test/contract-routes.test.ts` 断言（implemented===38、stubs===0 + 12 个域入口 key 抽查）。
- 逐域 handler 表仍在各自 runtime 里，`src/app.ts` 只负责装配（看图不改域逻辑）：

| 域 | handlers 来源 | 装配依赖 |
| --- | --- | --- |
| health | `src/routes/health.ts` `createHealthHandler` | config |
| 支付回调 2 | `src/payments/handlers.ts` | payments settings + sink（raw body 路由，256KiB 体限） |
| 订单/商品/权益 8 | `src/orders/runtime.ts` `createOrderRuntime({ resolvePrincipal })` | auth 的 `resolvePrincipal`、内存订单/商品仓储 |
| 鉴权 5 | `src/auth/runtime.ts` `createAuthRuntime()` | 内存 users / sessions |
| 图表 8 | `src/charts/runtime.ts` `createChartsRuntime({ core, charts, admission, pcSchema, resolvePrincipal })` | coreProxy、内存 charts 仓储 |
| 预测 2 | `src/predict/runtime.ts` `createPredictRuntime({ core, admission })` | coreProxy、同一 admission |
| PC 2 | `src/pc/runtime.ts` `createPcRuntime({ core, pcSchema, admission, release })` | pcSchema（`pc-contract/operations.v1.json`）、发布清单 |
| AI 6 | `src/ai/runtime.ts` `createAiRuntime({ charts, jobs, facts, provider, resolvePrincipal, isAccountActive })` | OpenAI 兼容 provider、内存 aiJobs |
| 管理 4 | `src/routes/admin.ts` `createAdminHandlers({ resolvePrincipal })`（**返回 handler 记录本身，不是 `{ handlers }`**） | auth 的 `resolvePrincipal` |

- 501 只作为「契约新增但尚未接线」的兜底机制存在：临时 spec 里多一条 operation 就自动多注册一条 501，`message` 形如 `"GET /api/v1/zzz/unmigrated not migrated (B8-4)"`（批次文案由契约 tag 决定，见设计文档 §9.4）。
- 装配偏差（来自"仓储仍是内存实现"）：进程重启即丢 charts / aiJobs / 订单 / users；admin 的商品表与订单域商品表是两份内存数据（B8-5 独立实现），切换前需统一到数据库。

**非契约探针（2 条显式白名单，设计文档 §9.1 的例外，测试逐条断言）**

| 路由 | 用途 | 为什么不在契约里 |
| --- | --- | --- |
| `GET /api/v1/version` | 部署探针：版本 + 契约条数摘要 | task-21 第 4 条要求；additive，不占用任何冻结 path/method |
| `GET /healthz` | 编排探针 | 设计文档 §3.7 明确放在 `/api/v1` 之外，避免污染 wire |

> 除这 2 条外，任何新增路由都会让 `test/contract-routes.test.ts` 的 extras 断言失败。

**404 / 405**：`setNotFoundHandler` 用 `matchRouteTemplate()` 做模板匹配（支持 `{id}` 与 `:id`），同路径错方法 → 405，未知路径 → 404；HEAD 不自动镜像 GET（`exposeHeadRoutes: false`）。

## 7. 测试口径（用例总数以 `pnpm cloud:test` 输出为准）

| 文件 | 覆盖 |
| --- | --- |
| `test/contract-routes.test.ts` | ①契约基线（38/32/162/1）②已注册路由与契约双向一致 ③38 条全部可路由（200/400/401/503，无 501）④implemented===38 / stubs===0 + 12 个域入口 key 抽查 ⑤向临时 spec 加 1 条 → Node 自动多注册 1 条（证明不手抄）⑥counts 不符启动即失败 ⑦extras 恰 2 条 |
| `test/not-implemented.test.ts` | 兜底机制：默认装配 38/38 零桩；临时 spec 多 1 条 → 501 + 精确 message；批次文案由 tag 决定（payments=B8-2 / auth=B8-3 / admin=B8-5 / 其它=B8-4）；两条回调未配置 → 503 PAYMENT_NOT_CONFIGURED；404 三路径；405 三例（含带参模板 PATCH /api/v1/orders/42）；HEAD 不镜像 |
| `test/orders-contract.test.ts`（8）/ `test/orders-api.test.ts`（28） | 订单域 8 条：契约 key 一致性、鉴权 401、支付/同步/退款状态机、金额与权益、raw 数字保真；注入与默认装配都是 38/38 |
| `test/admin-api.test.ts`（32） | 管理台 4 条：覆盖层与默认表都 38/38（不再是 501 桩）、403 FORBIDDEN「需要管理员权限」、分页/筛选/统计口径 |
| `test/auth-flow.test.ts`（28） / `auth-jwt.test.ts`（23） / `auth-legacy.test.ts`（7） | 注册/登录/刷新/登出/me 五条、JWT claims 与 9 类验签错误、Spring 不透明令牌双读（`X-Horosa-Token-Mode: legacy`）、429 登录节流 |
| `test/health.test.ts` | 从 `ChartController.java` 源码抽 `Map.of` 键名与响应键名比对；`HOROSA_CORE_*` 覆盖 `coreConfigured`；`/healthz`；`/api/v1/version` 对 `Cargo.toml` 版本 |
| `test/wire-format.test.ts` | 400/404/405/413/415 精确错误体；无内部错误串泄漏；`JSON.parse` 保真反例 + `rawJson()` 正例；null/undefined/中文 |
| `test/cold-start.test.ts` | 不监听端口；冷启动零网络调用（fetch 桩计数 0）；默认配置；PORT/HOROSA_PORT 优先级；非法值 ConfigError；CORS 白名单校验 |
| `test/payments-wechat.test.ts` / `test/payments-alipay.test.ts` | 34 例对拍逐条重放（`scripts/payment-parity/fixtures.mjs` 同一份基准）；wire 面字段/未知事件/退款前缀/金额非整数；支付宝 canonical 与 getOrDefault 语义；**参数条数门 10001 / 10000 / 同名多值与 query+body 合计**（B8-2b） |
| `test/payments-limits.test.ts` | 体限先于验签（300KiB + 合法签名 → 413 且 sink 0；chunked 同受限；200KiB → 200）；**`HOROSA_PAYMENT_BODY_LIMIT_BYTES` 覆盖（4096 → 8KiB 413 / 2KiB 200）、非法值启动抛 ConfigError、缺省仍 256KiB**（B8-2b） |
| `test/charts-api.test.ts`（16）/ `test/predict-api.test.ts`（9）/ `test/pc-api.test.ts`（10）/ `test/ai-api.test.ts`（17） | B8-4 18 条端点：鉴权面、参数门与校验顺序、429 节流、404/409 语义、pc release 历史失败形状、AI 202 异步与取消、raw 数字保真（`1.0`/`9007199254740993`）。夹具见 `test/b8-4-fixtures.ts` |

## 8. 验收与服务边界

当前验收命令、端口管理及验证范围见文首、[根目录说明](../../README.md)和[旧服务清理验证记录](../../docs/verification/2026-11-13-service-retirement-and-dev-feedback.md)。历史 Spring / Node 影子对拍入口已经退役，历史报告仅供追溯。
