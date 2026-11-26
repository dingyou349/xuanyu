# 2026-10-13 奇门遁甲：Rust 16章节全文终验准备与标题边界缺陷修复

**用户约束**：先集中完成全技法移植、后一次统一 Rust Cargo 编译和原版 Golden 终验；本轮不执行任何 cargo 命令、不做跨端实机。docs 本地保留但不提交 Git，测试生成 JSON 不加入 Git。

## 确认并修复的真实缺陷
- Windows 源全文 `[奇门演卦]` 章节正文有“门方演卦：见[八宫详解]各宫……”；此前 Rust 待验测试直接 `.find("[八宫详解]")` 错将正文内嵌引用作为真正章节起点，导致后续八宫详解、演卦源截取错误。已修复为仅识别独立标题行 `\n[八宫详解]\n`。
- 修正 `qimen_native_exegesis.rs` 中值符值使演卦测试的源章节边界及 `qimen_bagong_native.rs` 中八宫全文源截取。
- `qimen_bagong_native.rs::complete_source_snapshot` 由匹配字符串是否出现的宽松校验改为**完整16个独占标题行的数量及顺序严格验证**，不能把正文引用充当独立章节。
- `scripts/audit-qimen-bagong-native-source.cjs` 静态真源验收改为真实独立标题行，每章恰出现一次且保持顺序，固定 1650/1650 原版五家案例。

## 本轮新增功能
- `web/src/platform/qimen/qimenNativeSnapshotDiff.ts`：基于同一次实时 pan 的JS原版全文与Rust调试候选全文，按16个标题物理行精确分段，报告章节状态/首个差异位置/源码与候选上下文；支持标题缺失、文本缺失及异常顺序，不修改生产全文。
- `web/src/renderers/QiMenNinePalaceBoard.tsx`：严格 **DEV + 原生调试候选结果已返回 + snapshotPendingGoldenVerification** 才出现可展开 Rust 全篇差异诊断，显示章节表、前五个差异上下文，生产打包与正式排盘展示不使用待验文本。
- `web/tests/qimen-native-snapshot-diff.test.tsx`：5个测试；1,650份真实 Windows 源全文16标题边界的自同一性检查、八宫详解单字差异、内嵌标题不误判、缺失标题拒绝、DEV页与正式盘隔离。

## 本轮真实验证
- 新增相关 Vitest 5文件24/24项通过；TypeScript tsc --noEmit 通过。
- Vite生产构建通过（历史大分包提示非阻断）。
- 342条原始释义源码静态核对精确一致；31吉格与31凶格名称包含；1,650份完整盘16标题均为独立完整顺序。
- rustfmt --emit stdout 仅解析新修改两个Rust文件；**无 Rust 编译、无cargo check/build/test、无新候选Rust全文1650/1650实际运行结果**。
- Python覆盖审查、Git diff check通过。
- 本轮只提交本技法源码与测试，保留其他Android和数算未提交文件，Docs及新JSON不提交Git。

## 当前仍未完成
- 非金函五家全篇Rust候选需在整体移植完后集中Cargo编译、修正 1650份原版完整全文逐字差异；通过前仍debug-only，生产沿用旧三段已证实的原生输出+JS表现层。
- 无实际跨端实机验证（明确排除），Windows全历史数据库穷尽格式验证仍未完成（已有代表性格式用例）。
