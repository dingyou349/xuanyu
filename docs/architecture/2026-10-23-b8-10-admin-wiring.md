# B8-10 管理台数据面接线（P1/P2）

日期：2026-10-23

## 一、缺口（影子对拍确认的两个真实缺陷，不是数据基线差异）

1. **P1 集合端点恒空**：backend/cloud-node/src/app.ts:154（修复前）只传 `{ resolvePrincipal }`，routes/admin.ts:266 的 `options.stores ?? createMemoryAdminStores(...)` 现场新建一套空仓储 → GET /api/v1/admin/users、GET /api/v1/admin/orders 永远 `[]`，POST /api/v1/admin/users/{id} 的 PATCH status 落在影子表里、对真实登录无效。
2. **P2 商品仓双实例**：同一回落让 POST /api/v1/admin/products 写进 admin 模块自己的 Map，而 GET /api/v1/products 读 orders.stores.products → 后台刚建的商品前台看不到；用户下单该商品 → 404（商品不存在）。
  两处共同根因是**装配层缺注入**，不是业务逻辑错：admin 路由仓储接口（routes/admin.ts:160 `AdminStoreParts`）本就为复用设计，只是没人传。
## 二、装配图（改后）

~~~text
createApp()                                                        src/app.ts:89-246
├─ createAuthRuntime()          → auth.users / auth.sessions             (:118)
├─ createOrderRuntime()         → runtime.stores.{orders,products,audits}, .handlers, .sink (:122)
├─ createAdminHandlers({                                                (:157-166)
│     resolvePrincipal: auth.resolvePrincipal,
│     stores: createAdminStores({ users: auth.users, sessions: auth.sessions,
│       orders: orders.stores.orders, products: orders.stores.products, audits: orders.stores.audits })
│   })
└─ implemented 默认表 = health 1 + payments 2 + orders 8 + auth 5 + charts 8 + predict 2
                        + pc 2 + ai 6 + admin 4 = 38                     (:175-204)
   registerContractRoutes + 启动断言 routes.length === 38                 (:205-212)
~~~

- users/sessions 只来自 auth（一次注册即可在后台看到，PATCH status 立刻影响 /api/v1/me）。
- orders/products/audits 只来自 orders 运行态（商品、订单、审计三张表全局唯一）。
- `createAdminStores`（src/routes/admin.ts:169-179）是**原样透传 + Object.freeze**，不复制、不包装、不延迟初始化；四个仓储类型在 AdminStoreParts:160-166 逐一约束。

## 三、改法（6 文件）

1. src/repos/users.ts:55 `listAll(): readonly UserRow[]`（createdAt desc，AdminController.java:41 语义）、:61 `updateStatus(id,status): UserRow`（id 不存在 → apiErrors.notFound()，AdminController.java:41-42）；内存实现 :82 / :85。
2. src/repos/sessions.ts:51 `revokeAllForUser(userId): number`、:53 `entries(): readonly SessionRow[]`（AdminController.java:42-43）；内存实现 :112 / :121。
3. src/repos/orders.ts:98 `listAll(): readonly OrderRow[]`（order by createdAt desc，AdminController.java:48-54）；内存实现 :212。
4. src/orders/runtime.ts:66 运行态暴露 `readonly stores: OrderStores`（原来只在闭包里，:83 是 options.stores ?? createMemoryOrderStores()）→ :137 一起 return，管理台因此能取到**同一实例**。
5. src/routes/admin.ts:160 AdminStoreParts / :169 createAdminStores 新增；回落逻辑保留（:266），只把注释改成「仅供本文件独立测试」。
6. src/app.ts:157-165 显式注入（前置注释 :154-156 记 P1/P2 与修复前后果）。

## 四、测试矩阵（test/admin-wiring.test.ts，5 用例，全部 fastify.inject，不监听端口）

| # | 用例 | through-line（证据链） | 修复前 |
| --- | --- | --- | --- |
| 1 | admin/users 看到注册用户，键集恰为 displayName/email/id/role/status | POST /auth/register → auth.users → GET /admin/users | 红（[]，无该 id） |
| 2 | 普通用户 GET /admin/users → 403 FORBIDDEN | principal 同一条链路，admin 只是 requireAdmin 后置 | 绿（与注入无关） |
| 3 | PATCH status=DISABLED → 视图 DISABLED 且该用户 GET /me 立刻 401 | admin 写 users 仓 → auth 的 requireActiveUser（AccountService.java:127-128）| 红（/me 仍 200） |
| 4 | POST /admin/products(2599) → GET /products 同 id/amountFen/durationDays | admin → orders.stores.products → 商品列表 | 红（列表无该品） |
| 5 | 下单后 GET /admin/orders 见该订单（productName/amountFen/status PENDING/createdAt 与下单响应逐字相等）| POST /orders → orders.stores.orders → GET /admin/orders | 红（[] 或 404） |

- ADMIN 身份来自 src/testing/shadowSeed.ts:66-67 的 HOROSA_SHADOW_ADMIN_EMAIL/PASSWORD 种子（与影子对拍同一条路径）；beforeAll 设 env、afterAll 还原，vitest forks 保证了隔离。
- **负例实测**：把 app.ts 的 stores 注入删掉（复原旧装配）→ `Test Files 1 failed | Tests 4 failed | 1 passed`，唯一仍绿的是 #2（它只依赖 resolvePrincipal）；#5 的失败点是 `expect(ordered.statusCode).toBe(200)` 得到 404（商品在另一张表，下单即 404）。脚本 .artifacts/flake/task-71-negative.sh。

## 五、验收（真实输出）

~~~text
$ cd backend/cloud-node && npx tsc -p tsconfig.json --noEmit      → SRC_TSC=0
$ npx tsc -p tsconfig.test.json --noEmit                          → TEST_TSC=0
$ npx vitest run
  Test Files  25 passed | 1 skipped (26)
       Tests  326 passed | 9 skipped | 1 todo (336)
  基线（改动前）：24 files passed | 1 skipped、321 passed | 9 skipped | 1 todo → +1 文件 / +5 用例，无回归
$ npx vitest run test/admin-wiring.test.ts                        → 5 passed
~~~

## 六、已知偏差与风险

1. 内存仓储仍是单进程内存：注入修的是**实例一致性**，跨进程/重启仍会丢（B8-4 PG 适配器落地后自动收敛，见 src/orders/runtime.ts:83 注释）。
2. admin 的 users 视图故意不含 createdAt（AccountService.java:44-56 只有 5 键），与 Java 一致；不要为了「信息更全」加字段。
3. GET /admin/orders 无分页（AdminController.java:48-54 同样全量），用户量大时是全表扫描；落 PG 时需要 `order by created_at desc limit`。
4. audits 只接了 orders 运行态那一个 AuditSink；auth 域审计（登录失败等）目前不落库，属已知缺口，不在本任务范围。
5. 本任务不改契约与桩计数（38/38 全实现），网关注册表 38 条不变；app.ts 其它域装配顺序未动。
