# C 类 17 kind 参考真值与口径台账（2026-10-23）

> 任务 task-80。只读取证：未改 rust/ web/ backend/，未跑 cargo，未 commit。取证时段 2026-10-23 07:00-08:20（+08:00）。
> C 类 17 kind：astrology / synastry / composite / analysis / solarreturn / lunarreturn / harmonic / draconic / relocation / germany / india / secondary / profection / solararc / planetaryarc / zodiacalrelease / chart3d。
> 参考工程 REF = C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c（下文 REF/ 前缀即此根）。固定核心快照 SNAP = .runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30（内含 python/ 与 project/{astropy,flatlib-ctrad2}）。

## 0. 三条元规则（先定「真值到底是谁」，再谈口径）

1. **金标真值 = Java BFF 契约，不是裸 Python 默认值。** 金标经 legacy Spring 录制，BFF 先按模块参数声明补默认值并做范围校验，再把 args 交给固定核心。铁证：zodiacalrelease 的 startSign 金标恒 Aries、stopLevelIdx 恒 1，来自 backend/src/main/java/com/horosa/mobile/ModuleCatalog.java:132-136（selectLabels 默认 Aries；integer 默认 1 且 0..3），断言在 backend/src/test/java/com/horosa/mobile/ModuleIntegrationTest.java:313-314；而 Python 侧 astropy/websrv/webpredictsrv.py:461-487 缺省是 Pars Fortuna 星座、stopLevelIdx 缺省 3 且越界 clamp 到 3 —— 两者都不等于金标。我方契约层照 BFF 抄：rust/horosa-contract/src/lib.rs:238-241。
2. **浮点不取整。** 参考端点统一 jsonpickle.encode(obj, unpicklable=False)（REF/astropy/websrv/webastroextrasrv.py 内各方法），直出 Python repr。金标小数位分布峰值 13-17 位（astrology 首例统计 {13:216, 14:774, 15:766, 16:137}；india 峰在 16-17）。唯二显式四舍五入族：germany 赤纬 round(x,4)（REF/astropy/astrostudy/germany/declination.py:127-143），analysis 相位/距角 round(x,2)（REF/astropy/astrostudy/astroextra.py:832、:1194、:1198-1199）。
3. **日期串由 flatlib 从 JD 反算，不是字符串拼接。** REF/flatlib-ctrad2/flatlib/datetime.py:240-267 getLocalGregoDate（jdn=round(localJD)、secs=int(round((localJD+0.5-jdn)*86400))、clamp 0..86399）+ :272-281 toCNString（%02d 六段）。后果：请求 12:00:00 可能回 11:59:59（下面 §3 实跑）。秒永远是整数、月日零填充。

## 1. 逐 kind 五段（①入口链 ②格式口径 ③金标对照 ④我方 + 风险）

### 1.1 astrology（主盘）
- ① POST /charts/ → REF/astropy/websrv/webchartsrv.py:261 index()（:308-380 组装 params + chart + receptions/mutuals/declParallel/aspects + lots + surround + guoStarSect）→ perchart.getChartObj（REF/astropy/astrostudy/perchart.py:2091-2135）→ flatlib。
- ② objects 按 lon 升序（REF/astropy/astrostudy/perpredict.py:301-312 getChartObjects 的 sorted(key=takeLon)；金标首例 32 个 objects 单调递增，实测 true）；chart.date 是 flatlib pickle 四层 {date:{jdn},time:{value},utcoffset:{value},jd}（我方复刻见 rust/horosa-western/src/astro_engine.rs:860）；lots 33 条扁平 15 键、无值占位 0；aspects.normalAsp 按星分组的对象而非数组。
- ③ 金标 25 例；首例 result 11 键 params/chart/receptions/mutuals/declParallel/aspects/lots/surround/guoStarSect/predictives/predict。
- ④ 我方 rust/horosa-contract/src/astro_relative.rs:246（分派 rust/horosa-contract/src/lib.rs:820-822）。风险 **P2 已逐字移植**；已登记差异 1e-13 级在 astro_relative.rs:1083-1090。

### 1.2 synastry（比较盘）
- ① POST /modern/relative（relative=2）→ REF/astropy/websrv/webmodernsrv.py:23 relative()（:74-86 选 ChartSynastry、:92-97 push/pop_classical_request）→ REF/astropy/astrostudy/modern/chartsynastry.py:31-51（两侧四轴互 relocate 到对方经度、拷 orgInnerAngles/orgOuterAngles、补 orgAngles 并 sort(key=takeLon)）。
- ② result 只有 inner/outer 两键；每侧 10 键 = astrology 的 9 键 + orgAngles（无 predictives/predict）；orgAngles 4 条按 lon 升序。
- ③ 金标 18 例；inner.orgAngles[0] = {id:Asc, lon:11.823856520568034}，outer 由 secondPerson 参数派生（BFF 侧 ModuleCatalog.java:125）。
- ④ 我方 astro_relative.rs:886（:947-951 两侧补 orgAngles + sort）。风险 **P2**；已登记 orgAngles.antisciaPoint/cantisciaPoint 1e-13 与 orgAngles.isViaCombust 缺失（astro_relative.rs:1083-1090）。

### 1.3 composite（组合盘）
- ① POST /modern/relative（relative=1）→ webmodernsrv.py:74-86 → REF/astropy/astrostudy/modern/chartcomposite.py:53。
- ② result 9 键（=synastry 单侧 10 键去 orgAngles）；inner/outer 同形，asin 由 BFF relative 传 1。
- ③ 金标 18 例；首例 result 键 params/chart/receptions/mutuals/declParallel/aspects/lots/surround/guoStarSect。
- ④ 我方 astro_relative.rs:964。风险 **P2 已逐字移植**。

### 1.4 analysis（占星综合分析）
- ① POST /astroextra/analysis → REF/astropy/websrv/webastroextrasrv.py:35 → REF/astropy/astrostudy/astroextra.py:1242 analyze_chart / _analyze_chart_inner（子项 detect_patterns:305、distribution:433、almuten_table:462、extra_lots:510、fixed_star_hits:554、classical_patterns:603、accidental_dignity:682、bonification:761、aspect_dynamics:804、topic_almuten:981、planetary_hours:1010、babylonian_stars:1161、egyptian_calendar:1206）。
- ② 唯一 round(2) 族：orb=round(abs(d-asp),2)（astroextra.py:832）、dist/latDiff/lonDiff round 2（:1194、:1198-1199）、fingers=int(round((total_cubits-cubits)*24))（:1187）。
- ③ 金标 31 例；首例 result 14 键；aspectDynamics.aspects[0]={a:Sun,b:Moon,aspect:60,orb:11.69,applying:true,hand:dexter}；babylonianStars[0]={planet:Sun,star:θ Oph,dist:19.22,cubits:8,fingers:18}（全 2 位）。
- ④ 我方 rust/horosa-contract/src/analysis.rs:10（本轮新拆出的薄参数层，仅做 java_args → analyze_chart）→ rust/horosa-western/src/astroextra_engine.rs:2284；专属测试已补 analysis.rs:21 analysis_golden。风险 **P2 已逐字移植**（round 2 必须 half-to-even，做法同 astro_derived.rs:380-393 的 round4）。

### 1.5 solarreturn（太阳返照）
- ① POST /predict/solarreturn → REF/astropy/websrv/webpredictsrv.py:49（:83-97 按 datetime 是否为空切年表/单次两模式）→ REF/astropy/astrostudy/perpredict.py:2011-2036 getSolarReturn（年表 st=year+1、ed=year+90 共 89 条）/ :2058 ByDate / :2091 ByDatePos。
- ② date = Datetime.fromJD(chart.date.jd, zone).toCNString()（秒整数）；dirParams = deepcopy(params) + date/time/siderealAyanamsa；仅单次模式补 dirChart=helper.getChartObj（REF/astropy/astrostudy/helper.py:195-240）。
- ③ 金标 22 例全为单次 dict（6 键 date/pos/chart/dirParams/lots/dirChart）；首例 date=2027-01-01 11:37:32、pos={lat:39.9,lon:116.4}；实测 Result 141,919 B 中 dirChart 119,825 B（84.5%）。
- ④ 我方 rust/horosa-contract/src/astro_predictive.rs:903 return_chart_core（秒显示走 :1024-1036 的 second as u32 截断，注释即引该金标）。风险 **P1**：年表 89 条模式未实现（规格见 docs/parity/2026-10-23-c-phase-shape-specs.md §3）。

### 1.6 lunarreturn（月亮返照）
- ① webpredictsrv.py:108 同构 → REF/astropy/astrostudy/perpredict.py:2128 getLunarReturn（:176-196 我方另给 secondReturn）。
- ② 同 solarreturn：date 走 toCNString、dirParams 回填、单次模式补 dirChart。
- ③ 金标 22 例全单次 dict；体积结构同太阳返照（dirChart 占 ~84%）。
- ④ 我方 astro_predictive.rs:903（returnType=lunar 分支，rust/horosa-western/src/astro_return_original.rs:66 提供月返二次搜索）。风险 **P1** 年表未实现，其余 P2。

### 1.7 harmonic（谐波盘）
- ① POST /astroextra/harmonic → webastroextrasrv.py:95 → REF/astropy/astrostudy/astroextra.py:1933-1995 build_harmonic。
- ② harmonic=max(1,min(int(h),360))，默认 9 由 BFF 给（ModuleCatalog.java:119-120；我方 lib.rs:233）；positions 仅 DEFAULT_EVENT_PLANETS+ASC/MC/Pars Fortuna，键 id/natalLon/lon/sign/signlon/harmonic；lon=norm360(natalLon*h)，signlon=lon%30；conjunctions 用 aspects_between(...,[0],orb 默认 2.0) 且截断 [:120]；chart 7 键。
- ③ 金标 34 例；positions[0]={id:Sun,natalLon:280.47443215639436,lon:4.269889407549272,sign:Aries,signlon:4.269889407549272,harmonic:9}。
- ④ 我方 rust/horosa-contract/src/astro_derived.rs:236-272。风险 **P2 已逐字移植**。

### 1.8 draconic（龙首盘）
- ① webastroextrasrv.py:105 → astroextra.py:2468-2527 build_draconic。
- ② node_lon=norm360(North Node.lon)；lon=norm360(natalLon-node_lon)；signlon=lon%30；positions/conjunctions/chart 同 harmonic 口径（orbit 2.0）。
- ③ 金标 25 例；nodeLon=318.45263614335977；positions[0].lon=322.0217960130346（= Sun 280.474… - 318.452… mod 360）。
- ④ 我方 astro_derived.rs:273-300。风险 **P2**。

### 1.9 relocation（重定位盘）
- ① webastroextrasrv.py:115 → astroextra.py:1995-2048 build_relocation。
- ② 四个坐标键全是 flatlib 方向串（lat 39n54 / lon 116e24 / 31n12 / 121e30，%dd%02d），BFF 侧 relocationLatitude/Longitude 为必填 coordinate（ModuleCatalog.java:122-123），故参考层不做缺省；chart.params 补 relocation:true + natalLat/natalLon。
- ③ 金标 20 例；首例 relocLat=31n12 relocLon=121e30 natalLat=39n54 natalLon=116e24；请求 options={relocationLatitude:31.2,relocationLongitude:121.5}。
- ④ 我方 astro_derived.rs:302-380。风险 **P1 疑有口径差**：弧分往返量化（31.2 → 31n12 → 31.2）必须与 BFF 一致，且我方 relocated 判定靠 options 是否含键，缺键时行为未定义。

### 1.10 germany（汉堡中点盘）
- ① POST /germany/midpoint → REF/astropy/websrv/webgermanysrv.py:45 midpoint()（:56-59 缺 date/time/zone/lat/lon 回 {err:missing_param,missing:[...]}；school classic/pure/uranian/cosmo、orb 默认 1.0、cosmo 1.5）→ REF/astropy/astrostudy/germany/midpoint.py:136 getMidpoints / :192 calculate + TNP 来自 REF/astropy/websrv/webgermanysrv.py:13-32（Swiss 40-47）。
- ② declination.py:127-143 的 decA/decB/delta 全 round(x,4)（Python 银行家舍入）；midpoints 276 条 {lon,signlon,sign,idA,idB}；aspects 以 39 个点 id 为键的对象。
- ③ 金标 28 例；首例 midpoints 276、aspects 39 键、declination.parallel[0]={a:Sun,b:Saturn,decA:-23.029,decB:-22.2364,delta:0.7926}。
- ④ 我方 astro_derived.rs:549-740（:668-721 赤纬 10 行星+南北交+8 TNP、四轴不入；:735 declination）。风险 **P2**；唯一必须 half-to-even 的族已在 astro_derived.rs:380-393 实现。

### 1.11 india（印占 / Jyotish）
- ① POST /india/chart → REF/astropy/websrv/webindiasrv.py:387-403 chart()（:392-396 tradition/predictive=False 与 ayanamsa 缺省 lahiri、:11 getIndiaChartJson = indiachart.to_response + jyotish；强制 tradition/predictive=False、zodiacal=1 恒星黄道、siderealMode 默认 lahiri、chartnum 默认 1）→ REF/astropy/astrostudy/india/india_chart_kernel.py + jyotish_engine.py。
- ② result 10 键 = 占星 9 键 + jyotish（39 键：engine/panchanga/nakshatras/yogas/dasha/rasiDasha/grahaDrishti/ashtakavarga/shadbala/jaimini/arudha/kp/prasna/muhurta/transit/upagraha/... /tajaka/sarvatobhadra）；jyotish.engine={name:Horosa JyotishEngine,version:0.1.0,source:chart_json_only,chartnum:1}。
- ③ 金标 14 例；首例 jyotish 39 键齐全，engine.name 即身份串。
- ④ 我方 astro_relative.rs:348（本仓 india_engine 为旧 Python 内核逐字移植，见同处注释）。风险 **P1**：39 键面全仓最大，缺字段只能显式空占位，最易静默漏键。

### 1.12 secondary（次限/三限/小限进展）
- ① POST /astroextra/progressions → webastroextrasrv.py:65 → astroextra.py:1790-1834 build_progressions。
- ② progressedDate = date_time_from_jd(jd, zone)：时区参与（astroextra.py:164-184 local_jd = jd + zone/24、second=int(round(...)) + 60 进位），返回 4 键 {jd,datetime,date,time}；positions 6 键（object_to_dict :271-281）；aspectsToNatal={a,b,aspect,orb} 按 orb 升序（:1774-1788，orb 默认 1.5）；ageDays=target_dt.jd-natal_dt.jd。
- ③ 金标 29 例；首例 target={jd:2461315.6666666665,datetime:2026-10-02 12:00:00}、ageDays=13423、methods 3 条（secondary/tertiary/minor）、secondary progressedDate=1990-02-07 06:01:20。
- ④ 我方 rust/horosa-contract/src/secondary.rs:1-78（:66 ageDays、:69-72 输出 {target,ageDays,methods}，内核 astro_direction_swiss_original::progression:448-461）。风险 **P2**。

### 1.13 profection（小限）
- ① POST /predict/profection → webpredictsrv.py:203（datetime 非空走 ByDate，否则年表）→ REF/astropy/astrostudy/perpredict.py:1995-2009 getProfectionByDate / :1977-1993 getProfection。
- ② 单次模式顶层 date = **请求原文回显**（不重算）；年表模式 date={0}-{1}-{2}.format 不补零；chart 只有 objects + aspects 两键。
- ③ 金标 28 例；首例 result 3 键 date/chart/lots，date=2026-10-02 12:00:00（=请求），objects 31 个 lon 升序。
- ④ 我方 astro_predictive.rs:540 profection / :577 date_text（:485-518 target_moment 缺时间时默认 00:00:00）。风险 **P2**，已知差异：Python 请求只给 date 时回显不含时间，我方恒拼 time。

### 1.14 solararc（太阳弧）
- ① webpredictsrv.py:245（asporb 默认 1）→ perpredict.py:2243-2268 getSolarArcByDate → REF/astropy/astrostudy/solararc.py:18-34 compute。
- ② deltadays=(target.jd-natal.jd)/365.2421904；jd=chart.date.jd+deltadays；旋转后用 Datetime.fromJD(jddate, chart.date.utcoffset) 重建日期；相位集含 45/135，delta 为无符号原始差；natalChart 只有 {chart:getChartOnlyObj(), aspects:{normalAsp,immediateAsp,signAsp}}。
- ③ 金标 25 例；首例 result 4 键 date/chart/natalChart/lots，顶层 date 为请求回显。
- ④ 我方 astro_predictive.rs:614-676。风险 **P2**。

### 1.15 planetaryarc（行星弧）
- ① webpredictsrv.py:284（arcSource 默认 const.MOON）→ perpredict.py:2290-2315 getPlanetaryArcByDate。
- ② arcSource 缺省 MOON；多 arcSource 时响应按 arcSource 分键；其余格式同 solararc（date 回显 + natalChart 两键）。
- ③ 金标 31 例（C 类最多之一）；首例 result 5 键 date/arcSource/chart/natalChart/lots。
- ④ 我方 astro_predictive.rs:614-676（:676 条件插 arcSource）。风险 **P2**。

### 1.16 zodiacalrelease（黄道释放）
- ① POST /predict/zr → webpredictsrv.py:461-487（predictive=False；返回 {zr:[...]}）→ REF/astropy/astrostudy/zreleasing.py:28-101。
- ② date=startDate.toCNString().split(" ")[0] 只保留日期（zreleasing.py:33-38）；days=unitdays*unitcnt；level=levelIdx+1；末段超父期置 max 天数 + truncated=true（:44-98）；totaldays=36524.21904（zreleasing.py:104）。startSign/stopLevelIdx 的默认值来自 BFF 而非 Python（见 §0 规则 1）。
- ③ 金标 42 例（40×200 + 2×400 INVALID_INPUT：startSign 小写 aries、stopLevelIdx 4，均为 BFF 拒绝，ModuleIntegrationTest.java:544-545）；首例 zr len=6、zr[0]={sign:Aries,level:1,date:1990-01-01,days:5400,sublevel:11 条}，实测无第三层（has level3=false）——印证默认 stopLevelIdx=1。
- ④ 我方 lib.rs:238-241（参数）+ astro_predictive.rs:802-868 + rust/horosa-western/src/western_time_lords.rs:75-136（截断在 :93-95/:97-136）。风险 **P2**。

### 1.17 chart3d（三维星图）
- ① POST /chart3d/state → REF/astropy/websrv/webchart3dsrv.py:52（:19 _normalize_date、:35 _jd_from_data）→ REF/astropy/astrostudy/chart3d.py:333-381 state()。
- ② eps 用 true_obliquity(jd_ut)（REF/astropy/astrostudy/chart3d.py:149），不是平黄赤；bodies 10 个各 {id,lon,lat,dist,speed,ra,decl}；orbits 逐星 {closed,periodDays,samples[{lon,lat,dist}]}；include_moon 默认 center!=helio。orbitSamples 金标取 96（BFF 默认，ModuleCatalog.java:142 / 我方 lib.rs:244-245），**不是** Python 侧缺省 128 —— 又一次印证 §0 规则 1。
- ③ 金标 32 例；首例 center=geo、jd=2447892.6666666665、eps=23.442362123789202、bodies 10、orbits 10 星各 samples 96（实测）。
- ④ 我方 rust/horosa-contract/src/chart3d.rs:6-8 → rust/horosa-western/src/chart3d_legacy.rs:162/:209-211/:291-294。风险 **P1 待核**：eps 必须真黄赤交角，若落成平黄赤会整盘偏 ~4e-4 度且金标不会报警（当前 32 例是否覆盖高纬度/近日点待补）。

## 2. 17 行汇总表

| kind | 参考入口（HTTP → py 函数） | 我方入口（file:fn） | 口径风险 | 建议验收用例 |
| --- | --- | --- | --- | --- |
| astrology | /charts/ → webchartsrv.py:261 index() | astro_relative.rs:246 astrology | P2 已逐字移植 | 经纬度极值 + aspects.normalAsp 分组键序 + 33 条 lots 键集 |
| synastry | /modern/relative(2) → webmodernsrv.py:23 | astro_relative.rs:886 | P2（orgAngles 1e-13） | 两盘同经度退化成合盘 + orgAngles 排序 |
| composite | /modern/relative(1) → webmodernsrv.py:74 | astro_relative.rs:964 | P2 已逐字移植 | relative=1 与 secondPerson 缺省组合 |
| analysis | /astroextra/analysis → astroextra.py:1242 | analysis.rs:10 → astroextra_engine.rs:2284 | P2（round2 银行家舍入） | orb 恰为 x.xx5 的舍入边界 + fingers 进位 |
| solarreturn | /predict/solarreturn → perpredict.py:2011 | astro_predictive.rs:903 | P1 年表缺失 + P2 秒截断 | datetime 为空触发 89 条年表 + 秒 32.81 截断 |
| lunarreturn | /predict/lunarreturn → perpredict.py:2128 | astro_predictive.rs:903 | P1 年表缺失 | 月返同月二次返照（secondReturn） |
| harmonic | /astroextra/harmonic → astroextra.py:1933 | astro_derived.rs:236 | P2 | harmonic=360 与 1 边界 + conjunctions 截断 120 |
| draconic | /astroextra/draconic → astroextra.py:2468 | astro_derived.rs:273 | P2 | 北交 0/360 跨界 + nodeLon 负值归一 |
| relocation | /astroextra/relocation → astroextra.py:1995 | astro_derived.rs:302 | P1 方向串/弧分往返 | 31.2→31n12→31.2 往返 + 南纬/西经极值 |
| germany | /germany/midpoint → webgermanysrv.py:45 | astro_derived.rs:549 | P2（round4） | decA 恰 .00005 边界 + cosmo orb 1.5 |
| india | /india/chart → webindiasrv.py:387 | astro_relative.rs:348 | P1（39 键面） | jyotish 39 键全键断言 + 非 lahiri ayanamsa |
| secondary | /astroextra/progressions → astroextra.py:1790 | secondary.rs:1 | P2（时区参与） | 跨 -05:00 时区 progressedDate 进位 |
| profection | /predict/profection → perpredict.py:1995 | astro_predictive.rs:540 | P2（date 是否带 time） | 只给 date 不给 time 时的顶层 date 回显 |
| solararc | /predict/solararc → perpredict.py:2243 | astro_predictive.rs:614 | P2 | 含 45/135 度相位 + asporb=-1 默认 1 |
| planetaryarc | /predict/planetaryarc → perpredict.py:2290 | astro_predictive.rs:614 | P2 | 多 arcSource 分键 + 缺省 MOON |
| zodiacalrelease | /predict/zr → webpredictsrv.py:461 | astro_predictive.rs:802 | P2（默认值来自 BFF） | stopLevelIdx=0/3 边界 + truncated 末段 |
| chart3d | /chart3d/state → webchart3dsrv.py:52 | chart3d.rs:6 → chart3d_legacy.rs:291 | P1（eps 真黄赤待核） | helio 中心 includeMoon 缺省 false + 高纬盘 eps |

口径账：P0 = 0 条；P1 = 5 条（relocation / india / chart3d 三条实现级 + solarreturn / lunarreturn 两条结构级年表缺失）；P2 = 12 条（已逐字移植或差异已登记）。

## 3. 实跑证据（可复跑）

**A. 日期/浮点口径（跑在固定快照上，非只读推断）**
```
workdir = SNAP
PYTHONDONTWRITEBYTECODE=1 ./python/python.exe <probe_fmt.py>
sys.path[:0] = [project, project/flatlib-ctrad2, project/astropy]
Datetime(1990/01/01,12:00:00,+08:00).toCNString() -> 1990-01-01 11:59:59   # 比输入早 1 秒
Date(2026/10/02).toCNString()                  -> 2026-10-02
jsonpickle.encode(unpicklable=False) 与 json.dumps(ensure_ascii=False) 对该样本逐字节相同（无取整）
```
探针与输出留档：.artifacts/c-truth/probe_fmt.py（金标口径据此，不靠记忆）。

**B. 金标例数与结构（node 直读 gz，必须 readFileSync 取 Buffer 再 gunzipSync）**
```
node 脚本：fs.readFileSync(goldens/<kind>.json.gz) -> zlib.gunzipSync -> JSON.parse
17 个 C 类 kind 例数：astrology 25 / synastry 18 / composite 18 / analysis 31 / solarreturn 22 / lunarreturn 22
  / harmonic 34 / draconic 25 / relocation 20 / germany 28 / india 14 / secondary 29 / profection 28
  / solararc 25 / planetaryarc 31 / zodiacalrelease 42 / chart3d 32   —— 合计 444 例
39 个 kind 全量 1168 例（SUMMARY.json 与 rust/xtask/src/main.rs:186 GOLDEN_TOTAL 一致）
```

**C. 抽查断言（本轮实测值，写入即为回归基线）**
- astrology 首例 objects 32 个且 lon 单调递增 = true（排序口径 getChartObjects:301-312）。
- chart3d 首例 orbits 10 星、Sun.samples 长度 = 96（= BFF 默认，非 Python 128）。
- zodiacalrelease 首例 zr[0].sublevel 11 条且无第三层（= BFF 默认 stopLevelIdx 1）。
- germany 首例 declination.parallel[0].decA = -23.029 / decB = -22.2364 / delta = 0.7926（4 位）。
- analysis 首例 aspectDynamics.aspects[0].orb = 11.69、babylonianStars[0] = dist 19.22 / latDiff 1.84 / lonDiff 19.22（2 位）。
- secondary 首例 methods = secondary,tertiary,minor、aspectsToNatal[0] = {a:Moon,b:Asc,aspect:90,orb:0.05857094227769721}（orb 不取整）。

**D. 已知红例（不属 C 类口径，避免误判）**
docs/parity/2026-10-23-golden-expansion-execution.md 头注：阶段 2 实跑 1,114/1,168 通过、54 例红跨 16 kind，红例全为 b13-b24 新边界例，b01-b12 既有 779 例全绿。故 C 类口径结论以 b01-b12 用例为锚。

## 4. 结论与建议

1. **C 类口径风险不在浮点。** 全链路 repr 直出不取整（§0 规则 2 已实跑验证），真正的风险集中在四处：日期串（JD 反算+秒整数）、方向串（lat/lon %dd%02d）、显式 round 族（germany 4 位 / analysis 2 位，且必须银行家舍入）、**默认值来源（BFF ModuleCatalog 而非 Python）**。
2. **口径真值必须钉在 BFF 层。** zr 的 Aries/1、chart3d 的 orbitSamples=96、germany 的 required 坐标，三条实证都只有 BFF 能解释；建议把 backend/src/main/java/com/horosa/mobile/ModuleCatalog.java 的 Field 表与 rust/horosa-contract/src/lib.rs 的 *_FIELDS 做机器比对（现无此门禁，属真实缺口）。
3. **P1 五条按性价比排序**：solarreturn/lunarreturn 年表（结构缺口，会改变端点形状）> relocation 方向串（易 1e-2 级偏且金标不报）> india 39 键面（易静默漏键）> chart3d eps（真黄赤 vs 平黄赤，偏差小但系统性）。
4. 本轮只取证，未改任何生产代码、金标、测试；未 commit。配套脚本：本轮无新增脚本（证据脚本为一次性探针，留档 .artifacts/c-truth/）。
