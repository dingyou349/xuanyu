# 参考工程技法清单 ↔ 本仓 40 kind 双向映射审计（任务 A1）

> 日期：2026-10-23 ｜ 审计：current-tasks（task-46）｜ 性质：只读审计；未改任何源码/金标/脚本，仅新增本文件
> 参考工程：REF = C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c（下文 REF/ 即此后缀）
> 目的：为「输出结论与参考完全一致」量出可证面积基线，并区分真缺口与参考前端自算。

## 0 真值源与口径

| 真值源 | 位置 | 基数 |
| --- | --- | --- |
| 参考功能自述 | REF/README.md:12 | 26 门主技法 · 60+ 子技法 |
| 参考导航页 | REF/pages/index.js:198-226 | 27 nav key |
| 参考内容主 tab | REF/pages/index.js:232-236 | 3（书籍/直播/管理） |
| 参考子页签注册表 | REF/constants/SubTabRegistry.js:17-35 | 43 条 |
| 参考后端端点调用 | REF/components/** grep | 60+ 端点 |
| 本仓契约 CATALOG | rust/horosa-contract/src/lib.rs:257-302 | 40 kind |
| 本仓菜单 | web/src/design/techniqueMenu.ts | 30 顶层 / 59 子页签 |
| 本仓无菜单主页登记 | web/src/design/kindEntry.ts:1-47 | 13 kind |
| 本仓金标 | rust/server-rs/tests/goldens/ | 39 kind / 1168 例（41 文件；2026-10-23T02:57 实测） |
| 本仓能力表 | web/src/platform/nativeCapabilities.ts:79-296 | 74 条 |
| 本仓 Tauri 能力 | web/src-tauri/src/lib.rs:115-192 | 41 kind 行 / 57 chart key |
| 本仓服务端点 | rust/horosa-service/src/lib.rs:72-135 | 26 路由 + predict/native 白名单 65 端点（:483-534） |

覆盖类型 7 档（前 5 档为题设口径，后 2 档为本审计扩展）：

| 类型 | 定义 |
| --- | --- |
| 一对一 | 参考 1 主页/子技法 ↔ 本仓 1 个契约 kind，且有金标 |
| 一对多 | 参考 1 主页 ↔ 本仓 1 个 kind 承载其全部子技法（germany 12 变体） |
| 多对一 | 参考多个主页/子技法 ↔ 本仓 1 簇 kind（星运 13 kind、合盘变体） |
| 仅金标 | 本仓有 kind 与金标，参考侧只有端点/无独立面板（analysis） |
| 仅前端派生 | 两侧都由前端算法出结论，BFF 金标不覆盖（含 Tauri 客户端引擎） |
| 无契约入口 | 有可用的服务端点或 Tauri 命令，但无 CATALOG kind 与金标 |
| 无对应 | 参考侧为内容/页面型能力，本仓无对应 kind |

排除口径：参考前端本地算法（REF/components/divination/、REF/components/lingqi/、REF/components/feigong/core 等）与灵棋经（docs/parity/2026-10-22-lingqijing-golden-probe.md）一律不计为后端缺失。

## 1 表 A：参考 → 本仓（主页级，30 行）

| # | 参考页（均为 REF/pages/index.js 行） | 参考证据 | 本仓对应 | 本仓证据 | 类型 |
| --- | --- | --- | --- | --- | --- |
| 1 | 占星 | REF/pages/index.js:199 | astrology kind | lib.rs:258 + goldens/astrology.json.gz | 一对一 |
| 2 | 星运 | REF/pages/index.js:200 | 13 kind + /predict/pd | lib.rs:286-299 + horosa-service/src/lib.rs:91 | 多对一 |
| 3 | 八字 | REF/pages/index.js:201 | bazi kind | lib.rs:259 + goldens/bazi.json.gz | 一对一 |
| 4 | 紫微 | REF/pages/index.js:202 | ziwei kind | lib.rs:260 + goldens/ziwei.json.gz | 一对一 |
| 5 | 七政 | REF/pages/index.js:203 | qizhengkin kind | lib.rs:277（菜单 guolao:52） | 一对一 |
| 6 | 印占 | REF/pages/index.js:204 | india kind | lib.rs:280 + goldens/india.json.gz | 一对一 |
| 7 | 辅盘 | REF/pages/index.js:205 | germany kind（12 变体） | lib.rs:281 + techniqueMenu.ts:61-72 | 一对多 |
| 8 | 合盘 | REF/pages/index.js:206 | synastry / composite kind | lib.rs:287-288 + techniqueMenu.ts:82-87 | 多对一 |
| 9 | 数算 | REF/pages/index.js:207 | 6 kind + 3 无契约 | lib.rs:270-275 + horosa-service/src/lib.rs:106-122 | 多对一 |
| 10 | 其他（命） | REF/pages/index.js:208 | xianqin kind + 2 无契约 | lib.rs:276 + techniqueMenu.ts:115-117 | 多对一 |
| 11 | 三式合一 | REF/pages/index.js:209 | 无契约（前端 TS） | web/src/platform/sanshi/compute.ts | 仅前端派生 |
| 12 | 六壬 | REF/pages/index.js:210 | liureng-gods kind | lib.rs:279 + goldens/liureng-gods.json.gz | 一对一 |
| 13 | 遁甲 | REF/pages/index.js:211 | qimen kind | lib.rs:261 + goldens/qimen.json.gz | 一对一 |
| 14 | 六爻 | REF/pages/index.js:212 | 无契约（前端 TS） | web/src/platform/liuyao/compute.ts | 仅前端派生 |
| 15 | 太乙 | REF/pages/index.js:213 | taiyi kind | lib.rs:263 + goldens/taiyi.json.gz | 一对一 |
| 16 | 分至 | REF/pages/index.js:214 | 无契约（fenzhi 客户端） | web/src-tauri/src/lib.rs:115-170 | 无契约入口 |
| 17 | 风水 | REF/pages/index.js:215 | 无契约（前端 TS 16 派） | web/src/platform/fengshui/fengshuiEngine.js | 仅前端派生 |
| 18 | 塔罗 | REF/pages/index.js:216 | 无契约（前端 TS + tarot 端点） | web/src/platform/tarot/nativeFineGrained.ts | 无契约入口 |
| 19 | 其他（卜） | REF/pages/index.js:217 | 8 kind + lingqijing + 5 无契约 | lib.rs:262-269,278 + techniqueMenu.ts:137-150 | 多对一 |
| 20 | AI 分析 | REF/pages/index.js:218 | 无契约（web 页面） | techniqueMenu.ts:153 | 无对应 |
| 21 | 天文馆 | REF/pages/index.js:219 | 无契约（Babylon 移植） | web/src/platform/planetarium/index.ts | 无契约入口 |
| 22 | 黄历 | REF/pages/index.js:220 | calendar kind | lib.rs:301 + goldens/calendar.json.gz | 一对一 |
| 23 | 辅助 | REF/pages/index.js:221 | 3 auxiliary（无契约） | techniqueMenu.ts:163-165 | 无契约入口 |
| 24 | 玄学史 | REF/pages/index.js:222 | 无契约（web 页面） | techniqueMenu.ts:168 | 无对应 |
| 25 | 3D 星盘 | REF/pages/index.js:223 | chart3d kind | lib.rs:302 + goldens/chart3d.json.gz | 一对一 |
| 26 | 数据库 | REF/pages/index.js:224 | 无契约（web 页面） | techniqueMenu.ts:170 | 无对应 |
| 27 | 择日 | REF/pages/index.js:225 | 无契约（前端 TS 十家） | web/src/platform/zeri/（64 文件） | 仅前端派生 |
| 28 | 书籍阅读 | REF/pages/index.js:232 | 无契约（web 页面） | techniqueMenu.ts:190 | 无对应 |
| 29 | 星阙直播 | REF/pages/index.js:233 | 无契约（web 页面） | techniqueMenu.ts:191 | 无对应 |
| 30 | 管理工具 | REF/pages/index.js:234 | 无契约（web 页面） | techniqueMenu.ts:192 | 无对应 |

主页级分布：一对一 10、多对一 5、一对多 1、仅前端派生 4、无契约入口 4、无对应 6（合计 30）。

## 2 表 A2：参考子技法 → 本仓（87 行）

顺序与分组：星运 30（含主限法 5 子项）/ 数算 9 / 其他命 3 / 其他卜 14 / 辅盘 12 / 合盘 6 / 择日 10 / 辅助 3。

| # | 参考子技法 | 参考证据 | 本仓 kind/入口 | 本仓证据 | 类型 |
| --- | --- | --- | --- | --- | --- |
| 1 | 主限法·核心方位法 5 | REF/components/astro/AstroPrimaryDirectionChart.js:879（/predict/pd） | 无契约（/predict/pd） | horosa-service/src/lib.rs:91,426-440 | 无契约入口 |
| 2 | 主限法·方向类型 2 | REF/components/astro/AstroPrimaryDirectionChart.js:993（/predict/pdchart） | 无契约 | horosa-service/src/lib.rs:426-440 | 无契约入口 |
| 3 | 主限法·向运 3 | REF/components/astro/AstroPrimaryDirectionChart.js:3 | 无契约 | rust/horosa-western/src/astro_primary_direction_original.rs | 无契约入口 |
| 4 | 主限法·迫星 2 | REF/components/astro/AstroPrimaryDirectionChart.js:3 | 无契约 | rust/horosa-western/src/astro_primary_direction_original.rs | 无契约入口 |
| 5 | 主限法·time keys 11 | REF/components/astro/AstroPrimaryDirection.js:1 | 仅前端 | web/src/direction/AstroPrimaryDirectionPanel.tsx | 仅前端派生 |
| 6 | 太阳弧 | REF/components/astro/AstroSolarArc.js:174（/predict/solararc） | solararc | lib.rs:290 | 一对一 |
| 7 | 法达 Firdaria | REF/components/astro/AstroFirdaria.js:1 | 仅前端 | web/src/direction/AstroDecennialsOriginalPanel.tsx | 仅前端派生 |
| 8 | 小限 Profections | REF/components/astro/AstroProfection.js:189（/predict/profection） | profection | lib.rs:289 | 一对一 |
| 9 | 太阳返照 | REF/components/astro/AstroSolarReturn.js:198 | solarreturn | lib.rs:291 | 一对一 |
| 10 | 太阴返照 | REF/components/astro/AstroLunarReturn.js:199 | lunarreturn | lib.rs:292 | 一对一 |
| 11 | 十年法 Decennials | REF/components/astro/AstroDecennials.js:1 | 仅前端 | web/src/direction/AstroDecennialsOriginalPanel.tsx | 仅前端派生 |
| 12 | 十年分段 | REF/components/astro/AstroDecennials.js:1 | 仅前端 | web/src/direction/decennialMomentCompat.ts | 仅前端派生 |
| 13 | 黄道星释 ZR | REF/components/astro/AstroZR.js:388（/predict/zr） | zodiacalrelease | lib.rs:294-299 | 一对一 |
| 14 | 行星年龄 | REF/components/astro/AstroPlanetaryAges.js:1 | 仅前端 | web/src/direction/AstroAgePointOriginalPanel.tsx | 仅前端派生 |
| 15 | 印占推运 | REF/components/astro/AstroVedicProgressions.js:1 | 仅前端 | web/src/direction/AstroSiderealProgressionPanel.tsx | 仅前端派生 |
| 16 | Jaynes 赤纬推运 | REF/components/astro/AstroJaynesProgressions.js:42（/astroextra/jaynesprog） | 仅前端 | web/src/direction/AstroDeclinationOriginalPanel.tsx | 仅前端派生 |
| 17 | 行星弧 | REF/components/astro/AstroPlanetaryArc.js:119 | planetaryarc | lib.rs:293 | 一对一 |
| 18 | 波斯向运 | REF/components/astro/AstroPersianDirected.js:297（/predict/persianchart） | 仅前端（六技法变体） | web/src/direction/AstroPersianOriginalPanel.tsx | 仅前端派生 |
| 19 | 129 年体系 | REF/components/astro/AstroYearSystem129.js:1 | 仅前端 | web/src/direction/AstroClassicalTimeLordsOriginalPanels.tsx | 仅前端派生 |
| 20 | Balbillus | REF/components/astro/AstroBalbillus.js:1 | 无（Rust grep 0） | web/src/direction/AstroClassicalTimeLordsOriginalPanels.tsx | 仅前端派生 |
| 21 | 三分主星 | REF/components/astro/AstroTriplicityRulers.js:1 | 无（Rust 仅片段） | web/src/direction/AstroClassicalTimeLordsOriginal.ts | 仅前端派生 |
| 22 | 关键点 Keypoints | REF/components/astro/AstroKeypoints.js:1 | 仅前端 | web/src/direction/AstroClassicalDerivedOriginalPanels.tsx | 仅前端派生 |
| 23 | 月相推运 | REF/components/astro/AstroLunationPhase.js:1 | 无（Rust grep 0） | web/src/direction/AstroLunationPhasePanel.tsx | 仅前端派生 |
| 24 | 其它回归 planetreturn | REF/components/astro/AstroExtraReturns.js:30 | 仅前端 | web/src/direction/AstroExtraReturnsOriginalPanel.tsx | 仅前端派生 |
| 25 | 产前朔望 | REF/components/astro/AstroPrenatalSyzygy.js:43 | 无端点 | web/src/direction/AstroPredictiveOriginalPanels.tsx | 仅前端派生 |
| 26 | 二次推运总台 | REF/components/astro/AstroProgressions.js:86（/astroextra/progressions） | secondary | lib.rs:286 | 一对一 |
| 27 | 返照时间线 | REF/components/astro/AstroReturnTimeline.js:23（/astroextra/returns） | 仅前端 | web/src/direction/AstroReturnTimelineOriginalPanel.tsx | 仅前端派生 |
| 28 | 界推运 Distributions | REF/components/astro/AstroDistributions.js:2（/predict/dist） | 无（Rust grep 0） | web/src/direction/AstroTermDistributionsPanel.tsx | 仅前端派生 |
| 29 | 年龄推进点 | REF/components/astro/AstroAgePoint.js:3（/predict/agepoint） | 仅前端 | web/src/direction/AstroAgePointOriginalPanel.tsx | 仅前端派生 |
| 30 | 星历 | REF/components/astro/AstroEphemeris.js:38（/astroextra/ephemeris） | 无契约端点 | horosa-service/src/lib.rs:483-534 白名单 | 无契约入口 |
| 31 | 邵子 | REF/components/shusuan/ShuSuanMain.js:1 | shaozi | lib.rs:270 | 一对一 |
| 32 | 铁板 | REF/components/shusuan/ShuSuanMain.js:1 | tieban | lib.rs:271 | 一对一 |
| 33 | 鬼谷分定 | REF/components/shusuan/ShuSuanMain.js:1 | fendjing | lib.rs:272 | 一对一 |
| 34 | 北极 | REF/components/shusuan/ShuSuanMain.js:1 | beiji | lib.rs:273 | 一对一 |
| 35 | 南极 | REF/components/shusuan/ShuSuanMain.js:1 | nanji | lib.rs:274 | 一对一 |
| 36 | 蠢子 | REF/components/shusuan/ShuSuanMain.js:1 | chunzi | lib.rs:275 | 一对一 |
| 37 | 参评 | REF/components/shusuan/CanPingMain.js:1 | 无契约（chart-rpc） | horosa-service/src/lib.rs:1439-1479 | 无契约入口 |
| 38 | 河洛 | REF/components/shusuan/HeLuoMain.js:1 | 无契约（chart-rpc） | horosa-service/src/lib.rs:1439-1479 | 无契约入口 |
| 39 | 正传（大定等 5 派） | REF/components/shusuan/ZhengChuanMain.js:1-2 | 无契约（chart-rpc） | horosa-service/src/lib.rs:1439-1479 | 无契约入口 |
| 40 | 演禽 | REF/components/yanqin/YanQinBranchPanel.js:1 | xianqin | lib.rs:276 | 一对一 |
| 41 | 策天飞星 | REF/components/mingother/MingOtherMain.js:1 | 无契约（cetian-yiyu） | horosa-service/src/lib.rs:483-534 | 无契约入口 |
| 42 | 一掌经 | REF/components/yizhangjing/YiZhangJingMain.js:1 | 无契约（yizhangjing） | web/src/platform/yizhangjing/index.ts | 仅前端派生 |
| 43 | 宿盘 宿占 | REF/components/cnyibu/CnYiBuMain.js:1 | 无契约（suzhan） | web/src/platform/suzhan/HouseSu.js | 仅前端派生 |
| 44 | 金口诀 | REF/components/cnyibu/jinkou/ | jinkou | lib.rs:264 | 一对一 |
| 45 | 统摄法 | REF/components/cnyibu/CnYiBuMain.js:1 | 无契约（tongshefa） | web/src/platform/tongshefa/compute.ts | 仅前端派生 |
| 46 | 皇极经世 | REF/components/cnyibu/huangji/ | wangji | lib.rs:265 | 一对一 |
| 47 | 五兆 | REF/components/cnyibu/wuzhao/ | wuzhao | lib.rs:266 | 一对一 |
| 48 | 太玄 | REF/components/cnyibu/taixuan/ | taixuan | lib.rs:267 | 一对一 |
| 49 | 荆诀 | REF/components/cnyibu/jingjue/ | jingjue | lib.rs:268 | 一对一 |
| 50 | 神易数 | REF/components/cnyibu/shenyishu/ | shenyishu | lib.rs:269 | 一对一 |
| 51 | 地占 | REF/components/cnyibu/geomancy/ | geomancy | lib.rs:278 | 一对一 |
| 52 | 皇极轨策 | REF/components/cnyibu/CnYiBuMain.js:1 | 无契约（guice） | rust/horosa-cnyibu/src/guice_source_engine.rs | 无契约入口 |
| 53 | 小六壬 | REF/components/cnyibu/CnYiBuMain.js:1 | 无契约（xiaoliuren） | rust/horosa-cnyibu/src/ | 无契约入口 |
| 54 | 小成图 | REF/components/cnyibu/CnYiBuMain.js:1 | 无契约（xiaochengtu） | web/src/platform/xiaochengtu/xiaochengtuQiGua.js | 仅前端派生 |
| 55 | 飞宫小奇门 | REF/components/feigong/FeiGongMain.js:1 | 无契约（feigong） | rust/horosa-cnyibu/src/ | 无契约入口 |
| 56 | 灵棋经 | REF/components/lingqi/ | lingqijing | lib.rs:262（无金标） | 仅前端派生 |
| 57 | 量化 汉堡 4 派 | REF/components/auxchart/AuxChartMain.js:1 | germany 变体 quant | techniqueMenu.ts:61 | 多对一 |
| 58 | 希腊十三分 | REF/components/hellenastro/AstroChart13.js:1 | germany 变体 thirteen | techniqueMenu.ts:62 | 多对一 |
| 59 | 十二分 | REF/components/hellenastro/Dwadasamsa12Main.js:1 | germany 变体 twelve | techniqueMenu.ts:63 | 多对一 |
| 60 | 占星地图 ACG | REF/components/acg/AstroAcg.jsx:1 | germany 变体 acg + location/acg | techniqueMenu.ts:64 + horosa-service/src/lib.rs:489 | 多对一 |
| 61 | 重置盘 | REF/components/auxchart/AstroRelocationLab.js:134 | relocation | lib.rs:285 | 一对一 |
| 62 | 调波盘 | REF/components/auxchart/AstroHarmonicLab.js:1 | harmonic | lib.rs:283 | 一对一 |
| 63 | 龙盘 | REF/components/auxchart/AstroDraconicLab.js:44 | draconic | lib.rs:284 | 一对一 |
| 64 | 骰子 | REF/components/dice/ | 无契约（/predict/dice） | horosa-service/src/lib.rs:86,454 | 无契约入口 |
| 65 | 卜卦盘 | REF/components/horary/ | 无契约（前端 TS 5 派） | web/src/platform/horary/（33 文件） | 仅前端派生 |
| 66 | 择日盘 | REF/components/election/ | 无契约（前端 TS） | web/src/platform/election/electionEngine.js | 仅前端派生 |
| 67 | 世俗盘 | REF/components/mundane/MundaneMain.js:1 | 无契约（前端 TS） | web/src/platform/mundane/index.ts | 仅前端派生 |
| 68 | 巴比伦 | REF/components/babylon/BabylonMain.js:1 | 无契约（前端 TS） | web/src/platform/babylon/index.ts | 仅前端派生 |
| 69 | 比较盘 | REF/components/relative/AstroCompare.js:1 | synastry | lib.rs:287 | 一对一 |
| 70 | 组合盘 | REF/components/relative/AstroComposite.js:1 | composite | lib.rs:288 | 一对一 |
| 71 | 影响盘 | REF/components/relative/AstroSynastry.js:1 | synastry 变体 davison | techniqueMenu.ts:84 | 多对一 |
| 72 | 时空中点 | REF/components/relative/AstroTimeSpace.js:1 | synastry 变体 midpoint | techniqueMenu.ts:85 | 多对一 |
| 73 | 马克斯盘 | REF/components/relative/AstroMarks.js:1 | synastry 变体 marks | techniqueMenu.ts:86 | 多对一 |
| 74 | 关系量化 | REF/components/relative/AstroRelativeScore.js:53 | synastry 变体 scoring | techniqueMenu.ts:87 | 多对一 |
| 75 | 天星择日 | REF/components/zeri/ZeriMain.js:1 | 无契约（前端 TS 十家） | web/src/platform/zeri/（64 文件） | 仅前端派生 |
| 76 | 奇门择日 | REF/components/zeri/ZeriMain.js:1 | 无契约（前端 TS 十家） | web/src/platform/zeri/（64 文件） | 仅前端派生 |
| 77 | 黄历择日 | REF/components/zeri/ZeriMain.js:1 | 无契约（前端 TS 十家） | web/src/platform/zeri/（64 文件） | 仅前端派生 |
| 78 | 八字择日 | REF/components/zeri/ZeriMain.js:1 | 无契约（前端 TS 十家） | web/src/platform/zeri/（64 文件） | 仅前端派生 |
| 79 | 太乙择日 | REF/components/zeri/ZeriMain.js:1 | 无契约（前端 TS 十家） | web/src/platform/zeri/（64 文件） | 仅前端派生 |
| 80 | 紫微择日 | REF/components/zeri/ZeriMain.js:1 | 无契约（前端 TS 十家） | web/src/platform/zeri/（64 文件） | 仅前端派生 |
| 81 | 六壬择日 | REF/components/zeri/ZeriMain.js:1 | 无契约（前端 TS 十家） | web/src/platform/zeri/（64 文件） | 仅前端派生 |
| 82 | 三式择日 | REF/components/zeri/ZeriMain.js:1 | 无契约（前端 TS 十家） | web/src/platform/zeri/（64 文件） | 仅前端派生 |
| 83 | 七政择日 | REF/components/zeri/ZeriMain.js:1 | 无契约（前端 TS 十家） | web/src/platform/zeri/（64 文件） | 仅前端派生 |
| 84 | 印度择日 | REF/components/zeri/IndiaZeriMain.js:1 | 无契约（indiaelectionscan） | horosa-service/src/lib.rs:493 | 无契约入口 |
| 85 | 八卦类象 | REF/components/cntradition/CnTraditionMain.js:1 | auxiliary-guasym（无契约） | techniqueMenu.ts:163 | 无契约入口 |
| 86 | 十二串宫 | REF/components/cntradition/CnTraditionMain.js:1 | auxiliary-gong12（无契约） | techniqueMenu.ts:164 + lib.rs:511 | 无契约入口 |
| 87 | 八字规则速查 | REF/components/cntradition/CnTraditionMain.js:1 | auxiliary-pithy（无契约） | techniqueMenu.ts:165 | 无契约入口 |

子技法级分布：一对一 26、多对一 8、仅前端派生 36、无契约入口 17（合计 87）。

## 3 表 B：本仓 40 kind → 参考（40 行）

| kind | 契约行 | 菜单/入口 | 金标例数 | 参考对应 | 类型 |
| --- | --- | --- | --- | --- | --- |
| astrology | 258 | menu astrochart:38 | 25 | REF/components/astro/AstroChartMain.js:1 | 一对一 |
| bazi | 259 | menu:50 | 18 | REF/components/cntradition/BaZi.js:1 | 一对一 |
| ziwei | 260 | menu:51 | 21 | REF/components/ziwei/ZiWeiMain.js:1 | 一对一 |
| qimen | 261 | menu:122 | 148 | REF/components/dunjia/DunJiaMain.js:1 | 一对一 |
| lingqijing | 262 | menu:150 | 0（无金标） | REF/components/lingqi/（前端自算） | 仅前端派生 |
| taiyi | 263 | menu:124 | 76 | REF/components/taiyi/TaiYiMain.js:1 | 一对一 |
| jinkou | 264 | menu:139 | 39 | REF/components/cnyibu/jinkou/ | 一对一 |
| wangji | 265 | menu:140（皇极经世） | 18 | REF/components/cnyibu/huangji/ | 一对一 |
| wuzhao | 266 | menu:141 | 40 | REF/components/cnyibu/wuzhao/ | 一对一 |
| taixuan | 267 | menu:142 | 29 | REF/components/cnyibu/taixuan/ | 一对一 |
| jingjue | 268 | menu:143 | 29 | REF/components/cnyibu/jingjue/ | 一对一 |
| shenyishu | 269 | menu:144 | 24 | REF/components/cnyibu/shenyishu/ | 一对一 |
| shaozi | 270 | menu:97 | 24 | REF/components/shusuan/ShuSuanMain.js:1 | 一对一 |
| tieban | 271 | menu:98 | 24 | REF/components/shusuan/ShuSuanMain.js:1 | 一对一 |
| fendjing | 272 | menu:99 | 24 | REF/components/shusuan/ShuSuanMain.js:1 | 一对一 |
| beiji | 273 | menu:100 | 24 | REF/components/shusuan/ShuSuanMain.js:1 | 一对一 |
| nanji | 274 | menu:101 | 24 | REF/components/shusuan/ShuSuanMain.js:1 | 一对一 |
| chunzi | 275 | menu:102 | 24 | REF/components/shusuan/ShuSuanMain.js:1 | 一对一 |
| xianqin | 276 | menu mingother:116 | 21 | REF/components/yanqin/YanQinBranchPanel.js:1 | 一对一 |
| qizhengkin | 277 | menu guolao:52 | 21 | REF/components/guolao/GuoLaoChartMain.js:1 | 一对一 |
| geomancy | 278 | menu:145 | 24 | REF/components/cnyibu/geomancy/ | 一对一 |
| liureng-gods | 279 | menu:121 | 24 | REF/components/lrzhan/LiuRengMain.js:1 | 一对一 |
| india | 280 | menu:53 | 14 | REF/components/astro/IndiaChartMain.js:1 | 一对一 |
| germany | 281 | menu auxchart:61-72（12 变体） | 28 | REF/components/auxchart/AuxChartMain.js:1 | 一对多 |
| analysis | 282 | kindEntry analysis（直选） | 31 | REF/components/astro/AstroAnalysisLab.js:86 | 仅金标 |
| harmonic | 283 | kindEntry:66 | 34 | REF/components/auxchart/AstroHarmonicLab.js:1 | 一对一 |
| draconic | 284 | kindEntry:67 | 25 | REF/components/auxchart/AstroDraconicLab.js:44 | 一对一 |
| relocation | 285 | kindEntry:65 | 20 | REF/components/auxchart/AstroRelocationLab.js:134 | 一对一 |
| secondary | 286 | kindEntry:17（星运板 tab） | 29 | REF/components/astro/AstroProgressions.js:86 | 一对一 |
| synastry | 287 | menu relativechart:76 | 18 | REF/components/relative/AstroCompare.js:1 | 一对多 |
| composite | 288 | menu relativechart:83 | 18 | REF/components/relative/AstroComposite.js:1 | 一对一 |
| profection | 289 | kindEntry:27 | 28 | REF/components/astro/AstroProfection.js:189 | 一对一 |
| solararc | 290 | kindEntry:28 | 25 | REF/components/astro/AstroSolarArc.js:174 | 一对一 |
| solarreturn | 291 | kindEntry:29 | 22 | REF/components/astro/AstroSolarReturn.js:198 | 一对一 |
| lunarreturn | 292 | kindEntry:30 | 22 | REF/components/astro/AstroLunarReturn.js:199 | 一对一 |
| planetaryarc | 293 | kindEntry:26 | 31 | REF/components/astro/AstroPlanetaryArc.js:119 | 一对一 |
| zodiacalrelease | 294-299 | kindEntry:34 | 42 | REF/components/astro/AstroZR.js:388 | 一对一 |
| nongli | 300 | kindEntry nongli | 24 | REF/components/calendar/NongLiMain.js:1 | 一对一 |
| calendar | 301 | menu:155 | 24 | REF/components/calendar/CalendarMain.js:1 | 一对一 |
| chart3d | 302 | menu:169 | 32 | REF/components/babylon/BabylonMain.js:1 | 一对一 |

合计金标例数 1168（与 SUMMARY.json 一致，§6 复核）。

## 4 真缺口三档（逐条证据）

### 4.1 档 1：参考有、本仓计算无实现（Rust grep 0 命中且无等价 kind）

| # | 参考端点/技法 | 参考证据 | 本仓实测 |
| --- | --- | --- | --- |
| 1 | /predict/givenyear | REF/components/astro/AstroGivenYear.js:198 | rust 全仓 grep givenyear = 0 命中 |
| 2 | /astroextra/greatconj | REF/components/mundane/MundaneMain.js:765 | grep greatconj = 0 |
| 3 | /astroextra/eclipsedetail | REF/components/mundane/MundaneMain.js:707 | grep eclipsedetail = 0 |
| 4 | /astroextra/planetcycles | REF/components/mundane/MundaneMain.js:775 | grep planetcycles = 0 |
| 5 | /predict/dist 界推运 | REF/components/astro/AstroDistributions.js:2 | grep dist 仅 bazi 无关命中 |
| 6 | 月相推运 | REF/components/astro/AstroLunationPhase.js:1 | grep lunation = 0 |
| 7 | Balbillus 大运 | REF/components/astro/AstroBalbillus.js:1 | grep balbillus = 0 |
| 8 | /predict/pd3d 主限法 3D | REF/components/astro3d/PDSphereEngine.js:186 | 仅 astro_primary_event_* 片段，无 pd3d 端点 |
| 9 | /astroextra/prenatal_syzygy | REF/components/astro/AstroPrenatalSyzygy.js:43 | 无端点；仅 astro_predictive_original.rs 词命中 |
| 10 | /astroextra/planetreturn 其它回归 | REF/components/astro/AstroExtraReturns.js:30 | 无端点 |
| 11 | /astroextra/returns 返照时间线 | REF/components/astro/AstroReturnTimeline.js:23 | 无端点 |
| 12 | /astroextra/relative 关系量化 | REF/components/relative/AstroRelativeScore.js:53 | 无端点（前端 scoring 变体） |
| 13 | /predict/agepoint 年龄推进点 | REF/components/astro/AstroAgePoint.js:3 | 无端点（western_six_techniques.rs 片段） |
| 14 | /predict/persianchart 波斯向运 | REF/components/astro/AstroPersianDirected.js:297 | 无端点（同上片段） |

### 4.2 档 2：有实现、无契约入口（无 kind / 无金标兜底）

- 共 17 条子技法（§2 类型列为无契约入口）：/predict/pd 主限法族（rust/horosa-service/src/lib.rs:91,426-440）、参评/河洛/正传（chart-rpc，rust/horosa-service/src/lib.rs:1439-1479）、皇极轨策/小六壬/飞宫小奇门（rust/horosa-cnyibu/src/）、策天飞星（predict/native mingother/cetian/*）、骰子（rust/horosa-service/src/lib.rs:86）、印度择日（:493）、三式/六爻/风水/塔罗/择日（web/src/platform/*，Tauri 命令见 web/src-tauri/src/lib.rs:115-170）。
- Tauri 能力表 41 行中 10 个 kind 不在 CATALOG：natal、pc-astro-natal、canping、fenzhi、heluo、zhengchuan、shusuan、guice、xiaoliuren、feigong（web/src-tauri/src/lib.rs:115-170 对照 rust/horosa-contract/src/lib.rs:258-302）。
- ALLOWED_CHART_KEYS 57 键中 17 键不在 CATALOG；另有 10 个 tarot internal 端点只服务内部调用（web/src-tauri/src/lib.rs:174-192、:193）。
- predict/native 白名单 65 端点中，tarot 17、india/prashna 8、qizheng/election 6、dunjia/native 6、cetian 4 等无 kind 与金标（rust/horosa-service/src/lib.rs:483-534）。

### 4.3 档 3：有入口、无金标

| # | 入口 | 证据 | 缺口 |
| --- | --- | --- | --- |
| 1 | lingqijing（其他卜·灵棋经） | web/src/design/techniqueMenu.ts:150；契约 rust/horosa-contract/src/lib.rs:262 | goldens 无 lingqijing.json.gz（39/40）；真值只有参考前端 JS + .artifacts oracle 探针 |
| 2 | /predict/pd 等预测端点 | rust/server-rs/tests/goldens/ 仅 39 kind + modules-catalog.json.gz + SUMMARY.json | 迁移计划要求的 predict-pd.json.gz / predict-native.json.gz / pc-operations.json.gz 实测不存在（docs/architecture/2026-10-19-full-rust-migration-plan.md） |

## 5 面积统计与基线

| 口径 | 分子/分母 | 占比 | 说明 |
| --- | --- | --- | --- |
| 参考主页被契约 kind 承载 | 16/30 | 53.3% | 一对一 10 + 一对多 1 + 多对一 5 |
| 参考主页已实现但无契约 | 8/30 | 26.7% | 前端 TS + Tauri/服务端点，金标不覆盖 |
| 参考主页无对应 | 6/30 | 20.0% | AI/数据库/玄学史/书籍/直播/管理 |
| 参考子技法被契约 kind 承载 | 34/87 | 39.1% | 一对一 26 + 多对一 8 |
| 参考子技法已实现但无契约 | 53/87 | 60.9% | 仅前端派生 36 + 无契约入口 17 |
| 契约 kind 有参考面板对应 | 38/40 | 95.0% | analysis 仅端点（仅金标 1）+ lingqijing 参考前端自算 |
| 契约 kind 有金标 | 39/40 | 97.5% | 缺 lingqijing |
| 金标案例 | 1168 例 / 39 kind | — | SUMMARY.json（2026-10-23T02:57 实测） |
| 结论级断言底表 | 188 行（kind 级 182 + 端点级 6） | — | docs/parity/2026-10-22-conclusion-assertions.md |

完全对齐面积基线（子技法级，kind + 金标 + 入口三者齐备）= 34/87 = 39.1%；kind 面 = 38/40 = 95.0%。两分母差 53 条，全部是前端 TS / Tauri 端点自算，即「完全一致」主张的不可证区。

## 6 复跑与自检（只读命令）

1) 金标基数：node -e "const s=require('./rust/server-rs/tests/goldens/SUMMARY.json');console.log(s.kinds.length, s.kinds.reduce((a,b)=>a+b.cases,0))" → 39 1168
2) 金标文件数：ls rust/server-rs/tests/goldens | wc -l → 41
3) 契约 kind 数：grep -cE "^    module\(" rust/horosa-contract/src/lib.rs → 40（逐条见 :258-302）
4) 菜单顶层数：grep -oE 'group: "(命|卜|工具|内容与管理)"' web/src/design/techniqueMenu.ts | wc -l → 30（另一种等价：multiline id 8 + 单行条目 22 = 30）
5) 本文行数：grep -c "" docs/parity/2026-10-23-technique-map.md
6) 金标并发变动核对：git status --porcelain rust/server-rs/tests/goldens | wc -l（2026-10-23 02:57 实测 40 = 39 个 *.json.gz + SUMMARY.json 均为 M）

注：本次审计期间金标被并行任务扩例——SUMMARY.json mtime 2026-10-23 02:57:03，39 个 kind 的用例数由 779 例扩到 1168 例（kind 数与文件数未变：39 / 41，lingqijing 仍缺）。本表用例数为该时刻快照；docs/architecture/2026-10-21-m0-baseline.md 与 2026-10-21-m3-storage.md 里的 779 例口径已过期。

自检：表 A 30 行、表 A2 87 行、表 B 40 行，与 §5 各分母一致；表 B 金标例数合计 1168 与 SUMMARY.json 一致；类型计数由脚本统计。

## 7 一句结论

参考侧 30 主页 / 87 子技法中，只有 34 条（39.1%）同时具备契约 kind + 金标 + 入口三件套，其余 53 条（60.9%）由前端 TS 或 Tauri 端点自算、金标不覆盖；契约 40 kind 对参考是 38/40（95.0%）对齐，真缺口集中在 14 条「参考有、本仓无计算」与 lingqijing 这 1 个「有入口无金标」。

