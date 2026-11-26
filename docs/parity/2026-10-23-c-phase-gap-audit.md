# 阶段 C 缺口底账（2026-10-23）

> 只读研究（task-67）。输入：`docs/parity/2026-10-23-technique-map.md` §4.1 :222-237 的 14 条「档1 真缺口」、`docs/architecture/2026-10-23-technique-module-map.md`、`docs/architecture/2026-10-23-type-migration-plan.md`、参考端 Python/JS 源码、本仓 rust/ 与 web/。
> 结论口径：本文件不改任何代码/契约，也不改 technique-map；它给出「每条缺口在哪个层真缺」的可复核底账。
> 时间戳：2026-10-23（阶段 C 开工前）。所有 `file:line` 均为本次实测位置（HEAD 1db4c2b 之后工作树，rust/web 未改动）。

## 0. 结论速览：14 条不是 14 个计算缺口

technique-map §4.1 的判定方法是「Rust 全仓 grep 技法关键词（givenyear/lunation/balbillus/greatconj/…）命中为 0 → 判无实现」。该法在本仓会漏判：本仓命名用 snake_case 且按算法族分文件（`great_conjunctions`、`planet_cycles`、`eclipse_detail`、`term_distributions`、`prenatal_syzygy`、`planet_returns`、`relative_score`、`age_point`），前端还有一层逐字 TS 移植（`web/src/ai/original/...`、`web/src/direction/*Original.ts`）。逐条复核后分为三类：

| 类别 | 条数 | 含义 | 条目 |
| --- | --- | --- | --- |
| A 已落地未登记 | 8 | Rust 有生产实现 + `/api/v1/predict/native` 有 method + web 有面板；缺的是登记、端点级金标与文档判定 | greatconj、eclipsedetail、planetcycles、dist、prenatal_syzygy、planetreturn、relative、agepoint |
| B 仅前端 TS 计算 | 3 | 算法只在 web/TS（逐字移植），Rust/契约层无实现 | lunation、balbillus、persianchart（整盘） |
| C 形状/端点缺 | 3 | 计算碎片已有，但没有参考形状的端点（缺字段或缺多年聚合） | givenyear、pd3d、returns timeline |

**真正的计算缺口 = B(3) + C(3) = 6 条**；另外 8 条应先补「登记 + 端点金标」，不要重复移植算法。

## 1. 三层口径（本文件每条缺口都按此拆）

1. **计算层**：算法是否存在于 `rust/horosa-western/`（或 `horosa-india`/`horosa-contract`），可否被单测/金标直接验证。
2. **端点层**：是否有 `/api/v1/predict/native` 的 method 分派（`rust/horosa-service/src/lib.rs:1357-1373`）、是否在 `docs/contract/openapi.v1.json`（32 paths/38 operations）里、是否有端点级金标（`rust/server-rs/tests/endpoints/`：predict-native 62 例、predict-pd 14 例、pc-operations 39 例，合计 115）。
3. **呈现层**：web 面板入口（`web/src/direction/AstroDirectBoard.tsx` 星运页签）、AI 快照（`web/src/ai/original/**`）、以及 .artifacts/endpoint-coverage.json 的登记行。

「A 类已落地」只表示三层里第 1、2、3 层都通，**不等于已对拍**——A 类里只有 planetreturn（4 例）与 transits/givenyear 相关（若干例：b01-t0/t1/t2-transits 等）有端点级金标。

## 2. 14 条逐条底账

### 2.1 givenyear（流年法）— C 类：端点形状缺
- REF：`astropy/websrv/webpredictsrv.py:156` → `astropy/astrostudy/perpredict.py:2197 getGivenYear`；前端 `astrostudyui/src/components/astro/AstroGivenYear.js`。
- 入：`date/time/zone/lat/lon/hsys/asporb` + `dirLat/dirLon/dirZone`；出：`{date, pos:{lat,lon}, chart:{objects,aspects}, dirParams, lots}`。
- 我方：无 `given_year` method；web 页签 `AstroDirectBoard.tsx:558-561`（`currentTab === 'givenyear'`）实调 `AstroTrueSolarArcTransitPanel method="transits"`，即 `astro_predictive_native{method:"transits"}`（`AstroTrueSolarArcTransitPanel.tsx:66-69`，参数 `targetDate/targetTime/...transitSelection`）。Rust 侧 `astro_direction_swiss_original.rs:568 transits_original`。
- 判定：⚠️ 部分。流年盘（objects/aspects）有；参考的 `lots`/`dirParams` 未见端点输出（transits 金标（b01-t0/t1/t2-transits 等）只钉 chart 形状）。
- 影响面：`astro_direction_swiss_original.rs:568` 或新增 method；web `AstroTrueSolarArcTransitPanel.tsx`；无契约 kind。**小**（P1）。

### 2.2 greatconj（大合相）— A 类
- REF：`astropy/websrv/webastroextrasrv.py:125` → `astropy/astrostudy/astroextra.py:2051 compute_great_conjunctions`。
- 入：`startYear/endYear`（默认 1900/2100，跨度 ≤3400）；出：`{conjunctions:[{jd,year,month,day,hour,lon,sign}], startYear, endYear}`。
- 我方：`rust/horosa-western/src/astro_original_cycles_audit.rs:99 great_conjunctions` → 经 `astro_direction_swiss_original.rs:666` 与 `lib.rs:1357-1373`（method `great_conjunctions`）；web 面板 `web/src/direction/AstroOriginalCyclesAuditPanel.tsx:13,46`（invoke 同一 method），宿主 `AstroSwissOriginalPanels.tsx:112`。
- 可对拍性：**无端点级金标**；模块级金标在 `astro_original_cycles_goldens.rs:7/25/43/74`。补端点金标即可，不需新算法。
- 影响面：`rust/server-rs/tests/endpoints/predict-native.json.gz`（加 case）+ coverage/technique-map 登记。**小**（P1，组 G1）。

### 2.3 eclipsedetail（日月食时长）— A 类
- REF：`webastroextrasrv.py:165` → `astroextra.py:2441 compute_eclipse_detail`；出 `{kind,durationHours,influence,influenceUnit}`（入 `date/time/zone/eclipseKind`）。
- 我方：`astro_original_cycles_audit.rs:152 eclipse_detail`（同一 method 分派）；web `AstroOriginalCyclesAuditPanel.tsx:53-72`、`renderers/mundane/MundanePanel.tsx:195/757/814-815`。
- 判定：计算已在；缺端点金标与登记。**小**（P1，G1）。

### 2.4 planetcycles（行星会合周期）— A 类
- REF：`webastroextrasrv.py:135` → `astroextra.py:2122 compute_planet_cycles`；入 `startYear/endYear/p1/p2/aspect/center(+gpsLon/gpsLat)`；出 `{events,startYear,endYear,p1,p2,aspect,center}`。
- 我方：`astro_original_cycles_audit.rs:100 planet_cycles`；web 同上面板（`:13` `planet_cycles` 分支）。
- 判定：A 类；**小**（P1，G1）。

### 2.5 dist（界推运）— A 类
- REF：`astropy/websrv/webpredictsrv.py:413`（`obj={'dist': predict.getDistributions()}`）→ `perpredict.py:404` → `astropy/astrostudy/termdirection.py:168 getList`；出 `rows:[{startArc,endArc,distributor,sign,startDate,endDate,participants[]}]`。
- 我方：`rust/horosa-western/src/astro_term_distributions_original.rs:164 compute`（`lib.rs` method `term_distributions`）；web `web/src/direction/AstroTermDistributionsPanel.tsx:9` + `AstroDirectBoard.tsx:494-496`；AI 快照 `web/src/ai/original/predictive/distributionsSnapshot.ts`（取数层换为入参 rows）。
- 判定：A 类；无端点级金标。**小**（P1，G2）。

### 2.6 lunation（月相推运）— B 类：仅前端
- REF：`astrostudyui/src/utils/lunationPhase.js:58 computeLunationPhase/:64 buildLunationPhases/:90 phaseAtAge`（`AstroLunationPhase.js:1` 注释「无自有请求，数据整份派生自 chartObj」）；纯派生，无后端。
- 我方：web 逐字移植 `web/src/ai/original/astro/lunationPhase.ts`（原版 sha256 bf3a3eab…，147 行）+ 面板 `AstroLunationPhasePanel.tsx:4-5,9`（本地 `buildLunationPhases(chart,{maxAge})`）+ `AstroDirectBoard.tsx:606-607`；`web/src/direction/lunationPhaseOriginal.ts`。Rust 0；无 method；无契约 kind。
- 判定：⏳ 真缺口（计算只在 TS）。可对拍性：只有源码级（`web/tests/astro-egypt-lunation-original-source.test.tsx`）；要端点级需新录。
- 影响面：新增 `rust/horosa-western/src/astro_lunation_original.rs` + `astro_predictive_original.rs:288-294` 加 arm + `lib.rs` method + 金标 +（可选）面板切后端。**小**（P1，G4；与 balbillus 同文件，需串行）。

### 2.7 balbillus（巴尔比卢斯 129 年法）— B 类：仅前端
- REF：`astrostudyui/src/utils/balbillus.js:145 buildBalbillusContext/:179 buildBalbillusRoots/:201 buildBalbillusChildren/:231 buildBalbillusSnapshotText`（常量 `BALBILLUS_TOTAL=129:BALBILLUS_YEARS:25`）；`AstroBalbillus.js` 只吃 chartObj。
- 我方：web 逐字移植 `web/src/ai/original/astro/balbillus.ts`（原版 sha256 3971290c…，292 行）+ 面板 `AstroClassicalTimeLordsOriginalPanels.tsx:77 AstroBalbillusOriginalPanel`（无 `invokeAstroPredictiveNative` 调用 → 本地算）+ `AstroDirectBoard.tsx:592-595`。Rust 0；无 method。
- 判定：⏳ 真缺口；含擢升度削减/年主撤销规则，移植量中等。**中**（P2，G5；与 lunation 同文件，串行）。

### 2.8 pd3d（主限 3D 天球）— C 类：3D 形状端点缺
- REF：`webpredictsrv.py:560` → `perpredict.py:2671 getPrimaryDirection3D`；底层 `astropy/astrostudy/pd_engine.py`（`arc_placidus:201`、`arc_regiomontanus:257`、`build_directions:603`、`position_circle_samples:781`）；出 `{frame:{armc,phi,eps,epsMean,jd,pdMethod,pdType,pdTimeKey}, points, circles:[{type:horizon-east|meridian|prime-vertical|sampled|position-circle|ecliptic-meridian|hour-circle}], rows}`；前端 `components/astro3d/PDSphereEngine.js`（2342 行）消费该形状。
- 我方：`rust/horosa-western/src/astro_primary_sky_geometry.rs:31 compute` 只返回本命赤道几何（ra/declination/hourAngle/altitude/azimuth/diurnalSemiArc/aboveHorizon）且 `fullPrimaryDirectionsSupported:false`；`astro_primary_event_chart.rs:132 compute` 是 2D 事件盘（`MAX_PD3D_SOURCE_POINTS:29`）；web `AstroOriginalPrimaryEvent3DSphere.tsx` 用本地几何（`pdHouseCuspsOriginal`、`astroPrimarySphereGeometry.ts`），**无 invoke → 无后端 pd3d 数据面**。
- 判定：⏳ 真缺口（frame/circles/rows 无端点）。对拍只能新录端点（无现成 case）。影响面最大：新 method + 复用 `pd_engine` 弧/圆算法 + 前端切换；**大**（P2/P3，G7）。

### 2.9 prenatal_syzygy（产前朔望）— A 类
- REF：`webastroextrasrv.py:45` → `astroextra.py:2352`；出 `{type,jd,datetime,date,time,sunLon,moonLon,daysBeforeBirth,hylegBody,hylegDegree,hylegSign,hylegSignlon}`（找不到时 `{type:null}`）。
- 我方：`rust/horosa-western/src/astro_predictive_original.rs:232 prenatal_syzygy`（dispatch :291）；web 面板 `AstroPredictiveOriginalPanels.tsx:41` + `AstroDirectBoard.tsx:608`；coverage 行 NATIVE-ALIAS[`astro_predictive_native:natal`]（命名待校准）。
- 判定：A 类；无端点级金标。**小**（P1，G2）。

### 2.10 planetreturn（行星回归）— A 类，已有金标
- REF：`webastroextrasrv.py:155` → `astroextra.py:2283`；出 `{returns:[{date,time,datetime,jd,which,passes:[{pass,retrograde,jd}]}], natalLon, body}`（`body` 默认 Saturn，`count` 1..12）。
- 我方：`astro_predictive_original.rs:97 planet_returns`（dispatch :292）；web `AstroExtraReturnsOriginalPanel.tsx:93-94` + `AstroDirectBoard.tsx:609`；**端点金标 4 例**：`b01/b08-planetreturn-saturn`、`b01-planetreturn-jupiter`、`b01-planetreturn-moon`。
- 判定：A 类且已对拍；仅剩 technique-map 判定与 coverage 登记更新。**最小**（P0）。

### 2.11 returns timeline（回归轴年表）— C 类：缺聚合端点
- REF：`webastroextrasrv.py:85` → `astroextra.py:1898 build_return_timeline`；出 `{rows:[{year,solarReturn,lunarReturn,solarAsc,lunarAsc}]}`。
- 我方：`rust/horosa-western/src/astro_return_original.rs:66 compute` 只算**单张**太阳/月亮返照盘（`returnType`、`targetDate`、`solarReturnVariant`、`returnLatitudeMode`）；web `AstroReturnTimelineOriginalPanel.tsx:5-6,38-45` 自己逐年循环调 `solar_lunar_return`（端点金标 2 例：b01-solar_lunar_return-solar/-lunar）。
- 判定：⚠️ 计算可组合、形状缺单端点；加 method `return_timeline`（内部循环既有 compute）即可与参考同形。**小**（P1，G3）。

### 2.12 relative（关系量化）— A 类
- REF：`webpredictsrv.py:175` → `astroextra.py:2598 build_relative_score`（`score_relative_comp:2553`）；出 `{score,aspects,highlights,challenges,raw}`。
- 我方：`astro_direction_swiss_original.rs:673 relative_score → astro_original_derived_parity.rs`，另有 `:15 relative_score_auto → astro_original_chartcomp.rs:134 calculate`；web `AstroOriginalDerivedPanel.tsx:80,107`（下拉「关系综合评分（ChartComp）」）+ `components/result/AstroOriginalSynastryNative.tsx:79`（`relative_score_auto`）。
- 判定：A 类；`/modern/relative` 的 GOLDEN 只覆盖 synastry/composite，`relative_score` 本体无端点 case。**小**（P1，G1）。

### 2.13 agepoint（Huber 年龄点）— A 类
- REF：`webpredictsrv.py:437`（`{'agepoint': predict.getAgePoint()}`）→ `perpredict.py:445` → `astropy/astrostudy/agepoint.py:58 compute`；出 `{asc,kochCusps,maxAge,points:[{house,aspectTo,aspect,cuspCrossing,aspects,aspectAge}],crossings}`。
- 我方：`astro_direction_swiss_original.rs` 的 `age_point`（:467，:753 有 Koch/6 年单测）；web `AstroAgePointOriginalPanel.tsx:79`（method `agepoint`）+ `AstroDirectBoard.tsx:499-501`。
- 判定：A 类；无端点金标。**小**（P1，G2）。

### 2.14 persianchart（波斯向运整盘）— B 类：仅前端整盘
- REF：`webpredictsrv.py:310` → `perpredict.py:2317 getPersianDirectedByDate`（`symbolicdir.compute(chart,ageYears,rateKey,asporb,nodeRetrograde,direction)`，`astropy/astrostudy/symbolicdir.py:17`）；出 `{date,rateKey,direction,ageYears,chart:{objects,aspects},natalChart:{chart,aspects:{normalAsp,immediateAsp,signAsp}},lots}`。
- 我方：Rust 只有年主族 `western_six_techniques.rs:100 symbolic/:162 agepoint`（firdaria/yearsystem129），**无整盘**；web `AstroPersianOriginalPanel.tsx:22,25` 本地 `persianSymbolicOriginal.ts` 计算 + `AstroDirectBoard.tsx:529-531`；coverage 该端点为 MISSING（「需单独立项…没有波斯盘整盘」）。
- 判定：⏳ 真缺口（计算层整盘 + 端点层都缺）。影响面：`western_six_techniques.rs` 扩整盘 + 新 method + 契约 kind 争议（40 kind 里无 persian）+ 金标；**中**（P2，G6）。

## 3. 改动影响面矩阵

| # | 缺口 | 计算层文件（改/新增） | 端点层（method/契约） | 端点金标 | 呈现层 | 共享热点/冲突 | 组 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | givenyear | `astro_direction_swiss_original.rs:568` 扩字段 | `transits` 扩或新 method；无 kind | 6 例（transits） | `AstroTrueSolarArcTransitPanel.tsx` | `swiss_original` 分派 | G3 |
| 2 | greatconj | 已有（cycles_audit:99） | `great_conjunctions` 已登记 | 0 → 新录 | 已有面板 | `lib.rs:1357-1373` | G1 |
| 3 | eclipsedetail | 已有（:152） | `eclipse_detail` | 0 → 新录 | 已有 | 同上 | G1 |
| 4 | planetcycles | 已有（:100） | `planet_cycles` | 0 → 新录 | 已有 | 同上 | G1 |
| 5 | dist | 已有（term_distributions:164） | `term_distributions` | 0 → 新录 | 已有 | 独立 | G2 |
| 6 | lunation | **新增** `astro_lunation_original.rs` | 新 method；无 kind | 0 → 新录 | 面板切后端（可选） | `astro_predictive_original.rs:288-294` | G4 |
| 7 | balbillus | **新增** `astro_balbillus_original.rs` | 新 method；无 kind | 0 → 新录 | 面板切后端（可选） | 同上（串行于 6） | G5 |
| 8 | pd3d | 扩 `astro_primary_sky_geometry.rs`+新 frame/circles 模块 | 新 method `pd3d`；无 kind | 0（从未录） | `AstroOriginalPrimaryEvent3DSphere.tsx` 换源 | 与 `primary_event_chart`/`pd_engine` 弧算法共享 | G7 |
| 9 | prenatal_syzygy | 已有（predictive_original:232） | `prenatal_syzygy` | 0 → 新录 | 已有 | 独立 | G2 |
| 10 | planetreturn | 已有（:97） | `planetreturn` | **4 例已有** | 已有 | 独立 | P0 |
| 11 | returns timeline | 复用 `astro_return_original.rs:66` | **新** `return_timeline`（循环聚合） | 2 例基础 | `AstroReturnTimelineOriginalPanel.tsx` 简化 | 独立 | G3 |
| 12 | relative | 已有（derived:15/673、chartcomp:134） | `relative_score(_auto)` | 0 → 新录 | 已有 | 独立 | G1 |
| 13 | agepoint | 已有（:467） | `agepoint` | 0 → 新录 | 已有 | 独立 | G2 |
| 14 | persianchart | **新增整盘**（`western_six_techniques.rs` 扩） | 新 method；kind 待议 | 0 → 新录 | 面板切后端（可选） | 与 `symbolic`/`agepoint` 同文件 | G6 |

共享文件清单（所有批次都要改，必须串行或按 hunk 切）：`rust/horosa-service/src/lib.rs:1357-1373`、`docs/contract/openapi.v1.json`、`.artifacts/endpoint-coverage.json`（生成物）、`docs/parity/2026-10-23-technique-map.md` §4.1、`rust/server-rs/tests/endpoints/*.json.gz`。

## 4. 建议实施顺序

**P0（半天，只登记不动算法）**：① 用 existing goldens 复核 A 类 8 条的 method 名称并从 `endpoint-coverage.json` 的 NATIVE-ALIAS 提升为正式登记；② 修正 technique-map §4.1 的判定列（标注「命名差异误判」）；③ planetreturn 已有 4 例金标，直接写「已对拍」。
**P1（1–2 天，小改）**：G3（return_timeline + givenyear lots/dirParams）→ G2（dist/prenatal/agepoint 端点金标）→ G1（cycles 3 条 + relative 端点金标）→ G4（lunation 移植 + 金标）。
**P2（3–5 天，中）**：G5（balbillus 移植）→ G6（persian 整盘 + 契约 kind 决策）→ G7（pd3d frame/circles/rows，需先补 `pd_engine` 等价圆采样）。
并行约束：G1/G2/G3 可并行（不同 method，最后统一改 `lib.rs` 分派一处）；G4/G5 必须串行（同一 `astro_predictive_original.rs`）；G7 单独工作流。

## 5. 口径纠正与遗留（只报告，不改）

1. technique-map §4.1 :222-237 的「Rust 计算无实现」判定基于关键词 grep（`givenyear`/`greatconj`/…），对 snake_case 与分族文件失效——A 类 8 条即误判。
2. `.artifacts/endpoint-coverage.json` 里 `/predict/givenyear` 标 COVERED[`predict_native:transits`]、`/predict/pd3d` 标 COVERED[`predict_native:pd_sky_geometry`]，二者是「近似覆盖」而非同形状覆盖（见 2.1/2.8），建议登记时降为 PARTIAL。
3. `/astroextra/prenatal_syzygy` 记作 NATIVE-ALIAS[`astro_predictive_native:natal`]，method 名应为 `prenatal_syzygy`（`astro_predictive_original.rs:291`）。
4. 类型迁移纲领 `docs/architecture/2026-10-23-type-migration-plan.md:80` 写「C 类 16 技法拆文件」，而 `:13` 名单实为 17 kind（astrology…chart3d）——与阶段 C 拆文件范围相关，建议先定 16/17。
5. 本次未核实 `rust/server-rs/tests/endpoints/` 的录制/更新命令入口（未在脚本清单中确认），故 A 类「补金标」的具体执行命令需由后续执行者确认；不臆造。
6. 本任务未改任何代码、未起服务、未跑 build/vitest。

## 6. 复核命令（可复制）

```bash
# 分派与实现
grep -n "term_distributions\|solar_lunar_return\|pd_sky_geometry\|stellar" rust/horosa-service/src/lib.rs | head -20
grep -n "pub fn \(great_conjunctions\|planet_cycles\|eclipse_detail\)" rust/horosa-western/src/astro_original_cycles_audit.rs
grep -n "pub fn calculate" -A8 rust/horosa-western/src/astro_predictive_original.rs
# 面板与数据源
grep -n "currentTab === 'givenyear'\|currentTab === 'lunationphase'\|currentTab === 'persiandirected'" web/src/direction/AstroDirectBoard.tsx
grep -rn "invokeAstroPredictiveNative" web/src/direction/*.tsx | head -30
# 金标 case
node -e "const z=require('zlib'),fs=require('fs');const j=JSON.parse(z.gunzipSync(fs.readFileSync('rust/server-rs/tests/endpoints/predict-native.json.gz')));console.log(j.cases.length)"
```
