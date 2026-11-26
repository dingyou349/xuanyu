# 星阙塔罗核心报告尾段：Rust 原版验收

分支：master；日期：2026-10-11。

新增 `tarot_report_tail_engine.rs`，将原版 `reportText.js` 的生命牌、流年牌、开钥五操作摘要与单张牌阵尾句动态接入 Rust。核心塔罗四牌组最终 `reportPreview` 包含综览、逐牌详解、综合断语、定局、对读及条件性尾段。

原版验证脚本：`scripts/import-tarot-report-tail-oracle.mjs`，实际执行 `engine/reading.js` 和 `engine/reportText.js`，仅对 SHA256 提供等价兼容桥。测试数据位于 `web/src-tauri/test-data/tarot-report-tail-original-oracle.json`，只在 Rust 测试中读取，使用 Git LFS 跟踪。

**1440/1440** 组完整报告全文逐字相同，涵盖四核心牌组、五种牌阵、四种种子、九套含出生信息与指示牌设置、澄清牌开关。包含生命牌 1176 例、开钥 144 例（48 个缺失指示牌错误、96 个真实操作）、单张尾句 736 例。实际动态 `reading.ook` 也单独对照。

新增 `completeCoreReportAvailable=true` 仅表示 RWS、TdM、Thoth、Golden Dawn 四套核心牌的确定性文本已经全段源码对照；全局 `completeReportAvailable=false` 与 `fullReadingAvailable=false` 仍保留。其他神谕牌系统一报告、AI/PDF 导出、前端页面及真机测试尚未完成。

专项 Rust 测试 2/2、原生 RPC 1/1 通过。**最终全库验收：Rust cargo test --lib 200/200 通过、0失败、0 ignored；TypeScript tsc --noEmit 通过；六个前端定向文件 Vitest 39/39 通过**（非前端全量套件）。
