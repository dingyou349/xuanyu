# E2 技法渲染层一致性审计（星阙原版 → 玄语当前实现）

- 审计日期：2026-10-22　审计者：web-render（只读）　范围：web/src/renderers、components、direction、pc、xuanshi、planetarium、database、ai、ModuleForm/ModuleResults/ResultPanel
- 真值源（只读）：C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astrostudyui\src
- 契约源：rust/horosa-contract/src/lib.rs:253-299（CATALOG 40 kinds）
- 纪律：本文件只审计，不含任何代码改动；所有结论带 file:line，未取证处显式标注「未核」。

## 一、职责与边界

- 渲染层（web/src/renderers，递归 403 文件 / 顶层 61 文件 + 37 子目录）只做**展示与调度**；计算必须落 Rust（web/src/platform/calcBridge.ts:1-11 明文铁律「任何技法必须落到 Rust」）。
- 结果总入口是 web/src/ResultPanel.tsx（移动端结果页）与 web/src/ModuleResults.tsx（其余家族通用分发器）；PC 端另有壳层 web/src/pc/PcTechniqueHost.tsx（iframe + postMessage，契约复用根目录 pc-contract/，见 web/src/pc/contract.ts:1-2）。
- 表单/菜单元数据四处并存：completeModuleDirectory.ts（新）、moduleConstants.ts（旧）、design/techniqueMenu.ts（侧栏真值）、platform/nativeCapabilities.ts（原生能力开关）——同一 kind 重复声明，是本层最大结构债（§6.2）。→ 复核（2026-10-23）：✅ 已修复（e19200b 引入单一源 `components/moduleForm/moduleRegistry.ts`，`moduleConstants.ts` 改为纯派生；剩余 techniqueMenu 菜单数据与 nativeCapabilities 能力声明属不同维度，见 §6.2）。
- 边界外：backend/、rust/、apps/ 不在本次范围；引擎真值以 CATALOG 与 docs/parity 台账为准。

## 二、目录 / 模块地图

| 目录 | 文件数 | 一句话职责 |
| --- | --- | --- |
| web/src/renderers | 403 | 各技法面板（占星/八字/紫微/七政/印占/塔罗/数算/卜术…）与引擎适配 |
| web/src/components | 49（result 子目录 14） | 结果页组件：AstroResultStudio.tsx、BaZiResultSection.tsx、ZiWeiStudio.tsx、CosmicEssenceBar.tsx 等 |
| web/src/direction | 66 | 星运（推运/主限/黄道释放）专用面板与快照 |
| web/src/platform | 582 | tauriBridge.ts（原生 RPC 面）、calcBridge.ts、clientPanels.ts、各技法 adapter（acg/qimen/bazi/liureng/taiyi…） |
| web/src/ai | 132 | AI 快照/提示词/本地引擎与各家族 verbatim 索引 |
| web/src/xuanshi | 23 | 玄学史（走 xuanshi_rpc，tauriBridge.ts:239） |
| web/src/pc | 5 | PC 宿主壳：PcTechniqueHost.tsx、contract.ts、codec.ts、frameDocument.ts、messages.ts |

renderers 下 37 个子目录（文件数）：astroClassical 45、tarot 61、help 36、vedic 21、qizheng 18、zeri 17、shusuan 16、ziwei 15、qimen 14、astroEgypt 10、astroSettings 8、liuyao 7、deck 7、luopan 6、auxiliary 6、relative 5、lingqi 4、astro 4、baziSettings 4、liureng 3、calendar 3、xianqin 3、yizhangjing 3、reader 2、acg 1、admintools 1、babylon 1、dice 1、election 1、germany 1、horary 1、mantic 1、media 1、mundane 1、planetarium 1、sanshi 1、taiyi 1。

顶层 61 文件命名规律（附表 B）：PascalCase = React 组件（AstroWheel.tsx、BaZiLegacyOriginal.tsx、LuoPanDial.tsx），camelCase = 引擎/数据模块（baziJiedelta.ts、fenZhiEngine.ts、tarotData.ts、cnyibuNativeRpc.ts）。

## 三、关键调用链 / 数据流

**选择技法 → 表单 → 请求 → 渲染（完整链路）**

1. 侧栏菜单真值 web/src/design/techniqueMenu.ts（astrology:38、bazi:50、ziwei:51、india:53、synastry:80、qimen:122、zeri:174…）；模块目录元数据 completeModuleDirectory.ts（kind→面板/表单，astrology:17 … auxiliary-guasym:850）。
2. 选模块 web/src/components/moduleForm/ModuleSelector.tsx:215/217（nongli）、:365（shusuan）；表单 web/src/ModuleForm.tsx（导出 CLIENT_STANDALONE_MODULES，被 hook 引用）。
3. 触发计算 web/src/App.tsx:427 调用 useTechniqueCalculation({...})；web/src/hooks/useTechniqueCalculation.ts:62 triggerTechnique(targetKind, overrideParams?, overrideName?) 组装 params。
4. 发请求 同文件 :201（奇门 buildBackendQimenParams）、:277、:321 三处 publicApi<Chart>("/charts/calculate", "POST", …)；payload 白名单 web/src/api.ts:179（对齐 backend ModuleInput.validate），收敛逻辑 api.ts:192/235/247/267/298。
5. 客户端自算例外 platform/clientPanels.ts:25（这些技法不在 /charts/calculate 建盘白名单 → 建空壳 Chart）、isClientComputedKind；八字本地派生 platform/bazi/baziLocalDerived.ts:56 mergeBaziLocalDerived(chart)。
6. 回包 → openResult(chart, source)（useTechniqueCalculation.ts:43 选项）→ 结果页。
7. 结果分发 web/src/ResultPanel.tsx：:270-272 india/vedic/jyotish → 全屏 VedicStudio；:326-329 tarot → 全屏 TarotSpreadBoard；:598-613 astrology → AstroResultStudio；:616-630 bazi → BaZiResultSection；:632-640 ziwei → ZiWeiStudio；:642-650 qizhengkin/qizheng → QiZhengStudio；:652-661 其余（排除 bazi/ziwei/qizheng*/india/tarot）→ ModuleResults。
8. ModuleResults 二次分发（web/src/ModuleResults.tsx）：:713 对 astrology/bazi/ziwei/qizheng/qizhengkin 直接 return null（防双渲染）；:714 cetian-yiyu、:715-717 auxiliary-gong12/pithy/guasym、:720-731 solararc/planetaryarc/solarreturn/lunarreturn/secondary/zodiacalrelease、:733 harmonic、:741 qimen、:751 chart3d、:752 planetarium、:761 calendar+nongli、:768 taiyi、:769 jinkou、:785 india、:793 germany、:818 harmonic/draconic/relocation/composite、:840 synastry、:872 geomancy、:915 tarot、:916 fengshui、:917 fenzhi、:918 guazhan、:919 tongshefa、:920 guice、:921 xiaoliuren、:922 feigong、:923 sanshi、:937 zeri、:944 liveplayer、:945 admintools、:946 suzhan、:957 xianqin、:958 yizhangjing、:959 xiaochengtu、:960-962 数算九学派 → ShuSuanBoard、:973 lingqijing、:990 wuzhao、:995 liureng-gods → LiuRenNativeBoard、:998 wangji。
9. 面板二次取数（原生 RPC）web/src/platform/tauriBridge.ts:249 invokeChartRpc(action,payload)（非 Tauri 走 POST /api/v1/chart-rpc，:256-279，失败三处显式抛错不降级）；:362 invokeUniversalBackendRpc(endpoint,payload)（受 WEB_PREDICTIVE_ENDPOINTS 白名单 :288-360 约束）；:410 calculateChartNative、:434 pcOperationNative、:239 invokeXuanShiRpc。

**渲染层取数密度实测（node 遍历 renderers 389 个 .ts/.tsx）**：invokeUniversalBackendRpc|invokeChartRpc|invokeXuanShiRpc|calculateChartNative|pcOperationNative 共 109 次引用；未取数|未接入|未实现|待接入 共 1068 次；TODO/FIXME 仅 2 次（mundane）。→ 复核（2026-10-23）：本行 1068 为原口径，E4a 后全库「未取数」1213→1198（七政 214→206、india 97→90），见 `docs/parity/2026-10-23-renderer-degrade-cleanup.md`。
按家族「未取数」计数：qizheng 214、顶层(top) 160、vedic 98、shusuan 67、help 49、zeri 48、liuyao 38、election 33、calendar 32、taiyi 32、tarot 29、qimen 28、dice 27、babylon 24、mundane 23、astroClassical 19、liureng 18、planetarium 16、sanshi 14、horary 13、acg 16、relative 31。
原生调用（按符号提及）集中：顶层 24、vedic 18、relative 17、shusuan 13、qizheng 6、zeri 5、tarot 4、qimen 4、acg 4、election 3、auxiliary 3、babylon 3、deck 3、dice 2；**astroClassical 45 文件、ziwei 15、help 36、liuyao 7、astroEgypt 10、luopan 6、calendar 3、liureng 3、sanshi 1、taiyi 1、planetarium 1 原生调用为 0**（只消费 chart.result 或纯静态内容，不等于假数据，但也不自证真值）。

## 四、对外契约

**HTTP（前端 → 后端 BFF）**
- 基址 web/src/api.ts:17 base = configured + "/api/v1"；同源本地服务覆盖 api.ts:142-151。
- POST /api/v1/charts/calculate（api.ts:179/192/235/247/267/298；直连版本 platform/calcBridge.ts:87 ${bffBase()}/api/v1/charts/calculate）。（注：该文件已于 2026-10-23 8a6a1a1 删除，见 §六.3；真实链路为 `useTechniqueCalculation.ts` → `api.ts`。）
- POST /api/v1/pc/operations（api.ts:311 pcOperation）、POST /api/v1/chart-rpc（tauriBridge.ts:258）、POST /api/v1/predict/native（tauriBridge.ts:287 注释）。
- 计算信封（calcBridge.ts:21-30）：{ kind, name, params, coreVersion, result, calculatedAt }，transport native | http（calcBridge.ts:30）。
- PC 契约 web/src/pc/contract.ts:1-2 转出 pc-contract/types 与 validatePcChart|isPcChart|validatePcOperation|validatePcOperationResult；消息协议 web/src/pc/messages.ts。

**Tauri 命令**（tauriBridge.ts）：get_backend_info:229、xuanshi_rpc:243、chart_rpc:281、universal_backend_rpc:404、calculate_chart:428、pc_operation:437、plugin:opener|open_url:128、plugin:shell|open:132。

**Web 预测端点白名单**（tauriBridge.ts:288-360，约 60 条）：astro_predictive_native、chart3d、astroextra/{ephemeris,analysis,progressions}、jieqi/{24-real-swiss,season-real-swiss}、lingqijing/pan、location/acg{,point,event}、indiaelectionscan/*、india/{rectification/*,prashna/*,tajaka,chart}、electionscan/*、qizheng/{natal,election/*,guolao/compute}、dunjia/{native-five-families-*,native-nine-planes,settings-source-native,fa-p1-original-native}、fengshui/three-original-native、common/{gong12,gong12gods}、mingother/cetian/*、cnyibu/*、trad/source-multi、secondary/source-kernels、astro/secondary-source、**western/{timing,classical,derived}/compute（:316-318）**、tarot 7 端点（:353-359，注释称 10 个 internal 端点前端零消费者）。

**kind 枚举**
- Rust CATALOG 40 kinds：rust/horosa-contract/src/lib.rs:253-299（:252 注释写「39 modules」，与 40 条不符）。→ 复核（2026-10-23）：✅ 已修复（fd0f95c；`lib.rs:254` 现注明 lingqijing 为本仓新增 kind、legacy 只暴露 39，CATALOG 仍 40）。
- 归档枚举 web/src/archive/types.ts:104-111（astrology/bazi/ziwei/qizhengkin/guazhan/liureng-gods/qimen/suzhan）。
- web/src 内 kind: "..." 去重 85 个（含 public/story/figure/event/celestial 等玄学世界内部路由与 acg）；CATALOG 40 全可在 web 侧找到字面量，但「有 kind 条目」≠「有可用面板」。

## 五、测试与验证

- 命令（web/package.json）：npm test → vitest；npm run typecheck → tsc --noEmit；npm run build → tsc --noEmit && vite build。
- 规模：web/tests/ 498 个 *.test.ts(x)；其中 **23 个 *-original-source-parity.test.ts**（acg/admintools/babylon/calendar/dice/election/… 逐家族原版逐字移植验收），21 个其它 *parity*（bazi-jiedelta-desktop-parity、direction-original-progression-aspects-parity、qimen-entire-original-module-parity、rust-chart-parity、vedic-original-settings-parity、offline-mobile-parity 等），37 个 ai-snapshot-*，11 个 archive-*。
- 金标方式（样例 web/tests/acg-original-source-parity.test.ts:14-31）：整文件逐字副本 + 原版 sha256 回放、shim 单列、未改动原版文件经 esbuild 执行产出的 jsCases、后端实算结果不变量核对；fixtures 在 web/tests/fixtures/acg-original-source-oracle.json。
- **缺口**：web/src/ 内仅 1 个测试（web/src/utils/lunarSolarUtils.test.ts）+ 3 个 scratch（web/scratch/ty-debug*.test.tsx）。渲染层自身（面板分支、页签存在性、kind→面板映射）无组件级测试，只有静态 parity/oracle 断言，「面板是否显示全部页签」不在自动化覆盖内。→ 复核（2026-10-23）：⏳ 未修（新增用例集中在外壳/选择器/帮助/注册表，渲染面板结构仍无组件级断言）。
- 台账交叉核对 docs/parity/2026-10-12-technique-coverage.md:7：「27 个一级入口 … 有整技法全算法/参数/界面/存档/三端全部充分验收证据：0；待整体验收：27」——与本审计观察到的「部分家族仅框架/未取数」一致，应作为真实性判定上限。

## 六、风险 / 技术债 / 明显缺口

1. **契约文档漂移**：rust/horosa-contract/src/lib.rs:252 注释「39 modules」而 :253-299 实为 40 条；docs/parity/README.md:1 亦称 earlier 39 module correspondence。→ 计数由 CATALOG 生成。→ 复核（2026-10-23）：✅ 已修复（fd0f95c；`lib.rs:254`；`docs/parity/README.md:1` 的 earlier 39 属历史措辞，非当前计数）。
2. **同一 kind 四张表并行**：completeModuleDirectory.ts、moduleConstants.ts、techniqueMenu.ts、nativeCapabilities.ts 各写一份（例 shusuan：completeModuleDirectory.ts:302、techniqueMenu.ts:95、nativeCapabilities.ts:102；moduleConstants.ts 无）。任一处漏改 = 菜单有、结果无。→ 复核（2026-10-23）：✅ 已修复（e19200b；`moduleRegistry.ts:6-44` 单一源，`moduleConstants.ts:14-30` 派生，测试 `module-registry-single-source.test.ts`）。
3. **「唯一入口」名不副实**：calcBridge.ts:2 自称「前端唯一的『技法计算』入口」，但唯一引用者是 runtime/CalculationGateway.ts:5，而 CalculationGateway（runtime/CalculationGateway.ts:102 export const CalculationGateway）**无任何调用方**；真实链路 useTechniqueCalculation.ts:201/277/321 直接调 publicApi。→ 双计算路径 + 死代码 + 误导性注释。→ 复核（2026-10-23）：✅ 已修复（8a6a1a1 删除 `platform/calcBridge.ts`（144 行）与 `runtime/CalculationGateway.ts`（107 行），真实链路仍是 `useTechniqueCalculation.ts:201/277/321` → `publicApi("/charts/calculate")`，新增防回潮测试 `web/tests/renderer-degrade-cleanup.test.ts`）。
4. **白名单与面板自述矛盾**：tauriBridge.ts:316-318 已放行 western/{timing,classical,derived}/compute，但 components/result/WesternTimeLordsPanel.tsx:176、WesternClassicalDegreesPanel.tsx:68、WesternSixTechniquesPanel.tsx:101 仍显示「网页端 /predict/native 代理尚未放行 …（服务白名单缺口），未取数」。→ 二者必有一处过期，属**用户可见的错误降级**。→ 复核（2026-10-23）：✅ 已修复（e19200b；三面板 `WesternTimeLordsPanel.tsx:173-178`、`WesternClassicalDegreesPanel.tsx`、`WesternSixTechniquesPanel.tsx` 改为「同源、直接展示服务原文」，`web/src` 内「白名单缺口」零命中）。
5. **推运三套入口**：components/result/Western{TimeLords,SixTechniques,ClassicalDegrees}Panel.tsx + web/src/direction（66 文件）+ ModuleResults.tsx:720-733。→ 复核：⏳ 未修（三套入口仍在）。
6. **未取数密度极高**：renderers 1068 处；qizheng 214、顶层 160、vedic 98、shusuan 67。fail-closed 是好设计（acg/AcgPanel.tsx:148/:364/:402），但七政一家 214 处说明大面积依赖远端字段，缺字段时用户只见空面板。→ 复核（2026-10-23）：⏳ 部分（E4a 8a6a1a1 已把「未取数」定性：全库 1213→1198，七政 214→206、india 97→90，未接线 57→53；其余 1183 处判为真实缺口，按家族留后续批次，见 `docs/parity/2026-10-23-renderer-degrade-cleanup.md`）。
7. **help 36 文件 723KB**：与主功能体积相当（help/TaiyiHelpDoc.tsx 含 25 处未取数脚本），打包是否按需加载未核（推测需 code-split）。→ 复核：⏳ 未修（体积/按需加载未改）。
8. **ModuleResults 语义混合**：既做 kind 分发（:714-998）又内联面板装配（:676 liureng 页签表、:677 analysis 页签表），约 1000 行；:713 静默 return null 依赖 ResultPanel.tsx:652 的排除条件——两处白名单必须同步。→ 复核（2026-10-23）：⏳ 未修（`ModuleResults.tsx:712` 静默 `return null` 与 `ResultPanel.tsx:652` 排除条件仍需同步；E4a 8a6a1a1 已删其中的 india 死分支，见附表 E.8）。
9. **india/tarot 全屏特判**：ResultPanel.tsx:270/326 早于通用分支返回，拿不到统一头部/存档/回溯 UI（IA 债）。→ 复核：⏳ 未修。
10. **PC 端 iframe 渲染**：web/src/pc/PcTechniqueHost.tsx 经 postMessage 承载技法页（codec.ts、frameDocument.ts、messages.ts），与移动端 React 树是两套宿主；PC 覆盖 40 kind 无自动化验证（未核）。→ 复核：⏳ 未修（未核）。
11. **渲染层零组件测试**（§5）：kind→面板映射靠人工；23 个 original-source-parity 只锁原版源码逐字/引擎值，不锁页面结构完整。→ 复核：⏳ 未修（同 §五；E4a 只新增 grep 型防回潮 `renderer-degrade-cleanup.test.ts`，kind→面板/页签结构断言仍缺）。
12. **文档自述与实现背离**：docs/parity/2026-10-12-technique-coverage.md:14 称星运「伪极距/小步进仿造主限全部停用，改在未补齐时拒绝计算」，而 web/src/direction 仍在渲染大量推运面板——拒绝计算的具体落点需逐一核对（未核全量）。→ 复核：⏳ 未修（未核全量）。

## 附表 A　技法体系分组与模块 ID 枚举位置

- 术数（东方）：bazi、ziwei、shusuan 九学派（shaozi/tieban/fendjing/beiji/nanji/chunzi/canping/heluo/zhengchuan + zhengguan）、qimen、taiyi、liureng-gods、guazhan（六爻）、jinkou、suzhan、tongshefa、guice、xiaoliuren、feigong、jingjue、shenyishu、wuzhao、taixuan、wangji、xiaochengtu、lingqijing、fenzhi、cetian-yiyu、xianqin、yizhangjing（completeModuleDirectory.ts:43-396）。
- 占星（西方）：astrology、india、germany、harmonic、draconic、relocation、secondary、synastry、composite、profection、solararc、solarreturn、lunarreturn、planetaryarc、zodiacalrelease、analysis（completeModuleDirectory.ts:537-737）。
- 星运/推运：direction（web/src/direction）+ 上列 predictive kinds。
- 辅盘/合盘：auxiliary-gong12/pithy/guasym（:832-850）、synastry/composite（:603/:627）。
- 卜术工具/民俗：tarot、fengshui、zeri、nongli、calendar、chart3d、planetarium、liveplayer、admintools。
- 辅助/内容：玄学史（web/src/xuanshi）、数据库（renderers/reader、renderers/media）、AI（web/src/ai）、3D（chart3d）。
- 唯一 ID 枚举真值 rust/horosa-contract/src/lib.rs:253-299（40）；前端镜像表见 §6.2。

## 附表 B　renderers 前缀统计与命名规律

- 任务描述「renderers/ 下 131 个文件」与实测不符：顶层 **61**、递归 **403**（.tsx 231/.ts 78/.js 78/.css 10/.json 4/.jsx 2）。131 更接近 web/src/ai（132 文件），疑为口径混淆（推测）。
- 顶层按前缀：家族复合名 46、bazi*/BaZi* 11、astro 1（astroOriginalRadixParams.ts）、cnyibu 1、fen 1（fenZhiEngine.ts）、tarot 1；按族：Astro* 5、BaZi*/bazi* 22（含 11 引擎 .ts）、Fengshui* 3、Cetian* 2、FenZhi*/JieQi* 3，其余 Qi/Zi/Liu/LuoPan 单件。
- 命名规律：<家族><子面板><Board|Panel|Studio|Dial|Deck|Sheet> = 视图；小写 camel 前缀（baziJiedelta.ts、baziWuxing.ts、tarotData.ts、fenZhiEngine.ts）= 算法/数据模块；子目录名即家族。
- 家族前缀与 kind 靠文件名约定，无 barrel/注册表——新增家族必须同时改 §6.2 四张表 + ModuleResults 分支，是最主要的漏改面。

## 附表 C　结果面板取真实数据的方式与 fallback / 假数据风险

- 主路径：chart.result 由 Rust（桌面 calculate_chart / Web POST /api/v1/charts/calculate）给出，信封 calcBridge.ts:21-30；多数面板为**纯契约回显**（ziwei 15 文件 0 原生调用、astroClassical 45 文件 0 次、liuyao 7 文件 0 次），真实性取决于契约字段是否存在，前端不校验完整性。
- 面板级二次取数：invokeUniversalBackendRpc + 白名单（tauriBridge.ts:288-360）；invokeChartRpc 非 Tauri 走 /api/v1/chart-rpc 且显式抛错不降级（tauriBridge.ts:265/273/277）。
- fail-closed 显式化：缺字段/失败一律「未取数」且不画图（acg/AcgPanel.tsx:148/:364/:402/:519；admintools/AdminToolsBoard.tsx:9-11「未移植的五个管理子面板显式『未接入』，不摆假表格」；acg-original-source-parity.test.ts:22-23「严禁以近似算法冒充本地可算」）。
- **实际假数据风险**：
  1) 静默兜底：面板若 chart.result?.field ?? 默认值 渲染，缺字段时展示默认语义（未核全量，推测；建议统一「字段缺失 → 未取数」断言）。
  2) 「未取数」文案过期造成的伪降级（§6.4 western 三面板），与真实缺数无法从 UI 区分。→ 复核（2026-10-23）：✅ 已修复（e19200b，见 §6.4；western 三面板不再显示过期白名单文案）。
  3) 客户端自算家族（clientPanels.ts:25 建空壳 Chart；baziLocalDerived.ts:56 本地派生）不经 Rust，正确性只靠非 parity 家族的单测覆盖，风险高于服务端家族。
  4) 静态表驱动面板（help 36、luopan 6、astroEgypt 10）既不取数也不声明「静态」，易被误读为实算结果。

## 附表 D　逐家族审计表（原版 → 当前）

| 家族 | 原版面板（真值源） | 当前实现 file:line | 页签 | 真实性 | 契约字段 | 建议 canonical / 删除 |
| --- | --- | --- | --- | --- | --- | --- |
| 占星 | components/astro/AstroChartMain.js:87 | ResultPanel.tsx:598 → components/result/AstroResultStudio.tsx；renderers/AstroWheel.tsx、AstroDualWheel.tsx、astroClassical/45 | 原版 astro 100 文件；当前 45+ | 实算+回显（0 原生/19 未取数） | astrology ✓ | AstroResultStudio 唯一壳；astroClassical 归其页签 |
| 星运/推运 | direction/AstroDirectMain.js | web/src/direction 66 文件 + components/result/Western*3 | 原版 direction 2 文件；当前 66 | 取数受阻（WesternTimeLordsPanel.tsx:176 自述缺口） | western/*.compute ✓(:316-318) | 收敛 DirectionStudio 单入口 |
| 辅盘 | auxchart/AuxChartMain.js:32 | ModuleResults.tsx:715-717 → renderers/AuxiliaryChartBoard.tsx:294；auxiliary/{Gong12Board:74,BaziPithyBoard:40,GuaSymBoard:94} | 原版 12 子页签；当前 3 kind+1 板 | 3 原生/0 未取数（较健康） | auxiliary-* ✓ | 三 kind 合并为页签，kind 仅存档 |
| 合盘 | relative/AstroSynastry.js:35 | ModuleResults.tsx:818/840 → renderers/SynastryBoard.tsx、relative/5 | 原版 6 子页签；当前 5 文件 | 17 原生/31 未取数 | synastry/composite ✓ | SynastryBoard 为壳，relative/* 作页签；composite 拆显式分支 |
| 印占 | astro/IndiaChartMain.js:1221 | ResultPanel.tsx:270 → renderers/vedic/VedicStudio.tsx（21 文件 274KB） | 原版单入口；当前 14 Panel | 18 原生/98 未取数 | india/chart、india/prashna/* ✓ | VedicStudio 为壳，去全屏特判 |
| 七政 | kinastro/KinAstroMain.js:1114 | ResultPanel.tsx:642 → renderers/qizheng/QiZhengStudio.tsx（18 文件 412KB） | 当前 6 Panel | 6 原生/**214 未取数** | qizheng/* ✓ | QiZhengStudio 唯一；Moira/Guolao/Election 作页签 |
| 八字 | 原版入口未定位（components/bazi/ 无 *Main*.js，推测非 Main 命名） | ResultPanel.tsx:616 → components/result/BaZiResultSection.tsx；renderers/BaZi*12+bazi*11 | 当前 22 文件 | 实算+本地派生 | bazi ✓ | 保留 BaZiResultSection；bazi* 引擎迁 platform/bazi |
| 紫微 | ziwei/ZiWeiMain.js:916 | ResultPanel.tsx:632 → components/result/ZiWeiStudio.tsx；renderers/ziwei 15（0 原生） | 原版 80 文件；当前 15 | 纯契约回显（1 未取数） | ziwei ✓ | ZiWeiStudio 单壳 |
| 数算 | shusuan/ShuSuanMain.js:5 | ModuleResults.tsx:960-962 → renderers/ShuSuanBoard.tsx；shusuan/16；ModuleSelector.tsx:365 | 原版 shusuan 12 文件 | 13 原生/67 未取数 | 9 学派 kind(:220-294) ✓ | ShuSuanBoard 与 ShuSuanCenterBoard 双层合并 |
| 三式 | sanshi/SanShiUnitedMain.js | ModuleResults.tsx:923 → renderers/sanshi/SanShiUnitedPanel.tsx（1 文件 25KB） | 原版 sanshi 14 文件 | 0 原生/14 未取数 | sanshi（非 CATALOG） | 与 qimen/taiyi/liureng 共享容器 |
| 六壬 | LiuRengMain.js（parity-matrix §3 引 :3875 25 起课法；未逐行核实） | ModuleResults.tsx:995 → renderers/liureng/LiuRenNativeBoard.tsx（3 文件）+ LiuRenDial.tsx | 原版 liureng 36 文件；当前 3 | 0 原生/18 未取数 | liureng-gods ✓ | LiuRenNativeBoard 唯一，LiuRenDial 作子组件 |
| 遁甲 | dunjia/DunJiaMain.js（文件存在，入口行未定位） | ModuleResults.tsx:741；renderers/qimen 14 文件 | 原版 dunjia 18 文件 | 4 原生/28 未取数 | dunjia/* 5 端点 ✓ | qimen 5 Panel 合并 QiMenStudio 页签 |
| 六爻/卦占 | guazhan/GuaZhanMain.js:403 | ModuleResults.tsx:918 → renderers/liuyao/7、LiuYaoBoard.tsx | 原版 guazhan 32 文件 | 0 原生/38 未取数 | guazhan ✓ | liuyao/* + LiuYaoBoard 合一 |
| 太乙 | taiyi/TaiYiMain.js:127 | ModuleResults.tsx:768 → renderers/taiyi/TaiYiNativeBoard.tsx + TaiYiSourceDerivedPanel.tsx | 原版 18 文件 | 0 原生/32 未取数 | taiyi ✓(secondary/source-kernels) | 单板保留，补缺字段解释 |
| 塔罗 | tarot/TarotMain.js:203 | ResultPanel.tsx:326 → renderers/TarotSpread.tsx；tarot/61 | 原版 71 文件；当前 61 | 4 原生/29 未取数；7 端点齐全(:353-359) | tarot/* ✓ | TarotSpreadBoard 唯一，Etteilla/Starque 作页签 |
| 风水 | fengshui/FengShuiMain.js:149 | ModuleResults.tsx:916 → renderers/Fengshui{EngineWorkspace,ThreeSchools,RemainderSchools}Panel.tsx + LuoPanDial + luopan/6 | 原版 103 文件 | 3 原生/多未取数 | fengshui/three-original-native ✓ | 三 Panel 收敛为一工作台 + 法脉切换 |
| 择日 | zeri/ZeriMain.js:24 | ModuleResults.tsx:937 → renderers/zeri 17（*ZeriPanel×10） | 原版 30 文件；10 类择日 | 5 原生/48 未取数 | electionscan/*、qizheng/election/* ✓ | ZeriBoard 为壳，10 Panel 对应原版 10 类 |
| 分至 | jieqi/JieQiChartsMain.js:2089 | ModuleResults.tsx:917 → renderers/FenZhiJieQiBoard.tsx + fenZhiEngine.ts | 原版 jieqi 5 文件 | 0 原生/13 未取数 | jieqi/*-real-swiss ✓ | 单板保留；四季假公式删除需回归锁定 |
| 黄历 | calendar/CalendarMain.js:14 | ModuleResults.tsx:761 → renderers/calendar/{CalendarAlmanacBoard,RiziDayPanel} | 原版 45 文件 | 0 原生/32 未取数 | nongli/calendar ✓ | calendar+nongli 两层入口合一 |
| 辅助 | 原版无独立入口（散布各家 tab） | ModuleResults.tsx:715-717；auxiliary/6 | 原版 3 子页签 | 3 原生/0 未取数 | auxiliary-* ✓ | 保持三 kind，入口并入辅盘菜单 |
| 3D | astro3d/AstroChartMain3D.js:565 | ModuleResults.tsx:751；chart3d 白名单 tauriBridge.ts:290 | 原版 28 文件 | 未核 | chart3d ✓ | 与占星壳共用设置抽屉 |
| 天文馆 | planetarium/PlanetariumMain.js:5 | ModuleResults.tsx:752 → renderers/planetarium/PlanetariumLayersPanel.tsx | 原版 12 文件 | 0 原生/16 未取数 | planetarium ✓ | 单板保留 |
| 玄学史 | xuanshi/XuanShiMain.js:79 | web/src/xuanshi 23 文件；tauriBridge.ts:239 xuanshi_rpc | 原版 21 文件 | 未核 | xuanshi_rpc actions（未枚举） | 补 actions 契约文档 |
| 数据库 | astrodata/AstrodataPage.js:55 | renderers/reader/ReaderBoard.tsx、media/MediaBoard.tsx | 原版 iframe 3 函数 | 4 未取数 | 无 CATALOG kind | 明确是否仍走 iframe 宿主 |
| AI | aianalysis/AIAnalysisMain.js:6625 | web/src/ai 132 文件 + renderers/help/AIAnalysisHelpDoc.tsx | 原版 50 文件 | 37 个 ai-snapshot 测试取证 | ai 端点未单列 | AI 面板与 help 合并 |

## 附表 E　重复实现收敛清单（parity-matrix §5 十组的当前双入口）

1. 推运：components/result/WesternTimeLordsPanel.tsx / WesternSixTechniquesPanel.tsx / WesternClassicalDegreesPanel.tsx 与 ModuleResults.tsx:720-733 + web/src/direction。
2. 辅盘：ModuleResults.tsx:715-717 三 kind 与 renderers/AuxiliaryChartBoard.tsx:294 聚合板。
3. 合盘：ModuleResults.tsx:840（synastry）与 :818（composite）+ renderers/SynastryBoard.tsx + relative/5。
4. 数算：renderers/ShuSuanBoard.tsx 与 renderers/shusuan/ShuSuanCenterBoard.tsx + ModuleSelector.tsx:365。
5. 黄历：ModuleResults.tsx:761（calendar/nongli 同分支）与 renderers/calendar/2 + kinds nongli:778/calendar:786。
6. 辅助：ModuleResults.tsx:715-717 与 auxiliary/6 + completeModuleDirectory.ts:832-850。
7. 七政：ResultPanel.tsx:642 与 ResultPanel.tsx:531 设置药丸 + ModuleResults.tsx:713 return null 三重约束（复核 2026-10-23：该 `return null` 现位于 `ModuleResults.tsx:712`）。
8. 印占：ResultPanel.tsx:270 全屏特判与 ModuleResults.tsx:785（因 :652 排除 india → 该分支已不可达，死分支）。→ 复核（2026-10-23）：✅ 死分支已修（8a6a1a1 删除 `ModuleResults.tsx:785-792` india 分支 + `VedicStudio` import，新增防回潮断言）；全屏特判仍在（`:270`，⏳ 见 §六.9）。
9. 六爻/六壬：ModuleResults.tsx:918（guazhan）+ :995（liureng）+ renderers/LiuYaoBoard.tsx + liuyao/7 + liureng/3。
10. 管理：ModuleResults.tsx:945（admintools）+ renderers/admintools/AdminToolsBoard.tsx + components 内管理入口（未核）。

## 附表 F　未取数 / 桩清单（证据行）

- acg：renderers/acg/AcgPanel.tsx:148 {value || "未取数"}；:402「未取数：缺出生日期（fromDate）」；:519 ACG_POINT_SOURCE_NOTE。
- 管理：renderers/admintools/AdminToolsBoard.tsx:9「未移植的五个管理子面板（用户/书籍/日志/统计/深度学习）显式『未接入』」；:11 零伪造行声明。
- 西学面板：components/result/WesternTimeLordsPanel.tsx:176、WesternClassicalDegreesPanel.tsx:68、WesternSixTechniquesPanel.tsx:101「白名单缺口，未取数」——与 tauriBridge.ts:316-318 矛盾（§6.4）。
- 七政：renderers/qizheng/ 共 214 处（QiZhengMoiraPanel.tsx 85、QiZhengMoiraWheel.tsx 38、QiZhengStudio.tsx 32）；QiZhengMoiraPanel.tsx:647-650 注释「只回显 /charts/calculate 返回的真实字段」。
- 印占：renderers/vedic/VedicUnifiedPrashnaPanel.tsx 37 处。
- 择日/太乙/六爻：renderers/election/ElectionPanel.tsx 36、taiyi/TaiYiNativeBoard.tsx 29（显式拒绝伪回退）、liuyao 38、zeri 48。
- TODO/FIXME：全 renderers 仅 2 处（renderers/mundane/MundanePanel.tsx）——团队不用 TODO 标缺口，缺口均以「未取数」文案表达，故**文案密度可作为缺口的机器可读指标**（本审计即按此统计）。
