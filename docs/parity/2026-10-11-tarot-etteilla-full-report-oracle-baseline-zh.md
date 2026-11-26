# Grand Etteilla 原版完整报告验收基准（阶段性）

日期：2026-10-11；项目：horosa-mobile；目标分支：master。

## 本阶段完成

- 新增 `scripts/import-tarot-etteilla-full-report-oracle.mjs`，通过 esbuild 和 VM 执行星阙原版 `engine/reading.js` 与 `engine/reportText.js`，不调用 Rust 待验证实现来生成预期值。
- 新增原版黄金数据 `web/src-tauri/test-data/tarot-etteilla-full-report-original-oracle.json`。覆盖 7 种源牌阵、3 种随机种子、4 类设置和澄清牌开关，共 168 个报告案例（84 种唯一排盘）。提供原始源文件 SHA256 供追溯。
- Rust 增加基于新黄金数据的独立回归，逐字段对比 9 个核心排盘字段，并确认完整报告包含实际逐牌详解段落。
- 独立核验原版输出时，Etteilla 报告仍由原版报告渲染器输出，存在对 RWS 牌名及部分占象解释的引用。后续 Rust 必须以真实原版输出为最终依据，不自行“优化”语义。

## 验收边界

本阶段只建立并测试 Etteilla 完整报告源真值基准；**没有完成 Rust 完整报告渲染，也没有开放 completeReportAvailable**。下一步需要在原生 Rust 内实现报告各段，再对 168/168 条报告文本进行严格逐字比较；通过后才可宣布该牌系完整报告对齐。保留原先 462 条排盘测试，不减少既有覆盖。

## 重生黄金数据

`node scripts/import-tarot-etteilla-full-report-oracle.mjs "<星阙原版根目录>/astrostudyui/src/components/tarot"`

该命令必须指向包含原版 `engine/reading.js`、`engine/reportText.js` 与 `decks/etteilla.js` 的真实源码目录。
