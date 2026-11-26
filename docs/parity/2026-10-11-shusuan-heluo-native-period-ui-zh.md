# 河洛理数数算原页：真实 Rust 十二大限／流年月日 UI 交互接线（2026-10-11）

基于 master `fc22f75` 已通过的 **1,482 组星阙原版**河洛动态选运 Rust 后端 `shusuan/heluo-select-period`。本阶段是**现有数算页面内的 UI 交互**，不新建第二工作台或路由。

## 完成的实际交互

- 在 `ShuSuanBoard.tsx` 里 activeSchool === `heluo` 时直接渲染 `shusuan/HeluoNativePeriodPanel.tsx`，依旧保留原有左侧设置、右侧技法导航和底部快捷条；其他技法走此前的组件，不覆盖参评数等会话正在进行的改动。
- 根据真实 chart.params / chart.result 四柱初始化（仅接受真正合法、天干地支阴阳符合六十甲子的输入）。如果没有真实四柱，原页四个输入框要求用户确认，**不通过公历日期凭空拼一组干支**，也不回退固定示例排盘。
- 左侧原「取数法」`pair/single` 进入真实计算；本页可配置三元寄宫/旧寄宫、三至尊变法、乾坤纯卦异本、阳令/阴令和按月支自动推定、应爻/逐爻流年、应爻校准/旧版累变流月。
- 十二大限（0..11）、段内流年（实际年份、虚岁）、流月 1..12、源原版拟制流日 1..30 每次切换均传入原生后端 `invokeChartRpc('shusuan/heluo-select-period',{params:...})`，从 Rust 返回的真实 `reading/daYun/selected/texts` 展示结果，而不是前端独立推演或使用本地 JSON 直接返回。
- 四级原版全文浏览：大限、流年、流月、流日对应六十四卦的卦辞、卦义、总诀、动爻爻辞、爻象、爻解，可复制完整文字报告。使用当前项目 AppleSelect、现有中栏及配色，不另外发明 UI。
- Tauri 不可用时禁用计算并显示具体状态；合法参数以外禁用操作；`ResultCode`、12 段、四级选运形状、能力标志不满足时拒绝展示成功盘；所有请求有 epoch 保护防止旧响应覆盖新选运。点击原生排盘前不会自行显示一个假成功结果。
- 原左侧 `五寄中宫` 下拉框之前只有硬编码值与空 onChange，现已移除该无效操作；真实寄宫参数在**同一页**的河洛原生选运面板调整。

## 真实源 UI 合同验收样本

`scripts/import-shusuan-heluo-native-ui-source.cjs` 使用 esbuild **真正执行**
`.data/pc-build-spike/src/utils/heluoLocal.js` 的起命、大限、流年、流月、流日算法，并结合实际星阙
`heluoTiaowen.json` 的完整 64 卦原文，生成小型仅供 UI 合同测试使用的五组原版源结果：
`web/tests/fixtures/heluo-native-period-original-ui.json`。

这些是测试 mock 的原版真值，不是实际用户运算的 mock；生产 `HeluoNativePeriodPanel` 永远通过 **Tauri chart_rpc Rust** 获取结果。保留 `fc22f75` 既有的 1,482 组原版后端黄金及 Rust 回归。

新增 `web/tests/shusuan-heluo-native-period-ui.test.tsx`，测试：
1. 从现有 chart 仅接受有效四柱、不虚构；
2. 真参数传给后端且展示原始 source;
3. 变年、变月、变日发起新原生 RPC 并更新爻文；
4. 非 Tauri 浏览器及缺四柱时不提供假排盘；
5. 错误形状被拒绝；
6. 异步旧回包不会覆盖较新选择；
7. 真正嵌入原 ShuSuanBoard 单页并保留导航；
8. 从未实现的另一数算技法通过九技法竖栏切换到河洛，确认同一页面有且仅有一个可工作的「五寄中宫」下拉菜单。

参评数既有 UI 测试 `web/tests/shusuan-canping-native-output.test.tsx` 同时执行，保证不影响其他数算门派。

## 尚未全功能完成

- 本次未移植其他八项数算全部 Rust 算法，不宣称 `calculate_chart(kind='heluo')` 外层通用服务已端到端开放；使用原生专属 RPC 在现有数算结果页中起命，不改变原有模块入口。
- 四柱来自已核实的现有结果或人工录入，**还缺出生日期、地点、时区到四柱的完整原生自动预填**；避免使用错误公式充当完成。
- 原版流日一个月固定 30 日的示意模型，不等于已完成真实农历大小月及日期映射。节气/取化工由上一阶段的独立接口支持，尚需与整套显示 UI 的对应栏目联动。
- 本次没有 Android/iOS 设备安装实测；系统分享/复制能力取决于设备剪贴板权限。并行 UI 未提交文件经选择性 staging 完整保留，其他数算门派的修复成果不混入本次提交。

本阶段只有新独立原生 UI 子组件、单页入口的**两处最小差异**、清理无效旧左栏选项、真实原版 UI 测试源脚本与测试/中文文档加入本次 Git commit。
## 本阶段最终测试记录
- 河洛前端真实源交互测试 `shusuan-heluo-native-period-ui.test.tsx` **8/8 通过**。
- 与开发中参评数的 `shusuan-canping-native-output.test.tsx` 并测，**共 11/11 通过**，不覆盖该文件。
- TypeScript `tsc --noEmit`：**通过**。
- Vite 正式生产构建：**通过**，仍有项目原有动态/静态导入和较大 chunk 告警。
- 5 组真实星阙原版前端合同输出可确定性重生成，SHA-256：`1AC7DEE23432F698184773B35FC74641A6CC5545337A63CA79B1CFB862C87131`。
- 本阶段未改变 Rust 算法；沿用上阶段 `fc22f75` 的 **239/239 Rust 全库通过**和 **1,482/1,482 源原版选运金标对齐**。这不是本阶段重新跑的全库测试。
- 前端模拟原生接口合同测试不能替代真机 Tauri 设备验收；真机 IPC 尚未实测。
