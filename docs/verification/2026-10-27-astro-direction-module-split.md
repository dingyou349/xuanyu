# 占星 / 星运 模块拆分 · 验证记录

日期：2026-10-27
范围：`web/src/design/{techniqueMenu,workbench}.ts`、`web/src/routes/appRoute.ts`、`web/src/App.tsx`、
`web/src/pages/technique/TechniquePage.tsx`、`web/src/pages/home/**`、`web/src/components/result/AstroResultStudio.tsx`
参考端：`astrostudyui/src/pages/index.js`、`components/astro/AstroChartMain.js`、`components/direction/AstroDirectMain.js`

## 1. 参考端拓扑（拆分依据）

参考端把两者做成**两个并列的顶层模块**（`pages/index.js:198-226` 的 `navigationPages`，同在「命」组）：

| | 占星 | 星运 |
| --- | --- | --- |
| 顶层 key | `astrochart`（`index.js:199`） | `direction`（`index.js:200`） |
| TabPane | `index.js:783-814` → `AstroChartMain` | `index.js:816-836` → `AstroDirectMain` |
| 基准盘 | 自己的输入面板 | **复用占星的** `astro.chartObj` / `astro.fields`（`AstroDirectMain.js` 每档 `value={this.props.chartObj}`） |
| 技法 | 无推运轨；右侧甲板为 信息/相位/行星+希腊点/古典/可能性/分析室/埃及 | 自己 28 档左轨（`AstroDirectMain.js:1647-2051`） |
| 持久化 | 共享 `globalSetup` / `globalSetup` 古典库 | 另有独立命名空间 `horosa.direction.pageSettings.v1` |

关键结论：**星运没有自己的引擎 kind**，它借本命盘的 kind 取基准盘；模块身份由**顶层 key** 决定，不由 kind 决定。
参考端也**不在占星里内嵌推运技法**——推运只有星运一处。

## 2. 拆分前本端的问题

本端已有 `astrochart` / `direction` 两个菜单，但星运被编码成「占星菜单的第 2 个子页 + 一个独立 `mode` state」：

- 菜单 `direction` 带 `subtabs: [本命, 星运]`，`appRoute.chartModeFor` 只在
  `menu==="direction" && subtab==="direction"` 时才给 `mode:"direction"`；
- `App` 另存一份 `const [mode, setMode]`，与 `menuId` 形成双真值；
- `TechniquePage` 在 `kind === "astrology"` 时渲染「本命 / 星运」分段开关；
- `menuForKind("astrology")` 首命中永远是 `astrochart`，于是星运板的标题/面包屑/AI 导出标签
  全部落成「占星」；`QuickTechniques` 的星运卡只传 kind，点了进占星；
- `AstroResultStudio` 把星运的 6 个推运技法（行运/次限/太阳弧/日月返照/小限）+ 法达
  当作自己的技法轨，并内嵌 `direction/**` 面板——同一批技法在两条路径各写一遍。

## 3. 改动

### 3.1 星运成为单一顶层模块

- `techniqueMenu.ts`：`direction` 去掉 `subtabs`，成为无子页签的单技法入口；
  新增 `entryHint` 字段（星运卡副标题「专业推运台」，不再误显示「直接起盘」）。
- `workbench.ts`：删除 `subtabTarget` 里的 direction 特例（已无此子页）。
- `appRoute.ts`：`chartModeFor(menu)` 只看菜单；`#direction` / `#chart/direction` 不再带伪 subtab；
  `routeHash` 对 `menu === "direction"` 同样输出 `#chart/direction`。
- `App.tsx`：**删除 `mode` state**，改为 `const mode = menuId === "direction" ? "direction" : "natal"`。
  所有 `setMode` 调用点（7 处）与 `onModeChange` 回调一并移除；`push` / 路由恢复统一按菜单落 `menuId`。
- `TechniquePage.tsx`：删除「本命 / 星运」分段开关与 `onModeChange` 属性；星运直接走 `directionContent` 分支。

### 3.2 入口统一

- `QuickTechniques`：快捷卡改为传 `(kind, menuId)`——两者 kind 同为 `astrology`，只传 kind 必然落到占星。
- `AllTechniques`：删除 `item.id === "direction"` 的 `onOpenDirection` 特例（`direction` 现在有 kind，通用路径即正确）；
  随之从 `AllTechniques` / `HomePage` / `App` 移除该 prop。
- `App.autoStartTechnique`：解析出的菜单是 `direction` 时直接进推运板（**不重算本命盘**，与参考端一致：
  星运复用当前档案/已算盘面，只有各面板自己的目标日期会发起预测请求）。

### 3.3 星运自己的模块身份

- `App.tsx`：`topBarKindLabel` 在同一 kind 被多个模块复用时（`menuForKind(kind).id !== activeMenu.id`）
  取当前菜单名，星运板不再顶「占星星盘」标题。
- 星运板页头沿用「星运推运」，路由 `#chart/direction`。

### 3.4 占星回归纯本命

`AstroResultStudio`：

- 技法轨从 11 档收敛为 4 档：`本命盘 / 六种派生与向运 / 七种古典度数 / 双人合盘`；
  移出 `transit / progression / solararc / solarreturn / lunarreturn / profection / firdaria`
  （星运 28 档已全部覆盖，见 `directionConstants.ts`）。
- 随之删除：面板驱动型时间步进条（`PANEL_OWNED_TIME_TECHNIQUES` / `STEPPER_MODE_TAGS` /
  `STEPPER_STEP_BUTTONS` / `referenceNow`）及其 4 个 `direction/**` 面板 import。
- 底坞从 5 档收敛为 `本命 / 合盘`，保留「🪐 专业星运」跨模块入口（参考端 `AstroChartMain.js:1012-1022` 同款）。

## 4. 验证

### 4.1 自动化

| 门 | 结果 |
| --- | --- |
| `npx tsc --noEmit` | 通过 |
| `npx vitest run`（web 全量） | **546 文件 / 全通过** |
| `npx vite build` | 通过 |
| `scripts/audit/ui-unification.mjs --check` | 5 门全 PASS（原生 `<button>` 1021 → 1017，文档已重生成） |
| `scripts/audit/technique-dod.mjs --check` | 7 门全 PASS |

测试改动（都是拆分口径的显式化，不是放宽断言）：

- `design-technique-menu.test.ts`：8 组子页签菜单 → 7 组；单技法入口 19 → 20；
  删除「星运子页可无 kind」的例外，改为「每个子页签必须有 kind 或 page」。
- `subtabs-strip.test.tsx`：新增「占星 / 星运都是无子页签的独立模块」断言；
  星运档位测试翻转为「星运模块没有页内子页签条」；键盘测试改用辅盘 12 档（ArrowLeft 从首档环绕到末档）。
- `interaction-contract-deeplink.test.tsx`：7 菜单 / 57 档；删除 direction 的 mode 深链特例断言。
- `menu-reachability.test.tsx`：direction 期望改为 `step: input`、无 subtab；
  「星运子页」用例改为「点星运菜单项直接进推运板」。
- `home-page.test.tsx`：占星卡断言补菜单 id；新增星运卡断言（`astrology` + `direction`）。
- `astro-result-studio-technique-rail.test.tsx`：整体重写——钉住技法轨恰为 4 档、
  且行运/次限/太阳弧/返照/小限/法达**不得**再出现在占星轨与底坞；钉住占星内不再有面板驱动型步进条。
- `aizhanxing-ux-features.test.tsx`：技法原地切换用例改用「派生」档。

### 4.2 浏览器实测（内置浏览器，1600×1000）

| 场景 | 期望 | 实测 |
| --- | --- | --- |
| 进入占星 | 无「本命 / 星运」分段开关 | ✅ `hasSegmented=false` |
| 占星技法轨 | 4 档 | ✅ 本命盘 / 六种派生与向运 / 七种古典度数 / 双人合盘 |
| 占星底坞 | 无行运/次限/太阳弧 | ✅ 本命 · 合盘 · 专业星运 · 笔记 · AI助手 |
| 占星时间步进条 | 不存在 | ✅ |
| 点底坞「专业星运」 | 进星运板 | ✅ `#direction`，标题「星运推运」，左轨 28 档，无页内子页签条 |
| 星运板「返回本命盘」 | 回占星模块 | ✅ `#chart/input/astrochart`，标题「占星」 |
| 首页星运快捷卡 | 进星运板（不是占星） | ✅ `#chart/direction`，28 档 |

## 5. 后续（本轮已补齐）

### 5.1 星运操作手册

- 菜单表新增 `helpKey?: string`；`direction` 菜单标记 `helpKey: "direction"`。
- `helpRegistry` 注册 `direction → DirectionHelpDoc`，并在标题兜底里加 `direction: "星运推运"`。
- `TechniquePage` 新增 `helpKey` 属性，`HelpSheet` 用 `helpKey ?? kind`；
  `App` 传 `helpKey={activeMenu?.helpKey}`。
- 回归：`help-entry-wired` 新增「星运 helpKey 覆盖引擎 kind」用例；
  `help-manuals` 的标题表补 `direction`。

### 5.2 占星右栏页签

参考端 `AstroChartMain.js:113-205` 的 7 个 TabPane 是
**信息 / 相位 / 行星 / 古典 / 可能性 / 格局 / 埃及**（`格局` 档渲染 `AstroAnalysisLab`）。

本端原本 7 档顺序全对，只有第一档叫「盘面」。已改为「信息」，`astro-note-tab` /
`astro-egypt-lunation-original-source` 两处断言同步锁前七档顺序。
其后「解读 / 笔记 / 批注」是本端自有的 AI 与笔记面，参考端没有对应 TabPane，保留。

### 5.3 星运 28 档

`DIRECTION_TECHNIQUES` 的 key + 中文名与参考端 `AstroDirectMain.js:1647-2051` 的
28 个 TabPane **逐项、同序**一致（此前只断言了 28 个长度与部分 key 存在）。
`direction.test.tsx` 新增逐项对照断言，不再依赖抽样。
28 档在 `AstroDirectBoard` 的主舞台里各自接到独立真实面板（无占位、无 fallthrough），
但每档面板内部控件与取数口径未逐项核对（见下）。

## 6. 逐项对照（第三轮：占星右栏 + 星运 28 档）

两个方向各做了一次逐项比对（参考端 vs 本端，含 file:line）。下面只记**已修**与**待办**。

### 6.1 占星右栏 · 信息 tab（字段级）

参考端 `AstroInfo.js:1075-1139` 的 summary 分支是本端该页的单一真值。已修：

| 项 | 修前 | 修后（= 参考端口径） |
| --- | --- | --- |
| 地点 | 读 `params.name`（本端 Params 无此字段）→ 永远「未命名地点」 | `result.params.pos → params.cityName → params.place` |
| 出生时间 | 只用输入 date+time | `result.params.birth` 优先 |
| 时区 | 加 `UTC` 前缀 | zone 原值（参考端 `chart.params.zone \|\| fields.zone`） |
| 名称 | `命盘 · <名>` | 盘名原值，缺省「本命盘」 |
| 宫制 | 标签「宫制」 | 标签「宫位制」 |
| 缺值 | 中文长句（「未提供出生时间」等） | 统一 `--` |
| 宫制回退 | 无 | `houses[0].hsysFallback` → 「⚠ 极区该制无解 · 已回退 X」 |
| 主星 | 符号 + 名，回退中文长句 | 只中文名，缺值 `--` |
| 命主星 1R | `♂ 火星 · 第9宫 · 射手座` | `♂ · 落9宫 · 射手座` |
| 四元素/三形态卡 | 有（且把 Asc/MC 等计入，数错） | 移除（参考端无此卡；分布由「格局 › 分布权重」负责） |

实测（内置浏览器）：`名称 我的命盘 / 出生时间 1990-01-01 12:00:00 / 地点 杭州 / 时区 +08:00 / 黄道 Tropical / 宫位制 Alcabitus`，
`主星 月亮 / 金星`，`命主星 1R ♂ · 落9宫 · 射手座`。

### 6.2 占星右栏 · 其余页签

- **行星**：卡片集合改为原版 `AstroConst.LIST_OBJECTS`（此前把 Asc/MC/Desc/IC 与派生中点也出了卡）。
- **相位**：补上「宫头相位 / 点位相位 / 中点接触」三组（原版 `AstroAspect.js:386-413`，
  取 `result.extraAspects.{cusps,lots,midpoints}`，无字段则整段不渲染）。
- **古典**：七气候带此前恒显示「未取数：出生纬度」——`readLatDeg` 只认 `params.lat`，本端参数名是
  `latitude`。已在调用点按 `fields.lat.value` 形状补入（**未改 vendored 文件**，其 sha256 账本不变）。

### 6.3 星运 28 档 · 请求契约

逐档核对了「档位 → 面板 → 原生 method → 参数键」。档位清单此前已对齐；本轮发现并修掉三处
**会让 web 通道直接报错**的请求体缺陷（`rust/horosa-contract/src/astro_predictive.rs::target_moment`
要求 `targetDate`；`givenyear` 直接读顶层 `datetime`）：

| 档 | 修前 | 修后 |
| --- | --- | --- |
| 流年法 `givenyear`→`transits` | 不传 `datetime` → 后端「参数非法：transits 需要 datetime」 | 传 `datetime = "<targetDate> <targetTime>"` |
| 太阳弧 `solar_arc` | 默认 age 模式只传 `targetAge`（web 契约不认） | age 模式就地换算 `targetDate`（出生日 + N 年），同时保留 `targetAge`（桌面旧引擎用） |
| 行星弧 `planetary_arc` | 只传 `datetime`（web 契约要 `targetDate`） | 同时传 `targetDate`/`targetTime` |

三档的容许度键统一为契约白名单 `asporb`（`orb` 仅保留为面板显示态）。
`tests/direction-given-year-three-charts.test.tsx` 新增两条断言钉住 `datetime` / `targetDate` / `asporb`。

### 6.4 星运 28 档 · 仍未修（按优先级）

- **P2 未接后端**：`persiandirected`（参考端 `/predict/persianchart`）、`profection`
  （`/predict/profection`）本端仍是纯前端实算；两条原生路由都已存在，可直接接。
- **P3 数据契约不同**：`ephemeris`（我们按月表，参考端是事件列表 `ingresses/stations/lunarPhases/eclipses`）、
  `returntimeline`（无 `/astroextra/returns` 等价物，改用 `planetreturn` + `solar_lunar_return` 扇出）、
  `zodialrelease`（方法为 `western/timing/compute`，`stopLevelIdx` 默认 1 vs 参考端 3）。
- **P3 选项未透传**：`primarydirchart` / `primarydirsphere` 调 `pd_sky_geometry` 时不带任何 `pd*` 配置，
  用户在其它页选的 PD 方法/时限这几个页签拿不到。
- **P2 古典「状态」缺行星状态盘**：参考端在「状态」节挂一个 `AstroLifespan parts={['status']}` 实例；
  本端 `AstroLifespanPanel` 没有 `parts` 切分，只在「寿命」节整体渲染。

## 8. 第四轮：把上轮列出的缺口逐条修掉

### 8.1 已修

| 项 | 改动 | 证据 |
| --- | --- | --- |
| 波斯向运未接后端 | `horosa-service::predict_native_method` 新增 `persianchart` 分支（复用 `horosa_contract::astro_predictive::persianchart`，与 `/predict/persianchart` 同一实现）；面板改为经 `astro_predictive_native` 取盘，age→`datetime` 换算，`asporb/rateKey/direction/nodeRetrograde` 按契约上送 | `rust/horosa-service/src/lib.rs`（新增分支 + 缺 datetime 的 400 断言）；`web/src/direction/AstroPersianOriginalPanel.tsx` |
| 小限法未接后端 | 推进盘改由 `profection` 原生方法产出（与参考端 `/predict/profection` 同实现）；年龄/宫位/限主星等**摘要**仍本地实算（参考端 `profectionSummary` 同口径），不再在客户端重算旋转 | `AstroClassicalDerivedOriginalPanels.tsx`；`module-results-direction-rich-panels` 断言已翻转为「必须走原生」 |
| 古典「状态」缺行星状态盘 | `AstroLifespanPanel` 补 `parts` 契约：`status` 单独挂在「状态」节，其余留在「寿命」节（两处各一实例，与参考端 `AstroInfo.js:1245` 一致） | `astro-classical-ia-order` / `astro-classical-panels` 全绿 |
| 主限法盘/天球不带 PD 配置 | 两面板改用 `readOriginalPdSettings(chart, chartParams)`（与「主限法」表同一份随盘设置），把 `pdProjection/pdFrame/pdFramework/pdTimeKey/pdtype/pdDirect/pdConverse/pdAntiscia/pdTerms/pdParallel/pdRaptParallel/pdYears/pdSignificators/pdPromissorTypes/termsVariant` 一并上送 | `AstroPrimarySkyOriginalPanels.tsx` |
| 黄道星释默认层级 | `stopLevelIdx` 默认 1 → **3**（L1–L4），对齐参考端 `AstroZR.js:361/442` | `western-time-lords-native` 断言更新 |
| 星历事件契约 | 由「`ephemeris_events` + `transit_window` 两次调用、食相标成后端无能力」改回**单端点 `astroextra/ephemeris`**（参考端 `AstroEphemeris.js:213` 同一契约），五路事件（入座/留站/月相/**食相**/行运相位）一次取回 | `direction-swiss-exact-events-original` 断言更新为单端点 + 食相表存在 |
| 右栏文案 | 相位「映点 · 反映点」→「映点 / 反映点」；可能性去掉多余分节头、空态改「暂无可能性数据」；埃及五处小节名改参考端原样（`旬名录` / `星钟(E4)·{label}` / `数字占(E7)` / `吉凶日历(E8)` / `民用历 / Sothic(E2)`） | 各对应测试已同步 |

### 8.2 回归轴（本轮已补齐）

参考端走单端点 `/astroextra/returns`（`astroextra.py build_return_timeline`，`{startYear,count}`）。
本轮在 `horosa-service` 加 `returns` 方法：逐年以当年 1/1 为种子调契约层 `solarreturn`/`lunarreturn`
（与参考同一实现），聚合成 `{rows:[{year,solarReturn,lunarReturn,solarAsc,lunarAsc}]}`
（`solarReturn`/`lunarReturn` 是带 `datetime` 的对象，`*Asc` 是返照盘里真实的 Asc 对象）。
面板改为**单次调用**，取代此前前端 2×count 次往返。

实测（本机服务真实 HTTP）：

```
returns startYear=2024 count=2 →
[(2024, '2024-01-01 18:15:23', '2024-01-14 09:31:17', 343.09),
 (2025, '2025-01-01 00:01:01', '2025-01-03 21:15:09', 72.31)]
```

浏览器实测「星运 › 回归轴」：表内逐年给出真实返照时刻与两上升（例：2026 年
`2026-01-01 05:46:56` / `2026-01-21 12:34:57`，上升「射手 23°30′ / 金牛 22°49′」），无报错。

### 8.3 本轮的后端验证与工具链事故

**验证结论：Rust 侧现在编译通过且单测全绿。** `cargo test -p horosa-service --lib` =
**29 passed, 0 failed**（含新增的 `persianchart` 成功/缺参两路、`returns` 逐年行形状与真实 Asc、
`astroextra/ephemeris` 五路事件断言）。三条新链路另外用真实 HTTP 调过：

- `persianchart` → `ResultCode 0`，回 `{date, rateKey, direction, ageYears, chart.objects}`；
- `returns` → 见上；
- `astroextra/ephemeris` → `{ingresses:1, stations:0, lunarPhases:5, eclipses:1}` ——
  **食相确实有**，此前面板标注的「本机后端无能力」是错的，已在 8.1 修掉。

**工具链事故（重要，影响本机今后任何 clean 构建）**：清 `target/` 后，MSVC `cl` 的任何
干净 C 重建都失败，真实报错是
`cl : Command line error D8050 : 无法执行 c1.dll : 未能解析命令行分号记录`（cc-rs 只回显
stderr，而 MSVC 把错误写 stdout，所以表面看是「exit 2 + 空 stderr」）。已排除：头目录
（手工用完全相同参数在 vcvars64 下编译成功）、PATH 过长、TEMP/TMP、INCLUDE/LIB 内容、
清空 Git Bash 类 Unix 变量、最小化环境变量块、`-Z7` 调试信息。

**本次采用的绕行**：用 `clang-cl`（`CC=clang-cl`、`AR=llvm-lib`、`CC_PREFER_CLANG_CL_OVER_MSVC=1`）
交叉构建。产物功能已用 29 个单测 + 8 个 storage 集成测试（含真实文件库建表/重开）+ 真实 HTTP 验证，
SQLite、瑞士星历、全部新增端点均正常。

**两个环境问题的最终结论**：
1. **MSVC `cl` 的 D8050 未根治**（本机 VS 18 预览工具集 14.51 的干净 C 重建）。
   已提供可复现的绕行脚本 **`scripts/build-rust-service.ps1`**：默认用 clang-cl 构建 C 依赖，
   `-Test` 会连带跑两组测试。实测 `powershell -File scripts/build-rust-service.ps1 -Test`
   → **29 passed + 8 passed**，产物可直接服务真实流量。`-Msvc` 可切回纯 MSVC 复现该问题。
   已排除的变量（都做过对照实验）：头目录（同一命令行手工跑成功）、PATH 长度、TEMP/TMP、
   INCLUDE/LIB 内容、Git Bash 变量、最小环境块、`-Z7`、jobserver 变量、沙箱、工作目录、
   参数传递方式（逐参数 vs 整串）。**根因仍未定位**，属本机工具链问题。

2. **服务用默认数据目录启动失败 —— 是排查时的误用，不是缺陷。**
   本项目的数据目录由 `scripts/start-local.ps1:118` 设为 `<repo>/.data`；
   我手工启动时没带 `HOROSA_DATA_DIR`，于是落到 `%APPDATA%\Horosa` 那个**与本项目无关的旧库**上。
   带上项目的数据目录后启动正常（`health: 200`）。为保留原档案，已把 `%APPDATA%\Horosa\horosa.db`
   **复制**（未移动）到 `<repo>/.data/horosa.db`。

## 9. 第三轮验证（占星右栏 + 星运 28 档）

| 门 | 结果 |
| --- | --- |
| `npx tsc --noEmit` | 通过 |
| `npx vitest run`（web 全量） | **546 文件 / 全通过** |
| `npx vite build` | 通过 |
| `ui-unification --check` | 5 门全 PASS |
| `technique-dod --check` | 7 门全 PASS |

测试同步：`astro-natal-no-fabricated-results`（缺值口径改 `--`、时区去 UTC 前缀、`落9宫` 格式）、
`archive-ui-{save,history,cloud}`（盘名现在同时出现在页头与「信息 › 名称」，锚点判定改为「至少一处」）、
`astro-egypt-lunation-original-source` / `astro-note-tab`（页签顺序锁定含「信息」）。

## 10. 计算契约参数收敛（星运「本地计算服务不可用」的根因）

### 10.1 现象与根因

星运「恒星推运」页签报 `[TauriBridge] 本地计算服务不可用（calculate_chart：请求参数不正确）`，
星运基准盘也一直取不到。根因有**两层**，都在前端：

1. **多带键**：`/api/v1/calculate` 与 `/charts/calculate` 是同一份严格契约，params 只收
   `date/time/zone/latitude/longitude/gender/hsys/zodiacal` + 该 kind 声明过的 `options`；
   `rust/horosa-contract/src/lib.rs:364 only_fields` 对**多出来的键整体拒收**（不是忽略）。
   而星运面板传的是 `buildVerifiedAstroRadix()` 的富参数
   （`lat`/`lon`/`birth`/`cityName`/`place`/`siderealAyanamsa`/`userAyanT0`/`userAyanDeg`）。
2. **date 格式**：契约 `check_date`（`lib.rs:376`）要求严格 ISO（第 5、8 字节必须是 `-`），
   而内部参数是 `1990/02/07`。`buildRadixParamsFromProfile` 的注释里早已记过这个坑，
   但只修了档案那条路径，面板路径漏了。

对照实测（本机服务）：

```
8 个规范键 + date=2005-08-14   → 200
同样的 8 键但多一个 lat/birth/… → 400 请求参数不正确
8 个规范键但 date=2005/08/14   → 400 请求参数不正确
```

### 10.2 修法（单一真值源）

新增 `web/src/platform/calculateContractParams.ts`：`CALCULATE_PARAM_KEYS` +
`sanitizeCalculateParams/Body`（键白名单 + `options` 按 kind 的 optionFields 裁剪 +
gender 归一 + **date 归一成 ISO** + time 补秒）。两处 HTTP 出口共用：

- `api.ts` 的 `/charts/calculate`（原来就在用，改为引用同一实现，行为不变）；
- `tauriBridge.calculateChartNative` 的 `/api/v1/calculate`（**本次修复点**，
  之前完全没裁剪 → 4 个调用点全部受影响）。

原生 Tauri 命令与离线兜底仍用完整 body（那里不做白名单）。

**为什么不是把契约放宽**：参考端 `/chart` 的入参确实是扁平大包
（`models/astro.js:480 fieldsToParams`），但本仓的 Rust 契约是刻意收窄的，金标与
`technique-dod` 门都钉在它上面；按「前端向契约收敛」修，既恢复功能又不触碰金标。

### 10.3 验证

- 新增 `web/tests/calculate-contract-params.test.ts`（6 例）：只发白名单八键、富参数被裁、
  astrology 的 options 整包丢弃、声明过 optionFields 的 kind 只留声明键、date/time 归一、纯函数不改入参。
- 浏览器实测：恒星推运页签**报错消失且星盘正常渲染**（`hasBridgeErr:false, hasWheel:true`）。
- 全量：`tsc` 干净、**547 个测试文件全通过**、`vite build` 通过、UI 棘轮与 DoD 门全 PASS。

## 11. 模块化测试入口（迭代效率）

`node scripts/test-technique.mjs`（根 `package.json` 里另有 `test:tech` / `test:changed` / `test:full`）：

| 命令 | 范围 | 实测 |
| --- | --- | --- |
| `test:tech ziwei` | 该技法的同名测试 | **11 文件 / 112 例 / 15s** |
| `test:tech ziwei --related` | 再按 import 图补漏 | 179 文件 / 4m39s |
| `test:changed` | 按 git 改动走 import 图 | 视改动而定（当前 110 个改动文件 → 96 文件） |
| `test:full` | 全量 | 547 文件 / 约 4.5 分钟 |

`--plan` 只列选中的文件不跑，便于确认。

**准确度边界（写进脚本头注，避免误用）**：`related` 只覆盖「import 了被改文件」的测试，
**不**覆盖按文本扫描源码的测试（逐字账本 sha256、UI 棘轮、technique-dod）与后端 Rust 测试。
所以迭代期用技法模式，**提交前仍须全量 + 三道门 + `build-rust-service.ps1 -Test`**。

另记一条本仓的客观限制：`App`/`ResultPanel` 几乎 import 了所有面板，因此任何面板改动都会
**传递**影响大批测试（实测 ziwei 用全部源文件做种子 → 199 个测试文件），
所以 `--related` 的收益有限，日常以「同名测试 + 全量收口」为主。

