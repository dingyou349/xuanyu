# 边界参考真值包（A 类）— 2026-10-23

> 任务 task-52。目标：为 D4b 金标扩充（779 → 1,168 例）中新增边界簇 b13–b24 导致的 54 条红例，逐条给出「legacy 参考实现到底怎么算」的真值、证据 file:line、对 Rust 的修法建议。
> 纪律：只读调研 + 对运行中的 legacy 栈发只读请求；未改 backend/ / rust/ / scripts/ 下任何文件；未 git add / git commit。
> 证据目录：.artifacts/boundary-truth/（探针脚本 + 原始 JSON）。参考工程根：Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c（下文以 REF/ 代指）。

## §0 一句话结论

legacy 的边界链是**双星历 + 两种取整**：**显示时刻**走 Swiss Ephemeris（`+0.5 秒` 后截断 = 半秒进位），**边界判定**多数引擎走 sxtwl（分钟截断），两者对 2024 立春/冬至相差 **15 秒**；bazi 判定还额外叠加**真太阳时 -1695 秒**。Rust 侧三处系统性偏差：①时刻输出用截断而非 half-up（差 1 秒）②判定用 swiss 瞬时而非 sxtwl 分钟截断（差 1 天/1 柱）③闰月自创「负月号 + 闰前缀」编码（参考是「正整数月 + leap 布尔」+ 独立 moonJdn/moonTime）。54 条红例中 52 条可由这三条解释，另 2 条是 Rust 真缺口（wangji b18 500、fendjing b18 命格空）。

## §1 节气时刻 16:27:08 出自哪一步（Q1）

### 1.1 参考结论

1. 值来自 Python 核心 `/jieqi/year`，Java 只做缓存查表，不现算。
2. **时区取自请求 zone**（不是写死 UTC+8），**无独立 ΔT 修正**（Swiss Ephemeris 内部处理，输出 = UT + 请求 zone 偏移）。
3. 秒级口径 = **先加 0.5 秒再截掉小数秒 ⇒ 四舍五入**；Rust 是纯截断，故差 1 秒。
4. 该值只影响「显示」，不参与边界判定（判定见 §2，走另一套 sxtwl 时刻）。

### 1.2 证据链（Java → Python 核心 → Rust）

- REF/astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/NongliHelper.java:661-667 —— 命中当天节气就直接回填：`res.put("jieqiTime", jieqi.get("time"))`。
- NongliHelper.java:222-234 —— `byDate` 由 `AstroHelper.getJieQiYear(params)` 的 `jieqi24[].time` 填充（:226-228）。
- NongliHelper.java:219-221 —— 上游参数是 `{zone: 请求 zone, lat: "0n00", lon: 请求 lon}`，**时区/经度都来自请求**。
- REF/astropy/astrostudy/jieqi/YearJieQi.py:142-178 `computeJieQi`：`:154 date=...join([str(year), jieqi.start])`、`:155 Datetime(date,"00:00",self.zone)`、`:156 newtm=self.approach(...)`、`:158 dtstr=jieqiconst.cnTimeRounded(newtm)`、`:163 "time": dtstr`、`:165 "jdn": newtm.jd`。
- REF/astropy/astrostudy/jieqi/YearJieQi.py:111-140 `approach`：牛顿迭代求太阳黄经到达节气度数；`:112-125` 快路径 `swe.sweObject(SUN, dt.jd, SEDEFAULT_FLAG)`，`:119 while abs(delta) > 0.0003`。
- REF/astropy/astrostudy/jieqi/jieqiconst.py:338-346 `cnTimeRounded`：`:343 sweJdnDate(tm.jd, tm.utcoffset)`；`:346 return Datetime.fromJD(tm.jd + 0.5 / 86400.0, tm.utcoffset).toCNString()`；docstring `:339-340` 自述「toCNString 直接截掉小数秒 ⇒ 交节时刻会显示早最多 1 秒」。
- 单测边界：REF/astropy/tests/test_jieqi_exact_longitude.py:81-84（16:00:31 / 16:00:30 上下界、近午夜进位）。
- Rust：rust/horosa-contract/src/nongli_calendar.rs:302-309 `nongli_record(..., rounded_jieqi_times: bool)`；`:381-387` `render_jieqi_time` = `if rounded { format_jdn_utc(jd + 0.5/86400.0, zone) } else { format_jdn(jd, zone, true) }`；`:388-405` 三分支（`:391-398` 中气恒 +0.5s；`:399-403` 前/后「节」走 `render_jieqi_time`）；调用点 `:669` 传 false、`:705` / `:716` 传 true。
- 红例实证：.artifacts/golden-expansion/verify-goldens.log:840-854 区间内 bazi / ziwei / astrology / nongli / liureng-gods 各 b13/b14，全部 `jieqiTime "2024-02-04 16:27:07" != "2024-02-04 16:27:08"`（10 例，单字段）。

### 1.3 对 Rust 修法建议

把「出生日期 = 交节日」这一支统一到 `+0.5s` 语义（即让 `:399-403` 与 `:391-398` 同口径），最省事的做法是 `render_jieqi_time` 的 else 分支改成 `format_jdn_utc(jd + 0.5/86400.0, &zone)`，随后把 `rounded_jieqi_times` 参数废掉。改完必须回归 b03（1984-02-04 立春 23:18:44，当前截断值已与金标一致 ⇒ 该例小数秒 < 0.5，进位后应不变）。

### 1.4 涉及金标 case

bazi b13/b14、ziwei b13/b14、astrology b13/b14、nongli b13/b14、liureng-gods b13/b14。

## §2 边界判定粒度矩阵（Q2）

### 2.1 决定性事实：两套星历差 15 秒

用运行时快照解释器（.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/python.exe，Python 3.11.9 自带 sxtwl）直算（探针 .artifacts/boundary-truth/probe-kinqimen.py）：

- sxtwl 立春 2024 = `sxtwl.JD2DD(getJieQiJD())` 得 16:26:53.12 ⇒ vendor 引擎按 `int(h), round(m)` 截成 **16:26:00**。
- sxtwl 冬至 2024 = 17:20:19.59 ⇒ **17:20:00**。
- 而金标显示时刻（swiss）立春 = **16:27:08**、冬至 = **17:20:34**。

⇒ 金标边界样本 b13（2024-02-04 16:26:00）与 b15（2024-12-21 17:19:00）**恰好落在 15 秒缝里**：legacy 判「已交节」，Rust 用 swiss 判「未交节」。这是 qimen / fendjing / shenyishu / taiyi / wangji / nanji / jinkou 七个 kind 的 b13 同一条根因，不是七种 bug。

### 2.2 立春矩阵（10 kind × 8 时刻，源 .artifacts/boundary-truth/grain-probe.json）

| kind | 16:26:00 → 16:28:00 是否翻转 | 金标 b13 值 | Rust 值 | 粒度根因 |
|---|---|---|---|---|
| bazi | 不翻（真太阳时后移，见 §3） | 癸卯 / 乙丑 | 癸卯 / 乙丑 | 一致，仅 jieqiTime 差 1s |
| qimen | 不翻（16:26 已判立春） | 甲辰年丙寅月… | 癸卯年乙丑月… | sxtwl 分钟截断 vs swiss |
| fendjing | 不翻（恒 甲辰/丁丑） | 甲辰 / 丁丑 | 癸卯 / 乙丑 | 日粒度 |
| shenyishu | 不翻（恒 甲辰/丙寅） | 甲辰 / 丙寅 | 癸卯 / 乙丑 | 日粒度 |
| taiyi | 不翻（恒 甲辰/丙寅） | 甲辰 / 丙寅 | 癸卯 / 乙丑 | 日粒度 |
| wangji | 不翻（恒 甲辰/丙寅） | 甲辰 / 丙寅 | 癸卯 / 乙丑 | 日粒度 |
| nanji | 不翻（恒 辰部 / 甲辰） | 辰部 / 甲辰 | 卯部 / 癸卯 | 日粒度 |
| jinkou | 不翻（恒 甲辰/丙寅/月将亥） | 月将 亥 | 月将 子 | 日粒度 |
| wuzhao | **16:26:53 → 16:27:00 翻**（大寒 → 立春） | 大寒 + 甲辰/丙寅 | 立春 + 癸卯/乙丑 | 同响应内两种粒度（见 2.4） |
| ziwei | 不翻（jieqiTime 恒 16:27:08） | 甲辰 | 甲辰 | 与本节无关，只差 §1 的 1 秒 |

### 2.3 冬至矩阵（swiss 17:20:34 / sxtwl 17:20:19；6 个时刻）

- `wuzhao.solarTerm`：17:20:30 仍「大雪」，**17:21:00 翻「冬至」** ⇒ 分钟截断的瞬时判定（金标 b15 = 大雪）。
- `qimen.selected.節氣`：17:19 → 17:21 **恒「大雪」**（金标 b15 亦为「大雪」）⇒ 该字段是**起局锚点**而非瞬时节气（推测：起局链先过置闰/拆补定元，见 REF/vendor/kinqimen/config.py:172-188 `qimen_ju_name_chaibu`）。
- `taiyi` / `bazi` / `fendjing` 干支：17:19 → 17:21 恒 丙子 ⇒ **中气不换月柱**，只有 12「节」换月，与 JIE_TERMS 集合一致。

### 2.4 源码锚点（REF/vendor/）

- `vendor/kinqimen/jieqi.py:124-163` `get_jieqi_start_date`：**日粒度**，`:133 if day.hasJieQi():` 只要当天有节气就返回该节气，判定不含时分。
- `vendor/kinqimen/jieqi.py:174-238` `get_current_jieqi_start_date`：**时刻感知版**，docstring `:177-179` 明写「节气当天但尚未到交节时刻时，真正所处的仍是上一个节气」。
- `vendor/kinqimen/jieqi.py:241-257` `jq()`：`:255 return get_current_jieqi_start_date(...)["節氣"]`。
- `vendor/kinqimen/jieqi.py:506-569` `gangzhi()`：`:539-541` 注释「月柱按精確交節時刻校正：sxtwl 的 getMonthGZ 為日級，交節當日整日已跳入新月」，`:542-551` `_t = sxtwl.JD2DD(_sd.getJieQiJD())`、`_crossing = datetime.datetime(_t.Y, _t.M, _t.D, int(_t.h), round(_t.m))`，出生时刻 < `_crossing` 才取前一日月柱（立春连带取前一年年柱）。**这就是 qimen b13 判「已立春」的机制**：比较值是 16:26:00。
- `vendor/kinqimen/jieqi.py:466-504` `gangzhi1()`：无交节时刻校正（日级）。
- 日粒度三处：`vendor/shenyishu/shenyishu.py:331 self.cdate = sxtwl.fromSolar(_cy, _cm, _cd)` + `:349 yTG = Gan[self.cdate.getYearGZ().tg] + Zhi[...]`；`vendor/kintaiyi/src/kintaiyi/config.py:437-438 cdate = sxtwl.fromSolar(...)` + `getYearGZ()`；`vendor/kinwuzhao/config.py:60 day = sxtwl.fromSolar(year, month, day)`。
- 输出拼接：`vendor/kinqimen/kinqimen.py:389` `gzd = f"{yTG}年{mTG}月{dTG}日{hTG}時"`，`:434` / `:517` `"干支": gzd` —— qimen 的 4 处干支差异全在这一条串上。

### 2.5 对 Rust 修法建议

1. qimen：边界比较改用 **sxtwl 语义**（分钟截断）。若 Rust 已内置等价节气表，直接取「分钟截断的交节时刻」；若只用 swiss，必须显式记录 sxtwl 时刻表（或对 swiss jd 先减 15s），否则 16:26:00–16:27:07 这段缝永远对不上，而 b13 正好落在这里。
2. fendjing / shenyishu / taiyi / wangji / nanji / jinkou：年柱、月柱改**日粒度**（当天有「节」即算新月/新年）。
3. wuzhao：**同一响应拆两种口径** —— `solarTerm` 用瞬时（分钟截断）、`ganzhi` 用日粒度。金标自身就是自相矛盾的（b13：solarTerm 大寒 + 干支甲辰/丙寅），必须以参考为准，不要「统一」掉。
4. bazi 与 ziwei 的判定不要动：bazi 柱已一致（§3），ziwei 只差 §1 的 1 秒。

### 2.6 涉及金标 case

qimen b13（另 b15/b17）、fendjing b13、shenyishu b13、taiyi b13、wangji b13、nanji b13、jinkou b13、wuzhao b13/b15。

## §3 bazi 年柱边界：立春时刻 + 真太阳时（Q3）

### 3.1 参考结论

边界 = **立春时刻经真太阳时校正后的墙上时刻**，既不是「立春当日 00:00」，也不是「纯瞬时」。实测翻盘点 = **16:55:23** = 16:27:08 + 1695 秒；响应里 `result.bazi.timeOffset = -1695`（秒）、`adjustJieqi = false`。

### 3.2 证据

- 探针 .artifacts/boundary-truth/bazi-flip-refine.json（同一出生地，只改 `time`）：16:54:00 → 癸卯/乙丑；**16:55:23 → 甲辰/丙寅**；16:55:30 / 16:56:00 → 甲辰/丙寅。
- 同一批响应里 `timeOffset` 恒为 -1695s（-28 分 15 秒 ≈ 经度时差 -864s + 2 月 4 日均时差 ≈ -831s），`directTime` 随出生时刻变化、`adjustJieqi=false`。
- 金标 b13（16:26）→ 癸卯/乙丑、b14（16:28）→ 甲辰/丙寅，而 Rust 柱与金标一致（D4b 日志里 bazi 只有 `jieqiTime` 一条 diff）⇒ Rust 已复刻这套校正，此处**不需要改柱**。

### 3.3 对 Rust 修法建议

保持现状，补两条回归：①断言 `timeOffset`（116.4E / 2024-02-04 ≈ -1695s，证明均时差参与了计算，只做经度差会错 15 分钟）；②把翻盘点写死成单测（16:55:22 → 癸卯，16:55:24 → 甲辰）。

### 3.4 涉及金标 case

bazi b13 / b14（当前仅 `jieqiTime` 红，柱全绿）。

## §4 闰月编码与朔时刻（Q4）

### 4.1 参考结论

1. **月号恒为正整数，闰月另用布尔 `leap` 标注**；月份字符串**不带「闰」前缀**。
2. 农历朔时刻是**独立字段**（`moonJdn` + `moonTime`），参考有值，Rust 整块缺失。
3. taiyi 最朴素：`raw.農曆.月` 直接是正数，`lunarText` 为「2023年2月1日」，不标闰。
4. ziwei「马落空亡」规则数据两侧同源，参考 b17 命中、Rust 未命中 ⇒ 差在闰月 → 命宫/空亡落宫，不是规则缺失（推测）。

### 4.2 证据

- 金标 calendar b17（2023-03-22 闰二月初一）：`result.days[21] = {"date":"2023-03-22","month":"二月","monthInt":2,"leap":true,"day":"初一"}`、`firstLeapIndex = 21`；b18（2020-05-23 闰四月初一）`firstLeapIndex = 22`、`month="四月"`、`monthInt=4`；`days[20]`（2023-03-21）`leap=false`、`jieqi="春分"`。（.artifacts/boundary-truth/grain-probe.json `leap` 段）
- 金标 bazi b17 `result.bazi.nongli` 全字段：`month="二月"`、`monthInt=2`、`leap=true`、`moonJdn=2460025.224416382`、`moonTime="01:23:09"`、`jieqi=null`、`chef="乙木用事"`、`year=癸卯`、`monthGanZi=乙卯`、`dayGanZi=己卯`、`jdn=2460025.665960648`、`solarTime="2023-03-22 11:58:59"`、`clockTime="2023-03-22 12:00:00"`。
- taiyi b17：`raw.農曆 = {年:2023, 月:2, 日:1}`、`lunarText="2023年2月1日"`；b18：`月:4`、`"2020年4月1日"`。calendar 之外，nongli / astrology b17 的 `month` 也都是「二月」。
- Java 字段定义：REF/astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/model/NongLi.java:34-35（`public String moonTime = null;` / `public double moonJdn = 0;`）、`:79-80`（从 core map 取 `moonTime` / `moonJdn`）、`:110-111`、`:141`；表驱动单测 REF/astrostudysrv/astrostudycn/src/test/java/spacex/astrostudycn/model/NongliBeijingTableTest.java:37/42/44（含 `06:59:11`）。
- Rust 当前输出（verify-goldens.log ziwei/bazi b17）：`month "闰二月"`、taiyi `lunarText "2023年-2月1日"`、`raw.農曆.月 -2`、`moonJdn 0.0`、`moonTime null` ⇒ 负月号 + 闰前缀 + 朔字段空。
- ziwei b17：金标 `patterns = ["坐贵向贵","命无正曜","马落空亡","火铃照命","巨火擎羊"]`（5 条），Rust 4 条且 `patterns[2]` 变成「火铃照命」；`conditions/0` 期望 `op="sameAnyOf"`、`star="天马"`，Rust 给 `inOpp`。规则数据两侧同文：REF/astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/ziweige.json:323-325 与 rust/astrostudycn/data/ziweige.json:792-795（断语「天马逢旬空截空，马落空亡…」）；Rust 规则引擎 rust/astrostudycn/src/ziwei_patterns.rs:286 注释已记命中次序「铃贪格@20、马落空亡@32、日月藏辉@49」。

### 4.3 对 Rust 修法建议

1. `month` 一律改成不带前缀的正月名，闰月只通过 `leap: true` + `monthInt` 表达；taiyi 的 `raw.農曆.月` 与 `lunarText` 去掉负号（不要自创 -2 / -4）。
2. 补 `moonJdn`（朔的儒略日）与 `moonTime`（朔的 `HH:MM:SS`，同 §1 的 half-up 口径）—— 这是 bazi / ziwei / astrology / liureng-gods / nongli 五个 kind 在 b17 上 `moonJdn` / `moonTime` 差异的根因。
3. ziwei：先修闰月 → 命宫/身宫定位，再看「马落空亡」是否自然命中；条件表达式需要 `sameAnyOf`（天马 × 旬空/截空 的同宫或对照语义），`inOpp` 是错的算子。

### 4.4 涉及金标 case

calendar b17/b18、bazi b17、ziwei b17、astrology b17、liureng-gods b17、nongli b17、taiyi b17/b18、wuzhao b17、ziwei b13–b18（moon 字段）。

## §5 整点进位：secondary 与 zodiacalrelease（Q5）

### 5.1 参考结论

1. **secondary `progressedDate`** 的秒级同样是 half-up（与 §1 同一函数族），Rust 截断 ⇒ `16:54:59` vs `16:55:00`。
2. **zodiacalrelease `zr[].date`** 按**整数日截断**生成，且**跨日不单调** —— 更早的出生时刻可得到更晚的日期；Rust 取整方向相反 ⇒ 差 1 天。

### 5.2 证据（.artifacts/boundary-truth/grain-probe.json `rounding` 段）

- secondary（金标 b20 的 params，只改 time）：2025-01-01 00:00:00 → `methods[2].progressedDate.datetime = "2025-02-21 16:55:00"`（等于金标值）；同日 23:59:00 → `2025-02-22 14:57:39`、23:59:30 → `14:58:07`、23:59:59 → `14:58:33`（随输入秒连续变化）⇒ 差异纯属秒级舍入方向，不是算法差。
- zodiacalrelease：23:59:00 / 23:59:30 / 23:59:59 → `zr[0].date = 2025-01-01`、sublevel `["2025-01-01","2026-03-27","2026-11-22"]`；**00:00:00 → `zr[0].date = 2024-12-31`**、sublevel `["2024-12-31","2026-03-26","2026-11-21"]` ⇒ 整数日截断对齐基准点翻转、非单调。
- 金标 diff：secondary b20 `methods/2/progressedDate/datetime "2025-02-21 16:54:59" != "2025-02-21 16:55:00"`；zodiacalrelease b20 `zr/0/date "2025-01-01" != "2024-12-31"`、`sublevel/1 "2026-03-27" != "2026-03-26"`、`sublevel/2 "2026-11-22" != "2026-11-21"`。

### 5.3 对 Rust 修法建议

1. 抽 `format_datetime_half_up(jd, zone)` 供所有 `YYYY-MM-DD HH:MM:SS` 输出使用（`jieqiTime`、`progressedDate.datetime`、`moonTime` 一次性统一）。
2. ZR 日期改成**整数日截断**（对 jdn 取 trunc 而非 round），并额外补一对样本（2024-12-31 23:59:59 / 2025-01-01 00:00:00）把「非单调」钉进金标 —— 现在金标只有 00:00:00 一侧，暴露不了方向错误。

### 5.4 涉及金标 case

secondary b20、zodiacalrelease b20。

## §6 可复跑取证命令（Q6）

### 6.1 环境

- Python：`C:\Users\mi\AppData\Local\Programs\Python\Python311\python.exe -X utf8`（含 sxtwl 的解释器在运行时快照内）。
- **必须用 PowerShell 7**：Windows PowerShell 5.1 会在 scripts/start-local.ps1:78 与 :82 的 `?.`（空条件运算符）报 ParserError。

### 6.2 起栈 / 验活 / 停栈

```powershell
# 1) 起 legacy 栈（core-python 19089 + core-java 19099 + api 8088 + web 5173）
& ./scripts/start-local.ps1 -SkipBuild -SkipCoreVerification
# 期望尾部：Independent core ready on private loopback ports 19089 / 19099

# 2) 验活（coreConfigured 必须为 true）
(Invoke-WebRequest http://127.0.0.1:8088/api/v1/health -UseBasicParsing).Content

# 3) 收尾停栈（必须执行，再复查端口）
& ./scripts/stop-local.ps1
```

### 6.3 只重放边界簇（不动 rust/server-rs/tests/goldens/）

```powershell
python -X utf8 .artifacts/boundary-truth/probe-grain.py        # 10 kind 立春/冬至矩阵 + 闰月 + 取整，写 grain-probe.json
python -X utf8 .artifacts/boundary-truth/probe-grain-retry.py  # 429 补跑并合并写回
python -X utf8 .artifacts/boundary-truth/probe-bazi-flip2.py   # bazi 真太阳时翻盘点（16:55:23）
python -X utf8 .artifacts/boundary-truth/probe-kinqimen.py     # sxtwl 交节时刻 + vendor gangzhi() 语义

# 若需要「重录一份带 b13–b21 的 kind 金标」，用既有包装器（OUT 可重定向，仓库脚本零改动）
python -X utf8 .artifacts/golden-expansion/record.py .artifacts/golden-expansion/passN qimen,ziwei 1.05
```

**限流警告**：BFF 对 `/api/v1/charts/calculate` 有 429 限流（实测 80 连发里 20 条 429、冬至段 30 条全 429）。脚本必须 pace 1.05s 且带 429 重试（scripts/generate-bff-goldens.py:178-195 已内建 30 次 × 5s）；我的探针第一版没 pace 被限流，才有了 `probe-grain-retry.py`。

## §7 证据清单与诚实边界

| 脚本（.artifacts/boundary-truth/） | 作用 | 产物 |
|---|---|---|
| read-verify-log.py | 从 verify-goldens.log 抽 16 kind 逐条 diff | 控制台 |
| extract-goldens.py / extract2.py / extract3.py | 抽金标 b13–b21 关键字段（四柱/闰月/农历/patterns） | 控制台 |
| probe-kinqimen.py | 用运行时快照解释器直调 sxtwl + REF/vendor/kinqimen | 控制台 JSON |
| probe-grain.py + probe-grain-retry.py | 10 kind × 8 时刻立春矩阵、冬至矩阵、闰月、取整 | grain-probe.json |
| probe-bazi-flip.py / probe-bazi-flip2.py | bazi 真太阳时与翻盘点 | grain-probe.json / bazi-flip-refine.json |
| diff-core-vs-ref.py | 运行时快照 vendor 与参考工程 vendor 的一致性核对 | 控制台 |

诚实边界：

1. 上述结论都是**对运行中 legacy 栈的只读重放**（POST /api/v1/charts/calculate），源码引文用于解释现象；对外行为以 8088 实测为准。
2. 运行时快照的 vendor 与参考工程 vendor **逐字节不同但内容一致**（仅行尾差异）：diff-core-vs-ref.py 对 kinqimen/jieqi.py、kinqimen/config.py、kinqimen/kinqimen.py、kintaiyi、kinwangji、kinjinkou、kinwuzhao 均输出 `diff hunks: 0`。
3. 标「推测」两处：①qimen `節氣` 为起局锚点；②ziwei「马落空亡」缺失源于闰月 → 命宫定位。二者未逐行复现，修 Rust 时应按金标反推确认。
4. 429 限流下未做 39 kind 全扫，只覆盖与 54 条红例相关的 kind；calendar b21（南半球高纬，1 例）签名被 bff_goldens.rs 的 MAX_REPORTED_DIFFS 截断，未列入本节。
