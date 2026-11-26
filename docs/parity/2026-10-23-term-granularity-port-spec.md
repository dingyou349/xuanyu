# C2 节气边界粒度：逐字移植规格（term-granularity-port-spec）

状态：**规格完成，未改代码**（task-62 产物 1）。日期 2026-10-23。相关：docs/parity/2026-10-23-jieqi-exact-port-spec.md（A 类 jieqiTime 秒级）、docs/parity/2026-10-23-leap-month-port-spec.md（C3 闰月）。

本规格回答一个问题：参考实现（legacy）在「节气交界」上到底用哪种粒度判过界，以及 Rust 要逐字复刻到哪一步。全部结论来自 2026-10-23 对运行中的 legacy 栈（8088）做的 12 kind × 11 时刻实测 + 参考源码只读核对，产物：`.artifacts/parity/term-index.json`、`.artifacts/parity/term-matrix.json`、`.artifacts/parity/term-raw/*.json`。

## 0. 结论（先看这几条）

1. **「旧核心一律按日粒度判节气」是错的**（这句是 `rust/horosa-contract/src/shusuan_kinastro.rs:41-49` 的既有结论）。实测同一天 11 个时刻，`taiyi` 的年柱/月柱在 **16:26:00** 翻、`qimen` 的年月干支与「刻家節氣」在 **16:26:00** 翻、`wangji` 的 `solarTerm` 在 **16:26:00** 翻、`wuzhao` 的 `solarTerm` 在 **16:27:00** 翻。这三/四个 kind 是**时刻级（分钟桶）**，不是日级。
2. 真正日粒度的是「年柱/月柱」这类**柱**：`fendjing`、`shenyishu`、`nanji`、`jinkou`、`wangji.raw.干支`、`wuzhao.ganzhi` 在 00:00:30 就已经是新柱 —— 11 个时刻全等，零翻盘。**柱按日、节气名按分钟桶，可以同时出现在同一个 kind 的同一个响应里**（`wangji` 就是样板：`raw.干支` 日级、`solarTerm` 分钟级）。
3. 判据不是「instant ≤ t」，而是**两侧都截到分钟再比较**：`floor_minute(term_instant_local) <= floor_minute(t)`。铁证是 `wuzhao`：Swiss 立春 2024 = 16:27:08，而 16:27:00 的请求已经判成立春（16:26:53 仍是大寒）⇒ 若按 instant 比较，16:27:00 应仍是大寒。
4. 分钟桶取的是**各家引擎自己的交节时刻**，两套星历差 15 秒，恰好落在分钟边界两侧：sxtwl 立春 2024 = 16:26:53.12 → 桶 16:26；Swiss/pyephem = 16:27:08 → 桶 16:27。所以 `taiyi/qimen/wangji` 翻在 16:26，`wuzhao` 翻在 16:27。**这不是两种规则，是同一个规则 + 两个 instant 源**。
5. 时区**不参与**边界判定：同一 16:26:00 把 `zone` 换成 +10:00 / -05:00 / +00:00，`taiyi` 年柱恒为甲辰。参考侧把请求的 `date`/`time` 当作「已换算好的本地民用时间」直接喂引擎，instant 也在同一本地时区里算。Rust 不必做 UTC 归算，但**必须用请求 zone 出 instant**（见 §4 W4 的 wuzhao 反例）。

## 1. 直接证据：逐 kind 翻盘矩阵（真实实测）

模板 = 金标 case `b13`（2024-02-04，立春 16:27:08），只改 `params.time`；11 个时刻 = 00:00:30 / 06:00:00 / 12:00:00 / 16:00:00 / 16:25:00 / 16:26:00 / 16:26:53 / 16:27:00 / 16:27:08 / 16:28:00 / 23:59:00。复跑：`python scripts/parity/probe-term-granularity.py --collect` 然后 `python scripts/parity/term-matrix.py`。

| kind | 判据字段 | 首次翻盘 | 翻盘前 → 翻盘后 | 粒度结论 |
| --- | --- | --- | --- | --- |
| qimen | `result.selected.干支`（年+月部分） | 16:26:00 | 癸卯年乙丑月 → 甲辰年丙寅月 | 分钟桶（sxtwl 16:26:53→16:26） |
| qimen | `result.selected.節氣` | — | 11 时刻恒「立春」 | 日级 |
| qimen | `result.allRaw.刻家奇門.節氣` | 16:26:00 | 大寒 → 立春 | 分钟桶 |
| fendjing | `result.pillars[0].ganzhi`（年柱） | — | 恒「甲辰」 | 日级 |
| fendjing | `result.pillars[1].ganzhi`（月柱） | — | 恒「丁丑」 | 日级（且年干已换、月支未换，见 §2.4） |
| fendjing | `result.fendjing.yearStem` | — | 恒「甲」 | 日级 |
| shenyishu | `result.shenyishu.pillars[0].ganzhi` | — | 恒「甲辰」 | 日级 |
| shenyishu | `result.shenyishu.pillars[1].ganzhi` | — | 恒「丙寅」 | 日级 |
| taiyi | `result.ganzhi.year` | 16:26:00 | 癸卯 → 甲辰 | 分钟桶 |
| taiyi | `result.ganzhi.month` | 16:26:00 | 乙丑 → 丙寅 | 分钟桶 |
| wangji | `result.raw.干支[0]`（年柱） | — | 恒「甲辰」 | 日级 |
| wangji | `result.raw.干支[1]`（月柱） | — | 恒「丙寅」 | 日级 |
| wangji | `result.solarTerm` | 16:26:00 | 大寒 → 立春 | 分钟桶 |
| nanji | `result.nanji.palaceSection` | — | 恒「辰部」 | 日级 |
| nanji | `result.nanji.fourPillars.year` | — | 恒「甲辰」 | 日级 |
| jinkou | `result.ganzhi.year` / `.month` | — | 恒「甲辰」/「丙寅」 | 日级 |
| jinkou | `result.yuejiang` | — | 恒「亥」 | 日级 |
| wuzhao | `result.solarTerm` | 16:27:00 | 大寒 → 立春 | 分钟桶（Swiss 16:27:08→16:27） |
| wuzhao | `result.ganzhi.year` | — | 恒「甲辰」 | 日级 |
| bazi | `result.bazi.fourColumns.年柱/月柱` | （粗采样夹在 16:28 与 23:59 之间） | 癸卯/乙丑 → 甲辰/丙寅 | **真太阳时**：细采样实测 16:55:23 翻（= 16:27:08 + timeOffset(-1695s)） |
| bazi / ziwei / liureng-gods / nongli | `nongli.jieqiTime` | 00:00:30→null，06:00 起=「2024-02-04 16:27:08」 | null → 该值 | 命中判据的输入是**真太阳时校正后的日期**（见 §2.6） |

补充实测（同一批产物）：冬至 2024-12-21（Swiss 17:20:34）在 `wuzhao` 上翻在 **17:21:00**（17:20:30 仍是大雪）⇒ 与「分钟桶内 > instant 也算已过」一致。

## 2. 参考侧逐步溯源（每个 kind 的判据在哪一行）

### 2.1 qimen / taiyi / wangji.solarTerm：sxtwl 交节时刻 → 分钟截断
- `vendor/kinqimen/jieqi.py:506-569` 的 `gangzhi(...)` 是唯一带「精确交节校正」的四柱函数；:539-541 注释原文：「月柱按精確交節時刻校正：sxtwl 的 getMonthGZ 為日級，交節當日整日已跳入新月」。
- 校正用的交节时刻在此处构造：`_sd = fromSolar(y,m,d)`；`_t = sxtwl.JD2DD(_sd.getJieQiJD())`；`_crossing = datetime.datetime(_t.Y,_t.M,_t.D,int(_t.h),round(_t.m))`（:542-551）⇒ **秒被丢弃、分四舍五入**（sxtwl 立春 16:26:53.12 → 16:26:00）。比较 `datetime(y,m,d,h,minute) < _crossing` 决定是否用前一日柱。
- 无校正版 `gangzhi1(...)` 在 `vendor/kinqimen/jieqi.py:466-504`；调用点 `vendor/kinqimen/config.py:329`（`hgz=gangzhi(...)[3]`）。
- 另一套原语：`get_jieqi_start_date`（:124-163）是**日级**（当天 hasJieQi 即算该节气）；`get_current_jieqi_start_date`（:174-238）是**时刻感知**版，docstring :177-179 明说这是为了修「节气当天但未到交节时刻」的边界误差；`jq()`（:241-257）返回当前节气名，走时刻感知版。**这解释了 qimen 同响应里 干支 分钟级、selected.節氣 日级**：前者走 `gangzhi()`，后者是起局锚点。
- `taiyi` 的年柱来自 sxtwl `getYearGZ()`（`vendor/kintaiyi/src/kintaiyi/config.py:437-438`：`cdate=fromSolar(...)` + `getYearGZ()`）——那是日级，但参考 taiyi 的年柱在 16:26:00 就翻，说明其「年」并非直接取 `getYearGZ`，而是同一套 `gangzhi` 校正链（`vendor/kintaiyi/src/kintaiyi/jieqi.py:221-226` 的 `"農曆月"` 分支同源）。**移植时不要按 sxtwl getYearGZ 直接实现，要按分钟桶**。
- `wangji.solarTerm` 走 `jq()`（`vendor/kinqimen/jieqi.py:241-257` 同族实现，pyephem 交节时刻），实测分钟桶在 16:26 —— 注意它跟 `wuzhao` 的 16:27 不同，两个 kind 用了两套星历（`rust/horosa-contract/src/kin_python.rs:33-38` 的溯源表已写明 `solarTerm` 来自 `jq()` 交节时刻）。

### 2.2 wuzhao.solarTerm：pyephem/Swiss 交节时刻 → 分钟桶，且 instant 在**请求本地时区**
- `vendor/kinwuzhao/jieqi.py`（对照 `rust/kinwuzhao/src/jieqi.rs:66-90` 的移植注释）：取「交节时刻 ≤ 本地墙钟」中最近者。
- 实测：16:26:53 → 大寒，16:27:00 → 立春；冬至 17:20:30 → 大雪，17:21:00 → 冬至。两个 instant（16:27:08 / 17:20:34）都恰好落在「前一采样之后、整分之前」⇒ 分钟桶 + 本地时区。
- `rust/kinwuzhao/src/jieqi.rs:82-86` 当前实现把 `zone` 丢掉（`let _ = zone;`）并用 `zone:"+00:00"` 出交节表，再用本地墙钟字串比较 —— 这会让边界提前到 UTC 的 08:27，是 `wuzhao b13/b15` 红的直接原因（见 §4 W4）。

### 2.3 fendjing / shenyishu / nanji / jinkou：柱是**日级**
- `vendor/shenyishu/shenyishu.py:331`：`self.cdate=sxtwl.fromSolar(_cy,_cm,_cd)`；:349 `yTG=Gan[self.cdate.getYearGZ().tg]+Zhi[self.cdate.getYearGZ().dz]` ⇒ 只喂年月日，**时刻根本不进函数**。
- `nanji`：`rust/horosa-contract/src/shusuan_kinastro.rs:1524-1526` 的 `nanji_year_pillar(lunar_year, after_lichun)` 就是这一层的镜像（:2070-2100 的 `beiji_year_ganzhi` 是同类实现，按「公历日 >= 立春日」比较，立春日取自 `compute_ui_calendar` 的 `jieQiTable.立春` 前 10 字符）。
- `jinkou`：`rust/horosa-contract/src/jinkou.rs:13-14` 的 `ganzhi(cal, year)` 直接取 `cal["pillars"]`，日级由上游决定；实测 11 时刻全等。

### 2.4 fendjing 的「混合柱」是参考侧真值，不许「修正」成自洽
- b13（立春日 16:26）金标：`pillars[0]` = **甲辰**（年柱已按日切到新年），`pillars[1]` = **丁丑**（月支仍是丑，但月干按新年干甲推 → 丁丑）。若按纯癸卯年推丑月是乙丑（Rust 现值），按纯甲辰年推丑月才是丁丑。
- 结论：参考侧「日级换年」的中间态就是这么算的。Rust 必须复刻「年干已换、月支未换 → 月干按新年干推」这条次序，不能因为看着不自洽就统一。金标 case：`fendjing b13`（`pillars/1/ganzhi: "乙丑" != expected "丁丑"`，见 `.artifacts/golden-expansion/verify-goldens.log:843`）。

### 2.5 qimen 的 selected.節氣 与 干支 是两个粒度（同响应并存的第二个例子）
- 实测：`selected.干支` 16:26:00 翻；`selected.節氣` 全天恒「立春」。原因见 §2.1：干支走 `gangzhi()`（分钟桶），`selected.節氣` 是起局用的节气锚点（`get_current_jieqi_start_date` 日级分支）。
- 移植要求：两个字段分开实现，**禁止抽成一个公共节气函数**。

### 2.6 bazi/ziwei/liureng-gods/nongli 的 jieqiTime 命中：输入是**真太阳时校正后的日期**
- 实测：`date=2024-02-04`、`time=00:00:30` 时四个 kind 的 `jieqiTime` 都是 `null`；`time=06:00:00` 起才出现「2024-02-04 16:27:08」。
- 原因：legacy 的 `timeOffset = -1695 秒`（经度差 -864s + 均时差）把 00:00:30 的**真太阳时**推到 2024-02-03 23:32，而 `jieqiTime` 的命中键是 `jieqiYearData.byDate.get(date)`（`astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/NongliHelper.java:661-667`）——它按**校正后日期**查表，落到 02-03 自然取不到。
- 移植要求：`jieqiTime` 是否为 null 的判据 = 「真太阳时校正后的 date 是否等于交节日」，不是「钟表 date」。Rust 现状（`rust/horosa-contract/src/nongli_calendar.rs:359-405`）已按出生日期命中，但**用的是哪个 date 必须核对**：`jd`/`timeAlg` 路径要用 `real_date`（:331-336 已用 real_date 喂 `compute_ui_calendar`），命中比较要用同一 `real_date`。

## 3. 统一判据（可直接落成代码）

```text
# 柱（年/月/日/时），日级：
effective_year = (civil_date >= lichun_date) ? year : year - 1
# lichun_date 取「当年立春的**日期**」（本地时区），不取时刻

# 节气名（solarTerm / 刻家節氣 / 起局锚点按各自口径），分钟桶：
floor_minute(instant) <= floor_minute(request_local_datetime)  =>  已交节
# instant 必须落在 request.zone 的本地民用时间坐标上；
# sxtwl 系（qimen/taiyi/wangji.solarTerm）instant 带秒(如 16:26:53)；
# Swiss/pyephem 系（wuzhao/legacy jieqiTime）instant 带秒(如 16:27:08)。
```

两条容易踩的细节：
- **分钟桶不是四舍五入**：`16:26:53` 与 `16:27:00` 相比，截断后 16:26 < 16:27 ⇒ 16:27:00 才算已过。反例：若对 request 时间四舍五入，16:26:40 会被抬成 16:27 ⇒ 提前交节。
- **sxtwl 的 crossing 分是 `round()`**（`vendor/kinqimen/jieqi.py:549`），Rust 复刻 sxtwl 那一侧要同样的 `round(m)`，不要用 `m.floor()`。

## 4. 我们要改的 6 处

| # | 文件:行 | 现状 | 改法 | 对应金标 |
| --- | --- | --- | --- | --- |
| W1 | `rust/horosa-qimen/src/qimen_native_birth.rs:27-38` | `source_jieqi` 用 `if t <= now` 做**秒级**比较（`NaiveDateTime`） | 两侧都 `with_second(0)` 后比较；`t` 超过整分要进位到下一分钟桶（`if t.second()>0 { t += 1min }` 后再比 `floor_minute(now)`） | `qimen b13`（6 处 diff） |
| W2 | `rust/horosa-qimen/src/qimen_native_pan.rs:149-161` | 年月干支取自上游四柱（lunar-js Exact，instant 16:27:08） | 年月柱改用 W1 的分钟桶结果重推（或直接复刻 `gangzhi()` 校正链）；`節氣` 字段保持日级不动 | `qimen b13`、`qimen b15` |
| W3 | `rust/kintaiyi`（干支由 `horosa-engine` 传入，见 `rust/kintaiyi/src/lib.rs:3` 注释） | 年/月柱来自 Exact 四柱 | 与 W1 共用分钟桶判定（sxtwl 侧 instant），年柱月柱一起改 | `taiyi b13`、`taiyi b17/b18`（C3 部分另见闰月规格） |
| W4 | `rust/kinwuzhao/src/jieqi.rs:70-90` | `let _ = zone;` 且交节表固定 `"+00:00"`（:82-86） | 用 `request.zone` 出交节表（本地 instant），再按分钟桶比较；`zone` 参数不许丢弃 | `wuzhao b13`（solarTerm 大寒 vs 立春）、`b15` |
| W5 | `rust/horosa-contract/src/kin_python.rs:3436`（`wangji`） | 两类混在一个函数里：`raw.干支` 也随 Exact 四柱走、`solarTerm` 走秒级 `jq()` | `raw.干支` 改日级（复用 `beiji_year_ganzhi` 的「日 >= 立春日」比较，`shusuan_kinastro.rs:2078-2100` 可直接抄）；`solarTerm` 改分钟桶 | `wangji b13`（4 处 diff） |
| W6 | `rust/horosa-contract/src/shusuan_kinastro.rs:597-633`（fendjing）、`:1760` 起 shenyishu、`nanji`/`jinkou` | 目前走 Exact 四柱（instant） | 全部改日级；fendjing 另需复刻「年干已换 + 月支未换 → 月干按新年干推」的次序（§2.4） | `fendjing b13`、`shenyishu b13`、`nanji b13`、`jinkou b13` |

顺带要改的口径注释（否则下一个人又会按日级一刀切）：`rust/horosa-contract/src/shusuan_kinastro.rs:41-49` 那段「本族一律日粒度」的结论要限定为**柱**，并补一句「节气名/起局锚点按分钟桶」。

## 5. 期望输出样例（改动后必须逐字节命中金标）

| 金标 case | 字段 | 现状（Rust） | 期望（金标） |
| --- | --- | --- | --- |
| `qimen b13` | `selected.干支` | 癸卯年乙丑月戊戌日庚申時 | 甲辰年丙寅月戊戌日庚申時 |
| `qimen b13` | `allRaw.刻家奇門.節氣` | 大寒 | 立春 |
| `taiyi b13` | `ganzhi.year` / `.month` | 癸卯 / 乙丑 | 甲辰 / 丙寅 |
| `wangji b13` | `raw.干支[0..1]` | 癸卯 / 乙丑 | 甲辰 / 丙寅 |
| `wangji b13` | `solarTerm` | 大寒 | 立春 |
| `wuzhao b13` | `solarTerm` | 立春 | 大寒 |
| `wuzhao b15` | `solarTerm` | 冬至 | 大雪 |
| `fendjing b13` | `pillars[0]` / `pillars[1]` | 癸卯 / 乙丑 | 甲辰 / 丁丑 |
| `shenyishu b13` | `pillars[0]` / `pillars[1]` | 癸卯 / 乙丑 | 甲辰 / 丙寅 |
| `nanji b13` | `palaceSection` / `fourPillars.year` | 卯部 / 癸卯 | 辰部 / 甲辰 |
| `jinkou b13` | `ganzhi.year` / `yuejiang` | 癸卯 / 子 | 甲辰 / 亥 |

（现状一列取自 `.artifacts/golden-expansion/verify-goldens.log:843/848/850/851/852/853`；`jinkou` 与 `nanji` 见同日志 `b13` 行。）

## 6. 「日边界」三问的回答

1. **日边界是本地 0 点还是 UTC 0 点？** 都不对——参考侧**没有日边界概念**，只有两个判据：(a) 柱用「公历日期字符串比较（本地民用日期）」，(b) 节气名用「分钟桶 <= 请求本地时刻」。没有「00:00 换日」这一步，也没有 UTC 归算。
2. **用哪个时区？** 柱：请求 `zone` 的本地日期（`b08` +10:00 的 05:51 与 `b09` -05:00 的 20:17 都按各自本地日期命中，金标已证）；节气名：请求 `zone` 的本地民用时间坐标，instant 也在同一坐标里算（`wuzhao` 16:27 反例）。
3. **立春当日是否算入新年？** 算，而且**从当日 00:00 起**（`fendjing/shenyishu/nanji/jinkou/wangji.干支/wuzhao.ganzhi` 在 00:00:30 已是甲辰）。但月支的切换跟的是**分钟桶**（`fendjing` 的丁丑 = 年已换、月未换）。只有 `bazi` 例外：走真太阳时，翻盘点 = 立春时刻 + timeOffset（16:27:08 − 1695s = **16:55:23**，`.artifacts/boundary-truth/bazi-flip*.json` 已实测）。

## 7. 验收口径

改完后按顺序跑，全绿才算完成：
1. `cargo xtask verify-goldens`（必须 `1168/1168`，B 类 21 例应归零；`verify-goldens` 会先跑 `bff_goldens` 再核 total）。
2. `cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test bff_goldens`（红例只允许剩 C1 秒级 / C3 闰月，即本规格之外的类别）。
3. 边界回归：`python scripts/parity/probe-term-granularity.py --collect` + `python scripts/parity/term-matrix.py`，**对 live legacy 与 Rust 各跑一遍**，逐字段比对翻盘时刻（此刻 Rust 侧需要临时暴露同一批 kind 的 12 个字段；若不便暴露，至少人工核对 §5 表）。
4. 正负例：`b13`/`b15`/`b16`/`b17`（闰二月初一，与 C3 交叉）必须全绿；`secondary b20` 的 C4 取整不属于本规格，别顺手改。

## 8. 星历一致性与未验证项（诚实边界）

- **已验证**：sxtwl 立春 2024 = `JD2DD` h=16 m=26 s=53.12（用核心自带解释器直调 vendor 实测，`.artifacts/boundary-truth/probe-kinqimen.py`）；Swiss 立春 = 16:27:08（金标 `jieqiTime`）；两者差 15 秒且跨分钟边界 —— 这是「同一规则两个桶」的物理来源。
- **已验证**：`taiyi` 的 zone 不影响边界（+10:00/-05:00/+00:00 三档同值）。
- **未验证**：`sxtwl` 的 `round(m)` 在「秒=29.5/30.5」两侧的具体取整（Python `round` 是银行家舍入）—— 若要逐字复刻，需给 `vendor/kinqimen/jieqi.py:549` 补 3 个临界样本再定；本轮只覆盖 2024 立春（53 秒，round 无歧义）。
- **未验证**：`bazi` 真太阳时的 `timeOffset` 在不同经度/日期上是否恒为「经度差 + 均时差」的整数截断（本轮只有 39.9/116.4 一个点，−1695 秒）；建议在 C 类之前补 3 个经度极端样本（如 0 度、180 度）。
- **风险**：`wangji b18` 现在是 `500 ENGINE_ERROR whoangxiang missing: 小满`（`.artifacts/golden-expansion/verify-goldens.log:852`），属 C5 真缺口，不在本规格范围；改 W5 时别把它掩盖成 200。
