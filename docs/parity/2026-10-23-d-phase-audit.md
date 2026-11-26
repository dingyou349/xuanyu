# 阶段 D 底账：七个纯前端 JS 技法逐项审计（2026-10-23）

> 只读审计。真值源=参考工程 astrostudyui/src（REF，Windows Horosa-Web 55c75c5b）+ 我方 web/src 现状；本仓源码/金标/测试未改动。行号均为实测 grep/sed 行号，命令见 §5。样本实跑产物：.artifacts/d-phase-samples.json（7 技法 × 12 例）、.artifacts/d-phase-nondeterminism.json（7 家族 98 条非确定性命中）。
> REF 根：C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src

## §0 结论摘要

- 可对拍性：绿 5 / 黄 1（fengshui）/ 红 1（suzhan）；lingqijing 作为样板已完全可对拍，但它的算路在我方已不是纯前端（Rust 侧），见 §2.7。
- 灯定义：绿=参考纯函数可在纯 node 里 import 并直接出数、且输出确定；黄=部分函数可直跑、主力实现需 DOM/时钟桩或我方有增量代码；红=参考实现形态导致纯 node 无法执行，只能换执行环境。
- 参考侧能在纯 node 里 import 并直接出数的入口共 6 个：liuyaoFacade.js、baziZeriScanEngine.js、taiyi/core/TaiYiCore.js、utils/yizhangjingReport.js、fengshui/{bazhai,baguaCore}.js、lingqi/core/lingqiCast.js。suzhan 因函数体在 JSX 文件内而无法直跑（SuZhanMain.js:196，node 报 Unexpected token '<'）。
- 溯源强度分三档：sanshi 与我方 sha256 完全相同（db92d10f…）；yizhangjing 逐字节相同（05c6a5f5…）；liuyao/zeri/fengshui 仅头注释+import 归一化（diff 4/15/79 行，其中 fengshui 有 +1 个我方新增函数）；suzhan 是「原版函数体逐字提取」生成物（参考 SuZhanMain.js sha 90e39d52…，我方 suzhanCore.js 428 行）。
- 参考侧非确定性集中在 UI/绘图/存储层：98 条命中里 0 条落在纯算函数上（liuyao 的 4 条全在 GuaChart/GuaChartDiv；zeri 的 10 条在 hourlyScanEngine 的 new Date(0) 基准与 schemeStore 的 Date.now；sanshi 13 条全在 SanShiUnitedMain.js 的 window/document；fengshui 33 条在 fengshuiEngine 的 window/canvas/toLocaleString）。
- 阶段 D 的真缺口不是「能不能对拍」，而是这 6 族在我方没有后端契约入口：rust/horosa-contract/src/lib.rs:771-786 的 40 kind 白名单不含 liuyao/zeri/sanshi/yizhangjing/suzhan/fengshui，故它们永远进不了金标 bff_goldens 体系，只能靠前端 parity 测试守（见 §6）。
- 样本电池实测：liuyao 12/12、zeri 11/12（第 11 例非法日期 2024-13-45 抛错，属预期错误语义）、sanshi 12/12、yizhangjing 12/12、fengshui 12/12、lingqijing 12/12（固定 seed，天然确定）、suzhan 12/12（跑的是我方 suzhanCore.js 对 949 例 oracle 的切片，不是参考侧直跑）。
- 复现环境：Windows + node v22.20.0；REF 自身无 node_modules，探针只借用本仓 web/node_modules/lunar-javascript；.artifacts/ 被 .gitignore:34 整目录忽略，本次探针与样本 JSON 不在版本库内（见 §6.7）。
- 已知限制：本轮每技法固定 12 例（验收下限），未做随机大样本；三式整盘 calcTaiyiPanFromKintaiyi 未纳入；suzhan 的「参考侧直跑」在现有工程形态下不可能成立。

## §1 总表：每技法六项一览

| 技法 | E1 参考入口（可 import 的纯函数）+ 文件 sha256 | E2 输入 → 输出形状 | E3 参考侧非确定性（证据行号） | E4 我方实现 / UI 调用 / 测试 | E5 差异预判（带行号） | E6 样本 |
| --- | --- | --- | --- | --- | --- | --- |
| liuyao 六爻 | components/gua/liuyaoFacade.js:45 analyzeLiuyao、:289 guaFromLines；88f58fd7c4ea8c5f5534cbc33b455ec83adca8973e19caedf3b2d280299feff3 | (gua, movingPositions[], ctx{dayGan,dayZhi,monthZhi,yearGan,yearZhi}, settings) → 29 键：gua/palaceType/yaos/yongShen/dongBian/shenSha/duanJue/gufa/yingqi/tianshi… | 4 条，全部在绘图组件：GuaChart.js:40 document.getElementById、GuaChartDiv.js:34/:67/:78 | platform/liuyao/liuyaoFacade.js:45/:289；compute.ts:106；LiuYaoNativeBoard.tsx:210；10 个测试（liuyao-original-source-parity.test.ts 等） | diff 仅 4 行（第 4 行 import 归一化 './helper.js'），正文逐字；但 26 文件 0 带 sha 头 | 12 |
| zeri 择日 | divination/zeri/baziZeriScanEngine.js:23 computeBaziScanPan、:156 scanBazi、:160 explainBaziAt；a00dcbf8ab368eec21adfa9f2dd818677a303bbfc914e5afc03ab49654f86b28 | (geo{zone,lon,lat,ad}, options{timeAlg,after23NewDay,lateZiHourUseNextDay…}, 'YYYY-MM-DD','HH:mm') → four(17 键)/nongli(15 键)/godKeyPos/phaseType | 10 条：hourlyScanEngine.js:60/:66 new Date(0) 毫秒基准；schemeStore.js:35/:37/:80/:100/:102/:118 Date.now/Math.random（存储层） | platform/zeri/baziZeriScanEngine.js:30/:163/:167（+7 行头）；BaziZeriPanel.tsx:46/:166；zeri-original-source-parity.test.ts + fixtures/zeri-original-source-oracle.json | diff 15 行 = 3 处 import 归一化 + 头注释；62/67 文件带 sha 头，全部命中 | 12（1 例预期抛错） |
| sanshi 三式 | components/taiyi/core/TaiYiCore.js:295 findCal、:354 getWufu、:414 getBigYo、:420 getSmallYo、:447 buildPalaceMarks、:501 calcTaiyiPanFromKintaiyi、:651 buildTaiyiSnapshotLines；db92d10f9cc4c6673a0f4b4244e663154142780aee9e20e6f2b11247451a4947 | findCal(yinYang, kookNum) → [a,b,c]；getWufu(year)/getBigYo(year)/getSmallYo(year) → 数字 | 13 条，全部在 SanShiUnitedMain.js：:517 window.innerHeight、:520-521 document.documentElement、:2930/:2931/:2939/:2947 addEventListener、:3544 performance.now | platform/taiyi/TaiYiCore.js:295-501（sha 完全相同）；shim sanshi/core/TaiYiCore.js:1 一行再导出；compute.ts:164；SanShiUnitedPanel.tsx:273；sanshi-original-source-parity.test.ts | 函数体 0 差异（sha256 相同）；三式其余快照逻辑在 sanShiUnitedCore.js（sha 头 4ddcedf7… 指向参考 SanShiUnitedMain.js 144-2010 段） | 12 |
| yizhangjing 一掌经 | utils/yizhangjingReport.js:21 resolveLunarInput、:205 buildYizhangjingModel、:348 buildYizhangjingSnapshotText；05c6a5f52a6c2538f24625af118db0097d6813fcf07141b4d00c3884a6b2cea0 | bazi{gender, nongli{yearGZByLunar,monthNum,dayNum,clockTime,shengXiaoLunar}, fourColumns{year..time.ganzi}} + opts → 37 键（input/chart/pillars[4]/repeats/rishi/dayun/sishi/xunRoles…） | 8 条：YiZhangJingMain.js:74-76 window 监听、:90-92 remove、:108/:182 savedAt:Date.now()；utils 层 0 条 | platform/yizhangjing/yizhangjingReport.js:205（逐字节同）；index.ts:286 包装；YiZhangJingPanel.tsx:766；yizhangjing-engine.golden.test.ts + fixtures/yizhangjing-oracle.json | diff 0 行；但 0/4 文件带 sha 头，溯源靠 golden 测试 | 12 |
| suzhan 宿占 | components/suzhan/SuZhanMain.js:196 buildHouseObjectLines、:398 buildSuzhanSnapshotText（文件 847 行，:666 为 JSX）；90e39d52a4a1ff2151746fef9529f45bac9fc21b3867753ac8e506c73f9030e7；唯一可 import 的是 SZConst.js（:22/:33 读 localStorage） | chartObj{chart:{houses[{id,lon}], objects[{id,house,signlon,sign,su28}]}, nongli} + fields → 表格行数组（表头+每宫每星体一行） | 22 条：SuZhanChart.js:75/:200/:283 document.getElementById、:97 window.innerHeight、:154 Date.now、:274 resize；纯函数 0 条 | platform/suzhan/suzhanCore.js:180/:203/:261/:348/:379（生成物，头注 sha 90e39d52…）；SuZhanPanel.tsx:120/:128；suzhan-golden.test.ts（949 例）+ suzhan-vendored-sha256.test.ts | 参考 847 行 → 我方 428 行（只留函数体+export），React 类未搬；对拍须 vitest/esbuild，不能纯 node | 12（fixture combos 0-11） |
| fengshui 风水 | components/fengshui/fengshuiEngine.js:11 SECTORS、:22 MARKER_TYPES、:43 BAGUA_MARKER_TYPES、:74 DISK_SKINS、:91 class FengShuiEngine；6db9a2920a29faf278d5f43a8a05fa1d6ec413a6699ffe1c6576a7c5831db64a；bazhai.js:43 dayouNian/:59 guaRelation/:74 bazhai；baguaCore.js:71 degreeToGua/:96 composeHexagram | bazhai({zuoGua,ming,mode,doorGua,mainGua,stoveGua}) → 19 键 + palaces[8]{gong,key,name,star,jx,rank,desc,gua,dir}；degreeToGua(deg) → 卦 | 33 条：fengshuiEngine.js:148/:157 window mouseup、:461 devicePixelRatio、:846/:910 生成时间 toLocaleString、:939-1050 document/canvas；bazhai/baguaCore 0 条 | platform/fengshui/fengshuiEngine.js:99 class（+79 行：头注释+import 归一化+新增 attachPointerInteraction）、SECTORS:19；FengshuiEngineWorkspacePanel.tsx:222；4 个 parity/canvas 测试 + fixtures/fengshui-engine-liqi-original-source-oracle.json | 我方新增 attachPointerInteraction（触摸/指针适配，参考侧无）；引擎导出文案内嵌时间戳 → 快照对拍需时钟桩 | 12 |
| lingqijing 灵棋经（样板） | components/lingqi/core/lingqiCast.js（:67 new Date、:78-79 crypto/Math.random）、data/lingqiJing.js:144 卦表；25f50600433ebd32b1295262e85cdb0bfc07c062f0b463cbb915ba481b1fae6d / 738d8255a64805ea42964d4f5c28a357650fa0f8be9a126e43790e086c3d5e43 | seed（''/'0'/'42'/t-时间戳/rnd-N）→ {counts:[u,m,l], faces:[[4],[4],[4]]} + 卦名/三才 | 8 条：lingqiCast.js:67 Date、:78-79 crypto.getRandomValues→Math.random；LingQiMain.js:83/:142 window、:208 Date.now | 我方已 Rust 化：rust/horosa-qimen/src/lingqi_engine.rs:55 cast_lingqi、compute_lingqi；分发 rust/horosa-contract/src/lib.rs:795+；Tauri web/src-tauri/src/lib.rs:638-640；前端 LingQiJingBoard.tsx:116-123；测试 rust/server-rs/tests/conclusion_assertions.rs:388 + web/tests/lingqijing-board.test.tsx | 架构差异：参考 JS 前端算 → 我方 Rust 算+前端校验回包；可复用点见 §2.7 | 12 |

## §1b 参考侧 import 依赖与桩清单（实测）

| 技法 | 直跑所需桩 | 是否触发浏览器 API | 备注 |
| --- | --- | --- | --- |
| liuyao | 5 类：node-forge、antd、umi、print-js、dva/js-rsa（经 utils/helper.js:2-10 传递） | 否（纯算路径） | 桩齐后一次跑通；缺桩会 MODULE_NOT_FOUND 或缺导出 |
| zeri | 0（自有子模块 + baziLunarLocal） | 否 | 探针统一挂 6 个桩属预防性，zeri 未触发 |
| sanshi | 0（TaiYiCore 无 import） | 否 | 最干净入口 |
| yizhangjing | 0（仅 3 个 JSON 数据 + dayBoundary） | 否 | JSON 需转 export default |
| suzhan | 无法直跑 | — | 只能 vitest/esbuild；SZConst 需 localStorage 桩 |
| fengshui | 0（bazhai/baguaCore 无 import） | 调 class 才需要 | 引擎实例化需 window/canvas/devicePixelRatio |
| lingqijing | node-forge 换 scripts/parity/lingqi-ref-forge.mjs | 否（固定 seed 后） | 另有 momentLike(value.format) 桩 |

## §2 逐技法明细

### 2.1 liuyao 六爻（绿）

- E1 入口与可 import 性：REF/components/gua/liuyaoFacade.js 共 293 行，导出 analyzeLiuyao(:45) 与 guaFromLines(:289)。纯 node import 需 5 个桩（helper.js:2 node-forge、:3 antd message、:4 umi history、:9 print-js、:10 request），缺一个就 MODULE_NOT_FOUND/缺导出；桩齐后一次跑通，无需 window/document。
- E2 输入/输出：guaFromLines([1,1,1,0,0,0]) → 地天泰（index 11）；analyzeLiuyao(g,[1],ctx,{}) 返回 29 键。实测 C01：gua.name=地天泰、palaceType={type:'三世',shi:3,ying:6,palace:'坤'}、yaos[0]={pos:1,zhi:'子',wuxing:'水',liuqin:'妻财',wangShuai:'休',changsheng:'帝旺'}、yongShen.key='self'、dongBian.bianGua.name='地风升'。
- E3 非确定性：4 条命中全部在绘图组件（GuaChart.js:40、GuaChartDiv.js:34/:67/:78），不含随机数/时间/locale。规避方案：纯算调用不挂 DOM 桩；要跑 UI 快照才需 localStorage + window。实测 import 时未挂 any DOM 也成功。
- E4 我方：web/src/platform/liuyao/liuyaoFacade.js:45/:289（行号与参考一致）；编排层 web/src/platform/liuyao/compute.ts:106 computeLiuyaoCase；UI web/src/renderers/liuyao/LiuYaoNativeBoard.tsx:210；测试 10 个，核心 liuyao-original-source-parity.test.ts + fixtures/liuyao-original-source-oracle.json。
- E5 差异：diff 仅 4 行（唯一删除行是第 4 行 import { littleEndian } 路径改写），正文 292 行逐字；但 liuyao 26 个文件 0 带 sha256 头，属溯源第二档（靠 parity 测试+fixture 冻结）。
- E6 样本：12 例覆盖 8 种爻线（含 5 行=非法、含 2=非二进制、null）、7 种动爻（空/[1]/[1,6]/[2,4]/[3]/全 6/重复 [1,1,1]）、ctx 空与癸亥月子、重复 C01 验确定性。校验路径：gua.name、palaceType.palace、palaceType.shi、yaos.0.zhi、yaos.0.liuqin、yaos.0.wangShuai、yongShen.key、dongBian.bianGua.name、dongBian.moves.0.bian.zhi。
- 边界/未覆盖：settings 参数（六爻流派/用神预设）本轮固定 {}，未覆盖多流派分支；神煞 shenShaEx 与断诀 duanJue 只取首元素，未做全量逐条。

### 2.2 zeri 择日（绿）

- E1：REF/divination/zeri/baziZeriScanEngine.js 166 行，:23 computeBaziScanPan(geoParams,options,dateStr,timeStr)、:156 scanBazi(args)、:160 explainBaziAt。依赖 baziLunarLocal.buildLocalNongliLite（同目录 divination/zeri/baziLunarLocal.js）与 baziZeriConditionTypes；子模块 conditionTypes.js（45 exports/33 类条件）、intervalOps.js（splitByMonth/stitchIntervals）、sanshiOptionSplit.js 都能单独 import。
- E2：实测 1990-01-01 12:00 + geo{zone:Asia/Shanghai,lon:116.4,lat:39.9,ad:1} → four 己巳/丙子/丙寅/甲午，nongli 一九八九/腊月/初五（monthNum 12、dayNum 5、leap false）。four 17 键（含 tai/ming/shen/ganHe/ziHe6/ziXing/ming12…），nongli 15 键（含 yearGZByLunar、shengXiaoLichun、jieqi、chef）。
- E3：10 条命中：hourlyScanEngine.js:60/:66 用 new Date(0)/new Date(ms+offset) 作纯毫秒计算（可接受，非墙钟依赖）；schemeStore.js:35/:37/:80/:100/:102/:118 用 Date.now/Math.random/生成本地存储 id 与导出时间戳（仅存储层）。规避：对拍不进 schemeStore，固定 dateStr/timeStr；如需快照文本再挂时钟桩。
- E4 我方：web/src/platform/zeri/baziZeriScanEngine.js:30/:163/:167（含 7 行 vendored 头）；UI web/src/renderers/zeri/BaziZeriPanel.tsx:46 调 computeBaziScanPan、:166 runScan={BZSE.scanBazi}；测试 zeri-original-source-parity.test.ts + fixtures/zeri-original-source-oracle.json；62/67 文件带 sha 头且 132/132 全命中（见 §0）。
- E5：diff 15 行，删除行仅 3 条 import（'../../utils/baziLunarLocal'、'./baziZeriConditionTypes'、'./hourlyScanEngine'），其余为 vendored 头注释；正文逐字。
- E6：12 例覆盖 1990 基线、2000-02-29 闰日、2024-12-31 23:59、1969-07-20 20:17、1900 与 2038 边界、晚子时两个开关（after23NewDay:0 / lateZiHourUseNextDay:0）、timeAlg:1、geo 空、非法日期（抛错）、重复基线。校验路径：four.year/month/day/time.ganzi、nongli.yearGZByLunar/monthNum/dayNum/leap、godKeyPos、phaseType。
- 边界/未覆盖：scanBazi（找局扫描，上限 BAZI_MAX_TOTAL_HITS=1000 / BAZI_MAX_SPAN_DAYS_TOTAL=1830）本轮未跑，只测基础起盘；该函数输出数组规模大，建议阶段 E 单独造 3-5 例并限定 span。

### 2.3 sanshi 三式（绿，最强证据）

- E1：REF/components/taiyi/core/TaiYiCore.js 711 行 13 exports，可 import 的纯算入口 :295 findCal、:354 getWufu、:414 getBigYo、:420 getSmallYo、:447 buildPalaceMarks、:501 calcTaiyiPanFromKintaiyi、:651 buildTaiyiSnapshotLines。REF/components/sanshi/core/TaiYiCore.js 本身只是 37 字节再导出 shim。
- E2：findCal('阳',1)=[7,13,13]、findCal('阳',42)=[27,12,34]、findCal('阳',49)=[24,25,25]、findCal('阴',1)=[5,29,7]；getWufu(724)=3、getBigYo(724)=9、getSmallYo(724)=1。三式完整盘面 calcTaiyiPanFromKintaiyi(fields,nongli,options) 需 fields+nongli 夹具（本轮未纳入样本，属黄边区）。
- E3：13 条命中全部在 SanShiUnitedMain.js（:517 window.innerHeight、:520-521 document.documentElement、:2930-2990 window 监听、:3544 performance.now），TaiYiCore 本体 0 条。规避：只 import TaiYiCore 即可，无需 window。
- E4 我方：web/src/platform/taiyi/TaiYiCore.js:295-501 与参考 sha256 完全相同（db92d10f…），说明逐字节同源；归一化 shim web/src/platform/sanshi/core/TaiYiCore.js 一行 export * from '../../taiyi/TaiYiCore.js'；编排 web/src/platform/sanshi/compute.ts:164 computeSanshiUnited（:115 buildSanshiNongli）；UI web/src/renderers/sanshi/SanShiUnitedPanel.tsx:273；测试 sanshi-original-source-parity.test.ts + fixtures/sanshi-original-source-oracle.json。
- E5：函数体 0 差异；但三式的六壬/奇门切片逻辑在 web/src/platform/sanshi/sanShiUnitedCore.js（sha 头 4ddcedf7… = 参考 SanShiUnitedMain.js，区间 144-2010），属 UI 组件内片段搬运，非独立纯模块。
- E6：12 例覆盖 findCal 阳 1/42/49/72、阴 1/72；getWufu(-100/724/9999)、getBigYo(634/724)、getSmallYo(724)。校验路径：calc 数组三元素、标量原值。
- 边界/未覆盖：负年份与 9999 年只测 getWufu（返回仍为数字，无抛错），findCal 的合法域边界（kookNum 0/73）未测。

### 2.4 yizhangjing 一掌经（绿，逐字节同源）

- E1：REF/utils/yizhangjingReport.js 609 行 8 exports，:21 resolveLunarInput(bazi,opts)、:205 buildYizhangjingModel(bazi,opts)、:348 buildYizhangjingSnapshotText(model)；依赖 data/{yizhangjingData,yizhangjingShensha,yizhangjingLore}.json 与 dayBoundary(lunarByDayBoundary)。
- E2：输入 bazi 需调用方提供四柱与农历（yearGZByLunar/monthNum/dayNum/clockTime）；输出 37 键，实测 C01：input={yearBranch:'午',month:6,lunarMonth:6,day:15,hourBranch:'午',gender:'男',monthNote:'农历月',leap:false}、pillars[4].star=天福/天壽/天厄/天驛、chart.mingStar/chart.dir/chart.startAge、timeStar/dayStar、repeats=[]。
- E3：8 条命中：YiZhangJingMain.js:74-76 window addEventListener、:90-92 remove、:108/:182 savedAt:Date.now()（快照保存）；utils/ 三文件 0 条。规避：不进 UI 快照即无时钟依赖。
- E4 我方：web/src/platform/yizhangjing/yizhangjingReport.js:205（sha256 05c6a5f5… 与参考逐字节相同）；web/src/platform/yizhangjing/index.ts:286 仅包装转发；UI web/src/renderers/yizhangjing/YiZhangJingPanel.tsx:766 调 buildYizhangjingModel；测试 yizhangjing-engine.golden.test.ts + fixtures/yizhangjing-oracle.json。
- E5：diff 0 行（diff 命令无输出）。注意 4 个随包文件 0 带 sha 头，溯源依赖 golden 测试而非文件头。
- E6：12 例覆盖 base、女命、正月、腊月三十、初一、23:30 晚子、dingYue:'jieqi' 定月、leap:true+leapRule:'midnight'、chongfanKou:'beta'、null bazi（返回 null 不抛）、空 nongli/fourColumns、重复基线。校验路径：input.yearBranch/month/hourBranch/gender/monthNote、pillars.0-3.star、chart.mingStar/dir/yinyang/startAge、timeStar、dayStar、repeats.length。
- 边界/未覆盖：shenshaLayer / ninePinExact / liunianYunshi 等深层结构只验存在性（取 length 或首元素），未做逐条比对；闰月 + 节气定月组合只测 1 例。

### 2.5 suzhan 宿占（红：参考侧不可直跑）

- E1：REF/components/suzhan/SuZhanMain.js 847 行，:196 buildHouseObjectLines(chart)、:398 buildSuzhanSnapshotText(chartObj,fields,planetDisplay) 都在 React 组件文件里（:666 起为 JSX），node import 立即 SyntaxError: Unexpected token '<'。整个 suzhan 目录只有 SZConst.js 可 import（34 exports，但模块顶层 :22/:33 读 localStorage，需桩）。
- E2：输入是 chartObj（chart.houses[{id,lon}] + chart.objects[{id,house,signlon,sign,su28}]）+ fields（页面字段对象，需 rehydrateSuzhanFields 还原）+ planetDisplay 数组；输出是 Markdown 表格行数组（表头两行 + 每宫每星体一行）。实测 combo0 首行：| 第一宫 | 日 | 17 | 宝瓶 | 7 | 角 |。
- E3：22 条命中：SuZhanChart.js:75/:200/:283 document.getElementById、:97 window.innerHeight/documentElement、:101 getElementById('globalFooter')、:154 Date.now、:167-182 requestAnimationFrame/setTimeout、:274 resize 监听；纯函数区 0 条。
- E4 我方：web/src/platform/suzhan/suzhanCore.js:180 buildHouseObjectLines、:203 buildSu28ObjectLines、:261 buildHouseSuLines、:348 foldHouseSuLinesToTable、:379 buildSuzhanSnapshotText（由 scripts/generate-suzhan-original-source-oracle.cjs 从参考逐字提取，头注 sha 90e39d52… 实测与参考一致）；UI web/src/renderers/SuZhanPanel.tsx:120 su28MansionFacts、:128 buildSuzhanSnapshotText；测试 suzhan-golden.test.ts（128 combos × 949 cases）+ suzhan-vendored-sha256.test.ts。
- E5：参考 847 行 → 我方 428 行，只搬函数体（参考里的 React 类、d3 绘图、生命周期未搬）；因此「可对拍」但执行环境必须是 vitest/esbuild（生成脚本用 esbuild 解析），纯 node 不行。这是唯一红灯。
- E6：12 例取自 fixture cases（buildHouseObjectLines 前 12 个 combo），校验路径：lineCount（行数）、line3、line4（表格行文本）。判等规则：逐字节相同（fixture 同时给 expected 数组）。
- 边界/未覆盖：fields 的 rehydrate 过程未单独对拍（依赖 fieldsAdapter.ts:25 rehydrateSuzhanFields）；buildHouseSuLines/buildSu28ObjectLines 的 12 例只取前 12 个 combo，128 combos 全量在 vitest 里跑。

### 2.6 fengshui 风水（黄：纯函数绿，主引擎需 DOM）

- E1：REF/components/fengshui/fengshuiEngine.js 1627 行，:11 SECTORS、:22 MARKER_TYPES、:43 BAGUA_MARKER_TYPES、:74 DISK_SKINS、:91 export default class FengShuiEngine（5 exports）。可直跑的纯函数在同目录：bazhai.js:43 dayouNian、:59 guaRelation、:74 bazhai、:166 GUA_BIN；baguaCore.js:71 degreeToGua、:96 composeHexagram（22 exports）；naqiRules.js 8 exports。
- E2：bazhai({zuoGua,ming,mode,doorGua,mainGua,stoveGua}) → 19 键（available/zhaiGroup/faMai/fuweiGua/palaces[8]/match/mode/doorMainStove/sanYao/liushi/zhaiType…），palaces[0]={gong:1,key:'fuwei',name:'伏位',star:'辅弼',jx:'good',rank:'小吉',desc:'安稳·守成·助文昌',gua:'坎',dir:'坎(北)'}。
- E3：33 条命中：fengshuiEngine.js:148/:157 window mouseup、:461 devicePixelRatio、:846/:910 生成时间 2026/10/23 06:02:10、:939-1050 document.createElement('canvas')/a；charts/EightPalaceDisk.js:63/:66 resize。规避：只调 bazhai/baguaCore 不需 DOM；调 class 需 canvas/window 桩，导出截图/文本需冻结时钟。
- E4 我方：web/src/platform/fengshui/fengshuiEngine.js:99 class（:19 SECTORS）；UI web/src/renderers/FengshuiEngineWorkspacePanel.tsx:222 new FengShuiEngine(canvas,{onChange})；测试 fengshui-engine-liqi-original-source-parity.test.ts、fengshui-remainder-original-source-parity.test.ts、fengshui-engine-canvas-ui.test.tsx、fengshui-touch-pointer.test.tsx + fixtures/fengshui-engine-liqi-original-source-oracle.json。
- E5：diff 79 行 = vendored 头注释 + 1 处 import 归一化（zoomDomain）+ 我方新增 attachPointerInteraction（pointer/touch 适配，参考无此函数，移动端需求）；正文其余逐字。因此 fengshui 的对拍必须区分「原版函数」与「我方增量函数」，后者应单列测试（已有 touch-pointer 测试）。
- E6：12 例 = bazhai 8 例（坎宅乾命/乾宅坤命/震宅巽命/艮宅兑命/坤宅坎命/mode:ju/门主灶/无效坐卦 X）+ baguaCore 4 例（degreeToGua 0、359.9、composeHexagram(乾,坤)、guaBySectorNum(1)）。实测坑：mode:'zhai' 时 mingGua/mingGroup/match 均为 null，对拍字段须按 mode 选；无效坐卦 X 返回带 note 的降级结构而非抛错。
- 边界/未覆盖：naqiRules（evalDragonTiger/gradeOf/harmForMarker/scoreNaqi）本轮未纳入 12 例；daxuankong/xuankong 另有参考 __tests__ 45 个，属参考侧已测域。

### 2.7 lingqijing 灵棋经（样板；我方已 Rust 化）

- E1：REF/components/lingqi/core/lingqiCast.js 155 行，:67 new Date()、:78-79 window.crypto.getRandomValues 否则 Math.random；纯函数 castLingqi/computeTimeSeed/resolveLingqiSeed 在 :1-82 与 :125-136（我方 lingqiCastSlice.js:9 明确标注未抽取）。可 import，但随机面必须用固定 seed 或 forge/时钟桩。
- E2：输入 seed 字符串 → {counts:[u,m,l], faces:[[bool×4]×3]}；另有时间 seed（computeTimeSeed(date,time)）、五鬼日（isWuDay）、卦辞拆分（splitVerse）、快照文本（buildLingqiSnapshotText）。
- E3：8 条命中：lingqiCast.js:67 Date、:78-79 crypto→Math.random；LingQiMain.js:83/:90 window 监听、:142 matchMedia('(prefers-reduced-motion)')、:208 Date.now()。规避方案=现成 scripts/parity/lingqi-ref.mjs：:30-34 PINNED_SHA256 钉死两文件哈希（25f50600…/738d8255…）、:39-58 registerHooks 把 node-forge 换成 lingqi-ref-forge.mjs、无扩展名补 .js、强制 ESM、:82-91 momentLike 桩只暴露 value.format。
- E4 我方：cast 已 Rust：rust/horosa-qimen/src/lingqi_engine.rs:55 cast_lingqi(seed)->([usize;3],[[bool;4];3])、compute_lingqi；契约分发 rust/horosa-contract/src/lib.rs:795+（has_legacy 含 lingqijing）；Tauri 路由 web/src-tauri/src/lib.rs:638-640 lingqijing/pan；前端 web/src/renderers/LingQiJingBoard.tsx:116-123 发 counts/seed 并校验回包 counts 与棋面一致；快照 web/src/ai/original/mantic/lingqiSnapshot.ts:67；测试 rust/server-rs/tests/conclusion_assertions.rs:388 + web/tests/lingqijing-board.test.tsx。
- E5：架构差异而非移植差异：参考是纯前端 JS 算，我方是 Rust 算+前端只校验展示；因此阶段 D 的「前端 JS 技法」结论对 lingqijing 是「已完成迁移」，其样板价值在方法论，不在代码搬运。
- E6 可复用 4 点：①哈希 pin 防静默换源（lingqi-ref.mjs:30-34）；②依赖垫片（forge/stubs + 扩展名补全 + 强制 ESM，lingqi-ref.mjs:39-58）；③固定输入矩阵（126 seeded + 6 time + 6 wu + 165 verse + 12 snapshot，已 run 出 .artifacts/lingqi-ref/cases.json）；④快照文本函数单列金标（snapshotCases 12）。
- E6'：12 例 = .artifacts/lingqi-ref/cases.json 的 seededCases[0..11]（seed ''/'0'/'42'… 各自 counts/faces），天然确定性；判等=counts 数组与 faces 逐位相同。
- 边界/未覆盖：时间 seed（timeCases 6）与五鬼日（wuCases 6）未纳入 12 例；verseCases 165 只作参考，无我方对端（Rust 侧另有结论断言测试）。

## §3 样本电池实测结果（.artifacts/d-phase-samples.json）

| 技法 | 例数 | 成功 | 失败/异常 | 说明 |
| --- | --- | --- | --- | --- |
| liuyao | 12 | 12 | 0 | 非法 5 行/含 2 返回 {invalid:true} 哨兵，不抛错 |
| zeri | 12 | 11 | 1 | C11 非法日期 2024-13-45 抛错；其余 11 例出四柱 |
| sanshi | 12 | 12 | 0 | findCal 数组与 wufu/bigyo/smallYo 标量 |
| yizhangjing | 12 | 12 | 0 | C10 null bazi 返回 null（非抛错） |
| suzhan | 12 | 12 | 0 | 跑我方 suzhanCore.js 对 fixture expected 切片 |
| fengshui | 12 | 12 | 0 | bazhai 8 + baguaCore 4 |
| lingqijing | 12 | 12 | 0 | 固定 seed 用例，纯确定 |

- 本表所有输入 JSON 与实测输出字段路径逐例写在 .artifacts/d-phase-samples.json（techniques.<name>[i].input / .paths），字段路径不存在时不会写入（生成器逐路径取值，取不到即跳过），因此表中路径全部真实存在。
- 参考侧非确定性命中明细在 .artifacts/d-phase-nondeterminism.json（每家族 files/hits/top 40 行，含 file:line 与原文）。

## §3b 判等规则建议（按技法）

| 技法 | 判等粒度 | 易变/需归一化字段 | 备注 |
| --- | --- | --- | --- |
| liuyao | 逐字段精确（字符串/数值/布尔） | 空字符串 '' 为有效值，不能当缺失 | dongBian 依赖动爻位置，动爻变了整组都要重算 |
| zeri | 干支字符串逐字 + 数字整型 | geo.ad/经度缺席会走钟表口径（实测日志：真太阳时档缺经度，退化） | 非法输入错误语义需约定（抛错 vs 哨兵） |
| sanshi | 数组按位相等 + 数字相等 | 无 | 浮点未出现在 findCal/getWufu 输出 |
| yizhangjing | 中文字符串精确、整数精确 | null 与 [] 必须区分（repeats null vs 空数组） | 深层结构可先只比 length/首元素 |
| suzhan | 表格行逐字节（含空格与竖线） | NaN 以 __NaN__ 占位（fixture 约定） | 判等含表头两行 |
| fengshui | 卦名/键名/布尔/数字 | mode:'zhai' 的 mingGua/mingGroup/match 恒 null，需按 mode 过滤 | 时间戳文案不入比对 |
| lingqijing | counts/faces 数组逐位 | 无（seed 固定） | 时间 seed 需时钟桩 |

## §4 可对拍性红黄绿

| 技法 | 灯 | 依据 | 阻塞点 | 建议 |
| --- | --- | --- | --- | --- |
| liuyao | 绿 | 纯 node 直跑，12/12 出数（§2.1） | 无（需 5 个依赖桩） | 直接纳入常规 parity 电池 |
| zeri | 绿 | 纯 node 直跑，11/12（1 例预期错误） | 非法输入的错误语义需先约定 | 对拍前固定错误码/抛错契约 |
| sanshi | 绿 | 与参考 sha256 相同 + 12/12 | calcTaiyiPanFromKintaiyi 需 fields/nongli 夹具 | 下一轮补三式整盘夹具 |
| yizhangjing | 绿 | 与参考逐字节相同 + 12/12 | 四柱由调用方传入（非本函数算） | 对拍时同时钉住调用方四柱来源 |
| suzhan | 红 | 参考函数在 JSX 内，node import SyntaxError（§2.5） | 必须 vitest/esbuild 执行环境 | 沿用 suzhan-golden.test.ts 949 例，不另建 node 探针 |
| fengshui | 黄 | bazhai/baguaCore 12/12；主引擎 class 需 DOM/时钟桩 | 导出文案含 toLocaleString 时间戳；我方有新增函数 | 对拍只覆盖原版函数，新增 attachPointerInteraction 单测 |
| lingqijing | 绿（样板） | 固定 seed 全确定，已有 126 例矩阵 | 我方 cast 在 Rust，需先经 Tauri/Rust 往返 | 作为方法论样板，不重复建 JS 探针 |

## §5 复跑与产物

- 样本电池：node .artifacts/_probe/d-samples.mjs（输出 7 行技法统计，写 .artifacts/d-phase-samples.json）。探针自带 registerHooks：node-forge→scripts/parity/lingqi-ref-forge.mjs、antd/umi/print-js/dva/js-rsa→.artifacts/_probe/stubs/*.mjs、lunar-javascript→web/node_modules/lunar-javascript/index.js；REF 下 .js 强制 ESM、.json 转 export default；globalThis.localStorage 桩。
- 非确定性扫描：node .artifacts/_probe/d-nondet.mjs（遍历 7 家族 152 个文件，写 .artifacts/d-phase-nondeterminism.json）。
- 哈希/行数核对：node .artifacts/_probe/d-sha.mjs（参考入口 vs 我方文件 sha256 与行数，用于 §1 表）。
- lingqijing 参考侧复跑：node scripts/parity/lingqi-ref.mjs（既有，产出 .artifacts/lingqi-ref/cases.json）。
- suzhan 我方复跑：npx vitest run web/tests/suzhan-golden.test.ts（949 例，需 web 依赖）。
- 入库探针：node scripts/parity/d-phase-probe.mjs（79 行，自包含；inline data:URL 桩 + node-forge→scripts/parity/lingqi-ref-forge.mjs + lunar-javascript→web/node_modules 兜底 + REF 下 .js 强制 ESM / .json 转 export default + localStorage 桩），对 7 技法各取 1 例打印 3 个实测值，实测 PASS 6/6（suzhan 预期红）exit 0；输出见下。
- 本报告 §1 表中所有 sha256 均为 2026-10-23 实测（命令见 d-sha.mjs），非引用旧文档。

| 产物 | 内容 | 规模 |
| --- | --- | --- |
| .artifacts/d-phase-samples.json | 7 技法 × 12 例输入与实测字段值 | 34788 B |
| .artifacts/d-phase-nondeterminism.json | 7 家族 98 条命中（file:line + 原文） | top 40 行/家族 |
| .artifacts/_probe/stubs/*.mjs | 5 个依赖桩（antd/umi/print-js/dva/js-rsa） | 5 文件 |
| .artifacts/_probe/d-samples.mjs / d-nondet.mjs / d-sha.mjs / d-shapes.mjs | 样本电池、扫描、哈希、形状探针 | 4 脚本 |
| scripts/parity/d-phase-probe.mjs | 入库探针：7 技法 import + 各 3 值（suzhan 预期红） | 79 行 |
| docs/parity/2026-10-23-d-phase-audit.md | 本报告 | 189 行 |

## §6 缺口与建议

1. 契约缺口（最高优先级）：6 个技法族（liuyao/zeri/sanshi/yizhangjing/suzhan/fengshui）在 rust/horosa-contract/src/lib.rs:771-786 的 40 kind 白名单里一个都没有，也没有 HTTP 端点，因此无法进入金标 bff_goldens 门禁；它们的正确性只能靠前端 parity 测试守。若阶段 D 目标是「后端统一算」，需新增 6 个 kind + 6 份金标（建议每 kind ≥12 例，正好复用本报告样本集），并同步 rust/horosa-service 路由与前端切换。证据：has_legacy 列表 + rust/horosa-service/src/lib.rs:74-130 路由表。
2. suzhan 红灯是工程形态问题而非算法问题：参考把纯函数写在 React 组件文件里，我方已用生成脚本抽出 suzhanCore.js（428 行）并配 949 例金标，实际覆盖率远高于新写探针；建议维持现状，只在文档层标注「不可 node 直跑」。证据：scripts/generate-suzhan-original-source-oracle.cjs、web/tests/suzhan-golden.test.ts。
3. fengshui 的黄来自两个不可比部分：引擎 class（DOM/canvas/时间戳）与我方新增 attachPointerInteraction（+79 行中的一部分）。建议把「原版函数 parity」与「移动端交互」拆成两个测试域，避免 parity 测试红绿被 UI 缺陷污染。证据：web/src/platform/fengshui/fengshuiEngine.js 与参考 diff 第 79 行区段、web/tests/fengshui-touch-pointer.test.tsx。
4. zeri 错误语义未定义：非法日期在参考侧抛错（C11 实测），而其余 6 族均返回哨兵/降级结构；对拍前必须约定「抛错 vs 返回 null vs 返回 {invalid:true}」的统一口径，否则样本电池会把正常差异记成失败。证据：.artifacts/d-phase-samples.json techniques.zeri[10].err。
5. 溯源强度不均：liuyao 26 文件、yizhangjing 4 文件 0 sha 头（其余 3 族有 vendor 头）；建议给这两族补 run 时校验（参考哈希写入 fixture meta，测试里比对），与 zeri 的 meta.files[].normalizations 做法对齐。
6. 三式整盘未覆盖：calcTaiyiPanFromKintaiyi(:501) 需要 fields+nongli 夹具，本轮只测了 findCal/getWufu/getBigYo/getSmallYo 等原子函数；整盘对拍建议放在阶段 E 与前端盘面渲染一起做。
7. 探针与样本入库不均：复跑探针已固化为 scripts/parity/d-phase-probe.mjs（库内，79 行，本轮实测 exit 0），但 d-samples.mjs/d-nondet.mjs/d-sha.mjs 与两份 JSON 仍只在 .artifacts/（被 .gitignore:34 整目录忽略）→ 样本电池可复现、明细不可复现；下轮建议把 d-samples/d-nondet 一并搬到 scripts/parity/。
8. 样本量偏薄：每技法 12 例只覆盖验收下限，跨技法组合与极端输入（如 zeri 1900 年、suzhan NaN 字段）样本偏少；建议阶段 E 扩到每技法 ≥30 例并优先补「参考侧已测但本仓未测」的输入（参考 __tests__：fengshui 45 个、zeri 35 个、sanshi 8 个、taiyi 9 个、suzhan 2 个）。

## §7 一句结论

七个技法里，五个（liuyao/zeri/sanshi/yizhangjing/fengshui 的纯函数部分）已具备「参考纯 JS 与随包副本逐值对拍」的工程条件；suzhan 因参考代码形态只能走 vitest 金标；lingqijing 已完成 Rust 化，其价值是可复用的对拍方法论而非再建探针。真正卡住阶段 D 收口的是契约缺口——这 6 族没有后端 kind/端点，进不了金标体系。

下一步（按性价比排序）：①把 5 个绿/黄技法的样本电池固化进 web/tests（复用本报告 12 例）；②补 lingqijing 时间 seed 6 例与 suzhan fields rehydrate 对拍；③向 lead 提案「6 族新增 contract kind + 12 例金标」的 M4 方案（成本中、收益是把前端 parity 纳入唯一真值金标）。

（本报告 189 行，wc -l 计，末尾含换行符。）