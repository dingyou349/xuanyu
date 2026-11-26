# 2026-10-23 影子对拍（merged 全量 38/38）：结果、归因与门槛

> 数据源：`.artifacts/shadow-parity/report-merged.json`（60,276 B，mtime 2026-10-23 04:08，git 未跟踪）。
> 运行标识：head `1db4c2b`；startedAt `2026-10-22T20:08:08.051Z`（本地 04:08:08）→ finishedAt `2026-10-22T20:08:14.054Z`（约 6.0 s）。
> 一句话结论：**本轮不构成语义漂移证据**——22 条 MISMATCH 中 13 条是装置会话吊销伪影、5 条是账号/角色来源不同、2 条是 candidate 核心代理未修好（B8-9）、1 条是有意令牌格式差、1 条是种子数据差；同时 16 条 CONSISTENT 里有多条只是空集/未配置/无效样本的一致，**也不能反证"已对齐"**。依据见 §6。

## 1. 两侧栈、契约与归一化

| 项 | baseline | candidate |
| --- | --- | --- |
| URL | http://127.0.0.1:8088（Spring Boot 商业 BFF） | http://127.0.0.1:8091（Node/Fastify 云边缘，B8） |
| /api/v1/health | 200；`coreConfigured=true`、`coreVersion=90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30`、`status=UP` | 200；`coreVersion` 同指纹、`status=UP`、`coreConfigured=true` |
| 进程 | 由 `scripts/start-local.ps1` 拉起（8088/19099/19089/5173） | `node backend/cloud-node/dist/main.js`（PORT=8091） |

- 契约：`docs/contract/openapi.v1.json`（OpenAPI 3.1.0），`operationsInSpec=38`；`xContractCounts={operations:38, paths:32, proxyRoutes:1, baselineEndpoints:162, frozenSurfaceTotal:200}`（report JSON `contract`）。
- 样本 provenance：minimal 31 / safe-invalid 5 / dev-cred 1 / golden 1；body schema 为 `opaque`（契约未声明 requestBody，样本真值来自 `scripts/shadow-parity/samples.mjs`）。
- 鉴权：两侧都取到 token（`auth.baselineToken=true`、`candidateToken=true`），凭据来源 `.data/admin-access.json`（`scripts/prepare-local-config.py:29`、:31，邮箱 `admin@horosa.local`）。
- 归一化（JSON `normalization`）：对象键序忽略；数值容差 `abs<=1e-9 || rel<=1e-9`；ISO 时间戳归一为 `<time>`；易变键（`calculatedAt/createdAt/issuedAt/requestId/serverTime/timestamp/traceId/...`）忽略；数组顺序严格；content-type 忽略 `charset`；candidate 501 且 `code=NOT_IMPLEMENTED` 记 `NOT_MIGRATED`（本轮 0 条）。
- `warnings=[]`、`BLOCKED_AUTH=0`、`ERROR=0`、`SKIPPED=0`。

## 2. 前置与可复现命令

命令取自前序装置文档 `docs/parity/2026-10-23-shadow-parity.md` §4；参数与 `run-merged.log:1-2`（head/URL/only=ALL/dryRun=false）一致。本次运行的 shell 历史未留档，以下为可复现的等价命令：

```powershell
# 1) legacy：Spring 8088 + 旧核心 19099(Java)/19089(Python)（进程记录在 .data/owned-processes.json）
pwsh -NoProfile -File scripts/start-local.ps1 -SkipBuild -SkipCoreVerification

# 2) candidate：先构建（否则测的是旧 dist，见前序文档 §6 的假 415 教训），再起 8091
pnpm --filter @horosa/cloud-node build
$env:PORT="8091"
$env:HOROSA_CORE_VERSION="90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30"
$env:HOROSA_CORE_URL="http://127.0.0.1:19099"
# 签名 key 从 .data/core-private.json 读真实值；写占位符 ⇒ 核心 500 signature.error ⇒ 候选 502 CORE_INVALID_RESPONSE 假象
$env:HOROSA_CORE_SIGNATURE_KEY=(Get-Content .data/core-private.json -Raw | ConvertFrom-Json).signatureKey
node backend/cloud-node/dist/main.js

# 3) 对拍
node scripts/shadow-parity/run.mjs --out .artifacts/shadow-parity/report-merged.json

# 4) 收尾（必须，不留进程）
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/stop-local.ps1
```

两个容易被忽略的前置：

1. **candidate 核心环境变量必须与 baseline 指纹一致**：env 名见 `backend/cloud-node/src/config.ts:55-58`；本轮两侧 `/api/v1/health` 的 `coreVersion` 相同，说明配置对齐成功。
2. **候选侧账号是手工预置的，不是装置行为**：`candidate.out.log:6-13` 记录 04:07:21 的 `POST /auth/login` 401 → `POST /auth/register` 200 → `POST /auth/login` 200，早于本轮 04:08:08；runner 自身只 login、不注册（`scripts/shadow-parity/run.mjs:395-396`）。候选进程重启会清空内存账号（`backend/cloud-node/src/auth/runtime.ts:54-55` 两个内存仓储），复跑前必须重新预置（遗留 P0，见 §7）。

## 3. 38 行矩阵（从 report-merged.json 生成，非手抄）

<!-- MATRIX:START -->
| # | 判定 | method | path | baseline status / bytes | candidate status / bytes | auth | provenance |
| ---: | --- | --- | --- | --- | --- | --- | --- |
| 1 | MISMATCH | GET | /api/v1/admin/orders | 200 / 1,673B | 403 / 54B | 是 | minimal |
| 2 | MISMATCH | POST | /api/v1/admin/orders/{id}/refund | 404 / 48B | 403 / 54B | 是 | minimal |
| 3 | MISMATCH | POST | /api/v1/admin/products | 400 / 58B | 403 / 54B | 是 | safe-invalid |
| 4 | MISMATCH | GET | /api/v1/admin/users | 200 / 4,845B | 403 / 54B | 是 | minimal |
| 5 | MISMATCH | PATCH | /api/v1/admin/users/{id} | 404 / 48B | 403 / 54B | 是 | minimal |
| 6 | CONSISTENT | GET | /api/v1/ai/analyses | 200 / 2B | 200 / 2B | 是 | minimal |
| 7 | CONSISTENT | POST | /api/v1/ai/analyses | 400 / 58B | 400 / 58B | 是 | minimal |
| 8 | CONSISTENT | DELETE | /api/v1/ai/analyses/{id} | 404 / 48B | 404 / 48B | 是 | minimal |
| 9 | CONSISTENT | GET | /api/v1/ai/analyses/{id} | 404 / 48B | 404 / 48B | 是 | minimal |
| 10 | CONSISTENT | POST | /api/v1/ai/preview | 400 / 58B | 400 / 58B | 是 | minimal |
| 11 | CONSISTENT | GET | /api/v1/ai/status | 200 / 20B | 200 / 20B | 是 | minimal |
| 12 | MISMATCH | POST | /api/v1/auth/login | 200 / 279B | 200 / 959B | 否 | dev-cred |
| 13 | CONSISTENT | POST | /api/v1/auth/logout | 200 / 11B | 200 / 11B | 是 | minimal |
| 14 | CONSISTENT | POST | /api/v1/auth/refresh | 401 / 69B | 401 / 69B | 否 | minimal |
| 15 | CONSISTENT | POST | /api/v1/auth/register | 400 / 58B | 400 / 58B | 否 | safe-invalid |
| 16 | MISMATCH | GET | /api/v1/charts | 200 / 2B | 401 / 69B | 是 | minimal |
| 17 | MISMATCH | POST | /api/v1/charts | 400 / 58B | 401 / 69B | 是 | safe-invalid |
| 18 | MISMATCH | DELETE | /api/v1/charts/{id} | 404 / 48B | 401 / 69B | 是 | minimal |
| 19 | MISMATCH | GET | /api/v1/charts/{id} | 404 / 48B | 401 / 69B | 是 | minimal |
| 20 | MISMATCH | PATCH | /api/v1/charts/{id} | 404 / 48B | 401 / 69B | 是 | safe-invalid |
| 21 | MISMATCH | POST | /api/v1/charts/calculate | 200 / 1,672,998B | 502 / 84B | 否 | golden |
| 22 | MISMATCH | GET | /api/v1/charts/summaries | 200 / 2B | 401 / 69B | 是 | minimal |
| 23 | CONSISTENT | GET | /api/v1/health | 200 / 136B | 200 / 136B | 否 | minimal |
| 24 | MISMATCH | GET | /api/v1/me | 200 / 133B | 401 / 69B | 是 | minimal |
| 25 | MISMATCH | GET | /api/v1/me/entitlements | 200 / 2B | 401 / 69B | 是 | minimal |
| 26 | CONSISTENT | GET | /api/v1/modules | 200 / 15,202B | 200 / 15,202B | 否 | minimal |
| 27 | MISMATCH | GET | /api/v1/orders | 200 / 2B | 401 / 69B | 是 | minimal |
| 28 | MISMATCH | POST | /api/v1/orders | 404 / 48B | 401 / 69B | 是 | minimal |
| 29 | MISMATCH | GET | /api/v1/orders/{id} | 404 / 48B | 401 / 69B | 是 | minimal |
| 30 | MISMATCH | POST | /api/v1/orders/{id}/pay | 404 / 48B | 401 / 69B | 是 | minimal |
| 31 | MISMATCH | POST | /api/v1/orders/{id}/sync | 404 / 48B | 401 / 69B | 是 | minimal |
| 32 | CONSISTENT | POST | /api/v1/payments/alipay/notify | 503 / 67B | 503 / 67B | 否 | minimal |
| 33 | CONSISTENT | POST | /api/v1/payments/wechat/notify | 503 / 67B | 503 / 67B | 否 | minimal |
| 34 | CONSISTENT | GET | /api/v1/pc-source/release | 503 / 275B | 503 / 275B | 否 | minimal |
| 35 | CONSISTENT | POST | /api/v1/pc/operations | 400 / 58B | 400 / 58B | 否 | safe-invalid |
| 36 | CONSISTENT | POST | /api/v1/predict/native | 502 / 84B | 502 / 84B | 否 | minimal |
| 37 | MISMATCH | POST | /api/v1/predict/pd | 200 / 50,842B | 502 / 84B | 否 | minimal |
| 38 | MISMATCH | GET | /api/v1/products | 200 / 201B | 200 / 2B | 否 | minimal |
<!-- MATRIX:END -->

读法：baseline/candidate 列 = HTTP status / 响应字节数；行序与 JSON `rows[]` 一致。判定口径见 `scripts/shadow-parity/README.md:47-56` 与 `run.mjs:207-226`。

### 3.1 22 条 MISMATCH 的差异字段（同样从 JSON 生成）

<!-- DIFFS:START -->
| # | 端点 | 判定 | reason | 差异字段（path：说明） |
| ---: | --- | --- | --- | --- |
| 1 | GET /api/v1/admin/orders | MISMATCH | 2 处语义差异 | $status：HTTP status 不同（200 → 403）；$：类型不同 array vs object |
| 2 | POST /api/v1/admin/orders/{id}/refund | MISMATCH | 3 处语义差异 | $status：HTTP status 不同（404 → 403）；code：值不同；message：值不同 |
| 3 | POST /api/v1/admin/products | MISMATCH | 3 处语义差异 | $status：HTTP status 不同（400 → 403）；code：值不同；message：值不同 |
| 4 | GET /api/v1/admin/users | MISMATCH | 2 处语义差异 | $status：HTTP status 不同（200 → 403）；$：类型不同 array vs object |
| 5 | PATCH /api/v1/admin/users/{id} | MISMATCH | 3 处语义差异 | $status：HTTP status 不同（404 → 403）；code：值不同；message：值不同 |
| 12 | POST /api/v1/auth/login | MISMATCH | 5 处语义差异 | accessToken：值不同；refreshToken：值不同；user.displayName：值不同；user.id：值不同；user.role：值不同 |
| 16 | GET /api/v1/charts | MISMATCH | 2 处语义差异 | $status：HTTP status 不同（200 → 401）；$：类型不同 array vs object |
| 17 | POST /api/v1/charts | MISMATCH | 3 处语义差异 | $status：HTTP status 不同（400 → 401）；code：值不同；message：值不同 |
| 18 | DELETE /api/v1/charts/{id} | MISMATCH | 3 处语义差异 | $status：HTTP status 不同（404 → 401）；code：值不同；message：值不同 |
| 19 | GET /api/v1/charts/{id} | MISMATCH | 3 处语义差异 | $status：HTTP status 不同（404 → 401）；code：值不同；message：值不同 |
| 20 | PATCH /api/v1/charts/{id} | MISMATCH | 3 处语义差异 | $status：HTTP status 不同（404 → 401）；code：值不同；message：值不同 |
| 21 | POST /api/v1/charts/calculate | MISMATCH | 2 处语义差异 | $status：HTTP status 不同（200 → 502）；$：键集合不同 |
| 22 | GET /api/v1/charts/summaries | MISMATCH | 2 处语义差异 | $status：HTTP status 不同（200 → 401）；$：类型不同 array vs object |
| 24 | GET /api/v1/me | MISMATCH | 2 处语义差异 | $status：HTTP status 不同（200 → 401）；$：键集合不同 |
| 25 | GET /api/v1/me/entitlements | MISMATCH | 2 处语义差异 | $status：HTTP status 不同（200 → 401）；$：类型不同 array vs object |
| 27 | GET /api/v1/orders | MISMATCH | 2 处语义差异 | $status：HTTP status 不同（200 → 401）；$：类型不同 array vs object |
| 28 | POST /api/v1/orders | MISMATCH | 3 处语义差异 | $status：HTTP status 不同（404 → 401）；code：值不同；message：值不同 |
| 29 | GET /api/v1/orders/{id} | MISMATCH | 3 处语义差异 | $status：HTTP status 不同（404 → 401）；code：值不同；message：值不同 |
| 30 | POST /api/v1/orders/{id}/pay | MISMATCH | 3 处语义差异 | $status：HTTP status 不同（404 → 401）；code：值不同；message：值不同 |
| 31 | POST /api/v1/orders/{id}/sync | MISMATCH | 3 处语义差异 | $status：HTTP status 不同（404 → 401）；code：值不同；message：值不同 |
| 37 | POST /api/v1/predict/pd | MISMATCH | 2 处语义差异 | $status：HTTP status 不同（200 → 502）；$：键集合不同 |
| 38 | GET /api/v1/products | MISMATCH | 1 处语义差异 | $：数组长度不同 |
<!-- DIFFS:END -->

## 4. 汇总

- JSON `summary`：total **38** / CONSISTENT **16** / MISMATCH **22** / NOT_MIGRATED **0** / BLOCKED_AUTH **0** / ERROR **0** / SKIPPED **0**。
- 22 条 MISMATCH 按观测形状分：403×5（#1-#5）、401×13（#16-#20、#22、#24、#25、#27-#31）、502×2（#21、#37）、200→200 数据差×2（#12 login、#38 products）。
- 16 条 CONSISTENT：health、modules、ai 的 6 条、logout、refresh、register、payments 两条、pc-source、pc/operations、predict/native（#6-#11、#13-#15、#23、#26、#32-#36）。
- 低价值一致（不能当业务对齐证据）：payments 两条 503/503（未配置商户）、pc-source 503/503、predict/native 502/502（baseline 自己也拒绝该样本）、refresh 401/401（无效 refresh 样本）、ai 列表 200/2B（空数组）——至少 6 条；其余 4xx/404 一致只覆盖校验/不存在路径，真实成功路径未验证（前序文档 §8）。

## 5. 22 条 MISMATCH 的归因（五类）

### 5.1 归因总表

任务书口径为 C-A 12 / C-B 5 / C-C 2 / C-D 1 / C-E 2；按 JSON 逐条复核为 **C-A 13 / C-B 5 / C-C 2 / C-D 1 / C-E 1**（合计均 22）。唯一差异是 `GET /api/v1/orders`：任务书归 C-E（种子数据），但该行 candidate 实际观测是 **401**（发生在候选 logout 之后），种子数据差异根本没有被执行到，因此按证据归 C-A；若保留任务书口径，C-E 的 2 条里也只有 products 有观测证据。

| 类别 | 任务书 | 复核 | 行号（#） | 直接机理 | 是否语义漂移 |
| --- | --- | --- | --- | --- | --- |
| C-A 账号/会话存储不共享 + logout 吊销主 token | 12 | **13** | #16-#20、#22、#24、#25、#27-#31 | candidate 用自签 JWT + 内存 users/sessions；行 13 logout 吊销了唯一 candToken 的 session，后续全部 401 | 否（装置测序伪影） |
| C-B 管理员角色来源不同 | 5 | 5 | #1-#5 | baseline 管理员由 Bootstrap 建为 ADMIN；candidate 预置账号 role=USER → 403 | 否（数据/身份来源不同，非实现漂移） |
| C-C 核心代理 502 | 2 | 2 | #21、#37 | candidate 调旧核心的请求形状/解析不对，502 CORE_INVALID_RESPONSE；baseline 同请求 200 | **是（candidate 真缺陷，B8-9）** |
| C-D JWT vs 不透明令牌 | 1 | 1 | #12 | candidate 发 JWT；Spring 发 opaque token（两边都是 200，body 令牌与 user 字段不同） | 否（有意设计差，B8-3a） |
| C-E 种子数据 | 2 | **1** | #38 | baseline 启动时种了 1 件演示商品，candidate 内存商品表为空 | 否（数据而非语义） |

### 5.2 C-A（13 条）：401 全部在 candidate logout 之后，属装置伪影

行号：#16 GET /charts、#17 POST /charts、#18 DELETE /charts/{id}、#19 GET /charts/{id}、#20 PATCH /charts/{id}、#22 GET /charts/summaries、#24 GET /me、#25 GET /me/entitlements、#27 GET /orders、#28 POST /orders、#29 GET /orders/{id}、#30 POST /orders/{id}/pay、#31 POST /orders/{id}/sync。candidate 侧响应均为 401 / 69 B，body `{"code":"UNAUTHORIZED","message":"账号或凭据无效，请登录"}`。

证据链（全部为当前源码/产物）：

1. runner 只给 baseline 取了一次性 logout token：再 login 一次 baseline（`scripts/shadow-parity/run.mjs:398-401`）——装置自己在 `run.mjs:359` 注释里写明「POST /auth/logout 会吊销 session：单独用一次性 token，避免污染后续行的 401」——而 candidate 侧统一复用主 token（`run.mjs:425-428`：baseline 对 `postAuthLogout` 换成 `logoutToken`；`candidate` 仍传 `candToken`）。
2. 行 13 `POST /api/v1/auth/logout` 在 candidate 返回 200（CONSISTENT），执行 `options.sessions.revoke(context.session.id)`（`backend/cloud-node/src/auth/service.ts:262-263`），吊销的正是 `candToken` 的 session。
3. 之后所有带 token 的请求：`authenticate`（`service.ts:185`）→ `authenticateJwt`（`:162`）→ `sessions.findById(claims.sid)`，`if (session.revoked) throw unauthorized()`（`:171`）→ 401（`backend/cloud-node/src/auth/principal.ts:24-25`）。
4. 日志顺序与上述完全吻合：`candidate.out.log:38`（req-i login 200）→ `:40`（req-j logout 200）→ `:47`（req-m GET /charts 401，logout 后第一条鉴权行）。logout 之前的 admin 行返回的是 403 而不是 401（`candidate.out.log` req-7…req-11），证明当时 token 有效、401 不是登录失败。
5. 因此这 13 条的直接原因是「行 13 的 logout 吊销了候选侧唯一 session」，属 runner 测序缺口；**不是**"Spring 的令牌在 Node 无法解析"——candidate 用的是自己 login 拿到的 JWT（`run.mjs:395-396`、`candidate.out.log:38`），logout 之前同一 token 能通过鉴权并触发 403 角色判断。
6. 账号/会话存储不共享仍然成立（candidate users/sessions 都在内存，`auth/runtime.ts:54-55`；Spring 账号在 H2），它解释的是"为什么候选侧必须先 register 自己的账号、/me 身份为何不同"，但不能解释这 13 个 401。修复方向（不在本任务改装置）：给 candidate 也取一次性 logout token，或对 logout 行跳过 candidate；修好前这 13 行不能当语义证据。

### 5.3 C-B（5 条 403）：管理员角色来源不同

行号：#1 GET /admin/orders、#2 POST /admin/orders/{id}/refund、#3 POST /admin/products、#4 GET /admin/users、#5 PATCH /admin/users/{id}。baseline 均为 200/4xx 业务响应，candidate 一律 403 / 54 B `{"code":"FORBIDDEN","message":"需要管理员权限"}`。

- candidate 守卫：`backend/cloud-node/src/auth/principal.ts:29-30`（`if (principal.role !== "ADMIN") throw ApiError(403, ...)`）；角色来自用户行（`backend/cloud-node/src/auth/service.ts:118` 的 `roleOf`），预置账号注册时 role 默认 `USER`（`backend/cloud-node/src/repos/users.ts:22` 注释、`:78` `role: user.role ?? "USER"`）。
- baseline 管理员来自启动引导：`backend/src/main/java/com/horosa/mobile/Bootstrap.java:23-24` 调 `accounts.bootstrap(...)`，`AccountService.java:150-163` 创建账号并设 `role="ADMIN"`（`:160`）；凭据密码由 `scripts/prepare-local-config.py:31` 生成。
- 行 12 login 的 `diffs` 直接给出 `user.role`: baseline `ADMIN` vs candidate `USER`，与 5 条 403 自洽。
- 判定：不是实现漂移，是"候选侧没有等价 ADMIN 账号"。下一轮要么共享账号库，要么在候选侧预置同 role 账号（§7 P0）。

### 5.4 C-C（2 条 502）：candidate 核心代理未修好（真缺陷）

行号：#21 POST /charts/calculate（baseline 200 / 1,672,998 B / 879 ms → candidate 502 / 84 B）、#37 POST /predict/pd（baseline 200 / 50,842 B → candidate 502 / 84 B）。两行 candidate body 均为 `{"code":"CORE_INVALID_RESPONSE","message":"排盘核心断开或返回无效数据"}`。

- 错误构造：`backend/cloud-node/src/errors.ts:121-122`（502 CORE_INVALID_RESPONSE）。
- 抛出点：`backend/cloud-node/src/services/coreProxy.ts:86` 的 `postFixed` 内（`:113` 传输/解析异常、`:117` 等分支）；candidate 日志栈为 `coreProxy.js:93:29`，上层是 `charts/runtime.js:106:30` / `predict/runtime.js:195:30`（源对应 `backend/cloud-node/src/charts/runtime.ts:140`、`backend/cloud-node/src/predict/runtime.ts:192`）。
- 排除配置问题：两侧 `/api/v1/health` 的 `coreVersion` 与 `coreConfigured` 完全一致（§1）；baseline 对同一旧核心 200，说明旧核心可用，问题在 candidate 发出的请求形状/签名/解析。
- 边界：`POST /predict/native`（#36）两侧都是 502 CORE_INVALID_RESPONSE（baseline 也拒绝该样本），所以只有 #21/#37 能证明 candidate 侧缺陷；该缺陷已单独派 B8-9，不在本报告修复。

### 5.5 C-D（1 条）：JWT vs 不透明令牌（有意设计差）

行号：#12 POST /auth/login，两侧都 200 / 959 B，差异在 `accessToken`/`refreshToken` 值与 `user`（displayName、id、role）。

- candidate：JWT（HS256/EdDSA，iss/aud/sub/sid/role/typ/iat/exp claims，无第三方库，设计见 `backend/cloud-node/src/auth/tokens.ts:16-26`）。
- baseline：opaque 随机令牌（`backend/src/main/java/com/horosa/mobile/AccountService.java:38` 的 `opaque()`、`:58-68` 的 `issue`，`:61` 生成 access/refresh；`:68` 组装响应）。
- 判定：B8-3a 的有意设计差，不应记语义漂移；下一轮报告建议对该行显式标 `intentional`（§7 P2）。

### 5.6 C-E（1 条）：种子数据差异

行号：#38 GET /products，baseline 200 / 201 B（数组长度 1）vs candidate 200 / 2 B（`[]`）。

- baseline：`Bootstrap.java:25-33` 在 `horosa.demo-products=true`（默认 true）且商品表为空时插 1 件"开发演示会员"（`:30` `amountFen=100`）。
- candidate：订单运行时默认用内存仓储（`backend/cloud-node/src/orders/runtime.ts:74-75`），商品表初始为空（`backend/cloud-node/src/repos/orders.ts:131-139`，`:134` `products: createMemoryProducts(now)`）。
- 判定：数据差不是语义差；但下一轮需要种子对齐，否则该类差异会稳定复现。
- 关于 GET /orders：baseline body 也是 `[]`（2 B），本身没有可比的种子数据；candidate 401 属 §5.2 的伪影，故不计入 C-E。

## 6. 结论：为什么"本轮不构成语义漂移证据"

要判一条 MISMATCH 为语义漂移，至少需要：同一身份/权限、同一输入、同一（或等价的）数据与种子、candidate 实现自身正确。本轮 22 条逐条检查后：

1. **13 条（C-A）**：401 全部发生在行 13 的候选 logout 之后，是 runner 只给 baseline 一次性 token 的测序缺口（§5.2）；注销之前同一 token 能触发 403，证明 token 本身可被解析。→ 装置伪影，非语义。
2. **5 条（C-B）**：候选账号是手工注册的 USER，baseline 是 Bootstrap 的 ADMIN；403 是角色来源不同，不是管理员端点实现漂移（§5.3）。
3. **1 条（C-D）**：#12 两侧都 200，仅令牌格式与用户身份字段不同，属 B8-3a 有意设计（§5.5）。
4. **1 条（C-E）**：#38 商品种子差，数据不同而非语义不同（§5.6）。
5. **2 条（C-C）**：#21/#37 是 candidate 调旧核心 502，属"实现未完成"而非"语义漂移"；已派 B8-9，修复后需重跑才能判定（§5.4）。
6. 另外 16 条 CONSISTENT 也不能当"已对齐"：至少 6 条是双方同为未配置/空集/无效样本（§4），真实写路径、支付验签、AI 生成成功路径均未触及。

因此本报告的结论只到"装置跑通、差异均有非漂移解释或已定位缺陷"：**本轮不构成语义漂移证据**，也不构成"B8 已对齐"的证据。本轮真正值得继续跟踪的只有两类：C-C（candidate 核心代理缺陷，B8-9）与 C-D（JWT/opaque 令牌形态，有意设计差）；其余差异在 §7 的可比性前提满足前不产生结论。

## 7. 下一轮可比性前提（按优先级）

1. **P0 修候选侧 logout 测序**：`run.mjs` 给 candidate 也取一次性 logout token，或对 `postAuthLogout` 行跳过 candidate；否则 #16-#20、#22、#24、#25、#27-#31 永远是 401（§5.2）。修完重跑前，这 13 行不得作为语义证据。
2. **P0 账号/角色可比**：共享 Postgres（账号/会话落库，设计见 B8 文档 §5）或两侧分别种子等价账号；至少候选侧需要一个 ADMIN 账号，否则 5 条 admin 行恒 403（§5.3）。注意当前 candidate 重启即清空内存账号（`auth/runtime.ts:54-55`），需把预置步骤脚本化（本次是手工 04:07:21 做的，见 §2）。
3. **P0 修核心代理**（**已修，待重跑**：B8-9 已定位为签名 key 占位符 + 数字记法差异，`compare.mjs` 5/5 归一化相等；装置侧已加核心往返探活）：B8-9 修 `coreProxy.postFixed` 的请求形状/签名后重跑 #21/#37；#36 predict/native 需要先确认 baseline 502 的样本问题，否则该行只能算低价值一致（§5.4）。
4. **P1 种子对齐**：候选侧预置演示商品（或共享产品表），消除 #38 这类稳定数据差（§5.6）。
5. **P1 构建新鲜度断言**：对拍前必须 `pnpm --filter @horosa/cloud-node build`；建议 runner 增加 `--assert-dist-fresh`（比较 dist 与 src 最大 mtime，落后即 exit 2），避免重演前序文档 §6 的假 415。
6. **P2 显式标记 intentional**：JWT/opaque（#12）与"低价值一致"（503/空集/双 502）在报告里加标记，避免 exit 0/1 被误读（§5.5、§4）。
7. **P2 真实写路径样本**：为 `POST /orders`、`POST /charts` 提供指向临时库的合法样本，否则创建/下单/退款成功路径无法由本装置证明（前序文档 §8）。

## 8. 复跑与门禁口径

### 8.1 门禁（不假绿）

| 场景 | 命令/条件 | 期望 | 依据 |
| --- | --- | --- | --- |
| 只解析不联网 | `node scripts/shadow-parity/run.mjs --dry-run` | 逐条 DRY，exit 0 | `scripts/shadow-parity/README.md:51`；前序文档 §7 实测 |
| baseline 未启动（无栈） | 直接跑 run.mjs | 38 行 SKIPPED，exit 0（不假绿也不假红） | `README.md:55`；前序文档 §7 实测 |
| candidate 不可达 | candidate 起不来 / 端口错 | ABORT + exit 2（装置缺一半） | `README.md:53`、`README.md:55-56`、`run.mjs:380-385` |
| 有真差异 | MISMATCH/ERROR > 0 | exit 1 | `run.mjs:464`、`README.md:52` |
| 核心探活失败 | 任一 502/503（如密钥写成占位符） | 38 行 `CORE_AUTH` + ABORT，exit 2（装置级，不是语义漂移） | `run.mjs` `classifyCoreProbe`/`decideCoreProbe`；`docs/parity/2026-10-23-shadow-parity-preflight.md` |

本轮 merged 的 `summary.MISMATCH=22`，按 `run.mjs:464` 规则应为 **exit 1**；但本次产物没有记录进程退出码（`run-merged.log` 无 exit 行），所以这里只写"按规则应为 1"，不声称实测。

### 8.2 产物新鲜度（跑前必须确认）

- **先跑 preflight 再跑全量**：runner 现在会在两侧 `/api/v1/health` 后各打一次最小 `POST /api/v1/charts/calculate`（`CORE_PROBE_SAMPLE`），任一 502/503 → 整轮 `CORE_AUTH` + `exit 2` 并提示读 `.data/core-private.json` 的 `signatureKey`。只打 `/health` 测不出密钥错误（`coreConfigured` 是配置回声，见 §1 与本轮 22 条 MISMATCH 的成因），故必须让探活先通过再解读矩阵；文档 `docs/parity/2026-10-23-shadow-parity-preflight.md`。
- **candidate**：必须先用 `pnpm --filter @horosa/cloud-node build` 重建 dist。前序文档 §6 记录过旧 dist 导致 `payments/alipay/notify` 假 415（1 条假 MISMATCH），重建后消失。
- **baseline jar**：`start-local.ps1` 默认产物是 `backend/target/local-runtime/build/horosa-mobile-backend.jar`（`scripts/start-local.ps1:15`）。`-SkipBuild` 只检查 jar 存在（`:18-19`），**不会**重建；只有去掉 `-SkipBuild` 才走 Maven（`:66-73`）。本轮用的是现成 jar，若 backend/ 有改动必须重建后再对拍，否则比的是旧字节码。
- **不重跑**：本轮报告是 2026-10-23 04:08 的单次快照，不是"当前 HEAD 的结论"；当前未起任何服务、未重跑对拍。

## 9. 产物、限制与声明

产物（均在 `.artifacts/shadow-parity/`，git 未跟踪）：

| 文件 | 大小 | 说明 |
| --- | --- | --- |
| `report-merged.json` | 60,276 B | 本报告唯一数据源（38 rows + stack/summary） |
| `run-merged.log` | 5,935 B | runner 控制台输出（38 行判定 + 汇总，无退出码） |
| `candidate.out.log` | 24,796 B | candidate 进程日志（login/logout/401 顺序、502 栈） |
| `candidate.err.log` | 0 B | 空 |

限制与声明：

1. 未重跑对拍、未起服务、未改 `scripts/shadow-parity/` 任何装置脚本；本报告只读 JSON + 既有日志/源码。
2. 未改 web/rust/backend 代码，未 `git add`/`commit`。
3. 样本真值不是契约真值：所有 operation 的 requestBody 在契约中是 opaque（§1），minimal 样本按 Spring 实现手写；写端点固定在 4xx（safe-invalid），真实成功路径未验证（前序文档 §8）。
4. 38 行矩阵与 3.1 差异表由 `.artifacts/shadow-parity/report-merged.json` 直接生成（见生成命令），不是手抄；生成前占位符为 `<!-- MATRIX:START/END -->`、`<!-- DIFFS:START/END -->`。
5. 本报告中的每个 `file:line` 引用都在写入后逐条用 `sed -n '<line>p'` 核对存在（2026-10-23 04:40 左右），不含推断的行号。
