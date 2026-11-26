# ziwei 移植台账（Spring BFF `/ziwei/birth` → Java horosa-core）

金标：`rust/server-rs/tests/goldens/ziwei.json.gz`（12 例）。`result = {patterns, chart}`。

## 参考源（Java spike 源码，非反编译）

`.data/pc-core-build-spike/source/astrostudycn/src/main/java/spacex/astrostudycn/`：

| 文件 | 行数 | 作用 |
|---|---|---|
| `controller/ZiWeiController.java` | 177 | `/birth` → `chart = new ZiWeiChart(ad,gender,dtstr,zone,lon,lat,after23NewDay,sihua,timeAlg,false,lateZi)`；`res={chart, patterns: ZiWeiPattern.detect(chart)}` |
| `model/ZiWeiPattern.java` | 319 | 格局引擎：读 `helper/ziweige.json`（RULES dict，键=格局名），逐规则 eval conditions (AND/OR)。条件原语：`and/or/inMing/inTrine/inTrineAny/same/sameAnyOf/mingZhi/inZhi/sandwichMing/sandwichStarMix/bright/mingNoMainStar/huaMing/huaTrineAll/huaWithStar`（还有 ~119 行未读：hua* 变体 + Ctx 构造）。输出每条：`{name,category,duanyi,source_ref,broken,logic,conditions,breakers}`（conditions/breakers 原样回传规则定义）。 |
| `helper/ZWRulesHelper.java` | 34 | `/ziwei/rules`（ziweige.json + zwrulesihua.json，与 detect 无关） |
| `helper/ZiWeiHelper.java` | 373 | `SiHua[]`、`GanSihuaStars`、`getStarLight(star,zhi)` 等表 |

规则数据：`helper/ziweige.json`（同仓 `.data/.../helper/ziweige.json`，也在前端 spike `.data/pc-build-spike/src/components/ziwei/data/tables/ziweige.json`）。

## detect() 语义（已读 200/319 行）

- `Ctx`: `life = c.lifeHouseIndex`；`trine` = 命三方四正 `{命,命-4(财帛),命+4(官禄),命+6(迁移)}`（与 ZWHouseSangHe 同偏移）；`idx(star)` = 星所在宫索引（chart.houses[i].stars*）；`zhiOf(i)` = 宫位地支；`huaHouse(h)` = 生年四化星宫（`GanSihuaStars[yearGan]`，序 禄权科忌，`HUA_IDX`）。
- `sandwich(a,b,c)`：a±1 夹；b01 例未含。`bright`：`ZiWeiHelper.getStarLight(star, zhi)`（庙旺表）∈ levels。
- `sandwichStarMix`：`{target,star,hua}` → (star 在 target-1 且 hua宫 在 target+1) 或反。
- 全 op 集（已读毕）：and/or, inMing, inTrine, inTrineAny(atLeast), same, sameAnyOf, mingZhi, inZhi, sandwichMing, sandwichStarMix, bright, mingNoMainStar, huaMing, huaTrineAll, huaWithStar, breakBy, inOpp, sandwichHua, noneInTrine, notInMing。
- `Ctx`: `life=c.lifeHouseIndex`; `trine={life, (life-4+12)%12, (life+4)%12, (life+6)%12}`; `idx(star)=c.starsHouseIndex[star]`(缺失→-1); `zhiOf(i)=c.houses[i].ganzi.substring(1)`(宫干支的支); `yearGan=c.yearGan`; `huaHouse(h)`: 先 `c.mySihua[yearGan]` 自定义四化找 h==value 的 key→idx，否则 `ZiWeiHelper.GanSihuaStars[yearGan][HUA_IDX[h]]`（禄0权1科2忌3）→idx；`sandwich(c,a,b)`=a,b 恰在 c±1 两邻（可互换）。
- `breakBy`: life 或 (life+6)%12 含 stars 任一；`inOpp`: (life+6)%12 含 stars 任一；`sandwichHua`: hua宫在 life±1；`noneInTrine`: stars 全部 idx 不在 trine（idx=-1 也「不在」）；`notInMing`: idx != life；`huaWithStar`: idx(star)==huaHouse(hua)；`bright`: getStarLight(star,zhiOf(i)) ∈ levels。

## chart 差异（bff-golden-report 实测）

Rust 现有 `horosa_lib` ziwei 已产出 `chart`，缺 `result.patterns` 全数组 + `chart.nongli` 多个字段：

- `nongli.birth`：`"1990-01-01 12:00:00"` → 须为真太阳时 `"11:42:14"`（ZiWeiChart 内部用 useTimeAlg=RealSun 重算 nongli.birth）。`timeAlg` 缺省 0 → `parsedTimeAlg=RealSun`（DirectTime 恒被改写）。经度 116.4 + 均时差 → -17m46s。
- `nongli` 缺：`yearJieqi`（"己巳"）、`monthGanZi`（"丙子"）、`dayGanZi`（"丙寅"）、`yearNaying`/`yearNayingElement`（"大林木"/"木"）、`jieqiYearNaying`(+Element)、`dayOfWeek`、`jdn`、`jieqi`、`jieqiTime`、`jieqiJdn`、`moonTime`、`moonJdn`、`date`、`chef`、`jiedelta`、`jieord`、`qimengYearGua`。
  - 多数与 taiyi 已落地的 `compute_ui_calendar`/`bazi_lunar` 输出口径同源（jieqi/jiedelta/jdn）；`yearJieqi` = 立春年柱、`monthGanZi`/`dayGanZi` 节气月/日柱、`yearNaying` = 年柱纳音、`qimengYearGua` = 起蒙年卦 —— 对照 ZiWeiChart/nongli 构造（ZiWeiChart.java 在 spike 里，未读）逐个落地。
- 23:30 时柱（晚子）已在 bazi_lunar 支持（after23NewDay/lateZiHourUseNextDay 参数透传）。

## chart / nongli 源（ZiWeiChart.java，585 行，model/）

- `nongli = NongliHelper.getNongLi(ad, birth, zone, lon, after23NewDay, false, lateZiHourUseNextDay)` —— 第5参数 directTime=false（useTimeAlg 仅影响 birth 真太阳时重算：controller 里 timeAlg!=1→RealSun；resolveNongli 恒传 directTime=false 走真太阳农历）。
- `yearGan=nongli.year[0]`, `yearZi=nongli.year[1]`, `timeZi=nongli.time[1]`; `bazi = bz.getNongli()`。
- nongli 字段清单（golden）：birth(真太阳时), year(干支), yearJieqi(立春干支), month(农历月名), day(日名), dayInt, monthInt, time(时干支), leap, monthGanZi(节气月柱), dayGanZi(日柱), yearNaying(+Element), jieqiYearNaying(+Element), ad, dayOfWeek, jdn, jieqi, jieqiTime, jieqiJdn, moonTime, moonJdn, date, chef, jiedelta, jieord, qimengYearGua。
- `NongliHelper` 在 `spacex.astrostudy.helper`（非 astrostudycn）—— spike 树内找，读 getNongLi 的字段组装。

## 待办顺序

1. 读 `NongliHelper`（astrostudy 包）→ nongli 全字段构造口径；对照 `bazi_lunar`/`compute_ui_calendar` 输出逐项映射（birth 真太阳时已有 `apparent` 路径）。
2. 读 `ZiWeiChart.java` 其余（houses/starsHouseIndex/ganzi/mySihua/GanSihuaStars/getStarLight）。
3. `ziweige.json` + `ZiWeiHelper` 表 → 生成嵌入（机械）。
4. `contract/ziwei.rs`：chart = 现有引擎结果 + nongli 增补 + patterns = detect 全 port。
5. 验收 ziwei 12/12 → MIGRATED。

## taiyi 已落地可复用件

- `horosa_lib::bazi_lunar::compute_ui_calendar({date,time,zone:"+08:00",timeAlg:1,after23NewDay:1,lateZiHourUseNextDay:1})` —— 钟表时历法（timeAlg:1 旁路真太阳时）；`timeAlg` 不传/0 → 真太阳时（ziwei 要的正是 RealSun：nongli.birth=真太阳时）。
- `contract::calculate_legacy_at(v, today)` / `server-rs::calculate_at(body, today)` —— today 注入链。
- `kintaiyi::TaiyiCtx`/`normalize_result` —— 仅 taiyi 用，勿混。

## 续：ziweige.json / NongliHelper 细节

- `ziweige.json`：51 条规则，shape `{category, source_ref, duanyi, logic("AND"|"OR"), conditions:[...], breakers?:[...]}`。机械嵌入（勿手写）；输出每条 `{name,category,duanyi,source_ref,broken,logic,conditions,breakers}`。
- `ZiWeiHelper.java`：`GanSihuaStars`（static init :60-146，`{干:[禄星,权星,科星,忌星]}`）、`getStarLight(star,zi)`（:327 庙旺表）、`SiHua[]`、`getDouJun` —— 移植时须机械提取。
- `NongliHelper.getNongLi` 关键行（:466-537）：
  - `birth`=realBirth（真太阳时）, `jdn`=DateTimeUtility.getDateNum(realBirth, zone)
  - `monthInt`=NongliMonth.get(month名)
  - `yearJieqi`：jiem=jieord/2+1；立春前→JiaZi[JiaZiIndex[year]-1]，否则看 jiem==1 时 year==yearJieqi 判定（:474-485 需细读）
  - `monthGanZi`=BaZiHelper.getMonthGanziStr(yearJieqi, m)（节气月柱，五虎遁）
  - `dayGanZi`=BaZiHelper.getDayGanziStr(ad, realBirth, zone, after23H, after23NewDay)
  - `time`=BaZiHelper.getTimeGanziStr(dayGanZi, realBirth, after23NewDay, lateZiHourUseNextDay)
  - `yearNaying`=StemBranch.getNaYing(year), `yearNayingElement`=getNaYingElement
  - `jieqiYearNaying`(同上, 对 yearJieqi)
  - `qimengYearGua`=QiMengHelper.getGua(年份y，year==yearJieqi 时另算 :517-522)
- 需读：BaZiHelper.getMonthGanziStr/getDayGanziStr/getTimeGanziStr、StemBranch.getNaYing(+Element)+JiaZi/JiaZiIndex、QiMengHelper.getGua、ZiWeiChart.java:230-585（houses/starsHouseIndex/mySihua）、DateTimeUtility.getDateNum、NongliMonth。
- `chart` 现状：现有 Rust ziwei_engine 输出已匹配 golden chart（除 nongli 子对象）——diff 仅 `/result/patterns` 缺失 + `chart/nongli/*` 字段（+birth 真太阳时）。故 contract = 现引擎 chart + nongli 增补 + patterns。

## 续2：NongliHelper / ZiWeiChart 其余关键口径

- `getNongLi(orgad,birth,zone,lon,after23NewDay,directTime,lateZi)`（:440-450）：`realBirth=birth`；**directTime=false** 时 `timeOffset=RealSunTimeOffset.getOffsetByDate(birth,zone,lon)` → `realdate=JdnHelper.addOffset(birth,zone,offsetjdn)` → realBirth=真太阳时。controller 传 `useTimeAlg`（非 DirectTime 恒 RealSun → 但 resolveNongli 里 `directTime` 恒 false → 一律走真太阳农历）。`nonglimap = getNongli(ad, realBirth, zone, lon, ctx, persistCache)`（内部分支查朔日表）→ `new NongLi(nonglimap)`（:76-83 读 jieqi/jieqiTime/jieqiJdn/jieord/moonTime/moonJdn/date/jiedelta/chef 等 map 键）→ 后填 birth/jdn/monthInt/yearJieqi/monthGanZi/dayGanZi/time/naying×4/qimengYearGua。
- `NongliMonth` 表在 `ZiWeiHelper` static（正月..腊月→1..12）。
- 表资源（classpath JSON，机械复制即可）：`ziweige.json`(51 格局规则), `ziweisihua.json`(gan→四化星序+hua名), starlight 表（initStarlight 读文件，查 `StarLight` 初始化处的文件名——StarLight.get(star).get(zi)），其余 ziwei*.json 与 chart 相关。
- `chart` 对象 = ZiWeiChart.toMap/序列化（fields: nongli,houses,lifeHouseIndex,bodyHouseIndex,wuxingJu,wuxingJuText,ziweiIndex,gender,yearGan,yearZi,yearPolar,timeZi,lifeMaster,bodyMaster,zidou,doujun,starsHouseIndex,birth,zone,lon,lat,ad,timeAlg,bazi）。
- `mySihua`：params.sihua 可选（BFF 不传 → null → huaHouse 走全局 GanSihuaStars）。
- `ad`：date 以 "-" 开头→-1；else options.ad（缺省 1）。
- `zidou`=`ZiWeiHelper.getDouJun(nongli.month, timeZi)`；`doujun` 表在 ziweidoujun.json。

## 实现建议

`contract/ziwei.rs`：
1. `compute_ui_calendar({date,time,zone,lat/lon?...})` 取 `apparent` 真太阳时间 → `nongli.birth`（RealSun）+ `pillars.*` + `jieqi`/`daysAfterJie`。
2. `yearJieqi/monthGanZi/dayGanZi`：build_taiyi_nongli 已出 `yearJieqi`（立春年柱）`monthGanZi`（节气月）`dayGanZi` —— 但 Java 用 realBirth（真太阳）求日柱；钟表/真太阳同一天时同结果，边界例（23:30 等）须用真太阳时日期再过一遍 bazi_calendar。
3. `yearNaying*`：nayin 表（kintaiyi tables 有 nayin_wuxing 元素表；纳音名表需另取——ziwei_engine.rs `get_nayin_element` 已有 element，名表找 horosa_lib 现有或从 StemBranch.getNaYing 表机械生成）。
4. `dayOfWeek/jdn/jieqi*/moon*/jiedelta/jieord/chef`：`compute_ui_calendar` 的 nongli/jieQiTable/prevJieQi/jd 字段基本同源；`jieord` = 当前节气在 24 序中的 index；`qimengYearGua` = QiMengHelper.getGua(年) —— 读 astrostudy/helper/QiMengHelper.java 取表。
5. `patterns`：ziweige.json embed + detect() 全 op port（见上节语义全表）；输入 = chart.starsHouseIndex + houses[].ganzi + lifeHouseIndex + yearGan + mySihua(null)。

## 续3：nongli map 装配（NongliHelper.getNongli :546-700，已读毕）

- `jdn` = `DateTimeUtility.getDateNum(birth, zone)`（realBirth 真太阳时刻的 JDN；b01 2447892.654 = 11:42:14 +08 ✓）
- `dayOfWeek` = `DateTimeUtility.getDayOfWeek(birthjdn)` —— 需读 getDayOfWeek 实现（golden b03=0，realBirth=1984-02-04 Sat；疑似对 rolled/其他口径，待验证）
- `date` = realBirth 的日期段（birth.split(' ')[0]，ad<0 加负号）
- `year`(农历年干支)/`month`(名)/`leap`/`day`/`dayInt` = 朔日表查月：`delta = dateNum - 月朔Jdn`，`dayInt = int(delta+0.5)+1`（dayInt<0 → 上月名映射 monthMap[(n+10)%12]）
- `moonTime`/`moonJdn` 仅当 firstDt==date（出生日即朔日）否则缺省 null/0 —— golden 全 null ✓
- `jieqi`/`jieqiTime`/`jieqiJdn` 仅当 date 恰为节气日（jieqiYearData.byDate[date]），其余 null/0 —— golden 仅 b03(立春)/夏至例非 null
- `monthjie = getMonthJie(yearStr,zone,ad,lon,birthjdn)` → `jiejdn/jiestr/jieord`；`deltadays=int(birthjdn-jiejdn)`；`jiedelta="{jiestr}后第{deltadays+1}天"`；`jieord=monthjie.ord`（0..23，立春=0? golden b03 jieord=0 → ord 以立春为0）
- `chef` = `"{gan}{elem}用事"`：jieqiChefMap[jiestr] = Tuple<(干,天数)>[]，按 deltadays 累计天数取干 → StemBranch.StemFiveElemMap[gan]
- `yearJieqi`：jiem=jieord/2+1（jieord 立春=0 → jiem=1）；`yearJieqi = JiaZi[(JiaZiIndex[year]+jiem-1)%60]`?? —— :470-485 实际：jiem==1 时 idx=org（同柱）；应读 :466-490 详段后定（golden: 1912-02-12 year=辛亥 yearJieqi=壬子 —— 立春前 → 次柱；1990 yearJieqi==year）
- `qimengYearGua`：golden 全 null —— yearGua 表无该年即 null，无需实现查表（xlsx 表是 ±万年级序号年，普通年命中不了）

## 仍需小读（实现时对照）

- `DateTimeUtility.getDateNum/getDayOfWeek`（boundless，:639/:771 附近）
- `NongliHelper` :466-495（yearJieqi jiem 逻辑 + qimengYearGua 细节）、`getMonthJie`、`jieqiChefMap`/`JieqiYearData`/`getJieqiYearData`（节气 byDate 表构造 —— horosa_lib 已有等价的 prev/next jieqi + jieQiTable）
- `RealSunTimeOffset.getOffsetByDate` + `JdnHelper.addOffset` —— 对照 horosa_lib apparent_parts（经度+均时差秒修正；b01 11:42:14 已吻合大概率同口径）

## 已备数据文件

- `rust/horosa-engine/data/ziwei/{ziweige,ziweisihua,ziweistarlight,qimeng_yeargua}.json`（机械拷贝/提取）
- 纳音表：Java `StemBranch.JiaZiNaYing[60]`/`JiaZiNaYingElement[60]` —— 按 jiazi idx 查名/元素（已实现于 ziwei_engine.get_nayin_element 的 element；名表从数组机械生成）

## 续4：yearJieqi/monthGanZi 精确逻辑（NongliHelper.java:466-492 已读毕）

```
m = NongliMonth[month名]; jiem = jieord/2 + 1   # jieord: 立春=0…大雪=22（golden 验证）
yearJieqi 默认 = year（map 里的 yearJieqi 先取 year，后被覆盖）
if jiem != monthInt:
    if m==12 and jiem==1: m=1; yearJieqi = JiaZi[(JiaZiIndex[year]+1)%60]   # 腊月+立春月 → 次年柱（1912 辛亥→壬子 ✓）
    elif jiem < monthInt: m -= 1
    if jiem==12:
        if m != 11: m=12; yearJieqi = JiaZi[(idx-1+60)%60]
    elif jiem > monthInt: m = jiem
monthGanZi = BaZiHelper.getMonthGanziStr(yearJieqi, m)   # 节气月柱（五虎遁：年干→正月起 丙寅/戊寅/庚寅/壬寅/甲寅，对 m 顺推）
dayGanZi = BaZiHelper.getDayGanziStr(ad, realBirth, zone, isAfter23Hour(realBirth), after23NewDay)
time = BaZiHelper.getTimeGanziStr(dayGanZi, realBirth, after23NewDay, lateZiHourUseNextDay)
qimengYearGua = getGua(y); if mon<=2 and monthInt!=1 and year==yearJieqi: y-=1→getGua(y)  # golden 全 null
```

- `getDayOfWeek(jdn)`：DateTimeUtility:804 `double n = jdn + 2;`（续读 1 行即全 —— 大概率 `(int)n % 7`；golden b03 realBirth=1984-02-04 Sat → 0，照原样 port 后 golden 验）
- `jdn`/`dayOfWeek`/`date`/`jieqi`（节气日）/`moonTime`（朔日）均基于 **realBirth**；`birth` 显示串 = realBirth。
- jiedelta/jieord/chef：`monthjie=getMonthJie(birthjdn 所在节)`；`deltadays=int(birthjdn-jiejdn)`；`jiedelta="{jie}后第{deltadays+1}天"`；`chef="{gan}{elem}用事"`（jieqiChefMap[jie] 分段天数取干 —— 表在 NongliHelper 静态初始化，读 `jieqiChefMap` 定义处）。
- **golden 提示**：b05 `date`="2000-02-28"（请求 02-29）→ realBirth 日期段；b12 `date`="1955-12-23"（请求 12-22）→ 同口径（real-sun 可跨日界）。
- `moonTime/moonJdn/jieqi*/qimengYearGua`：golden 中全为 null/0（除节气日的 jieqi/jieqiTime/jieqiJdn）。
- `dayOfWeek`：以 jdn 算（非 civil weekday —— 会随 real-sun 偏移）。

## 实现路线（下次直接写码）

`contract/ziwei.rs`：
1. `compute_ui_calendar({date,time,zone,lon/gpsLon,lat/gpsLat,timeAlg:0（真太阳）,after23NewDay:1,lateZiHourUseNextDay:1})` → `solar`(=apparent) 给 `birth`/jdn；其 `pillars` 已是 real-sun+after23+lateZi 口径 → `dayGanZi`/`time`/`yearJieqi`（立春年柱= `pillars.year`?——注意 pillars.year 是立春界年柱即 yearJieqi；nongli.year=农历年柱= `nongli.yearGZByLunar`）。
2. 月/日/朔：`nongli`（lunar month/dayInt/leap）直接取 cal["nongli"]；但 Java 用朔日表 delta+0.5 取日 —— cal 的 nongli.monthNum/dayNum 同口径（此前 bazi 契约已验）。
3. `jieord`：cal["prevJieQi"].index? —— horosa_lib Term.index 序号与 Java jieord（立春=0）映射：`jieord = (index - 28) mod 24`（见 Term::name: 25=冬至 28=立春 → index-28 → 立春0；春分 index30→ord2 —— 对照 golden b02 jieord=6=立夏? 立夏应是 index34→6 ✓）。
4. `chef`：jieqiChefMap 表（NongliHelper 静态块，`jieqiChefMap.put(节气名, Tuple[]{...})`）→ 读定义处机械提取。
5. `monthGanZi`：五虎遁 —— `getMonthGanziStr(yearJieqi, m)`：年干→正月柱锚（甲己→丙寅…）+ (m-1) 顺推（对照现有 `find_lunar_month` 逻辑；与 kintaiyi 同公式可复用）。
6. `patterns`：ziweige.json + detect()（语义已全录）。
