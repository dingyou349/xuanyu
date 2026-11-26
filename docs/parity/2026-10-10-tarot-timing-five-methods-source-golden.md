# 星阙原版塔罗五种计时法：Rust 源输出验收

日期：2026-10-10（按用户时区）。
项目：horosa-mobile
参考只读源码：Horosa-Web-App-comprehensively-improved-Windows / astrostudyui/src/components/tarot

## 已真实移植

新增 web/src-tauri/src/tarot_timing_engine.rs，完全以 Rust 动态执行星阙以下算法（不读取测试黄金值）：

1. suit_unit 花色单位法：权杖日、圣杯周、宝剑时辰/小时、钱币月；宫廷一段时期、旬星牌附原始准确日期。
2. major_number 大牌数字法：从已抽牌后实际剩余牌序选首张大阿卡纳；愚者返回特殊未定期语义；天/月/周单位保留原版“个月”格式。
3. major_zodiac 大牌星座法：同样使用真正剩余牌序首张大牌；十二星座从原版 36 旬日期派生真实区间；非星座大牌走源端一年难定文案。
4. decan_full 旬星全谱：78 张主牌的星座大牌、行星大牌、三母牌、2–10 旬星、王后/国王/骑士跨段、侍从季度、王牌象限季度均依照真实原版数值及文案；可选第 79 张空白牌按原版无计时。
5. ace_hunt 翻至王牌法：独立构造含 4 花色数字牌和 3 类宫廷牌的 52 张子池，执行原版 SHA256(seed|timing) → mulberry32 → Fisher–Yates，依第一次王牌取季节、已经翻开的宫廷牌取月、已翻对应三旬小牌取旬；不是预设示例日期。

### 联动

- 来源字典：web/src-tauri/src/tarot_timing_rules_original.json。只保留 DECAN、DECAN_DATE、COURT_SPAN_SIGNS、ACE_QUADRANT_SIGNS、星座/行星中文及源执行派生的星座日期窗口，属于原始静态规则，而非任何示例输出。
- Rust reading-core 现在接受 settings.timingMethod 和 settings.timingUnit，并以实际 Rust 抽牌及剩余牌序计算返回 timingLines / timingMethod。
- 局部原生入口：universal_backend_rpc("tarot/timing")。必须有 seed，仅支持四套原始 78 张核心牌组；无效牌组或缺输入返回明确错误。独立调用与 reading-core 逐字段一致。
- get_backend_info 能力声明 tarot_timing_five_methods，但完整 calculate_chart("tarot") 依然在 pendingRustTechniques，不能假称全部塔罗已完成。

## 独立原始源码验收

真正执行（esbuild 仅打包、Node crypto 仅代替 node-forge SHA256 依赖）原版：
- engine/timingMethods.js 原始 SHA256: 9867c976dfd5e1e4e8de0f3484cb16c77870dba916ce109a674e218240cf2d44
- engine/reading.js、decks/core78.js 和 decks/correspondences.js 原始真实函数。

源程序生成命令：

node scripts/import-tarot-timing-oracle.mjs "<original>/astrostudyui/src/components/tarot"

冻结源输出（只由 #[cfg(test)] 编译读取）：
web/src-tauri/test-data/tarot-timing-original-oracle.json

测试矩阵：

- 640 组源真实 buildReading + computeTimingLines：4 个核心牌组 × 4 个牌阵 × 4 种 seed × 2 种空白牌设置 × 5 种方法，每组按原版的牌名/位置/完整计时语句逐字段匹配 Rust。
- 79 张原牌独立 decanTimingOf 调用，含 78 张核心和第 79 张空白牌。
- 18 个 aceHuntTiming 独立 52 张子池随机结果（9 seed × 两种空白牌设置）和计时文案。
- Tauri 原生 RPC 真实端点验收、五种模式的动态性、无效输入守卫以及未完成整套塔罗的明确限制。

## 真实验证与剩余

专项 cargo test --lib tarot_timing_engine：4/4 通过。
原生 RPC 集成测试 native_tarot_timing_all_five_methods：1/1 通过。
**正式回归**：cargo test --lib 全库 **162/162 通过、0 失败、0 ignored**；TypeScript tsc --noEmit **通过**；前端六个既有定向文件 Vitest **39/39 通过**。全量前端测试及 Windows/Android 安装包和真机仍未验收。

未完成：其它历史牌组、Lenormand/Kipper/Sibilla 等、马赛对读/牌面视线、全量导出、前端完整操作界面及 Windows/Android 安装包设备验收。计时“五种方法”对齐不等于所有塔罗技法已完成。

本次五法独立于前一阶段的 Opening of the Key；按用户要求完成验收后独立 git commit 并推送同一远端分支。
