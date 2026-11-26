# PC 全功能移植核对：功能覆盖静态审计（2026-10-05）

审计对象：移动 `codex/modules-ai` / `f69f5482e66607062130871e3e9d6311c45f4a0e`。未修改代码、PC 项目、服务、Git；唯一新增本报告。证据来自当前文件读取、入口/引用/分支扫描。未执行浏览器、端到端操作、像素截图比较或线上计算，因此“已接入”只表示代码存在并可从当前入口到达，不等于计算正确或功能完整。未采用旧 migration-coverage.md 的完成率。

路径缩写：

- `P/` = `C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src/`
- `M/` = `C:/Users/mi/Desktop/Horosa/horosa-mobile/`

## 最重要的 5 个发现

1. **PC 源码宿主已写入仓库，但没有接到当前主应用。** `M/web/src/main.tsx:2` 导入 `App`；`App.tsx:1-36` 不导入 `PcTechniqueHost`。全 `web/src` 扫描 `PcTechniqueHost` 只有 `web/src/pc/PcTechniqueHost.tsx:8,16` 自身声明。当前实际本命显示走 `ResultPanel.tsx:259-289` 中 `AstroWheel` + `AstroInfoDeck`，不是 PC 的 `NatalHost`。独立源码宿主 `pc-ui/src/main.jsx:4,22-24` / `natalHost.jsx:11-25` 有实现，但契约仅支持 `astro.natal`（`pc-contract/types.ts:26`）。不能把“拷贝/编译源码”算成全 PC 技法已接入。
2. **同名页签掩盖了多处固定演示值或伪操作。** 星运工作台 25 个页签中，24 个分支没有 PC 引擎调用：`AstroDirectBoard.tsx:154-298`，`techniquePanels.tsx:1-6` 只导入 React 和显示常量。赤纬是固定列表（114-122），次限相位是固定文本（34-44），恒星大运统一从 Ketu 零岁起（191-209）；主限在线失败时生成与经纬/天体位置无关的取模事件（`primaryDirectionEngine.ts:363-365,388-429`）。印度大运是固定 2016→2136 表（`VedicKundali.tsx:68-77`）；风水“上传”只改 boolean、“框选/入户门”只 alert、“导出成功”也只 alert（`LuoPanDial.tsx:111-127,153`）。
3. **27 个 PC 一级技法/工具入口中，至少 5 个整组没有当前主应用工作流：三式合一、天文馆、辅助、玄学史、择日。** 数据库也未移植：用 6 条硬编码名人取代 PC 离线 SQLite 全库。移动“上古三式绝学” cluster 是奇门/太乙/六壬神将/金口诀的聚合名，不是 PC `SanShiUnitedMain` 的联合起盘、联动与子面板（`domainRegistry.ts:80-86`）。
4. **聚合技法的真实子功能差距可明确量化。** PC 星运 28 → 移动 25，缺月相推运/产前朔望/多重回归。辅盘 PC 12 → 移动后端只有量化、重置、谐波、龙盘 4 种相关计算；新增 12 按钮只改变高亮，没有驱动对应内容/计算。合盘 PC 6 → 后端比较/组合 2，影响/时空中点/马克斯/关系量化没有 PC 实现；移动“关系量化”另有自编评分，不能视为 PC 算法等价。数算 PC 9 家 → 后端 6 家，参评数/河洛/神数正传缺失。其他卜术 PC 14 → 8 对应后端或本地显示，缺宿盘、统摄、皇极轨策、小六壬、小成图、飞宫小奇门。择日 10 分册全缺。
5. **当前模块目录标记和功能完成之间没有一一对应关系。** 此次直接解析当前 `ModuleCatalog.java` 得到 39 条后台记录，`ModuleForm.tsx:24-64` 另有 5 条本地模块，共 44 个唯一 kind；不是把旧交付结论套到当前。但后台除六壬神将外默认把所有条目标 `complete-core`（`ModuleCatalog.java:50-53`），5 个新增本地模块也都标 complete-core。它们提交时只建立 `result: {}`（`App.tsx:459-480`），六爻/分至等随后显示固定默认盘；这证明模块计数、名称或 coverage 标签不能作为 PC 全功能、算法等价、像素等价的证据。

## 27 个 PC 一级入口逐项表

下表的 PC 数量指当前 PC 原始入口/页签/技法清单；移动端同名面板数量仅指名称或按钮已出现，均不表示对应 PC 功能已经完工。

| PC 入口 | 当前已接入（代码层） | 仍缺 / 不能算完成的子功能 | 关键证据 path:line |
|---|---|---|---|
| 本命/占星 | 原生黄道轮、行星数据、6 个信息透镜；独立 PC 本命宿主已有源码 | PC 源码宿主未接主 App；PC 埃及页、解读/富文本笔记/批注与完整源码交互未交付到主流程。新增面板不能证明 PC 七页签和全部控制等价 | `P/components/astro/AstroChartMain.js:117,201,808,813,818`; `M/web/src/main.tsx:2`; `M/web/src/ResultPanel.tsx:259-289`; `M/web/src/renderers/AstroInfoDeck.tsx:132-134`; `M/pc-ui/src/main.jsx:22-24` |
| 星运 | 25 页签原生工作台；另有 7 种原有后台计算模块；主限表尝试在线端点 | PC 实有 28 页签，缺月相推运/产前朔望/多重回归。工作台其他 24 页签多为固定演示/简化年龄算式；主限失败降级为取模伪事件。不能按 25/28 宣称 89%真实完成 | `P/components/direction/AstroDirectMain.js:1647-2051`（缺项 2027/2037/2051）; `M/web/src/direction/directionConstants.ts:16-41`; `M/web/src/direction/techniquePanels.tsx:114-122,191-209`; `M/web/src/direction/primaryDirectionEngine.ts:341-365,388-429` |
| 八字 | 四柱后台、细/简/古法盘、五行/格局信息、本地大运→流年→流月→流日选择 | PC 的精确节气月/实际月长、流时/多运限段和完整口径设置未等价迁移；移动流月按固定公历节气日期、流日恒生成 30 日。像素和古法细节尚未运行核验 | `P/components/cntradition/BaZi.js:153-155,267-274`; `M/web/src/ResultPanel.tsx:315-317,427-435`; `M/web/src/renderers/BaZiLuckFlowPanel.tsx:54-67,255-281,288-317` |
| 紫微 | 十二宫方阵、星曜、格局数据、十年大限选择高亮 | PC 大限/流年/流月/流日/流时五级运限、层级四化/飞化联动、资料参考未移植；当前 `selectedLimitIdx` 只做高亮/标签，不是完整流盘引擎 | `P/components/ziwei/ZiWeiMain.js:298-299,409-426,1745-1771`; `M/web/src/renderers/ZiWeiSquareBoard.tsx:139-143,423-431,584-610` |
| 七政 | qizhengkin 后台、轮盘、概览/星曜/宿度/神煞透镜 | PC 化曜/虚实/命曜/流曜/年限/断语/流时/择日搜索等完整侧面板和参数未接；缺黄经/宿度时用随机值，不能代表真实天文盘 | `P/components/guolao/GuoLaoChartMain.js:94-100,4167-4189,4338-4358`; `M/web/src/renderers/QiZhengWheel.tsx:78,116,124` |
| 印占 | india/chart 后台、北/南/东印盘造型、部分真实星体/五支显示 | PC 16 信息页只重绘 6 名称；大运固定、分盘只 4 张说明卡，八分/KP 为共用说明。Yoga/副星/映象/行运/年度/化解/敌友/问事/校时/纳迪、SBC/Tripataki、分盘/大运变体均无 PC 等价工作流 | `P/components/astro/IndiaChartMain.js:5807-5823,5887-5901`; `M/web/src/renderers/VedicKundali.tsx:9,68-77,501-509,558-581,612-620` |
| 辅盘 | germany/harmonic/draconic/relocation 后台计算，重绘 90°盘；12 同名按钮 | 12 按钮的 `subChart` 只参与选中样式，未切换内容或计算。13分/12分/占星地图/骰子/卜卦/择日/世俗/巴比伦这 8 项尚无对应计算入口；四已接算法也未覆盖 PC 所有参数/图表 | `P/components/auxchart/AuxChartMain.js:206-414`; `M/backend/src/main/java/com/horosa/mobile/ModuleCatalog.java:117-123`; `M/web/src/renderers/AuxiliaryChartBoard.tsx:44-45,603-628` |
| 合盘 | 比较/组合后台；原生双盘和自编评分；6 同名按钮 | PC 影响盘/时空中点盘/马克斯盘/关系量化没有等价计算。当前绘制仅 composite 分支采用 posComposite，其余影响/中点/马克斯模式复用 posB；排盘按钮未绑定事件 | `P/components/astro/AstroRelative.js:729-853`; `M/web/src/renderers/SynastryBoard.tsx:300-304,311-316,505-529`; `M/backend/src/main/java/com/horosa/mobile/ModuleCatalog.java:125-126` |
| 数算 | 邵子/铁板/鬼谷/北极/南极/蠢子 6 后台 kind；9 个重绘学派按钮 | 参评数/河洛/神数正传 3 个 PC 原生算法未接。界面学派切换不发计算；默认起数4165、条文“兄弟八人”与宫位条文填充不能算真实结果；每家的检索/密码/代码候选等细功能不等价 | `P/components/kinastro/KinAstroMain.js:184-215`; `M/web/src/domainRegistry.ts:69-74`; `M/web/src/renderers/ShuSuanBoard.tsx:25-34,83-90,112-150,167-189` |
| 其他命术 | xianqin 计算/结构化结果 | PC 3 技法中策天飞星/一掌经 2 项缺；演禽的吞啖/演法完整专业面板也未迁移 | `P/components/mingother/MingOtherMain.js:5-10`; `P/components/kinastro/KinAstroMain.js:226-230`; `M/web/src/domainRegistry.ts:96-106`; `M/backend/src/main/java/com/horosa/mobile/ModuleCatalog.java:111` |
| 三式 | 名为“三式绝学”的聚合分类 | 整个联合盘未接：概览、太乙/六壬/七政/遁甲联动、断法/毕法/用神/化解/紫微四化，不能由三个单独模块替代 | `P/components/sanshi/SanShiUnitedMain.js:4962-5337`; `M/web/src/domainRegistry.ts:80-86` |
| 六壬 | 仅 /liureng/gods 神将基础与重绘双环/示意信息页 | 四课三传计算明确仍缺；格局/占断/取象/七政等固定说明不等于 PC 算法。后台自身标 partial-core | `P/components/lrzhan/LiuRengMain.js:6253-6395`; `M/backend/src/main/java/com/horosa/mobile/ModuleCatalog.java:115`; `M/web/src/renderers/LiuRenDial.tsx:364-409,423-438` |
| 奇门/遁甲 | 后台局法（时/年/刻/金函/综合，置闰/拆补/茅山/无闰，转/飞）、九宫盘/格局/选宫 | PC 八宫、神煞、化解、用神专业模块及完整条件/设置未迁；重绘的格局/监察/关系透镜不能代替对应 PC 面板 | `P/components/dunjia/DunJiaMain.js:3124-3362`; `M/backend/src/main/java/com/horosa/mobile/ModuleCatalog.java:88-93`; `M/web/src/renderers/QiMenNinePalaceBoard.tsx:194,540-565` |
| 六爻 | 新本/变/互卦显示、选爻 | 客户端提交空结果后默认固定六爻；无摇卦、时间/数字/自定义/蓍草起卦、纳甲装卦完整算法/PC断诀/占类/参考。不能标完整六爻计算完成 | `P/components/guazhan/GuaZhanMain.js:2055-2116,2136-2142`; `M/web/src/App.tsx:459-480`; `M/web/src/renderers/LiuYaoBoard.tsx:88-112` |
| 太乙 | 后台六计类与积年法、主客/16宫/部分分栏结果 | PC 六页（概览/16宫/神煞/八门/断法/命法）未完整原生移植，当前主要是数据网格和通用字段；具体命法/断法正确性尚不能确认 | `P/components/taiyi/TaiYiMain.js:1273-1313`; `M/backend/src/main/java/com/horosa/mobile/ModuleCatalog.java:94-96`; `M/web/src/ModuleResults.tsx:534-550`; `M/web/src/renderers/TaiYiBoard.tsx:8-13` |
| 分至 | 24节气列表、四季×星/宿/3D 共13名称与原生绘图 | 实际四季星位固定偏移；年份只进名称、不参与星体天文计算，地点/分宫/黄道选择不进 seasonalChart。3D传入无 bodies 的 result，不能算四季3D盘 | `P/components/jieqi/JieQiChartsMain.js:1778-1852,2076`; `M/web/src/renderers/FenZhiJieQiBoard.tsx:19-78,105-108,234-240`; `M/web/src/SpaceChart.tsx:69-71` |
| 风水 | 4 模式名称、罗盘/固定户型造型、标记列表 | PC 2户型法+18理气派。当前上传/框选/门向/导出为 boolean 或 alert，标记随机坐标且方向恒正南；缺真实户型编辑、坐向/元运/飞星/理气18派、方案库与PNG/PDF导出 | `P/components/fengshui/FengShuiMain.js:50-90,385-387`; `M/web/src/renderers/LuoPanDial.tsx:32,81-87,111-127,153` |
| 塔罗 | 韦特样例牌库(实际30张，UI声称78)随机抽牌、正逆切换、1/3/10牌、统计/卡片说明 | 马赛/Thoth选择仅state，仍从同一deck抽；四进阶开关不参与抽牌。缺PC多牌组（雷诺曼等）、大量牌阵、开钥/定局/生命牌/日课/组合读法/计时；抽牌状态未进入Chart保存结果 | `P/components/tarot/engine/deckRegistry.js:65-79`; `P/components/tarot/TarotMain.js:1114-1120,1369,1447-1459`; `M/web/src/renderers/TarotSpread.tsx:22-32,85-104,241-259,298-333`; `M/web/src/renderers/tarotData.ts:25-491,497-501`; `M/web/src/ModuleResults.tsx:692` |
| 其他卜术 | 金口诀、皇极经世、五兆、太玄、荆诀、神易数、地占、灵棋经，共8对应项 | PC14项中宿盘/统摄/皇极轨策/小六壬/小成图/飞宫小奇门6项缺；灵棋/太玄等信息重绘不证明PC起局/断法完整 | `P/components/cnyibu/CnYiBuMain.js:325-541`; `P/constants/SubTabRegistry.js:24`; `M/web/src/domainRegistry.ts:91-116`; `M/web/src/ModuleResults.tsx:651-691,710-741` |
| AI分析 | 已有任务、事实预览、历史、general/focus模板、供应商状态/模型信息 | PC 六分区中资料库/附件导入、模板编辑、用户接口配置/切换/拉模型、进阶、MD/JSON/Word导出未等价迁移；AI当前主动过滤 pc-v1 档案，PC源码结果尚不能作为分析来源 | `P/components/aianalysis/AIAnalysisMain.js:198-204,5040-5044,5221-5223`; `M/web/src/AIPanel.tsx:26,46-59,383,489-503` |
| 天文馆 | 无对应主流程 | 整组未接；现有 Three 星图不能代替 Babylon观测天空、观测点/恒星/星官/搜索/播放等工作流 | `P/components/planetarium/PlanetariumMain.js:47-48`; `M/web/src/App.tsx:46`; `M/web/src/domainRegistry.ts:120-160` |
| 黄历 | 农历/节气/真太阳时后台、月历网格 | PC农历/老黄历/通书择日/日子馆四子页中后三个没接；月历不能代替宜忌、通书专题、日子库 | `P/components/calendar/CalendarMain.js:128-163`; `M/web/src/ModuleResults.tsx:427`; `M/web/src/domainRegistry.ts:137-143` |
| 辅助 | 农历kind中有真太阳时 | PC八卦类象/十二串宫/八字规则整组缺；真太阳时不覆盖三个资料/工具页 | `P/components/cntradition/CnTraditionMain.js:140-152`; `M/web/src/domainRegistry.ts:137-143`; `M/web/src/App.tsx:46` |
| 玄学史 | 无 | PC12子页（总览/事件/星象/微年表/人物/地图/关系/故事/时间轴/词条/搜索/案头）均无移动路由或数据UI接入。源PC本身某些条目完成程度需另核，不把其注释当完工证据 | `P/utils/xuanshiState.js:5-18`; `M/web/src/App.tsx:46`; `M/web/src/domainRegistry.ts:120-160` |
| 3D星盘 | 真实 Three.js/WebGL、轨道/星体、相机旋转缩放、五大圈层 | PC 3D 信息/相位/行星/希腊点/显示面板、相位/映点/接纳互容/围攻夹宫等PC交互未完整接入；不能认定像素/语义等价。不是完全没有3D（应保留这一事实） | `P/components/astro3d/AstroChartMain3D.js:506-544`; `M/web/src/SpaceChart.tsx:2,35-50,147-164` |
| 数据库 | 6条硬编码名人、搜索/分类、选入表单 | PC完整离线AstroDatabank SQLite、全库高级检索/详情/源引用/真实AA资料以及加入命盘未移植；6样本卡不能算PC数据库功能 | `P/components/astrodata/AstrodataPage.js:8-19,72`; `M/web/src/renderers/CelebrityDirectory.tsx:17-103`; `M/web/src/ModuleForm.tsx:337-347`; `M/web/src/domainRegistry.ts:146-151` |
| 择日 | 辅盘有“择日盘”按钮名称，黄历说明有关键词 | PC天星/奇门/黄历/八字/太乙/紫微/六壬/三式/七政/印度10分册全部缺工作流（时间区间、征象/逻辑门、结果搜索等）；辅盘按钮只高亮 | `P/components/zeri/ZeriMain.js:128-172`; `P/constants/SubTabRegistry.js:27-29`; `M/web/src/renderers/AuxiliaryChartBoard.tsx:612,620-624`; `M/web/src/App.tsx:46` |

## 数量口径与注意事项

- PC `navigationPages` 当前实际 27 项，证据 `P/pages/index.js:198-225`。抽屉另外有书籍阅读、星阙直播和管理员管理工具（752-757），不在上述27项分母中；也不能由移动 history/member/admin 自动视作PC等价。
- 当前后台 39 kind 是本次从 `M/backend/src/main/java/com/horosa/mobile/ModuleCatalog.java:84-142` 现场提取所得；前端另有5 kind，共44。它们是计算接口/显示类型数量，和PC27一级入口或众多子技法不是同一分母。
- **缺失子功能的保守下限**（避免与不同分组/后台别名混算）：星运3 + 辅盘8 + 合盘4 + 数算3 + 其他命术2 + 其他卜术6 + 择日10 = 36 个明确PC子工作流。另有整组三式/天文馆/辅助/玄学史、黄历3子页、印度更多子页以及同名演示计算不等价，未叠加进36。
- 对关系评分、月历、Three空间星图等新增/简化实现，应承认其确有代码，但不把新增算法、摘要表或固定截图复刻算为PC功能移植完成。
- 本报告没有运行像素比较，所以不计算“像素级完成百分比”。当前入口结构、条件分支和伪操作已经足以否定“全功能已完成”；具体手机/WebView环境下哪些功能实际成功，交由根代理运行验证。

历史记忆仅用于确认旧交付不能作为当前覆盖的证据，未把旧状态作为事实结论。相关记忆：`MEMORY.md:18-25`，rollout id `01a0f810-569e-7113-b682-c99cb8bbe06d`。
