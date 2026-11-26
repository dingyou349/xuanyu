# 旧 BFF 缺口端点判决表（D2b）

日期：2026-10-22
上游：`docs/parity/2026-10-22-golden-coverage-audit.md`（MISSING 20 表）、`.artifacts/endpoint-coverage.json`
机读版：`scripts/audit/endpoint-decisions.json`（20 条判决，含全量 evidence）；台账由 `scripts/audit/endpoint-coverage.mjs` 生成

## 一、结论摘要

- **20/20 全部判决完毕**：COVERED 9 / N/A 6 / RETIRED 2 / MISSING 3。
- 台账 `MISSING` 从 20 降到 **3**（验收要求 ≤5），3 条都带理由，且都是「Rust 侧没有实现」的真缺口，不伪装成 N/A。
- **未改任何 Spring 路由**：`/predict/pd|pdchart|pd3d|pdpoles` 四条一律**不升 kind**，理由见第三节（既有口径就写在 `backend/src/main/java/com/horosa/mobile/PredictiveController.java:15-22`）。
- 新增脚本层「人工判决」机制：`scripts/audit/endpoint-decisions.json` 优先级高于自动分类，台账每行附 `decision` 字段（destination/reason/evidence），自动分类脚本不再靠猜。
- 契约链复验全绿：`gen-openapi --check` / `gen-ts-client --check` 均 exit 0（实测见第五节）。

## 二、判决表（20/20）

| # | 端点 | 分类 | 依据（file:line） | 落地动作 | 复验命令 |
|---|------|------|------------------|----------|----------|
| 1 | `/astroextra/returns` | COVERED | `.data/pc-core-build-spike/source/astrostudy/src/main/java/spacex/astrostudy/controller/AstroExtraController.java:159`；`rust/horosa-contract/src/lib.rs:291-292`；`web/src/platform/mundane/nativeConstants.ts:22` | 不新增端点；kind solarreturn+lunarreturn 已在 MIGRATED，前端映射到 native `solar_lunar_return` | `node scripts/audit/endpoint-coverage.mjs` |
| 2 | `/astroextra/planetreturn` | COVERED | `rust/horosa-western/src/astro_predictive_original.rs:97`、`:292`；`rust/horosa-service/src/lib.rs:1371` | 不新增端点；Rust 实现已存在，走 `predict/native` 兜底；**入口白名单已于 D2d 补齐**（见第七节 #2） | 同上 |
| 3 | `/calc/azimuth` | N/A | `.../CalcController.java:25`；`rust/horosa-western/src/astro_primary_sky_geometry.rs:31` | 台账标 N/A：工具换算，Rust 几何内部消化，无输出面 | 同上 |
| 4 | `/calc/cotrans` | N/A | `.../CalcController.java:58`；`rust/horosa-india/src/india_extended_dasha.rs:734` | 台账标 N/A：赤黄坐标转换是瑞士星历 FFI 原语 | 同上 |
| 5 | `/calc/formula` | N/A | `.../CalcController.java:78` | 台账标 N/A：帮助数据表（公式说明），非计算，随包静态化 | 同上 |
| 6 | `/calc/calculate` | RETIRED | `.../CalcController.java:85` | **判决下线**：任意表达式求值 = 远程求值攻击面，与「计算全下沉 Rust」冲突，新前端零调用 | 同上 |
| 7 | `/common/naying` | COVERED | `.../CommController.java:42`；`rust/horosa-bazi/src/metaphysics.rs:36`、`:42`；`web/src/platform/liureng/liurenReference.js:3546` | 不新增端点：纳音进 bazi 契约 `naYin`，60 甲子随包 | 同上 |
| 8 | `/common/pithy` | N/A | `.../CommController.java:79`；`web/src/platform/nativeCapabilities.ts:212`；`web/src/design/techniqueMenu.ts:163` | 台账标 N/A：八字规则是随包数据表（`auxiliary-pithy`） | 同上 |
| 9 | `/predict/persianchart` | **MISSING** | `.../PredictiveController.java:209`；`rust/horosa-contract/src/astro_relative.rs:148-174`（只有 firdaria） | 待立项：Rust 无波斯盘整盘、契约无 kind、前端零调用；先由产品确认技法去留 | 同上 |
| 10 | `/predict/givenyear` | COVERED | `.../PredictiveController.java:249`；`web/src/direction/AstroTrueSolarArcTransitPanel.tsx:92`、`:100` | 不新增端点：流年 tab 直接绑 `method=transits` 的真实 Swiss 行运 | 同上 |
| 11 | `/predict/pd` | COVERED | `backend/src/main/java/com/horosa/mobile/PredictiveController.java:46`；`rust/horosa-service/src/lib.rs:91`；`web/src/api.ts:235` | 保留：BFF 与 Rust 服务双通道都在用（活调用方） | 同上 |
| 12 | `/predict/pdchart` | COVERED | `.../PredictiveController.java:273`；`rust/horosa-service/src/lib.rs:1369`；`web/src-tauri/src/lib.rs:345` | 不新增端点：native `primary_directed_chart` 双通道映射 | 同上 |
| 13 | `/predict/pd3d` | COVERED | `.../PredictiveController.java:281`；`rust/horosa-service/src/lib.rs:1368`；`web/src/direction/pdHouseCuspsOriginal.js:3` | 不新增端点：native `pd_sky_geometry`（只回 frame，宫首前端算） | 同上 |
| 14 | `/predict/pdpoles` | RETIRED | `.../PredictiveController.java:289`；`rust/horosa-western/src/astro_primary_projection_engine.rs:175`、`:188` | **判决下线**：极点只作投影引擎内部函数，回包无 poles 字段，零调用 | 同上 |
| 15 | `/gua/desc` | N/A | `.../GuaController.java:20`；`web/src/renderers/auxiliary/guaSym.ts:178` | 台账标 N/A：卦辞随包（`loadGuaCatalog`） | 同上 |
| 16 | `/gua/meiyi` | N/A | `.../GuaController.java:37`；`web/src/renderers/auxiliary/guaSym.ts:198`；`web/src/renderers/auxiliary/GuaSymBoard.tsx:97-109` | 台账标 N/A：梅花卦辞随包（`loadMeiyiCatalog`） | 同上 |
| 17 | `/jieqi/year` | COVERED | `.../JieQiController.java:34`；`backend/src/main/java/com/horosa/mobile/ModuleCatalog.java:137-138`；`rust/astrostudycn/src/jieqi.rs:92` | 不新增端点：kind nongli+calendar 承接（均 MIGRATED） | 同上 |
| 18 | `/liureng/runyear` | **MISSING** | `.../LiuRengController.java:156`；`rust/horosa-contract/src/liureng.rs:1-12`；`web/src/ai/original/mantic/jinkouSnapshot.ts:463-465` | 待立项：六壬行年盘未落 Rust，前端 AI 快照仍收 `runyear` 却无生产者 | 同上 |
| 19 | `/planetarium/state` | COVERED | `.../PlanetariumController.java:20`；`rust/horosa-service/src/lib.rs:1311-1330`；`web/src/planetarium/planetariumService.ts:15-21` | 不新增端点：kind chart3d + `astro/secondary-source` 图层，缺段 fail-closed | 同上 |
| 20 | `/qizheng/moira` | **MISSING** | `.../QizhengMoiraController.java:21`；`rust/horosa-qizheng/src/qizheng_natal.rs:26-28` | 待立项：Moira 规则层（庙旺/化曜/格局/大限）未移植，`qizhengkin` 显式 pendingFields | 同上 |

> `.data/pc-core-build-spike/source/...` 路径按仓库根缩写成 `.../XxxController.java`；完整相对路径见 `scripts/audit/endpoint-decisions.json` 的 evidence 数组。

## 三、四条 `/predict/pd*` 的明判：为什么不升 kind

Lead 交办的必判项：这四条在 `rust/horosa-service/src/lib.rs` 已有实现（`:91` 的 `POST /api/v1/predict/pd`，以及 `:1357-1372` 的 method 分派），但**没有 CATALOG kind**。判决：**一律不升 kind**，逐条给归宿。

1. **不升 kind 的三条理由**
   - `CATALOG` 是 `charts/calculate` 的**排盘模块目录**（`rust/horosa-contract/src/lib.rs:257` 起，40 条；`backend/.../ModuleCatalog.java:84-142` 39 条），主限/推运属于 predictive 面，命名与语义都不合。
   - 既有口径已经写死：`PredictiveController.java:21-22`「该路径不进入 `ModuleCatalog`（39 个排盘模块目录与 verify-modules 计数保持不变），由 `CoreTransport` 显式放行 `/predict/pd`」。升 kind 会同时打破 `ModuleCatalog` 计数与 `verify-modules`。
   - 升 kind 就得补金标：40 条 CATALOG 里只有 `lingqijing` 无 BFF 金标（`rust/horosa-contract/src/lib.rs:254-256` 自述），再塞 4 条无金标 kind 会把「有契约必有金标」的口径彻底稀释。
2. **逐条归宿**
   - `/predict/pd` → COVERED，保留双通道：Spring BFF `PredictiveController.java:46` + Rust 服务 `lib.rs:91`；前端 `web/src/api.ts:235` 的 POST 白名单含该路径，是**活调用方**。
   - `/predict/pdchart` → COVERED，能力由 native `primary_directed_chart`（服务 `lib.rs:1369` / 桌面 `web/src-tauri/src/lib.rs:345`）承接。
   - `/predict/pd3d` → COVERED，能力由 native `pd_sky_geometry`（`lib.rs:1368`）承接；旧口径「只回 frame(armc/phi/eps)」已由前端注释固定（`web/src/direction/pdHouseCuspsOriginal.js:3`）。
   - `/predict/pdpoles` → RETIRED：极点只在投影引擎内部（`astro_primary_projection_engine.rs:128-193`，`under_pole` 在 `:175`、method 分派在 `:188`），回包没有 poles 字段，新前端零调用。

## 四、三条 MISSING 的性质（都属真缺口，未粉饰）

| 端点 | 缺口性质 | 现状证据 | 建议 |
|------|----------|----------|------|
| `/predict/persianchart` | 波斯盘整盘未移植 | 只有 firdaria/yearsystem129（`rust/horosa-contract/src/astro_relative.rs:148-174`，调用点 `:169`）；`grep persianchart` 在 `rust/`、`web/src` 均为 0 | 产品先定去留：保留则补 Rust 盘面 + 金标；否则并入本表转 RETIRED |
| `/liureng/runyear` | 六壬行年盘未落 Rust | `rust/horosa-contract/src/liureng.rs:1-12` 只覆盖 `/liureng/gods` 盘面；前端 AI 快照仍收 `runyear`（`web/src/ai/original/mantic/jinkouSnapshot.ts:463-465`、`web/src/platform/liureng/liurenReference.js:2568`） | 补 Rust 行年计算（小体量）或删掉前端该参数，二选一 |
| `/qizheng/moira` | Moira 规则层未移植 | `rust/horosa-qizheng/src/qizheng_natal.rs:26-28` 明确留白：`completeQizhengNatalAvailable:false` + pendingFields；原真源是 Java `QizhengMoiraRuleService` + `moira_s.prop` | 单独立项（规则/年限层，工作量最大），短期维持「未取数」fail-closed |

## 五、机制变更与验证

### 5.1 脚本层改动

- 新增 `scripts/audit/endpoint-decisions.json`：结构 `{version, updated, sourceAudit, ledger, vocabulary, decisions[]}`，每条 `{path, controller, status, destination, kinds, reason, evidence[]}`；**判决与依据都在文件里，脚本不硬编码**。
- `scripts/audit/endpoint-coverage.mjs`：
  - 新增「0) 人工判决层」，加载 decisions 文件（缺省不报错，保持向后兼容）；
  - 自动分类后按 path 覆盖 `status`/`kinds`，并给该行附 `decision: {destination, reason, evidence}`；
  - 输出增加判决汇总（applied/unmatched）与每条 MISSING 的首句理由；
  - `.artifacts/endpoint-coverage.json` 顶层增加 `decisions` 段（file/updated/total/applied/unmatched）。
- 下游影响：`gen-openapi.mjs` 的 4.4（`docs/contract/openapi.v1.json` 的 `x-pc-source-surface`）只读 `controller/path/status` 三键（`scripts/audit/gen-openapi.mjs:286-298`），新增 `decision` 字段不进契约；但**状态一变就必须重跑生成物**，否则 `--check` 报「冻结面状态变更」。

### 5.2 实测（全部 exit 0）

```text
$ node scripts/audit/endpoint-coverage.mjs --write
.artifacts\endpoint-coverage.json
status counts: { 'N/A': 100, NATIVE: 11, GOLDEN: 21, 'NATIVE-ALIAS': 16, COVERED: 9, RETIRED: 2, MISSING: 3 }
decisions: 20 条已判决（applied 20）

$ node scripts/audit/gen-openapi.mjs
[contract] ✓ 已写入：docs\contract\openapi.v1.json（paths=32 / operations=38 / controllers=8 / 基准=162 / 全量=200）

$ node scripts/contract/gen-ts-client.mjs
[client] ✓ 未变化：web\src\platform\contract\api.v1.ts（operations=38，行数=709）

$ node scripts/audit/gen-openapi.mjs --check
[contract] ✓ 一致：paths=32 条（operations=38，controllers=8）；基准冻结面=162 条 ✓；通配代理=1 条；全量冻结面=200

$ node scripts/contract/gen-ts-client.mjs --check
[client] ✓ 一致：web\src\platform\contract\api.v1.ts（operations=38）
```

- `api.v1.ts` 未变化属预期：旧端点 status 只写进 openapi 的 `x-pc-source-surface`，不进 TS 客户端（`scripts/contract/gen-ts-client.mjs` 只消费 `paths`/operations）。
- 验收对照：MISSING 3 ≤ 5 ✓（每条带理由）；`gen-openapi --check` exit 0 ✓；`gen-ts-client --check` exit 0 ✓；判决表 20/20 ✓。

## 六、风险与后续

1. **（已关闭）`planetreturn` 实现有、入口没开**：D2d 已按第七节补齐 BFF 白名单，桌面 Tauri 侧兜底分支本就覆盖，风险解除；原文保留以便追溯——「COVERED」只代表 Rust 有能力（`rust/horosa-western/src/astro_predictive_original.rs:97`、`:292`，经 `rust/horosa-service/src/lib.rs:1371` 兜底可达），但桌面 `astro_predictive_native` 的 method 分支（`web/src-tauri/src/lib.rs:334-350`）与 Spring BFF `METHOD_PATHS`（`backend/src/main/java/com/horosa/mobile/PredictiveController.java:124-131`）都没列它，客户端按键调用会失败。补白名单属 D2a/BFF 接线，本次未动。
2. **3 条 MISSING 需立项**：`/liureng/runyear` 与 `/predict/persianchart` 是小体量补实现；`/qizheng/moira` 是规则层大工程。三者都不应长期挂在 MISSING 里，建议下一轮定去留。
3. **台账不入库的后果**：`.artifacts/` 被 `.gitignore:34` 忽略，CI 里没有台账时 `gen-openapi` 只按常量 162 比对（`scripts/audit/gen-openapi.mjs:584-587`），判决层等于失效。CI 必须先跑 `node scripts/audit/endpoint-coverage.mjs --write`。
4. **判决文件与本文双份依据**：改判决必须同步 `scripts/audit/endpoint-decisions.json` 与本文表格，否则两份依据漂移（本次已 20/20 对齐）。
5. **`/calc/calculate` 与 `/predict/pdpoles` 是「主动下线」**：不是没人用就消失，而是口径决定不迁。若未来产品要求恢复，需重新评审（其中 `/calc/calculate` 涉及远程求值安全面，恢复必须加沙箱）。
6. **CATALOG 40 vs ModuleCatalog 39 的口径差已存在**：`lingqijing` 是先例（`rust/horosa-contract/src/lib.rs:254-256`）。对拍/校验脚本按「39 个排盘模块」写死的地方（如 `verify-modules` 计数）需注意再加 kind 会连带失败。

## 七、可达性验证（D2d）：9 条 COVERED 的「入口 → 分派 → 实现」三段

对第二节 9 条 COVERED 逐条验证移动侧真实调用链：**A 移动端 HTTP 入口 → B BFF 分派/白名单 → C Rust 实现函数**。三段齐全判 REACHABLE；缺 B 段的在本轮补 BFF（FIXED IN BFF）；Rust 服务路由面（`rust/horosa-service/src/lib.rs:72-136`）与桌面 Tauri 分支（`web/src-tauri/src/lib.rs:334-350`）不属本仓 BFF 写域，若缺则记 BLOCKED-RUST / BLOCKED-TAURI。

**前置事实（决定了修复面只可能在 Spring BFF）**：移动端 `/api/v1/predict/native` 由 `backend/src/main/java/com/horosa/mobile/PredictiveController.java:151` 承接，方法/端点经两张静态白名单转成旧核心路径（:124-137 `METHOD_PATHS`、:139-146 `ENDPOINT_PATHS`），未知组合直接 `:172 throw ApiError.bad()`（fail-closed 400）；路径还要过 `CoreTransport.java:62` 的白名单，否则同样 400。所以「Rust 有实现」不等于「移动端可达」——B 段两处必须成对补。浏览器侧白名单 `web/src/platform/tauriBridge.ts:288-360` 已含 `astro_predictive_native`(:289)、`chart3d`(:290)、`astro/secondary-source`(:350)，裸 fetch 到 `/api/v1/predict/native`(:382)，**web/src 不需要改**。

| # | 旧端点 | A 移动侧入口 | B BFF 分派（本轮结果） | C Rust 实现函数 | 结论 |
|---|--------|--------------|------------------------|-----------------|------|
| 1 | `/astroextra/returns` | `POST /api/v1/predict/native`，`method=solar_lunar_return` → 按 `params.returnType` 分叉（`PredictiveController.java:160-165`）；kind 支路 `ChartController.java:49-56 → CoreAdapter.java:22-31` | 已通：`:165` 硬编码 solarreturn / lunarreturn 两个旧端点；`CoreTransport.java:44-47` 放行 | `rust/horosa-service/src/lib.rs:1367` → `rust/horosa-western/src/astro_return_original.rs:66`；kind 支路 `rust/horosa-contract/src/lib.rs:835-836` | REACHABLE |
| 2 | `/astroextra/planetreturn` | 同 A1，`method=planetreturn`（`web/src/direction/AstroExtraReturnsOriginalPanel.tsx:94`、`AstroSwissOriginalPanels.tsx:276`） | **FIXED**：`PredictiveController.java:135` 新增 `planetreturn`→`/astroextra/planetreturn`；`CoreTransport.java:46` 放行 | `lib.rs:1371` 兜底 → `rust/horosa-western/src/astro_predictive_original.rs:292` → `planet_returns`(:97) | REACHABLE（修复后） |
| 3 | `/common/naying` | `POST /api/v1/charts/calculate`，`kind=bazi`（`ChartController.java:49-56`） | 已通：`CoreAdapter.java:22-31` → `ModuleCatalog.java:86`（`/bazi/direct`）→ `CoreTransport.java:32-35` | `lib.rs:1532` kind 门 → `rust/horosa-contract/src/lib.rs:784`/`:815` → `rust/horosa-bazi/src/metaphysics.rs:36`/`:42`（`naYin`） | REACHABLE |
| 4 | `/predict/givenyear` | 同 A1，`method=transits`（`web/src/direction/AstroTrueSolarArcTransitPanel.tsx:38`/`:100`、`AstroDirectBoard.tsx:560`） | **FIXED**：`PredictiveController.java:134` 新增 `transits`→`/predict/givenyear`；`CoreTransport.java:46` 放行 | `lib.rs:1360-1364` → `rust/horosa-western/src/astro_direction_swiss_original.rs:679`（`transits_original`） | REACHABLE（修复后） |
| 5 | `/predict/pd` | `POST /api/v1/predict/pd`（`PredictiveController.java:46`） | 已通：`:39` `javaPaths.add("/predict/pd")` | `lib.rs:91` 路由 → `:1417` `predict_pd` → `:1425` `astro_primary_direction_original::compute` | REACHABLE（无需改） |
| 6 | `/predict/pdchart` | 同 A1，`method=primary_directed_chart`（`web/src/direction/AstroPrimaryDirectedEventPanel.tsx:66`） | **FIXED**：`PredictiveController.java:136`；`CoreTransport.java:46` 放行 | `lib.rs:1369` → `rust/horosa-western/src/astro_primary_event_chart.rs:132` | REACHABLE（修复后） |
| 7 | `/predict/pd3d` | 同 A1，`method=pd_sky_geometry`（`web/src/direction/AstroPrimarySkyOriginalPanels.tsx:29`） | **FIXED**：`PredictiveController.java:137`；`CoreTransport.java:46` 放行 | `lib.rs:1368` → `rust/horosa-western/src/astro_primary_sky_geometry.rs:31` | REACHABLE（修复后） |
| 8 | `/jieqi/year` | `POST /api/v1/charts/calculate`，`kind=nongli` / `calendar`（`ChartController.java:49-56`） | 已通：`ModuleCatalog.java:137-138` → `CoreTransport.java:32-35` | `rust/horosa-contract/src/lib.rs:821-822` → `rust/horosa-contract/src/nongli_calendar.rs:721-724` → `:655`/`:672` | REACHABLE |
| 9 | `/planetarium/state` | 同 A1，`endpoint=chart3d`（`web/src/platform/planetarium/planetariumState.ts:149`）与 `endpoint=astro/secondary-source`（`tauriBridge.ts:350`） | **FIXED**：`PredictiveController.java:145-146` 两条；`CoreTransport.java:47` 放行 `/planetarium/state`（`/chart3d/state` 已由 `ModuleCatalog.java:139` 自动入表，不重复加） | `lib.rs:583-584` `chart3d_state::compute`；`lib.rs:1306-1319` → `rust/horosa-secondary/src/planetarium_astrodata_original.rs:369` `from_request`；kind 支路 `rust/horosa-contract/src/lib.rs:810` | REACHABLE（修复后） |

**结论统计：9/9 REACHABLE；BLOCKED-RUST 0；BLOCKED-TAURI 0；其中 5 条靠本轮 BFF 补白才可达**（#2 #4 #6 #7 #9）。#9 占两条端点键（`chart3d` + `astro/secondary-source`），故本轮共补 6 个键。

### 7.1 本轮 BFF 改动（唯二文件，均属 backend 写域）

1. `backend/src/main/java/com/horosa/mobile/PredictiveController.java`
   - `METHOD_PATHS` 6→10 对（:124-137），新增 :132-133 注释 + `:134`（`transits`→`/predict/givenyear`）、`:135`（`planetreturn`→`/astroextra/planetreturn`）、`:136`（`primary_directed_chart`→`/predict/pdchart`）、`:137`（`pd_sky_geometry`→`/predict/pd3d`）。
   - `ENDPOINT_PATHS` 2→4 对（:139-146），新增 :143-144 注释 + `:145`（`chart3d`→`/chart3d/state`）、`:146`（`astro/secondary-source`→`/planetarium/state`）。
2. `backend/src/main/java/com/horosa/mobile/CoreTransport.java`（:40-49）：注释补「主限事件盘/3D、流年、行星返照、天文馆图层都不属于 39 模块目录」，放行列表加入 `/predict/givenyear`、`/predict/pdchart`、`/predict/pd3d`、`/astroextra/planetreturn`、`/planetarium/state`（`/chart3d/state` 走模块表，不重复）。

未新增任何 Spring 路由：`/api/v1` 端点仍是 39 条，`/modules` 仍是 39 个 kind，`verify-modules` 计数不变；旧核心路径常量核对自 `.data/pc-core-build-spike/source/astrostudy/src/main/java/spacex/astrostudy/helper/AstroHelper.java:51`(givenyear)、`:59`(pdchart)、`:89`(planetreturn)、`:92`(planetarium.state)、`:93`(chart3d.state)、`:94`(pd3d)。

### 7.2 复核事实：为什么这两条服务路由面都不用改

- **Rust 服务**：`rust/horosa-service/src/lib.rs:72-136` 只暴露 `/api/v1/*` BFF 面（`:79` charts/calculate、`:82` chart-rpc、`:84` predict/native、`:91` predict/pd…），本来就不暴露旧核心 `/predict/*`、`/astroextra/*`；`predict_native` 的 endpoint 白名单（`:489-532`）已含 `astro_predictive_native`(:491)、`chart3d`(:493)、`astro/secondary-source`(:523)，method 分派在 `:1357-1372`。故 Rust 侧无需改动。
- **桌面 Tauri**：`web/src-tauri/src/lib.rs:334-350` 的 `astro_predictive_native` 分支虽未显式列 `planetreturn`，但 `:347` 的兜底分支已转给同一条 `astro_predictive_original::calculate`，桌面端本就可达，**不属于 BLOCKED-TAURI**（第六节风险 1 的旧判断就此关闭）。
- **旧核心路径与 Rust 路径不同名**：BFF 走旧核心路径（`/predict/givenyear` 等），Rust 走 endpoint/method，两者是同一能力的两个面，不能互相校验路径名（BFF `/predict/pdchart` ↔ Rust `primary_directed_chart` 是一一对应，靠本节表格维护）。

### 7.3 实测

```text
$ node scripts/audit/gen-openapi.mjs
[contract] ✓ 已写入：docs\contract\openapi.v1.json（paths=32 / operations=38 / controllers=8 / 基准=162 / 全量=200）
$ node scripts/audit/gen-openapi.mjs --check
[contract] ✓ 一致：paths=32 条（operations=38，controllers=8）；基准冻结面=162 条 ✓；通配代理=1 条；全量冻结面=200
$ node scripts/contract/gen-ts-client.mjs
[client] ✓ 已写入：web\src\platform\contract\api.v1.ts（operations=38，行数=709）
$ node scripts/contract/gen-ts-client.mjs --check
[client] ✓ 一致：web\src\platform\contract\api.v1.ts（operations=38）
$ mvn -o -B -f backend/pom.xml -q -DskipTests compile
（exit 0；仅 JDK 25 的 jansi/Unsafe 弃用告警）
```

- 生成物本次**确有变化但只是源码行号引用**：`nativePredictive()` 由 :141 下移到 :151（注释 + 4 条 METHOD_PATHS 插在其前），`docs/contract/openapi.v1.json` 第 3141/3148/3202 行的 `description`/`line` 与 `api.v1.ts:501` 的 `source` 同步为 :151；`paths`/`operations`/`基准 162`/`全量 200` 全部未变（未加路由，符合预期）。
- 生成物一律用脚本重跑，未手改；`api.v1.ts` 属生成物，改动仅 :501 一处行号。

### 7.4 残留风险（本轮新增）

1. **`Map.of` 已顶到上限（已由 7.5 加防呆）**：`METHOD_PATHS` 现为 10 对（`PredictiveController.java:124-137`），`Map.of` 最多 10 对；再加第 11 个方法必须换 `Map.ofEntries`，否则编译期就报错。这是下一轮加方法的前置改造。
2. **两处白名单必须成对改（已由 7.5 关闭）**：`PredictiveController` 映射表与 `CoreTransport.java:62` 的 `javaPaths` 若只改一处，运行期统一表现为 400，且现有测试**没有**任何断言覆盖这两张表（`backend/src/test/` 全目录 grep 无 `METHOD_PATHS`），属于无护栏区，建议后续补一个「映射键 → 放行路径」的表驱动测试。
3. **`applyTargetArgs` 未覆盖新方法**（`PredictiveController.java:174-178` 只对 solarreturn/lunarreturn/profection/solararc/planetaryarc 生效）：新方法（transits/planetreturn/pdchart/pd3d）按旧核心 `getParams()` 只吃基础参数，当前正确；若将来某个方法需要 `targetDate`/`returnZone` 之类派生参数，必须同步扩这段前缀判断，否则参数会静默丢失。
4. **旧核心仍是唯一实现源**：移动 BFF 的 `horosa.core.url`（Java 旧核心）与 Rust 服务是双面，一旦旧核心下线，这 9 条会同时失效；迁移时需先把 `METHOD_PATHS`/`ENDPOINT_PATHS` 的转发目标从旧核心路径改到 Rust BFF 面。

### 7.5 护栏（D2e）

本轮补上表驱动护栏：`backend/src/test/java/com/horosa/mobile/PredictiveWhitelistTest.java`（8 个 @Test，纯 JUnit5 + assertj，**不启 Spring 上下文**——直接 `new CoreTransport(new StandardEnvironment(), ObjectMapper, new ModuleCatalog(), new PcSchema(json))` 读包级字段 `javaPaths`，等价于 `CoreTransport.java:62` postFixed 首行判定；8 条用例 1.2s 跑完，含编译整轮约 13s）。

**不变量（8 个 @Test 覆盖 5 组）**

1. **映射表 ↔ 放行表双向对齐**：`PredictiveController.METHOD_PATHS`（10 对）与 `ENDPOINT_PATHS`（4 对）的每个 value 必须 ∈ `javaPaths`，否则运行期 `ApiError.bad()` 400（`PredictiveWhitelistTest.java:88-104`）；反向再读 `CoreTransport.java:39` 的 `javaPaths.add("/predict/pd")` 与 `:44-47` 的 `List.of(12 条)`，13 条显式字面量必须都能被某张映射表命中，否则报「孤儿放行」（`:106-127`）。同时断言这 14 个 value 都不在 `pythonPaths`（该批全是旧 Java 核心端点，postFixed 传 false）。
2. **形态约束**：key 匹配 `^[a-z][a-z0-9_]*(/[a-z0-9][a-z0-9_-]*)*$`；value 以 `/` 开头、不含空白、不含 `//`、不以 `/` 结尾；表内 value 不重复、两表 value 不相交（`:129-148`）。
3. **Rust 侧分派交叉断言**（核心诉求）：每个转发目标必须满足其一——(a) `rust/horosa-contract/src/lib.rs` 模块表里有同名路径字面量（`:282-302`，覆盖 7 个），或 (b) 命中测试内 `RUST_EVIDENCE` 的 7 条 `file#fn`（`/predict/pd`→`rust/horosa-service/src/lib.rs#predict_pd`、`/predict/givenyear`→`rust/horosa-western/src/astro_direction_swiss_original.rs#transits_original`、`/astroextra/planetreturn`→`rust/horosa-western/src/astro_predictive_original.rs#planet_returns`、`/predict/pdchart`→`...astro_primary_event_chart.rs#compute`、`/predict/pd3d`→`...astro_primary_sky_geometry.rs#compute`、`/planetarium/state`→`rust/horosa-secondary/src/planetarium_astrodata_original.rs#from_request`、`/astroextra/ephemeris`→`rust/horosa-western/src/astroextra_engine.rs#build_ephemeris`），每条都校验文件存在且含该符号，证据表留陈旧键也红灯（`:150-170`）。
   method 维度：每个 method key 必须命中 `rust/horosa-service/src/lib.rs:1357-1372` 的显式臂，或走 `:1371` 的 `other =>` 兜底且字面量真在 `astro_predictive_original.rs:291-297` 的方法表（目前仅 `planetreturn`）；Rust 有分支的还要求桌面 `web/src-tauri/src/lib.rs:334-349` 同步有；`solar_return`/`lunar_return` 按别名 `solar_lunar_return` 校验（对应 `PredictiveController.java:162-165` 的 returnType 特判，别名分支被删也会红）；`profection` 单列 `KIND_ROUTE_ONLY`——Rust 的 `/predict/native` 没有该 method 分支，真实入口是 kind 路由（契约 `:289` 的 `/predict/profection`），测试不把它伪装成「转发已接通」。endpoint 维度：每个 endpoint key 必须在 Rust 的 `if !matches!(endpoint, ...)` 白名单（`rust/horosa-service/src/lib.rs:489-530`）里，且 `astro_predictive_native` 本身在名单内（`:209-222`）。
4. **Map.of 10 对上限防呆**：两表 size ≤ 10；只要 >10 源码就必须已出现 `Map.ofEntries(`，否则红灯（`:224-244`）。`Map.of` 第 11 对本来就是编译错误，这条把「改表时忘了换 `Map.ofEntries`」从编译期错误前移成一条自解释的测试失败。
5. **派生参数前缀与映射表同源**：`PredictiveController.java:174-176` 的 5 个 `path.startsWith(...)` 前缀必须 ⊆ `METHOD_PATHS.values()`（`:246-259`），防止改表后 `applyTargetArgs` 静默失效（7.4-3）。

**负例实测（两次，均「先绿 → 红灯 → 字节级还原」）**

```text
# 负例 1：删掉放行项（CoreTransport.java:44-47 的 List.of 里去掉 "/predict/pd3d"）
[ERROR] PredictiveWhitelistTest.everyMappedPathIsWhitelistedByCoreTransport:95
        [METHOD_PATHS[pd_sky_geometry]=/predict/pd3d 未进 javaPaths：postFixed 会 400]
[ERROR] Tests run: 1, Failures: 1, Errors: 0, Skipped: 0      # mvn exit 1

# 负例 2：删掉映射条目（PredictiveController.java 的 "pd_sky_geometry" → "/predict/pd3d"），放行项保留
[ERROR] PredictiveWhitelistTest.explicitCoreWhitelistHasNoOrphans:123
        [CoreTransport 放行了 /predict/pd3d，但两张映射表都不再转发它（成了没人用的孤儿放行）]
[ERROR] Tests run: 1, Failures: 1, Errors: 0, Skipped: 0      # mvn exit 1
```

两次还原都用 `git show HEAD:<path> > /tmp/x && cp /tmp/x <path>`（保留 CRLF，字节级），还原后 `git status --porcelain backend/src/main/java/` 为空。

**实测（还原后）**

```text
$ mvn -o -B -f backend/pom.xml test -Dtest=PredictiveWhitelistTest
[INFO] Tests run: 8, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 1.205 s
[INFO] BUILD SUCCESS

$ git status --porcelain backend/src/test/
?? backend/src/test/java/com/horosa/mobile/PredictiveWhitelistTest.java
```

**维护约定**：新增/删除转发方法时三处同改（两张映射表 + `CoreTransport` 显式放行），再跑本类；新 value 若不在契约模块表，必须补一条 `RUST_EVIDENCE`（`file#fn`）；表涨到第 11 对时先换 `Map.ofEntries`。测试从当前工作目录向上找 `backend/pom.xml` + `rust/horosa-service/src/lib.rs` 定位仓库根（`:357-368`），所以需在 backend 模块目录下跑（IDEA 从任意处跑也成立）。

