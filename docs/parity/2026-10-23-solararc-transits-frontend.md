# 太阳弧 / 流年前端适配（solar_arc / transits 金标新形状）

> task-109 · 真值源：`rust/server-rs/tests/endpoints/predict-native.json.gz` 的 `b01-t0-solar_arc` / `b01-t0-transits`。写域三文件（面板 / 适配层 / 单测）+ 本报告；未 commit。

## 一、新旧回包形状对照

| 键 | `solar_arc` 金标 | `transits` 金标 | 旧扁平形状（兼容保留） |
| --- | --- | --- | --- |
| 顶层 | `date, chart, natalChart, lots` | `date, pos, chart, dirParams, lots, dirChart` | `arc, positions, aspectsToNatal, target, natal, sourceYearLength` |
| 推运盘 | `chart.objects[31] + chart.aspects[31]`（**无 houses**） | `chart`（表格用） + `dirChart.chart`（完整天象盘 houses[12]） | `positions[]` |
| 本命盘 | `natalChart.chart.{hsys:"Whole Sign", houses[12], objects[31], isDiurnal}` | **无 natalChart** | `natal.chart` |
| 相位 | 嵌套 `{directId, objects:[{natalId, aspect, delta}]}` | `dirChart.aspects` 为 object 映射 | 扁平 `aspectsToNatal` |
| 阿拉伯点 | `lots[33]`：`{id, type:"Arabic Part", lon, sign, signlon, house:"House11"}`，**无 natalLon** | `lots` | `natal.lots[].natalLon` |

## 二、面板 `web/src/direction/AstroTrueSolarArcTransitPanel.tsx`（275→390 行）

- 类型 `Result`（:29-52）同时声明新形状与旧扁平键；保留旧键是为让 `tests/direction-given-year-three-charts.test.tsx`、`tests/module-results-direction-rich-panels.test.tsx`、`tests/astro-direction-source-preserving-radix.test.tsx` 不改也绿。
- **arc 不编**：`solarArcOf(points, natalPoints, given)`（:75-91）只取 `chart.objects` 与 `natalChart.chart.objects` **同 id** 的 `wrap180(lon−natalLon)`，排序取中位数，返回 `{value, pairs, spread, computed}`；回包自带旧 `arc` 时 `computed=false` 直接用（:76）；同 id 对不上且无 arc → `null` → 摘要显示 `—` 且 :296-298 `role="status"` 说明。
  - 实测：Moon 推运 `6.1768149161846395` / 本命 `328.7886292810519`；31 点同 id 差中位数 `37.388185635132686`，极差 <1e-13（整体旋转）。
- 双圈 `AstroReturnComparisonWheel`（:305-307）：内 `points` / 外 `natalPoints`；因 `solar_arc` 回包 chart 无 houses，内圈宫头 = 本命 houses 按同一弧角旋转 `((lon+arc)%360+360)%360`（`arcHouses` :155-159），:308-311 明写来源「内圈宫头 = 本命 houses 按同一太阳弧角 X° 旋转（原生回包未自带 houses）」，不冒充原生宫位。
- 阿拉伯点表（:319-330）：改名「太阳弧阿拉伯点旋转对照表」；列 = 阿拉伯点 /〔本命黄经〕/ 太阳弧黄经 / 本命宫位；**本命黄经列仅 `hasLotNatalColumn` 时渲染**（:174，`lotNatalLons` :162-173 先本命点同 id、再旧 `natal.lots[].natalLon`，都无 = null），否则 :329-331 说明「故「本命黄经」列不显示（不填 0）」。
- 流年三盘（:337-365）：天象盘用 `dirChart.chart`（`transitChart` :40-42）；「原命盘 / 对比盘」tab 仅 `natalPoints.length>0` 时出现（:346）；无本命盘时 :365 显示 `role="status"`「行运回包不含本命盘（transits 只有 chart/dirChart 天象盘），原命盘不可绘制。」
- 目标时间 `targetOf`（:56-66）：旧 `target` 优先，否则拆 `date:"YYYY-MM-DD HH:mm:ss"`；行运改日期/时间即时 `invoke` 重算。

## 三、适配层 `web/src/ai/original/predictive/panelAdapters.ts`（61→88 行）

- `dirResultFrom(panelResult)`（:34）搬成原版 `dirChart` 结果形状：chart = `panelResult.chart || panelResult.dirChart?.chart || panelResult.dirChart`（:37-40）；houses = `chart.houses` → `dirChart.chart.houses` → `[]`（:43-48，不编宫位）；aspects 优先**金标嵌套**原样搬运，回落旧 `aspectsToNatal`（a→directId、b→natalId、orb→delta，:51-70）。
- 文件头 :1-20 写明两种金标形状与「只做键名/容器搬运，不产生任何数值」；`natalChatObjFrom` / `profectionParams` 未动。

## 四、测试 `web/tests/direction-solararc-transits-swiss-original.test.tsx`（138→207 行，7 例）

1. arc = 同 id 中位数：`/37.38819°/`（两处故 `getAllByText`）、`/由 2 个同 id 点黄经差取中位数/`、`/极差 0.000000°/`、目标本地时间回显、改年龄 → invoke `{targetAge:45, zone:"+08:00", date:"1990/01/01"}`（:54）。
2. 非硬编码证明：两次 mock 黄经整体 +10 → 摘要 `37.38819`→`47.38819`，并断言 `targetDate 2026-10-15 / targetTime 15:20:30 / dirZone +11:00 / nodeRetrograde true` 真实下发（:71）。
3. 33 lots 新形状：62 → 关「全部中点」36 项；`[data-chart="太阳弧"][data-body="MoonSun"]` 黄经 `274.600000`；表名 + 33 行；无本命黄经列（:102）。
4. 同 id 对不上且无 arc → `/太阳弧角显示「—」，不填猜测值/`，且不出现「内圈宫头 = 本命 houses」说明（不画假宫头，:128）。
5. 流年：用 `dirChart.chart` 画天象盘；`queryByRole("tab",{name:"原命盘"})` 为 null；改行运日期触发 invoke（:139）。
6. 行运 28 项 + 嵌套 `directId` 相位摊平后每星不截断；五相与附加交角真实下发（:164）。
7. 网页环境（`state.tauri=false`）仍发 RPC；`chart=null` → `/缺少真实本命星盘/`、无 transits 调用、无 table（:196）。

## 五、门禁实测

- `cd web && npx tsc --noEmit` → **最终 EXIT=0**（`.artifacts/tsc-t109-final.log`）。过程中曾 EXIT=2，9 条错全在 `web/src/direction/AstroSolarLunarReturnOriginalPanel.tsx`（:261/:262/:265/:347/:348/:351，`ReturnSide` 缺 searchAyanamsa / renderedReturnLongitude / returnLongitude / secondReturn）——该文件属 task-110（web-shell）并发写域，其修完后归零；本任务三文件全程在 tsc 日志零命中。
- `npx vitest run tests/direction-solararc-transits-swiss-original.test.tsx` → 1 file / **7 passed**；相邻回归 4 files / **32 passed**（given-year-three-charts、module-results-direction-rich-panels、astro-direction-source-preserving-radix、ai-snapshot-predictive）。
- `node scripts/audit/renderer-dod.mjs --check` → 先 FAIL（看板 drift：solararc 面板符号行 38→94、solarreturn/lunarreturn 取数 calc-hook→native-rpc、planetaryarc :28），`--write` 后 **`CHECK OK: 8 门全通过，看板未漂移（138 行）`**；diff 仅 `docs/parity/2026-10-23-renderer-dod-board.md` 4 行。
- 全量 vitest（`npx vitest run`，日志 `.artifacts/vitest-t109-full2.log`）：`Test Files 1 failed | 534 passed (535)`、`Tests 1 failed | 4685 passed (4686)`、`Duration 734.65s`、EXIT=1。本任务文件 **7/7 全过**；唯一失败 `tests/xuanshi-12-subpages.test.tsx`（断言 /收录历代正史天文志 27,196 条天象实录/ 找不到，该文案已被提交 0f3276f「去掉界面文案里的「原版」对比表述」删改而未同步断言），与本任务无关（未触碰 `web/src/xuanshi`）。
- 期间一次 run 恰逢 task-110（web-shell）改动中途（`.artifacts/vitest-t109-full.log`）：5 files / 11 tests 失败，全部落在其 4 个文件（planetaryarc、return ×3、snapshot-registry 挂载的返照时间轴）；其修完后重跑即上一条，零残留。
- 基线：E14 时 8 files / 9 tests 失败；当前 1 file / 1 test 且非本任务面。

## 六、遗留 / 风险

1. **arc 依赖同 id 点集**：后端若改推运盘 id 命名，`solarArcOf` 退化为 `—`（诚实但功能降级）；需金标固定 id 契约或映射表。
2. **本命黄经列是数据债**：`lots` 无 `natalLon`，且 33 个 Pars id 与本命 31 点 id 交集为 0（实测），该列常隐；面板只说明不补算。
3. **solar_arc 无 houses**：内圈宫头由本命 houses 旋转推导，属**推测性呈现**（UI 已标来源），与原生 `AstroGivenYear.js` 宫位口径的一致性未经金标验证。
4. **transits 无 natalChart**：行运视图无法画原命盘/对比盘；若产品要双盘对比需后端补 `natalChart`。
5. **并行写域冲突**：`AstroSolarLunarReturnOriginalPanel.tsx` 等 5 文件被 task-110 并发改动致 tsc 红，越界不可修；合并后须重跑 tsc + 全量 vitest。
