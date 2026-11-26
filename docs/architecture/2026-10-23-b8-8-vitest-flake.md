# B8-8 cloud-node vitest 偶发失败加固（task-56）

日期：2026-10-23
范围：backend/cloud-node（只改测试；src/、契约、业务语义均未动）

## 一、复现条件

- 原始观察（Lead）：`cargo test` 并发（16 核满载）下 `npx vitest run` → 1 failed / 298 passed（共 299），随后连跑 4 次全绿。
- 本机等价复现：PATH 无 cargo，用 CPU 自旋等价替代。
  - 16 个自旋 × 8 轮（.artifacts/flake/task-56/loop.sh）：全绿，单轮 54–68s（空载基线 8.3s）。
  - 32 个自旋（2× 超订）+ 4 个内存搅动 × 6 轮（.artifacts/flake/task-56/heavy.sh）：第 3/4/5 轮各 1 failed，第 1/2/6 轮绿。
  - 单用例定点：32 自旋下 `npx vitest run test/auth-flow.test.ts -t "篡改签名"` 跑 21 次 → 4 次红。
- 空载基线：22 files passed | 1 skipped、299 passed | 9 skipped | 1 todo（309）；skipped 为 payments-outbound-parity.test.ts 的 9 例（无 OUTBOUND_JAVA/OUTBOUND_FIXTURES 时自跳）。

## 二、失败用例（3 轮同一处）

- 用例：`B8-3a /me 与令牌校验 GET /api/v1/me > 篡改签名 → 401（不泄漏 JWT 内部错误码）`
- 断言原文：`AssertionError: expected 200 to be 401 // Object.is equality`，位置 backend/cloud-node/test/auth-flow.test.ts:238（修前行号）。
- 证据：.artifacts/flake/task-56/heavy/run-3.json、run-4.json、run-5.json 均为 numTotalTests=309 / numFailedTests=1，失败项同名。

## 三、根因（确定性，与时钟/负载无关）

旧测试构造「篡改签名」的方式（修前 auth-flow.test.ts:236）：

~~~ts
const tampered = [parts[0], parts[1], signature.slice(0, -1) + (signature.endsWith("A") ? "B" : "A")].join(".");
~~~

- HS256 签名 32 字节，base64url 编码为 43 字符：末字符只承载 4 bit 有效数据，低 2 bit 是填充位。
- 验签侧 backend/cloud-node/src/auth/tokens.ts:166 + :247-252 用 `Buffer.from(part, "base64url")` 解码，Node 宽松解码器丢弃填充位；再走 :187-191 的 `timingSafeEqual`。
- 末字符可达值只有 16 个（nibble<<2）。当它恰好是 `A`（签名最后 4 bit 为 0，概率 1/16 = 6.25%）时，`A → B` 只改填充位 → 解码出的 32 字节与原签名完全相同 → 验签通过 → GET /api/v1/me 返回 200 → 断言红。
- 旁证：`node .artifacts/flake/task-56/prove-padding.mjs` 对 20 万个随机签名按旧算法篡改，字节未变 12467 次 = 6.234%；临时探针（已删）注册 120 次，末字符为 A 的 8 例篡改后字节全等，且这 8 次 HTTP 全为 200。
- 定性：**不是鉴权缺陷**。篡改后的令牌签名与合法签名字节完全相同，接受它是正确语义；脆弱的是测试对「末字符」的假设。

## 四、修法（只改测试，断言更严）

backend/cloud-node/test/auth-flow.test.ts:231-247 —— 改为解码后翻转首字节最低位再重新编码，并加自检护栏：

~~~ts
const signatureBytes = Buffer.from(signature, "base64url");
signatureBytes[0] = (signatureBytes[0] ?? 0) ^ 0x01;
const tamperedSignature = signatureBytes.toString("base64url");
expect(Buffer.from(tamperedSignature, "base64url").equals(Buffer.from(signature, "base64url"))).toBe(false);
~~~

- 断言强度不降反升：仍要求 401 + `{code:"UNAUTHORIZED"}`，并新增「篡改必须真的改变字节」的自检（旧写法在 6.25% 情况下根本没篡改）。
- 未加 sleep、未 skip、未放宽业务断言；未触碰 src/、契约与并行 agent 的文件（src/lib/jsonRaw.ts、src/services/coreProxy.ts、src/charts/runtime.ts 等）。

## 五、验收（16 核满载连跑 10 轮）

负载脚本：.artifacts/flake/task-56/accept-10-rounds.sh（16 个 CPU 自旋常驻 + 每轮 `npx vitest run --reporter=json`，JSON 落在 .artifacts/flake/task-56/accept/run-N.json）。每次均为 331 tests / 321 passed / 0 failed / 9 pending（pending = payments-outbound-parity 无 env 自跳）+ 1 todo。

| 轮次 | 退出码 | 耗时 | failed |
| --- | --- | --- | --- |
| 1 | 0 | 61.6s | 0 |
| 2 | 0 | 87.4s | 0 |
| 3 | 0 | 75.1s | 0 |
| 4 | 0 | 105.6s | 0 |
| 5 | 0 | 81.6s | 0 |
| 6 | 0 | 63.1s | 0 |
| 7 | 0 | 63.1s | 0 |
| 8 | 0 | 59.4s | 0 |
| 9 | 0 | 50.6s | 0 |
| 10 | 0 | 54.4s | 0 |

汇总：10/10 轮 exit 0，`ACCEPTANCE_DONE overall_exit=0`，0 failed。修复前同一负载（2× 超订 32 自旋）6 轮里有 3 轮命中该用例。

- 类型检查：`npx tsc -p tsconfig.json --noEmit` 与 `npx tsc -p tsconfig.test.json --noEmit` 均 exit 0。

## 六、剩余风险

1. 负载下单用例观测到 4/21（19%）高于理论 6.25%（二项分布 p≈1.5%），未找到第二个放大器；修法后该用例不再依赖随机令牌内容，此路径已消除。
2. 同类脆弱构造全仓仅此一处（grep `slice(0, -1)` / `endsWith("A")` 于 test/ 只命中 auth-flow.test.ts:236）；scripts/payment-parity/fixtures.mjs:192-196 是解码后翻转字节，无此问题。
3. 负载下的子进程类测试仍是潜在抖动点：schema-migrations.test.ts:270 `execFileSync` 起 node、payments 夹具调 openssl；本轮 10 轮未出现。
4. vitest 配置 testTimeout/hookTimeout 均为 30000ms（backend/cloud-node/vitest.config.ts）；2× 超订下最慢单测 5.4s，余量充足。
5. 未复现的原始条件（true cargo test）本机不可得：PATH 无 cargo、rust/target 从未构建，故用等价 CPU 负载替代，已在第一节标注。
