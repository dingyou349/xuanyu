# 前端渲染链路 DoD 看板（E9）

> 本文件由 `scripts/audit/renderer-dod.mjs` 程序化生成，**请勿手改**；改判定逻辑请改脚本后执行 `node scripts/audit/renderer-dod.mjs --write`，再用 `--check` 验证未漂移。
> 所有行号均为脚本运行时从源码正则解析所得（不写死）。参考工程：`Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-…/astrostudyui/src`。

**总览**：40 kind 中 PASS 40 / PARTIAL 0 / MISSING 0；有专测文件 40/40；结论字段至少命中 1 条 39/40；frozen 门 8/8 通过。

## 1. 口径

| 判定 | 含义 |
| --- | --- |
| PASS | 有分发入口 + 面板源文件存在 + spec 结论字段至少命中 1 条 |
| PARTIAL | 有入口与面板，但 spec 结论字段 0 命中（后端值未渲染） |
| MISSING | 找不到分发入口，或入口组件解析到的文件不存在 |

列说明：
- **参考组件**：参考工程 `components/<目录>` 下主组件与其首个顶层声明行号；后接该目录 js/jsx 文件数（广度参照）。
- **我方入口**：`ResultPanel.tsx` / `ModuleResults.tsx` 里 `chart.kind === / includes()` 的行号与目标组件。
- **面板**：入口组件经 import 解析出的源文件及该组件首个定义/使用行。
- **通道**：`calc-hook`=面板只吃 props，数据由 `useTechniqueCalculation` 打 `/charts/calculate`；`native-rpc`=面板直连 `invokeUniversalBackendRpc/invokeRustBackend/predict/native`；`direct-api`=面板自带 `publicApi()/fetch`；`frontend-calc`=面板内本地引擎计算；`none`=面板文件不可解析。
- **结论字段**：对 `scripts/conclusion-assertions/spec.json` 的路径取叶子键，在面板源码里子串命中的条数占比（粗粒度门，非语义等价证明）。
- **降级**：面板内三分法（取数失败 / 未取数 / 本版未提供）与 `degradeCopy` 使用情况。
- **测试**：filename/body 命中 kind 或面板名的 `web/tests` 文件（最多列 2 个）。
- **sha256**：面板所属 `web/src/platform/**` 溯源注释里的原版哈希前缀（取首个）。

## 2. frozen 门（--check 强制）

| # | 门 | 判据 | 结果 | 期望 | 实测 |
| --- | --- | --- | --- | --- | --- |
| 1 kinds=40 | 契约 CATALOG 解析出 40 kind | =40 | PASS | 40 | 实际 40 |
| 2 spec=39 且 ⊂ CATALOG | spec 39 kind 全部在 CATALOG 内 | =39 且全在 CATALOG | PASS | 39/39 | 实际 39 |
| 3 每 kind 有渲染入口 | 40 kind 均可达（专用分支或 ModuleResults 通用字段块兜底） | 每个 kind 至少 1 条分发 | PASS | 40/40 | 40/40 |
| 4 面板文件存在 | 解析出的面板源文件均在磁盘上 | 解析出的面板文件存在 | PASS | 0 缺失 | ok |
| 5 死路径已删 | calcBridge.ts / CalculationGateway.ts 不存在 + hook 走 /charts/calculate | 死路径已删且 hook 走 /charts/calculate | PASS | 全部满足 | ok |
| 6 renderers 禁词清零 | renderers 内「未接线」「白名单缺口」=0 | renderers 内两词 = 0 | PASS | 0 / 0 | 0 |
| 7 降级三分法唯一出口 | degradeCopy.ts 导出 notFetched/fetchFailed/notProvided | 三分法三函数均导出 | PASS | 3/3 | 3/3 |
| 8 覆盖下限不降 | 有专测文件的 kind 数、结论字段命中≥1 的 kind 数均 ≥ frozen 基线（只查不降） | ≥ minTestedKinds 且 ≥ minFieldHitKinds | PASS | ≥ 基线 | 专测 40/40（≥40），字段 39/40（≥39） |

## 3. 40 kind 主表

| kind | 判定 | 参考组件 L/广度 | 我方分发入口 | 面板 | 通道 证据 | 结论字段 | 降级文案 | 测试 | sha256 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `astrology` | PASS | `components/astro/AstroChartMain.js` L87 · 98 文件 | `web/src/ResultPanel.tsx`:601 → `AstroResultStudio` | `web/src/components/result/AstroResultStudio.tsx`:135 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 5/5 (100%) | 未用三分法 | `aizhanxing-ux-features.test.tsx` +2 | — |
| `bazi` | PASS | `components/cntradition/BaZi.js` L858 · 31 文件 | `web/src/ResultPanel.tsx`:619 → `BaZiResultSection` | `web/src/components/result/BaZiResultSection.tsx`:25 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 4/5 (80%) | 未用三分法 | `ai-snapshot-bazi-legacy.test.tsx` +28 | — |
| `ziwei` | PASS | `components/ziwei/ZiWeiChart.js` L51 · 59 文件 | `web/src/ResultPanel.tsx`:635 → `ZiWeiStudio` | `web/src/components/result/ZiWeiStudio.tsx`:113 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 5/5 (100%) | 未用三分法 | `ai-snapshot-bazi-ziwei.test.tsx` +9 | — |
| `qimen` | PASS | `components/dunjia/DunJiaMain.js` L741 · 18 文件 | `web/src/ModuleResults.tsx`:783 → `Qimen` | 同文件 `Qimen` :562 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 7/15 (47%) | 未用三分法 | `ai-snapshot-mantic-panels.test.tsx` +36 | — |
| `lingqijing` | PASS | `components/lingqi/LingQiMain.js` L44 · 10 文件 | `web/src/ModuleResults.tsx`:965 → `LingQiJingBoard` | `web/src/renderers/LingQiJingBoard.tsx`:30 | `native-rpc` `web/src/renderers/LingQiJingBoard.tsx:97` | 无 spec 字段 | 未用三分法 | `ai-snapshot-lingqi.test.tsx` +1 | — |
| `taiyi` | PASS | `components/taiyi/TaiYiMain.js` L127 · 18 文件 | `web/src/ModuleResults.tsx`:810 → `TaiYiNativeBoard` | `web/src/renderers/taiyi/TaiYiNativeBoard.tsx`:173 | `native-rpc` `web/src/renderers/TaiYiSourceDerivedPanel.tsx:61` | 5/5 (100%) | 未用三分法 | `ai-snapshot-divination-boards.test.tsx` +8 | — |
| `jinkou` | PASS | `components/jinkou/JinKouMain.js` L896 · 19 文件 | `web/src/ModuleResults.tsx`:811 → `JinKouBoard` | `web/src/renderers/JinKouBoard.tsx`:24 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 5/5 (100%) | 取数失败 0 / 未取数 0 / 本版未提供 0 | `ai-snapshot-mantic.test.tsx` +1 | — |
| `wangji` | PASS | `components/huangji/HuangJiMain.js` L289 · 3 文件 | `web/src/ModuleResults.tsx`:976 → `WangJiBoard` | `web/src/renderers/mundane/WangJiBoard.tsx`:63 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 5/5 (100%) | 未用三分法 | `wangji-conclusion.test.tsx` | `524736d7c17e…` +15 |
| `wuzhao` | PASS | `components/wuzhao/WuZhaoMain.js` L418 · 6 文件 | `web/src/ModuleResults.tsx`:984 → `LiuYaoBoard` | `web/src/renderers/LiuYaoBoard.tsx`:83 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 2/5 (40%) | 取数失败 0 / 未取数 3 / 本版未提供 0 | `liuyao-board.test.tsx` | — |
| `taixuan` | PASS | `components/taixuan/TaiXuanMain.js` L166 · 2 文件 | `web/src/ModuleResults.tsx`:968 → `ManticNativeSourcePanel` | `web/src/renderers/mantic/ManticNativeSourcePanel.tsx`:188 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 5/5 (100%) | 未用三分法 | `taixuan-conclusion.test.tsx` | — |
| `jingjue` | PASS | `components/jingjue/JingJueMain.js` L128 · 2 文件 | `web/src/ModuleResults.tsx`:968 → `ManticNativeSourcePanel` | `web/src/renderers/mantic/ManticNativeSourcePanel.tsx`:188 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 5/5 (100%) | 未用三分法 | `jingjue-conclusion.test.tsx` | — |
| `shenyishu` | PASS | `components/shenyishu/ShenYiShuMain.js` L128 · 2 文件 | `web/src/ModuleResults.tsx`:968 → `ManticNativeSourcePanel` | `web/src/renderers/mantic/ManticNativeSourcePanel.tsx`:188 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 5/5 (100%) | 未用三分法 | `shenyishu-conclusion.test.tsx` | — |
| `shaozi` | PASS | `components/shusuan/ShuSuanMain.js` L5 · 12 文件 | `web/src/ModuleResults.tsx`:952 → `ShuSuanBoard` | `web/src/renderers/ShuSuanBoard.tsx`:84 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 5/5 (100%) | 未用三分法 | `ai-snapshot-shusuan-b.test.ts` +9 | — |
| `tieban` | PASS | `components/shusuan/ShuSuanMain.js` L5 · 12 文件 | `web/src/ModuleResults.tsx`:952 → `ShuSuanBoard` | `web/src/renderers/ShuSuanBoard.tsx`:84 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 3/4 (75%) | 未用三分法 | `ai-snapshot-shusuan-b.test.ts` +12 | — |
| `fendjing` | PASS | `components/shusuan/ShuSuanMain.js` L5 · 12 文件 | `web/src/ModuleResults.tsx`:952 → `ShuSuanBoard` | `web/src/renderers/ShuSuanBoard.tsx`:84 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 1/4 (25%) | 未用三分法 | `ai-snapshot-shusuan-b.test.ts` +7 | — |
| `beiji` | PASS | `components/shusuan/ShuSuanMain.js` L5 · 12 文件 | `web/src/ModuleResults.tsx`:952 → `ShuSuanBoard` | `web/src/renderers/ShuSuanBoard.tsx`:84 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 1/5 (20%) | 未用三分法 | `ai-snapshot-shusuan-b.test.ts` +7 | — |
| `nanji` | PASS | `components/shusuan/ShuSuanMain.js` L5 · 12 文件 | `web/src/ModuleResults.tsx`:952 → `ShuSuanBoard` | `web/src/renderers/ShuSuanBoard.tsx`:84 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 2/4 (50%) | 未用三分法 | `ai-snapshot-shusuan-b.test.ts` +7 | — |
| `chunzi` | PASS | `components/shusuan/ShuSuanMain.js` L5 · 12 文件 | `web/src/ModuleResults.tsx`:952 → `ShuSuanBoard` | `web/src/renderers/ShuSuanBoard.tsx`:84 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 2/5 (40%) | 未用三分法 | `ai-snapshot-shusuan-b.test.ts` +7 | — |
| `xianqin` | PASS | `components/yanqin/YanQinChart.js` L20 · 16 文件 | `web/src/ModuleResults.tsx`:949 → `XianQinPanel` | `web/src/renderers/xianqin/XianQinPanel.tsx`:288 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 3/5 (60%) | 未用三分法 | `xianqin-ai-snapshot.test.ts` +4 | — |
| `qizhengkin` | PASS | `components/guolao/GuoLaoChartMain.js` L2477 · 45 文件 | `web/src/ResultPanel.tsx`:217 → `QiZhengStudio` | `web/src/renderers/qizheng/QiZhengStudio.tsx`:52 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 2/5 (40%) | 未用三分法 | `qizheng-contract-panel.test.tsx` +4 | — |
| `geomancy` | PASS | `components/geomancy/GeomancyMain.js` L883 · 9 文件 | `web/src/ModuleResults.tsx`:906 → `GeoMancyBoard` | `web/src/renderers/mantic/GeoMancyBoard.tsx`:57 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 5/5 (100%) | 未用三分法 | `geomancy-conclusion.test.tsx` +1 | — |
| `liureng-gods` | PASS | `components/liureng/LRChart.js` L8 · 36 文件 | `web/src/ModuleResults.tsx`:989 → `LiuRenNativeBoard` | `web/src/renderers/liureng/LiuRenNativeBoard.tsx`:52 | `frontend-calc` `web/src/renderers/liureng/LiuRenNativeBoard.tsx:78` | 5/5 (100%) | 取数失败 0 / 未取数 16 / 本版未提供 0 | `ai-snapshot-divination-boards.test.tsx` +5 | — |
| `india` | PASS | `components/astro/IndiaChartMain.js` L1005 · 98 文件 | `web/src/ResultPanel.tsx`:276 → `VedicStudio` | `web/src/renderers/vedic/VedicStudio.tsx`:27 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 3/5 (60%) | 未用三分法 | `native-india-routing.test.ts` +6 | — |
| `germany` | PASS | `components/germany/AstroGermany.js` L15 · 21 文件 | `web/src/ModuleResults.tsx`:827 → `AuxiliaryChartBoard` | `web/src/renderers/AuxiliaryChartBoard.tsx`:296 | `native-rpc` `web/src/renderers/acg/AcgPanel.tsx:117` | 4/4 (100%) | 取数失败 0 / 未取数 12 / 本版未提供 0 | `aux-acg-subchart.test.tsx` +7 | — |
| `analysis` | PASS | `components/astro/AstroAnalysisLab.js` L25 · 98 文件 | `web/src/ModuleResults.tsx`:977 → `AstroAnalysisBoard` | `web/src/renderers/astro/AstroAnalysisBoard.tsx`:71 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 5/5 (100%) | 未用三分法 | `ai-analysis-apple-hig.test.tsx` +1 | `b290d737c15b…` |
| `harmonic` | PASS | `components/auxchart/AstroHarmonicLab.js` L18 · 4 文件 | `web/src/ModuleResults.tsx`:775 → `AstroOriginalDerivedPanel` | `web/src/direction/AstroOriginalDerivedPanel.tsx`:25 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 4/4 (100%) | 未用三分法 | `direction-original-derived-source-parity.test.tsx` +1 | — |
| `draconic` | PASS | `components/auxchart/AstroDraconicLab.js` L18 · 4 文件 | `web/src/ModuleResults.tsx`:775 → `AstroOriginalDerivedPanel` | `web/src/direction/AstroOriginalDerivedPanel.tsx`:25 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 4/4 (100%) | 未用三分法 | `direction-original-derived-source-parity.test.tsx` +1 | — |
| `relocation` | PASS | `components/auxchart/AstroRelocationLab.js` L51 · 4 文件 | `web/src/ModuleResults.tsx`:775 → `AstroOriginalDerivedPanel` | `web/src/direction/AstroOriginalDerivedPanel.tsx`:25 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 5/5 (100%) | 未用三分法 | `direction-original-derived-source-parity.test.tsx` +1 | — |
| `secondary` | PASS | `components/astro/AstroProgressions.js` L27 · 98 文件 | `web/src/ModuleResults.tsx`:771 → `SwissProgressionPanel` | `web/src/direction/AstroSwissOriginalPanels.tsx`:118 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 5/5 (100%) | 取数失败 0 / 未取数 0 / 本版未提供 0 | `astro-direction-source-preserving-radix.test.tsx` +1 | — |
| `synastry` | PASS | `components/relative/AstroSynastry.js` L35 · 9 文件 | `web/src/ModuleResults.tsx`:874 → `SynastryBoard` | `web/src/renderers/SynastryBoard.tsx`:90 | `native-rpc` `web/src/renderers/relative/RelativeComparePanel.tsx:217` | 4/4 (100%) | 未用三分法 | `astro-original-advanced-relations-synastry.test.tsx` +3 | `b290d737c15b…` |
| `composite` | PASS | `components/relative/AstroComposite.js` L30 · 9 文件 | `web/src/ModuleResults.tsx`:852 → `AuxiliaryChartBoard` | `web/src/renderers/AuxiliaryChartBoard.tsx`:296 | `native-rpc` `web/src/renderers/acg/AcgPanel.tsx:117` | 4/4 (100%) | 取数失败 0 / 未取数 12 / 本版未提供 0 | `aux-acg-subchart.test.tsx` +7 | `b290d737c15b…` |
| `profection` | PASS | `components/astro/AstroProfection.js` L35 · 98 文件 | `web/src/ModuleResults.tsx`:770 → `AstroProfectionOriginalPanel` | `web/src/direction/AstroClassicalDerivedOriginalPanels.tsx`:122 | `frontend-calc` `web/src/direction/astroClassicalDerivedOriginal.ts:243` | 4/4 (100%) | 未用三分法 | `direction-classical-derived-original.test.tsx` +1 | — |
| `solararc` | PASS | `components/astro/AstroSolarArc.js` L26 · 98 文件 | `web/src/ModuleResults.tsx`:762 → `AstroTrueSolarArcTransitPanel` | `web/src/direction/AstroTrueSolarArcTransitPanel.tsx`:94 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 5/5 (100%) | 未用三分法 | `astro-direction-source-preserving-radix.test.tsx` +3 | — |
| `solarreturn` | PASS | `components/astro/AstroSolarReturn.js` L32 · 98 文件 | `web/src/ModuleResults.tsx`:766 → `AstroSolarLunarReturnOriginalPanel` | `web/src/direction/AstroSolarLunarReturnOriginalPanel.tsx`:78 | `native-rpc` `web/src/direction/AstroSolarLunarReturnOriginalPanel.tsx:13` | 4/4 (100%) | 未用三分法 | `direction-active-profile-direct-calc.test.tsx` +5 | — |
| `lunarreturn` | PASS | `components/astro/AstroLunarReturn.js` L32 · 98 文件 | `web/src/ModuleResults.tsx`:768 → `AstroSolarLunarReturnOriginalPanel` | `web/src/direction/AstroSolarLunarReturnOriginalPanel.tsx`:78 | `native-rpc` `web/src/direction/AstroSolarLunarReturnOriginalPanel.tsx:13` | 4/4 (100%) | 未用三分法 | `direction-active-profile-direct-calc.test.tsx` +5 | — |
| `planetaryarc` | PASS | `components/astro/AstroPlanetaryArc.js` L128 · 98 文件 | `web/src/ModuleResults.tsx`:764 → `AstroPlanetaryArcNativePanel` | `web/src/direction/AstroPlanetaryArcNativePanel.tsx`:28 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 4/4 (100%) | 未用三分法 | `direction-original-three-panels.test.tsx` +1 | — |
| `zodiacalrelease` | PASS | `components/astro/ZodiacalRelease.js` L10 · 98 文件 | `web/src/ModuleResults.tsx`:773 → `WesternTimeLordsPanel` | `web/src/components/result/WesternTimeLordsPanel.tsx`:113 | `native-rpc` `web/src/components/result/WesternTimeLordsPanel.tsx:154` | 4/4 (100%) | 取数失败 0 / 未取数 0 / 本版未提供 0 | `western-time-lords-native.test.tsx` | — |
| `nongli` | PASS | `components/calendar/NongLiMain.js` L149 · 45 文件 | `web/src/ModuleResults.tsx`:803 → `Calendar` | 同文件 `Calendar` :585 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 3/5 (60%) | 未用三分法 | `ai-snapshot-calendar-tarot.test.tsx` +25 | — |
| `calendar` | PASS | `components/calendar/RiziMain.js` L34 · 45 文件 | `web/src/ModuleResults.tsx`:803 → `Calendar` | 同文件 `Calendar` :585 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 5/5 (100%) | 未用三分法 | `ai-snapshot-calendar-tarot.test.tsx` +24 | — |
| `chart3d` | PASS | `components/astro3d/AstroChartMain3D.js` L55 · 26 文件 | `web/src/ModuleResults.tsx`:793 → `SpaceChart` | `web/src/SpaceChart.tsx`:148 | `calc-hook` `web/src/hooks/useTechniqueCalculation.ts:201（面板只吃 props）` | 5/5 (100%) | 未用三分法 | `ai-snapshot-qizheng-fenzhi.test.tsx` +5 | `443e5bec90c6…` +3 |

## 4. 按类型小结

| 类型 | kind 数 | PASS | PARTIAL | MISSING | 有专测 | 结论字段命中≥1 |
| --- | --- | --- | --- | --- | --- | --- |
| 西方占星 | 16 | 16 | 0 | 0 | 16 | 16 |
| 星盘三维/历法 | 3 | 3 | 0 | 0 | 3 | 3 |
| 中国术数·盘类 | 8 | 8 | 0 | 0 | 8 | 7 |
| 中国术数·占类 | 5 | 5 | 0 | 0 | 5 | 5 |
| 数术小宗 | 7 | 7 | 0 | 0 | 7 | 7 |
| 杂占/地理 | 1 | 1 | 0 | 0 | 1 | 1 |

## 5. 下一步工单候选（按证据排序）

### 5.1 结论字段 0 命中（先接线，禁前端重算）

- 无

### 5.2 无专测文件（先补失败测试）

- 无

### 5.3 MISSING / 入口异常

- 无（40 kind 均有可达入口）

### 5.4 参考主组件名待核（回退风险，非代码缺陷）

- 无（映射表内主组件名均在参考工程存在）

### 5.5 上述工单的验收命令

```bash
# 5.1 / 5.2：先补失败测试（文件名按建议新建），再改面板
cd web && npx vitest run tests/renderer-shenyishu.test.tsx tests/renderer-shaozi.test.tsx

# 改完复跑看板：目标 kind 的结论字段命中与应用数上升；若要抬高基线须同步改脚本 FROZEN
node scripts/audit/renderer-dod.mjs --write && node scripts/audit/renderer-dod.mjs --check

# 5.3：内联 kind 抽成独立组件后，本表"我方入口"列应出现组件名（dedicated 生效）
node scripts/audit/renderer-dod.mjs | head -2
```

## 6. 复跑与基线

验收命令（仓库根）：

```bash
node scripts/audit/renderer-dod.mjs           # 摘要 + 写 .artifacts/renderer-dod.json（任一门 FAIL 时 exit 1）
node scripts/audit/renderer-dod.mjs --write   # 重新生成本文件
node scripts/audit/renderer-dod.mjs --check   # 8 门 + 文档逐行比对（漂移或门 FAIL 时 exit 1）
```

frozen 基线（当前值，只允许上调；下调须在本节记原因）：`minTestedKinds=40`、`minFieldHitKinds=39`。

已知口径限制：①结论字段用叶子键子串匹配（同名键可能误计；`wangji`/`analysis` 等内联/兜底 kind 的字段名来自运行时 key，静态匹配会低估）；②通道按「面板文件集合」里首个命中判定，非逐次调用统计；③`calc-hook` 通道表示面板自身不取数、由上层传入；④MISSING 只说明前端分发缺口，不代表后端能力缺失；⑤参考主组件缺失时脚本会回退目录内最大 .js 并在表中标注`启发式`；⑥`sha256` 列仅当面板所属 platform/** 带原版溯源注释时才有值（40 行中 5 行），空值表示该族未做溯源，不代表无参考实现。
