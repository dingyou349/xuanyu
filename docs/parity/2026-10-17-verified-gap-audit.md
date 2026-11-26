# 2026-10-17 全菜单移植缺口复核（源码实测）

本文档记录一次对 27 个一级菜单 + 3 个隐藏主 tab 的逐域源码比对结果（原版
`astrostudyui/src` ↔ 本仓库 `web/src`、`web/src-tauri/src`），以及随后完成的对齐与
"严禁造假"改造。**结论只以两端源码与可运行测试为据**；与
`docs/parity/2026-10-12-technique-coverage.*`（机器台账）互补：台账统计候选文件与
金标规模，本文档给出现状定性。

## 一、本轮完成的"严禁造假"改造（有测试）

1. **离线引擎 fail-closed**：`platform/offlineCalculationEngine.ts` 只对真正移植的引擎
   （八字 / 紫微 / 奇门 JS 源移植）返回结果；其余一律抛
   `OfflineTechniqueUnavailableError`（`platform/offline/offlineUnavailable.ts`）。
   停用：`offlineWestern`（一阶近似行星）、`offlineVedic`、`offlineQizheng` 三个近似引擎，
   以及六爻固定卦、三张固定塔罗、固定风水标记、写死节气、固定灵棋卦、固定天文馆参数六个
   硬编码盘面。`allowedChartsOffline()` 由"全 true"改为真实能力表。
2. **传输兜底收紧**：`api.ts` 仅在 `PublicTransportError.failure === "unreachable"` 时回落
   离线引擎；**超时/取消/无效响应必须如实上报**（原实现会把超时吞成"成功"）。
3. **UI 层**：六壬课式/三传写死文案、数算面板 `|| "1221"` 型兜底假值、辅盘写死基线黄经、
   `idx%12` 伪六宫、假图形星历曲线、风水"A+ 评级"判词全部移除；罗盘方位改按坐标真实计算。
4. **标称修正**：六爻 `complete-core → unavailable`；塔罗/风水/分至/天文馆降级为
   `partial-core` 并附 `coverageNote` 说明真实边界。

## 二、本轮补齐的真功能（有测试）

| 项 | 实现 | 验证 |
| --- | --- | --- |
| 天文馆恒星层 | 原版 BSC5 8404 颗真实星表随包（`web/public/data/planetarium/bsc5-horosa.json`，`bsc5Catalog.ts` 解析） | `planetarium-bsc5-catalog.test.ts` 5 项 |
| 波斯向运应期年表 | 原版 `AstroPersianDirected.js::buildPersianHits` 完整移植（0/60/90/120/180、七政向运星、arc+360k 逐周、日期=出生+age×365.2421904） | `direction-persian-symbolic-original.test.tsx`（含手算值比对） |
| 回归轴（原版） | `AstroReturnTimelineOriginalPanel`：逐年太阳/月亮返照时刻 + 两上升；Rust 返照响应新增 `asc` | `direction-return-timeline-original.test.tsx` 3 项 |
| 流年法三盘 | 天象盘 / 原命盘 / 对比盘 + 内外圈切换（`AstroGivenYear.js` 同口径） | `direction-given-year-three-charts.test.tsx` 3 项 |
| 黄道释放层级 | 面板补 L1–L4 选择（Rust `level()` 本就支持 `stopLevelIdx` 0..3） | `western-time-lords-native.test.tsx` |
| 规范面板复位 | `SecondaryProgressionPanel` 恢复为瑞士三推运；`AstroSiderealProgressionPanel` 恢复 HEAD 实现并补回越界星筛选 | 星运 7 套件 48 项 |
| 六爻（纳甲） | 原版 `components/gua/*.js` 引擎逐字移植（15 文件+5 数据，仅改 2 处导入路径）；1088 组原版全字段金标 + 12 组深比较 + 起卦/蓍草/旬空金标；六种起卦方式与真实装卦工作台接入 | `liuyao-original-source-parity.test.ts`（10 项）、`liuyao-compute-and-ui.test.tsx`（6 项）、`scripts/generate-liuyao-original-source-oracle.cjs` |
| 风水其余流派 | 原版 `components/fengshui/*.js` 39 个纯 JS 文件**逐字节**移植；460 组原版函数金标（38 函数）覆盖乾坤国宝/金锁玉关/紫白飞星/辅星水法/净阴净阳/玄空大卦/形势峦头/择日造命/化煞/阳宅判断/水龙平洋/命理派/玄空飞星/玄空六法/三合全向法/罗盘工具；新增诸派工作台 | `fengshui-remainder-original-source-parity.test.ts`（3 项）、`fengshui-remainder-schools-ui.test.tsx`（4 项）、`scripts/generate-fengshui-remainder-original-source-oracle.cjs` |
| 太乙神数 | 原版 `components/taiyi/core/*.js` 6 文件 + dateStrSafe 逐字移植；346 组原版金标、25 函数（五计类×四积年、命法、流派六轴、断法/数理/格局/纳音/快照、立成表 144 局）；真实十六宫工作台接入，离线/原生均本地实算 | `taiyi-original-source-parity.test.ts`（4 项）、`taiyi-native-ui.test.tsx`（3 项）、`scripts/generate-taiyi-original-source-oracle.cjs` |
| 大六壬 | 原版 `SanShiUnitedMain.js` 四个核心函数**按行号逐字提取**（生成产物 liurenCore.js）+ 原版 `liureng/ChuangChart.js` 三传原文；3600 组金标（60 甲子 × 12 时 × 5 贵人法）；月将中气过宫/手动、贵人五法、昼夜、阴阳归属与天地盘/四课/三传工作台接入 | `liureng-original-source-parity.test.ts`（4 项）、`liureng-native-ui.test.tsx`（5 项）、`scripts/generate-liureng-original-source-oracle.cjs` |
| 黄历（老黄历/通书/年榜） | 原版 `components/calendar/*.js` 13 文件逐字移植（仅 4 处导入补 .js）；175 组金标、19 函数：日课（建除/黄黑道/星宿/宜忌/彭祖/胎神/冲煞/吉神凶煞/六曜/时辰吉凶/年神）、通书五法（东宫/奇门遁书/三元列宿/五图/玄空）、年度七类吉凶榜 | `calendar-original-source-parity.test.ts`（3 项）、`calendar-almanac-ui.test.tsx`（3 项）、`scripts/generate-calendar-original-source-oracle.cjs` |
| 技法结果快照（AI） | 新增 `ai/snapshotRegistry`：面板仅在取得真实结果后注册快照，AI 上下文自动注入（对齐原版 `build*SnapshotText`）；已接入波斯向运/回归轴/流年与太阳弧/西占时限 | `ai-snapshot-registry.test.tsx` 3 项 |

## 三、仍缺（按菜单，实测）

- **占星**：主宰链/宫主两表、衍化四卡（世界盘/衍化宫/显赫/气候带）、寿命估值链、
  十二分度归位、格局 AstroAnalysisLab、埃及 8 子页签、解读/笔记/批注。
- **星运**：主限法「极点列」与 λ/β/α/δ 浮层仍为空、主限法盘/天球页签首屏未达原版、
  28 项中仍有约 24 项未接 AI 快照、设置不回写档案（快照机制已就绪，可逐面板接入）。
- **辅盘**：量化盘 4 子页零算法；ACG/骰子/卜卦/择日盘/世俗/巴比伦 6 整技法零实现
  （工作台已改为显式状态说明，不再有死按钮）。
- **合盘**：影响盘 / 时空中点 / Marks 三整技法未移植（UI 已显式禁用）。
- **六壬**：月将/贵人五法/昼夜/天地盘/四课/三传（九宗门）已逐字移植并接入工作台；
  仍缺毕法/神煞/取象/占断/七政右栏面板、19 种起课法与换将/分昼夜全部选项、原版三栏像素与存档。
- **六爻**：核心已移植（起卦/装卦/六亲/六神/世应/卦身/飞伏/动变/神煞/断诀/应期/古法/天时均有原版全字段金标）；
  仍缺原版三栏像素布局、完整断诀长文与占类对照卡的逐屏对齐。
- **太乙**：十六宫/主客定算/大将参将/断法/数理/格局/纳音/命法/流派六轴已逐字移植并接入真实工作台；
  仍缺原版 PC 三栏像素布局与全部交互（含盘面拖拽、动画）的逐屏对齐。
- **数算**：邵子/铁板/鬼谷分定经/北极/南极/蠢子六法未移植；参评/河洛/大定/六亲有金标
  但未接入 `calculate_chart` 主入口（真机不可达）。
- **其他命术**：演禽、一掌经未移植；策天飞星缺 8 页签工作台。
- **风水**：八宅/大玄空/三合（13 水法全向法）已移植；其余 16 派与罗盘工具均已逐字节移植并有原版金标；
  仍缺原版三栏像素布局、论堂统一存档与真机验收。
- **择日**：10 分册仅七政；其余 9 分册与一级入口缺失。
- **其他卜术**：宿占/统摄法/小成图未移植；金口诀/五兆/太玄/荆诀/神易数/皇极经世/地占
  "有卡无算法"（网页端走原版固定核心，原生端 fail-closed）。
- **黄历**：老黄历（完整日课）、通书择日五法、年度吉凶榜已移植；**日子馆（riziEngine）仍待迁移**
  （依赖原版 `baziLunarLocal` 本地四柱构建器），及其余通书细节与三栏像素。
- **辅助 / 玄学史（源对齐证据）/ 阅读器 / 直播 / 管理工具 / AI 进阶**：见各域台账。
- **平台**：`calculate_chart` 白名单导致部分已验收技法真机不可达；PC 源宿主
  (`PcTechniqueHost`) 未接线；真实支付/商店发布未验收。

## 四、复核方法

- 本机 HEAD 基线：`web` 测试 1761 项 / 62 失败（均为断言已删除假行为的陈旧测试）；
  本轮修复后为 1783+ 项 / 0 失败（唯一偶发超时项已加长等待复测通过）。
- Rust 侧：曾出现星历相关用例长时间阻塞。根因已定位并修复——**星历会话互斥锁不可重入**：
  在持有 `EphemerisSession` 时调用会新建会话的 `astro_engine::compute_western_chart`
  会在同一线程上自死锁。返照上升改为复用当前会话的 `session.houses(...)` 后，
  `cargo test --lib astro_return_original` 8 项在 0.33s 内全部通过（含既有原版金标）。
  教训：任何在星历会话作用域内的工作都必须复用该会话，不得新建会话。
- 完整 Rust 套件（修复死锁后）：`cargo test --lib` → **565 passed / 0 failed / 0 ignored**（286.94s）。
