# 2026-10-12 多一级模块批次：分至盘真实 Swiss 天文链＋其他卜术完整三传判读与皇极历史

## 本轮代码基线与实施口径

基线 master/origin/master = 165fe154c01ea692bffb4776706b9e215766ca89（上一轮节气/其他卜术20个原始JS函数）。持续对齐真正星阙 Windows 原始源码，集中批量跨 **分至（jieqichart）** 与 **其他卜术（cnyibu）** 两个一级模块。用户要求尽量成批实现后**统一执行 Rust 全库验证**。不把单个原版函数、纯算法或者全库测试通过虚报为原版一级模块全功能认证。

### 1. 其他卜术：完整小六壬三传判读、皇极轨策值年/元会运世

真实 Windows 原版五份源文件：
- guice/core/guiceConst.js、guice/core/guiceLishi.js、gua/GuaConst.js
- xiaoliuren/core/xiaoliurenConst.js、xiaoliuren/core/xiaoliurenKe.js

独立 source golden 生成器：scripts/generate-guice-xiaoliuren-original-source-oracle.cjs。直接 Node ESM 加载**原版真实函数体**，只将被 import 的依赖解析为 data URL；Gua8 从原版 GuaConst 函数表声明原文注入到原版 const 模块，无修改演算。实际输出 9 个原版算法函数合计 **2697组**：皇极轨策原版 Lishi 完整6公开函数 zhiNianGua、zhiNianTable、biGuaOf、biGuaTable、yuanHuiYunShi、lishi；小六壬原版3公开判读函数 teLi、analyze、qiKe（qiKe 组合原版 sanChuan 上轮 Rust 引擎），测试双派三传、三阶段、相邻生克、首末关系、两留连/两赤口/空亡特例、拜解与字面断辞。所有原版真实5文件SHA256及完整JSON输出在 web/src-tauri/test-data/guice-xiaoliuren-original-source-oracle.json。

**另外生成只含原版静态古籍数据（不是完整函数结果）的文件** web/src-tauri/test-data/guice-xiaoliuren-original-source-constants.json，其中是原版六十值年卦序、历史世卦元会运世/十二辟卦表、六九宫五行九神逐字断辞等。Rust 真正使用入参按规则重算，而非把2697笔源结果做键值查表。此数据与 goldens 独立核实5份原版源码SHA256一致。

新增真 Rust 内核 web/src-tauri/src/guice_xiaoliuren_source.rs。真实实现9个原函数：
- 60值年卦周期含1984锚年、花甲年、负年与1984—2043「世卦」分段、十二辟卦按月支查古籍表、历史层全数组及元会运世；
- 完整六宫主流/九宫道门三传解读，三阶段每神取原版原文、双方五行「生/被生/克/被克/比和」、各段原文特定断语和拜解，首末关系仅有原版文本允许部分才标定；特例正文一字不增删。
- 原生RPC cnyibu/interpretation-history 实际重算 family/method/args，未知方法拒绝，completeModuleAvailable=false。

专项审查抓出并修复两处**真实跨语言差异**，没有放宽测试：
1. 历史区间需匹配字段 ceng==「世卦」，错误的「世」导致1984年世卦为空；
2. “比和”原版断辞必须同时包含两方五行（例如「赤口金与赤口金比和」），不可省略「金」。

修复后原版9函数2697组完整JSON逐字段严格一致，Rust专项2/2通过。用户界面新增 web/src/renderers/OtherDivinationSourcePanel.tsx 并挂载 web/src/MobileTechniquesPage.tsx 二级技法浏览页「其他卜术 · 小六壬与皇极轨策原版Rust实算」折叠面板。用户可选择三数/六宫九宫、年份和十二地支；原生实算显示三传阶段、五行、特例/拜解、值年卦/花甲/世卦/十二辟卦；参数本地存储后可重新起数复核。没有 Tauri 时拒绝伪造结果，用户数据校验失败不会调用原生后端。该面板是独立可用的**两个子技法计算工作流**，并不等于原版其他卜术十余子术全部完成。

### 2. 分至盘：真 Swiss 24交节＋四季行星房宫及动态相位，彻底删除近似模拟链

这是本阶段重要的技术突破，不再继续做“少量辅助函数”。原 web/src/renderers/FenZhiJieQiBoard.tsx 曾通过 getSeasonalChartData 将 Moon 等轨迹以正弦拟合、太阳黄经固定4季、宫位常量、固定 Sun-Moon/Sun-Jupiter 相位生成一个看似真实的星盘。旧 web/src/renderers/fenZhiEngine.ts 也在JS中产生24节气与无法逐字段独立证明的四柱纳音。

**本轮从分至可见页面完整删除** getSeasonalChartData 的全部合成数据路径，改为原生调用：
- jieqi/24-real-swiss：复用已有真正 Rust EphemerisSession 与 traditional_solar_terms::compute_solar_terms，求实际24个太阳黄经15°分点根，返回真实交节儒略日与UTC+8时间，不重新模拟；
- jieqi/season-real-swiss：新文件 web/src-tauri/src/fenzhi_swiss_chart.rs，针对春分/夏至/秋分/冬至真实交节时刻，调用真 Swiss 星历计算日/月/水/金/火/木/土/天/海/冥10天体经纬/速度，实际 house cusps 与 Asc/MC，依实时经度差计算 0/60/90/120/180°且在容许度内的相位，不插入任何人为固定相位。支持5套已有页面分宫制 Alcabitus/Placidus/Regiomontanus/Koch/Whole Sign，恒星与回归黄道（恒星目前采用 Lahiri），经纬度按原页面分/度输入真实解析；无年/地理源字段、越界或未知参数返回错误，不用默认城市/假行星回退。
- 原生返回显式 nativeSwiss:true、completeOriginalJieqiAvailable:false、houseFallback。四季真盘、宿盘和3D继续消费真实 chart result 数据对象。
- 二十四节气卡片只呈现已由Rust天文真实算出的时间与黄经；年/月/日/时四柱纳音**没有星阙源数据支撑的内容标示待核，不再利用旧 JS 预计算生成可能错误的占星字段**。
- 非 Tauri 网页预览明确显示无真实原生能力，无模拟兜底；BC和1800以前/2399以后在当前已验证Swiss时段之外明确拒绝。
- 如果需要源四柱，沿用上一阶段 jieqi_cnyibu_original 的 Rust 原始四柱提取/格式化面板，有真实来源数据才显示。

新增 web/tests/guice-xiaoliuren-seasonal-native.test.tsx 6项测试，覆盖双法真实RPC参数、三传结果可见、输入持久化、无原生拒绝模拟、错误输入拒绝、节气真实RPC与待核柱标签、四季真盘切换、非原生不显示假天体。

**证据边界（必须声明）：** 本机普通 Python 环境未安装 swisseph（实际导入抛 ModuleNotFoundError），因此**本阶段分至页面新的4季端到端Swiss输出尚没有“直接执行星阙原版Python perchart 源码”生成的独立PC金标**；当前已验证是 Rust 真Swiss、动态输入、季节与分宫影响及可见页面无合成算法，不能声称分至全原版逐字段完全一致。需要后续安装/隔离并实际运行原版模块，冻结含分宫/岁差/28宿/3D的真实全链golden，再补跨端。

### 3. 真实覆盖台账与技术缺口

scripts/audit-technique-parity-coverage.py 更新所属一级导航：
- 分至 / jieqichart：original solar terms＋real 4 seasonal native Swiss＋旧阶段9个纯源函数候选；
- 其他卜术 / cnyibu：已有皇极轨策卦变10、小六壬双派三传1及**本轮完整判读与历史9个原版真实源码函数**。本轮原版source golden2697例，而Swiss新增阶段独立标记为真实动态计算但缺真实原版Python full-chain golden。
- docs/parity/2026-10-12-technique-coverage.{json,md} 必须从原版27一级菜单读取并重算。静态47059锚点不是47059种独立技法，历史最低36子缺口不是当前缺口。

尚未闭环：皇极轨策演数、大定四柱定数与其它起卦法/十开关及古法断辞；小六壬原版独立页面所有辅助查询、原始持久化恢复；其他卜术14个子模块的金口诀、飞宫、太玄、小成图、同舍法、堪舆等完整算法和页面；分至完整原版 Python perchart 含指定岁差制、28宿、3D结构对照、BC和深历史、保存恢复及Web/Android/Harmony三端运行证据。因此仍按27/27一级模块未取得完全验收全部证据，不虚称本轮完成两个一级模块100%。

### 4. 正式统一编译与 Git

**本轮最后统一完整验收机器结果，全部通过：**真正星阙 Windows 原版 Node 源JS直接运行9函数2697组金标，Rust逐JSON严格匹配；本轮原版函数及原生RPC专项2/2，动态Swiss四季专项2/2，**Rust全库328/328通过、0失败**。Rust阶段293.59秒（实际cargo test252.97秒）。相关8份前端测试文件**49/49通过**，其中本轮新UI6/6全绿；前端阶段13.65秒。正式TypeScript与Vite生产构建通过，构建阶段86.93秒（Vite自身54.06秒），**三阶段总耗时394.25秒**。

本机验收报告保存在 .artifacts/guice-xiaoliuren-full-interpretation-fenzhi-real-swiss-final.json（不加入Git）。Rust原有unused/dead_code及Vite静动态混合导入、5.21MB大分包警告属于非阻断告警；未开展 Android/Harmony 真机全功能复核，不能称跨端全验收。只提交本轮自有文件，中文git commit并push master；保护用户此前未提交的 Android gradlew/assets、数算import/oracle及 .artifacts 本地原始资产，绝不掺入。
