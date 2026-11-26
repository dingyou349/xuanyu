# 2026-10-23 结论字段落地一致性审计（E7 / task-68）

审计对象：web/src 前端对 39 个技法 kind 的「结论字段」消费情况（后端 spec 点名字段是否原样上屏）。
本轮定位：只审计 + 接线 7 个 kind 的结论展示，不重算算法、不改后端/contract。

## 1. 口径与判定定义

- 真值源一：`scripts/conclusion-assertions/spec.json`（39 kind → 字段路径数组；qimen 例外为 `{selector:"request.params.options.qimenMode", default:[...], groups:{year:[...],golden:[...]}}`）。
- 真值源二：`scripts/conclusion-assertions/expected-all.json`（totals：kinds=39、cases=1168、rows=5500、missingValues=70、non200Cases=13）与金标 `rust/server-rs/tests/goldens/<kind>.json.gz`（本轮断言取 b01 实例：1990-01-01 12:00 +08:00、39.9N/116.4E、male）。
- 39 kind 的来源已实测确认 = `rust/horosa-contract/src/lib.rs:257` 的 CATALOG(40 条，`/rust/horosa-contract/src/lib.rs:252` 注释自述 40) **减去 lingqijing**；CATALOG 里没有 planetarium（planetarium 是 PC 源码面端点 `/planetarium/state`，不是 kind），故不存在「第 40 个 kind 缺口」。
- lingqijing 的结论真值不在 spec/expected 里：在 `web/src-tauri/test-data/lingqi-original-oracle.json`（顶层 provenance + 10 个数据键：seededCases/structuralCases/timeCases/wuCases/verseCases/corpusParityCases/parityCases/snapshotCases 等，参考 JS 对拍产出），由 rust `rust/horosa-qimen/src/lingqi_engine.rs:211/:225/:245/:261` 等测试与 `scripts/parity/lingqi-ref.mjs` 覆盖，归 D 阶段。
- 三类判定：
  - **A**：后端 spec 字段被面板直接消费并上屏（专面板或通用字段块），不做前端重算。
  - **B**：后端已产出该字段，但前端 0 命中 / 未显示（本轮修复的对象）。
  - **C**：后端有结论、前端却由本地引擎自算代偿（或该 kind 归 Python 核心包，前端只做字段直出）。
- 核查深度（防夸大）：本轮**逐字段手核 7 个 kind**（bazi / ziwei / liureng-gods / nongli / calendar / qimen / taiyi，另加 jinkou 共 8 面板）；其余 32 kind 为「渲染路径判定 + 抽样」，未逐字段核对，风险见 §7。
- 判定证据：`web/src/ModuleResults.tsx` 的 dispatch 行号 + `web/src/ResultPanel.tsx` 全屏特判 + 面板是否读 `chart.result`。

## 2. 40 行总表（39 spec kind + lingqijing）

| # | kind | spec 代表字段 | 消费形态 | 判定 | 证据（file:line） |
| --- | --- | --- | --- | --- | --- |
| 1 | analysis | result.patterns / distribution / almutem / topicAlmuten | 通用字段块 adapters["analysis"] | C（Python 核心包 astropy/astrostudy/astroextra.py，前端仅字段直出） | web/src/ModuleResults.tsx:691-696、:1000-1013 |
| 2 | astrology | result.chart.objects[].id/lon | 全屏 AstroResultStudio | A | web/src/ResultPanel.tsx:598-613 |
| 3 | bazi | fourColumns.year/day/time.ganzi、nongli.dayGanZi、**directAge** | BaZiResultStudio（三栏工作台） | A（本轮补 directAge） | web/src/ResultPanel.tsx:616-630；web/src/components/result/BaZiResultStudio.tsx:181-184 |
| 4 | beiji | result.beiji.yearStem / keValue | ShuSuanBoard | A（路径判定） | web/src/ModuleResults.tsx:976-988 |
| 5 | calendar | days[0].dayGanZi/monthGanZi/年纳音/jdn、days[4].jieqi | Calendar + CalendarAlmanacBoard | A（本轮补 yearNaying/jdn） | web/src/ModuleResults.tsx:785-791、:598-620 |
| 6 | chart3d | result.jd、bodies[0].id | SpaceChart | A（路径判定） | web/src/ModuleResults.tsx:775 |
| 7 | chunzi | result.chunzi.bazi / keValue | ShuSuanBoard | A（路径判定） | web/src/ModuleResults.tsx:976-988 |
| 8 | composite | result.chart.objects[].lon/sign | AstroOriginalDerivedPanel + 中线块 | A（路径判定） | web/src/ModuleResults.tsx:834-856 |
| 9 | draconic | result.nodeLon、positions[0].lon | AstroOriginalDerivedPanel（mode=draconic） | A（路径判定） | web/src/ModuleResults.tsx:757-763 |
| 10 | fendjing | result.fendjing.twoGanKey / judgment | ShuSuanBoard | A（路径判定） | web/src/ModuleResults.tsx:976-988 |
| 11 | geomancy | result.reading.ascendantFigure.nameZh、judge.nameZh | ModuleResults 内联（figures/reading/sections） | A | web/src/ModuleResults.tsx:888-930 |
| 12 | germany | result.midpoints[0].lon/sign | AuxiliaryChartBoard（quant 分支） | A（路径判定） | web/src/ModuleResults.tsx:809-831 |
| 13 | harmonic | result.harmonic、positions[0].lon | AstroOriginalDerivedPanel（mode=harmonic） | A（路径判定） | web/src/ModuleResults.tsx:757-763 |
| 14 | india | 由 VedicStudio 面板族消费（非 ModuleResults） | ResultPanel 全屏特判 → VedicStudio | A（路径判定；ModuleResults 旧死分支已在 E4a 删除） | web/src/ResultPanel.tsx:270-292、:652 |
| 15 | jingjue | result.jingjue.method / key | ManticNativeSourcePanel | A（路径判定） | web/src/ModuleResults.tsx:992-999 |
| 16 | jinkou | difen / yuejiang / zhanshi / **yongYao.label** / rows[0].content | JinKouBoard + ResultBlockGrid | A（本轮补 yongYao） | web/src/ModuleResults.tsx:793-808；web/src/renderers/JinKouBoard.tsx:34-37、:56-60 |
| 17 | liureng-gods | liureng.nongli.dayGanZi、**xun.旬首/旬空**、**gods.禄勋**、fourColumns.day.ganzi | LiuRenNativeBoard（本地天地盘 + 后端结论三行） | A（本轮补 xun/gods；此前纯 C） | web/src/ModuleResults.tsx:1011；web/src/renderers/liureng/LiuRenNativeBoard.tsx:87-90、:237-239 |
| 18 | lunarreturn | result.date、chart.objects[0].lon | AstroSolarLunarReturnOriginalPanel(type=lunar) | A（路径判定） | web/src/ModuleResults.tsx:750 |
| 19 | nanji | result.nanji.mode / palaceSection | ShuSuanBoard | A（路径判定） | web/src/ModuleResults.tsx:976-988 |
| 20 | nongli | result.dayGanZi/yearJieqi/**yearNaying**/**jdn**/**direct.directAge** | Calendar（local 月历 + 后端事实行） | A（本轮补三项） | web/src/ModuleResults.tsx:785-791、:598-620 |
| 21 | planetaryarc | result.arcSource、chart.objects[0].lon | AstroPlanetaryArcNativePanel | A（路径判定） | web/src/ModuleResults.tsx:746 |
| 22 | profection | result.date、chart.objects[0].lon | AstroProfectionOriginalPanel | A（路径判定） | web/src/ModuleResults.tsx:752 |
| 23 | qimen | selected.排盤方式/旬首/節氣/值符值使…（+groups.year/golden） | Qimen → QiMenNinePalaceBoard + QiMenHeroStrip | A（本轮补 排盤方式/盤式/局日/天乙） | web/src/ModuleResults.tsx:765-774；web/src/renderers/qimen/QiMenHeroStrip.tsx:185-199 |
| 24 | qizhengkin | qizheng.bazi.year_pillar、chart.ascendant | QiZhengStudio | A（路径判定） | web/src/ResultPanel.tsx:215、:642-651 |
| 25 | relocation | result.chart.chart.objects[0].lon/sign | AstroOriginalDerivedPanel（mode=relocation） | A（路径判定） | web/src/ModuleResults.tsx:757-763 |
| 26 | secondary | result.ageDays、methods[0].progressedDate | SwissProgressionPanel | A（路径判定） | web/src/ModuleResults.tsx:753 |
| 27 | shaozi | result.basic.year_gz / day_gz | ShuSuanBoard | A（路径判定） | web/src/ModuleResults.tsx:976-988 |
| 28 | shenyishu | result.shenyishu.total / totalFormula | ManticNativeSourcePanel | A（路径判定） | web/src/ModuleResults.tsx:992-999 |
| 29 | solararc | result.date、chart.objects[0].lon | AstroTrueSolarArcTransitPanel | A（路径判定） | web/src/ModuleResults.tsx:744 |
| 30 | solarreturn | result.date、chart.objects[0].lon | AstroSolarLunarReturnOriginalPanel(type=solar) | A（路径判定） | web/src/ModuleResults.tsx:748 |
| 31 | synastry | result.inner/outer.chart.objects[].id | SynastryBoard | A（路径判定） | web/src/ModuleResults.tsx:856-887 |
| 32 | taixuan | result.taixuan.guaNumber / gua.text | ManticNativeSourcePanel | A（路径判定） | web/src/ModuleResults.tsx:992-999 |
| 33 | taiyi | raw.太乙 / raw.太乙落宮 / raw.主算[0] / raw.客算[0] / taiyiPalace | TaiYiNativeBoard（本地十六宫 + 后端结论卡） | C→A（本轮补后端结论） | web/src/ModuleResults.tsx:792；web/src/renderers/taiyi/TaiYiNativeBoard.tsx:189-190、:400-406 |
| 34 | tieban | result.tieban.raw.ming_palace / verse | ShuSuanBoard | A（路径判定） | web/src/ModuleResults.tsx:976-988 |
| 35 | wangji | result.raw.干支 / 正卦、classics | ModuleResults 内联（字段块 + 经典分栏） | A（路径判定） | web/src/ModuleResults.tsx:658-662、:1014-1020 |
| 36 | wuzhao | result.number / solarTerm、positions | LiuYaoBoard + 字段块 + 快照 | A（路径判定） | web/src/ModuleResults.tsx:663、:1006-1013 |
| 37 | xianqin | result.lunar.year、xianqin.basic_info.san_yuan | XianQinPanel | A（路径判定） | web/src/ModuleResults.tsx:973 |
| 38 | ziwei | chart.lifeHouseIndex / **bodyHouseIndex** / wuxingJuText / lifeMaster / patterns[0].name | ZiWeiStudio | A（本轮补 life/bodyHouseIndex 显式显示） | web/src/ResultPanel.tsx:632-640；web/src/components/result/ZiWeiStudio.tsx:709-714 |
| 39 | zodiacalrelease | result.zr[0].sign / days | WesternTimeLordsPanel（initialMethod=zr-level） | A（路径判定） | web/src/ModuleResults.tsx:755 |
| 40 | lingqijing（不在 spec） | 10 数据键（seeded/structural/time/wu/verse/corpusParity/parity/snapshot…） | LingQiJingBoard(chart, result) | 真值来源不同：由 D 阶段参考 JS 对拍覆盖 | web/src/ModuleResults.tsx:989-991；web/src-tauri/test-data/lingqi-original-oracle.json；rust/horosa-qimen/src/lingqi_engine.rs:211/:225/:245/:261；scripts/parity/lingqi-ref.mjs |

## 3. A 类已消费（本轮逐字段手核并加断言）

- bazi：`result.bazi.fourColumns.*` 由 BaZiResultStudio 三栏盘直接渲染；本轮新增 `result.bazi.directAge` → 摘要行「起运：8.34 年（后端 directAge）」（web/src/components/result/BaZiResultStudio.tsx:181-184，渲染位 :256-258 summary-extra-line）。
- ziwei：`chart.lifeHouseIndex` / `bodyHouseIndex` 之前只被 `houses[].isLife/isBody` 间接体现（金标 houses[7] 自带两布尔），本轮补显式索引 + 宫名（web/src/components/result/ZiWeiStudio.tsx:709-714）。
- nongli / calendar：之前只显示 days[].dayGanZi / jieqi；本轮补 `yearNaying` / `jdn` / `direct.directAge` 事实行（web/src/ModuleResults.tsx:598-605，渲染 :616-620；nongli 走 result 顶层、calendar 走 days[0]，缺值不渲染也不回退本地推算）。
- qimen：`selected.排盤方式 / 盤式 / 局日 / 天乙` 此前全库 0 命中，本轮在抬头条渲染（web/src/renderers/qimen/QiMenHeroStrip.tsx:185-199，data-testid=qimen-backend-facts）。
- jinkou：`result.yongYao.label/reason` 此前只用 `rows[].isYong` 布尔，本轮显示「用神：将神（由 kinjinkou 阴阳用神规则判定）」（web/src/renderers/JinKouBoard.tsx:34-37、:56-60）。
- liureng-gods：此前 0 引用 `chart.result`，纯本地引擎；本轮加 `xun.旬首/旬空`、`gods.禄勋/日德/驿马`、`fourColumns.day.ganzi` 三行（web/src/renderers/liureng/LiuRenNativeBoard.tsx:87-90、:237-239）。
- taiyi：此前同样 0 引用 `chart.result`；本轮加「后端结论（chart.result）」卡：局式 / 太乙·落宫 / 主算·客算（web/src/renderers/taiyi/TaiYiNativeBoard.tsx:189-190、:400-406）。

## 4. B 类（后端有、前端没显示）——本轮已清零清单

| spec 字段 | 修复前证据 | 修复后落点 |
| --- | --- | --- |
| bazi.directAge | 全库 0 生产命中（仅 offlineBazi 文案 directInfo） | BaZiResultStudio.tsx:181-184 |
| ziwei.bodyHouseIndex | 全库 0 命中 | ZiWeiStudio.tsx:709-714 |
| nongli.yearNaying / jdn / direct.directAge | 0 命中 | ModuleResults.tsx:598-605 |
| calendar.days[0].yearNaying / jdn | 0 命中 | ModuleResults.tsx:603-604 |
| qimen.selected.排盤方式/盤式/局日/天乙 | 0 命中 | QiMenHeroStrip.tsx:185-199 |
| jinkou.yongYao.label | 仅 isYong 布尔 | JinKouBoard.tsx:34-37、:56-60 |
| liureng.xun.旬首/旬空、gods.禄勋 | 0 命中（面板不读 chart.result） | LiuRenNativeBoard.tsx:237-239 |
| taiyi.raw.太乙/主算/客算/taiyiPalace | 0 命中 | TaiYiNativeBoard.tsx:400-406 |

仍未消费（明确不在本轮范围）：32 个 kind 未逐字段核（§7-1）；`expected-all.json` 记录 missingValues=70（后端本身缺值，前端无法显示，非 B 类）；lingqijing 走 D 阶段另一套 oracle。

## 5. C 类与处理口径

- taiyi：面板主体（十六宫/断法/数理）仍由本地移植引擎 `web/src/platform/taiyi/compute.ts`（computeTaiyiPan）按 params 现算，**保留**（断法需要跨盘联动）；新增后端结论卡与本地派生并列，绝不以本地推算替代后端 spec 字段。
- liureng-gods：天地盘/四课/三传仍由 `web/src/platform/liureng/compute.ts`（computeLiurenCase）现算，同上；后端 xun/gods 单列显示。
- analysis：类型归 Python 核心包（astropy/astrostudy/astroextra.py），前端仅有 adapters 字段直出（ModuleResults.tsx:691-696），不做结论语义呈现，不计入 A。
- 口径：面板「缺 result 时不渲染结论、缺输入时显式标注缺什么」（沿用 E4a 三分法 degradeCopy）；不新增 fetch 直连、不伪造兜底值。

## 6. 测试与验证（真实输出）

- 新增 `web/tests/conclusion-fields-consumption.test.tsx`（6 tests）：太乙后端结论卡（陽遁三十一局 / 艮·3 / 33/10）、六壬 xun·gods·日干支、金口诀用神、奇门 selected 四字段、nongli 顶层三字段、calendar days[0] 两字段。
- 扩测：`web/tests/bazi-desktop-studio.test.tsx` +2（directAge 上屏；无 directAge 不伪造）、`web/tests/ziwei-studio.test.tsx` +1（life/bodyHouseIndex 上屏）。
- 定向结果（2026-10-23 06:11）：`npx vitest run tests/conclusion-fields-consumption.test.tsx tests/bazi-desktop-studio.test.tsx tests/ziwei-studio.test.tsx` → bazi 7 passed / conclusion 6 passed / ziwei 12 passed，exit 0。
- 类型检查（2026-10-23 06:2x，后台 job bash-25debcbe48b34b96）：`cd web && npx tsc --noEmit` → 输出为空、`TSC_EXIT=0`。
- 改动文件：web/src/ModuleResults.tsx、web/src/components/result/{BaZiResultStudio,ZiWeiStudio}.tsx、web/src/renderers/{JinKouBoard.tsx,liureng/LiuRenNativeBoard.tsx,taiyi/TaiYiNativeBoard.tsx,qimen/QiMenHeroStrip.tsx}、web/tests/{conclusion-fields-consumption.test.tsx(新),bazi-desktop-studio.test.tsx,ziwei-studio.test.tsx}。未 git add/commit（按 lead 要求由 Lead 统一提交）。

## 7. 风险 / 技术债 / 缺口

1. **32 个 kind 未逐字段核**：总表判定来自 render 路径 + 抽样，不代表这些面板已消费各自 spec 的全部路径（尤其 chart3d / composite / secondary / synastry / shuxxx 家族）。后续应把 `expected-all.json` 的 paths 做「面板源码 token 命中」自动对表，替代人工路径判定。
2. **断言只锁 b01 单实例**：1168 cases / 5500 rows 金标只取 1 例；后端改字段名/单位会同时挂（预期行为），但字段语义漂移（如 directAge 由年改日）不会被现有用例发现。
3. **「后端结论」卡缺 result 时静默不渲染**：taiyi/liureng/jinkou 在 `chart.result` 缺失时只显示本地引擎结果，读起来像已全覆盖；面板未对「后端结论缺失」显式降级提示（沿用「缺就不画」口径），这是可观测性缺口。
4. **nongli/calendar 双源**：nongli 事实来自 result 顶层、calendar 来自 days[0]；若后端把字段只放另一侧，事实行会静默消失（不报错）。
5. **lingqijing 真值口径独立**：spec/expected 不覆盖，D 阶段必须用 lingqi-original-oracle.json 对拍，不能拿本表当验收依据。
6. **qimen 仍有 selected 其余键未点名**（干支/旬空/值符值使由 NinePalaceBoard/HeroStrip 其他位显示），本轮只补 spec 点名的 4 个；若后端新增 selected 键，前端不会自动出现。
7. **analysis 属 Python 核心包**：本表 C 归类仅表示「前端字段直出」，不代表结论已被正确呈现；若产品要求报表级呈现，需新增专门面板（超出 E7 范围）。
