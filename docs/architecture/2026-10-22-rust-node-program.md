# Horosa Mobile 后端重构与全量对齐执行纲领（Rust + Node）

- 日期：2026-10-22
- 参考工程（只读真值）：`C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows`
- 代码根：`horosa-mobile`（HEAD 801443f，工作区干净）
- 用户指令（2026-10-22，原话）："按顺序执行，后端用rust+node来实现，核心的玄学算法，跟 C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows 项目完全对齐，并且具备完善的输出测试，保证所有功能的输出结论和其完全一致，并且完善前端交互和UI一致性"

## 一、架构决定（本纲领的前提）

| 层 | 技术 | 职责 | 现状 |
|---|---|---|---|
| 计算核心 | Rust（22 crates） | 40 kinds 排盘/推运/卜术计算，单一契约 `rust/horosa-contract` | 已有，39/40 kind 有金标 |
| 本地服务 | Rust axum（`rust/horosa-service`，8090） | 本地 API 22 路由、离线档案/备份/标签 | 已有，无鉴权 |
| 云边缘 | **Node/TS（新增）** | 账号、订单、权益、支付回调、AI 代理、管理后台 | Spring 现有 8 控制器 40 端点，将迁 Node |
| 壳 | Tauri / Android / Harmony / Web | UI 与三端桥（invoke / WebMessage / javaScriptProxy） | 已有 |

**决策变更**：`docs/superpowers/specs/2026-10-21-rust-offline-backend-design.md` 的 D10（云边缘留 Java）被 B8 文档取代；Rust 不承担支付，Node 承担云边缘。

## 二、阶段与执行顺序

| 阶段 | 内容 | 负责人 | 任务 | 验收口径 |
|---|---|---|---|---|
| A | 契约冻结：Spring 40 端点 → `docs/contract/openapi.v1.json`（162 行口径）+ 生成 `web/src/platform/contract/api.v1.ts` | contract | task-7 | `gen-openapi --check` 退出 0、`tsc --noEmit` 通过、契约 staleness 测试通过 |
| B | B8 设计文档：目录/数据模型/鉴权/支付/AI/灰度/回滚；改写 D10 | docs-ports | task-8 | 文档自洽、数字有 file:line、D10 标记完成 |
| C | 支付对拍：Node 验签/解密 vs Java `ProviderGateway`，正例一致、反例全拒 | backend-java | task-9 | `node scripts/payment-parity/run.mjs` 退出 0 + 报告矩阵 |
| D | 输出对齐底账：40 kinds × 金标 × 162 端点覆盖审计，结论断言建议表 | rust-engine | task-10 | 表格可复现、缺口清单可直接转任务 |
| E1 | 前端骨架/交互审计：30 主菜单可达性、子页签、页头动作、主题/帮助 | web-shell | task-11 | 证据 file:line 的缺口表 + P0 判定 |
| E2 | 技法渲染审计：面板/取数真实性/双入口收敛 | web-render | task-12 | 收敛清单 + 未取数清单 |

顺序执行 A→B→C；D/E 审计并行（只读，不阻塞）。D 审计完成后进入 **D2 补金标批次**，E 审计完成后进入 **E3 UI 收口批次**。

## 三、"完全对齐"的三层口径

1. **金标逐字节相等（已有基线）**：`rust/server-rs/tests/goldens/*.json.gz`，779 用例 / 39 kinds；`bff_goldens.rs` 的比较是精确比较（键集合、数组长度与元素、字符串、f64 数值，仅 `-0.0==0.0`、`1==1.0`），排除 `calculatedAt`/`coreVersion`。生成器：`scripts/generate-bff-goldens.py`（离线跑 legacy BFF 8088 + 固定核心，一次性录制）。
2. **覆盖补齐**：lingqijing（唯一无金标 kind）+ 20 条 MISSING 端点（`/calc/*`、`/predict/pd`、`/common/naying`、`/gua/desc`、`/jieqi/year`、`/liureng/runyear`、`/planetarium/state`、`/qizheng/moira`、`/astroextra/returns` 等）——逐条决定"补金标 / 标 N/A 并记录理由"。
3. **结论级断言**：对每 kind 抽语义字段（四柱、命宫主星、值符值使、牌序与结论、行星度数/宫位、节气）做定向断言，防止"结构相同但结论漂移"。

## 四、基线数字（2026-10-22 实测）

- 金标：779 用例 / 39 kinds 全绿（`bash scripts/ci/m0.sh` exit 0：check-layers → verify-goldens → tsc → vite build）。
- 端点台账：controllers 53 / endpoints 162 / catalogKinds 40 / migratedKinds 39 / tauriCommands 9；N/A 94、NATIVE 11、GOLDEN 21、NATIVE-ALIAS 16、MISSING 20。
- Spring：主代码 3886 行；支付 alipay-sdk-java 4.40.1026.ALL；微信 v3 手写 RSA 验签 + AEAD 解密。
- Web：web/src 794 文件；web/tests 502 文件 / 4412 用例全绿（进程退出码噪声见 m0.sh 注释）。

## 五、风险

1. 补金标需要启动 legacy 栈（Spring 8088 + Java 19099 + Python 19089），环境依赖重；先验证一次完整录制链路。
2. Node 支付 SDK 若离线装不上，退化为 `node:crypto` 自实现，必须靠 Phase C 对拍兜底。
3. `/api/v1` wire format 若被 Node 改写，三壳需重发版；契约冻结（A）是硬门禁。
4. UI 一致性涉及 30 主菜单与 20+ 家族，D/E 审计后必须分批收敛，禁止一次性大改。

## 六、下一步

1. 收 A/B/C/D/E1/E2 产出并复核（Lead）。
2. 批次提交（契约 + 文档 + 对拍脚本 + 审计文档）。
3. D2：lingqijing 金标 + MISSING 端点分类与补齐；E3：按 P0 顺序收敛 UI。

## 七、进度（2026-10-23 03:10 更新）

### 7.1 已完成并提交

| 阶段 | 结果 | 提交 |
|---|---|---|
| A 契约冻结 | 38 operations / 32 paths（+ 162 条 pc-source 冻结面，全量 200）；`openapi.v1.json` + `web/src/platform/contract/api.v1.ts` 由脚本生成，stale 门禁入 m0.sh | 7ce6bee |
| B B8 设计 | 906 行设计稿（Fastify 5 + Postgres + pg 无 ORM + JWT + 支付复刻 + AI SSE + 灰度回滚），D10 已标被取代 | 00b667e |
| C 支付对拍 | 34/34 一致（微信 22 + 支付宝 12；6 正例 28 反例）；发现官方 alipay-sdk 与 Java 生产实现不等义 | 26b5b45 |
| D 底账 | 40 kinds × 779 例 × 162 端点审计；LingQiJing 唯一无 BFF 金标（改由参考 JS oracle 覆盖） | 9b34f0a |
| D2a 灵棋经 | 参考 JS 对拍固定 12 张表；oracle 扩到 10 节；金标加固（generatedAt 断言、CATALOG↔MIGRATED 双向断言、40×3 负例矩阵） | 5b1c672 |
| D2b 端点判决 | 20 条 MISSING 全部判决：9 COVERED / 6 N/A / 2 RETIRED / 3 MISSING；MISSING 20→3 | 0a4a48b |
| D2c 结论断言 | 188 条字段级断言（182 + lingqi 6）+ 20 条序列化常量；可复跑脚本入库 | 218f0e7, 69cd6a7 |
| D2d 可达性 | 9 条 COVERED 三段链条验证 9/9 REACHABLE；BFF 白名单补 5 条 | 17e2cdc |
| D2e 护栏 | PredictiveWhitelistTest 8 个 @Test 表驱动，三条负例实测会红 | 917747a |
| B8-1 云边缘骨架 | `backend/cloud-node`（@horosa/cloud-node，Fastify 5，38 路由由契约派生，1 真实 + 37×501，40 用例） | 8651edc, 175b361 |
| E3a 顶栏/可达性 | 顶栏七组真实动作、帮助失真修正、8 个死菜单 + liveplayer 可达 | d6c5537 |
| E3b 渲染层 | 三处过期降级清零、kind 单一源收口、子页签顺序与记忆、30 条菜单别名 | e19200b |
| D2f 结论断言 cargo 门禁 | `rust/server-rs/tests/conclusion_assertions.rs`（441 行 4 测试）+ `expected.json`（182+6 行，sha256 24394470…）冻结入库，替代 JS verify | ff57ca0 |
| B8-2a schema | 9 表 / 87 列 / 6 唯一约束由 Java 注解反推；`migrations/*.sql` + `scripts/audit/schema-parity.mjs --check` + 11 用例；JSON 列用 `json` 不用 `jsonb`（保 1.0、键序） | d85b3b4 |
| E4a 第一批 | 七政/vedic 伪降级改真实错误文案、删死路径 `calcBridge`+`CalculationGateway`(251 行)、删 india 死分支；未取数 1213→1198 | 8a6a1a1 |
| E4b 顶栏 33 项 | 模块导航+⌘K、全局设置弹窗（`globalSetup`）、复制全部判读、导出全部 TXT；13 项判「不提供」并写理由 | e8ff1cc |
| 仓库卫生 | 50MB `docs/parity/pc-parity-matrix.json` 移出索引、`/.artifacts/*.sqlite` 忽略；两份 UI 审计就地标注 ✅/⏳ | 924f8ab |
| 契约基线确定性 | `docs/contract/endpoint-ledger.v1.json`（162 行快照入库）+ `sync-endpoint-ledger.mjs`；generator 读快照、现场台账只做漂移校验 → 洁检出可复现 | 1c50ec3 |
| 影子对拍装置 | `scripts/shadow-parity`（零依赖、语义比对、501 记「未迁移」）；38 端点：一致 3 / 未迁移 35 / 不一致 0；四组门禁实测 | 1d41281 |
| D 稀薄 kind 定性 | 5 kind 无 (a)；唯一 (b)=liureng-gods 四课三传（参考侧同为死字段）；确立方案 A（M4 端点派生）否决比较器白名单 | 9445ae9 |
| B8-2 支付回调 | 微信 v3 + 支付宝 RSA2 用 node:crypto 复刻；raw body 三 content-type、256KiB 先于验签；34 例对拍全一致 | 8e501a8 |
| B8-3b 订单域 | 商品/订单/权益/退款 8 条端点；version CAS、唯一约束→409、confirm 状态机对齐 OrderService.java:144-219 | 548bdc5 |
| B8-3a 鉴权 | JWT 自实现 JWS（HS256/EdDSA）+ sessions 双写 + §5.7 legacy 双读；/auth/* 与 /me 5 条真实实现 | a65ea3d |
| B8-3c 出站签名 | 微信 4 条待签串、支付宝 RSA2 5 场景迁移 + 双跑对拍 9/9；Instant.toString 口径；支付体限可配 | a65ea3d |
| D3 全 779 例断言 | cases[0] → 全例逐条冻结（3675 字段 / 253 哨兵 → 13）；expected-all.json sha256 a2808dd3… | d62f78c, 6a31453 |
| D3b qimen+tarot | qimen 按 qimenMode 分组（default 84 / year 24 / golden 24，哨兵归零）；tarot draw 429 + shuffle 290 纳入 m0 | 6a31453 |
| E4a 第二批 | 渲染层降级三分法（degradeCopy.ts）、宿盘网页端改走 /predict/native 真取数、未取数 1198→1190 | 99d8550 |
| E4a 第三批 | renderers 内「未接线」清零 + 三式合一紫微四化真接线（缺性别不推大运） | 5a88908 |
| E5 子页签/帮助/IA | 8 菜单 59 档可切（roving tabIndex）、帮助 40/40、kindEntry 收敛第二套导航 | 0d268d9 |

### 7.2 当前基线（可复跑，2026-10-23 03:00 口径）

- `bash scripts/ci/m0.sh`：check-layers → 契约快照（openapi + ts client，洁检出可复现）→ 云边缘 51 用例 → verify-goldens 779/779 → 结论断言 cargo test（188 条冻结值）→ tsc → vite build。Windows 下 vite build 偶发 esbuild 临时文件 `Access is denied`，重跑一次再判定。
- `cd web && npx vitest run`：508 文件 / 4474 用例 / 0 失败（进程可能因 vitest worker RPC 噪声 exit 1，判 `numFailedTests`）。
- `node scripts/payment-parity/run.mjs`：34/34 一致（微信 22 + 支付宝 12）。
- `cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test conclusion_assertions`：4 passed（182 kind 级 + 6 lingqijing + 8 端点级）。
- `node scripts/shadow-parity/run.mjs`：38 端点，一致 3 / 未迁移 35 / 不一致 0（**跑前必须 `pnpm --filter @horosa/cloud-node build`**，装置比的是 dist 不是源码）。
- `node scripts/audit/{schema-parity,thin-conclusion-probe}.mjs`：schema errors 0 / 5 门 PASS。

### 7.3 未完成

1. ~~B8-2 支付回调首切~~（已落地 8e501a8）：raw body 三 content-type、256KiB 先于验签、34 例对拍；pg + migrations 基线已由 d85b3b4 提供（Node 侧尚未真连库）。
2. **B8 剩余**：鉴权 5 条已实现但**未进默认装配表**（a65ea3d，Lead 合并时加）；档案/AI/计算代理 18 条（task-43 在飞）；管理台 4 条 + Spring 下线（task-44）。38 条契约端点当前：默认装配 11（health + 2 notify + 8 订单），已实现待合并 5（auth），在飞 18，待做 4。
3. **E4 渲染层剩余**：renderers 内「未接线」已清零（5a88908），写域外 22 处（platform/components/ai）在 task-47；「未取数」文案 1190 处仍需按家族逐条定性；23 个 original-source-parity 只锁首例。
4. **MISSING 3 条**：`/predict/persianchart`、`/liureng/runyear`、`/qizheng/moira`（各有理由，需产品决定是否补）。
5. **金标深度**：18 个 kind 只有 kind 级金标、无端点级；bazi/india 仅 8 例；负例全局 1/779；结论断言已扩到全 779 例（d62f78c/6a31453，哨兵 253→13），金标样本扩充 779→1,168 在 task-41。
6. **仓库卫生**（已处理，留档）：151MB `astrodata-real-sqlite-review.sqlite` 未 ignore、50MB `docs/parity/pc-parity-matrix.json` 已入库。（更新 2026-10-23：sqlite 已由 `/.artifacts/` + `/.artifacts/*.sqlite` 忽略；矩阵已 `git rm --cached` 移出索引并加 `.gitignore:58-60` 规则，详见 `docs/architecture/2026-10-23-repo-hygiene.md`。）

### 7.4 本轮固定下来的口径（避免后续反复讨论）

1. **金标唯一真值，比较器不放宽**：`rust/server-rs/tests/bff_goldens.rs` 的严格键集比较是「与原版一致」的硬证据；任何需要新增字段的补齐走方案 A（M4 新端点 / `resultMeta` 派生），**不采用**比较器白名单（会让真值变松）。已据 task-31 定性结论确立。
2. **并行装配约定**：`backend/cloud-node/src/app.ts` 的实现表是多人唯一冲突点。各域只提交自己模块导出的 `XXX_HANDLERS: Readonly<Record<string, RouteHandler>>`，测试用 `buildServer({ implemented })` 注入；默认表由 Lead 统一合并成一行 spread。
3. **影子对拍跑前必须 build**：装置比的是 `dist`，src 改了不 build 会得到假 MISMATCH（alipay notify 503 vs 415 的教训）。
4. **契约基线必须入库**：`.artifacts/` 全目录被 ignore，任何被 spec 引用的基线都要冻结成 `docs/contract/*.json` 快照，现场台账只做漂移校验，否则洁检出无法复现、跨机误报 stale。
5. **提交必须带 pathspec**：`git commit -F - -- <paths>`。已发生两次误扫（步骤 2 的 313 文件、本次 50MB 矩阵删除）。
6. **金标全绿 ≠ 结论已验证**：`docs/parity/2026-10-12-technique-coverage.md:49` 六壬「暂无独立证明」仍然准确；`cases[0]` 级断言只是下限。
7. **端点/边界探测前先比 jar 与源码 mtime**：`scripts/start-local.ps1:15` 会静默复用陈旧 jar，表现为 400/501 而不是报错（实测差 4 天 → 6 个 `/predict/native` 方法恒 400）。凡是要打 legacy 端点的取证，先确认 jar mtime ≥ `backend/src` 最新 mtime（重建约 17.4s）。
8. **参考自身可以是「自相矛盾」的，那是真值**：节气边界上 qimen 用 sxtwl 分钟截断（立春 16:26:53），另 6 个厂商技法用日粒度，`wuzhao` 在同一份响应里两种粒度并存（`solarTerm` 瞬时 / `ganzhi` 日级）。对齐口径是「复刻它的不统一」，不是「统一成一种更合理的行为」。同理 `jieqiTime` 的 half-up（`astrostudy/jieqi/jieqiconst.py:338-346` 先 `+0.5/86400` 再截断）不是四舍五入细节，是 1 秒级的真值差异。

## 八、可证面积与后端对齐路线（A1 实测，2026-10-23）

### 8.1 面积基线（真值见 `docs/parity/2026-10-23-technique-map.md`）

- 参考：30 主页 / 87 子技法；本仓：40 kind / 30 菜单 / 59 子页签 / 1,168 例金标。
- 表 A（主页级 30 行）：一对一 10 / 多对一 5 / 一对多 1 / 仅前端派生 4 / 无契约入口 4 / 无对应 6。
- 表 A2（子技法级 87 行）：一对一 26 / 多对一 8 / 仅前端派生 36 / 无契约入口 17。
- **三件套（kind + 金标 + 入口）齐备 34/87 = 39.1%**；按 kind 面 38/40 = 95.0%。
- 含义：「输出结论与参考完全一致」目前**可证 39.1%**；剩余 60.9% 分布在两条不可证带——
  前端自算 36 条（两侧都不经 BFF）、无契约入口 17 条（有端点/命令但无 CATALOG kind 与金标）。

### 8.2 三条对齐路线（按可证性排序）

1. **预测层金标（最短板）**：迁移计划要求的三份金标 `predict-pd` / `predict-native` / `pc-operations` 实测不存在。legacy Spring 8088 的 `PredictiveController` 已实现 `/predict/pd`(:46)、`/predict/native`(:141) 等，用与 charts/calculate 相同的 `scripts/generate-bff-goldens.py` 机制录制**端点级**金标，再在 `rust/server-rs/tests` 里按端点断言（覆盖星运 30 条中经 `/predict/*` 的一批）。
2. **Rust 补齐 14 条真缺口**（A1 档1，rust 全仓 grep 0 或仅片段）：`/predict/agepoint`、`/predict/dist`、月相推运、`prenatal_syzygy`、`returns` 时间线、`planetreturn`、`relative` 量化、`/predict/givenyear`、`greatconj`、`eclipsedetail`、`planetcycles`、`/predict/pd3d`、`/predict/persianchart`、Balbillus。每条 = 契约映射 + Rust 实现 + 端点金标 + 结论断言，缺一不算对齐。
3. **前端自算 36 条走源码对拍（不重写）**：沿用 `scripts/parity/lingqi-ref.mjs` 与 23 个 `original-source-parity` 的机制（钉参考源 sha256 + 逐例输出比对），把「只锁首例」扩到全量样本。

### 8.3 口径固化

1. **本仓自算结果不得作为对齐证据**：证据只有两类——legacy 核心金标（BFF 逐字节/逐值相等）+ 参考 JS 源对拍（源 sha256 钉死 + 输出逐例相等）。
2. 新增 kind/端点必须同时落地：CATALOG 条目、legacy 金标文件、结论断言行、端点覆盖台账判决（`scripts/audit/endpoint-decisions.json`），四项缺一即在 D 审计里记为缺口。
3. 金标扩充与常量同步必须同一批次：`rust/server-rs/tests/goldens/` → `bff_goldens.rs:40 REPLAY_TODAY` → `conclusion_assertions.rs:42 ALL_REPLAY_TODAY` / `:36 ALL_CASE_ROWS` → `expected.json` / `expected-all.json`（本批 1,168 例即按此链，见 task-41 / task-48）。

## 九、按参考实现类型顺序迁移（2026-10-23 起，用户指令）

### 9.1 指令与解读

用户要求：**先修缺陷**，然后**按参考工程的四种实现类型、按顺序**把每类技法完整移植并测试完毕；**目录结构清晰、每种技法模块化、可以单独找到问题**。

四类边界与逐技法施工图见 `docs/architecture/2026-10-23-type-migration-plan.md`（唯一执行纲领）；上游真值见 `docs/parity/2026-10-23-reference-architecture.md`。

| 类型 | 本仓 kind | 数量 |
| --- | --- | --- |
| A. Java 原生 | bazi, ziwei, liureng-gods, nongli, calendar | 5 |
| B. Python 厂商引擎 | qimen, taiyi, jinkou, wangji, wuzhao, taixuan, jingjue, shenyishu, geomancy, shaozi, tieban, fendjing, beiji, nanji, chunzi, xianqin, qizhengkin（17；+xuanshi 无 kind） | 17 |
| C. Python 核心包 | astrology, synastry, composite, analysis, solarreturn, lunarreturn, harmonic, draconic, relocation, germany, india, secondary, profection, solararc, planetaryarc, zodiacalrelease, chart3d | 17 |
| D. 纯前端 JS | lingqijing（+liuyao/zeri/sanshi/yizhangjing/suzhan/fengshui 无 kind） | 1 |

### 9.2 当前红灯（必须先修）

金标 779 → **1,168 例**已落地（未提交），`cargo xtask verify-goldens` = **1,114/1,168，54 例红**，全在新增边界簇 b13–b24：

| 类型 | 例数 | 明细 |
| --- | --- | --- |
| A | 27 | bazi 4 / ziwei 6 / nongli 6 / liureng-gods 6 / calendar 5 |
| B | 21 | qimen 6 / fendjing 2 / taiyi 4 / wangji 2 / wuzhao 4 / jinkou 1 / shenyishu 1 / nanji 1 |
| C | 6 | astrology 4 / secondary 1 / zodiacalrelease 1 |

五类根因：C1 节气时刻 1 秒差 / C2 节气边界粒度相反 / C3 闰月编码不等价 / C4 整点取整 / C5 Rust 数据缺口（wangji 小满、fendjing 命格）。**已决策：不白名单、不回滚，修 Rust。**

### 9.3 本轮派工（2026-10-23 03:40）

| 任务 | 负责 | 内容 |
| --- | --- | --- |
| task-50 | rust-engine | 54 例修绿（A 类优先）+ 单技法机制（HOROSA_GOLDEN_KINDS 过滤、xtask --kinds/--type、每 kind 一行 PASS 表） |
| task-51 | current-tasks | 40 kind 模块化底账 + 多技法大文件切割边界地图（只读） |
| task-52 | apps-deploy | A 类边界参考真值包（六问：节气时刻/边界粒度/换柱时刻/闰月编码/整点取整/取证命令） |
| task-53 | rust-engine（blocked_by task-50） | A 类 5 技法拆到 kinds/a-java-native/，只 move 不改语义 |

### 9.3b 边界真值包（task-52 交付，2026-10-23，docs/parity/2026-10-23-boundary-truth.md）

六问全部落到参考工程 file:line，直接决定 54 例的修法：

| 问 | 参考真值 | 本仓偏差 |
| --- | --- | --- |
| 节气时刻 | swiss + half-up（`astrostudy/jieqi/jieqiconst.py:338-346`：`tm.jd + 0.5/86400` 再 toCNString） | `nongli_calendar.rs:381-387`/`:399-403` else 分支纯截断 ⇒ 差 1 秒 |
| 边界粒度 | qimen=sxtwl 分钟截断（`vendor/kinqimen/jieqi.py:539-551`，立春 16:26:53）；fendjing/shenyishu/taiyi/wangji/nanji/jinkou=日粒度；wuzhao=同响应内两种并存 | 统一按 swiss 时刻判 ⇒ C2 类 12 例 |
| bazi 换柱 | 翻盘点 16:55:23 = 立春 + `timeOffset(-1695s)`（真太阳时参与年柱） | 柱子已一致，缺回归断言 |
| 闰月 | 正数月 + `leap` 布尔 + 独立 `moonJdn`/`moonTime` | 负月号 + 「闰」前缀 + 朔时刻缺失（三项全偏） |
| 整点 | secondary 同 half-up；zodiacalrelease 整数日截断且跨日非单调 | secondary 差 1 秒；ZR 需按整数日 |
| 数据 | —— | wangji 缺「小满」、fendjing 命格 0 vs 2 条（缺表项，非逻辑） |

### 9.4 结构性结论（为什么"单独找到问题"目前做不到）

`rust/horosa-contract` 30,124 行 / 18 模块，其中 4 个文件各自捆绑 4–6 个技法：`shusuan_kinastro.rs` **15,778 行 / 6 kind**、`kin_python.rs` **3,613 / 4**、`astro_predictive.rs` **1,470 / 6**、`astro_relative.rs` **1,290 / 4**；且金标只能整库跑（一轮 ~300s），没有单技法入口。

目标结构（阶段 A 起逐步落地）：`rust/horosa-contract/src/kinds/{a-java-native,b-vendor-python,c-python-core,d-frontend-js}/<kind>.rs`，`lib.rs` 只留 catalog / validate / 分派；配合 `HOROSA_GOLDEN_KINDS` 与 `xtask verify-goldens --kinds/--type`，做到"给一个红例 → 3 步定位到文件/函数"。
## 十、进度快照（2026-10-23 05:55）

### 10.1 本轮提交（按时间）

| commit | 内容 |
| --- | --- |
| `eb9772b` | 40 kind 模块化底账（technique-modules.mjs + 221 行地图）；analysis 从 B 纠正回 C（A:5 / B:17 / C:17 / D:1） |
| `02388d9` | 边界真值包（六问，参考 file:line） |
| `10af789` | 端点级金标（predict-pd 14 / predict-native 62 / pc-operations 39，共 115 例） |
| `35d4a56` | 纲领 §7.4 口径 7/8 + §9.3b 六问表 + 类型计数更正 |
| `d9c64ca` | 跨平台核心交付设计 + 影子对拍落档 + 金标扩充方案/执行记录 |
| `e75f0e2` | 工具链 spike（WASM / NDK / Harmony 三通过） |
| `38a109d` | 节气 seconds 级逐字移植规格 + §6 更正 |
| `41fba3d` | 移除核心签名 key 占位符（500 signature.error → 502 误判链） |
| `87b4699` | B 阶段预研规格 C2（节气边界分钟桶）+ C3（闰月编码）+ 4 个取证脚本 |
| `c666df6` | cloud-node 偶发失败根因：base64url 末字符填充位（6.25% 概率篡改无效）→ 测试修法 + 10 轮验收 |

### 10.2 阶段状态

| 阶段 | 状态 | 实测 |
| --- | --- | --- |
| A（5 kind / 111 例） | 进行中 | `--type A` 92/111；calendar 21/24、bazi 16/18、ziwei 17/21、liureng-gods 20/24、nongli 24/24 |
| B（17 kind） | 待启（task-63，blocked_by task-50） | 规格已备（C2/C3 + boundary-truth） |
| C（17 kind） | 未启 | 16 kind 仅 kind 级金标；端点级金标已补 115 例 |
| D（7 技法） | 底账在飞（task-64） | lingqijing 已有参考 JS 对拍范式（scripts/parity/lingqi-ref.mjs） |
| B8 云边缘 | 38/38 已装配；B8-9 修 502 在飞 | 影子对拍 16 一致 / 22 不一致（13 条为装置伪影） |
| 跨平台 | 三 spike 全通过 | wasm 与 MSVC native 的 `%.17g` 输出 sha256 相同 |

### 10.3 本轮新增口径（写进纪律）

1. **参考侧异常登记表**：金标里确属参考自身不一致的字段（当前唯一：calendar 3 行 `dayOfWeek`，912 行统计 909 行服从 `trunc(jdn+2)%7`，3 行坏例全在 `dayInt==1` 且与邻行自洽），允许在**测试侧**建 `RefAnomaly{kind,case_id,path,golden,engine,evidence}` 登记表；命中时断言 golden 与 engine 双向等于登记值并打印 ANOMALY（不打印 PASS），引擎修好或金标变化即变红，另加面积断言 `len()==3`。**引擎侧仍不得有任何白名单/放宽**。
2. **参考侧不需要自我统一**：同一响应里可以同时存在「柱日级 + 节气名分钟桶」（C2 实测），移植时按字段各自的真值复刻，不做统一化。
3. **数值文本归一**：核心原样透传的数字必须按 Java `BigDecimal.toString()` 规则重写（`E` 记法阈值 `adjusted exponent >= -6`），否则同一值两侧字节不同（B8-9 实测 `-0.0007060185185185186` vs `-7.060185185185186E-4`）。
4. **测试脆弱性不等于业务缺陷**：B8-8 的 6.25% 偶发失败源头是测试只篡改 base64url 末字符的填充位；定位时先证伪「断言本身是否可被满足」。

### 10.4 未提交的工作区（等 A 类收口后一并提交）

- 金标 1,168 例：`rust/server-rs/tests/goldens/*.json.gz`（40 个）+ `SUMMARY.json` + `bff_goldens.rs` + `xtask/src/main.rs` + `generate-bff-goldens.py` + `scripts/ci/m0.sh`
- A 类修复：`rust/horosa-bazi/src/{bazi_calendar,bazi_columns,traditional_solar_terms}.rs`、`rust/horosa-contract/src/nongli_calendar.rs`、`rust/astrostudycn/src/shared_bazi.rs`
- B8-9：`backend/cloud-node/src/{lib/jsonRaw.ts,services/coreProxy.ts,charts/runtime.ts,pc/runtime.ts}` + 新增 `src/lib/javaDecimal.ts` + 测试

### 10.5 下一步

1. A 类收口（rust-engine）：calendar 3 行登记表、b17/b18 moon 三字段、ziwei b17 patterns → `--type A` 5 行全 PASS；
2. 收口后一次性提交金标 1,168 + A 类修复 + D4c 常量（`ALL_REPLAY_TODAY`、expected-all 重录）；
3. B8-9 收口后重跑影子对拍（隔离账号/种子数据后应剩 C-C=0 条）；
4. 阶段 B（task-63）→ 阶段 C → 阶段 D 逐类推进；每类绿了才进下一类。


## 十一、进度快照（2026-10-23 07:20）——三类技法全部归零

### 11.1 里程碑

- **金标 1,168/1,168 全绿**：`cargo run -p xtask -- verify-goldens` → 39 kind 全 PASS、40 kind covered（39 BFF + lingqijing JS oracle）、exit 0（日志 `.artifacts/lead-full-verify2.log`）。
- **结论断言 5/5 全绿**：`cargo test --test conclusion_assertions` → 5 passed、285.51s、exit 0（`.artifacts/lead-conclusion.log`；skipped_rows 已归零，5,500 字段全比）。
- **A/B/C 三类边界红全部归零**：A 111/111、B 613/613、C 由 53a2e0e 归零；54 条边界红（b13–b24 边界簇）无白名单、无放宽比较器、未改金标。

### 11.2 提交（自 87eb886 起，HEAD 08649cf，领先 origin/master 238）

| commit | 内容 |
| --- | --- |
| `c666df6` | B8-8 cloud-node 偶发失败根因：base64url 末字符填充位（6.25%）→ 测试修法 |
| `e35af7f` | B8-9 核心代理 502（占位符密钥）+ 数值文本按 Java BigDecimal 归一 |
| `0833293` | 阶段 D 底账（7 前端自算技法 ↔ 参考 JS 入口与 sha256） |
| `728239f` | 阶段 C 缺口底账（14 条真缺口重判：8 已落地 / 3 仅前端 / 3 端点形状缺） |
| `d3a1ac8` | A 类 30 例边界红清零 + 金标扩到 1,168 例 + 单技法验证机制（--kinds/--type） |
| `ee69bc4` | 影子对拍装置加固（core preflight、CORE_AUTH 分类、--assert-dist-fresh、双侧一次性 token） |
| `34ed116` | D 阶段对拍轨道（6 技法 + 灵棋经，参考 JS sha256 钉死，m0.sh 接入） |
| `d78a0c3` | E7 后端结论字段上屏（taiyi/liureng/jinkou/qimen/bazi/ziwei/nongli 八处） |
| `ba2bcb5` | B8-10 管理台数据面接线（admin 与 orders 共用仓储实例） |
| `048c2ef` | E8 前端 IA 收口（移动端首屏可发现 30 菜单 + 30 菜单可达性断言） |
| `79140b0` | B8-11 影子对拍第三轮（38 条：一致 35 / 有意设计差 1 / 不可比 2 / 不一致 0） |
| `53a2e0e` | C 类归零：secondary 秒进位 clamp→进位、zodiacalrelease 日期改走 flatlib toCNString |
| `20e8ff6` | B8-12 订单/支付端到端生命周期与幂等重放（34 例） |
| `4ebde97` | 阶段 C 端点形状底账（givenyear / pd3d / returns timeline） |
| `564500a` | **B 类归零**：sxtwl 节气表 + 17 技法 613/613 |
| `08649cf` | 阶段验收看板（40 kind × 单技法门禁/专属测试/模块路径/sha 钉死） |

### 11.3 阶段状态

| 类型 | 技法数 | 金标 | 状态 | 备注 |
| --- | --- | --- | --- | --- |
| A. Java 原生 | 5 | 111/111 | 绿，**未拆分** | 拆分 task-78 在飞 |
| B. Python 厂商引擎 | 17 | 613/613 | 绿，**未拆分** | 拆分等 A 完成后 GO |
| C. Python 核心包 | 17 | 全绿 | 绿（kind 级） | 端点缺口 3 条（givenyear/pd3d/returns timeline）+ 14 条缺口实为 8 已落地 |
| D. 纯前端 JS | 1(+6 无 kind) | 参考 JS 对拍 | 绿 | 7 族 PASS（liuyao/zeri/sanshi/yizhangjing/fengshui/lingqijing/suzhan） |
| B8 云边缘 | 38 端点 | 38/38 装配 | 绿 | 影子对拍不一致 0；B8-12 生命周期 34 例 |
| 跨平台 ABI | —— | 377/377（ABI↔库） | P0 绿 / P1 部分 | wasm 卡星历（task-79 spike 判定 MEMFS 或 wasip1） |

### 11.4 本轮固化的四条移植口径

1. **节气链分两个源**：sxtwl 口径（qimen/taiyi/wangji/fendjing/shenyishu/jinkou/nanji/chunzi/xianqin/beiji/shaozi/tieban/geomancy/qizhengkin/wuzhao 的柱）走 `rust/horosa-bazi/data/sxtwl-jieqi.bin`（1900–2399 × 24 气，只存日+分钟）；Swiss 口径（wuzhao.solarTerm、nongli/bazi 显示串、A 类）走 cnTimeRounded。**表越界必须报错或返回 None，不许静默回落 Swiss。**
2. **日级 vs 时刻级可并存**：柱=日级（`day_level_year_month_pure` 固定 23:59:59），节气名=分钟桶（`day_level_year_month` 带请求时刻比较）；同一响应内两种粒度并存是参考自身的真实形态。
3. **秒进位**：`astroextra.py:164-184` 的 revjul+round+进位（不进位到日，hour 可到 24）与 A 类 cnTimeRounded（`fromJD(jd+0.5/86400).toCNString()`）、C 类裸 `toCNString`（截断）是三个不同原语，各有其消费者，不可互相替代。
4. **结构性缺口要机器化暴露**：DoD 看板（`scripts/audit/technique-dod.mjs`）把「拆分面 / 单技法门禁 / 专属测试 / 断言行数 / 参考 sha 钉死」变成 7 道可跑的门，避免"整库绿但单技法无法定位"。

### 11.5 进行中（2026-10-23 07:20）

| 任务 | 负责 | 内容 |
| --- | --- | --- |
| task-78 | rust-engine | A 类 5 技法拆分 + analysis/jinkou 专属测试 + lingqijing 单技法门禁修复 |
| task-72 | contract | ABI P0 收口（引擎归零后复跑 377/377）+ P1 wasm 现状 |
| task-79 | apps-deploy | wasm 星历 spike（MEMFS 预载 .se1 vs wasip1） |
| task-80 | current-tasks | 阶段 C 参考真值包（17 kind 口径取证） |

### 11.6 剩余缺口（按优先级）

1. **拆分**：0/40 → A 5 + B 17 + C 17 + D 1（用户要求「一技法一模块、可单独定位」）。
2. **C 类端点**：givenyear / pd3d（新开 pd_sky_geometry3d）/ returns timeline（89 条明文数组）三条实现 + 端点级金标 runner（`rust/server-rs/tests/endpoints*`）。
3. **wasm 星历**：决定 MEMFS 预载 .se1 还是 wasip1；决定后落地 horosa-ephe 的 wasm 分支（唯一允许的 cfg 改动）。
4. **生产化**：Postgres 适配器（内存仓储 → pg，本机无 psql 未验证）、灰度装置（Caddyfile 单一上游）、支付对账/重试、HOROSA_JWT_SECRET 生产强制。
## 十二、进度快照（2026-10-23 08:25）——A 类拆分 + 跨平台 ABI + 端点门禁底数

### 12.1 本轮提交（按序）

| commit | 主题 | 要点 |
| --- | --- | --- |
| 667e364 | A 类一技法一文件 | `rust/horosa-contract/src/kinds/a-java-native/{bazi,ziwei,nongli,calendar,liureng-gods}.rs`；`--type A` 111/111；DoD split 0/40→5/40、tests 40/40 |
| 8f60240 | 跨平台 ABI v2 + wasm | `rust/horosa-core-abi` 六导出（含时钟注入）、`scripts/abi/{build-wasm,parity-node}.mjs`、`web/src/platform/wasmCore.ts`；ABI↔库 377/377；wasm 17,043,405 B |
| 3a3aaff | web 套件 5 红同步 | E4a 三分法文案断言 + helpRegistry 冷启动超时 |
| 4efb1e0 | C 类参考真值包 | `docs/parity/2026-10-23-c-class-truth.md` 179 行；口径真值层级 = Java BFF 契约 |
| 6990fad | 渲染 DoD 看板 | `scripts/audit/renderer-dod.mjs` 8 门 + 看板文档 |
| 33d2d29 | wasm 星历 spike | MEMFS 可行 / Moshier 不可接受（1.32% 分钟桶翻转）/ 1.81 MiB 数据即可 |
| e33bc78 | B8-13 生产化 | PG 适配器 48 条参数化 SQL + 列名自检 + fail-fast + 灰度骨架；cloud-node 413 passed |
| 2991c0f | E10 帮助一致性 | 33 份文档 646 处指称扫描 + 17 处失真修正 + grep 门禁 |
| c8fed89 | 渲染 PARTIAL 5 | 看板 PASS 40 / PARTIAL 0；wangji/geomancy/analysis 新面板；专测 40/40 |
| 1869312 | 端点金标回放门禁 | 115 例（14+62+39）HTTP 层回放；**实测 114/115 不一致**；opt-in 门禁 |

### 12.2 关键新事实

1. **端点级金标是最大的一块未对齐面**：115 例里 114 例与 Rust 现状不同，分五类 —— 状态不一致 36（我方缺失或主动拒算）/ 信封结构 27 / 回显口径 28 / 精度 3。这是「Rust 本地服务与 legacy 全量一致」这条主线唯一的机器化证据，已按三批次（信封回显 → 结构 → 缺失实现）排期。
2. **taixuan 曾有静默错值**（wasm 无星历时 `tx_terms` 把 Err 吞成空表 → 返回 200 假数据，年柱退一年、月支恒寅）；修法是 Err 全链上抛 + 反向对照测试。教训：**缺依赖时必须报错，不许退默认值**。
3. **wasm 星历可行但形态要改**：`-sSTANDALONE_WASM` 下 `--preload-file` 不生效，必须 fmemopen；只需 sepl_18+semo_18+fixstars.cat 三件 1.81 MiB；Moshier 会翻转 1.32% 分钟桶 → 不可用。
4. **数据目录校验漏洞**：`horosa-ephe` 只校验 sepl_18/semo_18，不校验 fixstars.cat；缺 semo 时 swisseph 静默降精度（Moon 0.970 角秒）。

### 12.3 阶段状态（08:25）

| 面 | 现状 | 下一步 |
| --- | --- | --- |
| kind 级金标 | 1168/1168 绿，conclusion_assertions 5 passed | 保持 |
| A/B/C/D 拆分 | 5/40（A 类已拆） | B 17 待拆（task-63），C 17、D 1 后随 |
| 端点级金标 | 1/115 | task-90 批次 1（信封回显） |
| crate 内 golden | `cargo test -p horosa-contract --lib` 55 passed 0 failed | 保持 |
| 跨平台 | ABI 377/377；wasm 18 kind 逐字节等 | task-84 补星历后可扩 |
| 云边缘 | 38/38 装配；413 passed；影子对拍不一致 0 | PG 真验证受阻（无 psql / Docker 未运行） |
| 前端 | 30 菜单/59 子页签可达；帮助 40/40；渲染看板 40 PASS | E11 交互契约、E12 结果页外壳 |
