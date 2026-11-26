# cloud-node ↔ Spring 响应键集合静态核对

日期：2026-10-23

结论：`docs/contract/openapi.v1.json` 的 38 个 operation 中 **OK 34 / DIFF 0 / UNPARSED 4 / NOT_IMPLEMENTED 0**。本审计只比「Node ↔ Spring 代码里能静态确定的响应键集合」，不比运行时值、类型、状态码、顺序与回显口径；DIFF 归零说明两侧代码意图已对齐，不代表端点金标中「信封结构 27 例」的运行时差异消失（见第六节）。

## 一、方法与范围

- 输入：Spring 侧 `backend/src/main/java/com/horosa/mobile/*Controller.java` 方法体；Node 侧 `backend/cloud-node/src/routes/*.ts` 与各域 `runtime.ts`、以及被调用的 service。operation 列表以 `docs/contract/openapi.v1.json` 为准（38 条，全部 `/api/v1/*`）。
- Java 抽取：从 handler 的 `return` 表达式出发（取最小花括号深度的 return），识别 `Map.of/Map.ofEntries`、`ObjectNode.put/set`（含同类 private helper 如 `metadata(n,...)` 收到的 ObjectNode）、`new Record(...)`、`List.of`、`.map(Class::method).toList()`、`execute/executeWithoutResult` lambda 内 return；表达式落在转发上游处则标 opaque。
- Node 抽取：识别 return 对象字面量（含 spread/简写）、`Map`、直接调用→函数体返回、箭头函数体、`.map(fn)`（先查可调用对象）、`Object.assign(target, EXPR)` 合并、`(EXPR)` 括号对象字面量；TS 类型断言与 `Promise<{...}>` 返回类型会被跳过，不参与键集。
- 比较：只比顶层键 + 一层嵌套（`nestedKeys`）；任一侧 unknown/opaque（转发上游、TS `unknown`、跨文件 record/interface 未展开）→ 该侧标 UNPARSED 或跳过，不判 DIFF；数组仅在两侧元素形状都具体时递归比较。
- 脚本与产物：`scripts/audit/cloud-spring-shape.mjs`（约 1460 行）、`.artifacts/cloud-spring-shape.json`（每 operation 一行：`spring{handler,kind,keys,nestedKeys,evidence}`、`node{handler,keys,nestedKeys,handlerFile,handlerLine,reasons}`、`missingInNode/missingInSpring/nestedDiffs/kindDiffs/gaps/reasons/golden`）、基线 `scripts/audit/cloud-spring-shape-baseline.json`。

## 二、38 个 operation 结果表

| # | operation | 状态 | Spring handler | Node handler | Spring 形状 | Node 形状 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `GET /api/v1/admin/orders` | OK | backend/src/main/java/com/horosa/mobile/AdminController.java:48 | backend/cloud-node/src/routes/admin.ts:306 | array/0(元素 6) | array/0(元素 6) |
| 2 | `POST /api/v1/admin/orders/{id}/refund` | OK | backend/src/main/java/com/horosa/mobile/OrderController.java:71 | backend/cloud-node/src/orders/runtime.ts:128 | object/6 | object/6 |
| 3 | `POST /api/v1/admin/products` | OK | backend/src/main/java/com/horosa/mobile/AdminController.java:56 | backend/cloud-node/src/routes/admin.ts:312 | object/6 | object/6 |
| 4 | `GET /api/v1/admin/users` | OK | backend/src/main/java/com/horosa/mobile/AdminController.java:22 | backend/cloud-node/src/routes/admin.ts:276 | array/0(元素 5) | array/0(元素 5) |
| 5 | `PATCH /api/v1/admin/users/{id}` | OK | backend/src/main/java/com/horosa/mobile/AdminController.java:30 | backend/cloud-node/src/routes/admin.ts:282 | object/5 | object/5 |
| 6 | `GET /api/v1/ai/analyses` | OK | backend/src/main/java/com/horosa/mobile/AiController.java:17 | backend/cloud-node/src/ai/runtime.ts:399 | array/0(元素 15) | array/0(元素 15) |
| 7 | `POST /api/v1/ai/analyses` | OK | backend/src/main/java/com/horosa/mobile/AiController.java:14 | backend/cloud-node/src/ai/runtime.ts:398 | object/15 | object/15 |
| 8 | `DELETE /api/v1/ai/analyses/{id}` | OK | backend/src/main/java/com/horosa/mobile/AiController.java:19 | backend/cloud-node/src/ai/runtime.ts:401 | object/1 | object/1 |
| 9 | `GET /api/v1/ai/analyses/{id}` | OK | backend/src/main/java/com/horosa/mobile/AiController.java:18 | backend/cloud-node/src/ai/runtime.ts:400 | object/15 | object/15 |
| 10 | `POST /api/v1/ai/preview` | OK | backend/src/main/java/com/horosa/mobile/AiController.java:13 | backend/cloud-node/src/ai/runtime.ts:397 | object/4 | object/4 |
| 11 | `GET /api/v1/ai/status` | OK | backend/src/main/java/com/horosa/mobile/AiController.java:12 | backend/cloud-node/src/ai/runtime.ts:396 | object/3 | object/3 |
| 12 | `POST /api/v1/auth/login` | OK | backend/src/main/java/com/horosa/mobile/AccountController.java:22 | backend/cloud-node/src/auth/runtime.ts:113 | object/4 | object/4 |
| 13 | `POST /api/v1/auth/logout` | OK | backend/src/main/java/com/horosa/mobile/AccountController.java:32 | backend/cloud-node/src/auth/runtime.ts:115 | object/1 | object/1 |
| 14 | `POST /api/v1/auth/refresh` | OK | backend/src/main/java/com/horosa/mobile/AccountController.java:27 | backend/cloud-node/src/auth/runtime.ts:114 | object/4 | object/4 |
| 15 | `POST /api/v1/auth/register` | OK | backend/src/main/java/com/horosa/mobile/AccountController.java:17 | backend/cloud-node/src/auth/runtime.ts:112 | object/4 | object/4 |
| 16 | `GET /api/v1/charts` | OK | backend/src/main/java/com/horosa/mobile/ChartController.java:108 | backend/cloud-node/src/charts/runtime.ts:281 | array/0(元素 14) | array/0(元素 14) |
| 17 | `POST /api/v1/charts` | OK | backend/src/main/java/com/horosa/mobile/ChartController.java:118 | backend/cloud-node/src/charts/runtime.ts:282 | object/14 | object/14 |
| 18 | `DELETE /api/v1/charts/{id}` | OK | backend/src/main/java/com/horosa/mobile/ChartController.java:243 | backend/cloud-node/src/charts/runtime.ts:285 | object/1 | object/1 |
| 19 | `GET /api/v1/charts/{id}` | OK | backend/src/main/java/com/horosa/mobile/ChartController.java:216 | backend/cloud-node/src/charts/runtime.ts:283 | object/14 | object/14 |
| 20 | `PATCH /api/v1/charts/{id}` | OK | backend/src/main/java/com/horosa/mobile/ChartController.java:222 | backend/cloud-node/src/charts/runtime.ts:284 | object/14 | object/14 |
| 21 | `POST /api/v1/charts/calculate` | UNPARSED | backend/src/main/java/com/horosa/mobile/ChartController.java:49 | backend/cloud-node/src/charts/runtime.ts:278 | opaque/0 | object/6 |
| 22 | `GET /api/v1/charts/summaries` | OK | backend/src/main/java/com/horosa/mobile/ChartController.java:63 | backend/cloud-node/src/charts/runtime.ts:280 | array/0(元素 13) | array/0(元素 13) |
| 23 | `GET /api/v1/health` | OK | backend/src/main/java/com/horosa/mobile/ChartController.java:36 | backend/cloud-node/src/app.ts:177 | object/4 | object/4 |
| 24 | `GET /api/v1/me` | OK | backend/src/main/java/com/horosa/mobile/AccountController.java:38 | backend/cloud-node/src/auth/runtime.ts:116 | object/5 | object/5 |
| 25 | `GET /api/v1/me/entitlements` | OK | backend/src/main/java/com/horosa/mobile/OrderController.java:66 | backend/cloud-node/src/orders/runtime.ts:123 | array/0(元素 5) | array/0(元素 5) |
| 26 | `GET /api/v1/modules` | OK | backend/src/main/java/com/horosa/mobile/ChartController.java:58 | backend/cloud-node/src/charts/runtime.ts:279 | array/0(元素 ?) | array/0(元素 0) |
| 27 | `GET /api/v1/orders` | OK | backend/src/main/java/com/horosa/mobile/OrderController.java:30 | backend/cloud-node/src/orders/runtime.ts:102 | array/0(元素 6) | array/0(元素 6) |
| 28 | `POST /api/v1/orders` | OK | backend/src/main/java/com/horosa/mobile/OrderController.java:24 | backend/cloud-node/src/orders/runtime.ts:97 | object/6 | object/6 |
| 29 | `GET /api/v1/orders/{id}` | OK | backend/src/main/java/com/horosa/mobile/OrderController.java:35 | backend/cloud-node/src/orders/runtime.ts:107 | object/6 | object/6 |
| 30 | `POST /api/v1/orders/{id}/pay` | OK | backend/src/main/java/com/horosa/mobile/OrderController.java:41 | backend/cloud-node/src/orders/runtime.ts:112 | object/4 | object/4 |
| 31 | `POST /api/v1/orders/{id}/sync` | OK | backend/src/main/java/com/horosa/mobile/OrderController.java:60 | backend/cloud-node/src/orders/runtime.ts:118 | object/6 | object/6 |
| 32 | `POST /api/v1/payments/alipay/notify` | OK | backend/src/main/java/com/horosa/mobile/OrderController.java:88 | backend/cloud-node/src/app.ts:183 | text/0 | text/0 |
| 33 | `POST /api/v1/payments/wechat/notify` | OK | backend/src/main/java/com/horosa/mobile/OrderController.java:77 | backend/cloud-node/src/app.ts:179 | object/2 | object/2 |
| 34 | `GET /api/v1/pc-source/release` | UNPARSED | backend/src/main/java/com/horosa/mobile/PcSourceController.java:31 | backend/cloud-node/src/pc/runtime.ts:95 | opaque/0 | unknown/0 |
| 35 | `POST /api/v1/pc/operations` | OK | backend/src/main/java/com/horosa/mobile/PcOperationController.java:19 | backend/cloud-node/src/pc/runtime.ts:96 | object/6 | object/6 |
| 36 | `POST /api/v1/predict/native` | UNPARSED | backend/src/main/java/com/horosa/mobile/PredictiveController.java:151 | backend/cloud-node/src/predict/runtime.ts:231 | opaque/0 | unknown/0 |
| 37 | `POST /api/v1/predict/pd` | UNPARSED | backend/src/main/java/com/horosa/mobile/PredictiveController.java:46 | backend/cloud-node/src/predict/runtime.ts:230 | opaque/0 | unknown/0 |
| 38 | `GET /api/v1/products` | OK | backend/src/main/java/com/horosa/mobile/OrderController.java:19 | backend/cloud-node/src/orders/runtime.ts:92 | array/0(元素 6) | array/0(元素 6) |

形状列含义：`object/N` = 顶层 N 键；`array/0(元素 N)` = 数组，元素 N 键；`text`/`ok` 等为标量或单键对象；UNPARSED 行的形状仅供参照（不可比）。两侧 handler 均带 `完整相对路径:行号`。

## 三、5 条原始 DIFF 全部是解析器假阳性（已证伪）

- 初版报 `GET/POST /charts`、`GET/PATCH /charts/{id}`、`GET /charts/summaries` 五条 DIFF：Node 缺 `recordType, notes, settings, revision, updatedAt`。
- 实际两侧都有：Spring `ChartController.java:100-106` 的 `metadata(...)` 写入 `n.put("recordType"...).put("notes"...)`、`n.set("settings"...)`、`n.put("revision"...).put("updatedAt"...)`，调用点 `ChartController.java:93`（`view`）、`ChartController.java:75`（`summaries`）；Node `backend/cloud-node/src/charts/runtime.ts:69-77` 的 `metadataOf(record)` 返回同样五键，`charts/runtime.ts:91`（`view`）与 `charts/runtime.ts:106`（`summaryView`）用 `Object.assign(out, metadataOf(record))` 补到对象上。
- 根因：Node 先构造对象字面量 `out`，再用 `Object.assign` 合并元数据；解析器早期只读字面量，漏掉合并键。补 `mergeAssignments`（扫描 `Object.assign(<ident>, EXPR, ...)` 并把各实参形状并入，含 nested）后两侧键集完全一致：单对象与列表元素各 14 键、summaries 元素 13 键（无 `result`）。
- 同类风险仍在：`Object.assign`/spread/跨文件 helper 是 Node 侧常见补键手法，脚本已覆盖同文件内可解析部分，跨文件 helper 需靠第五节的 gap 记录抽查。

## 四、4 条 UNPARSED（静态不可知，非「Node 缺键」证据）

| operation | Spring 侧原因（含行号） | Node 侧原因 |
| --- | --- | --- |
| `POST /api/v1/charts/calculate` | `ChartController.java:54` `return core.calculate(n);` 转发旧核心，信封由上游 Result 决定 | Node 可解析，6 键（calculatedAt,coreVersion,kind,name,params,result） |
| `GET /api/v1/pc-source/release` | `PcSourceController.java:35` → `PcSourceRelease.java:61` `((ObjectNode) tree).deepCopy()`，键集来自发布清单文件 | `backend/cloud-node/src/services/pcSourceRelease.ts:34-35`「被调方法无 return」 |
| `POST /api/v1/predict/native` | `PredictiveController.java:151` → `PredictiveController.java:179` `core.postFixed(path, args, false)` | `backend/cloud-node/src/predict/runtime.ts:231` `envelope.tree` 表达式未识别 |
| `POST /api/v1/predict/pd` | `PredictiveController.java:46` → `PredictiveController.java:74` `core.postFixed("/predict/pd", args, false)` | `backend/cloud-node/src/predict/runtime.ts:230` 同上 |

这四条只能靠运行时对拍：`charts/calculate` 可用 Node 的 6 键作为预期键集校验 Spring 响应；`pc-source/release` 与 predict 两条的键集由 Rust/旧核心响应决定，静态侧不引入猜测。

## 五、2 条「可比但不完全」的缺口（artifact `gaps`）

- `POST /api/v1/orders/{id}/pay`：顶层 4 键（orderId,payload,provider,scene）两侧一致，但嵌套 `payload` 只有 Spring 可静态解析（`backend/src/main/java/com/horosa/mobile/OrderController.java:49`，形如 `{url}`）；Node 的 payload 来自 `backend/cloud-node/src/orders/providers.ts:61` `pay(...): Promise<unknown>`，静态不可知（`orders/service.ts:262-264` 直接透传）。artifact 记为 `gaps:[{path:"payload",unresolvedOn:"node"}]`，`parse.nestedGaps=1`。建议运行时用例断言 payload 必含 `url`（或按 provider 分支断言）。
- `GET /api/v1/modules`：两侧都解析为 array，但元素未展开（`unknownPaths` 各 1 = `$[]`）：Spring `ChartController.java:58` → `ModuleCatalog.java:155` `directory()`，元素是 record `PublicModule`（`ModuleCatalog.java:18-19`，六字段 kind,label,group,description,coverage,optionFields）；Node `backend/cloud-node/src/charts/runtime.ts:159` → `backend/cloud-node/src/catalog/modules.ts:22-29` 的 `interface PublicModule`（同六字段，跨文件未展开）。两侧逻辑等价，但静态未证，故保留为 unknown 而非 OK 证据。

## 六、与「信封结构 27 例」端点金标的关系（不同层面，勿混用）

- 端点金标：`docs/architecture/2026-10-22-rust-node-program.md:208` 记录 115 例；`:326` 实测 114/115 不一致；`:330` 把差异分五类：状态 36、信封结构 27、回显口径 28、精度 3。本审计的 `goldenCrossReference` 把 115 例按组归到 operation：pc-operations 1/39（带结构差异 28）、predict-native 0/62（35）、predict-pd 0/14（13）。
- 本表证明的是 Node 与 Spring **代码意图的键集合**一致（顶层 + 一层嵌套，含键名拼写）；金标证明的是 Node 与旧核心/Rust **真实响应**在状态、值、回显、精度上的差异。因此「DIFF 0」不能宣称那 27 例信封结构问题已修复；反过来说，本表把「Node 自己少写/写错键」这类可能与上游无关的原因排除掉了，剩余差异更可能来自上游 envelope 透传与回显口径。
- 典型例子：`pc/operations` 顶层键两侧一致（coreVersion,input,operation,receivedAt,response,version），但 pc-operations 组 39 例中 28 例有结构差异——差异在 `response` 内层（上游 envelope），Spring 与 Node 都是转发方，本审计按设计不下钻到 opaque 上游。

## 七、复现与门禁

```
node scripts/audit/cloud-spring-shape.mjs                 # 生成 .artifacts/cloud-spring-shape.json 并打印摘要
node scripts/audit/cloud-spring-shape.mjs --write-baseline # 重写 scripts/audit/cloud-spring-shape-baseline.json
node scripts/audit/cloud-spring-shape.mjs --check          # 0=一致，1=回归，2=缺基线
SHAPE_BASELINE=<path> node scripts/audit/cloud-spring-shape.mjs --check  # 指定基线（负例自测用）
```

- 当前实测：摘要行 `38 ops | OK 34 | DIFF 0 | UNPARSED 4 | NOT_IMPLEMENTED 0`，`--check` 退出 0；两次运行 artifact sha256 相同（`3d4eae4efb667e8dcc789fe8f1f7ed8b9a1c9ab3b0258b7bfd3b0490dfdf3927`）。
- 负例自测（已验证 exit 1）：把基线改成缺 `getChartsSummaries`、清空 `postOrdersByIdPay.gaps` 后 `--check` 报 2 处回归——`getChartsSummaries：基线里没有该 operation`、`postOrdersByIdPay：新增不可比缺口 ["payload:node"]`。
- 建议接入：backend 或 backend/cloud-node 变更时跑 `--check`；UNPARSED 4 条与 gaps 2 条作为白名单记录，跨文件 helper/record 解析能力提升后同步收紧基线，避免「新增不可比缺口」被静默放过。
