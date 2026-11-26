# Horosa Mobile 迁移状态一页纸（2026-10-23）

> 本页只回答三件事：**迁到哪了、还差什么、怎么自己验**。
> 数字一律取自本机实测或产物自带 `generatedAt` 快照；没取到的写「未取数：<原因>」，不估算、不补白。
> 机器生成口径以 `docs/parity/2026-10-23-alignment-scorecard.md` 为唯一真值（`--check` 逐字符比对，手改即红）。

## 0. 一页结论

| 方向 | 现状数字 | 证据 |
| --- | --- | --- |
| ① Rust + Node 后端 | Rust `127.0.0.1:8090` 已实现 22 条 `.route()`（27 个 method+path）：计算 + 本地 SQLite 档案，无 auth/订单/支付/AI/管理；Node `cloud-node` 38/38 operation 装配且 e2e 38/38 通过；Spring `8088` 仍是商业 BFF（162 端点冻结面，其中 38 条与契约同形） | `rust/horosa-service/src/lib.rs:72-133`；`node scripts/e2e/cloud-smoke.mjs`；`node scripts/audit/gen-openapi.mjs --check` |
| ② 40 kind 输出对齐 | 契约 40 kind（`has_legacy` 40）；kind 金标 39/40 kind · **1168/1168 例全绿**；唯一无 BFF 金标的 `lingqijing` 走 D 类 sha256 钉死 + 逐例对拍；端点级回放 **1/115** 才是红的 | `rust/horosa-contract/src/lib.rs:775-791`；`.artifacts/bff-golden-report.json`；`docs/parity/2026-10-23-endpoint-goldens-replay.md:4` |
| ③ 前端 UI 一致性 | 渲染面 8 门全过、40/40 行 PASS；结论字段满额 27/40；web 单测 508 文件 / 4474 用例（文档记录，本轮未重跑） | `node scripts/audit/renderer-dod.mjs --check`；`docs/architecture/2026-10-22-rust-node-program.md:97` |
| ④ 目录模块化 | 40 kind 已拆 22 个独立文件（`kinds/<bucket>/<kind>.rs` 存在且 dispatch 已切），剩 18 个仍留在 `calculate_legacy_at` 大文件内 | `node scripts/audit/technique-dod.mjs --check`（`rows=40`）；`docs/architecture/2026-10-23-type-migration-plan.md` |

**一句话**：计算层已经 40/40 可分发、39/40 有金标且 1168 例全绿；剩下的红全部在「端点级回放 / 跨目标 ABI / 影子对拍 / 云 B8 生产接线」，不在计算正确性本身。

## 1. 三分钟自验（8 条命令）

全部在仓库根目录跑；耗时为 2026-10-23 本机实测墙钟（Windows 11 + Node 20、`RUSTC_WRAPPER` 未装 sccache 时需先 `export RUSTC_WRAPPER= CARGO_BUILD_RUSTC_WRAPPER=`）。

| # | 命令 | 期望输出 | 耗时 |
| --- | --- | --- | --- |
| 1 | `node scripts/audit/gen-openapi.mjs --check` | `[contract] ✓ 一致：paths=32 条（operations=38，controllers=8）` + 基准冻结面=162 / 全量 200 | <1s |
| 2 | `node scripts/audit/alignment-scorecard.mjs --check` | `OK --check 一致（N 行）`，exit 0 | <1s |
| 3 | `node scripts/audit/technique-dod.mjs --check` | `CHECK PASS all`；`docLines=100 rows=40` | ~2s |
| 4 | `node scripts/audit/renderer-dod.mjs --check` | `CHECK OK: 8 门全通过，看板未漂移` | ~1s |
| 5 | `node scripts/audit/cloud-spring-shape.mjs --check` | `check: PASS — 与 baseline 一致（38 ops，DIFF 0，UNPARSED 4）` | <1s |
| 6 | `node scripts/parity/d-run.mjs` | `PASS 7 / FAIL 0 / SKIP 0`（liuyao、zeri、sanshi、yizhangjing、suzhan 949、fengshui、lingqijing 5 节） | ~2s |
| 7 | `node scripts/payment-parity/run.mjs` | `[summary] total=34 agree=34 disagree=0`（会重写 `docs/parity/2026-10-22-payment-parity.md`） | ~9s |
| 8 | `node scripts/e2e/cloud-smoke.mjs` | `38/38 PASS`（public 3 / auth 26 / external 7 / validation 2）+ 404/405 + 端口释放 PASS；需 `backend/cloud-node/node_modules` | ~2s |

> 注：第 2 条断言的是「盘上记分卡与重生成结果逐字符一致」；他人在重跑 ABI / 金标产物时时间戳会漂移、该门短暂变红，`--write` 重生成即恢复（只有数字变化才需要关注）。

未纳入上面 8 条的硬门（都红或耗时数分钟，单独跑）：
- `cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test endpoint_goldens` → **期望红**：`0 passed; 1 failed`（114/115 例未对齐，见 §3.1）。
- `cargo run -p xtask -- verify-goldens` → 期望 `GOLDEN_TOTAL=1168`、0 failed；**未计时**：本轮未重跑（会覆写 `.artifacts/bff-golden-report.json`，且编译+运行分钟级；历史 779 例口径为 3m39s 编译 + 167.75s 运行，见 `docs/architecture/2026-10-21-m0-baseline.md:15`）。
- `bash scripts/ci/m0.sh` 全链路 → **未计时**：本轮只单独跑了它的「契约快照」与「云边缘 e2e」两项，未跑全量（含 51 用例 vitest、1168 例金标重跑、tsc 与 vite build）。

## 2. 九面对齐表

数据源：`docs/parity/2026-10-23-alignment-scorecard.md`（2026-10-23 重生成后的 §1 表）。

| # | 面 | 现状 | 门禁命令 | 缺口文档 |
| --- | --- | --- | --- | --- |
| ① | 契约分发（kind 可达） | 40/40 OK | `node scripts/audit/gen-openapi.mjs --check` | `docs/contract/openapi.v1.json` |
| ② | kind 级金标 | 39/40 kind · 1168/1168 OK | `cargo run -p xtask -- verify-goldens` | `docs/parity/2026-10-23-technique-dod-board.md` |
| ③ | 专属测试（每 kind 一个入口） | 40/40 OK | `node scripts/audit/technique-dod.mjs --check` | 同上 |
| ④ | 拆分（一技法一文件、dispatch 已切） | 22/40 WARN | 同上 | `docs/architecture/2026-10-23-type-migration-plan.md` |
| ⑤ | 端点级金标（回放） | 1/115 WARN | `cargo test ... --test endpoint_goldens` | `docs/parity/2026-10-23-endpoint-goldens-replay.md` |
| ⑥ | 渲染面（入口/面板/取数/结论字段） | 40/40 行 PASS · 字段满额 27/40 | `node scripts/audit/renderer-dod.mjs --check` | `docs/parity/2026-10-23-renderer-dod-board.md` |
| ⑦ | 跨平台 ABI（native vs wasm32） | 611/1022 逐字节相等 WARN（报告标 stale） | `node scripts/abi/build-wasm.mjs` → `node scripts/abi/parity-node.mjs`（本轮未跑） | `docs/parity/2026-10-23-cross-target-abi.md` |
| ⑧ | 影子对拍（Spring 8088 vs Node 8091） | 16/38 一致 WARN | `node scripts/shadow-parity/run.mjs`（需双服务真跑，本轮未跑） | `docs/parity/2026-10-23-shadow-parity-merged.md` |
| ⑨ | 云边缘契约（cloud-node） | 38/38 operation 装配（32 path） | `node scripts/e2e/cloud-smoke.mjs` | `docs/parity/2026-10-23-cloud-e2e-smoke.md` |

口径提醒：`状态` 只表达「本面是否全绿 / 产物是否齐全」，不表达总进度；`UNKNOWN` 只代表缺产物，**不当作通过**。

## 3. 六大缺口（都需要决策或外部条件，不是写代码就能关）

1. **端点级金标 114/115 红**：`predict-pd` 0/14、`predict-native` 0/62、`pc-operations` 1/39。回放走真实 HTTP 层、比较语义与 1168 例 kind 金标同源，**未放宽、未跳过任何一例**（`docs/parity/2026-10-23-endpoint-goldens-replay.md:4`）。
2. **技法拆分 22/40**：剩 18 个 kind 还挤在 `calculate_legacy_at` 大文件里，A/B/C/D 四类的完成判据与逐技法任务见 `docs/architecture/2026-10-23-type-migration-plan.md`。
3. **wasm libm 有界**：采取 native 保真 + wasm 有界双轨制，不做全局 libm 替换；账本 611 逐字节 / 0 星历阻塞 / 1 边界例 / 410 数值容忍，abs ≤ 1.6897357467404728e-7 度、ISO Δ ≤ 2e-6s（`docs/parity/2026-10-23-cross-target-precision-policy.md:7-14`）。
4. **Postgres 从未真连**：全部 SQL 只在假库上执行，无 psql、Docker daemon 未运行（`docs/architecture/2026-10-23-b8-13-production-wiring.md:60`；`2026-10-23-b8-2-schema.md:5`「真连库执行未验证」）。
5. **灰度未闭环**：无法按路径灰度（`deploy/Caddyfile:9-11` 单一上游、`rollback.conf` 不存在、`HOROSA_EDGE_MODE` 无代码读取），且两套服务不共库（`docs/architecture/2026-10-23-b8-5-cutover.md:165-166`）。
6. **支付对账缺失**：出站 5xx/超时无重试，sync 只做单次查单，无对账任务、无证书/密钥轮换（`docs/architecture/2026-10-23-b8-3c-outbound.md:155`；`2026-10-23-b8-12-order-lifecycle.md:96`「无重试/对账/定时补偿」）。

## 4. 五条红线（违反则数字全部失效）

1. **禁白名单**：除 `lingqijing`（无 BFF 金标，D 类）外不设 kind 豁免（`docs/architecture/2026-10-22-rust-node-program.md:114`）。
2. **禁放宽比较器**：比较语义与 1168 例金标同源，不为过门改容差（同上 :114；`2026-10-23-endpoint-goldens-replay.md:4`「未放宽」）。
3. **禁改金标**：`rust/server-rs/tests/goldens/` 是唯一真值，实现向金标靠拢，反向修改即作弊（同上 :114）。
4. **SKIP 不算绿**：门禁必须显形 `SKIP 0`（`d-run` 输出）或「未跳过任何一例」，缺产物记 `UNKNOWN` 而不是 PASS（`2026-10-23-endpoint-goldens-replay.md:4`）。
5. **提交必须带 pathspec**：`git commit -F - -- <paths>`，禁止 `git add -A` 式整仓提交（`docs/architecture/2026-10-22-rust-node-program.md:118`、`docs/architecture/2026-10-23-type-migration-plan.md:118`）。

## 5. 阶段进度（M0–M7 / B8 / D 类）

| 阶段 | 状态 | 依据 |
| --- | --- | --- |
| M0 基线 | 已完成（提交 `d720be6`；当时 779 例 / 38 已迁移，`qizhengkin` pending） | `docs/architecture/2026-10-21-m0-baseline.md` |
| M1 迁移（legacy 计算迁入 Rust） | 已完成：39 kind 有 BFF 金标、1168 例全绿；`lingqijing` 无金标走 D 类 | `docs/architecture/2026-10-21-m1-migration.md:6`（含 2026-10-22 更新行） |
| M2 axum 服务（8090） | 已完成（22 `.route()`，27 method+path） | `docs/architecture/2026-10-21-m2-service.md` |
| M3 SQLite 档案 | 已完成（`migrations/0001_core.sql`，archives/versions/profiles/tags/backups） | `docs/architecture/2026-10-21-m3-storage.md` |
| M4 async/job/SSE/分页 | **未做**：`mode=async` 一律 501 `ASYNC_NOT_READY` | `2026-10-21-m2-service.md:29,48` |
| M5 AI 本地 | **未做**：Rust 8090 无 ai 路由（provider CRUD/keychain/SSE/analyses/preview 全缺） | 设计见 `docs/superpowers/specs/2026-10-21-rust-offline-backend-design.md:2928,2982`（§12.7） |
| M6 安装包/进程树/签名 | 未记录；`/api/v1/version` 的 `assets` 仍为 `null`（M6 前不伪造） | `2026-10-21-m0-baseline.md:75,86,97` |
| M7 删兼容壳 | 未做：`horosa-server` 仍是 `pub use horosa_service::*` 薄壳 | `2026-10-21-m2-service.md:11` |
| B8 云边缘 | 路由/装配完成（38/38 e2e 绿），生产接线未闭环：PG 未真连、灰度未闭环、对账缺失 | §3.4–3.6 |
| D 类（纯前端 JS） | 7 族对拍全 PASS（含 suzhan 949 例、lingqijing 5 节一致） | `node scripts/parity/d-run.mjs` |

## 6. 文档索引（25 篇，按四类）

**架构（7）**
- `docs/architecture/2026-10-22-rust-node-program.md` — 总纲领：A–E 阶段、固定口径、红线
- `docs/architecture/2026-10-23-type-migration-plan.md` — A/B/C/D 四类边界、目标目录、模块化 DoD
- `docs/architecture/2026-10-21-m0-baseline.md` — M0 基线快照（含历史 779 例口径）
- `docs/architecture/2026-10-21-m2-service.md` — 8090 axum 服务面与 M4/M7 边界
- `docs/architecture/2026-10-21-m3-storage.md` — SQLite 档案/版本/备份
- `docs/architecture/2026-10-23-b8-5-cutover.md` — 灰度与 Spring 下线前置条件
- `docs/architecture/2026-10-23-b8-13-production-wiring.md` — 生产接线（PG/环境变量/密钥）

**对齐审计（7）**
- `docs/parity/2026-10-23-alignment-scorecard.md` — 九面记分卡（机器生成，唯一口径）
- `docs/parity/2026-10-23-technique-dod-board.md` — 40 kind 逐行看板（拆分/门禁/测试/断言）
- `docs/parity/2026-10-23-renderer-dod-board.md` — 渲染面 8 门看板
- `docs/parity/2026-10-23-endpoint-goldens-replay.md` — 端点回放 114/115 红
- `docs/parity/2026-10-23-cross-target-precision-policy.md` — 跨目标精度双轨制账本
- `docs/parity/2026-10-23-cross-target-abi.md` — C ABI v2 导出表与同源验证
- `docs/parity/2026-10-23-shadow-parity-merged.md` — 影子对拍 16/38 合并报告

**参考真值（6）**
- `docs/parity/2026-10-23-reference-architecture.md` — 参考工程结构（四类计算位置）
- `docs/parity/2026-10-23-b-class-truth.md` — B 类（Python 厂商引擎）真值
- `docs/parity/2026-10-23-c-endpoint-truth-pack.md` — C 类端点真值包
- `docs/parity/2026-10-22-lingqijing-golden-probe.md` — lingqijing 无 BFF 金标的证据链
- `docs/architecture/2026-10-23-cloud-spring-shape-audit.md` — 38 ops 形状审计基线
- `docs/architecture/2026-10-20-legacy-endpoint-coverage.md` — 旧 BFF 162 端点冻结面来源

**验证记录（5）**
- `docs/parity/2026-10-22-payment-parity.md` — 支付对拍 34/34（生成物）
- `docs/parity/2026-10-23-d-parity-harness.md` — D 类 7 族对拍装置
- `docs/parity/2026-10-23-wasm-ephemeris-landed.md` — wasm 星历交付记录
- `docs/parity/2026-10-23-cloud-e2e-smoke.md` — 云边缘 38 operation e2e
- `docs/parity/2026-10-23-interaction-contract.md` — 交互契约（前端↔后端调用面）

附：契约本身 `docs/contract/openapi.v1.json`（38 operation / 32 path，`gen-openapi.mjs --check` 冻结）；仓库卫生规则见 `docs/architecture/2026-10-23-repo-hygiene.md`。
