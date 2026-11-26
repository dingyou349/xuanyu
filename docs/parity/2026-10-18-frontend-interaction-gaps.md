# 2026-10-18 前端交互与功能对齐审计（逐菜单 · 基线＝星阙端源码）

- 审计员：audit-frontend-parity（只读审计；本轮**未修改任何源码**，未做任何 git 操作）
- 基线：原版 `Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b.../astrostudyui/src`
- 移动端：`web/src`（HEAD 工作区，含他人未提交 WIP 三件套，本轮不依赖、不改动）
- 判定口径：**完整**＝原版页签/关键交互有对应且算法+数据+渲染三要素可指认；**部分**＝主体在但缺页签/缺交互/形态降级；**缺失**＝零实现；**死入口**＝入口在而点开无结果/被引擎拒绝；**孤儿**＝引擎或面板在而 UI 无接线。
- 旧文档 `docs/parity/2026-10-17-parity-recheck-all-menus.md` 顶部「〇之七 批次 8/9」为最新已修事实（本轮据此**不重复审计**已收口项），其下方「一、总览」为更早旧结论，本文一律以代码实证为准。
- 本文所有结论均来自 `grep`/`read` 源码；标 **⚠未核实** 的条目为时间预算内未逐行确认者，见第 4 节。

---

## 0. 结论摘要

1. **引擎层与数据层已高度忠实，前端"最后一段交互"明显落后。** 本轮全库检索未发现 MOCK/示例数据冒充结果（`web/src` 中 `mockData|sampleData|假数据` 命中的都是注释级说明与 fail-closed 文案），空态普遍写「未取数」——**不存在造假型缺口**。缺口集中在"页签没做出来/按钮没有接线/同一技法两套界面"。
2. **原版 27 一级菜单 + 3 隐藏主 tab 在移动端被重组成"侧栏 9 项 + 4 境界 60 技法网格"**（`AppSidebar.tsx:22-129`、`domainRegistry.ts:20-181`）。原版各菜单的**二级页签**普遍降级为「一个技法 tile」或「面板内竖排分节」。这既是产品选择，也正是用户"跟星阙端差异很大"的根因：原版是**三栏 + 多页签工作台**，移动端多为**单列长卷**。
3. **最刺眼的一处死交互：占星工作台的"技法原地秒切轨"。** `AstroResultStudio.tsx:153-227` 的 11 个 pill 与 `:507-524` 的 8 个 dock pill 中，只有 法达/派生/古典/合盘 真正切换内容（`:290-292`、`:408-412`）；**本命/行运/次限/太阳弧/太阳返照/月亮返照/小限 点击后主舞台恒为本命盘**，仅弹时间步进条；时间步进也只对 `natal|transit` 触发重算（`:124-139`、`:600-602`）。用户看到的是"点了没反应/结果还是那张盘"。
4. **有四处"引擎/数据在、UI 没接"的孤儿，属于"半成品型假可用"：**
   - `platform/liuyao/liuyaoReference.js`（8.4KB 原版参考诀表）**全库零引用** → 原版六爻「参考」页签缺失（另 `platform/liuyao/data/liuyaoJiangRef.js` 同为 0 引用）；
   - `platform/calendar/tongshuSchools.js`（通书择日五派注册表：董公/奇门叠数/三垣列宿/天元乌兔/三元玄空 + `needs` 按需显隐 + 设置持久）**零引用** → 黄历「通书择日」在 `CalendarAlmanacBoard.tsx:190-199` 用自写 `TONGSHU_VIEWS` 常量代替，五派参数控件（用事/三垣用事类/仙命年）缺失；
   - `renderers/TaiYiBoard.tsx`（含 `TaiYiSourceDerivedPanel`）在 `ModuleResults.tsx:6` 被 import，但**从未被 render**（`kind==="taiyi"` 只走 `TaiYiNativeBoard`，`:634`）→ 原版太乙「概览」衍生面板成死代码；
   - 原版「其他(卜)」的 皇极轨策/小六壬/飞宫小奇门 无技法条目，只能靠 `MobileTechniquesPage.tsx:289-294` 折叠 `<details>` 进入，且面板非 Tauri 直接拒绝（`OtherDivinationSourcePanel.tsx:25`）。
   其余零引用死文件（非功能缺口，建议随版本清理）：`renderers/astroEgypt/Egypt{CivilCalendar,ClockNumbers,DecanImages,DecanSource}Original.ts`（埃及页实际消费的是 `egyptian*.js`）、`renderers/tarot/engine/settingsMap.js`、`theme/appleHigConfig.ts`、`platform/pythonBackendHub.ts`。
5. **AI 分析只移植了 6 页签中的 3 个。** 原版 `AIAnalysisMain` 有 分析/历史/资料/模版/设置/进阶（`SECONDARY_TABS`），移动端 `AIPanel.tsx`（741 行）+ `web/src/ai/` 只有对话、历史列表、技法选择、自定义接口配置、模式切换；**资料库、模版、进阶三块无任何实现文件**，但帮助文档 `AIAnalysisHelpDoc.tsx:266-299` 仍在按原版描述这三块 → 帮助指向不存在的入口。
6. **六爻/太乙/3D星盘 是"页签级退化"的三个代表**：原版六爻右栏 6 页签（概览/装卦/断诀/占类/参考/卦辞）→ 移动端单栏长卷（`LiuYaoNativeBoard.tsx`）；原版太乙 6 页签 → 移动端一页（`TaiYiNativeBoard.tsx`）；原版 3D 星盘 5 页签（信息/相位/行星/希腊点/显示）→ 移动端只有 3D/SVG 两视图（`SpaceChart.tsx:39,468-487`），**希腊点、相位表无入口**。
7. **"同一技法两/三条路径"造成一致性风险。** 太阳弧等 7 个推运技法同时存在于：(a) 侧栏「星运」页 28 页签（`directionConstants.ts:15-42` + `AstroDirectBoard.tsx:438-569`，**这是一处真对齐，28/28**）、(b) `ModuleResults.tsx:584-605` 的 kind 分支（另一套面板）、(c) 占星页技法轨（无效）。三套并存，用户在哪个入口进看到的东西不一样。
8. **分类/入口元数据有硬伤**：`auxiliary-gong12 / auxiliary-pithy / auxiliary-guasym`（＝原版「辅助」菜单 3 页签）不在 `TECHNIQUE_METADATA` 中，`getRealmForModule()` 兜底返回 `"fate"`（`domainRegistry.ts:719-721`），于是原版「工具」组的这三项在移动端被排到「命」境界下，且无副标题/无专属图标。
9. **正面结论（值得保留在后续回归基线里）**：星运 28 页签、七政 7 页签（与原版 `GuoLaoChartMain.js:94-100` 逐字同名）、紫微 4 页签、遁甲 5 页签、择日 10 分册、辅盘 12 子页、风水画布+18 理气派、合盘 6 模式、黄历 4 视图、塔罗 10 页签文字位 —— 这些在**页签/模式枚举层面已对齐**，剩余主要是每页内部的交互深度（本轮未逐页钻透，见第 4 节）。

---

## 1. 汇总表（27 一级菜单 + 3 隐藏主 tab = 30）

| # | 原版菜单（key） | 移动端落点 | 判定 | 缺口数 | 最严重项 |
|---|---|---|---|---|---|
| 1 | 占星 astrochart | 排盘→star tile + `components/result/AstroResultStudio.tsx` + `AstroInfoDeck` | **部分** | 5 | 技法轨 7/11 pill 是死交互；缺「解读」「批注」2 页签 |
| 2 | 星运 direction | 侧栏「星运」→ `direction/AstroDirectBoard.tsx` | **完整**（页签级 28/28） | 1 | 与 kind 分支重复两套面板 |
| 3 | 八字 bazi | 排盘 tile → `components/result/BaZiResultStudio.tsx` 全屏工作台 | **完整** | 0 | — |
| 4 | 紫微 ziwei | tile → `components/result/ZiWeiStudio.tsx` | **完整** | 0 | — |
| 5 | 七政 guolao | tile `qizhengkin` → `renderers/qizheng/QiZhengStudio.tsx` | **完整** | 0 | — |
| 6 | 印占 indiachart | tile → `renderers/vedic/VedicStudio.tsx` + 21 子面板 | **部分** ⚠未核实 | 2 | 逐 varga/断法页签未逐页核；依赖 Rust jyotish 缺块 |
| 7 | 辅盘 auxchart | tile → `renderers/AuxiliaryChartBoard.tsx` | **部分** | 3 | 量化盘依赖德国占星、十三分盘整模块未移植（如实拒绝） |
| 8 | 合盘 relativechart | tile synastry/composite → `SynastryBoard` + `renderers/relative/*` | **部分** | 2 | 比较盘未画原版双轮盘 |
| 9 | 数算 shusuan | 10 个 tile → `renderers/ShuSuanBoard.tsx` + `shusuan/*` | **部分** | 3 | 条文层需后端；铁板秘传层如实拒绝 |
| 10 | 其他(命) mingother | tile xianqin/yizhangjing/cetian-yiyu | **部分** | 2 | 策天飞星自述"整盘未完工"（`domainRegistry.ts:549`） |
| 11 | 三式 sanshiunited | tile `sanshi` → `renderers/sanshi/SanShiUnitedPanel.tsx` | **部分** | 4 | 原版 16+ 子页压成 3 盘+合参 details；紫微四化/用神/化解/七政 无独立呈现 |
| 12 | 六壬 liureng | tile `liureng-gods` → `LiuRenNativeBoard` + `LiuRenRightDeck` | **部分** ⚠未核实 | 2 | 页签并成"右 deck"，无原版 9 页签逐条；神煞表需后端 |
| 13 | 遁甲 dunjia | tile `qimen` → `components/result/Qimen` + `renderers/qimen/*` | **完整** | 0 | 5 页签齐（概览/神煞/八宫/化解/用神） |
| 14 | 六爻 guazhan | tile → `renderers/liuyao/LiuYaoNativeBoard.tsx` | **部分 + 孤儿** | 4 | 缺「概览/参考/卦辞」；`liuyaoReference.js` 零引用 |
| 15 | 太乙 taiyi | tile → `renderers/taiyi/TaiYiNativeBoard.tsx` | **部分 + 孤儿** | 4 | `TaiYiBoard`/`TaiYiSourceDerivedPanel` 死代码；无概览/神煞/八门/命法页签 |
| 16 | 分至 jieqichart | tile `fenzhi` → `renderers/FenZhiJieQiBoard.tsx` | **部分** ⚠未核实 | 3 | 24 节气×(星盘/宿盘/3D盘) 逐项是否齐未核；11 处未完成标记 |
| 17 | 风水 fengshui | tile → `LuoPanDial` + `FengshuiEngineWorkspacePanel` + 3 派面板 | **完整** | 1 | 流派默认「未选择」与原版 naqi 默认不同（已在案） |
| 18 | 塔罗 tarot | tile → `renderers/tarot/TarotNativeBoard.tsx` + 10 分工件 | **部分** ⚠未核实 | 2 | 10 页签文字齐，逐页签渲染未核 |
| 19 | 其他(卜) cnyibu | 10 tile + 折叠 details（`MobileTechniquesPage.tsx:289-294`） | **部分** | 4 | 皇极轨策/小六壬/飞宫小奇门 入口过深 + 非 Tauri 直接拒绝 |
| 20 | AI分析 aianalysis | 侧栏「AI 解读」→ `AIPanel.tsx` + `ai/*` | **部分** | 3 | 6 页签只做 3 个；帮助文档仍描述不存在入口 |
| 21 | 天文馆 planetarium | tile → `planetarium/PlanetariumMain.tsx`（3D+2D 七图层） | **部分** | 2 | 南北交点/北斗未取数；3D 视图无 AI 快照 |
| 22 | 黄历 calendar | tile calendar/nongli → `Calendar` + `CalendarAlmanacBoard.tsx` | **部分 + 孤儿** | 3 | 「通书择日」五派注册表未接线（`tongshuSchools.js` 零引用），参数控件缺失；「农历」不在黄历面板内 |
| 23 | 辅助 cntradition | 3 个 tile `auxiliary-*` | **完整**（realm 错放） | 1 | 三项被归到「命」境界（元数据缺失） |
| 24 | 玄学史 xuanshi | 侧栏「玄学史」→ `xuanshi/*` | **部分** ⚠未核实 | — | 批次 8 已收口 9 项，本轮未复核 |
| 25 | 3D星盘 astrochart3D | tile `chart3d` → `SpaceChart.tsx` | **部分** | 4 | 缺 信息/相位/行星/希腊点/显示 5 页签中的 4 个 |
| 26 | 数据库 astrodata | 侧栏「数据库」→ `database/*` | **部分** ⚠未核实 | — | 本轮未复核 |
| 27 | 择日 zeri | tile → `renderers/zeri/ZeriBoard.tsx` + 10 分册 + 找局工作台 | **完整** | 1 | 结果行只面板内预览不回写宿主（已在案） |
| 28 | 书籍阅读 astroreader（隐藏） | 侧栏常显 → `reader/ReaderBoard.tsx` | **完整** | 1 | 服务端书库/上传/TTS 需后端；原版对未登录隐藏（偏差在案） |
| 29 | 星阙直播 liveplayer（隐藏） | tile `liveplayer` → `renderers/media/MediaBoard.tsx` | **部分** | 2 | 缺后端即需后端；零内置频道（正确） |
| 30 | 管理工具 admintools（隐藏） | tile `admintools` → `renderers/admintools/AdminToolsBoard.tsx` | **部分** | 2 | 原版 7 页签中 5 子面板未接入 |

统计：**完整 8 / 部分 20 / 缺失 0 / 死入口 4（占星技法轨、皇极轨策三项、通书五派参数、量化盘等按需拒绝）/ 孤儿 4**。
（"缺失 0"指整菜单无实现者 0；页签级缺失见第 2 节。）

---

## 2. 逐菜单明细

> 列义：原版页签/交互 → 移动端文件:行 → 判定 → 差异 → 修法（工作量 S≤0.5d / M≤2d / L>2d）

### 2.1 占星 astrochart（部分）

| 原版页签/交互 | 移动端对应 | 判定 | 差异 | 修法 / 量 |
|---|---|---|---|---|
| 信息 `AstroChartMain.js` TabPane key=1 | `renderers/AstroInfoDeck.tsx:26,356-414`（info） | 完整 | — | — |
| 相位 / 行星 / 古典 / 可能性 / 格局 | 同上 7 页签 | 完整 | — | — |
| 埃及 key=egypt（13 子页） | `renderers/AstroEgyptDecanPanel.tsx` 等 | 完整 | 批次 8 已收口 | — |
| 解读 key=interpret（`AstroChartMain.js:808`） | 无（移动端 AI 另开页 `/ai`） | **缺失** | 原版在盘内展示 AI 解读文本块；移动端只剩"跳 AI 页" | 在 InfoDeck 增「解读」页签，接 `ai/snapshotRegistry` 已有快照 + 流式输出回填。M |
| 笔记 key=note / 批注 key=memo（原版两者都读 memo，`:813-820`） | `components/result/AstroNotePanel.tsx`（单一笔记块） | **部分** | 两页签合一；「批注」语义（与原版同字段）未体现 | 可接受；若要还原：InfoDeck 增两页签，共用 `note`/`memo` 两字段。S |
| 盘内技法秒切（原版无此交互，推运在「星运」菜单） | `AstroResultStudio.tsx:153-227` 11 pill、`:507-524` 8 dock pill | **死入口** | 7/11 只改 state，主舞台恒本命（`:412-490`）；时间步进仅 natal/transit 重算（`:124-139`） | ①按 pill 值分支渲染真面板（复用 `direction/*` 现有面板）或 ②删除伪 pill 只留「专业星运」跳转。M |
| 双人合盘转盘 | `AstroResultStudio.tsx:408-412` → `AstroOriginalSynastryNative` | 部分 | 与「合盘」菜单两套实现 | 抽公共组件，S/M |

### 2.2 星运 direction（完整，页签级）

| 原版 | 移动端 | 判定 | 差异 |
|---|---|---|---|
| 28 个 TabPane（赤纬推运…多重回归；`AstroDirectMain.js` 全文提取） | `direction/directionConstants.ts:15-42` 28 项；`AstroDirectBoard.tsx:438-569` 28 个分支逐个渲染 | **完整 28/28** | 唯一问题：与 `ModuleResults.tsx:584-605` 的 kind 分支并存（同一技法两套面板，如 solararc → `AstroTrueSolarArcTransitPanel` vs 星运页内对应面板） |

> 建议：把 `ModuleResults` 的推运 kind 分支统一重定向到 `direction/*` 面板（或反之），删除一套，避免"同一技法两个界面"。M

### 2.3 八字 bazi（完整）

| 交互 | 移动端 | 判定 |
|---|---|---|
| 左栏设置 / 中栏细盘 / 右栏信息，三栏 | `BaZiResultStudio.tsx:188-490`（PC 三栏 + 移动分段 `:150-185`：全景/四柱与大运/命理与神煞/参数设置） | 完整 |
| 盘式 细盘/简盘/古法盘 + 导出全文 | `:226-251`；`BaZiFineBoard.tsx`/`BaZiAncientBoard.tsx`/`baziFullSourceExport.ts` | 完整 |
| 流派速切（盲派/纳音/扶抑） | `:255-...` 移动速控条 | 完整 |

### 2.4 紫微 ziwei（完整）

| 原版 4 页签（`ZiWeiMain.js`） | 移动端 | 判定 |
|---|---|---|
| 命盘 info / 运限 luck / 格局 patterns / 资料参考 | `components/result/ZiWeiStudio.tsx:524-596`（rightTab info/luck/patterns/rules，`:140`）→ 资料参考=`ZiWeiRulePanel` | 完整 |

### 2.5 七政 guolao（完整）

原版 7 页签 `GuoLaoChartMain.js:94-100`（格局/化曜/虚实/命曜/流曜/相位/神煞）↔ 移动端 `QiZhengStudio.tsx:29-35` **逐字同名同序** 7 项。完整。
⚠ 剩余：`QiZhengMoiraPanel.tsx` 45 处"未…"标记（Moira 口径依赖表数据），属深度问题，非页签问题。

### 2.6 印占 indiachart（部分 ⚠未核实）

- 移动端 `VedicStudio.tsx` + `renderers/vedic/` 21 文件：四类盘面（北/南/东/矩形）、20 varga（`vedicConstants.ts:213-232`）、Vimshottari 等大运（`:187-198`）、Ashtakavarga、Panchanga、KP 卜卦、Tajika、Parashari Prashna、统一 Prashna、校正扫描/规则、Muhurta、六种 Ayanamsa、六种解读体系（`:308-334`）。
- **未核实**：原版 `IndiaChartMain.js`（5772 行）的页签清单是否 1:1；移动端是否存在"页签在但内容空壳"。

### 2.7 辅盘 auxchart（部分）

| 原版 12 TabPane（`AuxChartMain.js`） | 移动端 `AuxiliaryChartBoard.tsx` | 判定 |
|---|---|---|
| 量化盘/十三分盘/十二分盘/占星地图/重置盘/调波盘/龙盘/骰子/卜卦盘/择日盘/世俗盘/巴比伦 | `:64-75` 12 subtab 全同名 | 完整（枚举）|
| 附加子视图：中点/90°中点盘/图形星历/六宫框 | `:186-189` | 完整 |

差异：量化盘→复用德国占星面板；十三分盘→如实说明"希腊占星整模块未移植"（死入口 by design）；重组/调波/龙盘→复用派生盘面板（method 预选）。WIP 文件（另一名队友在改），本轮不打分。

### 2.8 合盘 relativechart（部分）

原版 6 模式（比较/组合/影响/时空中点/马克斯/关系量化，`AstroRelative.js` 6 TabPane）↔ 移动端 `SynastryBoard` 四子模式 + `renderers/relative/` 4 面板（`RelativeComparePanel/RelativeTimeSpacePanel/RelativeMarksPanel/RelativeScorePanel`）。页签齐。
差异：**比较盘未画原版双轮盘**（批次 7 自述在案）；`RelativeComparePanel.tsx` 10 处未完成标记。

### 2.9 数算 shusuan（部分）

- 原版 `ShuSuanMain.js` 仅 29 行（薄壳 → `kinastro/KinAstroMain` 技法切换），真正实现分派在 `components/shusuan/*`（CanPing/HeLuo/ZhengChuan）+ `kinastro`。
- 移动端：`ShuSuanBoard.tsx` + `renderers/shusuan/` 16 文件（9 派 tab、`ShaoziNativePanel`、`HeluoNativePeriodPanel`、`CanpingAnnualNativePanel`、`DadingNativeYearPanel`、`LiuqinNativePanel`、`TiebanFrameworkPanel`、`ShuSuanOptionsPanel`、`ShuSuanInfoDeck`）。
- 差异：条文层/秘传层需后端（如实拒绝）；`ShaoziNativePanel` 有 29 处未完成标记。

### 2.10 其他(命) mingother（部分）

原版 3 项（演禽/策天飞星/一掌经）↔ 移动端 3 tile：`XianQinPanel`（批次 6 收口）、`YiZhangJingPanel`、`CetianYiYuPanel`。
差异：**策天飞星自述"整盘仍未完工"**（`domainRegistry.ts:549-550` tag 即为"原生局部算法已源真值验收，整盘仍未完工"）；`CetianNatalPanel.tsx` 仅 5.9KB。

### 2.11 三式 sanshiunited（部分）

原版 `SanShiUnitedMain.js`（5216 行）TabPane 清单（grep 提取）：概览/太乙(十六宫/八门/断法)/六壬(大格/小局/毕法/参考)/七政/遁甲(八宫)/用神/化解/紫微四化。
移动端 `renderers/sanshi/SanShiUnitedPanel.tsx`（348 行）：三盘卡（奇门/太乙十六宫/六壬天地盘四课三传）+ 合参段列表（`:341-360`）+ 6 个选项（贵人法/外圈坐标/占问）。
差异：**16+ 子页压成 3 盘 + 合参 details**；紫微四化、用神、化解、七政 四块无独立呈现。修法：在合参 details 前增加「用神/化解/紫微四化」三段（引擎侧 `platform/sanshi` 已有快照段则只是渲染工作）。M

### 2.12 六壬 liureng（部分 ⚠未核实）

- 原版 `LiuRengMain.js` 9 TabPane：大格/信息/毕法/参考/概览/占断/取象/七政（+ 天地盘主体）。
- 移动端：`renderers/liureng/LiuRenNativeBoard.tsx`（238 行，天地盘/四课 + 右 deck）+ `LiuRenRightDeck.tsx` + `platform/liureng/panels.ts`（占断分类/毕法匹配/小局/参考/信息 9 组，含"后端神煞表未随包 → 空表"的诚实处理）。
- **未核实**：右 deck 的页签是否覆盖原版 9 项（时间不够逐页读 `LiuRenRightDeck.tsx`）。

### 2.13 遁甲 dunjia（完整）

原版 `DunJiaMain.js` 5 TabPane（概览/神煞/八宫/化解/用神）↔ 移动端 `renderers/qimen/QiMenLensSidebar.tsx:192-226` **5 项逐字同名**；另有 `QiMenFaP1NativePanel`（法奇门）、`QiMenJinhanNativeBoard`（金函玉镜）、`QiMenMatrixView`/`QiMenStreamView`（矩阵/流视图）、`QiMenSettingsSidebar`。完整。

### 2.14 六爻 guazhan（部分 + 孤儿）

| 原版 `GuaZhanMain.js` 6 TabPane | 移动端 | 判定 | 差异 |
|---|---|---|---|
| 装卦 zhuang | `LiuYaoNativeBoard.tsx:323` 装卦表 | 完整 | — |
| 断诀 duanjue | `:416-431` | 完整 | — |
| 占类 zhanlei | `:454-456` → `LiuYaoZhanLeiPanel`（鬼谷辨爻法 + 占类对照卡 + 断易天机库） | 完整 | — |
| 概览 overview | 无独立区块（信息散落在起卦表单与表格） | **部分** | 缺"总览卡"：卦名/宫/世应/旬空/用神/卦身 汇总 |
| 参考 ref | 无；`platform/liuyao/liuyaoReference.js` **零引用** | **孤儿** | 原版参考诀表引擎在、UI 不在 |
| 卦辞 gua（64 卦经传） | 无独立页签；`platform/liuyao/data/tianjiGuaLore.js` 仅 2 处引用 | **缺失/半接** | 用户看不到卦爻辞原文 |
| 三栏像素布局 | 单列长卷 | 形态差异 | `moduleConstants.ts:183` 已如实声明 |

修法：给 `LiuYaoNativeBoard` 增右侧 3 段（概览卡/参考诀表/卦辞读经），参考直接消费 `liuyaoReference.js`；卦辞需确认 `tianjiGuaLore` 是否含经文，否则显式"经文未随包"。M

### 2.15 太乙 taiyi（部分 + 孤儿）

| 原版 `TaiYiMain.js` 6 TabPane | 移动端 | 判定 |
|---|---|---|
| 十六宫 palaces | `TaiYiNativeBoard.tsx:220-228` 表 | 完整 |
| 断法 rulings | `:234-246`（10 项：三垣/太岁古名/参将/分野/八门吉凶/厄会/限运/十精/五子元/合神） | 完整 |
| 概览 overview | `renderers/TaiYiBoard.tsx` + `TaiYiSourceDerivedPanel.tsx` **被 import 未渲染** | **孤儿** |
| 神煞 spirits | 无独立分区（部分散在断法） | 部分 |
| 八门 doors | 仅"八门吉凶"一行文字 | 部分 |
| 命法 life | 仅一个性别下拉 `:162` | 部分 |
| 数理/格局/纳音/胜负 | `:247-...` | 完整（原版未单列页签） |

修法：把 `TaiYiBoard` 接进 `kind==="taiyi"` 分支（或直接删除以免死代码误导），并把 神煞/八门/命法 拆三块。S/M

### 2.16 分至 jieqichart（部分 ⚠未核实）

原版 `JieQiChartsMain.js`：24 节气 × {星盘, 宿盘, 3D盘} + 「二十四节气」总表 TabPane（`tab={title+'星盘'}`/`宿盘`/`3D盘` 动态生成）。移动端 `renderers/FenZhiJieQiBoard.tsx`（`:25-36` TABS，`:307-332` 侧栏），11 处未完成标记。**未核实**：24 节气 × 3 盘是否真的都出图（3D 盘是否接 `SpaceChart`/原生）。

### 2.17 风水 fengshui（完整）

原版 `FengShuiMain.js` 4 TabPane（基础 base / 纳气盘 disk / 罗盘 / 画布 canvas / 判定-卦象 analysis）↔ 移动端 `LuoPanDial.tsx:23-26`（leftTab base|naqi_rules、centerTab canvas|report）+ `FengshuiEngineWorkspacePanel.tsx`（原版 fengshuiEngine 1626 行画布 + LiqiWorkspace 1487 行 18 派 + 罗盘三针）+ `FengshuiThreeSchoolsPanel`/`FengshuiRemainderSchoolsPanel`。完整。
差异：流派默认「（未选择）」而非原版 naqi（已在案，产品选择）。

### 2.18 塔罗 tarot（部分 ⚠未核实）

原版 `TarotMain.js` 10 TabPane（总览/牌位/牌义/综合/对读/组合读法/定局/开钥/生命牌/日课）。移动端 `renderers/tarot/` 20 文件：`TarotNativeBoard`（overview/meanings…）、`TarotLensStage`、`TarotBottomDock`、`TarotDailyCard`/`tarotDaily.ts`、`EtteillaNativePanel`、`StarqueNativeInsights`、14 牌组 71 牌阵注册表。10 个页签名在源码中都出现。**未核实**：逐页签内容是否与原版同源（尤其 开钥/生命牌/组合读法）。

### 2.19 其他(卜) cnyibu（部分）

| 原版 14 TabPane | 移动端落点 | 判定 |
|---|---|---|
| 宿盘/金口诀/统摄法/皇极经世/五兆/太玄/小成图/荆诀/神易数/地占/灵棋经 | 11 个独立技法 tile（`suzhan/jinkou/tongshefa/wangji/wuzhao/taixuan/xiaochengtu/jingjue/shenyishu/geomancy/lingqijing`） | 完整 |
| 皇极轨策 guice / 小六壬 xiaoliuren / 飞宫小奇门 feigong | 无 module 条目；仅 `MobileTechniquesPage.tsx:289-294` 折叠 details → `OtherDivinationSourcePanel`（内含 `FeiGongNativePanel`/`GuiceCompleteSourcePanel`） | **死入口/入口过深** |
| 五兆/太玄等细节 | `OtherDivinationSourcePanel.tsx:42` 自述"其他卜术全部子法尚未验收"；`:25` 非 Tauri 直接拒绝 | 部分 |

修法：为三法各建 module 条目（`platform/clientPanels.ts` 已有 client 面板白名单机制），或至少把这 3 项从折叠 details 提到境界网格末行。S

### 2.20 AI分析 aianalysis（部分）

| 原版 `AIAnalysisMain` 6 页签 | 移动端 `AIPanel.tsx` + `web/src/ai/*` | 判定 |
|---|---|---|
| 分析 analysis | 主对话区 `:736` + 检查器 `:731` + 快照上下文条 `:694` | 完整 |
| 历史 history | `ai/AiHistoryList.tsx` | 完整 |
| 资料 materials | **无实现文件** | **缺失** |
| 模版 templates | **无实现文件**（仅帮助文档描述） | **缺失** |
| 设置 settings | `ai/AiCustomConfigModal.tsx`（接口配置） | 部分（缺整包导出/备份） |
| 进阶 advanced | **无实现文件** | **缺失** |
| 帮助文档 | `renderers/help/AIAnalysisHelpDoc.tsx:266-299` 仍按原版描述"历史·资料·模版"与"进阶"六块 | **不一致** |

修法：①把帮助文档改成如实说明"移动端未提供资料/模版/进阶"；②按优先级补 资料库（可先只读挂载）+ 模版（纯客户端存储，M 量级）；进阶六块可延后。S（文档）+ M/L（功能）

### 2.21 天文馆 planetarium（部分）

- 3D：`planetarium/PlanetariumBabylon.jsx`（1662 行，含时间编辑器 `:785 toggleTimeEditor`、观测地 `geoCoordModal`、星体搜索 `:1281`、角距测量 `:1385-1400`、图层开关 `:1352`、服务器状态重取逻辑）+ 2D 七图层 `renderers/planetarium/PlanetariumLayersPanel.tsx`。
- 差异：南北交点与北斗未取数（批次 8 在案）；`planetarium.sky` 快照仅 2D 视图注册（3D 不注册）。
- 未接线文件：`planetarium/planetariumService.ts`、`timeEditor.tsx`、`planetariumFormatters.ts`、`planetariumParams.ts`、`planetariumTextures.ts` 在被 `.jsx` 收编后是否仍需要，需清理（**非功能缺口，是死文件风险**）。

### 2.22 黄历 calendar（部分 + 孤儿）

原版 `CalendarMain.js` 4 TabPane（农历/老黄历/通书择日/日子馆）↔ 移动端 `CalendarAlmanacBoard.tsx:160-165` 下拉四视图（老黄历/通书择日/年度吉凶榜/日子馆·个性化择日）+ `RiziDayPanel`；「农历」由同 kind 的 `Calendar` 组件承担（`ModuleResults.tsx:627-632`）。
差异：
1. **「农历」不在黄历面板的视图下拉里**，用户需切到「农历与节气」tile 才能看农历 → 与原版单页四页签的交互不一致。S
2. **通书择日五派降级为自写常量**：`platform/calendar/tongshuSchools.js`（董公/奇门叠数/三垣列宿/天元乌兔/三元玄空，含 `needs` 按需显隐与设置持久）**零引用**；`CalendarAlmanacBoard.tsx:19-23,190-199` 用自写 `TONGSHU_VIEWS` + 只有 `xuankong` 时显示「命主生年」一个输入。原版的 用事（嫁娶/…）、三垣用事类（建宅/修造/安葬/造命）、仙命年 三类控件按流派显隐的交互**整体缺失**。M

### 2.23 辅助 cntradition（完整，但元数据错）

`renderers/auxiliary/Gong12Board.tsx`（十二串宫）/`BaziPithyBoard.tsx`（八字规则）/`GuaSymBoard.tsx`（八卦类象）↔ 原版 `CnTraditionMain.js` 3 TabPane。内容完整。
**缺陷**：kinds `auxiliary-gong12|pithy|guasym` 不在 `TECHNIQUE_METADATA`（`domainRegistry.ts:183-717` 无此三键）→ `getRealmForModule` 兜底 `fate`（`:719-721`）→ 被排进「命」境界；且 `MobileTechniquesPage.tsx:152` 的 `meta` 为 undefined（无副标题/tag）。S

### 2.24 玄学史 xuanshi（部分 ⚠未核实）

侧栏入口（`AppSidebar.tsx:59-70`）+ `App.tsx:1120-1152` → `xuanshi/*`（含 `XuanShiCelestial.tsx` 星象年表、`xuanshiSqliteWasm.ts`）。批次 8 已收口 9 项（关系图/列传引用/故事/时间轴/地图/检索/排盘联动）。本轮未复核。

### 2.25 3D星盘 astrochart3D（部分）

| 原版 `AstroChartMain3D.js` 5 TabPane | 移动端 `SpaceChart.tsx` | 判定 |
|---|---|---|
| 信息 key=1 | 无分栏；信息在 HUD/表格 | 部分 |
| 相位 key=2 | 无相位表 | **缺失** |
| 行星 key=3 | `:730` 坐标表 | 部分（无原版行星卡） |
| 希腊点 key=4 | 无 | **缺失** |
| 显示 key=5 | `:497-536` 5 个圈层开关 + `:541-572` 4 视角 | 部分 |
| 3D/SVG 视图切换 | `:39,468-487`（原版无此切换，属增补） | 增补 |

修法：SpaceChart 增 `信息/相位/行星/希腊点` 四页签，数据复用命盘 `result`（相位与希腊点命盘结果里已有）；显示页签收编现有开关。M

### 2.26 数据库 astrodata（部分 ⚠未核实）／2.27 择日 zeri（完整）／2.28 书籍阅读（完整）／2.29 直播（部分）／2.30 管理工具（部分）

- 数据库：侧栏页 `AstrodataView` + `database/*`（`astrodataOriginalFrame.ts` 等）。原版 `AstrodataPage.js` 179 行薄壳 + 59,199 人离线库。本轮未复核。
- 择日：`ZeriBoard.tsx` 10 分册（`zeriWorkbenches.ts` 注册表）+ `ZeriScanWorkbench.tsx` 找局 + 方案库；10 个分册面板齐（Qimen/Huangli/Bazi/Taiyi/Ziwei/Liureng/Sanshi/Qizheng/India/Tianxing）。完整。
- 书籍阅读：`reader/ReaderBoard.tsx` + `platform/reader/*`（原版 reader 逐字随包）；服务端书库/上传/TTS `{ok:false,reason:'need-backend'}`。完整（需后端项已如实）。
- 直播：`renderers/media/MediaBoard.tsx` + `platform/media/constants.ts`（10 处未完成标记）；原版 3 页签（宝宝视频/直播/播放器）。缺后端即"需后端"，零内置流地址（正确）。
- 管理工具：`renderers/admintools/AdminToolsBoard.tsx`；原版 7 页签（直播管理/用户管理/书籍管理/日志查询/统计/数据备份/深度学习），移动端仅本机备份真往返，其余 5 子面板未接入（批次 8 在案）。

---

## 3. Top 15 修复清单（可直接开工）

> 每项给出：文件 → 改动要点 → 验收标准（建议测试文件） → 量。测试目录约定 `web/tests/`。

1. **占星技法轨死交互 → 真面板/删伪 pill**（`web/src/components/result/AstroResultStudio.tsx:153-227,507-524`）
   要点：`technique` 为 transit/progression/solararc/solarreturn/lunarreturn/profection 时渲染 `direction/` 对应面板（`AstroUnifiedProgressionPanel`/`AstroTrueSolarArcTransitPanel`/`AstroSolarLunarReturnOriginalPanel`/`AstroProfectionOriginalPanel`），或删除 pill 仅保留跳转星运页。
   验收：`tests/astro-workbench-technique-rail.test.tsx`——点 6 个 pill 断言主区出现对应面板标题；不出现即为 RED。
   量：M
2. **补 `liuyaoReference.js` 接线 + 六爻「概览/参考/卦辞」三段**（`web/src/renderers/liuyao/LiuYaoNativeBoard.tsx` 右侧区、`web/src/platform/liuyao/liuyaoReference.js`）
   要点：参考诀表消费现有 engine 输出；概览卡汇总 卦名/宫/世应/旬空/用神/卦身；卦辞段若 `tianjiGuaLore` 无经文则显式"经文未随包"。
   验收：`tests/liuyao-reference-and-overview.test.tsx`——断言 3 段存在、参考诀表条目数 >0、缺数据时文案为"未取数/未随包"。
   量：M
3. **太乙孤儿面板接线或删除**（`web/src/ModuleResults.tsx:6,634`、`web/src/renderers/TaiYiBoard.tsx`、`TaiYiSourceDerivedPanel.tsx`）
   要点：`kind==="taiyi"` 时在 `TaiYiNativeBoard` 下挂 `TaiYiSourceDerivedPanel`（原版「概览」），并把 神煞/八门/命法 拆三分区；否则删除死 import。
   验收：`tests/taiyi-panel-wiring.test.tsx`——断言渲染树含 `太乙概览` 且无 unused import（`tsc --noEmit` 0）。
   量：S
4. **AI 分析补 资料/模版 两块 + 帮助如实**（`web/src/AIPanel.tsx`、新增 `web/src/ai/AiMaterialsPanel.tsx`/`AiTemplatesPanel.tsx`；`web/src/renderers/help/AIAnalysisHelpDoc.tsx:266-299`）
   要点：先做纯客户端模版 CRUD（localStorage）+ 资料库只读挂载（文档上传可延后）；帮助文档改为"移动端未提供：资料库/模版/进阶"，并移除不存在的入口描述。
   验收：`tests/ai-tabs-parity.test.tsx`——6 个页签 id 均可达；帮助文档断言的页签名与 UI 页签集合一致。
   量：M（先 M，全量 L）
5. **3D星盘补 4 页签**（`web/src/SpaceChart.tsx:39,468-487`）
   要点：`activeTab` 扩为 `3d|svg|info|aspects|planets|greek`；信息/相位/行星/希腊点复用 `chart.result`（命盘结果已含 aspects/lots）。
   验收：`tests/spacechart-tabs.test.tsx`——5 页签 + 2 视图均可点，且缺数据时显式"未提供"。
   量：M
6. **辅助三项元数据补登记**（`web/src/domainRegistry.ts`：给 `auxiliary-gong12/pithy/guasym` 加 `TECHNIQUE_METADATA` 条目 realm=`cosmos`、cluster=`almanac` 或新簇）
   要点：同时补 `TechniqueGlyph` 图标映射；`MobileTechniquesPage` 分组随之自动正确。
   验收：`tests/technique-metadata-coverage.test.ts`——所有 `COMPLETE_MODULE_DIRECTORY` + `CLIENT_STANDALONE_MODULES` 的 kind 必须存在于 `TECHNIQUE_METADATA`（当前此测试会 RED）。
   量：S
7. **皇极轨策/小六壬/飞宫小奇门 建正式条目**（`web/src/components/moduleForm/moduleConstants.ts`、`web/src/domainRegistry.ts`、`web/src/platform/clientPanels.ts:42`）
   要点：三个 client 面板 kind（如 `guice-lishi`/`xiaoliuren`/`feigong-xiaoqimen`）纳入 CLIENT_STANDALONE_MODULES + clientPanels 白名单，从折叠 details 提升为 tile；非 Tauri 时保留"需原生引擎"文案。
   验收：`tests/cnyibu-entry-reachability.test.tsx`——三 kind 出现在技法网格且 `isClientPanel` 为 true。
   量：M
8. **六爻/太乙 空态与帮助文案一致性**（`web/src/renderers/help/GuazhanHelpDoc.tsx:436,470`、`web/src/renderers/help/AIAnalysisHelpDoc.tsx`、`TaiyiHelpDoc`）
   要点：帮助文档按**移动端实际 UI** 重写"右栏六页签"等描述；或补齐 UI 使文档成立（与 2/3 项合并亦可）。
   验收：新增 `tests/help-docs-match-ui.test.ts`——帮助文档声明的页签名 ⊆ 对应面板实际渲染的 section/aria-label 集合。
   量：S
9. **推运 kind 双路径归一**（`web/src/ModuleResults.tsx:584-605` ↔ `direction/AstroDirectBoard.tsx`）
   要点：kind 分支直接复用 `direction/` 面板（删除 ModuleResults 内重复实现），保证两入口同结果。
   验收：`tests/predictive-single-source.test.tsx`——同参数下两入口渲染同一面板组件。
   量：M
10. **黄历补「农历」视图 + 通书五派接线**（`web/src/renderers/calendar/CalendarAlmanacBoard.tsx:19-23,160-199`、`web/src/platform/calendar/tongshuSchools.js`）
    要点：①视图下拉增 `<option value="nongli">农历</option>` 复用 `Calendar` 农历区；②通书择日改为消费 `TONGSHU_SCHOOLS` 注册表，按 `needs`（event/liexiuUse/mingYear）动态显隐三类控件，并使用 `DEFAULT_TONGSHU_SETTINGS`/`getTongshuOptionsKey` 持久化。
    验收：`tests/calendar-four-tabs-and-tongshu-schools.test.tsx`——四视图齐；切换五个流派时控件显隐与 `needs` 一致；`tongshuSchools.js` 引用计数 > 0。
    量：M
11. **三式合一补 用神/化解/紫微四化 三段**（`web/src/renderers/sanshi/SanShiUnitedPanel.tsx:341-360`）
    要点：合参段 `splitSanshiSections` 已按【段名】切分，直接筛选渲染这三段（若无段则显式未取数）。
    验收：`tests/sanshi-section-render.test.tsx`——给定含三段的快照，断言三段 UI 存在。
    量：S
12. **占星「解读」页签**（`web/src/renderers/AstroInfoDeck.tsx:26,356-414`）
    要点：新增 `interpret` 页签，渲染当前命盘的 AI 解读文本（数据源 `ai/snapshotRegistry` + 最近一次对话结果），无结果显示"未生成解读，去 AI 解读页"。
    验收：`tests/astro-interpret-tab.test.tsx`——页签存在 + 空态文案。
    量：M
13. **占星「批注」拆列**（`web/src/components/result/AstroNotePanel.tsx`、`AstroInfoDeck`）
    要点：原版 note/memo 两字段；移动端把「笔记」块拆为 笔记 + 批注 两页签（同存储字段名沿用 `notes`/`memo`）。
    验收：`tests/astro-note-memo.test.tsx`——两页签写入互不覆写。
    量：S
14. **AI 设置页补整包导出**（`web/src/ai/AiCustomConfigModal.tsx`）
    要点：原版「设置」含整包导出备份；移动端补 JSON 导出/导入。
    验收：`tests/ai-settings-export.test.ts`——导出 JSON 可再导入且等价。
    量：S
15. **入口可达性回归测试（防回归护栏）**（新增 `web/tests/frontend-parity-guards.test.ts`）
    要点：一次性锁定本轮结论：①`TECHNIQUE_METADATA` ⊇ 所有 module kind；②原版 30 菜单 → 移动端可达路径表（侧栏 9 + 技法 kind 映射），缺一即 RED；③帮助文档页签名 ⊆ UI 页签；④`renderers/`、`platform/` 下无零引用文件（白名单除外，如 `.d.ts`）。
    验收：该测试文件本身；当前预期 1–2 条红（辅助元数据、孤儿文件）。
    量：M

---

## 4. 审计方法与不确定性说明

### 4.1 方法
1. 先取**原版菜单真值**：`pages/index.js:198-226` 的 `navigationPages`（27 项）+ `:232-236` 的 3 个隐藏 tab → 得到 30 菜单基线。
2. 逐个菜单用 `Select-String` 抽原版主文件的 `TabPane tab=... key=...` 清单（30 个主文件全部抽过，见附录 A），形成"页签真值表"。
3. 移动端侧：读 `App.tsx`（路由/页面）、`AppSidebar.tsx`（9 项导航）、`domainRegistry.ts`（4 境界 60 技法元数据）、`completeModuleDirectory.ts`（47 项）+ `moduleConstants.ts`（21 项独立面板）、`ModuleResults.tsx`（kind→面板派发表）、`ResultPanel.tsx`（大工作台分派），再用同名中文页签在原版/移动端双向 `grep` 计数比对。
4. 反造假核验：全库检索 `mockData|sampleData|假数据|示例数据|fixture`，逐一确认命中均为注释或 fail-closed 文案；检索空 `onClick`、`alert()` 兜底、按钮无 handler（`<button>` 计数 vs `onClick` 计数）均未发现批量死按钮（唯一集中问题是占星技法轨的状态切换型死交互，见 §2.1）。
5. 孤儿/死文件：按 basename 在全库引用计数扫描（含 `.jsx`/`.js`），剔除 `.d.ts`、动态 import、同名子串误报后，得到零引用清单；其中**有功能含义的 4 项**（`liuyaoReference.js`、`tongshuSchools.js`、`liuyaoJiangRef.js`、`TaiYiBoard`+`TaiYiSourceDerivedPanel` 未渲染）写入 §0.4 与第 2 节，纯死文件（Egypt*Original.ts × 4、tarot/engine/settingsMap.js、theme/appleHigConfig.ts、platform/pythonBackendHub.ts）只记为清理项。

### 4.2 本轮**未**核实（后续需补）
- **印占**：原版 `IndiaChartMain.js` 5772 行的页签真值与移动端 `VedicStudio` 的 1:1 关系未逐页比对（只确认 20 varga/大运/6 体系/6 Ayanamsa 等枚举齐）。
- **塔罗**：10 页签仅做"文字存在"级核验，未逐页签确认渲染分支与原版同源。
- **分至**：24 节气 × 3 盘是否全出图未实测（dev server 可用但本轮以静态审计为主）。
- **六壬**：`LiuRenRightDeck` 页签是否覆盖原版 9 项未逐行读。
- **玄学史 / 数据库**：只确认入口与文件存在，未复核批次 8 之后的细节。
- **辅盘 WIP**：`AstroOriginalDerivedPanel.tsx`、`AuxiliaryChartBoard.tsx`、`astroDerivedLabOriginal.ts` 为他人未提交 WIP，本轮只做只读判断，不打分、不建议改动。
- **逐面板深度**：本轮为"广度优先"，20 个判定为"部分"的菜单，其内部交互（选项是否都传入计算、每列读数是否都渲染）只抽查了代表性面板（六爻/太乙/三式/黄历/风水/占星/AI/3D星盘），其余留待下一轮"逐面板深挖"。
- 未跑全量 vitest / `tsc --noEmit`（时间预算）；本报告的验收测试均为**建议新增**，不代表当前已存在。

### 4.3 判断依据说明（为何不轻言"完整"）
本轮把"完整"严格限定为：能在移动端源码中指出 **页签/模式枚举（交互）** + **真实计算入口（算法）** + **渲染分支（呈现）** 三处代码；仅"出现中文标签"不算。因此 §1 里 星运/七政/紫微/遁甲/风水/择日/黄历/八字/辅助 9 项判"完整"，其余尽管有同类标签，仍按缺页签/缺接线/形态降级判"部分"。

---

## 附录 A：原版 30 主文件的页签真值（本轮抽取，供回归比对）

| 菜单 | 主文件 | 页签 |
|---|---|---|
| 占星 | `astro/AstroChartMain.js` | 信息/相位/行星/古典/可能性/格局/埃及/解读/笔记/批注 |
| 星运 | `direction/AstroDirectMain.js` | 赤纬推运/恒星推运/推运/主限法/界推运/年龄推进点/星历/回归轴/主限法盘/主限天球/波斯向运/行星弧/小限法/太阳弧/太阳返照/月亮返照/流年法/法达星限/十年大运/黄道星释/行星年龄/129年系统/Balbillus/三分主星/数字相位/月相推运/产前朔望/多重回归（28） |
| 八字 | `cntradition/BaZi.js`（容器，无 TabPane） | 左盘/右信息（非页签式） |
| 紫微 | `ziwei/ZiWeiMain.js` | 命盘/运限/格局/资料参考 |
| 七政 | `guolao/GuoLaoChartMain.js:94-100` | 格局/化曜/虚实/命曜/流曜/相位/神煞 |
| 印占 | `astro/IndiaChartMain.js` | 动态 `jyotishTab`（⚠未逐条抽取） |
| 辅盘 | `auxchart/AuxChartMain.js` | 量化盘/十三分盘/十二分盘/占星地图/重置盘/调波盘/龙盘/骰子/卜卦盘/择日盘/世俗盘/巴比伦 |
| 合盘 | `astro/AstroRelative.js` | 比较盘/组合盘/影响盘/时空中点盘/马克斯盘/关系量化 |
| 数算 | `shusuan/ShuSuanMain.js`（29 行薄壳→KinAstroMain） | 派别切换（非页签式） |
| 其他(命) | `mingother/MingOtherMain.js`（43 行） | 演禽/策天/一掌经（子面板） |
| 三式 | `sanshi/SanShiUnitedMain.js` | 概览/太乙(十六宫/八门/断法)/六壬(大格/小局/毕法/参考)/七政/遁甲(八宫)/用神/化解/紫微四化 |
| 六壬 | `lrzhan/LiuRengMain.js` | 大格/信息/毕法/参考/概览/占断/取象/七政 |
| 遁甲 | `dunjia/DunJiaMain.js` | 概览/神煞/八宫/化解/用神 |
| 六爻 | `guazhan/GuaZhanMain.js` | 概览/装卦/断诀/占类/参考/卦辞 |
| 太乙 | `taiyi/TaiYiMain.js` | 概览/十六宫/神煞/八门/断法/命法 |
| 分至 | `jieqi/JieQiChartsMain.js` | 24 节气×(星盘/宿盘/3D盘) + 二十四节气 |
| 风水 | `fengshui/FengShuiMain.js` | 基础/纳气盘/罗盘/画布/判定-卦象 |
| 塔罗 | `tarot/TarotMain.js` | 总览/牌位/牌义/综合/对读/组合读法/定局/开钥/生命牌/日课 |
| 其他(卜) | `cnyibu/CnYiBuMain.js` | 宿盘/金口诀/统摄法/皇极经世/五兆/太玄/皇极轨策/小六壬/小成图/飞宫小奇门/荆诀/神易数/地占/灵棋经 |
| AI分析 | `aianalysis/AIAnalysisMain.js` | 分析/历史/资料/模版/设置/进阶 |
| 天文馆 | `planetarium/PlanetariumMain.js`（110 行薄壳） | 3D 场景（无页签） |
| 黄历 | `calendar/CalendarMain.js` | 农历/老黄历/通书择日/日子馆 |
| 辅助 | `cntradition/CnTraditionMain.js` | 八卦类象/十二串宫/八字规则 |
| 玄学史 | `xuanshi/XuanShiMain.js`（383 行，无 TabPane） | 子视图式 |
| 3D星盘 | `astro3d/AstroChartMain3D.js` | 信息/相位/行星/希腊点/显示 |
| 数据库 | `astrodata/AstrodataPage.js`（179 行薄壳） | 子视图式 |
| 择日 | `zeri/ZeriMain.js` | 天星/奇门/黄历/八字/太乙/紫微/六壬/三式/七政/印度择日（10） |
| 书籍阅读 | `reader/BookMain.js`（115 行薄壳） | 书库/阅读器 |
| 直播 | `multimedia/MediaMain.js` | 宝宝视频/直播/播放器 |
| 管理工具 | `admintools/AdminToolsMain.js` | 直播管理/用户管理/书籍管理/日志查询/统计/数据备份/深度学习 |
