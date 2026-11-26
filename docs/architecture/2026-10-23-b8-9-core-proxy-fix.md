# B8-9 核心代理 502 定位与数值精度对齐

> 日期：2026-10-23
> 参考根：`C:\Users\mi\Desktop\Horosa\horosa-mobile`
> 契约唯一真值：`docs/contract/openapi.v1.json`（38 operations / 32 paths）
> Java 真值：`backend/src/main/java/com/horosa/mobile/{CoreTransport,CoreAdapter,JsonPrecision,ChartController,PredictiveController,PcOperationController,PcSourceController}.java`
> 上位设计：`docs/superpowers/specs/2026-10-22-b8-rust-node-backend-design.md`（§9 序列化与状态码）
> 任务：task-57（B8-9 核心代理 502 修复 + 数值精度对齐）

## 1. 一句话结论

1) `POST /api/v1/charts/calculate` 与 `POST /api/v1/predict/pd` 的 502 **不是算错**：候选进程拿到的是运行手册里的**占位符签名密钥** `privateCore.signatureKey`，Rust 核心以 `500 {"ResultCode":9999,"Result":"signature.error"}` 拒绝，Node 按 `CoreTransport.java:61-114` 同口径映射成 `502 CORE_INVALID_RESPONSE`；`/api/v1/health` 只读环境变量字符串，所以仍报 `coreConfigured=true`，形成假阳性。
2) 换真实密钥后 502 立即消失；剩下的唯一语义差是**数字文本记法**：Spring（`JsonPrecision.java:14-15`，`USE_BIG_DECIMAL_FOR_FLOATS` + `STRIP_TRAILING_BIGDECIMAL_ZEROES=false`）把数字写成 `BigDecimal#toString()` 平记法，而核心原样返回 E 记法，Node 修前直接透传。
3) 已按 **JDK 17 生成的真值 fixture** 把 `RawJsonNumber` 的数字字面量统一归一为 `java.math.BigDecimal#toString()`；归一后 5 组样本 sha256 全等（pd 两组连原始字节都相等），calculate 三组仅差 `calculatedAt` 的纳秒宽度（已知偏差，见 §7）。
4) 本轮实测：`tsc` 双配置各 0 诊断；`npx vitest run` → **Test Files 24 passed | 1 skipped (25)**、**Tests 321 passed | 9 skipped | 1 todo (331)**，exit 0；`node scripts/payment-parity/run.mjs` → `total=34 agree=34 disagree=0`。

## 2. 误判链：占位符密钥 → 核心 500 → 候选 502 → /health 假阳性

| 环节 | 证据（file:line / 实测） | 说明 |
| --- | --- | --- |
| 运行手册给了占位符 | `docs/parity/2026-10-23-shadow-parity.md:52` 曾写 `$env:HOROSA_CORE_SIGNATURE_KEY="privateCore.signatureKey"` | Lead 已改为从 `.data/core-private.json` 读取 `signatureKey`；`scripts/start-local.ps1:116` 本来读真实对象 |
| 核心拒绝错误密钥 | 直连 `http://127.0.0.1:19099/bazi/direct`：占位符 key → `500 / 60B / {"ResultCode":9999,"Result":"signature.error"}`；真实 key → `200 / 2462833B` | 核心对签名走 `ResultCode=9999`，HTTP 状态固定 500 |
| Node 映射成 502 | 候选 8091 实测 `502 / 84B / {"code":"CORE_INVALID_RESPONSE","message":"排盘核心断开或返回无效数据"}`，栈 `at Object.postFixed (…/dist/services/coreProxy.js:93:29)` | 与 `.artifacts/shadow-parity/candidate.out.log` 完全一致；源码 `src/services/coreProxy.ts:116-119` |
| /health 仍显示正常 | `200 {"status":"UP","apiVersion":"v1","coreVersion":"90269b7e…","coreConfigured":true}`；`src/routes/health.ts:28-29` 读 `config.coreVersion/coreConfigured`；`src/services/coreSettings.ts:42` 只读 `HOROSA_CORE_SIGNATURE_KEY` 字符串、`:49-50` 只判非空 | Spring 同口径：`CoreTransport.java:52-59` 的 `configured()` 也只判 `signature-key` 与 `url` 非空，**不验密钥** |

结论：`/health` 只能证明「配了值」，不能证明「值是对的」。按 Lead 要求**保持与 Spring 一致，不新增真实探活**；排障请直接看 `calculate` 的 502/504（§7 偏差 4）。

## 3. 真缺陷：数字文本记法（唯一的语义差异）

| 样本 | Spring（Jackson BigDecimal 平记法） | Node 修前（核心 E 记法原样透传） | Node 修后（= Spring） |
| --- | --- | --- | --- |
| b17 闰月 `timeOffsetJDN` | `-0.0007060185185185186` | `-7.060185185185186E-4` | `-0.0007060185185185186` |
| pd-B 样本 | `0.00009535116856795867` | `9.535116856795867E-5` | `0.00009535116856795867` |
| b01 / b13 | 与 Node 逐字节相等（无指数、无尾零差） | 同左 | 不变（反例防护，见 §8） |

逐 token 分类（`.artifacts/parity57/numdiff.mjs`）：b17 共 478 个数字 token，**formatOnlyDiffs=1 / valueDiffs=0**；pd-B 共 714 个 token，**formatOnlyDiffs=1 / valueDiffs=0** —— 数值本身零差异，只是写法不同。

## 4. 修复

### 4.1 先有 Java 真值，再写实现

`backend/cloud-node/test/fixtures/java-bigdecimal.json`（156 行、37 条）由本机 JDK 17.0.10 的 `.artifacts/parity57/GenFixture.java` 逐条打印 `new BigDecimal(token).toString()` 生成，字段 `{description, jdkVersion, generatedAt, source, cases:[{input,expected}]}`。Lead 指定的字面量全部在内，另补 `1e400`、`1e-400`、`0e5`、`0.000`、`0E+0`、`-0.0E-7`、`0.0000001234`、`-1.5E+3`、`1e2`、`31.2`、`121.4`、`123.000`、`0.10`、`1e-21`、`1e-7`、`1e6`、`0.0000001`。

### 4.2 纯函数 `javaBigDecimalToString`（`src/lib/javaDecimal.ts`，93 行）

- 输入 JSON 数字字面量，输出 Java 会打印的文本；规则按 fixture 逐条对齐：`adjusted = precision - scale - 1`，`scale >= 0 && adjusted >= -6` 走平记法，否则 `mantissa + "E" + (adjusted<0 ? "" : "+") + adjusted`；零值在 `scale ∈ [0,6]` 走平记法（`0.000000`），否则 `0E±…`；`-0` 归零。
- 护栏：平记法展开上限 `MAX_PLAIN_LENGTH = 1024*1024` 字符（超出按 400 拒绝，见 §7 偏差 3）；指数或 scale 超出 Java `int` 范围抛 400（`Exponent overflow` / `Scale out of range`，实测 `1e2147483648` 抛、`1e2147483647` → `1E+2147483647`）。
- `isZeroDecimal(text)`：等价 `BigDecimal#signum()==0`，供 `ResultCode` 判定复用。

### 4.3 唯一归一入口：`src/lib/jsonRaw.ts`

`parseNumber` 末行改为 `return new RawJsonNumber(javaBigDecimalToString(raw));` —— 请求体解析、核心响应解析、存档 payload 重放全部经过这一条路径，因此**一处归一，处处与 Spring 一致**；自己构造的原生 `number`（订单金额、时间戳等）仍由 `JSON.stringify` 输出，不做二次变形（Lead 要求 2）。

### 4.4 `ResultCode` 判定对齐 `signum()`

`src/services/coreProxy.ts:132-135`：成功当且仅当 `ResultCode` 是文本 `"0"`，或数值且 `signum()==0`（`0.0`、`0e5` 同样成功），对齐 `CoreTransport.java:93-99`。

### 4.5 `calculatedAt` / `receivedAt` 复用现成格式化器

`src/charts/runtime.ts:152`（calculate 的 `calculatedAt`）与 `src/pc/runtime.ts:86`（pc operations 的 `receivedAt`）改用 `src/lib/instant.ts:60` 的 `formatInstantLikeJava` —— 即 Java `Instant.toString()` 的 0/3/6/9 位语义；我们只有毫秒精度，输出恒为 0 或 3 位，**不伪造 9 位**（Lead 要求 3）。

| 文件 | 行数 | 变更 |
| --- | --- | --- |
| `backend/cloud-node/src/lib/javaDecimal.ts` | 93（新增） | `javaBigDecimalToString` + `isZeroDecimal` |
| `backend/cloud-node/src/lib/jsonRaw.ts` | 221 | `parseNumber` 归一到 BigDecimal 文本 |
| `backend/cloud-node/src/services/coreProxy.ts` | 159 | `ResultCode` signum 判定 |
| `backend/cloud-node/src/charts/runtime.ts` | 301 | `calculatedAt` 改用 `formatInstantLikeJava` |
| `backend/cloud-node/src/pc/runtime.ts` | 99 | `receivedAt` 改用 `formatInstantLikeJava` |
| `backend/cloud-node/test/fixtures/java-bigdecimal.json` | 156（新增） | JDK 17 真值 fixture 37 条 |
| `backend/cloud-node/test/java-decimal.test.ts` | 125（新增） | 11 例（含反例防护） |
| `backend/cloud-node/test/core-proxy-precision.test.ts` | 225（新增） | 11 例（协议/精度/超时/端到端） |
| `backend/cloud-node/test/charts-api.test.ts` | 302 | raw 保真断言改为 Java 文本（`1e400` → `1E+400` 等） |

## 5. 验收：同一 body 两侧 sha256

命令：`node .artifacts/parity57/compare.mjs`（Spring 8088 vs 候选 8091，归一化 `calculatedAt` / `receivedAt` / `createdAt` 三个时间戳后比 sha256 与字节数）。样本来自 `rust/server-rs/tests/goldens/bazi.json.gz`：b01 普通、b13 立春边界（2024-02-04 16:26 ±1min）、b17 闰月（2023-03-22）；pd 两组为 `{date,time,zone,latitude,longitude,gender,pd:{}}`。

| 样本 | 状态 | baseline | candidate | 归一化 sha256 | 结论 |
| --- | --- | --- | --- | --- | --- |
| `calculate-b01-normal` | 200/200 | 1672998B | 1672992B | `61fb8b6f27aa026c` | EQUAL |
| `calculate-b13-lichun-boundary` | 200/200 | 1659384B | 1659378B | `3924904c3b5505cb` | EQUAL |
| `calculate-b17-leapmonth-shadow` | 200/200 | 1647651B | 1647645B | `ec8de169381a4d41` | EQUAL |
| `predict-pd-A` | 200/200 | 50842B | 50842B | `be57cc5a634c2f37` | EQUAL（原始字节亦相等） |
| `predict-pd-B` | 200/200 | 52852B | 52852B | `053df5b0c9d8ef5e` | EQUAL（原始字节亦相等） |

`ALL_EQUAL true`，`RAW_EQUAL_COUNT 2/5`。

| 差异 | 字节数 | 归类 | 依据 |
| --- | --- | --- | --- |
| 3 组 calculate 各差 6B | 6 / 6 / 6 | **已知偏差**：`calculatedAt` 纳秒宽度 | Java `Instant.now()` 常给 9 位小数，Node `Date` 只有毫秒（0 或 3 位）；两次调用不是同一时刻，值本来就不同；影子对拍装置同样归一化该字段 |
| 归一化前 b17 / pd-B | 1 个数字 token | **已修**：数字记法 | §3 |
| 其余字段 | 0 | 无差异 | 归一化后 sha256 相等 |

## 6. 核心代理覆盖面（38 条契约端点里 4 条直连核心）

| 端点 | Node 实现 | 下游路径 |
| --- | --- | --- |
| `POST /api/v1/charts/calculate` | `src/charts/runtime.ts:141` | `ModuleCatalog` 的模块 path（如 `/bazi/direct`；python 模块走 19089） |
| `POST /api/v1/predict/pd` | `src/predict/runtime.ts:192` | `/predict/pd` |
| `POST /api/v1/predict/native` | `src/predict/runtime.ts:221` | `/predict/pd`、`/predict/lunarreturn`、`/predict/solarreturn`、`/astroextra/ephemeris` |
| `POST /api/v1/pc/operations` | `src/pc/runtime.ts:78` | `pc-contract/operations.v1.json` 的 3 个 operation（`/chart`、`/astroextra/analysis`、`/jdn/date`） |

另：`GET /api/v1/health` 只读 `core.version()` 的环境字符串（`src/routes/health.ts:28`），不发任何请求；`/api/v1/pc-source/core/**` 通配代理仍未实现（不在契约 38 条内，留 B8-4 交接项）。其余 **34 条端点不触核心**（订单/支付/账号/存档/AI/管理均为本地逻辑）。

## 7. 已知偏差（不修，逐条登记）

| # | 偏差 | 影响 | 处置 |
| --- | --- | --- | --- |
| 1 | `calculatedAt` 精度：Java 9 位纳秒 vs Node 0/3 位毫秒 | 每次响应差 ≤6 字节，值语义不差（都是「现在」） | 登记为已知偏差；不伪造 9 位；对拍归一化时间戳 |
| 2 | `CoreEnvelope.rawText` 保留上游原文（E 记法） | 仅诊断/测试用，**不参与任何响应输出** | `coreProxy.ts:138`；测试断言它保留原文是特性而非缺陷 |
| 3 | 平记法展开护栏 1MiB | `1E-1000000` 这类极端指数展开会产出超长文本 | 超限按 400 INVALID_INPUT 拒绝；正常排盘数据不可能命中 |
| 4 | `/health` 的 `coreConfigured` 只读 env 字符串 | 配错密钥也会报 `true` | 与 Spring `CoreTransport.java:52-59` 完全一致，不加真实探活；排障看 calculate 的 502/504 |
| 5 | 核心不可达、非 200、坏 ResultCode 同为 502 | 客户端无法区分原因 | 与 Spring `CoreTransport.upstream()` 逐字一致；区分信息只进日志 |

## 8. 新增测试与实测

| 文件 | 用例数 | 覆盖 |
| --- | --- | --- |
| `test/java-decimal.test.ts` | 11 | fixture 逐条、幂等、指数/scale 越界 400、`isZeroDecimal` 正反例、`parseJsonBody` 归一、重序列化与 `JsonNode#toString` 等价、整型判定（`1E+2` 非 integral / `100` 是）、`canonicalText` 排序口径、**反例防护：金标 b01/b13/b17 请求体 parse→serialize 逐字节不变** |
| `test/core-proxy-precision.test.ts` | 11 | `Signature = SHA256(key + "1horosa1.0" + body)` 与 4 个固定头、python 通道无签名且允许 text/html、核心数字归一（7 个样本）、上游 `signature.error` 500 → 502、5 种坏上游 → 502、`ResultCode` 0/0.0/0e5 成功、超时 → 504、>8MiB → 502、非白名单路径 → 400 且不发请求、`/charts/calculate` 端到端（键序 + Java 数字文本 + `calculatedAt` 宽度 + 发往核心的是映射后 args）、params 回显归一（`3.12e1` → `31.2`） |
| `test/charts-api.test.ts` | 16 | 原 raw 保真断言按 Java 口径更新（`1e400` → `1E+400`、`1e-7` → `1E-7`、`-7.060185185185186E-4` → `-0.0007060185185185186`），`1.0` 与 `9007199254740993` 保持不变 |

实测输出（真实）：

```
cd backend/cloud-node && npx tsc -p tsconfig.json --noEmit   # exit 0
cd backend/cloud-node && npx tsc -p tsconfig.test.json       # exit 0
cd backend/cloud-node && npx vitest run
  Test Files  24 passed | 1 skipped (25)
  Tests  321 passed | 9 skipped | 1 todo (331)   # exit 0
node scripts/payment-parity/run.mjs
  [summary] total=34 agree=34 disagree=0            # exit 0
```

## 9. 复跑命令（照抄可复现）

```powershell
# 1) 本地栈：core-java 19099 / core-python 19089 / Spring 8088 / web 5173
pwsh -File scripts/start-local.ps1 -SkipBuild -SkipCoreVerification

# 2) 候选（密钥必须取 .data/core-private.json 的 signatureKey，不能用占位符）
cd backend/cloud-node && npx tsc -p tsconfig.json
$core = Get-Content ../../.data/core-private.json | ConvertFrom-Json
$env:PORT = "8091"; $env:HOST = "127.0.0.1"
$env:HOROSA_CORE_URL = "http://127.0.0.1:19099"
$env:HOROSA_CORE_PYTHON_URL = "http://127.0.0.1:19089"
$env:HOROSA_CORE_SIGNATURE_KEY = $core.signatureKey
$env:HOROSA_CORE_VERSION = $core.fingerprint
node dist/main.js    # 另开一个窗口常驻，或 nohup（bash 下 & 会被回收）

# 3) 两侧逐字节比对（脚本内置时间戳归一化）
cd ../.. && node .artifacts/parity57/compare.mjs    # 期望 ALL_EQUAL true
```

注意：Spring 侧 `CalculationAdmission` 是**每 IP 60 次 / 60s**，连续跑 `compare.mjs` 前需间隔 >60s，否则会拿到 `429 CALCULATION_THROTTLED`（81B）而不是结果。

## 10. 交接与待办

- 本轮改动**未提交**（禁 git commit，由 Lead 统一提交）；涉及 4 个源文件、3 个测试文件（2 新增 + 1 修正）、1 个 fixture。
- 影子对拍装置 `scripts/shadow-parity/run.mjs:344-353` 的 preflight 只打 `/api/v1/health`，因此「密钥无效」这类故障装置测不出来（这正是本次误判的成因）。若要纳入门禁，建议在 preflight 里加一次最小 `calculate` 探活（属装置改动，本次未做，需 Lead 决定）。
- `docs/parity/` 现有报告是占位符密钥环境下的产物；Lead 修正运行手册后重跑即可覆盖。
- `/health` 语义已在 §7 偏差 4 固定：**它是配置回声，不是探活**；下一轮对拍不要用它判断核心可用性。
