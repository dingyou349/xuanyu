# 云边缘端到端冒烟：38 个契约 operation 一次真起（2026-10-23）

> 脚本：`scripts/e2e/cloud-smoke.mjs`（零依赖 ESM，node >= 22）· 自测：`scripts/e2e/smoke.test.mjs`（7 例）
> 产物：`.artifacts/e2e/cloud-smoke.json`（本地快照，不入库）· 门禁：`scripts/ci/m0.sh` 的
> 「cloud edge end-to-end smoke (38 contract operations)」一步（node_modules 缺失则 skip）

## 1. 为什么不复用影子对拍

影子对拍（`.artifacts/shadow-parity/report-merged.json`）要求 **Spring 8088 与 cloud-node 8091 同时在线**，
Runbook 成本高，且它回答的是「两边响应一致吗」。本脚本回答的是另一个问题：**只起 cloud-node 一个进程时，
它对其契约的对外承诺是否成立**——能独立、可反复、秒级跑，因此适合作为常规门禁。

## 2. 断言口径（只断言骨架期能兑现的三类行为）

判据来自 `docs/contract/openapi.v1.json`（32 path / 38 operation）。所有 operation 都标了 security，
但实际可用性分三类；第 4 类是请求校验门：

| 类 | 条数 | 期望 | 说明 |
| --- | --- | --- | --- |
| public | 3 | 200 + 关键键 | GET /api/v1/health（status/apiVersion/coreVersion/coreConfigured）、/modules、/products |
| auth | 26 | 401 UNAUTHORIZED | me、me/entitlements、orders×5、auth/logout、auth/login、charts×6、ai×6、admin×5 |
| external | 7 | 503 + 已知 code | charts/calculate、predict/pd、predict/native、pc/operations（CORE_NOT_CONFIGURED）；payments/alipay\|wechat/notify（PAYMENT_NOT_CONFIGURED）；pc-source/release（PC_SOURCE_NOT_CONFIGURED） |
| validation | 2 | 400 INVALID_INPUT | auth/register、auth/refresh 的空 body |

另有 2 条负向探针（不计入 38）：`GET /api/v1/e2e-smoke-not-a-route` → 404 NOT_FOUND；
`DELETE /api/v1/orders` → 405 METHOD_NOT_ALLOWED（与 Spring `ErrorAdvice.java:49-57` 对齐）。
auth/login 必须给合法 body（非法凭据）才走到 401，空 body 是 400——脚本按合规 body 断言。

**关于第三个 503 code**：契约要求 `CORE_NOT_CONFIGURED` 与 `PAYMENT_NOT_CONFIGURED`；`pc-source/release`
返回同族第三值 `PC_SOURCE_NOT_CONFIGURED`（见 `PcSourceRelease.java:28-31`）。脚本的允许集合显式列出三个，
这是**刻意放宽**并在此记录，不是漏判；若要收紧，应先改 Spring 侧 code 再改期望表。

## 3. 流程与端口

1. dist 缺失或比 `src/**/*.ts` 旧时先 `pnpm --filter @horosa/cloud-node build`（`--build` 强制、`--no-build` 跳过）；
2. 向内核要一个空闲端口，**拒绝** 8088（Spring）/ 8090（Rust）/ 8091（cloud-node 默认）；
3. `spawn(node, dist/main.js)`，env 清掉所有 `HOROSA_*` 只留固定 `HOROSA_JWT_SECRET`，`NODE_ENV=test`；
4. 轮询 `/api/v1/health` 就绪 → 38 条 + 2 条负向逐条 PASS/FAIL → 按类汇总；
5. SIGTERM，5s 未退则 SIGKILL，再轮询端口 ≤3s 断言已释放；
6. 写 `.artifacts/e2e/cloud-smoke.json`；任何 FAIL / 端口未释放 → exit 1。

复跑：

```bash
node scripts/e2e/cloud-smoke.mjs            # 默认：dist 过期才构建
node scripts/e2e/cloud-smoke.mjs --no-build # 只跑（CI 已构建过 dist）
node scripts/e2e/cloud-smoke.mjs --port 18000 --timeout 30000
node --test scripts/e2e/smoke.test.mjs      # 脚本自身 7 例：覆盖面对齐、分类自洽、flags、端口、报告/退出码
```

## 4. 本轮实测（2026-10-23，port 随机）

- 38/38 PASS：public 3/3、auth 26/26、external 7/7、validation 2/2；负向 404 PASS、405 PASS；端口释放 PASS；
- 单次耗时约 1.5s（不含构建），`node --test` 7/7 通过。

## 5. 与既有门禁的关系（不重复覆盖）

| 既有检查 | 覆盖什么 | 本脚本补什么 |
| --- | --- | --- |
| `pnpm --filter @horosa/cloud-node test`（vitest） | 路由表/处理器单测，进程内注入 | 真起进程、真走 HTTP、真验端口释放 |
| `cloud-spring-shape --check` | 静态键集交叉核对 | 运行时实际状态码与错误 code |
| 影子对拍 | 两侧响应逐字段一致 | 无需 Spring 在线，可作常规门禁 |

**边界**：只证明「骨架期的对外形状」，不证明业务正确性（charts/calculate 等真实计算要等核心接上）；
两侧响应逐字段一致仍由影子对拍负责。
