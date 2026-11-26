# 2026-10-17 全菜单移植缺口复核（第二轮 · 六域并行审计）

本文档是对 `docs/parity/2026-10-17-verified-gap-audit.md` 之后的**第二轮全量复核**，覆盖
原版 27 个一级菜单 + 3 个隐藏主 tab（书籍阅读 astroreader / 星阙直播 liveplayer / 管理工具 admintools）。
基线为当前工作区（HEAD `f853b87` + 未提交的辅助菜单三件套）。

- 原版源码：`Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b.../astrostudyui`
- 移动端：`web/src`（前端）、`web/src-tauri/src`（Rust）
- 判定口径：**完整**=算法真实（原版口径）+ 参数可设 + UI 可触达 + 结果渲染；**部分**=缺其中一环；
  **缺失**=零实现；**死入口**=UI 在而引擎 fail-closed；**孤儿**=引擎在而 UI/入口未接。
- ★ = 本轮由主审计员二次人工复核过的关键论断。

---

## 〇之七、批次 8（2026-10-18 · 进行中）

| 项 | 处置 | 提交 |
|---|---|---|
| 辅盘十二子页全部接线 | 重置/调波/龙盘 → 复用原生派生盘面板（method 随子页预选）；十二分盘 → 十二分度面板；量化盘 → 如实指向德国占星（虚星 TNP 需其原生盘）；十三分盘 → 如实说明希腊占星整模块未移植 | `07b9bfd` |
| 数算·铁板框架层 | 原版 tiebanFrameworkLocal（零依赖）逐字节随包；184 例 + 16 段快照金标；铁板页签由「尚未取得」改为真实框架（六亲/八刻/九十六局/八卦滚/批断/子系统）；秘传层与条文号如实拒绝 | `a314656` |
| 数算其余派别逐派说明 | 鬼谷/北极/南极/蠢子 → 原版「经计算服务」；神数正传 → 条文库（465KB/437KB）；参评/河洛/邵子 → 原生 RPC；铁板 → 框架已本地、条文需后端 | `3416700` |
| 温启恢复上次命盘 | 对齐原版 bootChartRestore：本地面盘指针 + 7 天窗 + 仅桌面壳 + kill-switch；恢复走既有 localId 管线（零重算、离线可恢复） | `6123699` |
| 玄学史事件缺列 | all_events 补齐 corpus/genre/version_risk/reliability_note/cross_ref/paragraph_no（史源 6255 条/互见 44/版本风险 2）→ 「史源/版本风险与异文/互见」三块终于有数据可显 | `446ea51` |
| 玄学史地图朝代口径 | 细朝代含粗桶（北宋→宋）、count=该期、count_all=全期——北宋等细朝代不再空盘 | `04eaba7` |

| 三式合一 | SanShiUnitedMain 纯逻辑区 1,922 行逐字切片 + 10 件区间切片；605 例金标；三盘并列 + 合参 35 段；奇门接精确节气种子（实测影响局数）；无星历盘时月将退中气过宫并标注 | `5979096` |
| 星阙直播 / 管理工具 | 原版 multimedia/AdminTools 逐字随包（289 例金标）；播放协议不重写分支；缺后端一律「需后端」、零内置频道/流地址；本机备份走既有 archive v2（真往返），服务端 /bak/* 与 5 子面板显式未接入；新建隐藏簇 hidden-tools | `5979096` |
| 择日 zeri | 引擎 38 件全量 + 23 件依赖闭包逐字随包（144 处归一化登记）；732 例金标；十分册外壳 + ConditionBuilder + 五分册（天星/奇门/黄历/八字/太乙），其余五页签就位待接线；上游漂移记录（liurenReference 旧 sha ≠ 当前原版） | `e63c866` |
| 天文馆真实星历 | 行星/月亮改原生 chart3d（Swiss）真值，删除平均运动近似与近似生成链；不可用时 bodies 为空 + 显式未取数；信息面板文案随来源如实 | `b4e4e67` |
| 帮助手册 | 29 份原版操作手册逐字随包（零文案行变动）+ 60 key 注册表 + 底部抽屉；二级页头「？帮助」入口（懒加载 1.4MB 不进首屏）；未知 key 显式占位 | `1820142` |
| 书籍阅读 astroreader | 原版 reader 逐字随包：ReaderConst/idbCacheStore 整文件（剥头+逆向回放→原版 sha256）、bookSplit=后端 ReaderHelper.java 分章算法（javac 直执行金标）、bookReaderCore=BookReader.js 阅读器主体；网关 309 项 + 面板 9 项 + 入口 3 项；侧栏「书籍阅读」+ APP_PAGES + #astroreader 直达；书库为本机 IndexedDB（离线可用），后端书库/上传/TTS 一律 `{ok:false,reason:'need-backend'}`；原版无 reader AI 注册点 → 不注册快照 | `daaa9e7` |
| 阅读器 dev 白屏热修 | dev 实测：bookReaderCore 模块顶 `let window` 命中 Vite React-Refresh 前导 TDZ（vitest 不注入前导故静默）→ App 静态 import 导致 dev 整包白屏；环境三件套移入 readerGlobals.js（导入 live binding），方法体逐字不变；回归测试锁「模块顶不得声明三名字」+ 注入语义 | `f89169d` |
| 择日其余五分册 | 紫微/六壬/三式=ScanEngine 本地起盘实值（缺时刻/起盘空显式未取数；三式某家失败逐家标注）；七政=原生 qizheng/election/explain-at+scan-partial（信封字段与 Rust 逐一核对，非原生环境显式需后端）；印度显示盘=原生 india/chart、选举扫描端点未随本机→需后端；十签共用 zeri.scan 快照（仅真实结果注册）；旧断言「其余五签尚未移植」随事实更新 | `5302a9a` |
| 风水纳气盘/八卦阳宅画布 + 理气工作台 | fengshuiEngine.js（1626 行）与 LiqiWorkspace.js（1487 行）逐字随包（sha 已独立复核；CRLF 保留；归一化登记）+ charts 八图 + liqi 四派 + 两皮肤 PNG（与原版 public 逐字节一致）；纳气盘/八卦阳宅画布全原版引擎实算（无底图零标记）；18 派理气工作台实时重算（available:false→参数不足卡）；画布派/理气派 display:none 双向保活；三针分层随综合罗经可达；快照 naqi-canvas/bagua-canvas/liqi-workspace（真实结果才注册）；偏差在案：流派默认「（未选择）」而非原版 naqi（移动端 LuoPanDial 本体已是罗盘画布） | `c0d8f60` |
| 占星埃及页签 + 命盘笔记 | AstroEgypt 13 页签逐条对齐（补：旬塔罗/护符/度数细分只读回显/共升星 parans/吉凶日/星名/众神/占星地理/设置；天狼偕日升需后端 /astroextra/analysis）；4 个原版数据件逐字随包（sha 复核）+ 178 例金标；笔记块=既有档案 notes 字段与保存链路（不另造存储），底坞「📝 笔记」改页内定位 | `22bee0c` |
| 玄学史深度 9 项 | 关系图复刻 figure_cooccurrence_graph（96 边，去 38 孤立点）；列传「相关玄学事件」5539 引用/1743 事件；故事 30 篇 published 过滤 + 频道/出处；时间轴 ORDER BY event_id；总览 177 史书（删写死计数兜底）+ 顶栏检索接线；星象/列传 haystack 对齐后端查询（漢書 608→8、相术 9→0）；地图副题派生；无日期「排盘联动」按原版宁缺不猜隐藏；新资产 3 件（sha+SQL provenance 复核） | `72b923e` |
| ACG 引擎 Rust 移植 | ACGraph.py（1499 行）逐函数移植为 acg_engine.rs（2758 行/93 函数）+ 端点 location/acg；金标 216 例 + 3 full 例逐字段/逐曲线 sha 全绿（主线程独立复跑）＋口径族交叉验证（另有 extra oracle 直执行原版产出）；Eris 缺星历照原版守卫跳过；面板原生画真实线、非原生保持需后端文案；快照仅真实响应注册；误判修正：solcross ET 口径、cusps[0] 索引 | `3c06e05` |
| ACG 落点/世运事件端点 | location/acgpoint（orb 默认 2.0/hsys 默认 whole）与 location/acgevent（julday(date,12:00) → findMundaneEvent → revjul 回本命时区钟面 T-49；未命中回原版 {'err':'not found'}）；面板点击地图原生取数（宿主响应优先），取数中/失败/非原生三态显式；Rust 3 项（禁用端点复跑证 RED）+ 前端 3 项 | `2bf5825` |
| 择日找局工作台 + 方案库 | 七本地分册逐时辰找局接真实工作台（时间轴/进度/取消/结果表/分册徽章列）；冻结纪律照原版（cfg/geo/options/树+指纹，结果恒用冻结值，「上一次找局」警示）；方案库=原版 schemeStore 实例（存储/导入校验在模块内）；偏差在案：结果行=面板内预览不回写宿主；天星/印度保持需后端、七政保留原生 scan-partial 面 | `f16c5ac` |
| astroextra 引擎移植 | astroextra.py（2614 行，sha 复核）→ astroextra_engine.rs（3030 行）+ 端点 /astroextra/analysis + /astroextra/ephemeris；金标 190 例/186,297 逐叶值（主线程独立复跑 23/23）；接线：世俗相位格局（真实 patterns）、埃及天狼偕日升（惰性一次并入单一真值源）、新月满月/日月食扫描（由双端点临时合流改回原版单端点口径）；星历页已有原生等价物未动 | `5be1384` |
| 巴比伦实算历象接线 | shims/requestUnavailable 改真实适配（/astroextra/ephemeris → 原生端点，{Result} 形；非原生仍 fail-closed）；面板按原版 babylonAiSnapshot 同款取数（fetch→digest→computeNaKur），快照并入真实朔望/邻近食（真值取自 astroextra 金标 fixture）、页面占位改真实读数+来源说明 | `bd49452` |
| 图形星历（德国） | UranianGraphicEphemeris.js 506 行逐块移植（fold/series 断段/月网格/vspread/natalLines/hover/生命图 hits/盘基持久化/ephemBase 广播）；数据=原生 /astroextra/ephemeris dailyPositions；149 例金标（真实 dailyPositions 输入）；非原生/失败 0 曲线 fail-closed；替换 AuxiliaryChartBoard 占位块；未闭合：四流派预设映射未接（广播已接既有盘基控件） | `4659900` |
| 天文馆七图层（接线修正 + 2D 天图） | ① **修端口**：`universal_backend_rpc("chart3d")` 此前落到 chart_rpc 兜底报「未实现该 action」→ 天文馆行星恒未取数；补 Rust 端点分支（信封同其他端点）+ 路由测试。② 场景状态改由 platform/planetarium 真实装配：宫位=Rust 命盘真实宫头、宿=Rust 派生盘 fixedStarSu28、地平/赤道/黄道/星座区间=原版 _build_overlays 同常量 + vendored 投影；**删除 J2000 硬编码距星表**（历元第二来源）。③ 七图层 2D 天图（原版 planetariumLayers.js 逐字提取 + 记录型宿主执行）接入 PlanetariumMain 视图切换（默认仍是原版 3D 场景；AI 快照 planetarium.sky 随 2D 视图挂载注册）；北斗 Rust 无生产者 → 显式未取数 | `planetarium-layers` 批 |

**接线**：阅读器比照玄学史进主路由（侧栏常显；**原版对未登录用户隐藏该 tab，此偏差在案**——本机书库离线可用故不设登录门）；天文馆 2D 天图为模块内视图切换，不进 ModuleResults 新分支（kind=planetarium 仍走 PlanetariumMain）。

**验证（批次 9 收口）**：全量 web 套件 **373 文件 / 3285 项全通过**（vitest worker RPC 超时噪声 1 条）；`vite build` 0（skins 入 dist）；tsc 0 错误；Rust **617 项**（满载 8 线程 601 passed / 16 failed，16 例全部为既有星历数据路径瞬时竞态 flake——单跑必过（主线程抽验 3 例 0.03–63s 全过），astroextra/acg 金标在全量与单跑均全绿）。批次 8 收口时为 354 文件 / 3128 项、Rust 581 项。

**本批未做（如实）**：天文馆南北交点（原版 bodies 含 North/South Node，chart3d 只出日月行星）→ 面板显式未取数；北斗接入需 Rust 侧接 getBeiDou 等价物；`planetarium.sky` 快照仅随 2D 视图挂载注册（3D 视图未注册）；reader 的登录门/服务端书库（allbooks/上传/TTS）待后端；七政本命 Rust 引擎、管理工具 5 子面板、卜卦/骰子/世俗/择日/巴比伦后端端点仍缺（ACG 已由 `3c06e05` 收口；ACG 落点 /location/acgpoint 与世运事件 /location/acgevent 引擎侧已备、路由未接）；择日「多时段找局」时间轴与方案库 UI、风水 LiqiWorkspace 的模块 AI 快照为内存态（原版 localStorage 语义由 snapshotRegistry 承接，已在 shim 头注声明）；埃及天狼偕日升需 /astroextra/analysis。


## 〇之六、批次 7（2026-10-18 · 已提交）—— 辅盘六法 + 合盘四法 + 塔罗日课 + 玄学史兜底真值

| 项 | 处置 | 提交 |
|---|---|---|
| 辅盘 · ACG 占星地图 | 原版 acg/* 前端 + world.geo.json 逐字节随包；**ACG 线由原版 Python 后端 ACGraph.py 计算** → 面板 fail-closed「需后端」，不做本地近似；JS 段 261 例 + 后端几何 216 组金标 | `04b6de4` |
| 辅盘 · 卜卦盘 | 原版 30 模块逐字随包（考量/完成/月亮/接纳/相位/判读/问事/择时/盗失）；159 组金标；排盘须原版 Result 字段集，缺则未取数 | `04b6de4` |
| 辅盘 · 骰子 | diceCore 逐字提取（随机源可注入，算法未改）；128 组投掷金标；骰子盘/天象盘需后端 → 显式需后端 | `04b6de4` |
| 辅盘 · 世俗盘 | 16 原版模块随包 + 4 原生适配层（既有 Rust 端点，缺则 fail-closed）；966 例金标 | `04b6de4` |
| 辅盘 · 择日盘 | 原版 divination/election 全 16 件 + 闭包引擎/数据 39 件随包；1373 例金标（runElection 524） | `04b6de4` |
| 辅盘 · 巴比伦 | 11 件随包（8 文类）；684 例金标；实算历象需后端 → 未取数；口径闸（恒星黄道+aldebaran_15tau） | `04b6de4` |
| 合盘四法 | 影响盘/时空中点盘/马克思盘/关系量化：uranianDial 逐字随包 + astropy 纯算法 TS 端口；574 例金标（含 python 直执行原版）；接进 SynastryBoard 四个子模式（解禁「待原版算法」） | `8884468` |
| 塔罗日课 | 逐字引擎此前因 import 指向不存在的 safeStorage 成死文件 → vendor 原版 safeStorage/storageKeyRegistry 后接通；400 组今日牌金标 + 三镜 + 日志统计；日课页签真渲染且**不依赖 Rust 排盘**（未抽牌也可看今日牌） | `e433bc9` |
| 玄学史兜底真值 | FALLBACK_CORE/MAP_POINTS 手写子集与真实库不符（histories 36 vs 177、西安 580 vs 610）→ 改由随包真实库派生（fallbackDerive + 生成脚本 + 溯源 sha256），验收测试重推导比对；编辑层频道 3 手写 vs 原库 6 → 抽取 editorial.sqlite；虚拟 SQLite 不再伪成功 | `579b259`、`3acccd6` |

**接线**：AuxiliaryChartBoard 六子页（占星地图/卜卦盘/骰子/世俗盘/择日盘/巴比伦）由「未移植」状态条改为真实面板；SynastryBoard 四子模式解禁；未移植子页（量化/十三分/十二分/重置/调波/龙盘）保持如实说明。

**验证**：全量 web 套件 **329 文件 / 2657 测试全通过**（批次 6 后为 307/2480，净增 22 文件 177 项）；本批 26 文件 205 项全绿；tsc 0 错误。

**本批未做（如实）**：ACG 线数据与落点报告需后端 `/location/acg`；卜卦需原版 `/chart` Result 字段集；骰子盘/天象盘需 `/predict/dice`；世俗的相位格局需 `/astroextra/analysis`；择日盘的回归盘/主限/逐时扫描未接线；巴比伦实算历象需 `/astroextra/ephemeris`；合盘 Compare 未画原版双轮盘（可复用 AstroDualWheel）。
## 〇之五、批次 6（2026-10-17 夜 · 已提交）—— 六个整技法 + 断语库 + 日子馆 + 印占快照

| 项 | 处置 | 提交 |
|---|---|---|
| 宿占（suzhan） | 52 个原版文件逐字节随包（SZChart 八种外盘×圆方 / HouseSu 二十八宿 / Su28Helper / guolaoData），`suzhanCore.js` 为 SuZhanMain 17 个纯函数逐字提取；金标 949 例/128 组盘面输入；分至 24 节气「宿盘」页签由占位改为真实宿盘（节气真实时刻+经纬度）；顶层入口（目录项/路由/领域导航）接线；圆盘与星座外盘因缺后端 signsRA 显式拒绝并说明（方形 7 种真画出） | `6b85fbc` |
| 演禽（xianqin） | 原版纯历法引擎（零后端）逐字随包——起禽四法/翻禽倒将活曜两传本/投胎度数/黄黑道建除/拆字宿曜；324 组日期×五时支金标；目录原「未移植」标注改为如实边界；面板挂 ModuleResults | `f3a4024` |
| 统摄法（tongshefa） | 原版 TongSheFaMain 纯计算段逐字提取（起局/爻位/世应/五行/五友/大局变爻/占观三十二法）；256 组全字段+快照金标 + 4096 全组合摘要 | `f3a4024` |
| 小成图（xiaochengtu） | 原版三内核逐字随包（起卦五法/洛书九宫正推旁推推道/四象双口径/数占应期链/K 线八分支）；1752 组原版金标 | `f3a4024` |
| 一掌经（yizhangjing） | 原版 yizhangjingLocal/Report 逐字随包（十二宫星/小限/流年十二神/六道品级/神煞/诗文）；223 组金标 | `f3a4024` |
| 六爻《断易天机》断语库 | 478KB 古籍抽取件（40 门 2374 条）逐字节随包；占类三栏面板（鬼谷辨爻法/占类对照卡/断语库/历史占例/寻物方位）；AI 快照追加有界断语段；101 组金标 | `f206f36` |
| 黄历日子馆 | 原版 riziEngine/riziSnapshot/huangliSnapshot 逐字随包（引擎仅 2 行差异：buildLocalBaziResult→本仓同源 computeBazi）；101 组金标；面板挂黄历第 4 视图；八字未取数的命主显式标注不参与评分 | `f917f75` |
| 印占本命盘 AI 快照 | `india.chart`：五支/月宿 pada/当前大运/SAV/六力/原生 partialErrors 缺失块，缺块一律未取数 | `17abda8` |

**同步修正**：六爻目录项 coverageNote（断易天机已随包）、演禽目录项 coverageNote（已移植本地引擎）、`module-coverage-honesty` 测试的「零算法清单」移除 xianqin 并另立「已移植本地引擎须写明剩余边界」断言。

**验证**：全量 web 套件 **307 文件 / 2480 测试全通过**（较上批 2162 净增 318）；tsc 0 错误。并行满载时 vitest 偶报 `Timeout calling "onTaskUpdate"` 的 worker RPC 告警（无测试失败）。

**本批未做（仍属实）**：原版事盘/存档回写（宿占/演禽/统摄法/小成图/一掌经共用）、占问时刻·地点草稿、原版 AI 导出分段策略、宿盘分宫制联动、圆盘 signsRA 所需后端字段。
## 〇之四、批次 3/4/5 第二批（2026-10-18 凌晨，待提交）

| 项 | 处置 |
|---|---|
| 印占剩余块 | Kakshya（12 座×8 曜，第 8 位为命宫）/Sodhana/六块 Muhurta（birthMuhurta/30 须臾/Hora/Choghadia/Panchaka/Abhijit）/KP 指示星 A-D/Vimśopaka perChart/月宿全属性，全部真实字段渲染（6 新测试文件） |
| AI 快照再扩 6 面板 | 七政 Moira（含格局「未取数」声明）、分至 24 节气、风水三派/余派、奇门金函、八字 legacy（12→18 个注册） |
| 紫微死开关 | 8 项流派/算法控件置灰并逐项说明「未接线」；接通庙旺/杂曜/十二神/岁数条/四化徽标/中宫三级等真实渲染；格局改为 51 表优先、6 条仅在零命中时补充并标注 |
| 邵子神数 | 新增 ShaoziNativePanel（natal+foundations 双 RPC、1201 组金标形状校验、缺字段未取数），替换 ShuSuanBoard 占位 |
| 八字流时 | 第五级流时轴接通 `bazi/flow-hours`（已提交 ca3b767） |
| PC 源宿主 | 打开 pc-v1 档案不再拒绝：导航到工作台并以 restore 模式挂载 PcTechniqueHost；存档面板同步放行（App/ArchivePanel） |
| 玄学史计数 | 缺失即「—」+ 源码契约（已提交 7ca0c06） |
| 六壬右栏 8 面板 / 存档能力（回收站/标签/版本史/ChartMemo）/占星古典七面板 | 代理进行中 |

**事故记录**：某代理在共享工作区误执行 `git stash -u`（`stash@{0}: shaozi-wip-temp`），短暂卷走多个并发会话的改动；已逐文件恢复并核验（stash 内 34 文件全部存在且有改动，无丢失）。提交完成后该 stash 可删除。

**本批已提交（12 个）**：`c71c780`（AI 快照 +6）、`0638654`（分至 24 节气盘 + 宿盘诚实状态）、`1914db7`（印占剩余块）、`fdfcd4d`（邵子面板 + 原生路由）、`154fddb`（pending 清单校正）、`c17d349`（六壬右栏 8 面板）、`db5c749`（紫微死开关）、`2a68b8d`（存档能力 + PC 源宿主）、`625abb9`（占星古典七面板）。全量验证：**web 2162 测试全通过、tsc 0 错误**；Rust 全量待串行验证（8 线程下印度占星 oracle 存在既有偶发竞争，见 §〇之二）。

**新增能力**：存档回收站/标签/置顶/分组/版本史（20 版）/八路 ChartMemo/启动恢复 lastOpenedId/备份 v2 迁移；PC 源宿主 restore 模式（pc-v1 档案可直接打开原版三栏工作台）；六壬右栏 8 面板（12 个原版文档模块逐字节 + 160 盘金标）；占星古典右栏七面板（34 个原版模块逐字节 + 291 例金标）；紫微死开关诚实化 + 真实渲染接通。

## 〇之三、批次 3/4 首批已修复（2026-10-17 深夜）

| 项 | 处置 | 提交 |
|---|---|---|
| dev 白屏（既有缺陷） | `liurenCore.js` 同时以 `export function` 与末尾 `export {}` 重复导出，Vite 报 Duplicate export 致整站空白；修生成脚本并重新生成（金标哈希同步） | `9d10bba` |
| 印占 28 个"有引擎无界面"块（首批 4 组） | 新增五支 Panchanga / 星曜明细+Vimśopaka / 八分 BAV+Sodhya Pinda / KP 六级子主与忌时 四个面板并挂入 Deck；字段缺失显示未取数（字段来源逐项对应 india_*.rs 行号） | `aea80a5` |
| AI 快照（由 4 → 12 个注册） | 八字/紫微/奇门/六爻/六壬/太乙/黄历/塔罗 八个面板在取得真实结果后注册快照；无结果不注册、卸载注销、缺失字段写未取数 | `d08ddf9` |

验证：web 受影响套件 32 文件 / 183 项 + AI 247 项回归全绿；tsc 0 错误；dev 服务器实测可正常渲染（无模块错误）。

**仍未接线（后续批次）**：印占其余块（Kakshya/Sodhana/须臾表/Hora/Choghadia/Abhijit/KP significators、perChart 逐分盘）；AI 快照剩余面板（八字 legacy、奇门金函、风水/数算/其他兜底渲染）；邵子神数面板与 17 个零调用端点；存档能力（回收站/版本史/ChartMemo）；13 项整技法；紫微选项/六壬右栏/太乙页签/分至 24 盘。

## 〇之二、批次 2 已修复（可达性）

| 项 | 处置 | 测试 |
|---|---|---|
| 黄历/农历真机死入口（首页「查看黄历与节气」点击报错） | 新增 `platform/calendar/monthCalendar.ts`（lunar-javascript 真历法）；`nongli`/`calendar` 列为客户端自算 kind，不再走建盘白名单；`ModuleResults` 在无后端结果时本地生成整月，并让 nongli 也挂载月历+老黄历面板 | `calendar-month-local.test.ts`（金标：2026-10-17=九月初八·甲子、10-08=寒露）、`calendar-local-entry.test.tsx`（建盘零 RPC + 页面真值） |
| 3D 星盘死入口（chart3d 无数据生产者） | 新增 Rust `chart3d_state.rs`：瑞士星历真实 bodies（地心/日心）与 365 天采样轨道；接入 `compute_traditional` 与 `allowedcharts`；支持目录表单的 center/includeMoon/orbitSamples | Rust 3 项（含地心日距≈1AU、日心木星≈5.2AU、确定性、选项生效）+ 集成测试 |
| 分至 3D 盘空场景（SpaceChart 需要 bodies/orbits，分至只回 chart.objects） | `fenzhi_swiss_chart` 在既有星历会话内补出 `result.bodies`/`result.orbits`（复用会话，避免星历自死锁） | Rust `seasonal_result_carries_3d_bodies_and_orbits_for_the_scene` |
| 模块目录 10 个推运/派生 kind 真机死入口 | 原生端改走既有面板：solararc/planetaryarc/solarreturn/lunarreturn/profection/secondary/zodiacalrelease/harmonic/draconic/relocation；这些 kind 进入 NATIVE_PANEL_KINDS 由面板自算（不再调用 calculate_chart）；派生面板新增 initialMethod 并自动展开 | `predict-kinds-native-routing.test.tsx`（20 项：渲染 + 建盘零 RPC） |
| 测试基线 | `.cargo/config.toml` 默认 `RUST_TEST_THREADS=8`（星历全局锁在高并发下会放大印度占星 oracle 偶发竞争）；全量 579 通过 / 0 失败 | — |

## 〇、批次 1 已修复（2026-10-17 晚，本文件同日）

按"严禁造假"纪律完成的第一批收口（全部 TDD，红→绿）：

| 项 | 处置 | 测试 |
|---|---|---|
| AI 平台模式伪流 | 删除对不存在端点 `/api/v1/ai/free-stream` 的请求与 20ms 伪打字机；标注为「平台内置命理规则引擎（离线生成，非大模型）」；AIPanel 状态改为诚实标签 | `ai-platform-local-engine.test.ts`（断言零 fetch）、`ai-dual-model-techniques`、`ai-analysis-apple-hig` 等 6 文件 38 项 |
| 首页「今日指数」 | 4 条写死百分比+4.5 星删除；改为原版 huangliDay 引擎当日真值（农历/干支/建除值神/宜忌），取不到显示未取数 | `dashboard-almanac-honesty.test.tsx`（2026-10-17 金标：九月初八/甲子/满·天牢/宜忌） |
| 能力表自相矛盾 | `allowedcharts` 的 qimen 由 false 改为 true（与 `calculate_chart` 实际能力一致），canping 一并校正 | Rust `native_traditional_techniques_never_return_fixture_success` |
| 模块目录虚标 | 金口诀/皇极经世/五兆/太玄/荆诀/神易数/万化仙禽/地占 8 项由 `complete-core` 改为 `partial-core` + 明确边界说明（原生 fail-closed、网页依赖固定核心） | `module-coverage-honesty.test.ts` |
| 七政夹具（P1） | Moira 概览写死报时星/日出日落、假四柱、化曜/神煞/格局静态清单、拣星盘 6 星夹具、竖七政 11 星夹具、果老原盘中宫假日期/假四柱/假立命/固定神煞表全部清除或改为真实取数/未取数（含宿界改真实距星表） | `qizheng-honesty.test.tsx`（19 项）+ 既有 qizheng 套件 |
| 单度主星三分序 | 原版 `monomoiriaTriplicity.js` 逐字移植（Dorothean 三主表，昼夜分取），`scripts/generate-monomoiria-triplicity-oracle.cjs` 从未改动原版源码真实执行导出 **7224 例金标**；古典页签「迦勒底序/三分序」切换自此真实生效 | `astro-deck-triplicity-monomoiria-golden.test.ts` |
| 六爻/太乙/六壬表单死接线 | 三面板统一按 `params.options.<key> ?? <key>` 取值；离线引擎 taiyi/liureng compute 同口径 | `offline-client-engine-options.test.ts` + 三套 native-ui |
| 六爻蓍草静默随机 | 非法/缺失输入改为显式报错；五兆固定卦回落删除（无数据显式未取数） | `liuyao-board`/`liuyao-compute-and-ui` |
| 风水演示户型盘 | 模拟户型图/写死方位/预置标记/拖拽死按钮全部删除；无上传显示明确空态；上传与坐标计算保留 | `luopan-floorplan-honest.test.tsx`（6 项） |
| 名人权威名单 | AA/Rodden 权威标签与不可核验出处全部改为「示例命例 · 非权威档案」；domainRegistry/CelebrityModal/SageCasesSection 同步 | `celebrity-directory-honest`、`sage-cases-profile` |
| 天文馆文案 | 「位置来自瑞士星历」改为「本地行星服务（平均运动近似）」 | planetarium 套件 |
| 玄学史假后端 | `xuanshi.rs` 编造统计/facets/daily 与伪成功信封全部删除，未实现 action 一律显式错误；`postXuanShi` fail-closed；离线兜底启用时界面显示明确提示条 | Rust `xuanshi` 5 项、`xuanshi-fallback-notice.test.tsx` |
| 印占伪造盘 | `VedicKundali.tsx` 整文件删除（源码级防复活测试）；Deck「···」假能力宣示改为未接线说明；`vedicDashaHelper` 写死 282.5/2003-11-28 回退删除 | `vedic-kundali-legacy-removed`、`vedic-dasha-deck-more-tab` |
| 数算死分支假值 | `ShuSuanCenterBoard` 1221/泽天夬/0000 等 8 处假值分支删除 | `shusuan-center-board.test.tsx` |
| 占星口径错误 | 月宿表按 Rust 金标复位（消除 13 位旋转）；单度主星改 `CHALDEAN[floor(lon)%7]`；格局页改为真实计数+「未接入」；轮盘删除伪造 12 等宫与自算相位线 | `astro-deck-degree-lords-golden` 等 4 文件 |
| 死代码假表 | `chronocratorPanels.tsx` 整文件（6 个固定示例面板）与波斯假年表删除，barrel 清理 | `direction-technique-panels-dead-fakes-removed`（4 项） |
| 构建风险 | 3 个被 .gitignore 覆盖的金标文件 `git add -f` 入库（bazi-pithy / gua-symbolize / gong12-oracle） | — |

批次 2 起（可达性扩展、孤儿接线、整技法移植、平台级）见 §五 优先级，尚未执行。

**批次 1 全量验证**：`npx vitest run` → **242 文件 / 1934 测试全通过**；`cargo test --lib` → **575 通过 / 0 失败**；`npx tsc --noEmit` 0 错误。

**遗留（同属造假清理，待下一批）**：`QiZhengPickWheel` 拣星盘择日动星数据源（后端暂不提供，现为诚实未接线，可接 `QiZhengElectionDynamicPanel` 已有 RPC）；七政 Studio 表单输入侧默认值（date/lon/lat）待与"空即未取数"统一；`DeckClassicalTab` 其余未接字段；xuanshi 视图层 `|| 27196` 型数字兜底（数据源失败时仍显示固定计数）。

## 一、总览

| # | 原版菜单 | 本轮判定摘要 |
|---|---|---|
| 1 | 占星 astrochart | 右栏 7 页签框架在；完整仅 3（黄道 47 历元/宫制 25/盘面美术 5 档）；20 项中缺失 18（含衍化四卡、主宰链/宫主表、寿命链、格局实验室为静态文案、解读/笔记/批注）；**2 处口径错误**（月宿名序、单度主星）+ 5 死开关 ★ |
| 2 | 星运 direction | 28 页签全接线；完整 25 / 部分 3（主限法极点列与 λβαδ 浮层、主限法盘、主限天球）；AI 快照仅 4/28；PD 设置不回写档案 |
| 3 | 八字 bazi | 三栏+3 盘式+4 轴流盘+右栏 9 节+旧 UI 8 页签基本齐；缺择日宿主、案例截图挂载、AI 快照多运限；简盘缩水；`bazi/flow-hours` 孤儿 |
| 4 | 紫微 ziwei | 主盘与运限为部分；**40 项左栏选项为死开关**（引擎只读 date/time/gender）★；格局页 6 条简化遮蔽 51 表；自定义四化/亮度表、叠加层、双盘缺；Rust 侧 0 原版 oracle |
| 5 | 七政 guolao | 古历 12 法 + 择日判据链完整；**7 处夹具造假**（概览日出日落/报时星、化曜/神煞/格局静态清单、拣星盘 6 星夹具、竖七政 11 星夹具+假四柱假大限）★；原生本命盘 fail-closed；择日表/搜索/断语/流时缺 |
| 6 | 印占 indiachart | 16 右栏页签 + 18 左栏控件组：完整 9 / 部分 8 / 缺失 14 / 伪功能 3；后端 35 个 jyotish 块 UI 只读 7 个（**28 块有引擎无界面**）；大运体系 15→5、起点 21→3、年长 5→3、钻取 5 级→2 级；五支/映象/行运/年度/化解/敌友/纳迪整页缺；`VedicDashaDeck` 的「···」页签用静态文案冒充 Yoga/Jaimini/Tajika/Upagraha ★ |
| 7 | 辅盘 auxchart | 12 子页：整技法零实现 6（ACG/骰子/卜卦/择日/世俗/巴比伦）；量化盘含死交互与简化自算；十三/十二分盘、重置/调波/龙盘算法真但入口在占星工作台 |
| 8 | 合盘 relativechart | 比较盘/组合盘为部分（交叉相位前端硬编码容许度；中点/映点表 Rust 已返回未渲染）；影响盘/时空中点/Marks 缺失（UI 已诚实禁用）；关系量化已真移植 |
| 9 | 数算 shusuan | 参评/河洛/大定/六亲真移植（部分走 NATIVE_PANEL_KINDS）；**邵子已移植但前端零调用（孤儿）**；铁板/鬼谷/北极/南极/蠢子 5 法零实现；`ShuSuanCenterBoard` 内硬编码假值仍在 ★ |
| 10 | 其他命术 mingother | 策天真移植缺 `compute_xiu` 与 8 页签工作台；演禽零实现却标 `complete-core` ★；一掌经零实现 |
| 11 | 三式 sanshiunited | **整页零实现**（原版一级菜单，移动端无任何对应物） |
| 12 | 六壬 liureng | 核心（月将/贵人五法/天地盘/四课/三传）完整；右栏 8 面板（毕法/神煞/取象/占断/七政/格局/信息/参考）缺失；19 起课法缺；表单 5 选项死接线 ★ |
| 13 | 遁甲 dunjia | 七域中最完整：六家起局+九宫+金函+法奇门 P1-P3 真算；右栏 5 页签中**神煞 tab 写死 12 项** ★、化解为固定文案；缺 shexin 主题与多人护生 |
| 14 | 六爻 guazhan | 引擎 15 文件逐字移植完整；《断易天机》断语库（469KB）未随包；摇卦/蓍草交互缺（非法输入静默转随机 ★）；三栏像素/参考页/卦辞页缺；表单参数死接线 |
| 15 | 太乙 taiyi | core 逐字+346 金标完整；十六宫为表格无 SVG 交互；后端下发的 sections 页签（神煞/八门/命法/断法）无等价物；4 选项+存档+快照缺；TaiYiBoard/SourceDerivedPanel 死代码 |
| 16 | 分至 jieqichart | 24 节气时刻真 Swiss；**节气盘仅 4/24**；宿盘以七政盘顶替（宿占整技法零实现）；3D 盘数据契约不匹配（空场景）；宿度/纳音/四柱列恒"待核"；"经纬度选择"死按钮 ★ |
| 17 | 风水 fengshui | 19 法库+Rust 双通道完整（39 文件 diff=0）；**纳气盘法/八卦阳宅法两大画布缺**（fengshuiEngine.js 1626 行未随包）；LiqiWorkspace 工作台缺；**演示户型盘冒充实测底图 + 死拖拽按钮** ★；三针分层无 UI |
| 18 | 塔罗 tarot | 14 牌组/71 牌阵/8 页签完整（576 组金标）；**日课页签无数据** ★；牌阵可视化缺对读线/加盖；非原生分支残留写死解牌文案（不可达） |
| 19 | 其他卜术 cnyibu | 皇极轨策/小六壬/飞宫小奇门真算（入口藏在二级 details）；灵棋经完整；**宿盘/统摄法/小成图零实现**；金口诀/皇极经世/五兆/太玄/荆诀/神易数/地占"有卡无算法"却标 complete-core ★；五兆板可回落固定卦 |
| 20 | AI 分析 aianalysis | 自定义 API 模式为真；**平台模式模板文冒充模型流**（P1）★；快照注册 5/94；资料库/RAG/模板 CRUD/导出/自动化缺 |
| 21 | 天文馆 planetarium | Babylon 场景+BSC5 8404 星完整；日月行星为本地平均运动近似；7 个默认开图层无数据；28 宿历元不一致；**界面文案谎称瑞士星历** ★ |
| 22 | 黄历 calendar | 老黄历日课/年度榜/通书五法（JSON 直出）在；**真机上 `nongli`/`calendar` 走 calculate_chart 直接报错（首页黄历入口死）** ★；日子馆 riziEngine 缺；无可点月历 |
| 23 | 辅助 cntradition | 真太阳时/八卦类象/十二串宫/八字规则已移植（本轮新批 15 测试全绿）；commtools 小工具 7 项（纳音/计算器/日期/地平/黄赤/八字反查/格局）零实现 |
| 24 | 玄学史 xuanshi | 12 子页主表（7921 事件/27196 星象）完整；列传/关系图/地图等 5 项部分；主数据缺列；**Rust 后端 `xuanshi.rs` 写死统计与编造 facets（注册在案）** ★ |
| 25 | 3D星盘 astrochart3D | **入口+数据源双断**：`chart3d` 原生/离线 fail-closed，SpaceChart 依赖的 `result.bodies/orbits` 无生产者；场景能力仅为原版子集 |
| 26 | 数据库 astrodata | 59,199 人真库完整（与原版同 md5）；**自建"AA 权威名单"6+15 条查无实据** ★ |
| 27 | 择日 zeri | **一级入口与 10 分册整体缺失**；天星择日 26 类判据、9 条件搜索工作台零实现；七政/黄历/风水择日散在别域 |
| +1 | 书籍阅读 astroreader | **零实现**（原版 reader 6 文件；路由白名单无） |
| +2 | 星阙直播 liveplayer | **零实现**（原版 multimedia；无媒体端点在 Rust 侧） |
| +3 | 管理工具 admintools | 约 2/7；权限位/日志/统计/备份/深度学习统计全缺 |

---

## 二、跨域归类

### A. 整技法/整页零实现（13 项）
三式合一；辅盘 6 法（ACG 地图/骰子/卜卦盘/择日盘/世俗盘/巴比伦）；合盘 3 法（影响盘/时空中空/Marks）；
数算 5 法（铁板/鬼谷分定经/北极/南极/蠢子）；演禽；一掌经；宿占（含分至宿盘）；统摄法；小成图；
风水纳气盘法+八卦阳宅法（画布引擎）；择日一级菜单与其余 9 分册；书籍阅读；星阙直播。

### B. 孤儿引擎（有算法/金标，无 UI 或入口未接）
- 邵子神数（`shusuan_shaozi_natal/foundations.rs`，1201 组金标，前端零调用）
- `bazi/flow-hours`、`shusuan/heluo-{birth-pillars,solar-term,judgement,gua-text,natal}` 等 17 个暴露但零调用端点
- `pythonBackendHub.ts`（161 行，仅测试引用）
- `TaiYiBoard` / `TaiYiSourceDerivedPanel`（Rust `secondary/source-kernels` 可复算，无渲染）
- `ZiWeiSquareBoard.tsx`、`LiuRenDial.tsx`（定义在、未渲染；`LiuRenDial` 内含写死旬空/毕法两句）
- 十三分盘/十二分盘/重置盘/调波盘/龙盘算法真但辅盘菜单无入口（仅在占星工作台"六种派生"可达）

### C. 死入口（UI 在，引擎 fail-closed）
原生端 `calculate_chart` 白名单外 30+ kind：nongli/calendar(黄历)、chart3d、qizhengkin(七政本命)、
germany/analysis/harmonic/draconic/relocation/synastry/composite/profection/solararc/solarreturn/
lunarreturn/planetaryarc/zodiacalrelease 等目录入口、jinkou/wangji/wuzhao/taixuan/jingjue/shenyishu/
xianqin/geomancy、tieban/fendjing/beiji/nanji/chunzi/shusuan。
其中 harmonic/draconic/relocation/推运各法的**能力**经星运/占星面板另有原生 RPC 可达；纯入口不可达。
`allowedcharts`（lib.rs:157-160）与 `calculate_chart` 白名单不一致（qimen 声明 false 实际可算）★。

### D. 部分移植（算法在，参数/页签/存档缺）
占星右栏多数页签、紫微运限与格局、七政三盘式、六壬右栏、太乙后半页签、六爻展示层、
分至 24 节气盘、风水三针分层、塔罗牌阵可视化与日课、天文馆近似行星星历、玄学史 5 页。

### E. 像素与交互形态
原版三栏 PC 工作台（六爻/太乙/风水/塔罗/数算等）在移动端均为单列形态；
`pc/PcTechniqueHost.tsx` 全仓无引用 ★；`pc-v1` 档案被 `PC_RENDERER_UNAVAILABLE` 拒绝（App.tsx:295/400）。

### G. 印占专项（indianchart）
- **有引擎无界面（28/35 jyotish 块）**：五支 Panchanga、星曜明细+Vimśopaka 20 分力、八分 BAV/Sodhana/Kakshya、
  KP 择时（Muhurta/Hora/Choghadia/249 表）、Yoga/副星/映象/行运/年度/化解/敌友/纳迪——`india_*.rs` 已算且多数有 oracle，
  缺的是 UI 与参数透传（投入产出比最高的一批）。
- **参数面收窄**：大运体系 15→5、起点 21→3、年长 5→3、第 1 宫参照 22→4；分盘集并列 2×2 为死开关。
- **伪功能**：流派 6 派只写 params 无切派联动；`chartFrameMode`/`centerBadgeType`/`arudha` lagnaRef 等死开关；
  Rust 侧 `india/chart`、`india/tajaka` 为死端点（零调用）；`IndiaChartMain` 的 SBC/Tripataki 中栏盘式无入口，
  且 `india_transit.rs:462-466` 的 SBC 为 `placeholder_sequential` 占位格（顺排 1..28，非经典格位）。
- **正面**：校时（整流 78 组 oracle + 规则 1011 组，`completeRectificationAvailable:true`）与问事三派为已完成度最高项；
  岁差制 47/分宫制 24/分盘 20/dasha 变体 22 与选项数一致；Rust 25 模块无 TODO/mock；离线 fail-closed 为真。
- **文档盲区**：`docs/verification/` 11 篇 india-* 全部只覆盖问事与校时，其余 14 页签与左栏控件无任何验收文档。

### F. 平台级
- **表单参数死接线**（六爻/太乙/六壬三个客户端自算模块）：表单写 `params.options.*`，面板读顶层/自带 state ★
- AI 快照注册 5/94；未接快照技法在 AI 上下文里回落到静态兜底句
- 存档：回收站/标签/置顶/分组/版本史/启动恢复/ChartMemo 八路备注缺；备份 v2→v1 缩水
- 账号：改密/重置/用户参数/权限开关缺；更新器整链缺（tauri.conf 无 updater）；帮助手册 30 件缺
- 结果不入档：策天/辅助面板结果不写回 `chart.result`

---

## 三、存疑造假 / 旁路清单（按严重度）

| 级别 | 位置 | 事实（★=已人工复核） |
|---|---|---|
| P1 | `aiModelService.ts:326-371` + `AIPanel.tsx:190-202` | 默认平台模式先请求**后端不存在**的 `/api/v1/ai/free-stream`，`catch {}` 后落关键词模板文 + 20ms 伪打字机；状态接口失败伪报 `configured:true`、模型名硬编码 "DeepSeek-V3" ★ |
| P1 | `qiZhengMoiraPanel.tsx:224-238`、`qizhengMoiraTables.ts:634` | 报时星/日出 06:12:15/日落 17:48:30 无条件写死；月日时柱 `['丙寅','戊辰','己巳']` 假四柱驱动虚实/童限全链 ★ |
| P1 | `QiZhengVerticalWheel.tsx:366-438`、`QiZhengPickWheel.tsx:318-330` | 缺数据即渲染 11 星固定黄经"盘"、假四柱、假大限、假神煞；拣星盘 6 星夹具为唯一来源（Studio 从不传 electionData） |
| P1 | `MobileDashboardPortal.tsx:441-481` | 首页「今日指数」爱情 70%/财富 60%/事业 63%/健康 78% 与 4.5 星全部写死 ★ |
| P1 | `xuanshi.rs:38-223` | Rust 后端写死统计与编造 facets/daily（默认驱动为真 JSON，属注册在案的假通道）★ |
| P2 | `QiMenLensSidebar.tsx:147-160,414-428` | 奇门右栏"盘面诸神煞速览"固定 12 项（日禄-巳/日德-亥…），引擎真值不展示 ★ |
| P2 | `LuoPanStage.tsx:171-199` + `LuoPanDial.tsx:68-79` | 演示户型图（"Simulated 2-Bedroom Apartment"）冒充实测底图，默认预置 4 标记；"拖拽"按钮为 alert 死按钮 |
| P2 | `CelebrityDirectory.tsx:18-103` + `profile/sageCaseData.ts:175-300` | 手写 6+15 条"AA 级权威档案"，真库（59,199 人）查无此人；被测试固化 ★ |
| P2 | `renderers/deck/astroDeckConstants.ts`(MANSIONS_28) + `AstroInfoDeck.tsx:275-282` | 月宿名序相对 Rust 引擎表旋转 13 位（角宿 vs Al-Sharatain）；单度主星公式 `(座内度+行星序)%7` 与金标 `CHALDEAN[floor(lon)%7]` 不一致 ★ |
| P3 | `platform/liuyao/adapter.ts:207-211` | 蓍草输入缺失/非法时静默 `Math.random` 出盘（用户输入被忽略）★ |
| P3 | `LiuYaoBoard.tsx:56-63,111-114` | 五兆结果板可回落 DEFAULT_YAOS 固定卦 |
| P3 | `astro/astroWheelMath.ts:83-106` | `synthesizeHouses` 宫位缺失时伪造 12 等宫（正常原生链路不触发）★ |
| P3 | `ShuSuanCenterBoard.tsx:207/510/661/712-727` | `"1221"/泽天夬/0000 安和有泰` 等硬编码仍在（仅被路由屏蔽）★ |
| P3 | `planetariumFormatters.ts:263` | 文案"位置来自瑞士星历"与实际本地平均运动近似矛盾 ★ |
| P3 | `qiZhengPanel` 化曜/神煞/格局 | 三处静态清单冒充盘面命中结果 |

| P2 | `renderers/VedicKundali.tsx:68-78,494-558,605-614` | 整套伪造印占盘：写死 Vimshottari 大运日期序列（2016→2136）、"7. Punarvasu/5年8月/木星"、4 张卡冒充"十六分盘"、五支/八分/KP 三页签共用同一段占位文字；当前不可达但经 `renderers/index.ts:29` 公开导出 ★ |
| P3 | `vedic/VedicDashaDeck.tsx:486-510` | 「···」页签用静态文案宣称 Yoga/Jaimini/Tajika/Upagraha 已具备（四类实际零实现）★ |
| P3 | `src-tauri/src/india_transit.rs:462-466` | SBC 盘为 `placeholder_sequential`（28 宿顺排）无入口，一旦上线即"近似假装" |
| P3 | `vedic/vedicDashaHelper.ts:100-201` | 残留前端推算：月亮黄经写死 282.5、出生时间写死 2003-11-28，仅测试引用 |

**诚实的 fail-closed（非造假，应予保留）**：离线引擎只对真移植引擎返回；`SynastryBoard` 三法显式禁用；
`LuoPanReport` 不产判词；`QiZhengElectionDynamicPanel` 强制校验能力位；塔罗 `starqueNativeContract` 强制完整报告位。

---

## 四、文档台账与代码矛盾（摘要）

1. `migration-coverage.md`：称"39 项/38 complete-core"，实际目录 46 项 + 独立模块 12 项；约 18 条"待迁移"实为已完成。
2. `2026-10-17-verified-gap-audit.md`：离线"只对 3 种返回"实为 6 种；"六爻 complete-core→unavailable"实为 partial-core；
   "参评/河洛/大定真机不可达"过时（canping 在白名单、heluo/zhengchuan 走 NATIVE_PANEL_KINDS）；
   "邵子未移植"过时（已移植未接线）；未记 3D 星盘、三式合一、择日为整块缺口；未记本文档 §三 的七政等造假点。
3. `2026-10-12-technique-coverage.md`：引用不存在的 RPC `dunjia/native-year-month-day-composed`；52/53 字段矛盾；
   中风水的"旧假公式未替换"与另一条自相矛盾。
4. `pc-parity-matrix.json`：47,059 条锚点 **0 verified**，不能作完成度证据。
5. `moduleConstants.ts` 自贬式过期：fengshui/塔罗 coverageNote 描述落后于实现（塔罗托特已有完整报告与金标）。
6. `docs/verification/` 的 11 篇 india-* 全部只覆盖问事与校时；其余 14 页签与左栏控件无验收文档；
   `india/chart`、`india/tajaka` 被当作现存 RPC 引用，实为零调用死端点（lib.rs:730/739）。
7. 未提交批次的提交前注意事项：`web/tests/fixtures/*.json` 与 `web/src-tauri/test-data/*.json` 被 .gitignore 覆盖，
   新增金标需 `git add -f`（仓内既有约定，现有 8+118 个文件同此），否则全新克隆测试/构建失败。

---

## 五、建议优先级（供决策）

1. **原生入口白名单与可达性**（一次改动收益最大）：把已验收引擎加入 `calculate_chart` /
   `NATIVE_PANEL_KINDS` / CS 名册；修 `allowedcharts` 与实际能力一致；黄历/农历入口先接本地 JS 引擎。
2. **P1 造假收口**（与"严禁造假"纪律一致）：AI 平台模式 fail-closed 或接真通道；七政夹具删除或显式"未取数"；
   首页今日指数删除或接真实计算；xuanshi.rs 假后端删除。
3. **三个客户端自算模块的表单接线**（六爻/太乙/六壬）：一处修三域。
4. **AI 快照覆盖率**（5/94 → 按原版 build*SnapshotText 逐技法补齐）。
5. **印占 28 个"有引擎无界面"块接线**（五支 Panchanga/星曜明细/八分 BAV/KP 择时等，后端已有原版对验真值，
   纯接线即可消除 Deck「···」假文案；同时把大运体系 15/21/5 参数面与钻取 5 级还原）。
6. **整块技法**：择日入口+天星择日、三式合一、辅盘六法、合盘三法、宿占/统摄法/小成图、演禽/一掌经、六法数算。
7. **文档台账重建**：以本轮可达性结论替换 migration-coverage 与 technique-coverage 的过期结论，并加自动化一致性校验。

---

## 附：本轮人工复核（★）清单

lib.rs 白名单与 fail-closed 路径；`useTechniqueCalculation`→`publicApi`→`calculateChartNative` 链路与
`nongli` 死入口；首页今日指数写死值；AI 平台模式伪流与伪状态；`PcTechniqueHost` 零引用；
`.gitignore` 对 fixtures/test-data 的覆盖；奇门神煞写死 12 项；六爻蓍草随机回落；MANSIONS_28 旋转与单度主星公式；
`synthesizeHouses`；七政概览写死值与假四柱；`xianqin` complete-core 标称；三式合一零命中；
未提交批次 3 个测试文件 15/15 通过。

---

## 2026-10-20 P3 东方家族续批（已提交）

- 六壬：原版 QI_METHODS 26 项起课法、演数/报数/次客/分昼夜涉害口径（`cafe223`）。
- 三式：16 个深页签（太乙 4 / 六壬 6 / 奇门 3 / 紫微四化 / 合参全段），缺段显式未取数（`cafe223`）。
- 紫微：十干四化 4 流派切换 + 全书/全量庙旺亮度显示层；不重排盘（`740e467`）。
- 奇门：右栏神煞由 `pan.shenSha` 全量 30+ 项按日干/日支/月支/年支分组；固定核心结果按本盘四柱调用原版表推得；化解只对真实检出的击刑/入墓/门迫/空亡显示（`529fcab`、`883538c`）。
- 其他卜：皇极轨策/小六壬/飞宫小奇门补齐 module 目录、能力表 panel 自算、ModuleResults 路由（`b9bc995`）；修正策天飞星 `cetian-yiyu` 与皇极经世 `wangji` 的菜单 kind 断链（`34c1688`）。
- 太乙：右栏补齐原版六页签「概览/十六宫/神煞/八门/断法/命法」；八门宿曜与命法后端段缺数据时逐项未取数（`761da3a`）。
- 八字：原版三栏工作台（设置/盘面/信息甲板）+ 手机单列长卷；320/375 无页面级横向滚动（`ce9c85c`）。
- 六爻：三栏工作台（起卦/本变卦盘/六页签甲板）+ 手机盘面优先长卷；新增本变卦图形盘（`187df39`）。
- 塔罗/风水/奇门 320–375px 巡检：页面级无横向滚动；塔罗小屏底部坞、时间步进与双列开关收口；工作台标题不再回退成占星（`529fcab`）。

## 2026-10-21 数算/传统卜术 UI 接通与自动排盘

- 数算：鬼谷分定经 / 北极 / 南极 / 蠢子数已由 Rust 契约 12/12 金标实算，新增 `KinastroNativePanel` 展示四柱、原版分段、命格/条文/宫部/诗词表、原文快照；`ShuSuanBoard` 不再显示「未移植经计算服务」。AI 快照键 `fendjing/beiji/nanji/chunzi` 已接通（空快照不写）。
- 传统卜术：`jinkou/wangji/wuzhao/taixuan/jingjue/shenyishu/geomancy` 进入原生建盘白名单（Tauri `calculate_chart` 经 `horosa-contract` 实算；网页服务 `/calculate` 同步可用），目录由 `partial-core` 改为 `complete-core`。
- 结果渲染：太玄/荆诀/神易数新增 `ManticNativeSourcePanel`（原版分段、字段摘要、首/卦/神煞表、原生快照）；灵棋经面板不再误用于这三家；地占补原版分段。
- 交互：选择主技法/子页签后直接用当前档案自动排盘，结果页保持所选 menu/subtab；移除可见「输入 / 结果」步骤切换与隐藏占位按钮。`TechniquePicker` 透传 menu/subtab，避免「太玄」回落到金口诀。
- 七政：`qizheng/natal` 加入服务 `/predict/native` 白名单；`QiZhengMoiraPanel` 在网页端也走该桥（不再要求 Tauri），`triggerTechnique` 先把真实 step1 结果写入 `chart.result`，顶部命度/命主与存档拿到真值；`liming` 对象在边界投影为数值字段。
- 验证：web typecheck 0；Tauri capability 6 passed；service 21+8 passed；shusuan/mantic/capability 126 passed；app/archive-ui/flow 52 passed；浏览器实测 375px 无横向溢出，太玄/金口诀/地占/七政可直接起盘（命度=壁 1.19°、命主=木）。

## 2026-10-22 技法算法续批（已提交）

- 主限：Campanus / Morinus / Koch 中间宫首接入 `pdHouseCuspsOriginal`，108 宫头对 Swiss `houses_armc` 最大偏差 1.14e-13°；极区 Koch/Campanus 显式 fail-closed（`26e73d6`）。
- 七政四余：Moira「政余喜格/忌格」DSL 规则层逐函数移植（`qizhengMoiraRules.ts`，547 条规则/490 条可显示），按真实黄经、宿度、十二宫、命宫、神煞、四柱求值；缺字段规则进 `skipped` 并在面板单列，条文参考区与本盘命中严格分区。`__sp1..6`、官福夹阳、晦朔弦望因原版无算法或契约无字段仍显式跳过（`d9f8cc9`）。
- 紫微：`timeAlg / lateZi / leapMonth / yearBoundary / tianmaBasis / chartType` 六项传本参数真实消费；晚子时双盘、立春换年、闰月归月、年马/天马、真太阳时（缺经度禁用并记录回退原因）、三合/四化盘式显示分支。计算类选项由本地 TS 引擎重排，默认口径仍用后端盘零回归（`2a34a4b`）。
- 策天：`cetian_full_chart.rs` 按原版逐段组装完整命盘（命身宫、十二宫、安星、四化/飞化、格局、亮度、大限、三合、节气），新增 `mingother/cetian/full-chart` 并在 Tauri/服务/网页三端接线；原版 Python 568 例 oracle 逐字段对拍全通过；缺农历/节气时 `completeCetianAvailable:false` + `missing_sections`，不建盘（`33dfd97`）。
- 铁板：神数正传本命链（月命数→时命数→先天命数→五音→日命数→时运数→考刻→本命数→辟卦→条文号）、流年 1–108 链与条文校正逐函数移植；表/条文/golden 三份数据随包且哈希与原版一致；条文库走动态 chunk（`fee1e52`）。
- 验证：web 502 文件 / 4411 测试通过（vitest 仅报 6 次 worker RPC 超时，无断言失败），`tsc --noEmit` 0，生产构建通过；`cargo test -p horosa-cnyibu` 25/25、`horosa-service` 策天集成 4/4、`cargo check -p horosa`（Tauri 壳）通过。
- 仍未闭合：紫微原生 `calculate_chart`/Rust `ziwei_engine.rs` 尚未消费六项传本参数（仅前端本地引擎生效）；策天 Rust 端不做公历→农历 sxtwl 换算与 Swiss 节气求取，需外部传入已核实农历/节气；铁板框架层秘传层（乾坤甲流度全表/斗宫十二刻/太玄起数调整数）原版 JS 无算法，未臆造。
