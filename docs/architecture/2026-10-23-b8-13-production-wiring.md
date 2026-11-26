# B8-13 cloud-node 生产化收口：PG 适配器 / 契约测试 / fail-fast / 灰度骨架

日期：2026-10-23
范围：backend/cloud-node/src/repos/pg/**、backend/cloud-node/test/**、backend/cloud-node/src/config.ts、src/main.ts、deploy/edge/**。未改 src/app.ts 装配表、未删内存实现、未连任何真实数据库。

## 一、结论

1. 五组仓储（users / sessions / orders·entitlements·audits·products / saved_charts / ai_jobs·ai_admissions）都有了**参数化 SQL** 的 PG 适配器，端口类型与内存实现完全同形（同步端口 → AsyncRepository<T> 的 Promise 映射）。
2. 用「假 Driver + 真实 migrations 解析器」把 9 张表 87 列钉在 DDL 上：40 条契约用例在内存与假库上各跑一遍，8 条列名自检把 INSERT 列集与 DDL 逐表对齐。
3. 生产 fail-fast 与按路径灰度骨架落地；**没有任何一条链路连过真 Postgres**（本机无 psql、Docker daemon 未运行），未验证项见第九节。

## 二、适配器设计（src/repos/pg/）

| 文件 | 内容 |
| --- | --- |
| driver.ts | 结构接口 PgDriver（:39，不 import pg，零新依赖）+ TEXT_COLUMN_OIDS/parsers（:56，timestamptz/date 按原文返回字符串）+ instantParam（:75，复用 lib/instant.ts 的 Java Instant 口径）+ uniqueConflict（:144，23505 → 409 CONFLICT） |
| users.ts | PG_SQL_USERS（:26，5 条：按 email/id 查、INSERT … RETURNING、listAll、updateStatus）+ createPgUserRepository（:53） |
| sessions.ts | PG_SQL_SESSIONS（:27，7 条）+ createPgSessionRepository（:54）；revokeAllForUser 用 affectedRows 区分 404 |
| orders.ts | PG_SQL_ORDERS（:58，19 条：商品/订单/权益/审计）+ createPgOrderStores（:148）；update 用 WHERE id=$1 AND version=$2 + version=version+1，0 行再查 version 区分 404/409 |
| charts.ts | PG_SQL_CHARTS（:31，8 条）+ createPgChartRepository（:100）；3 个 json 列原样传字符串，杜绝二次 parse→stringify |
| aiJobs.ts | PG_SQL_AI_JOBS（:29，9 条）+ createPgAiJobRepository（:104）；save 先 UPDATE 0 行再 INSERT |
| index.ts | createPgRepositories（:24）+ 再导出（:34-38） |

关键决策：① 只用 $n 占位符（无字符串拼接）；② timestamptz 走 query 级 typeParser 返回原文，再由 parseInstant 转 Date，避免时区二次解释；③ json 列写 JSON 文本、读原样字符串（保 1.0/键序）；④ 端口保持同步形状，PG 侧统一返回 Promise，运行期接线（在线程/请求上选实现）留给 B8-14。

## 三、假 Driver 契约测试（test/fake-pg.ts:357、test/repo-contract.test.ts）

假 PG 只实现适配器真实用到的那一小撮 SQL（parseStatement 是唯一入口 test/fake-pg.ts:104）：SELECT/INSERT/UPDATE/DELETE、count(*) AS n、IN/比较运算符、多列 ORDER BY、LIMIT、RETURNING、col=col+1。它执行**真实 DDL 解析出的**表/列/约束（test/sql-schema.ts:38/50/96）：表列不存在即报错、NOT NULL 23502、UNIQUE（含复合与主键）23505——所以适配器的 23505→409 这条链是真被走到的，不是 mock 返回。

契约用例 40 条（5 组 describe：test/repo-contract.test.ts:76/133/181/345/433），同一批断言分别跑 [{id:"memory"},{id:"pg(fake)"}]：users 7 / sessions 7 / 订单域 10 / saved_charts 8 / ai_jobs 8。覆盖读写全路径、唯一冲突 409、乐观锁 409+404、排序（timestamptz 按时刻、多列 DESC）、LIMIT 100 截断、JSON 字节往返（'{"z":1,"a":2.0}' 不塌陷）、SQL 绑定断言（fake.queries 里 $1 绑的是 id、text 不含字面 email）。

## 四、迁移列名自检（test/schema-columns.test.ts，8 例）

· 五个 PG_SQL_* 组非空且无重复语句；· 每条 SQL 能被唯一入口解析；· 语句目标表存在于 migrations；· 语句引用的每个列都在 DDL（SELECT 列 / WHERE / ORDER BY / SET / RETURNING / INSERT 列）；· $n 从 1 连续；· **每张迁移表的 INSERT 覆盖该表全部列**（新增列没进适配器即红）；· 每表主键为 id；· SQL 字面量只出现在 PG_SQL_* 常量里（剥块注释后扫 src/repos/pg/*.ts 的反引号字面量，防实现/自检两套 SQL）。

## 五、生产 fail-fast（src/config.ts:88/94、src/main.ts:9）

NODE_ENV=production 时 requireProductionSettings 校验 HOROSA_JWT_SECRET、HOROSA_CORE_URL、HOROSA_CORE_SIGNATURE_KEY：缺项 → ConfigError（code CONFIG_INVALID）并**一次列出全部缺项**，进程启动即退出；空白字符串按缺失处理；非 production 直接返回 []。main.ts:9 在 loadConfig 之前调用。测试 test/production-settings.test.ts 5 例（全缺/缺一项/空白/齐全/非生产）。

## 六、灰度骨架（deploy/edge/，未部署）

Caddyfile.gray：`import {$HOROSA_EDGE_ROUTES:routes-off.conf}` + 兜底 handle 回 Spring 8088；routes-off.conf=全量回 Spring（回滚态），routes-split.conf=按前缀切 Node 8091（orders*/me/entitlements/products/payments*/auth*）。设计稿三模式里 off/split 有配置，**shadow 未实现**（需按请求双打+比对中间件，当前无代码读取 HOROSA_EDGE_MODE）。回滚=换一行 HOROSA_EDGE_ROUTES 或删一个 handle 块 + reload。切流顺序与前置条件见 deploy/edge/README.md。

## 七、验证实测（2026-10-23，本机）

```
cd backend/cloud-node && npx tsc -p tsconfig.json --noEmit      → SRC_TSC_EXIT=0
cd backend/cloud-node && npx tsc -p tsconfig.test.json --noEmit → TEST_TSC_EXIT=0
cd backend/cloud-node && npx vitest run → Test Files 30 passed | 1 skipped (31)
                                          Tests 413 passed | 9 skipped | 1 todo (423)
node scripts/audit/schema-parity.mjs --check → schema-parity: OK（错误 0 条）, warning 6 条（均为设计稿多出的查询索引）
新增用例：repo-contract 40（pg/memory 各 20）、schema-columns 8、production-settings 5
```

负例（自检真的会红）：把 baseline.sql 的 accounts.display_name 改成 display_xname → schema-columns 2 例失败，
消息为 "PG_SQL_USERS.selectByEmail 引用了不存在的列 accounts.display_name"；还原后文件 md5 与备份一致、audit exit 0。

## 八、未闭合项与风险

1. **从未连过真 Postgres**：无 psql、Docker daemon 未运行；全部 SQL 只在假库上执行。真库差异（类型解析、NULL/空串、事务隔离、权限）未验证。
2. **node-pg-migrate 未安装**：package.json 无 pg 依赖，离线未改 lockfile；迁移文件只能人工 psql 跑（见 backend/cloud-node/migrations/README.md）。
3. **没有连接池/事务/重试**：每个方法独立 query；订单状态机在 PG 版本里靠 version 乐观锁，但跨表（orders+entitlements+audits）不是原子事务——与内存实现同样不原子，切真库前必须补事务。
4. **json 列无宽度约束**：Java 侧 8MiB（Limits.java:5），PG json 列可无限大，超限只能在 Node 应用层拦。
5. **Spring 回滚写 json 列**需 JDBC stringtype=unspecified（推测，未实测）；application.yml:20 仍是 ddl-auto=update，未按设计稿改 validate。
6. **灰度观测缺失**：无 Vary / X-Horosa-Edge 响应头、无按路径指标；Caddy 配置一次都没 validate 过。
7. 运行期装配未接线：createPgRepositories 目前只有测试调用，app.ts 仍用内存 stores（按任务书禁改默认装配表，留给 B8-14）。
