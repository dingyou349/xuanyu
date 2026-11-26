# B8-4 云边缘：charts / predict / pc / ai 18 条端点迁移

> 日期：2026-10-23
> 参考根：`C:\Users\mi\Desktop\Horosa\horosa-mobile`
> 契约唯一真值：`docs/contract/openapi.v1.json`（38 operations / 32 paths）
> Java 真值：`backend/src/main/java/com/horosa/mobile/{ChartController,PredictiveController,PcSourceController,PcOperationController,AiController}.java` 与 `{CoreAdapter,CoreTransport,PcSchema,AiService,AiProvider,AiFacts,ModuleCatalog,ModuleInput,CalculationAdmission}.java`
> 上位设计：`docs/superpowers/specs/2026-10-22-b8-rust-node-backend-design.md`（§9 契约/序列化/状态码，§9.4 批次矩阵）
> 任务：task-43（B8-4 档案 / AI / 计算代理）

## 1. 一句话结论

18 条端点全部**从契约派生**并实现（charts 8 / predict 2 / pc 2 / ai 6），新增 52 条 inject 用例；
业务 JSON 一律**保字面量透传**（`1.0`、`9007199254740993`、`1e400` 原样回显），不经过 `JSON.parse` → `JSON.stringify`；
全部计算类端点经 `src/services/coreProxy.ts` 打 Rust 核心（`Signature = SHA256(signatureKey + "1horosa" + "1.0" + body)`，只认 `ResultCode === "0"`，30s 超时）；
`/modules` 目录 39 条与 Java `ModuleCatalog` 逐字对齐；AI 提交为 **202 + job view**，异步执行 + 三层节流 + 取消语义。
本轮实测：`tsc` 0 诊断、全量 23 文件 **309 用例（299 passed / 9 skipped / 1 todo）**、`payment-parity` 34/34 不回归。

## 2. 端点对照表（全部 key 形如 `"<METHOD> <path>"`，与契约模板逐字一致）

| # | 端点 | Java 真值 | Node 实现 | 成功 | 主要失败 |
| --- | --- | --- | --- | --- | --- |
| 1 | `POST /api/v1/charts/calculate` | `ChartController.java:49-55` | `src/charts/runtime.ts:135` | 200 计算回显 | 400 INVALID_INPUT / 429 CALCULATION_THROTTLED |
| 2 | `GET /api/v1/modules` | `ChartController.java:58-60` | `src/charts/runtime.ts:158` | 200（39 条） | — |
| 3 | `GET /api/v1/charts/summaries` | `ChartController.java:63-77` | `src/charts/runtime.ts:162` | 200（≤100） | 401 UNAUTHORIZED |
| 4 | `GET /api/v1/charts` | `ChartController.java:108-116` | `src/charts/runtime.ts:167` | 200 | 401 |
| 5 | `POST /api/v1/charts` | `ChartController.java:118-198` | `src/charts/runtime.ts:172` | 200 view | 400 / 401 / 409 SAVE_CONFLICT |
| 6 | `GET /api/v1/charts/{id}` | `ChartController.java:216-219` | `src/charts/runtime.ts:241` | 200 view | 401 / 404 |
| 7 | `PATCH /api/v1/charts/{id}` | `ChartController.java:222-241` | `src/charts/runtime.ts:246` | 200 view（revision+1） | 400 / 401 / 404 / 409 CHART_CONFLICT |
| 8 | `DELETE /api/v1/charts/{id}` | `ChartController.java:243-247` | `src/charts/runtime.ts:269` | 200 `{ok:true}` | 401 / 404 |
| 9 | `POST /api/v1/predict/pd` | `PredictiveController.java:46-65` | `src/predict/runtime.ts:166` | 200 envelope | 400 / 429 |
| 10 | `POST /api/v1/predict/native` | `PredictiveController.java:151-175` | `src/predict/runtime.ts:199` | 200 envelope | 400 / 429 |
| 11 | `GET /api/v1/pc-source/release` | `PcSourceController.java:31-36` | `src/pc/runtime.ts:62` | 200 七字段 | 400 INVALID_INPUT / 503 PC_SOURCE_NOT_CONFIGURED / PC_SOURCE_RELEASE_INVALID |
| 12 | `POST /api/v1/pc/operations` | `PcOperationController.java:19-28` | `src/pc/runtime.ts:73` | 200 `{version,operation,input,response,coreVersion,receivedAt}` | 400 / 429 / 502 CORE_INVALID_RESPONSE |
| 13 | `GET /api/v1/ai/status` | `AiController.java:12` | `src/ai/runtime.ts:272` | 200 `{configured[,...]}` | 401 |
| 14 | `POST /api/v1/ai/preview` | `AiController.java:13` | `src/ai/runtime.ts:281` | 200 preview | 400 / 401 / 404 |
| 15 | `POST /api/v1/ai/analyses` | `AiController.java:14` | `src/ai/runtime.ts:294` | **202** job view | 400 AI_SHARE_REQUIRED/AI_PREVIEW_CHANGED / 401 / 429 AI_THROTTLED / 503 AI_NOT_CONFIGURED/AI_UNAVAILABLE |
| 16 | `GET /api/v1/ai/analyses` | `AiController.java:17` | `src/ai/runtime.ts:360` | 200 数组（≤100） | 401 |
| 17 | `GET /api/v1/ai/analyses/{id}` | `AiController.java:18` | `src/ai/runtime.ts:366` | 200 job view | 400 INVALID_INPUT（非 UUID）/ 401 / 404 |
| 18 | `DELETE /api/v1/ai/analyses/{id}` | `AiController.java:19` | `src/ai/runtime.ts:374` | 200 `{ok:true}` | 400 / 401 / 404 |

> 路由键常量集中在 `CHARTS_ROUTE_KEYS`（`src/charts/runtime.ts:27-36`）、`PREDICT_ROUTE_KEYS`（`src/predict/runtime.ts:15-18`）、`PC_ROUTE_KEYS`（`src/pc/runtime.ts:16-19`）、`AI_ROUTE_KEYS`（`src/ai/runtime.ts:27-34`），测试逐条断言与契约模板一致。

## 3. 交付文件（`wc -l` 实测）

| 文件 | 行数 | 职责 |
| --- | --- | --- |
| `src/lib/jsonRaw.ts` | 217 | 保字面量 JSON 解析（`RawJsonNumber`、重复键/尾随/深度/数字长度校验） |
| `src/lib/javaTime.ts` | 65 | `Instant` 序列化/解析、`BigDecimal.stripTrailingZeros().toString()` 等价 |
| `src/lib/canonical.ts` | 44 | `JsonNode#toString()` 等价紧凑序列化 + 深拷贝 |
| `src/lib/jsonTree.ts` | 97 | 原生 JSON 树工具（`toNativeJson`、`hasOwn`、`isTextual`…） |
| `src/http/jsonBody.ts` | 63 | 应用层 raw body 路由（`application/json` 原文 → `parseJsonBody`，空体 400） |
| `src/catalog/modules.ts` | 226 | 39 条模块目录（与 `ModuleCatalog.java` 逐字对齐） |
| `src/catalog/input.ts` | 166 | `ModuleInput.validate` 等价（码点计长、字段白名单、默认值） |
| `src/catalog/arguments.ts` | 107 | `ModuleArguments.map` 等价（含 `direction()` 小写半球） |
| `src/services/admission.ts` | 64 | `CalculationAdmission` 等价（60 次/60s，maxKeys 10000，maxActive 8，429） |
| `src/services/coreProxy.ts` | 157 | Rust 核心 HTTP 客户端（签名头、30s 超时、`ResultCode` 判定、8MiB 响应上限） |
| `src/services/coreSettings.ts` | 51 | `HOROSA_CORE_*` 解析（url/python-url/signature-key/version/timeout/pc-source-release-file） |
| `src/services/pcSourceRelease.ts` | 93 | `pc-source/release` 清单校验（7 字段、指纹自校验、16KiB 上限） |
| `src/services/aiFacts.ts` | 256 | `AiFacts` 等价（优先级剪枝、6000 字预算、`previewHash`） |
| `src/services/aiProvider.ts` | 186 | OpenAI 兼容 `/chat/completions`（2048 tokens、只认 https/loopback、256KiB 响应上限） |
| `src/ai/config.ts` | 96 | `HOROSA_AI_*` 解析与校验 |
| `src/ai/runtime.ts` | 406 | 6 条 AI 端点 + 工作池/互斥/节流/取消 |
| `src/charts/runtime.ts` | 300 | 8 条 charts/modules 端点 |
| `src/predict/runtime.ts` | 236 | 2 条 predict 端点（pd 白名单 19 键、method/endpoint 表） |
| `src/pc/runtime.ts` | 99 | 2 条 pc 端点 |
| `src/pc/schema.ts` | 77 | `PcSchema` 适配（`pc-contract/operations.v1.json`，3 个 operation） |
| `src/pc/{types,codec,validate}.ts` | 54 / 162 / 355 | `pc-contract` 三件套 vendored（`@ts-nocheck`，行为测试保证） |
| `src/repositories/charts.ts` | 91 | `saved_charts` 内存仓储（列语义对齐 `1700000000000_baseline.sql`） |
| `src/repositories/aiJobs.ts` | 98 | `ai_jobs` / `ai_admissions` 内存仓储 |
| `src/routes/{charts,predict,pc,ai}.ts` | 11 / 12 / 5 / 8 | 域入口薄包装（`<DOMAIN>_HANDLERS` 再导出） |
| `test/b8-4-fixtures.ts` | 234 | CoreProxy 桩、`createDomainApp`、pc 清单、AI Provider 桩 |
| `test/charts-api.test.ts` | 299 | 16 例 |
| `test/predict-api.test.ts` | 173 | 9 例 |
| `test/pc-api.test.ts` | 199 | 10 例 |
| `test/ai-api.test.ts` | 433 | 17 例 |

本轮还改了两个共享文件（B8-2/B8-1 自有文件，改动是 additive）：`src/http/paymentBody.ts`（`RawBodyRouteOptions.contentTypes?`）与 `src/routes/contract.ts`（`RawBodyRouteHandler.rawBodyContentTypes?`），使 raw body 路由可按需覆盖 content-type 白名单；`src/errors.ts` 新增 `AI_SOURCE_INVALID`（400）。

## 4. 关键语义与实现决定

### 4.1 为什么自写保字面量解析器（`src/lib/jsonRaw.ts`）

Java 侧 `JsonPrecision.java` 开启 `USE_BIG_DECIMAL_FOR_FLOATS` 且 `STRIP_TRAILING_BIGDECIMAL_ZEROES=false`，`json.valueToTree(...).toString()` 输出的是**原始字面量**；而 `JSON.parse` 会把 `1.0` 变成 `1`、把 `9007199254740993` 变成 `9007199254740992`。为了 `payloadHash` 与上游回显逐字节一致，必须自己扫描 JSON：

- `parseJsonBody(text)` 返回 `RawJsonNumber { raw }`（另含 `field` 标记），保留 `1.0` / `1e400` / 16 位整数原文；
- 严格性对齐 Jackson：重复键、尾随内容、非法转义、控制字符、深度 > 512、数字字面量 > 1000 字符一律 400；
- 输出侧 `serializeWithRaw()` 把 `RawJsonText` 原文直接拼接（`1.0` 不会变成 `1`），同时保持 `undefined` 省略、`null` 显式、中文不转义。

### 4.2 `POST /charts/calculate`（`src/charts/runtime.ts:135`）

顺序：字段白名单 `kind,name,params` → `admission.acquire(request.ip)` → `ModuleInput.validate` → `mapModuleArguments` → `core.postFixed(module.path, args, module.python)`。
响应：`{kind, name, params, coreVersion, result, calculatedAt}`，其中 `kind`/`name` 回显请求原节点、`params` 回显原树（RawJsonNumber 保真）、`result` 取上游 `Result`，`calculatedAt = Instant.now()`（整秒去 `.000`）。
**不检查 `ResultCode`**：与 `CoreAdapter.calculate` 一致（核心非零码由 Rust 侧以 HTTP 错误表达；Node 侧只透传 envelope.result）。

### 4.3 `POST /charts` 校验顺序与 `payloadHash`（`src/charts/runtime.ts:172`）

顺序与 `ChartController.java:118-198` 逐条对齐：`calculationFormat`（有则必须 `pc-v1` 且过 `PcSchema.chart`，否则 `ModuleInput.validate`）→ `coreVersion`(1-160) → `result`（非空对象且 ≤8MiB）→ `calculatedAt`（10-40 字符、`Instant.parse` 成功、不晚于 now+60s）→ `recordType` / `notes` / `settings` / `clientSaveId`。
幂等：同 `clientSaveId` 且 payload 相同 → 直接回旧行；`payloadHash` 不同 → **409 SAVE_CONFLICT**。`payloadHash = sha256(canonical(payload))`，`canonical` 复刻 `ChartController.canonical()`：数字 `decimalValue().stripTrailingZeros().toString()`（`1E+2` 记法）、对象键按 `JsonNode#toString`。

### 4.4 `GET /charts/summaries`（`src/charts/runtime.ts:162`）

`order by createdAt desc, id desc`，`setMaxResults(100)`；summary 只含 `id,name,kind[,calculationFormat],params,coreVersion,calculatedAt,createdAt` + 元数据，**不含 `result`**（避免 8MiB 大字段上列表页）。`calculatedAt` 优先用 `calculatedAtText`（`varchar(40)` 原样），否则 `Instant` 序列化。

### 4.5 predict 参数映射（`src/predict/runtime.ts`）

- `pd`：参数白名单 19 键（`PD_KEYS`），`date` 接受 `YYYY-MM-DD` 与 `YYYY/MM/DD`（Java 端 `replace('/','-')` 后解析），`time` 接受 `HH:mm` 与 `HH:mm:ss`，`zone` 必须 `[+-]\d{2}:\d{2}`，坐标 `±90`/`±180`；下发给核心的 `args` 顺序固定 `date,time,zone,lat,lon,ad,pdMethod,pdTimeKey,pdParallel`。
- `native`：`params.endpoint` + `params.method` 查 `METHOD_PATHS`（10 条）；`solar_lunar_return` 再按 `params.returnType` 选 `lunar`/`solar` 返回盘；`targetDate/targetTime/targetZone/targetLatitude/targetLongitude` 命中 `TARGET_PATHS` 前缀后按 `applyTargetArgs` 追加 `datetime/dirZone/dirLat/dirLon`（`dirLat/dirLon` 用共享 `direction()`，** hemispheres 为小写 `n/s/e/w`**）。
- 坐标字符串：`31.2 → "31n12"`、`121.4 → "121e24"`（`Math.round(|v|*60)` 分，整数度 + 两位分）。

### 4.6 pc 两条端点（`src/pc/runtime.ts`）

- `GET /pc-source/release`：**失败形状是历史结果**，不能走通用错误体 —— 体 `{ResultCode:-1, Result, ResultMessage, code, message}` + 响应头 `ResultCode:-1`、`Result: URLEncoder.encode(message)`（空格编成 `%20`）；`query` 存在或 `content-length > 0` 一律 400 INVALID_INPUT；清单 7 字段、`adapterVersion === "pc-workspace-1"`、4 个 64 位指纹、40 位 `pcGitHead`、`releaseFingerprint === sha256(canonical(其余 6 字段))`、`coreVersion() === coreFingerprint`。
- `POST /pc/operations`：`admission` → `PcSchema.operation`（重放 `pc-contract` 校验器）→ `coreProxy.postFixed` → `PcSchema.success`（失败 → 502 CORE_INVALID_RESPONSE）→ 包装 `{version:1, operation, input, response, coreVersion, receivedAt}`。

### 4.7 AI 六条（`src/ai/runtime.ts`）

提交顺序（与 `AiService.java:61-121` 逐条对齐）：`closed` → 配置 → 鉴权 → 账号 ACTIVE → 字段白名单 → `sourceChartIds`(1-4 个唯一 UUID) → `question`(1-2000)/`template`(`general`|`focus`) → `shareConfirmed`（必须 true）→ `previewHash`(64) → **重算事实比对** → `parentId`（必须指向本人 SUCCEEDED 作业）→ 配置存在 → 节流；命中即返回错误，作业与 admission 都不落库。

| 机制 | 口径 |
| --- | --- |
| 成功码 | **202 Accepted** + job view（`QUEUED`），`serializeWithRaw` 输出 |
| 串行化 | 提交在 mutex 内（Java `synchronized(admission)`），并发提交不会突破「未完成 ≤2 / 60s ≤3」 |
| 工作池 | `AI_POOL_SIZE=2`、`AI_QUEUE_CAPACITY=16`；池满同样 429 |
| 节流 | 未完成 ≥2 或 60s 内提交 ≥3 → 429 `AI_THROTTLED`「AI 任务已达限额，请稍后重试」 |
| 取消 | DELETE 对 `QUEUED`/`RUNNING` → 置 `CANCELLED` **保留记录**；对已结束作业 → 真删除 |
| 失败 | provider 抛错只写 `errorCode`（`AI_TIMEOUT`/`AI_UNAVAILABLE`/…），作业 `FAILED`，不影响 HTTP 200 的 GET |
| 事实摘要 | `AiFacts` 等价：`inputs`/`result` 两棵树按 PRIORITY + 字典序剪枝，6000 字上限、500 节点、512 字符/值、整叶删除（绝不在 token 中间截断） |

`AI provider` 仅支持 OpenAI 兼容 `POST {base}/chat/completions`（`stream:false`、`max_tokens:2048`），只接受 `200 + application/json`，响应 >256KiB / 非 2xx / 解析失败分别映射 `AI_UNAVAILABLE` / `AI_PROVIDER_ERROR` / `AI_INVALID_RESPONSE`。

### 4.8 装配方式

各域只导出 handler 表，不改 `src/app.ts` 的默认表（并行开发红线），合并由 Lead 做：

```ts
buildServer({ implemented: { ...baseImplemented, ...CHARTS_HANDLERS, ...PREDICT_HANDLERS, ...PC_HANDLERS, ...AI_HANDLERS } })
```

测试统一 `createDomainApp(runtime.handlers)`（`test/b8-4-fixtures.ts`）→ `buildServer({implemented})` + `app.ready()`，不监听端口。

## 5. 已知偏差（显式登记）

| # | 偏差 | 原因 | 影响面 |
| --- | --- | --- | --- |
| 1 | `isAccountActive` 默认恒 `true` | `Principal` 只带 `userId/role`，不带账号状态；登录期已拦停用账号 | 运行期停用账号的作业不会 `AI_OWNER_DISABLED`（可注入覆盖） |
| 2 | AI 关闭信号由装配传入（`closed`） | 优雅停机接线在 `main.ts`，B8-4 不改入口 | 停机窗口内新提交仍可能入池（进程退出即断） |
| 3 | `/api/v1/pc-source/core/**` 通配代理不注册 | 该路径不在契约 `paths`（属 162 条旧 PC 面，见契约 `x-proxy-routes`） | 该路径当前 404；如需并行验证走 Spring 8088 |
| 4 | 默认 `implemented` 表未合并本批 18 条 | 并行开发红线：只交付域 handler 表 | 直接 `node dist/main.js` 时仍是 501；Lead 合并后生效 |
| 5 | charts / ai_jobs 仓储为内存实现 | B8-4 范围限定端点语义；持久化（SQLite/PG）在后续批次 | 进程重启丢数据；列语义已按 baseline SQL 对齐，接库只需换仓储实现 |
| 6 | AI 流式端点未做 | 设计稿 §9.5（:618-627）的 `GET /ai/analyses/{id}/stream` 不在契约内，需登记非契约白名单 | 前端当前轮询 `GET /ai/analyses/{id}` |

## 6. 测试与实测

| 文件 | 用例 | 覆盖重点 |
| --- | --- | --- |
| `test/charts-api.test.ts` | 16 | 8 键路由表；6 条存档端点 401 + `/modules`、`/calculate` 免鉴权；39 条目录键序；calculate 回显键序/args/path；geomancy python 模块；5 类 400（core 零调用）；429；save 默认元数据/幂等/SAVE_CONFLICT；summaries 无 result 且倒序；他人记录 404；PATCH CHART_CONFLICT 与 revision 递增；DELETE；`1.0`/16 位整数/`1e400` 原样回显 |
| `test/predict-api.test.ts` | 9 | 路由表；pd 成功 args 与 19 键白名单；非法日期/时间/时区/坐标/未知键 400；429；raw 保真；native 表映射（pd/lunarreturn/ephemeris）、`datetime` 拼装、hsys RawJsonNumber 透传；未知 method/endpoint 400 |
| `test/pc-api.test.ts` | 10 | 路由表；release 七字段文件序；未配置 503 + 历史 header 形状；指纹篡改/coreVersion 不一致/非 JSON 503；query 与 body 400；operations 包装键序与 path；6 类 400；上游形状坏 502；`1.0`/16 位整数保真 |
| `test/ai-api.test.ts` | 17 | 路由表；6 条全 401；status 两态；preview 形状与 UUID/数量/重复/越权门；202 + `QUEUED` → `whenIdle` → `SUCCEEDED`/`output`；parentId 续问；SHARE_REQUIRED / PREVIEW_CHANGED / 字段级 INVALID_INPUT（provider 零调用）/ parent 未成功；未配置 503、关闭 503；两层节流 429；DELETE 取消 vs 删除；provider 失败 `AI_TIMEOUT`；运行中停用 `AI_OWNER_DISABLED`；list 隔离 + 他人作业 404 + 非 UUID 400 |

实测（`backend/cloud-node`，2026-10-23）：

```text
$ npx tsc -p tsconfig.json --noEmit   # 0 诊断
$ npx tsc -p tsconfig.test.json       # 0 诊断
$ npx vitest run
 Test Files  22 passed | 1 skipped (23)
      Tests  299 passed | 9 skipped | 1 todo (309)
$ node scripts/payment-parity/run.mjs # [summary] total=34 agree=34 disagree=0（不回归）
```

## 7. 交接与下一步

1. **Lead 合并**：`app.ts` 默认 `implemented` 表加 `...createChartsHandlers(...)`、`...createPredictRuntime(...).handlers`、`...createPcRuntime(...).handlers`、`...createAiRuntime(...).handlers`（AI 需注入 charts/jobs/facts/provider/resolvePrincipal，默认 provider 从 `HOROSA_AI_*` 解析；未配置时 status 回 `{configured:false}`、提交 503）。
2. **环境变量**：`HOROSA_CORE_URL` / `HOROSA_CORE_PYTHON_URL` / `HOROSA_CORE_SIGNATURE_KEY` / `HOROSA_CORE_VERSION` / `HOROSA_CORE_TIMEOUT_MS`（核心）、`HOROSA_PC_SOURCE_RELEASE_FILE`（release 清单）、`HOROSA_AI_BASE_URL` / `HOROSA_AI_API_KEY` / `HOROSA_AI_MODEL` / `HOROSA_AI_PROVIDER_LABEL` / `HOROSA_AI_ALLOW_LOOPBACK_HTTP` / `HOROSA_AI_TOKEN_LIMIT_FIELD` / `HOROSA_AI_TIMEOUT_MS`（AI）。
3. **持久化**：把 `src/repositories/charts.ts`、`src/repositories/aiJobs.ts` 换成 SQLite/PG 实现（列语义已对齐 `migrations/1700000000000_baseline.sql`），`UNIQUE(user_id, client_save_id)` 与 `saved_charts_owner_updated_idx` 必须保留。
4. **后续批次**：`/api/v1/pc-source/core/**` 通配代理、AI 流式端点（需先扩契约或登记白名单）、管理台 B8-5 已由其他任务完成 4 条，剩余 5 条待合。
