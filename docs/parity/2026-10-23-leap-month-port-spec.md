# C3 闰月编码：逐字移植规格（leap-month-port-spec）

状态：**规格完成，未改代码**（task-62 产物 2）。日期 2026-10-23。相关：docs/parity/2026-10-23-term-granularity-port-spec.md（C2 节气粒度）、docs/parity/2026-10-23-jieqi-exact-port-spec.md（A 类 jieqiTime）。

本规格回答：参考实现（legacy）遇到**农历闰月出生**时，月序、季度名、朔时刻、命宫如何编码，Rust 目前的 4 处编码与它不一致在哪里、怎么逐字对齐。证据全部来自金标真值抽取（`scripts/parity/extract-golden-leap.py`，产物 `.artifacts/parity/leap-truth.json`）+ 参考源码只读核对。

## 0. 结论（五条）

1. **闰月的「闰」不进月名**：所有 kind 的月名字段都是正数月名（`二月` / `四月`），闰用**独立布尔** `leap: true` 表达。唯一带「闰」字的地方是 Rust 自己（`rust/astrostudycn/src/shared_bazi.rs:186` 透传 lunar-javascript 的 `闰二月`），不是参考行为。
2. **月序恒为正数 1..12，绝不取负**。Rust 目前把闰月编成 `-2`（`rust/horosa-contract/src/taiyi.rs:54-57`），参考侧 sxtwl 的 `getLunarMonth()` 本身只返回 1..12，Python 侧没有任何补负号逻辑 ⇒ `-2` 是 Rust 发明的编码，必须去掉。
3. **`moonTime` / `moonJdn` 只在「出生日 == 该农历月初一（朔日）」时才有值**，其余日期是 `null` / `0.0`。判据在 `NongliHelper.java:651-659` 的 `if(firstDt.equals(date))`。闰二月初一/闰四月初一正好命中，所以 b17/b18 有值，而 b01/b05 是 `null`/`0.0`——这不是「朔望月数据缺失」，是**只填朔日**的设计。
4. **b17 的 `ziwei` 少一条「马落空亡」不是规则缺失**，是条件求值不满足：规则在 `rust/astrostudycn/src/ziwei_patterns.rs:18` 内嵌的 `ziweige.json` 里第 32 条就是它（`sameAnyOf` 天马 + 旬空/截空），Rust 侧 `同上` 星座与截空/旬空都已实现，差异来自**闰月日序与旬空截空起算**的输入不同（见 §5）。
5. **`taiyi` 的 `lunarText` 是「年+月+日」阿拉伯数字拼接**（`2023年2月1日`），不带「闰」字、不带负号。Rust 现在输出 `2023年-2月1日`（`rust/horosa-contract/src/taiyi.rs:54-59`），是同一条负号编码的连带伤害。

## 1. 金标真值（b17 / b18，逐字段）

样本：`b17` = 2023-03-22 12:00:00 +08:00，31.2 / 121.5，female（农历**闰二月初一**）；`b18` = 2020-05-23 12:00:00 +08:00，22.3 / 114.2，female（**闰四月初一**）。对照组 `b01` = 1990-01-01（腊月初五）、`b05` = 2000-02-28（正月廿四），均非朔日。

| kind | 字段路径 | b17 值 | b18 值 | 对照 b01 / b05 |
| --- | --- | --- | --- | --- |
| nongli | `result.nongli.month` | 二月 | 四月 | 腊月 / 正月 |
| nongli | `result.nongli.monthInt` | 2 | 4 | 12 / 1 |
| nongli | `result.nongli.leap` | **true** | **true** | false / false |
| nongli | `result.nongli.day` / `dayInt` | 初一 / 1 | 初一 / 1 | 初五 / 5、廿四 / 24 |
| nongli | `result.nongli.moonTime` | **「01:23:09」** | 「01:38:52」 | **null** / **null** |
| nongli | `result.nongli.moonJdn` | **2460025.224416382** | 2458992.2353289803 | **0.0** / **0.0** |
| calendar | `result.days[22].month`（2023-03-22） | 二月 | — | — |
| calendar | 同上 `.monthInt` / `.leap` | 2 / **true** | — | — |
| calendar | `result.days[21]`（2023-03-21 三十） | 二月 / 2 / **leap=false** | — | — |
| calendar | `result.days[23]`（2023-03-23 初二） | 二月 / 2 / **true** | — | — |
| wuzhao | `result.lunarDate.raw.月` | **2** | **4** | — |
| wuzhao | `result.lunarDate.raw.農曆月` | 二月 | 四月 | — |
| wuzhao | `result.lunarDate.text` / `.month` | 「2023年二月1日」/「二」 | 「2020年四月1日」/「四」 | — |
| taiyi | `result.lunarText` | **「2023年2月1日」** | 「2020年4月1日」 | — |
| taiyi | `result.raw.農曆` | {年:2023, **月:2**, 日:1} | {年:2020, 月:4, 日:1} | — |
| ziwei | `result.patterns` 长度 | **5** | — | b01 为 3 |
| ziwei | `result.patterns[2].name` | **马落空亡** | — | 无 |
| ziwei | `result.patterns[2].conditions` | `[{"op":"sameAnyOf","star":"天马","others":["旬空","截空"]}]` | — | — |

`calendar` 的连续三行是**关键结构证据**：闰月的 `month` 名与正月同（`二月`），闰标记只在 `leap`；且闰月前一日的 `leap=false`、闰月首日 `leap=true`、次日仍 `true` —— 说明 `leap` 是**逐日**属性，不是「月对象上的标志位」。

## 2. 参考侧编码溯源

### 2.1 Java 展示层：月名取表、闰是布尔
```text
NongliHelper.java:622-626
  Map<String,Object> map = months[idx];
  res.put("year",  map.get("year"));
  res.put("month", map.get("name"));   // 「二月」，不带闰前缀
  res.put("leap",  map.get("leap"));   // true，独立布尔
```
`map` 来自 python core 的 `/nongli/month`（农历月表），`name` 字段由 `astropy` 侧生成时就是正数月名 + `leap` 布尔；Java 层**不做任何字符串加工**。

### 2.2 朔时刻只在朔日填（这段是最容易移植错的）
```text
NongliHelper.java:651-659
  if (firstDt.equals(date)) {                       // 出生日 == 该农历月初一
    Object moonTime = map.get("time");
    if (moonTime != null && !isNongliTableZone(zone)) {
      moonTime = moonTime + "（北京时间）";          // 非东八区请求追加后缀
    }
    res.put("moonTime", moonTime);
    res.put("moonJdn", map.get("jdn"));
  }
```
两条推论：
- `moonTime` 的**原始值是北京时间字符串**（`HH:mm:ss`），只有在请求 zone 不是农历表时区时才加后缀 ⇒ Rust 复刻时不要按时区换算 `moonTime`，它恒为东八区钟面，只决定是否加后缀。
- `moonJdn` 是**朔时刻的儒略日**，`2460025.224416382` 对应 2023-03-22 01:23 UT+8（与 `01:23:09` 一致：0.224416382 天 ≈ 5h23m09s UT = 13:23:09？需按 UT 偏移核对，本轮以金标值为准，不反推）。

### 2.3 sxtwl 侧：月序只给 1..12
```text
vendor/kintaiyi/src/kintaiyi/config.py:238-244
  def lunar_date_d(day):
    return {"年": day.getLunarYear(),
            "農曆月": lunar_m[int(day.getLunarMonth())],
            "月": day.getLunarMonth(),
            "日": day.getLunarDay()}
```
`lunar_m` = `[占位, 正月, 二月, …, 冬月, 腊月]`（下标 1..12）。`sxtwl` 的 `getLunarMonth()` 对闰月返回**本月序号**（闰二月 → 2），闰信息只能从 `getLunarLeap()` 取。参考侧**没有把 leap 编进月序**，所以 Python/Java 两侧天然是正数。

### 2.4 taiyi 展示：纯拼接
```text
astropy/websrv/webtaiyisrv.py:406  "lunarText": _format_lunar(raw.get("農曆"))
astropy/websrv/webtaiyisrv.py:172-185
  def _format_lunar(v):
    return "{}年{}月{}日".format(v.get("年"), v.get("月"), v.get("日"))
```
⇒ 只要 `月` 是 `2`，文本就是 `2023年2月1日`；`-2` 会原样漏进文本。

## 3. 两侧编码差异（Rust 现值 vs 参考值）

| kind | 字段 | Rust 现值 | 参考/金标 | 根因行 |
| --- | --- | --- | --- | --- |
| astrology / bazi | `nongli.moon` 或 `nongli.month` | 「闰二月」 | 「二月」+ `leap:true` | `rust/astrostudycn/src/shared_bazi.rs:186`（透传 lunar-js）、`:301`（写出） |
| astrology / bazi | `nongli.moonTime` | null | 「01:23:09」 | `rust/astrostudycn/src/shared_bazi.rs:319`（硬编码 Null） |
| astrology / bazi | `nongli.moonJdn` | 0.0 | 2460025.224416382 | `rust/astrostudycn/src/shared_bazi.rs:320`（硬编码 0.0） |
| taiyi | `lunarText` | 「2023年-2月1日」 | 「2023年2月1日」 | `rust/horosa-contract/src/taiyi.rs:54-57`（leap→负数） |
| taiyi | `raw.農曆.月` | -2 | 2 | 同上 |
| wuzhao | `lunarDate.raw.月` | -2 | 2 | `rust/horosa-contract/src/wuzhao.rs` 的 `_lunar_month_num` 链路（同源负号） |
| calendar | `days[].month` | 正确（「二月」+ leap） | 「二月」+ leap | ✅ `rust/horosa-contract/src/nongli_calendar.rs:348-353` 已对 |
| calendar | `days[].leap` | ✅ 逐日 true/false | 同 | ✅ 无需改 |
| ziwei | `patterns` 少「马落空亡」 | 4 条 | 5 条 | §5（条件输入差异，非规则缺失） |

注意 `calendar` 与三合一/太乙**同仓两套口径**：`nongli_calendar.rs:348-353` 已经 strip 掉闰前缀（注释 :345-347 明写「金标 month 不带闰前缀」），而 `shared_bazi.rs` 没跟着改。移植时以 `nongli_calendar.rs` 为样板。

## 4. 要改的 4 处

| # | 文件:行 | 改法 | 对应金标 |
| --- | --- | --- | --- |
| L1 | `rust/astrostudycn/src/shared_bazi.rs:186` | 取到 lunar 月名后 `strip_prefix("闰").or_else(|| strip_prefix("閏"))`（直接复用 `nongli_calendar.rs:348-353` 的写法，抽成公共函数最好），`leap` 布尔单独取 | `nongli b17/b18`（三合一三 kind 全部）、`bazi b17` |
| L2 | `rust/astrostudycn/src/shared_bazi.rs:319-320` | 接朔时刻链：出生日 == 农历初一 → `moonTime` = 东八区「HH:mm:ss」，非东八区 zone 追加「（北京时间）」；`moonJdn` = 朔时刻 JD；否则保持 null / 0.0。实现可复用 `rust/horosa-bazi/src/bazi_lunar_shouxing.rs:422/459` 的朔日求解 | `nongli b17`（moonJdn 2460025.224416382、moonTime 01:23:09）、`b18` |
| L3 | `rust/horosa-contract/src/taiyi.rs:50-59` | 去掉 `if leap { -month_num }`，恒正数；`lunarText` 自然变对 | `taiyi b17`、`b18` |
| L4 | `rust/horosa-contract/src/wuzhao.rs:36-37` 附近 | 同 L3，`lunarDate.raw.月` 与 `lunarDate.text` 用正数月序 | `wuzhao b17`、`b18` |

连带检查（不改逻辑，只核断言）：`scripts/conclusion-assertions/spec.json` 里若有以「闰二月」为期望值的条目，配合 lead 重生成 expected 时一并核对。

## 5. ziwei「马落空亡」为什么只有 b17 缺（单独一节）

**规则在**：`rust/astrostudycn/src/ziwei_patterns.rs:18` `include_str!("../data/ziweige.json")`，文件第 32 条即「马落空亡」，`conditions` 与金标一致：`[{"op":"sameAnyOf","star":"天马","others":["旬空","截空"]}]`；`sameAnyOf` 的求值实现在 `zingwei_patterns.rs:165`。
**星在**：截空在 `rust/horosa-core/src/ziwei_engine.rs:1188-1194`（年干系星，逐支双星判断）；旬空/副旬空在 `rust/astrostudycn/src/ziwei_stars.rs:230/398-409`。
**命中顺序证据**：`ziwei_patterns.rs:286` 注释记录「实测金标 b01 的命中顺序 = 规则文件下标升序（铃贪格@20、马落空亡@32、日月藏辉@49）」⇒ 输出顺序不是问题，缺的就是「条件不满足」。

那么 b17 的差异来自哪里？三条候选，按可能性排序（**待 Rust 侧打点确认，属未验证项**）：
1. **命宫落宫不同**：闰月命宫口径 `rust/horosa-core/src/ziwei_engine.rs:999-1010` 的 `options.leap_month`，默认 `MidSplit`（`十六起归下月`，见 `:355/:366/:487-493` 与 `:999` 注释）。参考侧金标 b17 命宫若按「整月归本月」算，天马/旬空截空所在宫就不同，`sameAnyOf` 自然不命中。**这是首要怀疑点**，验证方法：临时把 `leap_month` 设 `Prev`/`Next` 各跑一次 b17，看 patterns 是否出现马落空亡。
2. **旬空起算日**：旬空按日柱旬首推，闰月若日柱与参考一致（b17 日柱金标已核，四柱无 diff）则应相同 —— 所以可能性较低，但不能排除「旬空按农历月内位置」这类实现细节。
3. **天马落宫**：天马按三合局起，与月序无关，闰月不影响 ⇒ 基本可排除。

这里的**移植要求**：不要为了「让 b17 出 5 条」改规则表或放宽 `sameAnyOf`；先按候选 1 验证命宫口径，确认后再改 `leap_month` 默认值或输入。若最终确认参考侧是「闰月整月归本月」，则 `MidSplit` 默认值本身就是错的，要连带检查 `b01` 等非闰例不受影响。

## 6. 验收口径

1. `cargo xtask verify-goldens` → 必须 `1168/1168`（C3 属 B 类 21 例的一部分，改完 L1-L4 后应归零；若 ziwei b17 仍红，按 §5 单独定位）。
2. `cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test bff_goldens`：红例只允许剩 C1（秒级 jieqiTime）/C2（粒度）/C4（取整），C3 必须清零。
3. 定向复算（不依赖金标，直接用参考侧对拍）：`python scripts/parity/probe-leap-month.py`（本轮新增，见 §9），对 live legacy 与 Rust 各取 b17/b18 的 5 个字段做逐字段比对。
4. 回归：非闰月样本 `b01/b03/b05/b07` 的 `nongli.month` 不许变成空串或「闰…」；`calendar` 的 `leap` 逐日布尔不许变。

## 7. 未验证项（诚实边界）

- **未验证**：`moonJdn` 的精确口径。金标 `2460025.224416382` 与「理论合朔」差 0.2~1.9 秒（`rust/horosa-bazi/src/bazi_lunar_shouxing.rs` 注释已记录该现象），本轮未反推它是 `swe_mooncross` 还是「黄经差=0 牛顿迭代」的结果 ⇒ L2 实现时要按 `bazi_lunar_shouxing.rs` 那条已对齐的口径抄，不要另起一套。
- **未验证**：`isNongliTableZone(zone)` 的判定集合（哪些 zone 算「农历表时区」）。金标三 example 全是 +08:00，无法反推集合；L2 实现时建议先按「offset == +08:00 不加后缀，其余加」实现，并用一个 +00:00 的闰日样本补测。
- **未验证**：闰月 `leap_month` 三档语义在参考侧的对应关系（§5 候选 1）。
- **风险**：`wuzhao` 的负号可能不止 `lunarDate` 一处（`_lunar_month_num` 是共享函数），改 L4 时要 grep 全仓调用点，避免把某个「用负数表示闰月」的正当用途误改。

## 8. 与 C2 的交叉点

闰月样本 b17（2023-03-22）与 C2 的**不是**同一天，但两条规格在 `taiyi` 上交叉：`taiyi b17` 同时有 `lunarText 2023年-2月1日`（C3）与 `raw.局式.文 陰遁三十一局 vs 陽遁三十一局`（C2，见 verify-goldens.log:850 附近）两处红。修的时候按「先 C3 后 C2」的顺序做：C3 只改编码不改判据，风险低、能立刻让 4 条 lunar 字段变绿；C2 改判据后会连带影响 b17 的干支/局式，两处混在一起改容易分不清是谁带来的红。

## 9. 产物与脚本

| 产物 | 说明 |
| --- | --- |
| `.artifacts/parity/leap-truth.json` | b17/b18/b01/b05 的 5 个 kind 闰月相关字段真值（脚本 `scripts/parity/extract-golden-leap.py` 生成，纯读 gz，不需起栈） |
| `scripts/parity/probe-leap-month.py` | 本轮新增：对 live legacy（8088）与 Rust 各取 b17/b18 的 nongli/wuzhao/taiyi/ziwei 字段并逐字段 diff；带 429 退避与 pace，口径同 `scripts/generate-bff-goldens.py:178-195` |
| `.artifacts/golden-expansion/verify-goldens.log:847-853` | C3 相关红例原文（nongli b17/b18、calendar b17/b18、wuzhao b17、taiyi b17/b18、ziwei b17） |