# B8-12 订单/支付端到端生命周期与幂等重放防护

日期：2026-10-23（任务 task-74，B8-12）
范围：backend/cloud-node（Node 边缘）。全部用例走 fastify.inject，不监听端口、不连真实网关；出站渠道以桩替换，只断言调用参数与待签串。

## 一、结论

1. 五组场景（生命周期闭环 / 幂等重放 / 并发 / 退款边界 / 体限与参数上限）共 **34 个用例**全部通过：`npx vitest run test/order-lifecycle.test.ts test/order-lifecycle-edge.test.ts` → 2 files passed / 34 passed。
2. 状态机与 Java 侧同构：`PENDING → PAID → REFUNDED`，另有 `PENDING → CLOSED`；重复回调、错金额/错商户/错渠道/未知订单、未支付退款、重复退款、交易号跨订单复用均返回契约内错误码，订单与权益不变。
3. 幂等真值不是"事件去重"，而是「订单状态 + 渠道交易号 + version CAS」三重：同回调重放 3 次后状态/版本/权益/审计均只落一次（`order-lifecycle.test.ts:339`）；并发两笔不同交易号只落一次迁移，失败方 409 CONFLICT 而非 500（`order-lifecycle-edge.test.ts:106`）。
4. 测试不依赖墙钟：全部注入固定时钟 `LIFECYCLE_CLOCK_ISO=2026-10-23T02:30:00.000Z`（`order-lifecycle-harness.ts:57`），权益起止时间因此可逐字节断言。
5. 未闭合：内存仓储无事务、confirm 同步、退款先登记后调渠道、无后台对账/重试——见第七节。

## 二、状态机（backend/cloud-node/src/orders/service.ts）

```
             pay（绑定渠道，version+1）
  PENDING ──────────────────────────────► PENDING(provider,version=1)
     │                                           │
     │ 回调 CLOSED/TRADE_CLOSED/REVOKED           │ 回调 SUCCESS/TRADE_SUCCESS/TRADE_FINISHED
     ▼                                           ▼
  CLOSED                                     PAID(transactionId,version+1) ── ENTITLEMENT_GRANTED + 权益行
                                                 │
                                                 │ refundRequested=true（ADMIN refund，:285-290）
                                                 ▼ 渠道退款回调 SUCCESS（:171-180）
                                             REFUNDED ── 权益 revoked + REFUND_CONFIRMED
```

| 分支 | 代码位置 | 语义 |
| --- | --- | --- |
| 订单不存在 | service.ts:114-115 | 400 PAYMENT_VERIFICATION_FAILED（不区分不存在/伪造） |
| 渠道与订单绑定不一致 | service.ts:117 / :89-101 | 400（微信订单收支付宝回调等） |
| 非成功态（PROCESSING/ABNORMAL/CLOSED 退款） | service.ts:126-133 | 幂等返回当前视图 |
| PENDING + 关单态 | service.ts:135-144 | → CLOSED + ORDER_CLOSED 审计 |
| 未支付/支付中通知 | service.ts:145-155 | 幂等返回，不迁移 |
| 交易号缺失/超长/与既有不一致 | service.ts:160-169 | 400（`>100` 字符即拒） |
| 退款重复 | service.ts:172-173 | REFUNDED 直接返回视图 |
| 未申请退款/非 PAID 的退款回调 | service.ts:174 | 400 |
| 已 PAID/REFUNDED 的重复支付回调 | service.ts:182-183 | 幂等返回（不重复授予权益） |
| 交易号被其它订单占用 | service.ts:185-186 | 400 |
| 成功迁移 | service.ts:188-201 | version CAS 更新 + 权益行 + ENTITLEMENT_GRANTED |

## 三、幂等键与判重顺序

1. **订单号**：回调先 `findById`（service.ts:114），未知订单直接 400（`order-lifecycle.test.ts:420`）。
2. **渠道一致性**：`assertChannelMatches`（service.ts:89-101）先于金额/交易号判定，错渠道不会泄漏订单是否存在（`order-lifecycle.test.ts:412`）。
3. **状态幂等**：PAID/REFUNDED 早返回（service.ts:183），因此重放不 bump version、不新增权益、不新增审计——测试断言 version/entitlements/audits 三者不变（`order-lifecycle.test.ts:339`、`:368`）。
4. **交易号唯一**：`findByProviderTransaction`（service.ts:185）挡住"同一微信交易号确认第二笔订单"（`order-lifecycle.test.ts:434`）；落库侧对应唯一约束 `purchase_order_provider_transaction`（backend/cloud-node/migrations/1700000000000_baseline.sql:87）。
5. **version CAS**：`stores.orders.update(next, expectedVersion)`（backend/cloud-node/src/repos/orders.ts:226-234）版本不符抛 409 CONFLICT（apiErrors.conflict，backend/cloud-node/src/errors.ts:92）；并发失败方归宿即此（`order-lifecycle-edge.test.ts:158`）。
6. **副作用的原子性**：状态、权益、审计三写在同一次同步函数内完成（无 await 边界），单进程内存仓储下等价原子；见第七节第 1 条限制。

## 四、五组用例矩阵（34 例）

| 组 | 用例数 | 覆盖要点 | 位置 |
| --- | --- | --- | --- |
| 组1 生命周期闭环 | 10 | 微信/支付宝各一闭环 + 退款 + /me/entitlements revoked 过滤 + 订单视图 + pay 出站参数 + sync 查单 + 503 未配置 + 已支付再 pay 409 | order-lifecycle.test.ts:135-336（:136/:178/:208/:226/:246/:268/:287/:302/:318/:330） |
| 组2 幂等与重放 | 8 | 同回调重放 3 次只生效 1 次（微信/支付宝）、错金额、错商户、错渠道、未知 out_trade_no、错币种、交易号跨订单复用 | order-lifecycle.test.ts:338-446（:339/:368/:390/:403/:412/:420/:425/:434） |
| 组3 并发与 CAS | 4 | 同 tx 两笔并发均 200 只落一次、不同 tx 并发恰好一笔生效且失败方 409、并发退款一笔 200 一笔 409、仓储层过期 version 409 | order-lifecycle-edge.test.ts:86-171（:87/:106/:134/:158） |
| 组4 退款边界 | 5 | 未支付退款 409、重复退款 409、超额退款 400 且仍 PAID、非 ADMIN 403、不存在订单 404 | order-lifecycle.test.ts:448-522（:449/:460/:474/:505/:516） |
| 组5 体限与参数上限 | 7 | 微信/支付宝正例对照、form 参数 >10000 先于验签 400 INVALID_INPUT、同名多值 400、单值 10 万字符 400、路由体限 256B → 413 BODY_TOO_LARGE、未知订单 + 超大参数仍走门禁 | order-lifecycle-edge.test.ts:173-262（:174/:183/:195/:201/:213/:227/:258） |

夹具：`order-lifecycle-harness.ts`（`createLifecycleHarness` :173）用 `loadParityFixtures` 复用 B8-3c 的微信平台私钥与 APIv3Key，支付宝平台密钥对**当场自签**（scripts/payment-parity/fixtures.mjs 不导出支付宝平台私钥）并 patch `public-key-path`；授权域注入 `HOROSA_SHADOW_ADMIN_*` + bcryptCost 4；订单域与 admin 域共用同一批内存 stores（否则退款看不到订单）。

## 五、一条完整生命周期（脱敏实测输出）

```
POST /api/v1/orders            → {"id":"<uuid>","productId":"<uuid>","productName":"B8-12 生命周期会员","amountFen":9900,"status":"PENDING","createdAt":"2026-10-23T02:30:00Z"}
POST /api/v1/orders/{id}/pay   → {"provider":"wechat","scene":"native","orderId":"<uuid>","payload":{"stub":"pay","prepayId":"wx-prepay-stub"}}
POST /api/v1/payments/wechat/notify headers {"wechatpay-timestamp":"1792722600","wechatpay-nonce":"<12-char>","wechatpay-serial":"<platform-serial>","signature":"<rsa-sha256-base64>"} body 632B
                               → {"code":"SUCCESS","message":"成功"}
GET  /api/v1/orders/{id}       → {"id":"<uuid>","productId":"<uuid>","productName":"B8-12 生命周期会员","amountFen":9900,"status":"PAID","createdAt":"2026-10-23T02:30:00Z"}
GET  /api/v1/me/entitlements   → [{"id":"<uuid>","orderId":"<uuid>","productId":"<uuid>","startsAt":"2026-10-23T02:30:00Z","expiresAt":"2026-11-22T02:30:00Z"}]
POST /api/v1/admin/orders/{id}/refund → {"id":"<uuid>","productId":"<uuid>","productName":"B8-12 生命周期会员","amountFen":9900,"status":"REFUNDED","createdAt":"2026-10-23T02:30:00Z"}
GET  /api/v1/me/entitlements   → []
audits                         → ["ENTITLEMENT_GRANTED","REFUND_REQUESTED","REFUND_CONFIRMED"]
```

时间格式为 Java Instant 口径（无小数秒时 `Z` 直接结尾，不带 `.000`），由 `formatInstantLikeJava`（backend/cloud-node/src/lib/instant.ts）统一。

## 六、验证命令与实测

1. `cd backend/cloud-node && npx tsc -p tsconfig.json --noEmit && npx tsc -p tsconfig.test.json --noEmit` → exit 0。
2. `npx vitest run test/order-lifecycle.test.ts test/order-lifecycle-edge.test.ts` → Test Files 2 passed / Tests 34 passed，4.24s。
3. `npx vitest run` → **27 files passed | 1 skipped (28)、360 passed | 9 skipped | 1 todo (370)**，7.83s（基线 326 passed，本任务 +34）。
4. 负例自查（首轮）：34 例曾 27 passed / 7 failed，两类均为测试写错而非实现缺陷——把 version 当成"永远 0→1"（pay 已先 bump 一次，支付成功应为 2）、把支付宝回调发到默认绑定微信的订单上；已改为相对断言（pendingVersion+1）与 `boundOrder("alipay","page")`。
5. 临时 digest 测试 `test/_digest.test.ts` 已删除（ls 确认 No such file）；未改动 src/app.ts 默认装配表。

## 七、未闭合风险

1. **仓储无事务**：`confirm` 全同步（service.ts:113-202），状态/权益/审计三写在内存 Map 上，单进程下靠 `lock()` 串行；当前 stores 仍是内存实现（PG 适配器未接入），跨进程无原子性，落 PG 后需要真实事务或状态机 + 唯一约束兜底。
2. **并发失败方返回 409 CONFLICT 而非业务码**：不同交易号并发失败的二次回调拿到 `CONFLICT`（repos/orders.ts:226-234），渠道侧重试会再打一次；契约允许，但运维上无法区分"可重试"与"被替换"。
3. **退款先登记后调渠道**：`refundRequested` 先写（service.ts:285-290）再 await 渠道，渠道失败靠内存回写抵消（注释 :286 声称等价 Java `@Transactional` 回滚）；落库后必须改真事务或补偿任务。
4. **无事件级去重**：微信/支付宝回调都不带可去重的通用事件 ID，幂等完全依赖订单状态与交易号；同一订单同一交易号的"并发首笔"在内存锁外仍会双写风险，只有 version CAS 兜底。
5. **审计表无幂等键/唯一约束**：重复审计目前只能靠状态早返回（service.ts:183）预防，并发下若绕过锁会重复 `ENTITLEMENT_GRANTED`；建议在 audits 上加 (target, action) 唯一或幂等键。
6. **超额退款语义**：走 `PAYMENT_VERIFICATION_FAILED` 400（`order-lifecycle.test.ts:474`）而非 `ORDER_NOT_REFUNDABLE` 409——与 Java `ProviderGateway.wechatConfirmation` 的金额校验同源，属契约现状而非缺陷，但客户端提示会落到"验签失败"。
7. **无重试/对账/定时补偿**：出站失败只回 502/503，无后台补单；进程重启后 `refundRequested` 悬挂订单无人推进。
