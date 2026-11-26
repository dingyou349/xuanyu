# C 阶段 3 条端点形状缺口规格（givenyear / pd3d / returns timeline）

> 只读规格（task-76）。行号均为 2026-10-23 实测；参考工程根记作 R =
> C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c
> 「形状缺」= 参考端点的字段集/嵌套结构与我方同名 method 不可逐字段比较，不是「算法没算」。

## §0 三行结论

| 端点 | 缺口本质 | 我方现状 | 动公共层 | 金标 |
| --- | --- | --- | --- | --- |
| /predict/givenyear（我方 transits） | 入参族不同（datetime+dirLat/dirLon vs 单 targetDate）；响应缺 date/pos/dirChart/lots | 行运盘已算，走自家扁形状 | 否 | 已录 5 例，缺 runner |
| /predict/pd3d（我方 pd_sky_geometry） | 响应四键 frame/points/circles/rows 全缺 | 只给 10 天体几何 + 显式 false 开关 | 否 | 已录 6 例，缺 runner |
| returns timeline（参考 /predict/solarreturn） | 参考一次返 89 年数组，我方只能单年 | 单次返照 20 键对象 | 否（新 method 名） | 未覆盖；按参考不裁剪（§0.1） |

## §0.1 口径拍板（lead 2026-10-23，实现硬约束）
- 不得新增参考没有的入参/外层键：timeline 的 fromYear/toYear/count 不实现，契约 = 参考明文 89 条（perpredict.py:2011，webpredictsrv.py:88-93），≈2 MB 体积按参考接受；性能只在服务层（spawn_blocking/并发闸/超时）解决，不改响应字节。
- pd3d 新开 method 名 pd_sky_geometry3d，现有 pd_sky_geometry 响应与其 6 例端点金标逐字节不动。
- givenyear 按 perpredict.py:2197 请求形状对齐，不改前端现有 method:"transits" 调用（AstroDirectBoard.tsx:558-561）；合并语义待装包后再评估。
- endpoints runner 由 rust-engine 在 B 类收口后统一做（rust/server-rs/tests 归 rust-engine 写域）；本文只交形状底账（§6），不写 runner。

## §1 /predict/givenyear

### 1.1 参考链路

- py 端点 R/astropy/websrv/webpredictsrv.py:156 def givenyear()（:156-196）：:160 validate_geo（R/astropy/websrv/_guards.py:10，gpsLat∈[-90,90]/gpsLon∈[-180,180]）、:164 PerChart(data)、:182 predict.getGivenYear(params, data['datetime'], pos, asporb)、:186-188 dirChart 装包、:191-196 异常统一 {'err':'param error'}（HTTP 200）。
- 计算 R/astropy/astrostudy/perpredict.py:2197 getGivenYear（:2197-2245）：:2198 date.split(' ') ⇒ datetime 必须是「YYYY/MM/DD HH:mm:ss」；返回 5 键 {date, pos:{lat,lon}, chart:{objects,aspects}, dirParams, lots}。
- 装包：getChartObjects R/astropy/astrostudy/perpredict.py:304（objects+angles 按 lon 排序）、getAspects :352（{directId, objects:[{natalId, aspect, delta}]}）、lots 取 R/astropy/astrostudy/perchart.py:3121 getPars。
- dirChart R/astropy/astrostudy/helper.py:195-240 getChartObj()：9 键 params/chart/receptions/mutuals/declParallel/aspects/lots/surround/guoStarSect；内层 chart R/astropy/astrostudy/perchart.py:2091-2135（houses/objects/nakshatras/antiscias/fixedStars 等）。
- Java 白名单转发 R/astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/PredictiveController.java:249（/givenyear）→ AstroHelper.java:162-163 → request() :140-147（含 err 抛 ErrorCodeException(200001)）。
- 前端 R/astrostudyui/src/components/astro/AstroGivenYear.js:133 genNatalParams、:173 requestData（先 dirZone=datetime.zone 再格式化）、:198 POST、:208 取 Constants.ResultKey。

### 1.2 请求骨架（* 必填）

~~~json
{"date":"1990/01/01","time":"12:00:00","zone":"+08:00",   /* * 本命，PerChart 直接下标 perchart.py:868-872 */
 "lat":39.9,"lon":116.4,                                   /* * 本命坐标（数值或 "31n14" DMS 串） */
 "hsys":1,                                                 /* * 宫制 */
 "dirLat":39.9,"dirLon":116.4,                             /* * 行运地点（:182 pos 硬要求） */
 "datetime":"2026/10/02 12:00:00",                         /* * 行运时刻（:2198 split(' ')） */
 "gpsLat":39.9,"gpsLon":116.4,                             /* 可选，仅 _guards.py:10 边界校验 */
 "zodiacal":"Tropical","dirZone":"+08:00","asporb":-1,"ad":1}  /* 可选 */
~~~

### 1.3 响应骨架

~~~json
{"date":"2026/10/02 12:00:00", "pos":{"lat":39.9,"lon":116.4},
 "chart":{"objects":[{"id":"Sun","lon":188.4,"lat":0.0,"ra":...,"decl":...,"sign":"Libra","signlon":...}],
          "aspects":[{"directId":"Sun","objects":[{"natalId":"Moon","aspect":90,"delta":1.2}]}]},
 "dirParams":{"...请求回显 + date/time/siderealAyanamsa...":0},
 "lots":[{"id":"Pars Fortuna","lon":...}],
 "dirChart":{"params":{"birth":"1990/01/01 12:00:00","ad":1,"lat":...,"lon":...,"pdtype":0,"pdMethod":"core_alchabitius"},
             "chart":{"...perchart.getChartObj() 19 键...":0}, "receptions":[], "mutuals":[], "declParallel":[],
             "aspects":{"normalAsp":[],"immediateAsp":[],"signAsp":[]}, "lots":[],
             "surround":{"planets":[],"attacks":[],"houses":[]}, "guoStarSect":{"houses":[]}}}
~~~

实测体积（rust/server-rs/tests/endpoints/predict-native.json.gz，method=transits 5 例）：140,499–142,606 B；b01 例 Result 142,397 B = date 21 + pos 24 + chart 14,310 + dirParams 109 + lots 6,588 + dirChart 121,287 ⇒ dirChart 占 85%。

### 1.4 我方缺口

- 入口 rust/horosa-service/src/lib.rs:1357 fn predict_native_method（:1360 名单含 "transits"）；实现 rust/horosa-western/src/astro_direction_swiss_original.rs:568 transits_original：:571-574 读 targetDate/targetTime（后者默认 12:00:00）、:606 返回 {target,positions,natal,aspectsToNatal,orb,zodiacal,aspects}；:679 分派。
- 缺入参：无 datetime/dirLat/dirLon，地点恒取本命坐标，一请求只能一个时刻。
- 缺装包：无顶层 date/pos、无 dirChart、无 lots、无 dirParams。
- 缺命名：positions→chart.objects、aspectsToNatal→chart.aspects（参考带 natalId/aspect/delta 三层）。
- 断链在 UI：web/src/direction/AstroDirectBoard.tsx:558-561（tab=givenyear 用 method="transits"）、web/src/direction/AstroTrueSolarArcTransitPanel.tsx:66 只发 targetDate、:19 只解析扁形状；rust/horosa-service 与 web/src/platform/tauriBridge.ts 内 grep targetDate 0 命中。

### 1.5 实现风险

- 请求体无关：8 MiB 上限（rust/horosa-service/src/lib.rs:20、:133 DefaultBodyLimit）不用动。
- 无 per-request 超时与并发闸（rust/horosa-service/src/lib.rs 全文无 TimeoutLayer/Semaphore）；星历 rust/horosa-ephe/src/lib.rs:17 static SESSION_LOCK 进程级互斥 ⇒ 并发排队。
- dirChart 等于再建一张整盘（R/astropy/astrostudy/perchart.py:2091），CPU 翻倍且占 85% 体积；前端解析改造落在 web/src/direction，需与 web 排期联动。

### 1.6 金标建议

- 5 例已在 predict-native.json.gz（b01-t0/t1/t2-transits、b08-t0、b09-t1），请求已带 datetime + dirLat/dirLon（b01-t0：datetime=2026-10-02 12:00:00，dirLat=39.9，dirLon=116.4）⇒ 无需重录。
- 真门是缺 runner：rust/server-rs/tests 只有 goldens/ 与 endpoints/，无 endpoints 比较器；xtask 只有 check-layers / verify-goldens / versions。顺序：先 runner（红灯）→ 按 1.3 装包 → 改前端。

## §2 /predict/pd3d

### 2.1 参考链路

- 端点 R/astropy/websrv/webpredictsrv.py:560 def pd3d()：:566 validate_geo、:569 PerChart(data)、:570 getPrimaryDirection3D()、:572 jsonpickle 直出；data 无白名单 ⇒ 请求体 = 整张本命盘参数 + pd* 开关。
- 实现 R/astropy/astrostudy/perpredict.py:2671 getPrimaryDirection3D()：:2686-2689 pdMethod 缺省回退 core_alchabitius（registry :102）；pdtype 0→ByZ、1→ByM、2,3→getTermDirection；:2775-2788 points 只收 rows 引用 id（join 封闭）；:2792-2822 circles 按 sig 归类；:2823-2834 frame 8 键；:2835-2840 返回四键。
- frame 语义 :2823-2834：armc（houses_ex ascmc[2] 直出）、phi、eps（当日真黄赤交角）、epsMean（平黄赤）、jd、pdMethod、pdType、pdTimeKey。
- 点位 R/astropy/astrostudy/perpredict.py:2487-2516 _pd3dPointEntry ⇒ {lon,lat,ra,decl,raZ,declZ,kind}（raZ/declZ 为黄纬取 0 投影口径）；kind 枚举 :2448-2485（term/antiscia/aspect/angle/node/lot/vertex/house/star/planet，仅着色）。
- 采样 R/astropy/astrostudy/pd_engine.py:781 position_circle_samples(n=64)；请求构造 R/astrostudyui/src/components/direction/AstroDirectMain.js:750，调用 R/astrostudyui/src/services/astroPd3d.js:76。

### 2.2 请求骨架

- 必填：date、time、zone、lat、lon（R/astropy/astrostudy/perchart.py:868-872 直接下标）+ hsys（参考前端恒传）。
- 可选（皆有默认）：pdtype=0、pdMethod='core_alchabitius'、pdTimeKey='Ptolemy'、pdProjection、pdFrame、pdYears、pdDirect、pdConverse、pdAntiscia、pdTerms、pdParallel、pdRaptParallel、showPdBounds、zodiacal、siderealAyanamsa、tradition、ad、southchart。
- 实测：已录 pd_sky_geometry 请求只有 {date,time,zone,latitude,longitude,gender} ⇒ 缺省档必须逐位复刻，否则首例即红。

### 2.3 响应骨架 + 体积

~~~json
{"frame":{"armc":356.49047,"phi":39.9,"eps":23.44251,"epsMean":23.44055,"jd":2447965.6875,
          "pdMethod":"core_alchabitius","pdType":0,"pdTimeKey":"Ptolemy"},
 "points":{"D_Mars_60":{"lon":242.60976,"lat":-0.95112,"ra":240.34469,"decl":-21.61591,
                         "raZ":240.54481,"declZ":-20.68328,"kind":"aspect"}},
 "circles":{"N_Vertex_0":{"type":"prime-vertical"}},
 "rows":[{"i":0,"arc":0.89601,"prom":"D_Mars_60","sig":"N_Vertex_0","cat":"Z","date":"1991-02-05 05:35:38"}]}
~~~

实测（同 gz，b01 例）总 96,826 B = rows 687 条 78,179 + points 99 个 17,891 + circles 15 条 539 + frame 178。二次样本 R/astrostudyui/src/components/astro3d/__tests__/__fixtures__/pd3d.alcabitius.json：670 行同形，circles kind ∈ {horizon-east,meridian,prime-vertical,hour-circle}，points kind ∈ {aspect,vertex,planet,angle,node,lot}。

### 2.4 我方缺口

- 入口 rust/horosa-service/src/lib.rs:1368 "pd_sky_geometry" => horosa_western::astro_primary_sky_geometry::compute；实现 rust/horosa-western/src/astro_primary_sky_geometry.rs:31：:33-41 jd/eps(IAU1976 平黄赤)/ramc，:43-79 只遍历 BODIES（:8-18，10 天体）出 {id,lon,eclipticLatitude,ra,declination,hourAngle,altitude,azimuth,diurnalSemiArc,aboveHorizon}，:80-86 返回 {jd,latitude,longitude,ramc,obliquity,natalPoints,fullPrimaryDirectionsSupported:false,note}。
- fullPrimaryDirectionsSupported:false 语义：自述只给本命赤道几何（:83-84 note「原版主限/promissor-significator 事件解算仍需单独对齐」），:107 单测断言 false ⇒ 改形状须同步改该测试。
- 缺口 1 rows：无 PD 表行；可复用 rust/horosa-western/src/astro_primary_direction_original.rs:348 compute 的 pdlist（:817 输出，行是数组 [arc,prom,sig,cat,when]，见 :813）⇒ 转对象补 i。
- 缺口 2 points 域：10 天体 vs 参考 99 个（相位虚点/界/映点/阿拉伯点/宫始点）。
- 缺口 3 frame：ramc/obliquity vs armc/phi/eps，缺 epsMean/pdMethod/pdType/pdTimeKey（我方 :40 用平黄赤，不能同时充当参考 eps）。
- 缺口 4 point 字段：declination vs decl，缺 raZ/declZ/kind。缺口 5 circles 全缺。缺口 6 入参 pdtype/pdMethod/pdTimeKey/pdProjection/pdFrame 全被忽略。

### 2.5 实现风险

- 计算量：687 行 + 每 sig 采样 64 点（:2812-2816），叠加 rust/horosa-ephe/src/lib.rs:17 全局锁 ⇒ 建议 spawn_blocking 或显式并发闸。
- 响应 97 KB（与 8 MiB 请求上限无关）；前端 3D 需新解析，web/src/direction/AstroPrimarySkyOriginalPanels.tsx:12 现类型只有 {natalPoints, fullPrimaryDirectionsSupported, note}。
- 缺省回退（R/astropy/astrostudy/perpredict.py:2687）与 join 封闭（只给被引用 id）必须复刻，否则键集不等。

### 2.6 金标建议

- 6 例已在 predict-native.json.gz（响应即参考四键，91,143–103,268 B）⇒ 无需重录，只缺 runner。
- 最低风险：新增独立 method（如 pd3d）先做到参考形状，pd_sky_geometry 留给现有 UI，并存到 UI 切换完成。

## §3 returns timeline

### 3.1 参考：循环在后端

- R/astropy/astrostudy/perpredict.py:2011 getSolarReturn：:2013-2014 st=本命年+1、ed=本命年+90 ⇒ 固定 89 年、无区间入参；:2017-2034 逐年 chart.solarReturn(i) → toCNString() → 每元素 {date, chart:{objects,aspects}, dirParams, lots}。
- 列表无 dirChart：R/astropy/websrv/webpredictsrv.py:88-93 注释「年表模式(无 datetime → 90 年列表)无 dirParams,原样返回;单次模式(dict)才补 dirChart」；模式切换看 data['datetime'] 是否为空（:83-97）。
- 同族：:2058 ByDate、:2091 ByDatePos、:2128 getLunarReturn；:1979/:2225/:2272 亦 range(1,100) ⇒ 后端一次出时间线是范式。Java 转发 PredictiveController.java:233 /solarreturn、:241 /lunarreturn。

### 3.2 我方现状

- 入口 rust/horosa-service/src/lib.rs:1367 "solar_lunar_return" => horosa_western::astro_return_original::compute；实现 rust/horosa-western/src/astro_return_original.rs:66：:68-77 校验 date/time/zone+lat/lon，:100-110 returnType/solarReturnVariant/returnLatitudeMode，:113-118 targetDate 必填，:217-227 返回 20 键单对象（returnType/jd/date/time/datetime/natalLongitude/returnLongitude/preciseLongitude/residual/returnParams/secondReturn/returnZone/asc 等）。
- 前端 web/src/direction/AstroSolarLunarReturnOriginalPanel.tsx:114-115 调 "solar_lunar_return"，:73/:192 选单一年+月（:198 12 个月下拉）⇒ 单年单返照，无时间线。
- 已录金标 solar_return/lunar_return 各 5 例请求都带 targetDate/targetTime，响应为单次 dict（含 dirChart；solar_return 5 例 140,812–141,963 B、lunar_return 5 例 140,218–143,024 B）⇒ 年表模式从未被覆盖。

### 3.3 schema 建议

~~~json
[ {"date":"1991/01/01 10:42:11","chart":{"objects":[],"aspects":[]},
   "dirParams":{"...逐条 cparams 回显...":0},"lots":[]},
  {"date":"1992/01/01 13:05:44","chart":{},"dirParams":{},"lots":[]},
  "...共 89 条（st=本命年+1，ed=+90；不裁剪）" ]
~~~

Result 直接是 89 元素数组（参考 jsonpickle 原样返回 list，webpredictsrv.py:88-93）；逐元素与 perpredict.py:2022-2031 同键（date/chart/dirParams/lots），不带 dirChart；不实现 fromYear/toYear/count/truncated（§0.1 第 1 条），金标按数组逐元素比较。

### 3.4 实现风险

- 体积：单次满盘实测 dirChart 119,825 + chart 15,288 + lots 6,588（solar_return b01-t0，Result 合计 141,919 B）⇒ 89 年带 dirChart 约 12 MB；按参考去 dirChart ≈ 89 × 2.2 KB ≈ 2.0 MB 单响应。8 MiB 只限请求体（lib.rs:20/:133），响应无硬限但 UI 要给解析预算。
- 耗时：89 次根查找 + 89 张盘，叠加 SESSION_LOCK（rust/horosa-ephe/src/lib.rs:17）会长时间独占 ⇒ 改为服务层并发闸/超时（不得新增年份裁剪键，§0.1）或放 M4 job queue。
- 语义：st/ed 绑「本命年+1 … +90」非自然年；逐条 dirParams 为 deepcopy 后改 date/time 并回填 siderealAyanamsa（:2026-2029），不能共用；月返照无时间线（:2128 仅单次）。

### 3.5 金标建议

- 可录：scripts/generate-endpoint-goldens.py 的 predict-native 目标加 datetime:'' 的 case（现 :118/:130 恒带 datetime+dirLat/dirLon）；因 2 MB 量级只录 1 例（89 年全量，不裁剪，§0.1）。
- 排序：timeline 第三，外层键已定不加（§0.1），录了即可当门（按参考逐元素比较 returns[]）。

## §4 汇总（按性价比）

| 顺序 | 端点 | 改哪里 | 面积 | 公共层 | 金标 |
| --- | --- | --- | --- | --- | --- |
| 1 | givenyear | rust/horosa-western/src/astro_direction_swiss_original.rs 装包 + service :1357 白名单 | 中（2 盘/请求） | 否 | 已有 5 例，缺 runner |
| 2 | pd3d | rust/horosa-western/src/astro_primary_sky_geometry.rs 扩四键 + 复用 astro_primary_direction_original.rs:817 pdlist | 大（687 行+采样） | 否 | 已有 6 例，缺 runner |
| 3 | returns timeline | rust/horosa-western/src/astro_return_original.rs 加 list 模式（不裁剪，§0.1） | 大（89 盘/~2 MB） | 否（不裁剪） | 需新录 1 例（89 年全量） |

## §5 复跑与证据

- 金标键集与体积：node -e 解 rust/server-rs/tests/endpoints/predict-native.json.gz 后按 method 分组（62 例：primary_direction 6、pd_sky_geometry 6、solar_return 5、lunar_return 5、planetary_arc 5、profection 5、solar_arc 5、transits 5、solar_lunar_return 2、planetreturn 4、primary_directed_chart 2、无 method 12）。
- 参考行号：对 R 下 astropy/、astrostudysrv/、astrostudyui/ 逐条 grep -n / sed -n 核对（本文每个 file:line 均已命中）。
- 本仓行号：grep -n 于 rust/horosa-service/src、rust/horosa-western/src、web/src/direction；边界：未跑服务、未跑 cargo、未改源码/金标/测试、未 commit。

## §6 附录：端点金标形状底账（2026-10-23 实测，供 rust-engine 端点 runner 逐项断言）
`scripts/audit/endpoint-shape.mjs`（零依赖，`node scripts/audit/endpoint-shape.mjs`）→ `.artifacts/endpoint-shape.json`（17 个 operation 的请求/响应键路径→类型→样本值，1.6 MB）；frozen 16 门全 PASS、exit 0。读法：`readFileSync` 取 Buffer 再 `gunzipSync`（按 utf8 字符串读会 incorrect header check）。

| 文件（端点） | 例数 | 响应顶层键 | Result 紧凑字节 min–max |
| --- | --- | --- | --- |
| predict-pd（operation 名 = `'/api/v1/predict/pd'`） | 14 | `Result` → `pd[]` | 47,170–62,136 |
| predict-native（15 个 operation） | 62 | `ResultCode,Result` | 13,839–143,024 |
| pc-operations（operation 名 = `/api/v1/pc/operations`） | 39 | `version,operation,input,response`（无 `Result`） | 153–258,514 |

- predict-native 逐 operation（例数 / Result 字节）：primary_direction 6 例/47,170-55,002 B；pd_sky_geometry 6 例/91,117-103,242 B；solar_return 5 例/140,812-141,963 B；lunar_return 5 例/140,218-143,024 B；transits 5 例/140,499-142,606 B；planetary_arc 5 例/84,885-86,417 B；profection 5 例/42,019-44,846 B；solar_arc 5 例/84,239-86,681 B；solar_lunar_return 2 例/141,919-142,030 B；planetreturn 4 例/279-1,215 B；primary_directed_chart 2 例/41,872-41,879 B；astroextra/ephemeris 3 例/15,358-15,747 B；astroextra/progressions 3 例/13,839-14,153 B；chart3d 3 例/28,268-69,708 B；astro/secondary-source 3 例/12,516-147,232 B。
- 键路径 pd3d（`pd_sky_geometry`，Result 顶层 `frame,points,circles,rows`）：`frame{armc,phi,eps,epsMean,jd,pdMethod,pdType,pdTimeKey}`；`points.<id>{lon,lat,ra,decl,raZ,declZ,kind}`（99 个 id，前缀 D_/N_/S_）；`circles.<id>{type}`（15 个 id；type ∈ horizon-east/meridian/prime-vertical/hour-circle）；`rows[]{i,arc,prom,sig,cat,date}`（687 条）。
- 键路径 transits/solar_return/lunar_return（三者同形，Result 顶层 `date,pos,chart,dirParams,lots,dirChart`）：`pos{lat,lon}`；`chart{objects[]{id,type,lon,lat,ra,decl,sign,signlon,azimuth,altitudeTrue,altitudeAppa,lonspeed,latspeed,raspeed,declspeed},aspects[]{directId,objects[]{natalId,aspect,delta}}}`；`lots[]{id,type,lon,sign,signlon,house,lat,ra,decl,altitudeTrue,altitudeAppa,azimuth}`；`dirChart{params{ad,birth,lat,lon,hsys,zone,tradition,zodiacal,pdMethod,pdtype,pdTimeKey,...},chart{...},receptions,mutuals,declParallel,aspects{normalAsp,immediateAsp,signAsp},lots,surround{planets,attacks,houses},guoStarSect{houses}}`。
- frozen 门（不符 exit 1）：例数 14/62/39；operation 例数 pd_sky_geometry 6、transits 5、solar_return 5；pd3d rows 687 / points 99 / circles 15 / frame 178 B；transits dirChart 121,287 / Result 142,397 / 分量和 142,339；solar_return 119,825 / 141,919 / 141,861。旧报告 116,807 / 138,901 为误值（差 4,480 / 2,960 B），以脚本实测为准。
