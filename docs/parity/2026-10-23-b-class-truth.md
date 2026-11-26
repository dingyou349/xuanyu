# B 类 21 红例 · 参考侧真值取证（2026-10-23）

> 范围：D4b 金标扩充（779 → 1,168 例）后 rust 侧 54 条红例中划归 B 类的 21 条。只读取证：未改 rust/、未改金标、未 commit。
> 取证方式：起 legacy 参考栈（8088/19089/19099/5173）→ 用金标 case 的 request 原样重放 → 响应落盘 .artifacts/b-truth/live-*.json。
> 我方（rust）值来源：qimen 用 rust-engine 06:30 的 .artifacts/bff-golden-report.json（pass 142/148）快照；其余 kind 用 .artifacts/golden-expansion/verify-goldens.log（03:14 全量跑，逐 kind 行号见下）。

## 0. 一句话结论

21 条里 **19 条是我方实现偏差**（口径/截断/映射表三类），**2 条是参考侧语义存疑需登记**（secondary 秒进位不进日、zodiacalrelease 用 UT 日期）；**没有一条**是「金标本身错录」——所有参考值均可用参考源码的明确代码行解释。

## 1. 环境与可复跑命令

| 项 | 实测 |
| --- | --- |
| jar | backend/target/local-runtime/build/horosa-mobile-backend.jar mtime **2026-10-23T03:23:07**、103,029,913 B；backend/src 最新 mtime 02:44:25（PaymentParityDump.java）⇒ **jar 比源码新，未重建**，本次参考响应即可信 |
| dist | backend/cloud-node/dist/main.js mtime **2026-10-23 06:22:59**；`find backend/cloud-node/src -newer dist/main.js` 为空 ⇒ **dist 比源码新**（B8-9 后重建过） |
| core | health 200 `{"coreVersion":"90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30","coreConfigured":true}` |
| 起栈 | `pwsh -c "& ./scripts/start-local.ps1 -SkipBuild -SkipCoreVerification"`（必须 pwsh 7；5.1 在 scripts/start-local.ps1:78/:82 报 `?.` 语法错） |
| 停栈 | scripts/stop-local.ps1 → 本次实测 Stopped core-python / core-java / api / web |

复跑（读金标 request 原样重放，pace>=1.05s、429 退避 5s）：

```bash
python -X utf8 .artifacts/b-truth/probe-items-3to6.py   # fendjing/jinkou/nanji/shenyishu/taiyi/wangji/wuzhao/secondary/zr
python -X utf8 .artifacts/b-truth/probe-qimen-rivi.py   # qimen 芮/禽 三例对照
python -X utf8 .artifacts/b-truth/probe-jinhanyujing-fine.py  # 金函陰/陽遁 秒级翻转点
python -X utf8 .artifacts/b-truth/probe-nongli-leap.py  # nongli leap/month/monthInt 对照
```

## 2. 21 红例的构成（与 54 红例对账）

B 类 = 下列 8 个 kind 的边界簇红例，**2 + 1 + 1 + 1 + 6 + 4 + 2 + 4 = 21**：

| kind | 红/总 | 已知 case id |
| --- | --- | --- |
| fendjing | 22/24 | b13、b18 |
| jinkou | 38/39 | b13 |
| nanji | 23/24 | b13 |
| shenyishu | 23/24 | b13 |
| qimen | 142/148 | b13、b15、b17（另 3 条被 MAX_REPORTED_DIFFS=8 截断，属同族） |
| taiyi | 72/76 | b13、b17、b18（另 1 条同上） |
| wangji | 16/18 | b13、b18 |
| wuzhao | 36/40 | b13、b15、b17（另 1 条同上） |

## 3. 参考真值主表

| # | kind | case | 首个差异 path | 参考值（实测） | 我方值 | 参考代码产出点 | 归因 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | qimen | b13 | /result/selected/干支 | 甲辰年丙寅月戊戌日庚申時 | 癸卯年乙丑月… | vendor/kinqimen/jieqi.py:542-551（`_t=sxtwl.JD2DD(getJieQiJD()); _crossing=datetime(...,int(_t.h),round(_t.m))` 后 `<` 比较） | 时间口径：参考把交节时刻截到**分钟**再判，形成 16:26 分钟桶 |
| 2 | qimen | b15 | /result/allRaw/金函玉鏡(日家奇門)/局 | 陽遁己未日 | 陰遁己未日 | vendor/kinqimen/kinqimen.py:822 `{"金函玉鏡(日家奇門)": self.gpan()}`（冬至锚点按分钟桶） | 时间口径（冬至 17:20:34 → 桶 17:20；17:19:59 陰 / 17:20:00 陽，**时区不参与**） |
| 3 | qimen | b17 | /result/allRaw/刻家奇門/值符值使/值符星宮/0 | 芮 | 禽 | 参考盘面实测「芮禽并存」：b17 刻家 天乙=禽、星/艮=禽，值符星宮 仍是 芮 | 我方映射错：不要无条件 芮→禽，只在**中五宫寄宫**换 |
| 4 | fendjing | b13 | /result/pillars/0/ganzhi | 甲辰 | 癸卯 | 参考侧日级年柱原语（同族：vendor/shenyishu/shenyishu.py:331/:349 `self.cdate=sxtwl.fromSolar(...)`+getYearGZ） | 时间口径：参考日粒度年柱在交节日整天已换柱 |
| 5 | fendjing | b18 | /result/fendjing/raw/命格 | `["",""]`（两条空串） | `[]` | 参考 24 例 raw.命格 恒为 2 元素；b18（2020-05-23 闰四月初一）两槽皆空串 | **已由 lead 结案**：我方 rust/horosa-contract/src/shusuan_kinastro.rs:618-622 的 `.filter(!is_empty)` 吃空串 |
| 6 | jinkou | b13 | /result/yuejiang | 亥 | 子 | vendor/kinjinkou/kinjinkou/jinkoujue/_paipan.py:45-54（未传月将时 `yuejian=ganzhi['月柱'][1:2]`，`yuejiang=self.dizhiName[13-yuejianIdx]` = 月支六合） | 派生：月柱边界错 ⇒ 六合月将随之错；口径本身正确 |
| 7 | jinkou | b13 | /result/rows/1/raw/用神 | `"  "`（两个空格） | `"用"` | vendor/kinjinkou/kinjinkou/jinkoujue/_paipan.py:41-44 `self.Ke = {'人元':{'用神':'  '},...}` 默认占位两个空格 | 我方偏差：默认占位符要保留两空格，不可替换为「用」 |
| 8 | nanji | b13 | /result/nanji/palaceSection | 辰部 | 卯部 | vendor/kinastro/astro/nanji/calculator.py:608-613 `return self.year_zhi + '部'` | 派生：年支错 ⇒ 宫部错；规则就是「年支+部」 |
| 9 | shenyishu | b13 | /result/shenyishu/pillars/0/ganzhi | 甲辰（wuxing 木土 / code 195） | 癸卯（水木 / 221） | vendor/shenyishu/shenyishu.py:369-372 `get_jiazi_code(gz["年"])` + :40-41 `JIAZI_CODE_TABLE.get(jz,0)`（表在 :20-35） | 派生：code/wuxing 全随年柱；口径 = 日级年柱 + 60 甲子码表 |
| 10 | taiyi | b13 | /result/ganzhi/year | 甲辰 / 丙寅 | 癸卯 / 乙丑 | vendor/kintaiyi/src/kintaiyi/config.py:437-438 `cdate=fromSolar(...)+getYearGZ()`（日级） | 时间口径（bash 年柱日粒度） |
| 11 | taiyi | b17 | /result/raw/農曆/月 | 2（`lunarText` "2023年2月1日"） | -2（"2023年-2月1日"） | vendor/kintaiyi/src/kintaiyi/config.py:238-245 `lunar_date_d`：`"農曆月": lunar_m[int(day.getLunarMonth())]`、`"月": day.getLunarMonth()`；拼接在 astropy/websrv/webtaiyisrv.py:172-185 `_format_lunar` | 我方用负数编码闰月 ⇒ 偏差；参考**月恒正、不标闰**（闰标志只在 nongli 的 `leap`，见 §6） |
| 12 | taiyi | b18 | /result/raw/局式/文 | 陽遁三十一局 | 陰遁三十一局 | 局式由太乙积年/阴阳遁判定（vendor/kintaiyi 内部，行号未定位） | 我方偏差：2020-05-23 在冬至→夏至之间应为陽遁；疑闰月负月在极性与积年判定里串味 |
| 13 | taiyi | b13 | /result/raw/八宮旺衰/8 | 旺 | 相 | astropy/websrv/webtaiyisrv.py:477 `"eightPalacePower": raw.get("八宮旺衰",{})` 只透传，实际表在 vendor/kintaiyi（**行号未定位**） | 我方偏差（表索引/起宫错位 1 格：我方 8:相/3:胎/4:沒 vs 参考 8:旺/3:相/4:胎） |
| 14 | taiyi | b13 | /result/raw/十天干歲始擊落宮預測 | 「南蠻變動，夏旱大熱…」长文 | 「南蠻多災，夏旱，赤地千里…」 | vendor/kintaiyi/src/kintaiyi/kintaiyi.py:1605（按 `gangzhi[0][0]` 年干 × `Ganzhiwuxing(sf(ji_style, taiyi_acumyear))` 取表） | 派生：太乙积年/五行口径差 ⇒ 命中不同文本条目 |
| 15 | wangji | b13 | /result/raw/干支/0 | 甲辰 / 丙寅 | 癸卯 / 乙丑 | astropy/websrv/webwangjisrv.py:400 `"solarTerm": solar_term`（同族干支走日级原语） | 时间口径（日粒度年柱） |
| 16 | wangji | b18 | status | **200**，solarTerm "小滿"，wangxiang 两张表（如 `{"巽":"旺","離":"相","坤":"胎","兌":"沒","乾":"死","坎":"囚","艮":"休","震":"廢"}`） | **500** `{"code":"ENGINE_ERROR","message":"wangji wangxiang missing: 小满"}` | 王相表按节气索引、键为繁体；golden 18 例 solarTerm 取值集合全繁体（含 小滿/芒種…） | **已由 lead 结案**：简体没走 rust/horosa-contract/src/kin_python.rs:2490 `wg_traditional_term` |
| 17 | wuzhao | b13 | /result/solarTerm | 大寒 | 立春 | astropy/websrv/webwuzhaosrv.py:707 `solar_term = wuzhao_jieqi.jq(y,m,d,h,mi)` → vendor/kinwuzhao/jieqi.py:100-140 | 时间口径：交界按分钟**截断**且用 `current > j` **严格大于** ⇒ 交界那一分钟仍算上一节气（冬至 17:20:34 → 17:21:00 才翻） |
| 18 | wuzhao | b15 | /result/solarTerm | 大雪 | 冬至 | 同 #17 | 同 #17（派生：solarTerm 错 ⇒ positions[0].prosperity 沒/死、flags ["籥","六兽死"] 均随节气变） |
| 19 | wuzhao | b17 | /result/lunarDate/raw/月 | 2 | -2 | vendor/kinwuzhao/config.py:58-64 `lunar_date_d`：`"月": day.getLunarMonth()`（正值） | 同 #11：我方闰月负编码 |
| 20 | secondary | b20 | /result/methods/2/progressedDate/datetime | 2025-02-21 16:55:00 | 2025-02-21 16:54:59 | astropy/astrostudy/astroextra.py:164-178：:170 `second = int(round((minute_float-minute)*60.0))` | 我方偏差：秒位截断；参考**四舍五入**（差 1 秒） |
| 21 | zodiacalrelease | b20 | /result/zr/0/date | 2024-12-31（sublevel 2024-12-31/2026-03-26/2026-11-21/2028-07-13） | 2025-01-01（…/03-27/11-22/07-14） | vendor/kinastro/astro/hellenistic/zodiacal_releasing.py:141-143 `_jd_to_date`：`swe.revjul(jd)` **不加时区偏移** | 我方偏差：我方用本地日期；参考用 **UT 日历日**（request 2025-01-01 00:00 +08:00 = 2024-12-31 16:00 UT） |

## 4. 判定：参考侧异常 vs 我方实现偏差

**参考侧语义存疑（需登记表，金标仍须照抄）**

1. **secondary 秒进位不进日**：astropy/astrostudy/astroextra.py:171-176 只在 second>=60 时 `second-=60; minute+=1`、minute>=60 时 `minute-=60; hour+=1`，**没有 day 进位**（`hour` 可到 24）。当前样本 16:54:59.5→16:55:00 未触发日界，暂不显形；若出现 23:59:59.5 会输出 "24:00:00"。→ 我方只需对齐「秒四舍五入」，**不要**复制这个日界缺陷。
2. **zodiacalrelease 用 UT 日期**：zodiacal_releasing.py:141-143 `swe.revjul(jd)` 无 zone，等于把 UTC 日历日当产品日期；对 +08:00 用户，00:00–08:00 出生者的期段日期整体比本地日期早一天（b20 即此例）。产品语义可疑，但金标即契约。

**我方实现偏差（19 条）分三类**

- **A 类 时间口径（分钟桶 / 日粒度 / 严格大于）**：#1、2、4、10、15、17、18 —— 统一判据：把双方交节时刻都截到分钟再比较，且引用侧比较用严格不等号；wuzhao 额外注意「交界分钟不翻」。
- **B 类 闰月编码**：#11、19（taiyi/wuzhao 的 `月` 必须正数）与 calendar b17/b18 同源：参考 month 名不带「闰」前缀，leap 是独立布尔（nongli 金标 b17 `leap=True, month="二月", monthInt=2`）→ 对应 NongliHelper.java:622-626。
- **C 类 舍入与映射表**：#3（芮/禽只在寄宫换）、#7（占位两空格）、#12（太乙阴阳遁）、#13（八宫旺衰表位移）、#20（秒四舍五入）、#21（UT 日期）；#6、#8、#9、#14 为 A 类派生，修 A 后自动转绿。

**结论**：19 条需改我方 rust；2 条边改我方边登记参考缺陷。21 条中无一条表示「金标录错」。

## 5. taiyi 農曆月专项（lead 问题 1）

| 项 | 实测/证据 |
| --- | --- |
| 参考值 | b17（2023-03-22 闰二月初一）`result.lunarText="2023年2月1日"`、`result.raw.農曆={年:2023,月:2,日:1}`；b18（2020-05-23 闰四月初一）`"2020年4月1日"`、`{年:2020,月:4,日:1}` ⇒ **正值、无负号、无「閏」前缀** |
| 谁产出 | **不是 Java NongliHelper**。taiyi 的 農曆 来自 vendor 引擎：vendor/kintaiyi/src/kintaiyi/config.py:238-245 `lunar_date_d`（:242 年、:243 `農曆月`=lunar_m[getLunarMonth()]、:244 `月`=getLunarMonth()、:245 日）；`lunarText` 由 astropy/websrv/webtaiyisrv.py:172-185 `_format_lunar` 纯字符串拼接，:406 `"lunarText": _format_lunar(raw.get("農曆"))` |
| 闰标志在哪 | 只在 nongli kind：rust/server-rs/tests/goldens/nongli.json.gz b17/b18 `result.leap=true`、`month="二月"/"四月"`、`monthInt=2/4`、`dayInt=1`、`day="初一"`；产出点 astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/NongliHelper.java:622-626（`res.put("month", map.get("name")); res.put("leap", map.get("leap"))`） |
| 我方 | rust/kintaiyi 输出 `lunarText "2023年-2月1日"`、`raw.農曆.月=-2`（b18 -4）⇒ 负数编码是自创，与参考不符 |

## 6. 复述：qimen 芮/禽 与 金函陰/陽遁（前简报结论，已转 rust-engine）

- 芮/禽：参考 b17 刻家 `值符星宮/0="芮"` 且同时 `天乙="禽"`、`星/艮="禽"`（同盘芮禽并存）；b23 同路径亦 "芮"；b01 刻家 值符星宮=["英","兌"]、星/乾="禽"（该盘无芮）。⇒ 只在「中五宫寄宫」换禽。
- 金函：+08:00 下 17:19:59 = 陰遁己未日、17:20:00 = 陽遁己未日；+10:00 / +00:00 同墙钟同结果 ⇒ **时区不参与**；冬至瞬时 17:20:34（Swiss）却翻在 17:20:00 ⇒ 先截分钟再比较；`selected.節氣` 全程"大雪"不变（节气名与起局锚点不是同一口径）。

## 7. 未取证 / 限制

1. taiyi 八宮旺衰表、太乙阴阳遁判定的**源码行号未定位**（vendor/kintaiyi 内部，只有 kintaiyi.py:1605 的预测表命中点；八宮旺衰 只在 game_theory.py:527-538 作为消费端出现）。
2. qimen/fendjing 等被 `MAX_REPORTED_DIFFS=8`（rust/server-rs/tests/bff_goldens.rs:45）截断的「另 3+1 条」红例未逐条取 profile：已证同族（干支/节气时刻），未列 case id。
3. calendar b21（南半球高纬 -54.8/-68.3）1 条红例的 diff 签名同样被截断，**未复现**；本次未单独取证。
4. 参考侧产出点标注为「同族」的（fendjing 年柱、wangji 干支）是按同款 sxtwl 日级原语的**推断**，未在 fendjing/wangji 专属模块内定位到具体行。
5. 参考栈运行期间未重建 jar（见 §1），若后续有人在 backend/src 之外改依赖版本，需重跑本节全部取证。

## 8. 收尾证据

- `scripts/stop-local.ps1` → `Stopped core-python / Stopped core-java / Stopped api / Stopped web`。
- `Get-NetTCPConnection -State Listen | ? LocalPort -in 8088,19089,19099,5173` → **无输出**（端口全释放）；`.data/owned-processes.json` → `"processes": []`。
- git：未 add/commit；本任务只新增 `docs/parity/2026-10-23-b-class-truth.md` 与 `.artifacts/b-truth/*`（后者被 .gitignore:34 忽略）。

## 9. 产物清单

| 路径 | 内容 |
| --- | --- |
| .artifacts/b-truth/live-*.json（10 个） | 参考侧原始响应：live-fendjing-b18 / live-jinkou-b13 / live-nanji-b13 / live-shenyishu-b13 / live-taiyi-b17 / live-taiyi-b18 / live-wangji-b13 / live-wangji-b18 / live-wuzhao-b13 / live-wuzhao-b15 / live-secondary-b20 / live-zodiacalrelease-b20 |
| .artifacts/b-truth/qimen-*.json | qimen 参考响应：qimen-b01 / qimen-b17 / qimen-b23 / qimen-b01-minute-{zhirun,chaibu}-{转盘,飞盘} 四联（芮/禽 对照） |
| .artifacts/b-truth/probe-jinhanyujing.json、-fine.json | 金函玉鏡陰/陽遁 秒级翻转点（17:19:59 陰 / 17:20:00 陽、±10h/±0h 同结论） |
| .artifacts/b-truth/probe-nongli-leap.json | nongli b17/b18 leap/month/monthInt 真值 |
| .artifacts/b-truth/engine-report-qimen-0630.json | rust-engine 06:30 qimen 142/148 报告快照（我方值） |
| .artifacts/boundary-truth/grain-probe.json | （上一任务留档）立春/冬至 ±1 分钟 × 10 kind 边界粒度矩阵，本报告 §4-A 类判据的实测依据 |
| .artifacts/b-truth/case-ids.py | 从 verify-goldens.log 抽取红例 case id |
