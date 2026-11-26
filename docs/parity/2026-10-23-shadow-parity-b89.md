# B8-9 后全量影子对拍（38/38）：装置伪影归零与真实差异定案

- 任务：task-66（B8-9 修复后重跑全量影子对拍，装置伪影必须归零，结果要能当对齐证据）
- 基线提交：本任务运行期间 HEAD 由 `728239f` 前进到 `d3a1ac8`（他人提交）；两次独立运行结论完全相同，报告里 `head` 记的是第二次的 `d3a1ac8`。候选侧构建 `backend/cloud-node/dist/main.js` mtime 2026-10-22T22:03:44.344Z > 源码最新 2026-10-22T21:59:54.085Z（`--assert-dist-fresh` 实测 OK）
- 报告数据：`.artifacts/shadow-parity/report-b89.json`（38 行，含逐行 diff/证据/身份/探针）
- 结论一句话：**38 行 MISMATCH=0，exit code=0**；上一轮 13 条 C-A 伪影与 2 条 C-C 502 全部归零，5 条 C-B 403 全部转成真比较（3 一致 + 2 条数据面不可比），残留 2 条不可比已定位到候选管理台 store 未接线这一 P1 缺口。

## 0. 与上一轮的五类归因对照

| 类 | 上一轮（`docs/parity/2026-10-23-shadow-parity-merged.md` §5） | 本轮 | 处置 |
| --- | --- | --- | --- |
| C-A logout 吊销导致 13 条 401 | 13 条 MISMATCH | **0** | 装置修复：两侧各自一次性 logout token（`scripts/shadow-parity/run.mjs:749-750`） |
| C-B 管理台 403（候选无 ADMIN） | 5 条 MISMATCH | **3 一致 + 2 不可比** | 候选侧种子 ADMIN（`backend/cloud-node/src/testing/shadowSeed.ts`）+ 角色守卫探针 5/5 一致 |
| C-C coreProxy 502 | 2 条 MISMATCH（charts/calculate、predict/pd） | **0**（两条均 200 且语义一致） | B8-9（commit `e35af7f`）已修，本轮只做验证 |
| C-D login 令牌实现差 | 1 条 MISMATCH | **1 条 INTENTIONAL**（不计失败） | 显式分类，理由见 §5 |
| C-E products 空表 | 1 条 MISMATCH | **0**（两侧 201B 逐字节同构） | 候选侧商品种子 id 取自 baseline，见 §2.3 |

## 1. 装置侧改了什么（4 项，全部为「可测性」，线上默认行为不变）

| # | 改动 | 位置 | 解决的问题 |
| --- | --- | --- | --- |
| 1 | 双侧各自申请一次性 logout token | `scripts/shadow-parity/run.mjs:683-689`、`:749-750` | 旧版只给 baseline 换 token，candidate 行 13 logout 后主 session 被吊销（`backend/cloud-node/src/auth/service.ts:262-263` revoke → `:162-174` 后续 401），造成 13 条假不一致 |
| 2 | 双侧现造 USER 身份 + /me 证据 | run.mjs `ensureUser/meEvidence`、登录段 `:690-740` | 让 /admin/* 的 403 是「角色语义」而不是「候选没有管理员」；报告里能证明两侧比的是同一个 ADMIN、同一个 USER |
| 3 | 候选侧 ADMIN/商品种子（env 门控） | `backend/cloud-node/src/testing/shadowSeed.ts:54`/`:80`；挂载点 `backend/cloud-node/src/auth/runtime.ts:58`、`backend/cloud-node/src/orders/runtime.ts:78` | 不设 `HOROSA_SHADOW_*` 时直接 return（`shadowSeed.ts:20`），线上默认零变化；只有对拍脚本回灌环境变量才生效 |
| 4 | 构建新鲜度断言 + 复用 preflight 核心探活 | run.mjs `:543-556`（`--assert-dist-fresh`）、coreProbe 块 | 杜绝「dist 落后 src 造成的假差异」；coreProbe 解决 `/health` 只读 env 字符串、测不出密钥错误的坑（B8-9 事故形态） |

分类口径新增两条（写进报告 `normalization`）：

- `INTENTIONAL`：仅当 `POST /auth/login` 的差异**全部**落在 `accessToken`/`refreshToken` 上（run.mjs `:782-786`）；字段集合、长度、其它键仍严格比较，避免吞真差异。
- `UNCOMPARABLE`：GET 集合端点两侧都 200 且都返回数组，长度不同（run.mjs `:769-777`）。判据是「集合长度不是契约」，理由逐行写进 `row.uncomparable`。

## 2. 可复跑命令（本轮真实执行顺序）

```powershell
# 1) baseline（Spring BFF + 私有核心）：必须 pwsh 7，Windows PowerShell 5.1 会在 scripts/start-local.ps1:78/:82 的 ?. 语法报 ParserError
& ./scripts/start-local.ps1 -SkipBuild -SkipCoreVerification
# 2) 候选构建（dist 必须新于 src，否则 --assert-dist-fresh 会 exit 2）
pnpm --filter @horosa/cloud-node build
# 3) 起候选（8191，见 scripts/shadow-parity/start-candidate.ps1）
pwsh -NoProfile -File scripts/shadow-parity/start-candidate.ps1 -Port 8191
# 4) 对拍
node scripts/shadow-parity/run.mjs --assert-dist-fresh --candidate http://127.0.0.1:8191 --out .artifacts/shadow-parity/report-b89.json
```

候选启动必须的环境变量（`start-candidate.ps1` 已封装，关键是第 4 行）：

```
PORT=8191  HOROSA_JWT_SECRET=<≥32 字节>  HOROSA_BCRYPT_COST=4
HOROSA_CORE_URL=http://127.0.0.1:19099
HOROSA_CORE_SIGNATURE_KEY=<.data/core-private.json 的真实 signatureKey>   # B8-9 事故根因就是这里用了占位符
HOROSA_CORE_VERSION=90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30
HOROSA_SHADOW_ADMIN_EMAIL/PASSWORD=<.data/admin-access.json>
HOROSA_SHADOW_PRODUCT_ID=<baseline GET /api/v1/products 的 [0].id>
```

真实 stdout（节选，完整版 `.artifacts/shadow-parity/run-b89.stdout.log`）：

```
[shadow-parity] dist 新鲜度: OK dist=2026-10-22T22:03:44.344Z srcNewest=2026-10-22T21:59:54.085Z
[shadow-parity] 契约 operation=38（x-contract.operations=38）样本=38 goldenKinds=4 head=728239f
[shadow-parity] baseline health: 200
[shadow-parity] candidate health: 200
[shadow-parity] core probe: baseline=OK candidate=OK decision=OK
[shadow-parity] USER 身份: baseline register=409/EMAIL_EXISTS login=OK | candidate register=409/EMAIL_EXISTS login=OK
[shadow-parity] 身份证据: admin role baseline=ADMIN candidate=ADMIN | user role baseline=USER candidate=USER
[shadow-parity] 角色守卫探针(USER token × /admin/*): 5 条，一致 5，不一致 0
[shadow-parity] 矩阵 total=38 一致=35 未迁移=0 有意设计差=1 不可比=2 不一致=0 阻塞=0 错误=0 跳过=0 核心鉴权失败=0 exitCode=0
[shadow-parity] 报告: .artifacts/shadow-parity/report-b89.json
```

进程退出码实测：`RUN_EXIT=0`（`--assert-dist-fresh` + 候选可达 + 无 MISMATCH/ERROR）。

**可复现性**：末版装置连跑两次（候选重启一次、间隔数分钟），两次 summary 完全相同（35/0/1/2/0，exit 0），逐行 verdict 无一条翻转；第二次的完整 stdout 落在 `.artifacts/shadow-parity/run-b89.stdout.log`（51 行），报告 JSON 也被第二次覆盖（`head=d3a1ac8`）。

## 3. 38 行矩阵（由 `.artifacts/shadow-parity/report-b89.json` 生成，非手抄）

生成脚本：`.artifacts/shadow-parity/gen-matrix.py` → `.artifacts/shadow-parity/b89-matrix.md`。

| # | operationId | method | path | verdict | baseline | candidate |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | getAdminOrders | GET | /api/v1/admin/orders | UNCOMPARABLE | 200 1.6KiB | 200 0.0KiB |
| 2 | postAdminOrdersByIdRefund | POST | /api/v1/admin/orders/{id}/refund | CONSISTENT | 404 0.0KiB | 404 0.0KiB |
| 3 | postAdminProducts | POST | /api/v1/admin/products | CONSISTENT | 400 0.1KiB | 400 0.1KiB |
| 4 | getAdminUsers | GET | /api/v1/admin/users | UNCOMPARABLE | 200 4.9KiB | 200 0.0KiB |
| 5 | patchAdminUsersById | PATCH | /api/v1/admin/users/{id} | CONSISTENT | 404 0.0KiB | 404 0.0KiB |
| 6 | getAiAnalyses | GET | /api/v1/ai/analyses | CONSISTENT | 200 0.0KiB | 200 0.0KiB |
| 7 | postAiAnalyses | POST | /api/v1/ai/analyses | CONSISTENT | 400 0.1KiB | 400 0.1KiB |
| 8 | deleteAiAnalysesById | DELETE | /api/v1/ai/analyses/{id} | CONSISTENT | 404 0.0KiB | 404 0.0KiB |
| 9 | getAiAnalysesById | GET | /api/v1/ai/analyses/{id} | CONSISTENT | 404 0.0KiB | 404 0.0KiB |
| 10 | postAiPreview | POST | /api/v1/ai/preview | CONSISTENT | 400 0.1KiB | 400 0.1KiB |
| 11 | getAiStatus | GET | /api/v1/ai/status | CONSISTENT | 200 0.0KiB | 200 0.0KiB |
| 12 | postAuthLogin | POST | /api/v1/auth/login | INTENTIONAL | 200 0.3KiB | 200 0.9KiB |
| 13 | postAuthLogout | POST | /api/v1/auth/logout | CONSISTENT | 200 0.0KiB | 200 0.0KiB |
| 14 | postAuthRefresh | POST | /api/v1/auth/refresh | CONSISTENT | 401 0.1KiB | 401 0.1KiB |
| 15 | postAuthRegister | POST | /api/v1/auth/register | CONSISTENT | 400 0.1KiB | 400 0.1KiB |
| 16 | getCharts | GET | /api/v1/charts | CONSISTENT | 200 0.0KiB | 200 0.0KiB |
| 17 | postCharts | POST | /api/v1/charts | CONSISTENT | 400 0.1KiB | 400 0.1KiB |
| 18 | deleteChartsById | DELETE | /api/v1/charts/{id} | CONSISTENT | 404 0.0KiB | 404 0.0KiB |
| 19 | getChartsById | GET | /api/v1/charts/{id} | CONSISTENT | 404 0.0KiB | 404 0.0KiB |
| 20 | patchChartsById | PATCH | /api/v1/charts/{id} | CONSISTENT | 404 0.0KiB | 404 0.0KiB |
| 21 | postChartsCalculate | POST | /api/v1/charts/calculate | CONSISTENT | 200 1633.8KiB | 200 1633.8KiB |
| 22 | getChartsSummaries | GET | /api/v1/charts/summaries | CONSISTENT | 200 0.0KiB | 200 0.0KiB |
| 23 | getHealth | GET | /api/v1/health | CONSISTENT | 200 0.1KiB | 200 0.1KiB |
| 24 | getMe | GET | /api/v1/me | CONSISTENT | 200 0.1KiB | 200 0.1KiB |
| 25 | getMeEntitlements | GET | /api/v1/me/entitlements | CONSISTENT | 200 0.0KiB | 200 0.0KiB |
| 26 | getModules | GET | /api/v1/modules | CONSISTENT | 200 14.8KiB | 200 14.8KiB |
| 27 | getOrders | GET | /api/v1/orders | CONSISTENT | 200 0.0KiB | 200 0.0KiB |
| 28 | postOrders | POST | /api/v1/orders | CONSISTENT | 404 0.0KiB | 404 0.0KiB |
| 29 | getOrdersById | GET | /api/v1/orders/{id} | CONSISTENT | 404 0.0KiB | 404 0.0KiB |
| 30 | postOrdersByIdPay | POST | /api/v1/orders/{id}/pay | CONSISTENT | 404 0.0KiB | 404 0.0KiB |
| 31 | postOrdersByIdSync | POST | /api/v1/orders/{id}/sync | CONSISTENT | 404 0.0KiB | 404 0.0KiB |
| 32 | postPaymentsAlipayNotify | POST | /api/v1/payments/alipay/notify | CONSISTENT | 503 0.1KiB | 503 0.1KiB |
| 33 | postPaymentsWechatNotify | POST | /api/v1/payments/wechat/notify | CONSISTENT | 503 0.1KiB | 503 0.1KiB |
| 34 | getPcSourceRelease | GET | /api/v1/pc-source/release | CONSISTENT | 503 0.3KiB | 503 0.3KiB |
| 35 | postPcOperations | POST | /api/v1/pc/operations | CONSISTENT | 400 0.1KiB | 400 0.1KiB |
| 36 | postPredictNative | POST | /api/v1/predict/native | CONSISTENT | 502 0.1KiB | 502 0.1KiB |
| 37 | postPredictPd | POST | /api/v1/predict/pd | CONSISTENT | 200 49.7KiB | 200 49.7KiB |
| 38 | getProducts | GET | /api/v1/products | CONSISTENT | 200 0.2KiB | 200 0.2KiB |

## 4. 身份与角色证据（C-B 归零的依据）

| 维度 | baseline（Spring 8088） | candidate（cloud-node 8191） | 证据 |
| --- | --- | --- | --- |
| ADMIN /me | `admin@horosa.local` / 管理员 / **ADMIN** / ACTIVE | 同名同显示名 / **ADMIN** / ACTIVE | `report.identities.admin` |
| USER /me | `shadow-parity-user@horosa.local` / 影子对拍用户 / **USER** / ACTIVE | 同左 | `report.identities.user` |
| USER 注册 | 409 EMAIL_EXISTS（第二次起幂等） | 409 EMAIL_EXISTS | `report.identities.user.register` |
| USER 打 5 条 /admin/* | 403 FORBIDDEN ×5 | 403 FORBIDDEN ×5 | `report.roleGuardProbe`（5/5 CONSISTENT） |

结论：C-B 的 5 条不再是「候选缺管理员」，而是两侧都用 ADMIN 真打、并用 USER 验证了 403 守卫（`backend/cloud-node/src/auth/principal.ts:29-30` vs `backend/src/main/java/com/horosa/mobile/AccountService.java:140-144`）。

## 5. 残留 2 条 UNCOMPARABLE：为什么不可比，以及它暴露的真缺口

| # | 端点 | baseline | candidate | 结论 |
| --- | --- | --- | --- | --- |
| 1 | GET /api/v1/admin/orders | 200 / 1,673B / 8 条 | 200 / 2B / `[]` | 数据基线不可比 |
| 4 | GET /api/v1/admin/users | 200 / 5,000B / 32 条 | 200 / 2B / `[]` | 数据基线不可比 |

不可比理由：baseline 是持久库（累积 32 个账号、8 张订单，含历次测试数据），候选是**每进程空的内存库**（`backend/cloud-node/src/auth/runtime.ts:54-55`）；即使把种子做到 1:1，两侧存量历史也不可能相同，集合长度与内容对契约无意义。

**但同一现象暴露一个真实缺口（不是装置伪影）**：候选管理台用的是独立空仓，根本没接 auth/orders 的仓储——

- `backend/cloud-node/src/app.ts:154`：`createAdminHandlers({ resolvePrincipal })` 只注入鉴权，未注入 `stores`
- `backend/cloud-node/src/routes/admin.ts:233`：`options.stores ?? createMemoryAdminStores()` 回落到全新空实例
- `backend/cloud-node/src/routes/admin.ts:245`/`:275`：`listAll()` 因此恒为 `[]`
- 旁证：候选侧此刻内存里有 2 个账号（种子的 ADMIN + 现造的 USER），而 GET /admin/users 仍是 `[]`

该缺口与本轮另外一条 P2 已写入 `report.knownGaps`（对拍工具自动落盘，见下一节）。

## 6. knownGaps（报告自动落盘，供后续批次跟踪）

| id | 级别 | 证据 | 影响 |
| --- | --- | --- | --- |
| `admin-store-unwired` | P1 | app.ts:154 / routes/admin.ts:233 / :245 / :275 | 管理台集合端点只能比状态码，内容永远不可比；接线需 B8-4/PG 适配器把 auth/orders 仓储注入管理台 |
| `products-store-per-runtime` | P2 | routes/admin.ts:160 内部再 new 一份 orderStores | POST /admin/products 写入的商品不会出现在 GET /api/v1/products（本轮样本是空体 400，未暴露） |

## 7. 有意设计差（INTENTIONAL，1 条）

| 端点 | baseline | candidate | 判据 |
| --- | --- | --- | --- |
| POST /api/v1/auth/login | 200 / 279B（opaque access/refresh） | 200 / 960B（JWT） | 差异仅落在 `accessToken`/`refreshToken`（run.mjs 逐条 diff 校验通过），其余键一致；B8-3a 有意设计差，不计失败 |

## 8. 诚实边界（这些不是「已验证」，是「已知不覆盖」）

1. **样本语义面窄**：38 条里真数据只有 4 条（charts/calculate 用金标 bazi b01 请求、predict/pd 真参数、predict/native 真参数、products 种子），其余多为 `safe-invalid`（假 UUID / 空体 / 缺字段），用于测「拒绝面一致」；写路径未覆盖真实落库（本轮纪律：不引入会污染 baseline 持久库的写样本）。
2. **predict/native 两侧同 502**：`POST /api/v1/predict/native` baseline 与 candidate 都返回 502 `CORE_INVALID_RESPONSE`（84B 同体）——这是**样本自身参数非法**造成的「一致」，属弱证据，不能当成该端点已对齐；已在 §3 行 36 保留原始证据。
3. **charts/calculate 不是逐字节相同**：baseline 1,672,998B vs candidate 1,672,992B，SHA 不同（`fb6d439f…` vs `0cd2b367…`），但**语义 deep-equal**（diff 为空）。逐字节定位（`.artifacts/shadow-parity/diff-calculate.py`）显示唯一差异是末字段 `calculatedAt` 的小数位数：baseline `…44.767922200Z`（9 位）vs candidate `…44.886Z`（3 位），偏移 1,672,986 字节处。该字段属 `VOLATILE_KEYS` 归一化范围，不影响对拍结论；若将来要求逐字节，需候选侧补到 9 位小数。
4. **baseline 侧数据是会变的历史**：管理员 /admin/users 的 32 条、/admin/orders 的 8 条随其它测试增删，任何「集合内容断言」都不可复现，这也是 §5 判 UNCOMPARABLE 的根本原因。
5. **INTENTIONAL/UNCOMPARABLE 是分类不是免罪**：两条都带证据字段（`row.reason`、`row.uncomparable`、knownGaps），如果有人把真差异误判进这两类，报告里仍能看到原始 body 摘要。

## 9. 装置自检（lead 要求：合并后自己跑）

```
$ node --test "scripts/shadow-parity/*.test.mjs"   →  tests 16 / pass 16 / fail 0（137ms）
$ node scripts/shadow-parity/run.mjs --dry-run     →  DRY_EXIT=0（未联网，38 行全部 DRY 打印）
```

preflight 探活块（contract 的 task-65）原样保留并复用：本轮实测 `core probe: baseline=OK candidate=OK decision=OK` ⇒ `summary.CORE_AUTH=0`。

## 10. 本轮改动清单（未 commit）

| 文件 | 类型 | 说明 |
| --- | --- | --- |
| `scripts/shadow-parity/run.mjs` | M | 双侧一次性 logout token、双侧 USER 身份 + /me 证据、roleGuardProbe、`--assert-dist-fresh`、INTENTIONAL/UNCOMPARABLE 分类、knownGaps、`report.exitCode` |
| `scripts/shadow-parity/start-candidate.ps1` | 新增 | 从 `.data/core-private.json` 取真实 signatureKey、从 baseline 取商品 id、起候选并等 health |
| `backend/cloud-node/src/testing/shadowSeed.ts` | 新增 | env 门控的 ADMIN/商品种子（默认不生效） |
| `backend/cloud-node/src/auth/runtime.ts` | M | 挂 `seedShadowAdmin`（`:58`） |
| `backend/cloud-node/src/orders/runtime.ts` | M | 挂 `seedShadowProduct`（`:78`） |
| `.artifacts/shadow-parity/report-b89.json` 等 | 新增 | 报告 / 矩阵 / 对照脚本产物（`.artifacts` 被 `.gitignore` 忽略） |

未改：业务语义（种子默认关、handler 逻辑零改动）、金标、`docs/contract/`；未 `git add`/`commit`。

## 11. 收尾进程证据（本轮实测）

```
KILL 8191 pid=30572          # 我自己起的候选，已停
8088  LISTEN pid=1068   java    start=10/23/2026 05:49:54   # baseline，非我启动（他人 05:49 已起，保留）
8091  FREE
8191  FREE
19089 LISTEN pid=65544  python  start=10/23/2026 05:49:47   # 私有核心，非我启动
19099 LISTEN pid=68548  java    start=10/23/2026 05:49:47   # core-java，非我启动
5173  LISTEN pid=18252  node    start=10/23/2026 05:50:09   # vite，非我启动
```

诚实说明：baseline 四件套不是本轮启动的（我复用了 05:49 已在跑的实例），因此没有替他人 `stop-local`；我起的候选 8191 已显式 kill 并复查为 FREE，8091 亦无残留（上一轮的他人 node 已退出）。
