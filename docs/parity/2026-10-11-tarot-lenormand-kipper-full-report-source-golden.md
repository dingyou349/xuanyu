# 星阙 Lenormand／Kipper 36 张完整报告源码级 Rust 验收

日期：2026-10-11；仓库 horosa-mobile；分支 master。原版参考：Horosa-Web-App-comprehensively-improved-Windows 中 astrostudyui/src/components/tarot。

## 本阶段真正完成的原生功能

新增 `web/src-tauri/src/tarot_oracle36_report.rs`，按原版 `engine/reading.js` 和 `engine/reportText.js` 计算两套36张牌的18字段统一排盘对象及整篇确定性报告。复用此前经验证的真正 Rust 洗牌、36张牌池、九宫盒及 Grand Tableau 宫位／指示牌位置／贯穿线／跳马／四角逻辑，并补齐对应报告显示。

- 完整18字段，含牌组和牌阵、全部有效设置、原始逐张牌对象、摘要、雷诺曼分析、余牌序、底牌和切牌；没有把塔罗的指示牌能力强加给这两副牌。
- 原版设置白名单支持双牌组，新增真实三指定逆位和全逆位（显式开启后才生效）。尊位在真正抽牌完成后计算，Grand Tableau 男／女嵌套对象继承实际尊位，而不是在组合分析之后追加导致字段丢失。
- 原版报告段落顺序：牌阵综览、逐牌详解、综合断语、可选生命牌与流年牌、可选单张尾句、最后的专属「组合读法」。**原版这两副牌不生成塔罗的「定局」Yes/No 段，也不生成塔罗「对读」段。**
- 组合报告支持「成句(名词×修饰)」、九宫焦点及环绕、36张大牌阵男／女位置、男贯穿线、跳马／四角、前12宫位叠读；Kipper 不伪装 Lenormand 的专用宫名。
- 逐牌牌义来自源牌对象 keywords/meanings 和已有 Rust card_meaning，基于实际正逆和设置实时计算；摘要调用原生 summarize_source。原版非塔罗结构的占星栏严格呈「—」，牌名使用每张原版英文与中文名称。
- 新增 RPC `tarot/oracle36-full-report`，返回 `reading`、`reportPreview`、`completeOracle36ReportAvailable=true`。全局 `completeReportAvailable=false`、`fullReadingAvailable=false`、calculate_chart("tarot") 待完成，其他牌组、UI、AI/PDF 导出和真机尚未完成。

## 独立原版真实执行验收

生成器 `scripts/import-tarot-oracle36-full-report-oracle.mjs` 利用 esbuild+VM 真正执行原版 `buildReading` 与 `buildReadingText`，仅对 node-forge SHA256 提供 Node crypto 的等价桥接。原版哈希：

- engine/reading.js：e2df0c8c5cb90f4140178e832950e873527b881ba54fd72d4e39d0d3407c78cb
- engine/reportText.js：dac199134a0ec7d5363aedf674c5046939faf3e3d20f327f824415c40ed8d7c8
- engine/lenormandReading.js：9ed83628e299428a03598a571b47e6ec725ca624793c8455886ca8566cb3681d
- decks/lenormand.js：ea5b2480a9cb50247cab266609f99adefa6f092855fbeda1c9413dc0f30277bd
- decks/kipper.js：5c336658aad55e0a60c9ea7ff6198d86ece72adf39d24258a707eb13ab6425c1

重新生成：`node scripts/import-tarot-oracle36-full-report-oracle.mjs "<original>/astrostudyui/src/components/tarot"`。

仅测试读取的黄金集：`web/src-tauri/test-data/tarot-oracle36-full-report-original-oracle.json`（Git LFS）。**320/320** 组真实原版输出的18字段阅读对象及整篇报告逐字段／逐字严格相等：2牌组×4牌阵×5种子×8设置，包括各80组三张、九宫、大牌阵，出生资料、强制逆位、三指定逆位、尊位、底牌／切牌及非法非塔罗指示牌场景。Rust 运行时绝不加载动态黄金答案。

专属 Rust 回归 2/2 通过，原生 RPC 1/1 通过。**最终真实回归：Rust cargo test --lib 203/203 通过、0失败、0 ignored；TypeScript tsc --noEmit 通过；六个前端定向文件 Vitest 39/39 通过。**未运行前端全量套件、应用打包或 Windows/Android 真机。
