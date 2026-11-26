**后续进展（2026-10-10）：**原文“开钥未完成”是本文件产生时的阶段状态；Opening of the Key 已另行完成 Rust 五操作与 78/79 张源输出验收，见 docs/parity/2026-10-10-tarot-opening-of-key-source-golden.md。其它塔罗功能仍未齐全。

# 星阙原始输出 → Rust：塔罗三轨牌义、十三逆位、八种定局

日期：2026-10-10
参考项目：Horosa-Web-App-comprehensively-improved-Windows
参考目录：astrostudyui/src/components/tarot

## 已实际移植并通过星阙源码级验收

1. web/src-tauri/src/tarot_meaning_engine.rs 移植原 cardSchema.js 三条牌义轨：manual、waite、degrees，原马赛数字度源规则单独导入 tarot_degree_rules_original.json，生产运行中 Rust 按牌自行计算文本。
2. 移植十三逆位模式 stored / blocked / internal / opposite / reduced / excess / delayed / projection / misuse / negation / breakthrough / re_words / retreat，保留愚人、正义、王牌退前十、宫廷牌特殊分支。
3. 星阙原始程序对 78 张牌及第 79 张可选空白牌、三轨、十三逆位（附两种非法模式回退）、正逆两态：7110/7110 条全文一致，不是人工编制文本。
4. web/src-tauri/src/tarot_verdict_engine.rs 移植 original verdict.js 八种 Yes/No、两种精华牌归约、宫廷牌含/不含数值、三张牌神智加法分组。星阙原始 buildReading 产生 800 组牌阵结果，Rust 各个结果逐字段一致。
5. web/src-tauri/src/tarot_draw_engine.rs 真实接入三轨、逆位、八定局、精华牌及三张分组；800 组完整 reading-core 的逐牌文字和定局输出与源端全等。此前 2560 组原始抽牌/尊位/结构统计、71 牌阵 429 例、319 组洗牌均持续通过。
6. 原生部分接口 tarot/card-meaning、tarot/verdict、tarot/reading-core；新增能力标志 tarot_meaning_core 和 tarot_verdict_core。用户的整套 tarot 图盘入口仍未开放，fullReadingAvailable=false、interpretationReady=false，不用示例充作算法。

## 原版源码 SHA-256

- cardSchema.js: 1036fa6996fb83bea72ff9bfa87b46f674673d25949aa9b41f5182122ddfe12b
- marseilleMeanings.js: fe32ff1a9d7f03eb4d4b337b493c00a33c993ba269de12fe0e9f5fb07215f7a4
- reversalModes.js: 0c3f6959dfcaf7b30af5aa62044aefcc51c5473290fb069ee9082631481b9464
- verdict.js: bad794fa36e95d4ce2077ba580c3b1509808e600be2936a0106ecbc7d295900c

独立源运行生成器：scripts/import-tarot-meaning-oracle.mjs，调用 esbuild 执行星阙原始 JS（Node crypto 仅作为 node-forge 的 SHA-256 接口适配）。
测试-only 源输出：web/src-tauri/test-data/tarot-meaning-original-oracle.json。
生产静态规则数据：web/src-tauri/src/tarot_degree_rules_original.json（只有马赛源规则，不含动态结果）。

## 验收与残留

本轮 cargo test --lib tarot_ 专项 **11/11 通过**，含新增原生跨接口调用回归。**最终全库 cargo test --lib：152/152 通过、0 失败、0 ignored**；TypeScript tsc --noEmit 通过；既有前端六文件专项 Vitest **39/39 通过**。这不是全量前端套件或真机安装包验收。

仍未完成：Opening of Key 全五阶段、全部其他牌组/Lenormand、特殊计时/盖牌解释、全量牌义图像及报告、完整原生 UI 以及 Android/Windows 设备验证。其他命理和占术技法不因为塔罗局部通过而视作完成。

与上一轮结果衔接：docs/parity/2026-10-10-tarot-reading-core-source-golden.md。
