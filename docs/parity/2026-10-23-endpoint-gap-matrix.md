# 端点金标 115 例缺口归因矩阵（B8 / task-88）
HEAD `384a756`｜金标 `rust/server-rs/tests/endpoints/*.json.gz`（115 例 = pd 14 + nat 62 + pc 39）｜我方实测 `.artifacts/endpoint-golden-report-full.json`（MAX_DIFFS/SAMPLES=200 复跑，08:20）｜机读矩阵 `.artifacts/endpoint-gap-matrix.json`（生成脚本 `.artifacts/gap-build-matrix.cjs`）。只读分析：本轮未改任何源码/金标/测试。

## 0. 结论
- **114/115 红**，唯一通过 = pc `controlled-Julian-last-day`。五类：**STRUCTURE 73 / STATUS_MISSING 32 / STATUS_BLOCKED 4 / ENVELOPE 4 / ECHO 1**（脚本断言 `total==115` 与「五类和==114」实测通过）。
- 最大簇 **pc-chart 28 例不是「引擎缺字段」，是 PC 路由接错实现**：kind 级 astrology 仍 25/25 全绿（39 kind 1168/1168，`.artifacts/bff-golden-report.json` 08:29），而 PC 走 `rust/horosa-western/src/astro_engine.rs:587 compute_western_chart` 这个基础本命引擎，不产生富化字段。修法 = 改路由到 `rust/horosa-contract/src/astro_relative.rs:246 astrology`（含 `western_params` 回显 :55-102 与 32 对象派生层），成本 M 2–3d，**不是逐字段补 30 个字段**。
- **114 例只对应 18 个根因组**（最大 28 / 最小 1）：修 18 处即全绿，不是 114 个独立缺陷。
- 「S 级」共 **17 例**可当天清：ENVELOPE 4（只需补 1 个 `ResultCode`）+ ECHO 1（秒取整改 round）+ transits 5（`targetDate` 未透传）+ secondary 3（金标入参契约：family 非必填）+ planetreturn 3（多余键）；另 32 例是**移植缺口而非回归**（500/501）：returns 15、pc-analysis 9、pdchart 2、transits 5、secondary 3、placidus 1、planetreturn Moon 1，与 task-86「B8 组 14 例」同批，本轮细分到根因。

## 1. 口径与可复跑命令
金标 = 参考 Spring BFF 于 2026-10-23 录制；我方 = `HOROSA_ENDPOINT_REPLAY=1` 跑 `rust/server-rs/tests/endpoint_goldens.rs`，经 `horosa_service::app()` 真实 HTTP 层回放（非直接调函数）。分类口径（脚本 `.artifacts/gap-classify.cjs`）：status 400→`S_BLOCKED`；status≥500→`S_MISSING`；全 200 且 diff 全在外壳键 `{ResultCode,completeModuleAvailable,completeTechniqueAvailable,coreVersion,receivedAt,version}`→`ENVELOPE`；全 200 且 diff 全在 `/response/Result/params`→`ECHO`；全 200 且 diff 全为 value 型（无 missing/unexpected/arraylen）→`ECHO`；其余→`STRUCTURE`。
路径别名（§3 逐例表用，前缀 `rust/horosa-western/src/` 已省略）：`W`=rust/horosa-service/src/lib.rs、`PD`=…/astro_primary_direction_original.rs、`SW`=…/astro_direction_swiss_original.rs、`AP`=…/astro_predictive_original.rs、`AE`=…/astroextra_engine.rs、`SG`=…/astro_primary_sky_geometry.rs、`EC`=…/astro_primary_event_chart.rs、`RT`=…/astro_return_original.rs、`C3`=…/chart3d_state.rs、`WE`=…/astro_engine.rs、`PA`=rust/horosa-secondary/src/planetarium_astrodata_original.rs、`CE`=rust/horosa-bazi/src/calendar_engine.rs、`AR`=rust/horosa-contract/src/astro_relative.rs。
```
HOROSA_ENDPOINT_REPLAY=1 cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test endpoint_goldens  # -> .artifacts/endpoint-golden-report.json
node .artifacts/gap-build-matrix.cjs   # report -> .artifacts/endpoint-gap-matrix.json（summary/cases[115]）
node .artifacts/gap-genrows.cjs        # -> .artifacts/gap-rows.md（= 本文 §3 逐例表）
```

## 2. 五类 × 三端点矩阵
| 端点 | 例数 | STRUCTURE | S_MISSING | S_BLOCKED | ENVELOPE | ECHO | PASS |
|---|---|---|---|---|---|---|---|
| predict-pd | 14 | 9 | 0 | 1 | 4 | 0 | 0 |
| predict-native | 62 | 36 | 23 | 3 | 0 | 0 | 0 |
| pc-operations | 39 | 28 | 9 | 0 | 0 | 1 | 1 |
| **合计** | **115** | **73** | **32** | **4** | **4** | **1** | **1** |
断言实测：`ASSERT total==115: true | five-class-sum==114: true`；观测 10,447 条差异路径；m0 opt-in 分支实测（`scripts/ci/m0.sh:63-69` 原样执行）输出 `  skipped (opt-in): 114/115 cases still differ from Rust` + `  rerun with HOROSA_ENDPOINT_REPLAY=1`。兼容列 `classByFirstDiff`（task-86「按首差路径」口径）为 ECHO 38 / STRUCTURE 36 / MISSING 32 / BLOCKED 4 / ENVELOPE 4 / PASS 1 —— 差别只在 pc-chart 28 例与 pd-rows：其首差是 `/ResultCode`「缺键」，task-86 记 ECHO，本轮按定义记 STRUCTURE（缺键不是回显差），两栏都留在 JSON 里。
与 task-86 `docs/parity/2026-10-23-endpoint-goldens-replay.md:42-58` §5 分簇核对（无冲突，仅口径更细）：MISSING 32 = B3 20（returns/transits 500）+ B7 Moon 1 + B8 2（pdchart）+ C2 9（analysis 501）；BLOCKED 4 = A3 1（placidus 400）+ B8 3（secondary 400）；ENVELOPE 4 = A1 4；ECHO 1 = C3 1；STRUCTURE 73 = A2 9 + B1 6 + B2 6 + B5 12 + B7 3 + B8 9 + C1 28（C1 在 task-86 记 ECHO=28，本轮记 STRUCTURE=28：其首差 `/response/Result/params/birth` 是**值不同**而非缺键）。

## 3. 逐例 115（端点 / 例名 / 金标→我方 / 首差路径×条数 / class / Rust 落点 / 一句话修法）
| 端点 | 例名 | 金标→我方 | 首差路径×条数 | class | Rust 落点 | 修法 |
|---|---|---|---|---|---|---|
| pd | b01-pd-alchabitius | 200 | /ResultCode ×7 | STRUCTURE | PD:283 arc_source / :751-758 去重 / :776-790 排序 | 修 prom/sig 归属与弧符号（相邻行成对互换+翻符号） |
| pd | b01-pd-default | 200 | /ResultCode ×7 | STRUCTURE | PD:283 arc_source / :751-758 去重 / :776-790 排序 | 修 prom/sig 归属与弧符号（相邻行成对互换+翻符号） |
| pd | b01-pd-placidus | 200→400 | /status ×1 | S_BLOCKED | PD:146 | 接通 Placidus 世俗主限投影 |
| pd | b02-pd-default | 200 | /ResultCode ×7 | STRUCTURE | PD:283 arc_source / :751-758 去重 / :776-790 排序 | 修 prom/sig 归属与弧符号（相邻行成对互换+翻符号） |
| pd | b03-pd-default | 200 | /ResultCode ×1 | ENVELOPE | W:1417 predict_pd → :1427-1428 成功信封 | 补外壳键 ResultCode:0 |
| pd | b04-pd-default | 200 | /ResultCode ×1 | ENVELOPE | W:1417 predict_pd → :1427-1428 成功信封 | 补外壳键 ResultCode:0 |
| pd | b05-pd-default | 200 | /ResultCode ×7 | STRUCTURE | PD:283 arc_source / :751-758 去重 / :776-790 排序 | 修 prom/sig 归属与弧符号（相邻行成对互换+翻符号） |
| pd | b06-pd-default | 200 | /ResultCode ×7 | STRUCTURE | PD:283 arc_source / :751-758 去重 / :776-790 排序 | 修 prom/sig 归属与弧符号（相邻行成对互换+翻符号） |
| pd | b07-pd-default | 200 | /ResultCode ×1 | ENVELOPE | W:1417 predict_pd → :1427-1428 成功信封 | 补外壳键 ResultCode:0 |
| pd | b08-pd-default | 200 | /ResultCode ×200 | STRUCTURE | PD:283 arc_source / :751-758 去重 / :776-790 排序 | 修 prom/sig 归属与弧符号（相邻行成对互换+翻符号） |
| pd | b09-pd-default | 200 | /ResultCode ×200 | STRUCTURE | PD:283 arc_source / :751-758 去重 / :776-790 排序 | 修 prom/sig 归属与弧符号（相邻行成对互换+翻符号） |
| pd | b10-pd-default | 200 | /ResultCode ×200 | STRUCTURE | PD:283 arc_source / :751-758 去重 / :776-790 排序 | 修 prom/sig 归属与弧符号（相邻行成对互换+翻符号） |
| pd | b11-pd-default | 200 | /ResultCode ×187 | STRUCTURE | PD:283 arc_source / :751-758 去重 / :776-790 排序 | 修 prom/sig 归属与弧符号（相邻行成对互换+翻符号） |
| pd | b12-pd-default | 200 | /ResultCode ×1 | ENVELOPE | W:1417 predict_pd → :1427-1428 成功信封 | 补外壳键 ResultCode:0 |
| nat | b01-ephemeris | 200 | /Result/riseSet/0/rise/jd ×185 | STRUCTURE | W:1334 → horosa-western/src/astroextra_engine.rs:2828 build_ephemeris | rise/set 口径（set 算成次日）+ transitAspects 计数 |
| nat | b01-geo24 | 200 | /Result/eps ×200 | STRUCTURE | W:583-588 → horosa-western/src/chart3d_state.rs:139 compute | bodies 12→10、补 eps/includeMoon/ra/decl、orbits 对齐 |
| nat | b01-helio96 | 200 | /Result/eps ×200 | STRUCTURE | W:583-588 → horosa-western/src/chart3d_state.rs:139 compute | bodies 12→10、补 eps/includeMoon/ra/decl、orbits 对齐 |
| nat | b01-layers | 200→400 | /status ×1 | S_BLOCKED | W:1306-1331 → horosa-secondary/src/planetarium_astrodata_original.rs:370 | 接受金标入参契约（family 非必填） |
| nat | b01-light | 200→400 | /status ×1 | S_BLOCKED | W:1306-1331 → horosa-secondary/src/planetarium_astrodata_original.rs:370 | 接受金标入参契约（family 非必填） |
| nat | b01-pd_sky_geometry | 200 | /Result/frame ×13 | STRUCTURE | W:1368 → horosa-western/src/astro_primary_sky_geometry.rs:31 compute | 整段重写成 {frame,points,circles,rows} |
| nat | b01-pdchart-2026 | 200→500 | /status ×1 | S_MISSING | W:1369 → horosa-western/src/astro_primary_event_chart.rs:141 | 支持「日期→主限弧事件」映射 |
| nat | b01-pdchart-2050 | 200→500 | /status ×1 | S_MISSING | W:1369 → horosa-western/src/astro_primary_event_chart.rs:141 | 支持「日期→主限弧事件」映射 |
| nat | b01-planetreturn-jupiter | 200 | /Result/returns/0/jd ×8 | STRUCTURE | W:1371 → horosa-western/src/astro_predictive_original.rs:104 | jd 精度（26–29s）+ 去多余键；支持 Moon |
| nat | b01-planetreturn-moon | 200→500 | /status ×1 | S_MISSING | W:1371 → horosa-western/src/astro_predictive_original.rs:104 | jd 精度（26–29s）+ 去多余键；支持 Moon |
| nat | b01-planetreturn-saturn | 200 | /Result/returns/0/jd ×34 | STRUCTURE | W:1371 → horosa-western/src/astro_predictive_original.rs:104 | jd 精度（26–29s）+ 去多余键；支持 Moon |
| nat | b01-primary_direction | 200 | /Result/pd ×11 | STRUCTURE | W:1370 → horosa-western/src/astro_primary_direction_original.rs:348 compute | wire 改 {pd:[[…]],projection,pdTimeKey,zodiacal} |
| nat | b01-progressions | 200 | /Result/target/time ×187 | STRUCTURE | W:1337-1339 → horosa-western/src/astro_direction_swiss_original.rs::calculate("progressions") | 秒级时间格式 + 去 speed/retrograde/timeFull |
| nat | b01-solar_lunar_return-lunar | 200 | /Result/date ×25 | STRUCTURE | W:1367 → horosa-western/src/astro_return_original.rs:66 compute | 补 date 时分秒 + pos/chart/lots/dirChart |
| nat | b01-solar_lunar_return-solar | 200 | /Result/date ×25 | STRUCTURE | W:1367 → horosa-western/src/astro_return_original.rs:66 compute | 补 date 时分秒 + pos/chart/lots/dirChart |
| nat | b01-t0-lunar_return | 200→500 | /status ×1 | S_MISSING | W:1371 → horosa-western/src/astro_predictive_original.rs:293 | 接入 solar/lunar_return、profection 方法表 |
| nat | b01-t0-planetary_arc | 200 | /Result/date ×200 | STRUCTURE | W:1364 → horosa-western/src/astro_direction_swiss_original.rs::calculate | 补 /Result/date 回显 + objects 富字段 |
| nat | b01-t0-profection | 200→500 | /status ×1 | S_MISSING | W:1371 → horosa-western/src/astro_predictive_original.rs:293 | 接入 solar/lunar_return、profection 方法表 |
| nat | b01-t0-solar_arc | 200 | /Result/date ×200 | STRUCTURE | W:1364 → horosa-western/src/astro_direction_swiss_original.rs::calculate | 补 /Result/date 回显 + objects 富字段 |
| nat | b01-t0-solar_return | 200→500 | /status ×1 | S_MISSING | W:1371 → horosa-western/src/astro_predictive_original.rs:293 | 接入 solar/lunar_return、profection 方法表 |
| nat | b01-t0-transits | 200→500 | /status ×1 | S_MISSING | W:1364 → horosa-western/src/astro_direction_swiss_original.rs:608 | targetDate 透传给 givenyear |
| nat | b01-t1-lunar_return | 200→500 | /status ×1 | S_MISSING | W:1371 → horosa-western/src/astro_predictive_original.rs:293 | 接入 solar/lunar_return、profection 方法表 |
| nat | b01-t1-planetary_arc | 200 | /Result/date ×200 | STRUCTURE | W:1364 → horosa-western/src/astro_direction_swiss_original.rs::calculate | 补 /Result/date 回显 + objects 富字段 |
| nat | b01-t1-profection | 200→500 | /status ×1 | S_MISSING | W:1371 → horosa-western/src/astro_predictive_original.rs:293 | 接入 solar/lunar_return、profection 方法表 |
| nat | b01-t1-solar_arc | 200 | /Result/date ×200 | STRUCTURE | W:1364 → horosa-western/src/astro_direction_swiss_original.rs::calculate | 补 /Result/date 回显 + objects 富字段 |
| nat | b01-t1-solar_return | 200→500 | /status ×1 | S_MISSING | W:1371 → horosa-western/src/astro_predictive_original.rs:293 | 接入 solar/lunar_return、profection 方法表 |
| nat | b01-t1-transits | 200→500 | /status ×1 | S_MISSING | W:1364 → horosa-western/src/astro_direction_swiss_original.rs:608 | targetDate 透传给 givenyear |
| nat | b01-t2-lunar_return | 200→500 | /status ×1 | S_MISSING | W:1371 → horosa-western/src/astro_predictive_original.rs:293 | 接入 solar/lunar_return、profection 方法表 |
| nat | b01-t2-planetary_arc | 200 | /Result/date ×200 | STRUCTURE | W:1364 → horosa-western/src/astro_direction_swiss_original.rs::calculate | 补 /Result/date 回显 + objects 富字段 |
| nat | b01-t2-profection | 200→500 | /status ×1 | S_MISSING | W:1371 → horosa-western/src/astro_predictive_original.rs:293 | 接入 solar/lunar_return、profection 方法表 |
| nat | b01-t2-solar_arc | 200 | /Result/date ×200 | STRUCTURE | W:1364 → horosa-western/src/astro_direction_swiss_original.rs::calculate | 补 /Result/date 回显 + objects 富字段 |
| nat | b01-t2-solar_return | 200→500 | /status ×1 | S_MISSING | W:1371 → horosa-western/src/astro_predictive_original.rs:293 | 接入 solar/lunar_return、profection 方法表 |
| nat | b01-t2-transits | 200→500 | /status ×1 | S_MISSING | W:1364 → horosa-western/src/astro_direction_swiss_original.rs:608 | targetDate 透传给 givenyear |
| nat | b02-ephemeris | 200 | /Result/params/limits/transitTotal ×200 | STRUCTURE | W:1334 → horosa-western/src/astroextra_engine.rs:2828 build_ephemeris | rise/set 口径（set 算成次日）+ transitAspects 计数 |
| nat | b02-pd_sky_geometry | 200 | /Result/frame ×13 | STRUCTURE | W:1368 → horosa-western/src/astro_primary_sky_geometry.rs:31 compute | 整段重写成 {frame,points,circles,rows} |
| nat | b02-primary_direction | 200 | /Result/pd ×11 | STRUCTURE | W:1370 → horosa-western/src/astro_primary_direction_original.rs:348 compute | wire 改 {pd:[[…]],projection,pdTimeKey,zodiacal} |
| nat | b02-progressions | 200 | /Result/target/time ×187 | STRUCTURE | W:1337-1339 → horosa-western/src/astro_direction_swiss_original.rs::calculate("progressions") | 秒级时间格式 + 去 speed/retrograde/timeFull |
| nat | b03-pd_sky_geometry | 200 | /Result/frame ×13 | STRUCTURE | W:1368 → horosa-western/src/astro_primary_sky_geometry.rs:31 compute | 整段重写成 {frame,points,circles,rows} |
| nat | b03-primary_direction | 200 | /Result/pd ×11 | STRUCTURE | W:1370 → horosa-western/src/astro_primary_direction_original.rs:348 compute | wire 改 {pd:[[…]],projection,pdTimeKey,zodiacal} |
| nat | b04-pd_sky_geometry | 200 | /Result/frame ×13 | STRUCTURE | W:1368 → horosa-western/src/astro_primary_sky_geometry.rs:31 compute | 整段重写成 {frame,points,circles,rows} |
| nat | b04-primary_direction | 200 | /Result/pd ×11 | STRUCTURE | W:1370 → horosa-western/src/astro_primary_direction_original.rs:348 compute | wire 改 {pd:[[…]],projection,pdTimeKey,zodiacal} |
| nat | b05-ephemeris | 200 | /Result/transitAspects/9/jd ×198 | STRUCTURE | W:1334 → horosa-western/src/astroextra_engine.rs:2828 build_ephemeris | rise/set 口径（set 算成次日）+ transitAspects 计数 |
| nat | b05-pd_sky_geometry | 200 | /Result/frame ×13 | STRUCTURE | W:1368 → horosa-western/src/astro_primary_sky_geometry.rs:31 compute | 整段重写成 {frame,points,circles,rows} |
| nat | b05-primary_direction | 200 | /Result/pd ×11 | STRUCTURE | W:1370 → horosa-western/src/astro_primary_direction_original.rs:348 compute | wire 改 {pd:[[…]],projection,pdTimeKey,zodiacal} |
| nat | b05-progressions | 200 | /Result/target/time ×187 | STRUCTURE | W:1337-1339 → horosa-western/src/astro_direction_swiss_original.rs::calculate("progressions") | 秒级时间格式 + 去 speed/retrograde/timeFull |
| nat | b06-pd_sky_geometry | 200 | /Result/frame ×13 | STRUCTURE | W:1368 → horosa-western/src/astro_primary_sky_geometry.rs:31 compute | 整段重写成 {frame,points,circles,rows} |
| nat | b06-primary_direction | 200 | /Result/pd ×11 | STRUCTURE | W:1370 → horosa-western/src/astro_primary_direction_original.rs:348 compute | wire 改 {pd:[[…]],projection,pdTimeKey,zodiacal} |
| nat | b08-geo24 | 200 | /Result/eps ×200 | STRUCTURE | W:583-588 → horosa-western/src/chart3d_state.rs:139 compute | bodies 12→10、补 eps/includeMoon/ra/decl、orbits 对齐 |
| nat | b08-light | 200→400 | /status ×1 | S_BLOCKED | W:1306-1331 → horosa-secondary/src/planetarium_astrodata_original.rs:370 | 接受金标入参契约（family 非必填） |
| nat | b08-planetreturn-saturn | 200 | /Result/returns/0/estimated ×4 | STRUCTURE | W:1371 → horosa-western/src/astro_predictive_original.rs:104 | jd 精度（26–29s）+ 去多余键；支持 Moon |
| nat | b08-t0-lunar_return | 200→500 | /status ×1 | S_MISSING | W:1371 → horosa-western/src/astro_predictive_original.rs:293 | 接入 solar/lunar_return、profection 方法表 |
| nat | b08-t0-planetary_arc | 200 | /Result/date ×200 | STRUCTURE | W:1364 → horosa-western/src/astro_direction_swiss_original.rs::calculate | 补 /Result/date 回显 + objects 富字段 |
| nat | b08-t0-profection | 200→500 | /status ×1 | S_MISSING | W:1371 → horosa-western/src/astro_predictive_original.rs:293 | 接入 solar/lunar_return、profection 方法表 |
| nat | b08-t0-solar_arc | 200 | /Result/date ×200 | STRUCTURE | W:1364 → horosa-western/src/astro_direction_swiss_original.rs::calculate | 补 /Result/date 回显 + objects 富字段 |
| nat | b08-t0-solar_return | 200→500 | /status ×1 | S_MISSING | W:1371 → horosa-western/src/astro_predictive_original.rs:293 | 接入 solar/lunar_return、profection 方法表 |
| nat | b08-t0-transits | 200→500 | /status ×1 | S_MISSING | W:1364 → horosa-western/src/astro_direction_swiss_original.rs:608 | targetDate 透传给 givenyear |
| nat | b09-t1-lunar_return | 200→500 | /status ×1 | S_MISSING | W:1371 → horosa-western/src/astro_predictive_original.rs:293 | 接入 solar/lunar_return、profection 方法表 |
| nat | b09-t1-planetary_arc | 200 | /Result/date ×200 | STRUCTURE | W:1364 → horosa-western/src/astro_direction_swiss_original.rs::calculate | 补 /Result/date 回显 + objects 富字段 |
| nat | b09-t1-profection | 200→500 | /status ×1 | S_MISSING | W:1371 → horosa-western/src/astro_predictive_original.rs:293 | 接入 solar/lunar_return、profection 方法表 |
| nat | b09-t1-solar_arc | 200 | /Result/date ×200 | STRUCTURE | W:1364 → horosa-western/src/astro_direction_swiss_original.rs::calculate | 补 /Result/date 回显 + objects 富字段 |
| nat | b09-t1-solar_return | 200→500 | /status ×1 | S_MISSING | W:1371 → horosa-western/src/astro_predictive_original.rs:293 | 接入 solar/lunar_return、profection 方法表 |
| nat | b09-t1-transits | 200→500 | /status ×1 | S_MISSING | W:1364 → horosa-western/src/astro_direction_swiss_original.rs:608 | targetDate 透传给 givenyear |
| pc | actual-factory-all-39-backend-registry-choices | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | actual-factory-all-39-backend-registry-choices/analysis-lab/False | 200→501 | /status ×1 | S_MISSING | W:409-414 | 移植 astro.analysis（当前 501） |
| pc | actual-factory-all-39-backend-registry-choices/analysis-lab/True | 200→501 | /status ×1 | S_MISSING | W:409-414 | 移植 astro.analysis（当前 501） |
| pc | actual-factory-all-39-backend-registry-choices/egypt-calendar/absent | 200→501 | /status ×1 | S_MISSING | W:409-414 | 移植 astro.analysis（当前 501） |
| pc | actual-factory-default | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | actual-factory-default/analysis-lab/False | 200→501 | /status ×1 | S_MISSING | W:409-414 | 移植 astro.analysis（当前 501） |
| pc | actual-factory-default/analysis-lab/True | 200→501 | /status ×1 | S_MISSING | W:409-414 | 移植 astro.analysis（当前 501） |
| pc | actual-factory-default/egypt-calendar/absent | 200→501 | /status ×1 | S_MISSING | W:409-414 | 移植 astro.analysis（当前 501） |
| pc | actual-factory-nondefault-custom-signed | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | actual-factory-nondefault-custom-signed/analysis-lab/False | 200→501 | /status ×1 | S_MISSING | W:409-414 | 移植 astro.analysis（当前 501） |
| pc | actual-factory-nondefault-custom-signed/analysis-lab/True | 200→501 | /status ×1 | S_MISSING | W:409-414 | 移植 astro.analysis（当前 501） |
| pc | actual-factory-nondefault-custom-signed/egypt-calendar/absent | 200→501 | /status ×1 | S_MISSING | W:409-414 | 移植 astro.analysis（当前 501） |
| pc | actual-marked-record-default-reset | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | conditional-mean-firdaria | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | conditional-mean-info | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | conditional-mean-no-state | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | conditional-mean-primarydirchart | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | conditional-mean-primarydirect | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | conditional-mean-primarydirsphere | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | conditional-off-firdaria | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | conditional-off-info | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | conditional-off-no-state | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | conditional-off-primarydirchart | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | conditional-off-primarydirect | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | conditional-off-primarydirsphere | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | controlled-J2000-UTC | 200 | /response/Result/date ×1 | ECHO | W:418 → rust/horosa-bazi/src/calendar_engine.rs:114 compute_jdn_date（:167 second.trunc()） | 秒取整改 round（59.906 截断成 59） |
| pc | metadata:0 | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | metadata:1 | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | metadata:2 | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | seed:pdTimeKey | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | seed:siderealAyanamsa | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | zone:-04:30 | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | zone:-11:00 | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | zone:+00:00 | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | zone:+05:45 | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | zone:+12:00 | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | zone:+14:00 | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | zone:+19:59 | 200 | /response/Result/params/birth ×200 | STRUCTURE | W:417 → horosa-western/src/astro_engine.rs:587 compute_western_chart（回显 :821-850） | 改路由到 astrology 富化管线 |
| pc | controlled-Julian-last-day | 200 | —（唯一通过） | PASS | CE:114 compute_jdn_date / :122-126 local&jd 重建 | 无需修（该例是 C3 的对照，证明 1 秒差只影响 J2000-UTC 一例） |

## 4. 冲突面与并行性
- 工作树 21 项他人改动全在 `rust/horosa-contract/**`、`rust/horosa-ephe/**`、`rust/server-rs/tests/support/reference_anomalies.rs`、`scripts/abi/*`、`web/*`；**`rust/horosa-western/`、`rust/horosa-secondary/`、`rust/horosa-service/` 三个 crate 全干净** ⇒ 批次 1/2 落点可并行，不抢文件。
- 唯一串行点：pc-chart 建议改路由进 `rust/horosa-contract/src/astro_relative.rs`，该文件当前 **M**（rust-engine task-63 正在改）⇒ 必须与 task-63 排期，否则双改冲突。
- `rust/horosa-ephe/{native/horosa_swiss_io.c,native/horosa_swiss_io.h,src/lib.rs}` 当前 **M**（task-84 改 swisseph IO）⇒ 批次 3 的 ephemeris rise/set 与 chart3d 必须排在 task-84 之后，否则基线漂移。
- `rust/server-rs/tests/support/reference_anomalies.rs` 在改（金标回放异常白名单）：**不建议**用白名单把 32 例真缺口洗绿，那会让 `HOROSA_ENDPOINT_REPLAY=1` 永久失真。另 B 类拆分刚落 `rust/horosa-contract/src/kinds/b-vendor-python/`（本步骤观察时新出现、untracked，同时 `rust/horosa-contract/src/{geomancy,jinkou,qimen,qizhengkin,taiyi,tieban,wuzhao}.rs` 显示为 D）⇒ 与我的落点零重叠，但批次 2/3 若要动 horosa-contract 须先 rebase。

## 5. 三批次建议（合计 114）
| 批次 | 规模 | 例数 | 组构成 | 收口目标 |
|---|---|---|---|---|
| 批次 1 | S，1 人 2–3 天，零冲突 | **17** | pd-envelope 4 + pc-jdn 1 + nat-transits 5 + nat-secondary 3 + nat-planetreturn 4 | ECHO 归零、BLOCKED 4→1、pd 外壳 4 例转绿 |
| 批次 2 | M，2 人并行 3–5 天 | **62** | nat-primary_direction 6 + nat-returns 15 + nat-progressions 3 + nat-arcs 10 + pc-chart 28 | STRUCTURE 73→19；pc-chart 须等 task-63 |
| 批次 3 | L，≥1–2 周 | **35** | pd-rows 9 + pd-placidus 1 + nat-pd_sky_geometry 6 + nat-ephemeris 3 + nat-chart3d 3 + nat-solar_lunar_return 2 + nat-pdchart 2 + pc-analysis 9 | 全绿门槛 |
- 收口门槛：`HOROSA_ENDPOINT_REPLAY=1` 全绿后把 `scripts/ci/m0.sh:63` 的 opt-in 改回无条件（该行注释已写「Flip this to unconditional once it is green」）。
- 一处**推测**（已在 JSON `notes` 标注）：pc-jdn 的 1 秒差疑为 `rust/horosa-bazi/src/calendar_engine.rs:167` 的 `second.trunc()` —— `swe_jdut1_to_utc` 后是 59.906s，trunc 得 59，金标 round 进位成 60；算术自洽但未逐行验证，改 round 后跑该例即可判定。诚实边界：金标 115 例是单次录制（2026-10-23，`.artifacts/d5a/round2`），两轮逐字节一致已验；但 `transits`/`ephemeris` 依赖「今天」，跨自然日重录会出现与我们的漂移，评估新鲜度须连同 `REPLAY_TODAY` 一起看。