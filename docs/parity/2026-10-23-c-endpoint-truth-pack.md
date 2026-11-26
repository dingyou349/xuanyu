# C 阶段三条端点真值包：transits(givenyear) · pd3d · returns timeline
> 只读参考工程 + 固定核心快照实跑 + 端点金标回放；三脚本确定性（同输入两次输出逐字节相同）。
> 真值三档：**A 快照实跑**（`.runtime/core/90269b7e…/python/python.exe` 直调 astropy）、**B 端点金标**（`rust/server-rs/tests/endpoints/predict-native.json.gz`，62 例）、**C 参考纯函数 node 复算**（`astrostudyui/src`）。
## 0. 结论摘要
1. 三条入口全部定位且有可执行真值：transits→`astropy/websrv/webpredictsrv.py:156` + `astropy/astrostudy/perpredict.py:2197`（A）；pd3d→`webpredictsrv.py:560` + `perpredict.py:2671`（B 6 例 + C）；returns→`webpredictsrv.py:49`、`webastroextrasrv.py:85`（A）。
2. 金标是 **Java BFF 契约真值**，body 为 `{endpoint,params,method}` 包装，不是裸 Python 入参（映射在 `backend/src/main/java/com/horosa/mobile/ModuleCatalog.java`）。
3. 最大口径陷阱（pd3d）：`points` 的 `ra/decl/raZ/declZ` 全按 **epsMean（平黄赤）**，而 `ASC/MC/12 宫头` 按 **frame.eps（真黄赤）**；混用差 0.0012°–0.0025°。
4. 89 条太阳返照年表 **日期不严格单调**：11 处 1–21 秒回退（首个 at=38：`2030-01-01 04:59:16 → 04:58:55`）。
5. givenyear 响应 **不含农历/节气/干支**：立春/闰月只经由目标时刻天体位置间接体现，勿为「立春」造字段断言。
## 1. transits —— 参考侧其实是 `/predict/givenyear`
请求（金标 `b01-t0-transits` 原文，实测 200）：
```json
{"endpoint":"astro_predictive_native",
 "params":{"date":"1990-01-01","time":"12:00:00","zone":"+08:00","latitude":39.9,"longitude":116.4,
           "gender":"male","datetime":"2026-10-02 12:00:00","dirLat":39.9,"dirLon":116.4},
 "method":"transits"}
```
裸端点读取键（`webpredictsrv.py:156-182`）：`date/time/zone/lat/lon/hsys`（本命）+ `datetime`（目标串，必填）+ `dirLat/dirLon`（目标地理，必填）；可选 `zodiacal`、`dirZone`（覆盖 zone）、`asporb`（缺省 -1）。
响应骨架（实测；`…` = 截断位）：
```json
{"date":"2026-10-02 12:00:00",                    // 请求 datetime 原样回显 perpredict.py:2209
 "pos":{"lat":39.9,"lon":116.4},                   // GeoPos 十进制 :2210-2213
 "chart":{"objects":[31 项，按 lon 升序 :304-311],
          "aspects":[31 项 {"directId":"Sun","objects":[{"natalId":"Sun","aspect":90,"delta":1.4887937041846158},…]}]},
 "dirParams":{"date":"2026-10-02","time":"12:00:00","zone":"+08:00","lat":"39n54","lon":"116e24",
              "hsys":0,"zodiacal":"Tropical","siderealAyanamsa":""},   // :2204-2207
 "lots":[33 项，lots[0]={"id":"Pars Spirit","type":"Arabic Part","lon":6.131990022417142,"sign":"Aries","house":"House5"}],
 "dirChart":{"params","chart","receptions","mutuals","declParallel","aspects","lots","surround","guoStarSect"}}
```
字段表：
| 字段 | 类型 | 单位/精度 | 来源 |
|---|---|---|---|
| `date` | string | 秒级 `YYYY-MM-DD HH:MM:SS`，=请求 datetime | perpredict.py:2209 |
| `pos.lat/lon` | float | 度，十进制 `39.9`（非方向串） | :2210-2213 |
| `chart.objects[]` | array(31) | `lon` 度 f64 13–16 位小数，含 `sign/signlon` | :2214-2216 / :304-311 |
| `chart.aspects[]` | array(31) | `aspect`∈{0,60,90,120,180}，`delta` 度原始差 | :2216 / :352-397 |
| `dirParams.lat/lon` | string | flatlib 方向串 `39n54`（弧分取整），**非**十进制 | :2204-2205 |
| `lots[]` | array(33) | `lon` 度 f64，`house` 形如 `House11` | :2219 |
| `dirChart` | object(9) | `getChartObj(dirParams, PerChart(dirParams))` | webpredictsrv.py:186-188、helper.py:195-234 |
| `dirChart.params.birth` | string | 目标 `YYYY-MM-DD HH:MM:SS`；**无** date/time 键 | helper.py:199-215 |
立春/闰月实测（A 档 4 样本，`dirChart.chart` 26 键中无 `nongli`）：
| 样本 | 请求 datetime | 太阳黄经 | 星座/度数 |
|---|---|---|---|
| b01 | 2026-10-02 12:00:00 | 188.98563845220974 | Libra 8.985638452209741 |
| 立春前 | 2026-02-04 03:00:00 | 314.95625106660486 | Aquarius 14.956251066604864 |
| 立春后 | 2026-02-04 05:00:00 | 315.040739207865 | Aquarius 15.040739207864988 |
| 闰月 | 2023-03-22 12:00:00 | 1.2667384145136975 | Aries 1.2667384145136975 |
立春前后 2 小时仅差 0.0845° 太阳黄经，是唯一可观测差异；农历/节气/干支不在本端点契约内。
与我方 `method=transits` 差异：
| 面 | 参考 givenyear | 我方 `transits_original` |
|---|---|---|
| 入参 | `datetime` + `dirLat/dirLon` | `targetDate` + `targetTime`（缺则 Err「行运需要真实目标日期」），`rust/horosa-western/src/astro_direction_swiss_original.rs:607-612` |
| 出参 | `date/pos/chart/dirParams/lots/dirChart` | `target/positions/natal/aspectsToNatal/orb/zodiacal/aspects`（:641-644） |
| 相位键 | `directId` + `objects[{natalId,aspect,delta}]` | `{a,b,aspect,orb}` 扁平 |
| 分派 | Java 白名单转发 | `rust/horosa-service/src/lib.rs:1357-1373`（:1360 含 transits），信封 `{"ResultCode":0,"Result":…}` :1349-1353 |
现 5 例 transits 金标（每例 `Result` 142,397 B，`dirChart` 121,287 B 占 85.2%）已是参考全形，可直接当实现目标；实现 givenyear 语义须**新开 method 名**，不得改写现有 transits 金标。
## 2. pd3d —— 主限法 3D 天球
请求（金标 `b01-pd_sky_geometry`，实测 200）：
```json
{"endpoint":"astro_predictive_native",
 "params":{"date":"1990-01-01","time":"12:00:00","zone":"+08:00","latitude":39.9,"longitude":116.4,"gender":"male"},
 "method":"pd_sky_geometry"}
```
裸端点（`webpredictsrv.py:560-580`）无白名单，直接 `PerChart(data)`；请求体与 `/predict/pd` 同源（`astrostudyui/src/services/astroPd3d.js:10-11` → `AstroDirectMain.buildPrimaryDirectionRequestPure` :750）。
响应骨架（实测；`…` = 截断位）：
```json
{"frame":{"armc":276.9509203972028,"phi":39.9,"eps":23.442362123789202,"epsMean":23.440580404912346,
          "jd":2447892.6666666665,"pdMethod":"core_alchabitius","pdType":0,"pdTimeKey":"Ptolemy"},
 "points":{"S_Neptune_90":{"lon":12.025468896301277,"lat":0.8473821364872266,"ra":10.726194787673187,
            "decl":5.534164767149267,"raZ":11.058561391764535,"declZ":4.754114298895098,"kind":"aspect"}, … 99 项},
 "circles":{"N_Asc_0":{"type":"horizon-east"},"N_MC_0":{"type":"meridian"}, … 15 项},
 "rows":[{"i":0,"arc":0.120219…,"prom":"S_Neptune_90","sig":"N_Asc_0","cat":"Z","date":"1990-02-14 01:06:59"}, … 687 项]}
```
字段表：
| 字段 | 类型 | 单位/精度 | 来源 |
|---|---|---|---|
| `frame.armc/phi/eps/epsMean/jd` | float | 度（0–360 / ±90 / ~23.44）/ UT 儒略日 | perpredict.py:2824-2833 |
| `frame.pdMethod/pdType/pdTimeKey` | string/int/string | `core_alchabitius`/0/`Ptolemy` | :2686-2689、:2830-2832 |
| `points[id].lon/lat` | float | 黄经/黄纬，度 f64 | :2508-2515 |
| `points[id].ra/decl` | float | **真 β** 赤道坐标，用 `epsMean` 换算 | :2503-2507 |
| `points[id].raZ/declZ` | float | **β=0 黄道投影** 赤道坐标，用 `epsMean` | :2504-2507 |
| `points[id].kind` | string | `planet/angle/node/lot/vertex/aspect/antiscia/term/house/star` | :2448-2485 |
| `circles[sigId].type` | string | `horizon-east/meridian/prime-vertical/hour-circle/position-circle/ecliptic-meridian/sampled(+points)` | :2791-2822 |
| `rows[].i/arc/prom/sig/cat/date` | int/float/id/id/`Z`/string | `arc` 度、`date` 秒级；行同 `/predict/pd` 的 pdlist | :2838 |
关键口径（node 纯函数复算 2 组，b01 / b04）：
| 检查 | 用法 | b01 | b04 |
|---|---|---|---|
| ASC 黄经 | `pdHouseCusps.ascLon(armc,phi,eps)`（:42） | 残差 **0.000000″**；换成 epsMean 则 2.585656″ | 0.000000″ |
| MC 黄经 | `mcLon(armc,eps)`（:38） | 0.000000″ | 0.000000″ |
| 12 宫头 | `houseCusps(pdMethod,armc,phi,eps)`（:85） | cusp0/cusp9 残差 0″，对宫 180° 不变式成立 | 同 |
| points 赤道坐标 | `pdSphereMath.eclToEqTrue(lon,lat,epsMean)`（:371） | 99 点残差 **0**；用 `frame.eps` 则最大差 0.001236569°/0.001781253° | 0；用 eps 差 0.000861865°/0.002549426° |
| points Z 投影 | `pdHouseCusps.eclLonToEq(lon,epsMean)`（:33） | 99 点 `raZ/declZ` 残差 **0** | 0 |
| rows 引用封闭 | `rows.prom/sig ∈ points` | 0/687 未解析；`N_Asc_0` 59 行、`N_MC_0` 57 行 | 0/732 |
| 时角线自检 | `pdSphereMath.horizonSelfCheck(frame,1e-6)`（:73） | `{ok:true,dot:0}` | `{ok:true,dot:0}` |
一句话：**角与宫头走真黄赤 eps，点坐标与 Z 投影走平黄赤 epsMean**；`arc` 与 `date` 为纯派生。
与 `rust/horosa-western/src/astro_primary_sky_geometry.rs:31-86` 差集：
| 面 | 参考 pd3d | 我方 `compute` |
|---|---|---|
| 点集 | 99（31 本命点+4 轴+64 虚点） | 10 天体（`BODIES` :8-18） |
| 点字段 | `lon/lat/ra/decl/raZ/declZ/kind` | `id/lon/eclipticLatitude/ra/declination/hourAngle/altitude/azimuth/diurnalSemiArc/aboveHorizon`（:74-78） |
| frame | 8 键（含 epsMean/pdMethod/pdType/pdTimeKey） | 5 键 `jd/latitude/longitude/ramc/obliquity`（:80-85） |
| rows/circles | 687 行 + 15 圈 | 无 |
| 能力标记 | 无 | `fullPrimaryDirectionsSupported:false`（:83，测试断言 :109）= 只给本命赤道几何，未解事件 |
pd3d 不能由现有 method 顶替：需新 method（lead 已定 `pd_sky_geometry3d`），现有 `pd_sky_geometry` 6 例金标（`Result` 96,826 B/例，`rows` 78,179 B 占 80.7%）保持逐字节不动。
## 3. returns timeline —— 三口径必须分清
| 口径 | 路由 | 入参 | 出参 | 条数 |
|---|---|---|---|---|
| 年表 | `/predict/solarreturn`（`webpredictsrv.py:49`；`datetime` 空/缺 → :77） | 本命 `date/time/zone/lat/lon/hsys`(+zodiacal) | `[{date,chart,dirParams,lots}]` | **89** |
| 单次 | 同路由（`datetime` 非空 :79-85） | + `datetime`(+`dirLat/dirLon`) | `{date,pos,chart,dirParams,lots,dirChart}` | 1 |
| 另一端点 | `/astroextra/returns`（`webastroextrasrv.py:85` → `astroextra.py:1898`） | + `count`(1..40，默认 10)、`startYear` | `{rows:[{year,solarReturn,solarAsc,lunarReturn,lunarAsc}]}` | count |
响应骨架（A 档实测；`…` = 截断位）：
```json
// 年表首项 / 末项
{"date":"1991-01-01 17:52:29","chart":{"objects":[31],"aspects":[31]},
 "dirParams":{"date":"1991-01-01","time":"17:52:29","zone":"+08:00","lat":"39n54","lon":"116e24",
              "hsys":0,"zodiacal":"Tropical","siderealAyanamsa":""},"lots":[33]}   … 末项 date="2079-01-01 02:42:57"
// 单次（ByDatePos + 端点补 dirChart）
{"date":"2027-01-01 11:37:32","pos":{"lat":39.9,"lon":116.4},"chart":{…},"dirParams":{…},"lots":[33],
 "dirChart":{"params","chart","receptions","mutuals","declParallel","aspects","lots","surround","guoStarSect"}}
```
字段表：
| 字段 | 类型 | 单位/精度 | 来源 |
|---|---|---|---|
| 年表项 `date` | string | `toCNString()` 秒级（JD 反算，可能比直觉早 1 秒） | perpredict.py:2019-2020 |
| 年表项 `dirParams` | object(8) | `date/time` 取自返照时刻串 | :2022-2026 |
| 年表项 `chart` | object(2) | 仅 `objects`/`aspects`，**无** houses/lots | :2029-2032 |
| 单次 `pos` | object(2) | 十进制 lat/lon，仅 ByDatePos 路径有 | :2115-2118 |
| `dirChart` | object(9) | 仅单次模式补 | webpredictsrv.py:91-93 |
| `/astroextra/returns` 行 | object(5) | `year` 为种子年；`solarReturn/lunarReturn` 是 `{jd,datetime,date,time}` | astroextra.py:1923-1929 |
| 同上 `solarAsc/lunarAsc` | object(6) 或 null | `id/lat/lon/lonspeed/sign/signlon` | astroextra.py:1913-1922 |
89 条分界：`st=int(perchart.year)+1`、`ed=int(perchart.year)+90`、`range(st,ed)`（`perpredict.py:2013-2017`）⇒ 恒 89 条；出生年 1990 ⇒ 1991..2079。实测首项 `1991-01-01 17:52:29`、末项 `2079-01-01 02:42:57`，每项 `objects=31/aspects=31/lots=33`。
**非单调**：11 处 1–21 秒回退（at=38 `2030-01-01 04:59:16 → 04:58:55`、at=87 `2079-01-01 02:43:06 → 02:42:57`，其余 42/46/50/54/58/62/75/79/83）⇒ 断言禁写严格升序。
为何不能加 `fromYear/toYear/count`：`/predict/solarreturn` 只读 `date/time/zone/lat/lon/hsys/zodiacal/dirZone/asporb/datetime/dirLat/dirLon`（`webpredictsrv.py:52-87`），加键即自造参考没有的入参；`count/startYear` 属另一端点语义（`astroextra.py:1900-1906`：clamp 1..40、`year` 是种子年、首行可等于本命时刻）。窗口取返照只能另立 method。
与我方差异：参考有年表 + 单次两形态，我方仅单次——`rust/horosa-western/src/astro_return_original.rs:66-225`（20 键：`returnType/jd/preciseJd/date/time/datetime/natalLongitude/returnLongitude/returnParams/secondReturn/returnZone/sidereal/asc`）；前端 `web/src/direction/AstroSolarLunarReturnOriginalPanel.tsx:192` 年份 input + `:198` 月下拉 ⇒ 单年单次；分派 `rust/horosa-service/src/lib.rs:1367`。
金标建议（成本实测）：单次 `Result`=141,919 B（`dirChart` 119,825 B 占 84.5%）；年表 89 条整条 ≈12.3 MB ⇒ 纪要录首/中/末 3 条 + `count==89` + 非单调位置白名单，或单独 gz 只断言 `count` 与抽样项。
## 4. 产物与确定性证据
| 文件 | 行数 | 说明 |
|---|---|---|
| `scripts/parity/c-truth/transits-givenyear.py` | 65 | 4 样本（b01/立春前/立春后/闰月），jsonpickle round-trip 取字段 |
| `scripts/parity/c-truth/pd3d-probe.mjs` | 84 | 2 样本 × 7 项检查，JS 纯函数复算 + 金标对账 |
| `scripts/parity/c-truth/returns-timeline.py` | 92 | A 年表 / B 单次 / C `/astroextra/returns`（默认、count=5、startYear=2030、count=99→40） |
| `.artifacts/c-truth/run_{transits,pd3d,returns}_1.txt` | 269/201/415 | 首跑输出（`.gitignore:34 /.artifacts/` 忽略，不入库） |
确定性：三脚本各连跑两次 `cmp` 逐字节相同（`TRANSITS_IDENTICAL` / `PD3D_IDENTICAL` / `RETURNS_IDENTICAL`）；无时间戳、无 `Date.now()`、无随机、键排序固定。复跑命令：两条 python 用 `PYTHONDONTWRITEBYTECODE=1 .runtime/core/90269b7e…/python/python.exe <脚本>`，一条 node 用 `node scripts/parity/c-truth/pd3d-probe.mjs`；参考根可用 `DPHASE_REF`、快照根可用 `HOROSA_SNAP` 覆盖。
