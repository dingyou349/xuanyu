# 影子对拍第三轮（B8-11）—— ba2bcb5 后复跑：38 行矩阵

> 运行 2026-10-23T06:2x +08:00，HEAD=`ba2bcb5`，装置 `scripts/shadow-parity/run.mjs`（未改动），产物 `.artifacts/shadow-parity/report-b810.json` + `b810-matrix.md` + `run-b810b.stdout.log`（51 行）+ `b810-probe.json`。

## 0 结论

**38 条里 36 条可比且一致（35 CONSISTENT + 1 INTENTIONAL），2 条仍 UNCOMPARABLE；verdict 与 b89 那一轮逐行零变化。**
但这 2 条的**性质已经变了**：b89 轮候选侧是 `[]`（接线缺口 P1/P2），本轮候选侧返回**真实数据**（`/admin/users` 290B / 2 条，字段与 baseline 同名行逐字段相等）。仍不可比的原因只剩**数据基线量**：baseline 是持久库（32 用户 / 8 订单），候选是每进程空内存库（2 用户 / 0 订单）。
⇒ 任务预期的「38 条全可比」**未达成**，但缺口本身已闭合（§4 四条实测证据）；要真正点亮这 2 行的 CONSISTENT，得改装置判据而不是改实现（§5 F1）。

## 1 环境与可复跑命令

```powershell
# baseline：jar 03:23:07 > backend/src 最新 mtime 02:44:25 ⇒ 无需重建，直接起
& ./scripts/start-local.ps1 -SkipBuild -SkipCoreVerification     # 8088/19089/19099/5173
# 装置比的是 dist ⇒ 必须先构建（本轮 06:22:59）
pnpm --filter @horosa/cloud-node build
# 候选：真 key 取 .data/core-private.json，商品 id 取 baseline /products[0]
pwsh scripts/shadow-parity/start-candidate.ps1                   # 8091，pid 57572
node scripts/shadow-parity/run.mjs --assert-dist-fresh --candidate http://127.0.0.1:8091 \
  --out .artifacts/shadow-parity/report-b810.json                # RUN_EXIT=0
```

实测 stdout 首尾（`run-b810b.stdout.log`）：

```
[shadow-parity] dist 新鲜度: OK dist=2026-10-22T22:22:59.576Z srcNewest=2026-10-22T22:18:14.406Z
[shadow-parity] 契约 operation=38（x-contract.operations=38）样本=38 goldenKinds=4 head=ba2bcb5
[shadow-parity] core probe: baseline=OK candidate=OK decision=OK
... (38 行 Detail)
[shadow-parity] 矩阵 total=38 一致=35 未迁移=0 有意设计差=1 不可比=2 不一致=0 阻塞=0 错误=0 跳过=0 核心鉴权失败=0 exitCode=0
[shadow-parity] 角色守卫(USER×/admin/*) 5 条：一致 5，不一致 0
```

## 2 38 行矩阵（`b810-matrix.md`，由 report JSON 生成）

| # | operationId | method | path | verdict | baseline | candidate |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | getAdminOrders | GET | /api/v1/admin/orders | UNCOMPARABLE | 200 1.6KiB | 200 0.0KiB |
| 2 | postAdminOrdersByIdRefund | POST | /api/v1/admin/orders/{id}/refund | CONSISTENT | 404 0.0KiB | 404 0.0KiB |
| 3 | postAdminProducts | POST | /api/v1/admin/products | CONSISTENT | 400 0.1KiB | 400 0.1KiB |
| 4 | getAdminUsers | GET | /api/v1/admin/users | UNCOMPARABLE | 200 4.9KiB | 200 0.3KiB |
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

## 3 与 b89 逐行差异

- **verdict 变化：0 条**（脚本比对 `report-b89.json` vs `report-b810.json` 的 `(method,path)→verdict` 映射，`verdict_changes=[]`；两轮 summary 均为 35/1/2）。
- 唯一内容变化在候选侧字节：`GET /api/v1/admin/users` 候选 **2B → 290B**（从 `[]` 变成 2 条真实用户），其余 4 条 admin 行与 b89 逐字节相同（48B / 58B / 48B / 2B）。
- `distFreshness.fresh=true`（dist 22:22:59Z > src 22:18:14Z），本轮比的确是新产物（B8-10 的 ba2bcb5 装配）。

## 4 两条 UNCOMPARABLE 的归因（P1/P2 闭合的实测证据）

判据出处 `scripts/shadow-parity/run.mjs:769-777`：GET 集合端点两侧都 200 且都是 JSON 数组、**长度不同** ⇒ UNCOMPARABLE（不比元素）。

| 端点 | baseline | candidate | 归因 |
| --- | --- | --- | --- |
| GET /admin/users | 200 / 5,000B / **32 条** | 200 / 290B / **2 条** | 数据基线量：baseline 持久库累计 32 个账号；候选每进程内存库只有种子 ADMIN + 对拍 USER |
| GET /admin/orders | 200 / 1,673B / **8 条** | 200 / 2B / **0 条** | 候选内存库无订单（本轮对拍样本的下单请求两侧都 404，见矩阵 #28） |

接线缺口已闭合——四组直接证据（`.artifacts/shadow-parity/b810-probe.py` → `b810-probe.json`，在**另一个**候选实例上跑，避免污染矩阵）：

1. **P1 users 仓已接真实例**：候选 `/admin/users` 返回 2 条（`shadow-parity-user@horosa.local` USER / `admin@horosa.local` ADMIN，均 ACTIVE）；与 baseline 同名行逐字段比较 **`field_equal_on_common=true`**（email/displayName/role/status 全等），差异只在集合规模。
2. **P1 orders 仓已接真实例**：候选侧 `POST /api/v1/orders {productId:a897a8ea…}` → 200（订单 id `2d4ac87b-3f78-4080-8548-bf618cb37dfc`），紧接 `GET /api/v1/admin/orders` → **1 条**（同一 id、productName「开发演示会员」、status PENDING）。按 b89 的缺陷，这条列表会恒为 `[]`。
3. **P2 商品同表**：候选 `POST /api/v1/admin/products` → 200（id `bbfe21ab-6d78-44de-bb80-de75ad469682`），紧接公开 `GET /api/v1/products` → **2 条**（「开发演示会员」+「影子对拍接线验证商品」）。b89 缺陷下这张表是第二个实例，公开列表看不见。
4. **矩阵侧一致性未退化**：`GET /api/v1/products` 仍 CONSISTENT（两侧 201B），因为种子商品 id/name 取自 baseline `[0]`。

## 5 knownGaps 状态与 follow-up（本轮只跑不改）
- 装置内 `knownGaps`（`admin-store-unwired` P1、`products-store-per-runtime` P2）已被 ba2bcb5 修复，报告里**仍是旧条目** ⇒ **F2**：清退这两条，避免下轮读报告的人误判。
- **F1（要点亮这 2 行的 CONSISTENT）**：给集合端点换判据——按 `id`（用户按 `email`）求两侧交集，比对公共元素逐字段、并把「仅一侧存在」的条数作为 `DATA_DIFF` 计数写进报告，而不是一见到长度不等就整行 UNCOMPARABLE。这是装置改动，不是实现改动，本轮按「只跑不改代码」未做。

## 6 收尾实测

```
$ & ./scripts/stop-local.ps1   →  Stopped core-python / core-java / api / web
$ Stop-Process -Id 57572       →  候选已停
.data/owned-processes.json     →  {"processes": [], "workspace": "..."}
Get-NetTCPConnection -LocalPort 8088,8090,8091,19089,19099,5173 → NO_LISTEN
```

（仍存活的 `java 47072`/`python 36220` 是 HorosaDesktop 用户自己的运行时、`node 44828` 是 dsh 服务，均非本任务所起；`node 41008/58276` 起于 06:25:39，属他人进程，未处理。）

## 7 诚实边界

- `POST /api/v1/predict/native` 两侧同 `502 CORE_INVALID_RESPONSE`（84B 同体）是**样本自身非法**造成的弱一致，不代表该端点语义已被对拍覆盖。
- `POST /api/v1/charts/calculate` 1,633.8KiB 两侧语义 deep-equal，原始字节差只在 `calculatedAt` 小数位（属 `VOLATILE_KEYS` 归一化范围）。
- baseline `/admin/users` 的 32 条、`/admin/orders` 的 8 条里含其它测试产生的账号/订单，**集合内容不可复现**；本轮 `b810-probe` 的写操作只落在候选内存，候选随后被重启，矩阵数据不被污染。
- 矩阵只覆盖契约内 38 个 operation；非契约探针（GET /api/v1/version、GET /healthz）不在本表。
