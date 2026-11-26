# 2026-10-22 UI / IA 对等审计（E1 前端骨架与交互一致性）

- 审计对象：`web/src` 外壳层（路由、App 装配、shell 三件套、30 主菜单注册表、技法页头、首页入口、帮助注册表）
- 参考真值：`C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astrostudyui\src`（下称「原版」）
- 方法：只读源码 + 注册表比对；未运行构建/测试。所有判定附 `路径:行号`；无法由源码证实者标「待验/推测」。
- 关联文档：`docs/superpowers/specs/2026-10-20-feature-parity-matrix.md`（下称 matrix）、`docs/superpowers/specs/2026-10-20-reference-feature-inventory.md`（下称 inventory）
- 一句话结论：**30 个主菜单在注册表层面已 1:1 落地（`web/src/design/techniqueMenu.ts:37-191`），但「全局页头动作（新命盘 / AI导出 / 设置 / 配色 / 昼夜 / 账户）」整套缺失，子页签只有 8 个菜单注册了 subtabs，且原版「导航弹窗」的四项能力（中文分组 rail / 最近使用 / ⌘K / 关键词命中）未移植。**

## 一、职责与边界

- 外壳层职责：hash 路由（`web/src/routes/appRoute.ts:25-44` APP_PAGES、`:46-51` readRoute）、App 装配与页面分支（`web/src/App.tsx:926-1298`）、桌面/移动双布局（`web/src/shell/AppShell.tsx:33-57,86-174`）、30 菜单数据源（`web/src/design/techniqueMenu.ts:37-191`）与解析（`web/src/design/workbench.ts:19-75`）、技法页头与子页签条（`web/src/pages/technique/TechniqueHeader.tsx:25-45`、`TechniquePage.tsx:89-98`）、首页入口矩阵（`web/src/pages/home/AllTechniques.tsx:65-167`）、帮助注册表与抽屉（`web/src/renderers/help/helpRegistry.ts:64-170`、`HelpSheet.tsx:38-148`）。
- 不在本报告范围：各技法面板内部实现（`web/src/renderers/**` 403 个文件）只做「是否有真实面板 + 页签数」取证，逐页签内容深度不作为本报告结论。
- 边界事实：`renderers/` 与 `components/` 由另一位调研员负责；本报告对其只给一句话概述——`renderers/` 是 30 菜单落点面板层（`web/src/ModuleResults.tsx:714-998` 逐个 kind 分发，如 `:920` guice、`:923` sanshi、`:937` zeri），`components/` 是结果工作台/表单/弹窗层（`web/src/ResultPanel.tsx:516-558` 各技法「设置」按钮、`web/src/components/moduleForm/` 表单目录）。
- 只读声明：本次审计未修改 `web/src` 任何文件，未执行 git 写操作。

## 二、全局页头 / 外壳对齐（原版 PageHeader vs 当前实现）

原版页头是「一个页头服务全部技法」，当前是「技法页头只服务技法页、且只有 6 个图标按钮」。

| 页头元素 | 原版证据 | 当前实现 | 判定 |
|---|---|---|---|
| 品牌 + 公众号二维码下拉 | `components/homepage/PageHeader.js:663-669` | 仅侧栏品牌文字「玄语 HOROSA」`web/src/shell/Sidebar.tsx:87-100`；移动顶栏「玄语」`AppShell.tsx:106-116` | ✅ 已修复（d6c5537；`TopBarActions.tsx:283-293` 品牌按钮 + `:465` BrandQrDialog 扫码开当前页） |
| 「新命盘」+ 拆分下拉（重算当前 / 存为命盘 / 命盘列表） | `PageHeader.js:670-675`，菜单项 `:555-567` 区段 | 无任何「新命盘」按钮；`TechniqueHeader.tsx:26-44` 只有返回/切换技法/切换档案/帮助 | ✅ 已修复（d6c5537；`TopBarActions.tsx:295-321` 新命盘+拆分下拉：重算当前 `:311` / 存为命盘 `:318` / 命盘列表 `:319`） |
| 当前模块按钮（打开导航弹窗） | `PageHeader.js:679-685`（openDrawer('homepage')） | 无；等价物是「切换技法」图标 `TechniqueHeader.tsx:34-36` → `TechniquePicker`（能力缩水，见 §五） | ⏳ 未修（`TopBarActions.tsx` 仍无「当前模块」按钮；选择器死项已修但未加此入口） |
| AI 导出下拉（一键复制+导出全部 / TXT / Word / PDF） | `PageHeader.js:687-689`，菜单 `:555-567` | 全库无 `aiExport` 模块（grep `aiExport` 于 `web/src` 零命中）；导出只散在个别面板：`web/src/renderers/zeri/ZeriScanWorkbench.tsx:670`、`renderers/liuyao/LiuYaoNativeBoard.tsx`（7 处「导出」） | ✅ 已修复（d6c5537；新增 `platform/aiExport.ts` + `TopBarActions.tsx:323-355` 复制/TXT/Word/PDF） |
| 设置下拉（星盘/显示星体/相位/容许度/AI导出设置/全局设置/关于/检查更新/诊断） | `PageHeader.js:690-692`、`:577-605` | 设置入口下沉到结果面板：`web/src/ResultPanel.tsx:516-558`（⚙️ 命盘设置/八字设置/七政设置/遁甲设置/紫微设置）、`components/result/AstroResultStudio.tsx:606-616` | ✅ 已修复（入口层：`TopBarActions.tsx:405-423` 设置下拉；技法级参数仍在 `ResultPanel.tsx:516-558`） |
| 帮助（按主技法/子技法弹手册） | `PageHeader.js:693,723`，正文 `techniqueHelpRegistry.js:70-75` | 有：`TechniqueHeader.tsx:40-44` → `TechniquePage.tsx:144-148` → `HelpSheet`；但按 kind 取书（`HelpSheet.tsx:114`）而非按菜单键 | ⏳ 部分（d6c5537 已接通三式/择日 `helpRegistry.ts:132-133`；取书仍以 kind 为键 `HelpSheet.tsx:114`） |
| 亮色配色（古典宣纸↔经典白） | `PageHeader.js:699-703` | 无页头入口；主题只在个人中心 `web/src/pages/profile/ProfileSettings.tsx:18-33`（radiogroup 主题卡） | ✅ 已修复（d6c5537；`TopBarActions.tsx:370-403` 宣纸/经典白下拉，暗色下禁用 `:389-391`） |
| 昼夜主题切换 | `PageHeader.js:704-706`（data-appearance-toggle） | 同上，仅 `ProfileSettings.tsx:23-33` + `App.tsx:1203` onThemeChange=setTheme | ✅ 已修复（d6c5537；`TopBarActions.tsx:359-368` 昼夜切换按钮） |
| 账户下拉（管理命盘/命盘分布/改密/退出） | `PageHeader.js:711-720` | 一个按钮：`App.tsx:902-910`（登录/用户名 → 跳 profile 或开 AuthModal） | ✅ 已修复（d6c5537；`TopBarActions.tsx:425-462` 账户菜单：登录态档案/会员/退出，未登录登录注册/会员） |
| 页头宿主 | 全站唯一 | `AppShell.tsx:133` 有 `{header}` 插槽但 `App.tsx:892-913` 从未传 → 站点级页头不存在 | ✅ 已修复（`AppShell.tsx:102` 渲染 header；`App.tsx:1016-1037` 传入 `TopBarActions`） |

衍生问题（高优先级）：帮助文档仍在描述原版页头，形成「文档说有、UI 没有」——`web/src/renderers/help/AstroHelpDoc.tsx:106-114`（顶栏「设置」下拉、AI导出设置）、`:123-129`（顶栏左侧「新命盘」+小箭头下拉、重算当前/存为命盘/命盘列表）。这与原版一致，但是当前 UI 无法执行的操作。→ 复核（2026-10-23）：✅ 已修复（d6c5537；`AstroHelpDoc.tsx:106-114` 顶栏动作条、`:122-127` 新命盘下拉，已与真实控件一致）。

## 三、30 主菜单可达性 + 子页签 + 页头对齐（总表）

坐标：原版 `pages/index.js:198-226`（27 项）+ `:752-758`（astroreader / liveplayer / admintools 三个隐藏 tab）= 30；当前 `web/src/design/techniqueMenu.ts:37-191` = 30。
「可达面」= 首页「全部技法」卡（`AllTechniques.tsx:120-146`，含子页 chips）/ 桌面侧栏（`Sidebar.tsx:12-31`，仅 9 项）/ 技法选择器（`TechniquePicker.tsx:43-91`，page 型死项）/ 移动 MoreSheet（`MoreSheet.tsx:21-52`，5 项）。
页头列统一为当前 `TechniqueHeader` 六元素（`TechniqueHeader.tsx:26-44`）：**除「切换技法 / 切换档案 / 帮助」外，原版页头动作一律缺**，故该列只标「TH6」并在 §二 统一说明。

复核（2026-10-23）：TH6 列仍指页内 `TechniqueHeader` 六元素（未变）；但站点级顶栏已由 `AppShell` header 插槽 + `TopBarActions` 提供（见 §二 11 行复核），故「原版页头动作一律缺」只对页内页头成立。

| 原版菜单 | 当前入口 file:line | 子页签齐全度 | 页头/设置/帮助对齐 | 重复入口 | 建议改动的文件 |
|---|---|---|---|---|---|
| 占星 astrochart | `techniqueMenu.ts:38` kind astrology；首页卡可达 | 原版 10 页签（信息/相位/行星/古典/可能性/格局/埃及/解读/笔记/批注）；当前由 `components/result/AstroResultStudio.tsx:340-385` 内轨承载，笔记页签存在（`web/tests/astro-note-tab.test.tsx`）；本次未逐项核对，待验 | TH6；帮助 `helpRegistry.ts:65` astrology→AstroHelpDoc | 结果页技法轨 + 星运页（matrix §5 推运三套之一） | `AstroResultStudio.tsx`、`TechniqueHeader.tsx` |
| 星运 direction | `techniqueMenu.ts:39-49`；subtabs natal/direction（`:46-47`） | 原版 28 推运页签；当前 7 个推运 kind（`helpRegistry.ts:71-77`）+ `ModuleResults.tsx:720-733` 分支；matrix §2 记「返照/小限/行星弧参数适配」缺口 | TH6；子页 chips `TechniquePage.tsx:89-98`；帮助 direction 7 kind 各自映射 | 推运三套（星运页 / ModuleResults kind 分支 / 占星结果页原地轨）matrix §5 | `App.tsx:1118-1131`、`techniqueMenu.ts:39-49` |
| 八字 bazi | `techniqueMenu.ts:50` | 原版三栏 + 行运/卦释/十二长生/神煞/大运/小运/天干/地支；当前 `renderers/BaZiLegacyOriginal.tsx:177` TABS + 桌面 studio（`web/tests/bazi-desktop-studio.test.tsx`） | TH6；帮助 `helpRegistry.ts`（BaziHelpDoc） | 无 | `BaZiResultStudio.tsx` |
| 紫微 ziwei | `techniqueMenu.ts:51` | 原版 命盘/运限/格局/资料参考；当前 `renderers/ZiWeiSquareBoard.tsx`/`ZiWeiStudio.tsx` | TH6 | 无 | `ZiWeiStudio.tsx` |
| 七政 guolao | `techniqueMenu.ts:52` kind qizhengkin | 原版 kinastro 9 页签 + Moira 7 快查；当前 Moira 7 快查 `renderers/qizheng/QiZhengStudio.tsx:34-42`、Moira 规则 `platform/qizheng/qizhengMoiraRules`、古法/选举面板；**未见 9 页签轨**（`renderers/qizheng/` 无 TABS 数组） | TH6 | qizheng vs qizhengkin 双 kind（`web/src/aiTechniqueContext.ts:190` 别名映射，`domainRegistry.ts:222` 仅登记 qizhengkin） | `renderers/qizheng/QiZhengStudio.tsx` |
| 印占 indiachart | `techniqueMenu.ts:53` kind india | 原版 16 页签；当前 `renderers/vedic/VedicDashaDeck.tsx:33-50` 共 16 个真实页签（分盘/五支/大运/星曜/八分/KP/ Yoga/副星/映象/行运/年度/化解/敌友/问事/校时/纳迪）+ `···` | TH6 | india / vedic / jyotish 三写法（`aiTechniqueContext.ts:198` VEDIC_PREFIX 归一） | `techniqueMenu.ts:53`（加 subtabs；复核 2026-10-23 ⏳ 未修，菜单层仍无 subtabs） |
| 辅盘 auxchart | `techniqueMenu.ts:55-74`（12 subtabs，全部 kind germany + variant） | 12/12 id 对齐原版 `constants/SubTabRegistry.js:17-20`；面板 `renderers/AuxiliaryChartBoard.tsx`、`ModuleResults.tsx:793`；量化盘「8 虚星」口径见 `domainRegistry.ts:323`（待验是否已扩） | TH6；帮助 AuxchartHelpDoc（`helpRegistry.ts:82-86`） | harmonic/draconic/relocation 又是顶层 kind（`domainRegistry.ts:62`、`ModuleResults.tsx:733`）→ 双入口 | `ModuleResults.tsx:733,793` |
| 合盘 relativechart | `techniqueMenu.ts:75-89`（6 subtabs = 6 模式） | 6/6：比较/组合/影响/时空中点/马克斯/关系量化 → `renderers/SynastryBoard.tsx:26-29,83-86,314-320` 六个 subMode 全接；第二人输入走 `App.tsx:466-477` | TH6；相对帮助 `helpRegistry.ts:79-80` | 合盘另有 `SynastryBoard` 独立入口 + 占星结果页双人 pill（matrix §5，待验） | `SynastryBoard.tsx`、`App.tsx:466-477` |
| 数算 shusuan | `techniqueMenu.ts:90-107`（9 subtabs） | 9/9 学派注册；面板 `renderers/ShuSuanBoard.tsx`、`renderers/shusuan/*`（含 `KinastroNativePanel.tsx` 鬼谷/北极/南极/蠢子四派 `:7-24`、`TiebanFrameworkPanel.tsx`）；铁板仍「框架」层 | TH6 | shusuan 聚合 + 9 个学派 kind（matrix §5） | `renderers/shusuan/TiebanFrameworkPanel.tsx` |
| 其他（命） mingother | `techniqueMenu.ts:108-119`（策天/演禽/一掌经） | 3/3：`ModuleResults.tsx:714` cetian、`:957` xianqin、`:958` yizhangjing | TH6 | 原版把演禽/一掌经归卜（matrix §2 其他（命）行） | `techniqueMenu.ts:108-119` |
| 三式 sanshiunited | `techniqueMenu.ts:120`（无 subtabs） | 原版 16+ 嵌套页；当前 `renderers/sanshi/SanShiUnitedPanel.tsx:77-94` `SANSHI_DEEP_TABS` 17 项（概览/太乙 4/六壬 5/遁甲 3/紫微四化/合参）且在面板内切换，**菜单层无子页签** | TH6；帮助落空（见下） | 三式聚合 vs 独立 六壬/遁甲/太乙 菜单（`techniqueMenu.ts:121-124`）重复 | `techniqueMenu.ts:120`、`helpRegistry.ts:143-146`（复核：帮助 ✅ d6c5537 `helpRegistry.ts:132`；菜单层 subtabs ⏳ 未加） |
| 六壬 liureng | `techniqueMenu.ts:121` kind liureng-gods | 原版 8 页签 + 25 起课法；当前右栏 8 页签 `renderers/liureng/LiuRenRightDeck.tsx:12-21`（格局/信息/毕法/参考/概览/占断/取象/七政）、起课法 26 项 `components/moduleForm/completeModuleDirectory.ts:399-406`（测试 `web/tests/liureng-25-methods.test.ts`） | TH6 | liuren / liureng-gods 双写法（`platform/offlineCalculationEngine.ts:189-194`） | — |
| 遁甲 dunjia | `techniqueMenu.ts:122` kind qimen | 原版 概览/神煞/八宫/化解/用神；当前 `renderers/QiMenNinePalaceBoard.tsx` + `renderers/qimen/QiMenSettingsSidebar.tsx`（设置面真实） | TH6 | — | — |
| 六爻 guazhan | `techniqueMenu.ts:123` kind guazhan | 6/6：`renderers/liuyao/LiuYaoNativeBoard.tsx:53-60` | TH6 | liuyao / guazhan 双写法（`archive/types.ts:108-109`） | — |
| 太乙 taiyi | `techniqueMenu.ts:124` | 6/6：`renderers/taiyi/TaiYiNativeBoard.tsx:44-51` | TH6 | 三式嵌套内又有一份太乙页签 | — |
| 分至 jieqichart | `techniqueMenu.ts:125` kind fenzhi | 原版 24 节气总表 + 二分二至×（星盘/宿盘/3D）；当前 `renderers/FenZhiJieQiBoard.tsx:27-30` 生成 24×N 页签 | TH6 | — | — |
| 风水 fengshui | `techniqueMenu.ts:126` | 原版 5 页 + 18 理气派；当前 `renderers/LuoPanDial.tsx:22` WORKSPACE_TABS、`renderers/FengshuiEngineWorkspacePanel.tsx` | TH6 | — | — |
| 塔罗 tarot | `techniqueMenu.ts:127` | 原版 10 页签/14 牌组/71 牌阵；当前 `renderers/TarotSpreadBoard.tsx`（matrix §2：5 套牌组只有原生 reading） | TH6 | — | — |
| 其他（卜） cnyibu | `techniqueMenu.ts:128-150`（14 subtabs） | 14/14 id 对齐原版 `SubTabRegistry.js:24`，**顺序不同**：guice/xiaoliuren/xiaochengtu/feigong 被提到 jingjue/shenyishu/geomancy 之前（`techniqueMenu.ts:141-147`） | TH6 | — | `techniqueMenu.ts:141-147`（✅ e19200b 已按原版顺序锁定 `:128-152`） |
| AI 分析 aianalysis | `techniqueMenu.ts:151` page ai | 原版 分析/历史/资料/模版/设置/进阶；当前 `web/src/AIPanel.tsx:105`、`:818-860` 四页签（对话/资料/模版/进阶） | 页面型，无统一页头 | — | `AIPanel.tsx` |
| 天文馆 planetarium | `techniqueMenu.ts:152` page planetarium | 单页场景（`App.tsx:1208-1216`） | 页面型 | — | — |
| 黄历 calendar | `techniqueMenu.ts:153` kind calendar | 原版 农历/老黄历/通书择日/日子馆；当前 `renderers/calendar/CalendarAlmanacBoard.tsx`（测试 `calendar-four-tabs-and-tongshu-schools.test.tsx`） | TH6 | calendar + nongli 双 kind（`domainRegistry.ts:690,699`，`ModuleResults.tsx:761` 合并渲染） | `domainRegistry.ts:690` |
| 辅助 cntradition | `techniqueMenu.ts:154-165`（3 subtabs） | 3/3：guasym/cuangong12/pithy → `ModuleResults.tsx:715-717` | TH6 | 三者又各是独立 kind（auxiliary-*），原版是「辅助」聚合（matrix §2） | — |
| 玄学史 xuanshi | `techniqueMenu.ts:166` page xuanshi | 原版 12 子页；当前 `App.tsx:1259-1292` + `web/tests/xuanshi-12-subpages.test.tsx` | 页面型 | — | — |
| 3D 星盘 astrochart3D | `techniqueMenu.ts:167` kind chart3d | `ModuleResults.tsx:751` SpaceChart | TH6 | 3D 主限天球另在星运页（inventory §5.2-8） | — |
| 数据库 astrodata | `techniqueMenu.ts:168` page astrodata | 原版 Astrodata 名人库；当前 `App.tsx:1224-1257` | 页面型 | 移动 MoreSheet 也有一项（`MoreSheet.tsx:21-26`） | — |
| 择日 zeri | `techniqueMenu.ts:169-187`（10 subtabs） | 10/10 id 对齐 `SubTabRegistry.js:27-29`；面板 `renderers/zeri/*`、`ModuleResults.tsx:937` | TH6；**帮助落空**（zeri 在 UNMAPPED，见下） | — | `helpRegistry.ts:143-146`（✅ d6c5537 `helpRegistry.ts:133` 已接通） |
| 书籍阅读 astroreader | `techniqueMenu.ts:188` page astroreader | `App.tsx:1294-1298` + `renderers/reader/ReaderBoard.tsx:36` 3 页签 | 页面型 | MoreSheet 第二入口（`MoreSheet.tsx:33-38`） | — |
| 星阙直播 liveplayer | `techniqueMenu.ts:189` page liveplayer | **无渲染分支**：`appRoute.ts:38` 允许该 page，`App.tsx` 的 `page ===` 分支（`:926,962,1139,1158,1164,1170,1208,1218,1224,1259,1294`）无 liveplayer → 空白外壳页；`ModuleResults.tsx:944` 有 MediaBoard 但无 kind 可进入 | 无 | — | `techniqueMenu.ts:189` 或 `App.tsx`（✅ d6c5537：新增 `pages/liveplayer/LivePlayerPage.tsx`，`App.tsx:1457-1467` 渲染真页） |
| 管理工具 admintools | `techniqueMenu.ts:190` page admin | `App.tsx:1218-1222`（仅 ADMIN） | 页面型 | AdminToolsBoard + Admin.tsx 两套（matrix §5 末行） | — |

## 四、子页签注册表对照

原版合法集：`constants/SubTabRegistry.js:17-35`；温启记忆 `:62-91`（rememberSubTab/recallSubTab/restoredSubTab，按合法集回落首档）。当前没有独立「子页签注册表」，合法集即 `techniqueMenu.ts` 内联 subtabs，且无「上次子页签」持久化（只有 hash 路由，`routes/appRoute.ts:46-51`）。→ 复核（2026-10-23）：✅ 已修复（e19200b；`design/subTabMemory.ts:18,82,90` + `App.tsx:103,983,1143` 接线，测试 `subtab-memory.test.ts`）。

| 家族 | 原版 | 当前 | 差异 |
|---|---|---|---|
| 辅盘 | 12（`SubTabRegistry.js:17-20`） | 12（`techniqueMenu.ts:60-73`） | id 全对；label 本地化（量化/十三分/十二分/占星地图/重置盘/调波盘/龙盘/骰子/卜卦盘/择日盘/世俗盘/巴比伦） |
| 卜·其他 | 14（`:24`） | 14（`techniqueMenu.ts:134-149`） | 集合一致，顺序 4 项错位（`:141-147`；✅ 2026-10-23 复核：e19200b 已按原版锁定 `techniqueMenu.ts:128-152`） |
| 择日 | 10（`:27-29`） | 10（`techniqueMenu.ts:175-186`） | id 全对；label 用中文术名（天星/奇门/黄历/八字/太乙/紫微/六壬/三式/七政/印度） |
| 辅助 | 3（`:32`） | 3（`techniqueMenu.ts:160-164`） | 对 |
| 合盘 | 注册 4（`:35`），实际 6 页（inventory §0.1 注） | 6（`techniqueMenu.ts:81-88`） | 当前更完整；matrix §3 按 6 验收 |
| 六壬起课法 | 25（原版 `LiuRengMain.js:3875`） | 26（`completeModuleDirectory.ts:399-406` QI_METHODS） | 数量对齐，命名待验 |
| 星运推运 | 28 页签 | 7 kind（`helpRegistry.ts:71-77`） | 21 页签缺口（matrix §2 星运行） |

帮助注册表与子页签的耦合缺陷：`helpRegistry.ts:64-136` 以「本仓 kind」为键（不是原版菜单键/子技法键），导致两组菜单拿不到手册——`helpRegistry.ts:143-146` 显式把 `sanshiunited`、`zeri` 放进 `UNMAPPED_HELP_DOCS`，而菜单 kind 正是 `sanshi`（`techniqueMenu.ts:120`）与 `zeri`（`:174`），于是三式页与择日页的帮助按钮弹出 `HelpSheet.tsx:17,140` 的「该技法暂无操作手册」。原版按菜单/子技法取书（`techniqueHelpRegistry.js:70-75`，29 个键，另有 `SUBTECHNIQUE_HELP_KEYS=['germanytech']` `:68` 支持子页优先）。→ 复核（2026-10-23）：✅ 空态已修（d6c5537；`helpRegistry.ts:132-133` 按真实 kind `sanshi`/`zeri` 登记，`UNMAPPED_HELP_DOCS` 已删除）；仍以 kind 取书（原版按菜单/子技法键）未改，见 §七.8。

## 五、导航交互一致性（原版 HomePageSetup / 页头导航 vs 当前四套入口）

| 能力 | 原版 | 当前 | 差异/证据 |
|---|---|---|---|
| 30 菜单分组总览 | 导航弹窗 + 首页 | 首页「全部技法」`AllTechniques.tsx:65-167`（4 组 chips `:92-105`、卡片 `:120-146`）、`MobileTechniquesPage`（`App.tsx:1139-1156`） | 已具备（唯一完整入口） |
| 窄屏默认 | 弹窗按需打开 | 窄屏默认折叠，需「展开全部技法」`AllTechniques.tsx:20,24,76-88,90`；折叠态另有 4 个分组入口（`AllTechniques.tsx:92-108`、`data-testid="all-techniques-groups"`，点分组即展开并过滤，样式 `styles/v2/pages.css:1936-1971`） | 30 菜单在手机上首屏不可见 → 复核（2026-10-23）：✅ 已修复（首屏直接给「命/卜/工具/内容与管理」四组 + 每组项数，测试 `home-all-techniques.test.tsx` 5 例） |
| 搜索 | label+group+keywords，命中显示「含 X」`HomePageSetup.js:25-43`；placeholder「搜索模块或术法」+⌘K `:180-189` | `AllTechniques.tsx:26-35` 搜 label+keywords+子页 label；placeholder「搜索技法、子页或别称」`:60` | 缺「含 X」提示/⌘K；**且全表 30 项无一个 keywords 字段**（`techniqueMenu.ts:16-27` 有该字段但 `37-191` 无一处赋值）→ 别名搜索形同虚设 → 复核（2026-10-23）：✅ keywords 已补（e19200b；`techniqueMenu.ts:195-245`，30 菜单全有别名，测试 `design-technique-menu.test.ts:35`）；复核（2026-10-23）：⌘K ✅ 已具备（`App.tsx:297-303` 全局 Ctrl/⌘+K、`TopBarActions.tsx:328` 导航按钮）；「含 X」提示不做——命中项已由分组 chips 与列表本身表达范围，再加提示是噪声（`AllTechniques.tsx:26-35`） |
| 中文分组 rail | 「命盘与推运/易与三式/工具工作台/内容与管理」`HomePageSetup.js:152-160` | 组头直接用「命/卜/工具/内容与管理」`AllTechniques.tsx:115-118` | 缺 rail + 缺长名 |
| 最近使用 | `recentKeys`（currentKey + aianalysis + sanshiunited）`HomePageSetup.js:168-171` | 无 | 缺 |
| 工具组「小工具」 | commtools 入口 `HomePageSetup.js:245-256` | 无 | 缺 |
| 空结果 | 「没有找到匹配的模块」`:260-261` | `AllTechniques.tsx:153-165` + 清除筛选 | 对齐（文案不同） |
| 桌面侧栏 | 原版无侧栏（页头+弹窗） | 9 项 `Sidebar.tsx:12-31`（首页/技法/AI/我的 + 4 内容 + 管理） | 30 菜单在桌面不可发现（须回首页） |
| 移动底栏 | — | 5 项 `BottomTabBar.tsx:10-15`；「更多」→ `MoreSheet.tsx:21-52` 仅 5 项 | 30 菜单移动端只有首页矩阵 |
| 技法选择器 | 导航弹窗（30 项全可点） | `TechniquePicker.tsx:54-59` 只处理 `item.kind`；7 个 page 型菜单（`techniqueMenu.ts:151,152,166,168,188,189,190`）点击无反应；子页 chips `:68-86` 只处理 `tab.kind`，direction 的「星运」子页（`:47` 无 kind）也是死项 | **交互缺陷：7+1 个死项**（首页矩阵里同样 7 项可跳 page `AllTechniques.tsx:49`，两处行为不一致）→ 复核（2026-10-23）：✅ 已修复（d6c5537；`TechniquePicker.tsx:60-68,85-92` 走 `onOpenTarget`，`App.tsx:964-998` openPickerTarget，测试 `picker-liveplayer.test.tsx:22`） |
| 子页签条 | 原版每页有合法子页签条 | `TechniquePage.tsx:89-98` 仅 `subTabs.length>1` 才渲染 → 8 个注册了 subtabs 的菜单有 chips，其余 22 个菜单在页内无子页导航 | 缺 22 个菜单的子页签层 → 复核（2026-10-23）：✅ 收口（有 subtabs 的 8 个菜单共 59 档现在页内条全出：`design/workbench.ts:68-70` 的 workbenchTabs 不再过滤无 kind 档、`TechniquePage.tsx:89-98` 渲染 `data-testid="technique-subtabs"`；其余 22 个菜单在 `techniqueMenu.ts` 数据层就没有 subtabs（单层技法），无内容可显示，非 UI 缺口；测试 `subtabs-strip.test.tsx` 7 例） |
| 状态记忆 | rememberSubTab/recallSubTab + 温启快照 `SubTabRegistry.js:62-91` | 仅 route hash（`appRoute.ts:46-51`） | 切走再回来不还原上次子页 → 复核（2026-10-23）：✅ 已修复（e19200b；`design/subTabMemory.ts:82,90`，`App.tsx:983,1143`） |

## 六、P0 十条判定（matrix §4，逐条）

| # | P0 项 | 判定 | 证据 | 剩余缺口 |
|---|---|---|---|---|
| 1 | 恢复 30 主菜单可达性（首页分组菜单 + 桌面经典总览） | **部分** | 30 项注册表 `techniqueMenu.ts:37-191` + 首页矩阵 `AllTechniques.tsx:65-167` + 计数测试 `web/tests/design-technique-menu.test.ts:7-10`；但侧栏 9 项（`Sidebar.tsx:12-31`）、选择器 7 死项（`TechniquePicker.tsx:54-59`）、窄屏折叠（`AllTechniques.tsx:20-24`）、无「经典总览」页 | 桌面总览页（`Sidebar.tsx:12-31` 仍 9 项，30 菜单须回首页或 ⌘K `App.tsx:297-303`）；选择器 page 型 ✅ d6c5537、keywords ✅ e19200b；窄屏折叠 ✅ E8（`AllTechniques.tsx:92-108`）；30 菜单可达性 ✅ E8（`menu-reachability.test.tsx` 逐项点击断言路由） |
| 2 | 辅盘总入口 + 12 子页可达 + 量化/十三/十二分/germany 建盘 | **已做（入口/子页）** | 一级菜单 `techniqueMenu.ts:55-74`；12 子页 kind=germany+variant；面板 `renderers/AuxiliaryChartBoard.tsx`、`ModuleResults.tsx:793`；测试 `aux-derived-subcharts.test.tsx`/`aux-acg-subchart.test.tsx` | 量化盘是否仍 8 虚星（`domainRegistry.ts:323` 文案如此写）待验；germany 建盘参数链未核 |
| 3 | 合盘独立入口 + synastry/composite 原生可达 + 比较盘双轮 | **已做** | 一级菜单 `techniqueMenu.ts:75-89`；6 subMode 全接 `renderers/SynastryBoard.tsx:26-29,314-320`；双人输入 `App.tsx:464-477`；测试 `synastry-submodes-wired.test.tsx` | 比较盘双轮视觉是否复刻原版未核（`renderers/relative/RelativeComparePanel.tsx` 存在） |
| 4 | 印占 8→16 页签、14 种大运、高级口径 | **已做** | 16 页签 `renderers/vedic/VedicDashaDeck.tsx:33-50`；大运 15 档 `renderers/astroClassical/astroConst.js:1806-1826`；测试 `vedic-deck-16-tabs.test.tsx`、`native-vedic-dasha-display.test.tsx` | 菜单层无 subtabs（`techniqueMenu.ts:53`），子页只能在结果面板内切换；复核 2026-10-23 ⏳ 仍未加 subtabs |
| 5 | 六壬 25 起课法 + 右栏深度 | **已做** | 26 起课法 `completeModuleDirectory.ts:399-406`；右栏 8 页 `renderers/liureng/LiuRenRightDeck.tsx:12-21`；测试 `liureng-25-methods.test.ts`、`liureng-right-deck.test.tsx` | 命名与原版 25 法逐项对照待验 |
| 6 | 数算四派与铁板秘传层 | **部分** | 9 学派 `techniqueMenu.ts:96-106`；四派面板 `renderers/shusuan/KinastroNativePanel.tsx:7-24`；铁板 `renderers/shusuan/TiebanFrameworkPanel.tsx` + `platform/shusuan/tiebanFramework.js` | 铁板仍是 framework 层（测试名 `shusuan-tieban-framework.test.ts` 亦为框架口径）；秘传表未取数 |
| 7 | 七政 Moira 规则层 + kinastro 9 页签 | **部分** | Moira 规则 `platform/qizheng/qizhengMoiraRules`、7 快查 `renderers/qizheng/QiZhengStudio.tsx:34-42`、Moira 面板 `QiZhengMoiraPanel.tsx`/`QiZhengMoiraWheel.tsx`；测试 `qizheng-moira-patterns.test.tsx` | `renderers/qizheng/` 无 9 页签轨（无 TABS 数组），kinastro 9 页签未复刻 |
| 8 | AI 资料/模版/进阶 + Agent 工具 | **部分** | 四页签 `AIPanel.tsx:105,818,848,860`（对话/资料/模版/进阶）；`ai/AiAdvancedPanel.tsx` | Agent/TaskCenter/Automation/WebSearch/ExternalAgent/ActionLedger 无对应文件（`web/src/ai` 下无同名模块） |
| 9 | 三式/太乙嵌套页签 | **已做** | `renderers/sanshi/SanShiUnitedPanel.tsx:77-94` 17 项；太乙 6 页 `renderers/taiyi/TaiYiNativeBoard.tsx:44-51`；测试 `sanshi-deep-tabs.test.tsx`、`taiyi-six-tabs.test.tsx` | 菜单层无 subtabs（`techniqueMenu.ts:120-124`），嵌套页签只能在面板内发现 |
| 10 | 其他卜三法正式入口 | **已做** | 皇极轨策/小六壬/飞宫小奇门三 kind 在 `techniqueMenu.ts:141-144`，面板 `ModuleResults.tsx:920-922`（`GuiceCompleteSourcePanel`/`OtherDivinationSourcePanel`/`FeiGongNativePanel`）；测试 `guice-complete-source-native.test.tsx`、`feigong-original-full-native.test.tsx` | — |

## 七、风险 / 技术债 / 明显缺口

1. **页头动作整套缺失**（P0 级可用性）：AI 导出（4 格式）、设置下拉（5-9 项）、新命盘、配色档、昼夜切换、账户菜单都不存在；主题切换被埋在个人中心（`ProfileSettings.tsx:23-33`），技法页用户无法在盘面上切昼夜。证据：`TechniqueHeader.tsx:25-45` 全文、`AppShell.tsx:133` header 插槽未使用、全库无 `aiExport`。→ 复核（2026-10-23）：✅ 已修复（d6c5537；`TopBarActions.tsx:281-465` + `AppShell.tsx:102` 宿主 + `platform/aiExport.ts`）；唯一残留是「当前模块按钮」（⏳，见 §二 第 3 行）。
2. **帮助文案与 UI 不一致（会误导用户）**：帮助仍在讲「顶栏设置下拉 / AI导出设置 / 新命盘下拉」（`renderers/help/AstroHelpDoc.tsx:106-129`），但当前无这些控件；三式/择日帮助直接空白（`helpRegistry.ts:143-146` → `HelpSheet.tsx:17,140`）。→ 复核：✅ 已修复（d6c5537；`AstroHelpDoc.tsx:106-127` 改写为真实控件；`helpRegistry.ts:132-133` 接通三式/择日，未注册 kind 空态保留但不再命中这两个菜单）。
3. **两套 IA 并存**：移动端按 domain cluster 分组（`domainRegistry.ts:100-119`：sanshi 簇含 qimen/taiyi/liureng-gods/jinkou/sanshi；iching 簇含 guazhan/wuzhao/…），桌面按 30 菜单（`techniqueMenu.ts`）。两套都能发起同一 kind，是 matrix §5「重复入口」的根因；`MobileTechniquesPage`/`MobileDashboardPortal` 走的是 cluster 面。→ 复核（2026-10-23）：✅ 收口（E5；`domainRegistry.ts:4-13` 注释把 cluster.kinds 定义为纯视图分组、导航唯一真值是 `design/techniqueMenu.ts` 经 `design/workbench.ts` 解析；13 个「菜单不可达 kind」在 `design/kindEntry.ts:26-44` 显式登记，`tests/ia-convergence.test.ts` 7 例锁定「契约 kind − 菜单可达 kind」精确等于该白名单；活入口只剩 TechniquePicker 与 MobileTechniquesPage，且都收敛到 `App.tsx` 的 autoStartTechnique）。
4. **7 个 page 型菜单在技法选择器里是死项**（`TechniquePicker.tsx:54-59`），与原版「导航弹窗 30 项全可点」直接冲突；首页矩阵却可跳（`AllTechniques.tsx:49`）→ 同一数据两种行为。→ 复核：✅ 已修复（d6c5537；`TechniquePicker.tsx:60-68,85-92` + `App.tsx:964-998`，测试 `picker-liveplayer.test.tsx:22`）。
5. **星阙直播是空壳页**：`appRoute.ts:38` 允许 page 但 `App.tsx` 无渲染分支（`:926-1294` 无 liveplayer），点击后只剩外壳；`ModuleResults.tsx:944` 的 MediaBoard 无 kind 可达。→ 复核：✅ 已修复（d6c5537；新增 `pages/liveplayer/LivePlayerPage.tsx`，`App.tsx:1457-1467`，测试 `picker-liveplayer.test.tsx:58`）。
6. **keywords 字段全表未填**（`techniqueMenu.ts:16-27` 定义、`37-191` 未赋值），导致搜索「天纪/六爻/紫微斗数」等原版别称不通；原版每项都带 keywords（`pages/index.js:199-225`）。→ 复核：✅ 已修复（e19200b；`MENU_KEYWORDS` `techniqueMenu.ts:195-234` 注入 `:242-245`，30 条全有别名）。
7. **子页签状态不持久**：原版 `SubTabRegistry.js:62-91` 的 rememberSubTab/recallSubTab + 温启快照缺失，仅靠 hash；跨设备/刷新后落在首档。→ 复核：✅ 已修复（e19200b；`design/subTabMemory.ts` + `App.tsx:983,1143`，测试 `subtab-memory.test.ts`）。
8. **帮助以 kind 为键**：`helpRegistry.ts:64-136` 需要 kind 才能命中，菜单级（`menu.id`）与 22 个无 subtabs 菜单没有独立手册入口；原版 `techniqueHelpRegistry.js:33-63` 是 29 个菜单/子技法键。→ 复核（2026-10-23）：✅ 收口（E5；「以 kind 为键」写成有意设计：菜单/子页先经 `renderers/help/helpKeys.ts:20-23` 的 resolveHelpKey（页面键 ai/astrodata/xuanshi 优先）解析成 kind；`helpRegistry.ts:156` HELP_UNMAPPED_KINDS=[] 且 `tests/help-coverage.test.ts` 对照 rust 契约 40 kind 实时核对，漏手册即红；guice/xiaoliuren/feigong 补接 CnyibuHelpDoc `helpRegistry.ts:120-122` + TITLE_FALLBACKS `:166-170`）。
9. **测试覆盖缺口**：`design-technique-menu.test.ts:12-17` 只校验「kind 或 page 非空」、`:19-32` 校验 kind 在模块目录内，**没有**「每个菜单点击后确实进入对应页/排盘」与「page 型选择器可跳」的用例；页头动作、`liveplayer` 空壳、keywords 搜索均无用例。已有覆盖：`design-routes.test.ts`（10 例）、`design-shell.test.tsx`（4 例）、`design-workbench.test.tsx`、`help-manuals.test.tsx:248-252`（空态）、`home-page.test.tsx`。→ 复核（2026-10-23）：✅ 已补（E8 新增 `menu-reachability.test.tsx` 3 例：选择器 30 项分组顺序、逐个点击 30 个菜单断言 page/step/menu/subtab 且工作台真渲染、星运子页 → `#chart/direction`；加上 d6c5537/e19200b 的 `topbar-actions`/`ai-export`/`picker-liveplayer`/`subtab-memory`/`module-registry-single-source`，并补 `help-coverage`/`ia-convergence`/`subtabs-strip`）。
10. **窄屏首屏不可发现 30 菜单**：`AllTechniques.tsx:20-24,90` 默认折叠 + 侧栏/底栏/更多都只有 4-9 项，与 matrix §7「移动 390px 走一遍」的验收口径有冲突。→ 复核（2026-10-23）：✅ 已修复（折叠态不再只剩一句「展开全部技法」：`AllTechniques.tsx:92-108` 首屏直接给 4 个分组入口（含项数），点一下即展开该组，搜索与「展开全部技法」仍在；测试 `home-all-techniques.test.tsx` 5 例；样式 `styles/v2/pages.css:1936-1971`）。

## 附：验证命令（只读建议，本次未执行）

- `cd web && npx vitest run tests/design-technique-menu.test.ts tests/design-routes.test.ts tests/design-shell.test.tsx tests/design-workbench.test.tsx`（IA 骨架用例，无需后端）
- `cd web && npm test -- --run`（全量，`web/tests` 共 498 个测试文件；`web/package.json:7-16` 提供 dev/test/typecheck/build 脚本）
- `cd web && npm run typecheck`（`tsc --noEmit`，`techniqueMenu` 的 IconName 类型可在编译期挡住图标拼写错误）

## 2026-10-23 收口复核（E8）

本轮只做 IA 收口与复核取证，未改 renderers 层。

- **修复（第 135 条）**：`web/src/pages/home/AllTechniques.tsx:92-108` 折叠态新增 4 个分组入口（`data-testid="all-techniques-groups"`，每个按钮带该组项数，点击即 `setGroup(value)+setOpen(true)`），分组条渲染在 `.xy-all-body` 之外（既有 `home-profile-responsive.test.tsx:100-113` 断言折叠态 body 仍挂载且 `hidden=true` 不可破坏）；样式 `web/src/styles/v2/pages.css:1936-1971`（2 列栅格、`min-height: var(--xy-touch)`、全部走 `--xy-*` token，无硬编码色值）。
- **修复（本轮新发现，非表内条目）**：`web/src/App.tsx` `openResult()` 的结果页规范化会把上一技法的 subtabId 带到新技法（实测：点「合盘」→ 回首页 → 点「数算」，路由变成 `#chart/result/shusuan/Comp`，Comp 是合盘的子页）。已加归属校验——只在 `familyMenu.subtabs.some(tab => tab.id === candidateSubtab)` 时保留 `keepSubtab`，否则丢弃。
- **新增可达性用例（第 134 条）**：`web/tests/menu-reachability.test.tsx` 3 例 —— ① 选择器按 `menuGroups()` 分组顺序列出 30 个一级菜单；② 逐个点击 30 个菜单，按手写 oracle 断言 `readRoute()` 的 page/step/menu/subtab（单 kind 菜单 canonical 为 `#chart/result` 不带宽 menu），并断言 `#xy-main` 渲染非空且已离开首页；③ 点「星运」子页后 `mode=direction` 且 hash=`#chart/direction`。
- **复核结论**：#24（页头「当前模块」按钮）判 ✅ —— 现代等价物是 `web/src/shell/TopBarActions.tsx:328`「导航：切换技法与页面」+ `web/src/pages/technique/TechniqueHeader.tsx:34`「切换技法」+ `web/src/App.tsx:297-303` 的 Ctrl/⌘+K（形态由弹窗改为选择器）；#27/#133（帮助按 kind）判 ✅，口径见 §七 第 8 条；#106（子页签条）判 ✅ 收口——22 个菜单无 subtabs 属数据设计（`techniqueMenu.ts` 30 项中 8 项有 subtabs、共 59 档），不是 UI 缺口；#134/#135 见上两条。
- **已知遗留（不修理由）**：单 kind 菜单结果页的 hash 会被规范化成 `#chart/result`（`web/src/routes/appRoute.ts:111-122` routeHash 只在 `menu` 存在时拼 menu），刷新后无法从 URL 还原选中的单层技法。这是「menu 只对多子页宿主有意义」的既有设计（`openResult` 的 keepMenu），修它要动深链契约，且真正的补齐项是本表已记的「桌面经典总览页」，本轮不动。
- **本轮实测**：`cd web && npx tsc --noEmit` → EXIT 0；定向回归 `npx vitest run tests/{menu-reachability,home-all-techniques,design-technique-menu,home-page,home-profile-responsive,design-routes,design-shell,app}` → **Test Files 8 passed (8) / Tests 53 passed (53)**。
