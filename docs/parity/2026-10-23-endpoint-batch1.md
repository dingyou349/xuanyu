# 端点金标批次 1（task-95）· 17 例逐条落定

> 数据源：`rust/server-rs/tests/endpoints/{predict-pd,predict-native,pc-operations}.json.gz`（`SUMMARY.json` coreFingerprint
> `90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30`，115 例）。比较器：`rust/server-rs/tests/endpoint_goldens.rs:133-141`
> **精确 f64 相等**（无容差）、多键即失败（:115-119）、数组长度不等即失败（:122-125）、易变键任意深度剔除（:73-88）。
> 回放命令：`HOROSA_ENDPOINT_REPLAY=1 HOROSA_ENDPOINT_GOLDENS=predict-native,predict-pd,pc-operations HOROSA_ENDPOINT_MAX_DIFFS=200 \
> cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test endpoint_goldens -- --nocapture`。
> 基线（改动前）**1/115**（pd 0/14、native 0/62、pc 1/39）→ 本批落定后 **13/115**（pd 4/14、native 7/62、pc 2/39）。

## 0. 分组结论（本批目标 17 例）

| 组 | 例数 | 判据一句话 | 结果 |
|---|---|---|---|
| A predict-pd 信封 | 4 | 顶层 `{ResultCode:0,Result:{pd:[…]}}` | ✅ 4/4 |
| B pc-operations jdn-date | 1 | Java `JdnHelper` 算术（非 flatlib 反算） | ✅ 1/1 |
| C predict-native transits | 5 | = 参考 `/predict/givenyear`，相位 orb=1° | ✅ 5/5 |
| D predict-native secondary-source | 3 | = `planetarium-v1` 天文馆状态（Rust 零实现） | ⛔ 本批不闭环（L） |
| E predict-native planetreturn | 4 | 键集合 + 星体支持 + jd 逐位 | ⚠️ 2/4（2 例参考侧星历口径不一致） |

## 1. A · pd 信封 4 例（`b03/b04/b07/b12-pd-default`）

- 金标：`{"ResultCode":0,"Result":{"pd":[…]}}`；改动前我方 `{"Result":{…}}` 缺 `ResultCode`（diff `/ResultCode: missing (expected 0)`）。
- 落点：`rust/horosa-service/src/lib.rs:1438` 成功体加 `"ResultCode": 0`（同文件 `:1395` 有先例）；单测 `:2126` 只断言 200+`Result.pd`，未破。
- 回放：0/14 → 4/14；余 10 例差异是 `/Result/pd/<i>/<j>` 的 Node/Fortuna 同值排序次序（task-90 口径，本批不追）。

## 2. B · pc-operations jdn-date 1 例（`controlled-J2000-UTC`）

- 请求 `{operation:"calendar.jdn-date", params:{jdn:2451545, zone:"+00:00"}}`；金标 `Result.date = "2000-01-01 12:00:00"`（我方原值 11:59:59）。
- 取证（只读反编译）：`.runtime/core/90269b7e…/java/horosa-core.jar` 的 `spacex/astrostudy/helper/JdnHelper.getDateFromJdn(double,String)`
  委派 `boundless/utility/DateTimeUtility.getDateFromJdn(double,String,BiFunction)`；字节码首段 `dcmpg / ldc2_w 2299160.1666666665 / ifge`
  → `jdn < 2299160.1666666665` 回退 Python `AstroHelper.getJdnDate`（flatlib 语义），否则纯算术：`local=jdn+zoneJdn+0.5`、
  `getTimePartsFromJdnTime(frac)`（秒小数 ≥0.5 进位、逐级进位）、`calDateFromJdn`（long 截断）、`getDateNum` 自校正（|delta|>5.797037037037037E-6 重算日期）。
- 落点：`rust/horosa-bazi/src/calendar_engine.rs:187 pub fn compute_jdn_date_bff`（切点前 `return compute_jdn_date`；辅助 `bff_time_parts:225`、
  `bff_civil_from_jd:252`、`bff_date_num:266`）；service `rust/horosa-service/src/lib.rs:418` 改调它；单测 `calendar_engine.rs:308` 覆盖
  2451545→12:00:00 / +08:00→20:00:00 / 2299160（回退）/2299160.17/0.2/0.5/2299161（自校正拉回 1582-10-04）；service 单测 `:1895` 同步。
- 冲突核实：kind 级 `calendar` 金标 24 例无 `2451545`；`compute_jdn_date` 全仓仅端点与本文件单测调用 → 不动 kind 金标。回放 1/39 → 2/39。

## 3. C · predict-native transits 5 例（`b01-t0/t1/t2`、`b08-t0`、`b09-t1`）

- 真值来源：`astropy/websrv/webpredictsrv.py:152-196 givenyear` → `astropy/astrostudy/perpredict.py:2197-2221 getGivenYear`：
  `PerChart(data)`（本命入参）+ `Chart(Datetime(getChartDate(date), time, params.zone), GeoPos(dirLat,dirLon), zodiacal, hsys=natal.house,
  IDs=LIST_OBJECTS)`；`zone = dirZone || zone`；返回 `{date,pos,chart,dirParams,lots}`，`webpredictsrv` 再补 `dirChart=getChartObj(dirParams, PerChart(dirParams))`。
- 我方原行为：`transits` 路由到 `astro_direction_swiss_original::calculate`，要求 `targetDate`（`rust/horosa-western/src/astro_direction_swiss_original.rs:604-608`）→ 500。
- 金标键集合（实测）：`Result` 键序 `date,pos,chart,dirParams,lots,dirChart`；`pos` 为请求数值原样（非方向串）；`chart.objects[31]` 按 lon 升序、
  逐类 15/13/11 键；`chart.aspects[31]` 盘内序；`dirParams` 7 键 {date,time,zone,lat,lon,hsys,siderealAyanamsa}；`lots` 33 项；`dirChart` 9 键，
  且 `dirChart.chart.geo` 必须是**原样数值**（b08 `-33.87`，量化会变 `-33.8667`）。
- 落点：`rust/horosa-contract/src/astro_predictive.rs:1276 pub fn givenyear`、`:1357 fn predict_native_args`（java_args 的无 Validated 版）、
  `:1181 fn dir_chart_from`（原 `dir_chart_for` 主体抽出，`dir_chart_for` 变薄壳）、`:1104 fn geo_arg`（数值经纬度→十进制字符串，绕过
  `rust/kinperchart/src/lib.rs:152-177/902-919` 的方向串量化）；service `rust/horosa-service/src/lib.rs:1369` 把 `transits` 单独路由到 `givenyear`。
- **根因（相位容许度）**：金标 `chart.aspects` 是硬编码 **orb=1°** 口径（31 directId 共 15 命中、delta 全 <0.93），我方初版按 Python 签名缺省 `-1`
  走 orbs 表 → 每 directId 10–18 项。修 `astro_predictive.rs:1324` `asporb` 缺省 **1.0**（注释贴反向证据：`Sun→Mars` 0.7798911223579239、
  `Saturn→Asc` 0.336877692092596；旧 Java BFF `PredictiveController.java:158` 恒定注入）。回放 5/5 PASS（native 2/62 → 7/62）。

## 4. D · predict-native secondary-source 3 例（`b01-light`、`b01-layers`、`b08-light`）

- 真值来源：`astropy/websrv/webplanetariumsrv.py:839-841`（`version:"planetarium-v1"`、`schema.id:"horosa.planetarium.state"`）；
  Rust 全仓 grep `planetarium-v1|horosa.planetarium.state` = **0 命中** → 需新模块（star catalog / overlays / traditions 三层），估 L。
- 我方现状：service `rust/horosa-service/src/lib.rs:1318-1324` 的 `astro/secondary-source` 调 `planetarium_astrodata_original::from_request`，
  后者只吃 `{family,method,args}`（`rust/horosa-secondary/src/planetarium_astrodata_original.rs:369-374`）→ 400 `original family missing`（本批未动）。
- 期望键集合：`version,schema,observer,bodies,stars,overlays,traditions,sky,meta`；体量 12,324B / 145,290B / 12,439B，`meta.lightweight:true`。

## 5. E · planetreturn 4 例（`b01-jupiter`、`b01-saturn`、`b08-saturn`、`b01-moon`）

- 真值来源：`astropy/websrv/webastroextrasrv.py:155-158` → `astropy/astrostudy/astroextra.py:2283-2349 compute_planet_return`（`calc_ut`、
  `step=max(0.5,mean_days/240)`、bisect 50、`round(jd,4)`、**无 `estimated` 键**、body 表 `:2106-2119`、未知回落 Saturn）。
- 期望形状：顶层仅 `ResultCode,Result`（native 62/62 无 `completeModuleAvailable`）；`Result`=`{returns,natalLon,body}`；
  `returns[i]`=`jd,datetime,date,time,which,passes`；`passes[i]`=`date,time,jd,pass,retrograde`。
- 落点：`rust/horosa-western/src/astro_predictive_original.rs:47 fn body_for` 扩成参考全表（Sun…Pluto+Node，未知回落 Saturn），删白名单 Err
  `"原版多重回归未支持此星体"`、删 `entry["estimated"]`（`planet_returns:111`）；`rust/horosa-service/src/lib.rs:1348-1351` native 成功信封去
  `completeModuleAvailable`；单测同步 `astro_predictive_original.rs:336`、`astro_planet_return_original_goldens.rs:25/57`、
  `rust/horosa-service/tests/predict_native_secondary_source.rs:99/111`（改断言「键不存在」）。
- 结果：`b08-saturn`（三档 jd/datetime 与金标全等）、`b01-moon`（补 Moon 后全等）→ **PASS**。
- ⚠️ `b01-saturn` / `b01-jupiter` 仅 jd 秒级差（如 2458521.6221 vs .6224）。取证：用同一算法分别以两种星历复算全部过零点 ——
  b01-saturn **MOSEPH** 7 根全 ≤4.0s（SWIEPH 最大 159.8s）、b01-jupiter **MOSEPH** 2.6s（SWIEPH 47.2s）；而 b08-saturn **SWIEPH** 5 根全 ≤4.0s
  （MOSEPH 最大 67.7s）、b01-moon 当前 SWIEPH 实现本就 PASS；我方 SWIEPH 在 transits 金标 chart 上逐位吻合（diff ≈1e-14）。
  ⇒ 同一金标文件内 planetreturn 例的星历口径不一致（疑似录制期 Moshier/SWIEPH 回落切换）；且 `scripts/generate-endpoint-goldens.py:202-211`
  只对每个端点**首例**做 determinism 复核，逐例星历状态漂移查不出来。→ 不为对上改算法，登记为参考侧口径不可复现。

## 6. 门禁与剩余批次

- 回放（本批后）：`predict-pd 4/14`、`predict-native 7/62`、`pc-operations 2/39`，合计 **13/115**（报告 `.artifacts/endpoint-golden-report.json`）。
- kind 门禁（终态 EXIT=0）：`cargo run --offline -q -p xtask -- verify-goldens` → `verify-goldens: 1168/1168（39 kind，全部）` +
  `verify-goldens: all 40 kinds covered (39 BFF goldens + lingqijing JS oracle)`。（kind 级无 transits/planetreturn 桶，未动 kind 金标。）
- 单测：`cargo test --offline -p horosa-service -p horosa-western` → lib 28 passed、native 集成 7+5+4+2 passed；唯一失败 `rust/horosa-service/tests/storage.rs:392`
  （SQLite code 14，Git Bash 与 pwsh 均复现，属批次外预存问题，本批未改 storage）。
- 环境噪声（已自愈，记录以免误判）：前 3 次 `verify-goldens` 的 `bff_goldens` 测试链接阶段报 `link.exe` LNK1104（Temp 下 `lnk{GUID}.tmp`，xtask EXIT=1 但 39 kind 全 PASS）；
  单独 `cargo test --test bff_goldens --no-run` 3.63s 链接成功（EXIT=0）后重跑门禁即 EXIT=0 → 链接器临时文件抖动，非代码问题。
- 剩余批次：D 组 secondary 3 例（L 级新模块）；task-90 的 `pc-operations` astro.chart 28 例（盘级差异）+ `predict-native` 其余 50 例（形状级，M–L）。
