# B8 影子对拍：装置、首跑矩阵与门禁（2026-10-23）

## 1. 一句话结论

影子对拍装置已落地并实测可用：scripts/shadow-parity/run.mjs 读 docs/contract/openapi.v1.json 的 **38 个 operation**，
用同一份样本分别打 baseline（Spring BFF :8088）与 candidate（Node BFF :8091），产出机器可读矩阵 + 退出码。
**快照 B（重建 candidate dist 后）实测：38 条 → 一致 3 / 未迁移 35 / 不一致 0 / 阻塞 0 / 错误 0，exit 0。**

但"一致 3"的业务含金量很低：GET /api/v1/health 是真对齐；POST /payments/alipay|wechat/notify
是两侧**都未配置商户**时返回同一份 503 PAYMENT_NOT_CONFIGURED（body 为 {"code":"PAYMENT_NOT_CONFIGURED","message":"商户支付未配置"}，67B）——
即"一致在错误分支上"。真正的高保真样本只有 1 条（POST /charts/calculate，bazi 金标 1.67MB / 95ms），落在未迁移列。

## 2. 装置设计（3 个文件）

| 文件 | 行数 | 职责 | 关键实现 |
| --- | --- | --- | --- |
| scripts/shadow-parity/run.mjs | 466 | 装置本体：契约→样本→双打→归一化→比较→报告→退出码 | 契约加载 :82 loadSpec()；HTTP :103 req()；归一化 :138 sanitize() :159 numEq() :165 deepDiff()；分类 :207 classify()；SKIPPED/ABORT 分支 :373-386；主循环 :406-449；报告 :262-294；退出码 :464 |
| scripts/shadow-parity/samples.mjs | 175 | 38 个 operation 的请求样本（纯数据，零网络） | :23-47 readGoldens()；:48-62 readCreds()；:63 buildSamples()；一一对应断言 :162-168（缺/多、method、path 不符即 throw） |
| scripts/shadow-parity/README.md | 97 | 前置/用法/退出码/分类/归一化/样本来源/产物 | 维护口径以 README 为准 |

设计要点（run.mjs:1-16 顶部注释同步声明）：不引入第三方依赖（Node >= 18 原生 fetch）；报告是唯一事实源（stdout 只做人类可读流水）；
--json 输出机读摘要（:457-462）。

## 3. 归一化 / 分类 / 退出码

| 维度 | 规则 | 证据 |
| --- | --- | --- |
| 对象 | 键集合相等、顺序无关；数组顺序敏感 | run.mjs:165 deepDiff() |
| 数值 | f64 比较，abs<=1e-9 或 rel<=1e-9 | run.mjs:159 numEq() |
| 时间 | ISO-8601 字符串 → <time>；volatile 键整值 → <time> | run.mjs:30-33 VOLATILE_KEYS、:138 sanitize() |
| content-type | 去掉 ; charset=... 后严格比较（problem+json 不等于 json） | run.mjs:197 mediaType()、:215 |
| coreVersion/version | **不**归一化（候选侧核心未对齐的差异必须暴露） | run.mjs:318-326 回显 normalization |
| 未迁移判定 | candidate 501 且 code=NOT_IMPLEMENTED → NOT_MIGRATED（不算不一致） | run.mjs:201-210 |

六类 verdict（run.mjs:207-226 + :361-386）：CONSISTENT / NOT_MIGRATED / MISMATCH / BLOCKED_AUTH / ERROR / SKIPPED。
退出码：0 全一致或全未迁移，或 baseline 不可达（全量 SKIPPED），或 --dry-run；1 存在 MISMATCH/ERROR；
2 契约/样本致命、--only 未知、**candidate 不可达但 baseline 在跑**。

## 4. 前置与可复制命令

前置：legacy 栈由 scripts/start-local.ps1 -SkipBuild -SkipCoreVerification 拉起（python :19089 / java :19099 / Spring :8088，
进程记录在 .data/owned-processes.json）；candidate 必须**先构建再启动**（否则测的是旧 dist，见 §6）。

    # 1) legacy 栈（在 pwsh 里跑；ops_bash 是 git-bash，没有 pwsh）
    pwsh -NoProfile -File scripts/start-local.ps1 -SkipBuild -SkipCoreVerification

    # 2) candidate：先构建，再带核心环境变量启动（与 baseline 的 /health 才可比）
    pnpm --filter @horosa/cloud-node build
    $env:PORT="8091"
    $env:HOROSA_CORE_VERSION="90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30"
    $env:HOROSA_CORE_URL="http://127.0.0.1:19099"
    # 核心签名 key 必须从 .data/core-private.json 读真实值（scripts/prepare-local-config.py 生成），不要手写占位符：
    # 占位符会让核心返回 500 {ResultCode:9999,Result:"signature.error"}，候选再包成 502 CORE_INVALID_RESPONSE，
    # 而候选 /health 仍报 coreConfigured=true（只读 env 字符串）⇒ 极易误判成「核心不可达」（B8-9 实测踩过）。
    $env:HOROSA_CORE_SIGNATURE_KEY=(Get-Content .data/core-private.json -Raw | ConvertFrom-Json).signatureKey
    node backend/cloud-node/dist/main.js

    # 3) 对拍（默认 8088 vs 8091）
    node scripts/shadow-parity/run.mjs --out .artifacts/shadow-parity/report.json

    # 4) 收尾（必须，不留进程）
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/stop-local.ps1

调试变体：--only postChartsCalculate（单端点）、--dry-run（不联网，exit 0）、--baseline/--candidate <url>、--timeout <ms>、--json。
默认 URL 也可用环境变量 HOROSA_BASELINE_URL / HOROSA_CANDIDATE_URL（run.mjs:65-66）。

## 5. 首跑矩阵（快照 B，candidate dist 重建后）

来源：.artifacts/shadow-parity/report-rebuild.json（head=8a6a1a1，startedAt=2026-10-22T18:06:12Z，耗时 2.9s；
auth.baselineToken=true、auth.candidateToken=false，凭证来自 .data/admin-access.json）。
汇总：**total 38 / 一致 3 / 未迁移 35 / 不一致 0 / 阻塞 0 / 错误 0 / 跳过 0**；样本来源 minimal 31 / safe-invalid 5 / dev-cred 1 / golden 1。

| 判定 | 端点 | baseline（status/bytes） | candidate（status/bytes） |
| --- | --- | --- | --- |
| -- NOT_MIGRATED | GET /api/v1/admin/orders | 200/1673B | 501/83B |
| -- NOT_MIGRATED | POST /api/v1/admin/orders/{id}/refund | 404/48B | 501/96B |
| -- NOT_MIGRATED | POST /api/v1/admin/products | 400/58B | 501/86B |
| -- NOT_MIGRATED | GET /api/v1/admin/users | 200/4845B | 501/82B |
| -- NOT_MIGRATED | PATCH /api/v1/admin/users/{id} | 404/48B | 501/89B |
| -- NOT_MIGRATED | GET /api/v1/ai/analyses | 200/2B | 501/82B |
| -- NOT_MIGRATED | POST /api/v1/ai/analyses | 400/58B | 501/83B |
| -- NOT_MIGRATED | DELETE /api/v1/ai/analyses/{id} | 404/48B | 501/90B |
| -- NOT_MIGRATED | GET /api/v1/ai/analyses/{id} | 404/48B | 501/87B |
| -- NOT_MIGRATED | POST /api/v1/ai/preview | 400/58B | 501/82B |
| -- NOT_MIGRATED | GET /api/v1/ai/status | 200/20B | 501/80B |
| -- NOT_MIGRATED | POST /api/v1/auth/login | 200/279B | 501/82B |
| -- NOT_MIGRATED | POST /api/v1/auth/logout | 200/11B | 501/83B |
| -- NOT_MIGRATED | POST /api/v1/auth/refresh | 401/69B | 501/84B |
| -- NOT_MIGRATED | POST /api/v1/auth/register | 400/58B | 501/85B |
| -- NOT_MIGRATED | GET /api/v1/charts | 200/2B | 501/77B |
| -- NOT_MIGRATED | POST /api/v1/charts | 400/58B | 501/78B |
| -- NOT_MIGRATED | DELETE /api/v1/charts/{id} | 404/48B | 501/85B |
| -- NOT_MIGRATED | GET /api/v1/charts/{id} | 404/48B | 501/82B |
| -- NOT_MIGRATED | PATCH /api/v1/charts/{id} | 404/48B | 501/84B |
| -- NOT_MIGRATED | POST /api/v1/charts/calculate | 200/1672998B | 501/88B |
| -- NOT_MIGRATED | GET /api/v1/charts/summaries | 200/2B | 501/87B |
| OK CONSISTENT | GET /api/v1/health | 200/136B | 200/136B |
| -- NOT_MIGRATED | GET /api/v1/me | 200/133B | 501/73B |
| -- NOT_MIGRATED | GET /api/v1/me/entitlements | 200/2B | 501/86B |
| -- NOT_MIGRATED | GET /api/v1/modules | 200/15202B | 501/78B |
| -- NOT_MIGRATED | GET /api/v1/orders | 200/2B | 501/77B |
| -- NOT_MIGRATED | POST /api/v1/orders | 404/48B | 501/78B |
| -- NOT_MIGRATED | GET /api/v1/orders/{id} | 404/48B | 501/82B |
| -- NOT_MIGRATED | POST /api/v1/orders/{id}/pay | 404/48B | 501/87B |
| -- NOT_MIGRATED | POST /api/v1/orders/{id}/sync | 404/48B | 501/88B |
| OK CONSISTENT | POST /api/v1/payments/alipay/notify | 503/67B | 503/67B |
| OK CONSISTENT | POST /api/v1/payments/wechat/notify | 503/67B | 503/67B |
| -- NOT_MIGRATED | GET /api/v1/pc-source/release | 503/275B | 501/88B |
| -- NOT_MIGRATED | POST /api/v1/pc/operations | 400/58B | 501/85B |
| -- NOT_MIGRATED | POST /api/v1/predict/native | 502/84B | 501/86B |
| -- NOT_MIGRATED | POST /api/v1/predict/pd | 200/50842B | 501/82B |
| -- NOT_MIGRATED | GET /api/v1/products | 200/201B | 501/79B |

读法：
- 35 条 NOT_MIGRATED 全是 candidate 的 501 {"code":"NOT_IMPLEMENTED","message":"... not migrated (B8-x)"}（如 postChartsCalculate 501/88B、getModules 501/78B），
  符合"B8 迁移期只实现了 health"的现状，**不算回归**。
- baseline 侧的真值形状值得记录：GET /modules 200/15202B、POST /charts/calculate 200/1672998B（95ms）、POST /predict/pd 200/50842B、
  POST /predict/native 502/84B（CORE_INVALID_RESPONSE，本机核心拒绝）、GET /pc-source/release 503/275B（PC_SOURCE_NOT_CONFIGURED）。
- 3 条 CONSISTENT：health（两侧 200/136B，coreVersion=90269b7e…、coreConfigured=true 完全一致）+ 两条支付回调的"未配置"分支（两侧 503/67B）——
  后者是**低价值一致**（装置只在 evidence 里体现，未单独标记）。

## 6. 快照 A：dist 陈旧导致的假 MISMATCH 与修复证据

首次跑（.artifacts/shadow-parity/report.json，startedAt=2026-10-22T18:05:11Z，head 同为 8a6a1a1）：
**一致 1 / 未迁移 36 / 不一致 1 / exit 1**。唯一不一致是 POST /api/v1/payments/alipay/notify：
baseline 503 application/json 67B vs candidate 415 application/json 67B。

根因已单独核实，**不是业务差异**：candidate 的 dist 落后于 src——dist 最新 mtime 为 2026/10/23 2:02:31，
而 backend/cloud-node/src/paymentBody.ts 为 2:04:36、app.ts 2:04:22、contract.ts 2:03:51、handlers.ts 2:03:24（其他成员正在并发落地 B8-2a）。
旧 dist 没有注册 application/x-www-form-urlencoded 解析器，Fastify 直接 415；新源码 src/paymentBody.ts:26 声明该 content-type、
:41 scope.addContentTypeParser(contentType, { parseAs: "buffer" }, ...)，handlers.ts:49/64/77 已按 OrderController.java:88-99 的
getParameterMap()（query+urlencoded 合并）语义处理。

重敲证据：pnpm --filter @horosa/cloud-node build（tsc -p tsconfig.json，BUILD_EXIT=0）→ 重启 candidate → 重跑，
同一端点变为 CONSISTENT（两侧 503/67B），矩阵从 1/36/1 变为 3/35/0、退出码 1→0。
**教训（写进操作规程）：对拍前必须构建 candidate，装置比的是产物而不是源码。**

## 7. 门禁自检（4 组实测，全部可复现）

| 场景 | 命令 | 实测 stdout 尾部 | exit |
| --- | --- | --- | --- |
| 不联网 | node scripts/shadow-parity/run.mjs --dry-run | SKIPPED (--dry-run：未联网，无对拍结论)；逐条打印 DRY METHOD /path auth=… prov=… | 0 |
| 无栈（两侧都没起） | node scripts/shadow-parity/run.mjs --out .artifacts/shadow-parity/report-nostack.json | baseline health: ERR fetch failed / SKIPPED (baseline 未启动，未产生任何对拍结论) | 0 |
| baseline 在跑、candidate 不可达 | node scripts/shadow-parity/run.mjs --candidate http://127.0.0.1:18091 --out .../report-unreachable.json | candidate health: ERR fetch failed；stderr ABORT candidate 不可达：请先启动 node backend/cloud-node/dist/main.js | 2 |
| 有真实差异（快照 A） | 见 §6 | 矩阵 total=38 一致=1 未迁移=36 不一致=1 … | 1 |

即"无栈不假绿、缺半数不假绿、有差异必红"。报告写盘同样覆盖 SKIPPED 场景（report-nostack.json 里 38 行全为 SKIPPED + reason）。

## 8. 装置能证明什么 / 不能证明什么（诚实边界）

**能证明**：契约 38 个 operation 是否都存在、candidate 是否返回 501 桩、已迁移端点的 status/content-type/响应体语义是否与 baseline 一致；
--only 可把任意一条做成单点门禁。

**不能证明（会给出假绿的地方）**：
1. **样本真值不是契约真值**：docs/contract/openapi.v1.json 所有 op 无 requestBody schema（bodySchema: opaque），
   minimal 样本是按 Spring 实现字段白名单手写的（如 samples.mjs:112-114 带 id 写端点用不存在的 FAKE_ID），真实客户端流量里的边界参数未覆盖。
2. **写端点被刻意限定在 4xx**：POST /charts、POST /auth/register、POST /pc/operations、PATCH /charts/{id}、POST /admin/products 用 safe-invalid 空体
   （samples.mjs:79、:101/112/141/147），保证不落库——代价是**真实的创建/下单/退款成功路径完全未验证**。
3. **鉴权端点结构性不可比**：candidate POST /auth/login 自身未迁移（501），拿不到 token，所以所有 auth:true 行在 candidate 侧只能是 501；
   等 B8-3 落地前，这批端点等于没测。
4. **支付回调是低价值一致**：两侧都因"未配置商户"返回 503，签名校验、验签失败、幂等重放等核心语义未触及。
5. **业务真值只到 1.67MB 一条**：只有 bazi 金标重放了真实算盘请求；qimen/ziwei/astrology 的 golden 已在样本里就绪
   （samples.mjs:21 GOLDEN_KINDS 共 4 个）但未用于其它端点。
6. **并发窗口**：本次运行期间 repo 被其他成员同时修改（head 由 8a6a1a1 变为 924f8ab，backend/cloud-node/src 多文件 M/??），
   矩阵是 8a6a1a1 + 重建 dist 的时点快照，不是"当前 HEAD 的结论"。

## 9. 遗留与建议（按优先级）

1. **P0 每次对拍前构建 candidate**（pnpm --filter @horosa/cloud-node build），或在 run.mjs 加 --assert-dist-fresh
   （比较 dist 与 src 最大 mtime，落后即 exit 2）。现状靠 README 口头约定，README.md:19 还写着"本次用已存在的 dist"，容易复现快照 A 的假 415。
2. **P0 等 B8-2a/3b 落地后复跑**，重点看 auth/login|logout|refresh、orders*、me* 是否从 501 转为可比；
   这批是"影子对拍最有价值但当前全盲"的集合。
3. **P1 把"低价值一致"显式化**：给 CONSISTENT 行加 vacuous 标记（两侧同为 4xx/5xx 且无业务体时），避免 exit 0 被误读为"支付回调已对齐"。
4. **P1 补真实写路径样本**：为 POST /orders、POST /charts 增加"合法但指向临时库"的策略（如 HOROSA_DATA_DIR 指向 .artifacts 副本），
   否则 B8-3b 的正确性无法靠本装置证明。
5. **P2 接 CI**：仓库当前无 CI 配置；至少把 --dry-run 纳入快速门禁（3s、无外部依赖），真实对拍作为手动/夜间任务。
6. **P2 golden 样本扩面**：qimen（132 例）、ziwei、astrology 金标已在 rust/server-rs/tests/goldens/，但 POST /charts/calculate 只有一条 bazi；
   扩到每 kind 一条即可覆盖 4 种核心算法。
7. **P3 报告字段**：rows[].baseline/candidate 已含 url/durationMs/parseError，建议再加 requestBytes 与 sampleHash（样本内容哈希），
   便于跨版本比对"同一请求"。

## 10. 产物清单与限制

产物（均在 .artifacts/shadow-parity/，git 未跟踪）：
report.json（快照 A）、report-rebuild.json（快照 B，正文 §5 依据）、report-unreachable.json、report-nostack.json、table.md（矩阵表源）、
candidate.log / candidate-rebuild.log、start-local.log、probe-report.cjs / probe2.cjs / probe3.cjs / gen-table.cjs（只读调试脚本）。

限制：未改 backend/、rust/、web/ 任何源码；只执行了 pnpm --filter @horosa/cloud-node build（生成 dist，git 忽略）与启动/停止进程；
未跑 web/Java/Rust 测试（不在本任务范围）；结束时 scripts/stop-local.ps1 已停 core-python/core-java/api/web，candidate 进程单独 kill，
Get-NetTCPConnection 复查 8088/8091/19089/19099/5173 均无 LISTENING；无 git add/commit。
