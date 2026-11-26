# 2026-10-12 节气盘与其他卜术跨一级模块20项原版源码对齐

## 原版核验来源

起点 master/origin/master = 8291773aa22b7bfae3d8505de82bdfbd5868cd1f。原始 Windows 星阙：C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astrostudyui\src\components。

这轮跨两个真正的一级菜单——分至（jieqichart）、其他卜术（cnyibu）。原版源文件5个：
- jieqi/JieQiChartsMain.js：9个未修改原版纯函数 splitBirthToDateTime、normalizeGanZi、toSimpleFourColumns、getJieqiFourColumns、normalizeFourColumnPart、compactFourColumns、mergeJieqiRows、findJieqiRow、parseJieQiTab；
- guice/core/guiceGuaBian.js：全部10个卦变函数 triOf、trigramsOf、linesOf、bianGua、cuoGua、zongGua、huGua、tiYong、tiHuYongHu、guaBianAll；
- gua/GuaConst.js：真实原版 Gua8 全套八卦基础表；
- xiaoliuren/core/xiaoliurenKe.js 及 xiaoliurenConst.js：小六壬真实双流派 sanChuan 三传与真实九宫/六宫表。

独立生成器 scripts/generate-jieqi-cnyibu-original-source-oracle.cjs 直接运行未改动的 Windows JS 函数：节气原版 JSX 页面按原顶层函数边界读取原函数体交 Node VM；皇极轨策保留全原版模块算法，只从原版 GuaConst 直接引用原八卦常量；小六壬保留原 ESM 模块函数体，仅以 data URL 解析原版常量模块。函数不使用 Rust 结果、手机端JS模拟结果或手写期望作为源金标。所有原版源文件 SHA256 记录在 web/src-tauri/test-data/jieqi-cnyibu-original-source-oracle.json。

样本合计20源函数、**2341个独立原版输出**：节气9函数×95组=855；皇极轨策10×128枚举=1280；小六壬两派随机/边界206组。Rust逐字段JSON精确比较，中文断辞/NULL/顺序皆纳入，无浮点容差伪等价。

## 真正 Rust 算法

新文件 web/src-tauri/src/jieqi_cnyibu_original.rs：
1. 节气盘：原版年月日时四柱来源优先级、天干地支字符串截取、四柱标准化及NULL回退；节气行合并、ord/jie/ad/bazi/time继承优先级且不错误追加新节气；节气原始/宿盘/3D盘三个标签解析。
2. 皇极轨策：完整卦变六爻算法，从下至上八卦结构、1—6动爻、错综卦、两八卦互卦、乾坤无互采用变卦互、体用/体互/用互及本互变错综结构化输出。
3. 小六壬：主流六宫、道门九宫两环，三个数逐步以当前传位为下一个数的第1位，合法输入/空值/非法数字准确取舍，输入动态运算而非 golden 查表。

原生 RPC trad/source-multi 接收 family、method、args，真实 ResultCode/Result，额外 completeModuleAvailable=false 防止错误宣称一级模块100%；未实现方法拒绝，不返回空的伪成功。专项Rust 2/2通过。

## UI接入与未完成缺口

分至盘 web/src/renderers/FenZhiJieQiBoard.tsx 挂入 JieQiOriginalFourColumnsPanel：只有真实 result 带有 nongli/bazi/fourColumns 才通过原生 RPC 按原版 getJieqiFourColumns→compactFourColumns 两段实算，显示实际四柱和纳音。非原生平台不会伪装Rust；缺值不填造；完整性标记异常失败关闭。web/tests/jieqi-cnyibu-original-native.test.tsx 4个专项均通过，TypeScript单独核查通过。

**重要审查发现：分至盘旧的 getSeasonalChartData 内仍存在简化行星经度公式、固定房宫/相位等近似占位**，不是原版实时 Swiss Ephemeris。当前星盘/宿盘/3D分至视图已明确显示“近似，非原版Swiss实盘，不用于正式判断”。该真天文星历和原版所有分宫、岁差/盘式、页面参数仍需后续真实源黄金移植。不要把9个辅助函数说成分至全模块完成。

其他卜术本轮打通了皇极轨策卦变10项、小六壬六/九宫三传1项，但原版其他卜术仍有十余独立子流派的复杂起课、断法、全参数、UI/存档恢复：如金口诀、同舍法、太玄、经诀、神易数、堪舆、小成图、飞宫等；小六壬 analyze/qiKe 判读未在本批迁移。模块全完成状态仍是待验收。

覆盖脚本 scripts/audit-technique-parity-coverage.py 和机器表 docs/parity/2026-10-12-technique-coverage.json/md 更新两个一级模块20个独立源函数和2341真正金标。不将静态锚点当技法数量：27个一级入口全面算法/参数/UI/存储恢复/Web/Android/Harmony证据仍未全部获得，0/27为“全模块完全验收证据”的保守口径，非27模块皆为空白。

## 集中编译、验证与Git

**正式集中最终验收全绿**：原版 Windows Node 真实运行20源函数2341独立真值；Rust本轮源专项2/2通过（包含2341严格JSON案例和RPC断言），全库**324/324通过、0失败**，Rust阶段272.34秒（实际cargo test230.59秒）；跨本轮及既有相关7个前端文件**43/43通过**，其中新增节气四柱原生页面4/4通过，前端阶段13.70秒；TypeScript正式类型检查和Vite生产构建均通过，构建阶段90.45秒、Vite自身53.80秒；三阶段合计耗时**376.56秒**。本机机器报告 .artifacts/jieqi-cnyibu-source-20-formal-final-validation.json 保留、不加入Git。Rust既有22项unused/dead_code告警、Vite同一tauriBridge静动态引用及5.2MB大bundle警告均未阻断构建。此数字只说明全库现有测试通过，不说明另外十多个其他卜术子技法已完成。中文commit推送master并核查和origin/master一致。所有其它会话 Android gradlew/assets、数算未提交源码/oracle 和 .artifacts 均保持原样。
