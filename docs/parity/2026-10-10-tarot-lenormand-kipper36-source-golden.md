# 星阙原始 Lenormand / Kipper 36 张：Rust 源码对齐

日期：2026-10-10。工程 horosa-mobile，分支 codex/rust-backend-parity。

## 原始源及 SHA-256

原始只读目录：Horosa-Web-App-comprehensively-improved-Windows / astrostudyui/src/components/tarot

- decks/lenormand.js: ea5b2480a9cb50247cab266609f99adefa6f092855fbeda1c9413dc0f30277bd
- decks/kipper.js: 5c336658aad55e0a60c9ea7ff6198d86ece72adf39d24258a707eb13ab6425c1
- engine/lenormandReading.js: 9ed83628e299428a03598a571b47e6ec725ca624793c8455886ca8566cb3681d
- engine/reading.js: e2df0c8c5cb90f4140178e832950e873527b881ba54fd72d4e39d0d3407c78cb

新增真正参数化 Rust：web/src-tauri/src/tarot_oracle36_engine.rs。原版36张牌名/关键词/扑克及极性从源代码导入 web/src-tauri/src/tarot_oracle36_source.json（只含原始静态规则；不含任何固定排盘或翻牌结果）。

支持 Lenormand 雷诺曼、Kipper 基帕各 36 张；支持 single / lenormand_3 / lenormand_box9 / grand_tableau 四种原始牌阵。每次使用真实 SHA256 Fisher–Yates 洗牌、原版牌位/恒正标志计算，九宫盒、主题修饰词成句、大牌阵宫位、男女指示牌、过去/未来/上/下行列、镜像、跳马、四角。Kipper 使用本人主牌 01/02 和编号宫位，绝不套用 Lenormand 男人28/女人29及骑士到十字的36宫名。

包括原始余牌序、可选底牌和切牌。只开放部分原生 RPC tarot/oracle36-reading 和能力标志 tarot_lenormand_kipper_oracle36；完整 tarot 仍为 pending，fullReadingAvailable=false，绝不宣称整个塔罗项目已完工。

## 独立源结果黄金验收

生成器 scripts/import-tarot-oracle36-source.mjs 经 esbuild 装载并真正执行星阙原版 JavaScript buildReading、grandTableau、box9、pairString。保存原版结果到 web/src-tauri/test-data/tarot-oracle36-original-oracle.json，仅在 Rust cfg(test) 读取。生产核心每次自行计算。

源生成命令：

node scripts/import-tarot-oracle36-source.mjs "<original>/astrostudyui/src/components/tarot"

- 112/112 真实 buildReading：两副原始36张×四原始牌阵×七种子×底牌/切牌双设置，源牌位、每张卡完整对象、Lenormand 读法、剩余牌、底牌、切牌逐字段全等；
- 20/20 Grand Tableau：两副牌、不同顺序、8/9列、部分缺失男女指示牌、短排全对象的行列、镜像、跳马、宫位及四角全等；
- 10/10 九宫盒/成句边界：长度0/1/3/9/12，包括未定义中心必须省略的原版 JS JSON 语义；
- cargo test --lib tarot_oracle36_engine 专项 4/4 通过；
- 原生 RPC 端到端 real_lenormand_and_kipper_native_oracle_36_rpc 测试 1/1 通过。

**全库实际结果已验证：cargo test --lib 172/172，0 失败；TypeScript tsc --noEmit 通过；前端六个定向 Vitest 文件 39/39 通过。** 尚未运行全量前端套件、安装包及真机验收。未完成的技术：Etteilla/Sibilla/52张/74张/Visconti/Minchiate 及其特殊读法、全量塔罗导出和完整 Tauri/Android UI、真机验证。每个阶段独立完成、源输出验收、提交并推送。
