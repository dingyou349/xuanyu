# 2026-10-13 奇门遁甲：全局速览与八宫全原典 Rust 候选移植（本地 docs，不入 Git）

## 本轮改动

- 新增 `scripts/generate-qimen-bagong-rust-source.cjs` 从未修改的 Windows `DunJiaBaGongRules.js` 抽取原典六张静态文字表，生成纯 Rust `qimen_bagong_tables.rs`；**342 条**完整原文，分别为吉格31、凶格31、十干克应81、八门克应64、奇仪主应71、八神八门64。附 `--check` 精确检查内容/顺序，**不生成测试 JSON**。
- 新增 `qimen_bagong_native.rs`：以真实九宫及四柱计算吉格、凶格原版逐宫判定；八宫详解、八宫克应、门方演卦、值符值使、全局速览/九遁/六害统计，全段全文组装；独立的原版源码字段规则，不查金标结果。
- `qimen_native_exegesis.rs` 暴露内部纯 Rust 64 卦名称函数供八宫复用。
- `qimen_bagong_native::complete_source_snapshot` 拼装非金函五公开家的所有原版16个全文区块；生成独立真 Windows 全文1,650例的八宫、克应、速览、整篇快照 Rust 逐字单测，但按用户要求**还没有执行**。
- `qimen_native_pan.rs` 仅在 debug 明确 `_qimenNativeTextPreview=true` 时返回候选段与候选全篇；正常生产结果仍只使用之前已经源验证的三段，未将本轮未经编译的代码冒充已验证的生产文本。

## 本轮非 Cargo 检查

- 原版静态法表六组共342/342，与新 Rust 源精确匹配；可随原版同步重新生成/审计。
- 未修改 PC 黄金样本中年/月/日/时/刻共1650例，16个章节顺序与存在性均确认。
- 原版吉格31、凶格31名称在新 Rust 条件规则中全部覆盖（**静态审计，尚非条件逐例验证**）。
- `rustfmt --edition 2021` 解析新 Rust 文件成功；`tsc --noEmit` 和四组相关前端 Vitest **24/24通过**，包含既有PC全盘全文原版对照。
- **未执行 cargo check/build/test、Rust 1650源逐字测试及全库回归**；用户明确要等整个一级模块所有移植后统一编译。这批纯 Rust 全篇结果和前次旺衰/法奇门候选的真实对齐度仍属未知，不得作为 1650/1650 Rust 已通过证据。

## 未闭合工作

- 全篇/八宫/法奇门候选需要集中 Rust 编译修错与实跑原版1,650全文逐字 Golden（很可能需要根据差异调整细节），通过后才升级生产文本，不能靠前端 JS 对照替代。
- Windows 老历史案例格式、保存/恢复/导入/导出全组合最终核销。
- 不安排跨端实机；docs 和测试生成 JSON 不加入 Git，其他Android/数算文件不动。
