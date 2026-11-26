# 数算·邵子参评逐岁流年原生对齐验收（2026-10-11）

## 基线与范围

- Git 基线：`master` 上的 `23b1824`；本次改动在其后独立落地。
- 原版算法：星阙 Windows 的 `canpingLocal.js::liunianSeries`，在本地原版源码快照 `.data/pc-build-spike/src/utils/canpingLocal.js` 中可读；原版只作独立真值参考，不在产品运行时调用 JavaScript。
- 对照样例：`web/src-tauri/test-data/shusuan-canping-annual-source-oracle.json`，由已有原版 JS 导出脚本 `scripts/import-shusuan-canping-source-oracle.cjs` 在此前阶段生成，14 组 × 36 个岁次，共 504 个流年行。当前阶段比对 **完整 JSON**，不只抽取数字字段。
- 本轮未能重新执行原版导出脚本（运行环境安全拦截）；因此此次证据是与既存真实原版输出的一致性，不声称已重新生成独立样例。

## 本轮实际移植

1. `shusuan_canping.rs` 加入 `liunian_series`、`annual_from_calculated` 和 `calculate_series_chart`。先调用原生参评本命算法，再以 **实际起运岁数** 按十年分段定位九步大运，补上太岁支、干支年、顺逆数、原版诗文、实际大运区间等全部源字段。
2. `chart_rpc("shusuan/canping-liunian-series", {params})` 路由至 Rust 真算法；支持完整四柱入参及由出生时间、时区、经纬度实时推得的 Rust 八字输入，拒绝示例填充。
3. 参评中心盘加入原生逐岁流年面板：允许选择 1–120 虚岁，滚动查看逐年数值及按岁展开原版条文；非 Tauri 环境和畸形原生响应明确失败。
4. 新增源字段全 JSON 对照、真实生辰与 RPC 对照、前端调用／无原生服务／畸形响应三类测试。

## 验证入口

- Rust 参评专项：`cargo test shusuan_canping::tests --lib`（含 14 组原版逐岁流年对验）。
- Rust 全库：`cargo test --lib`。
- 前端专测：`pnpm --dir web exec vitest run tests/canping-annual-native-panel.test.tsx tests/shusuan-canping-native-output.test.tsx`。
- 前端类型检查：`pnpm --dir web typecheck`。

**注意**：本次仅关闭「参评逐岁流年序列」缺口，不代表数算其他八项、印度占星、紫微斗数、八字、西洋占星、七政四余已全面对齐。巨大 Android 星历二进制仍未纳入 Git；移动端完整打包与实机验收是单独的发布门槛。

## 本轮验证实绩与现存失败

- 参评 Rust 专项：6/6 通过；覆盖独立原版 14 组全年序列、四柱原生 RPC；Rust 全库回归 **261/261 通过**。
- 参评移动端专项：6/6 通过；图标规范专项 5/5 通过；前端 TypeScript 检查与 Vite 生产构建通过。
- 前端全库并行测试尚未达到全绿：**1096 项中 1004 通过、92 失败，另有 11 个运行错误**。输出包括 5 秒默认超时及账户缓存请求 401 等现象。不能凭本轮专项通过推断这些失败均为运行环境或均与本轮无关；需后续逐文件隔离复验及修复。
