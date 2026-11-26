# 星阙塔罗完整报告正文第一阶段：逐牌详解与综合断语

日期：2026-10-11；仓库：horosa-mobile；开发分支：master。只读原始项目：Horosa-Web-App-comprehensively-improved-Windows/astrostudyui/src/components/tarot。

## 真实 Rust 移植

新增 web/src-tauri/src/tarot_report_detail_engine.rs，真正在 Rust 计算源报告 engine/reportText.js 的 [逐牌详解] 和 [综合断语]，包含：
- 逐张原牌位号、牌位名、位置含义与元素槽标记；
- 四副核心78张牌各自的显示名与占星对应行，支持 A/B/C 变体、现代行星附注、宫廷两种元素体系及两种星座体系；
- 根据牌面实际正逆、三轨牌义和全部十三种逆位模式动态计算原始含义文本，带原始牌义对象而非静态预测字符串；
- 尊位、交叉横置、真实大牌加盖小牌以及每张小牌本次逆位状态；
- 综合断语的花色数量、元素主导、正逆位比、大牌比例、重复数字、三态分布、行星线、星座聚集和四要素互动，按原版综合统计字段实时生成并精确拼接。
- 之前的统一排盘对象新增真实大牌加盖 overlay 链：从相同种子原生洗牌结果取得原始牌底剩余顺序、逆位标记；保持洗牌后指示牌剔除和已使用牌序的一致性。不会使用报告 golden 输出作为生产数据。

静态 per-card astrology/view dictionaries 来自原始 cardSchema.astroLine 在固定卡片和视图参数上的事实数据（并不包含任何 seed、动态盘、统计、抽牌组合或报告文字）；放入 web/src-tauri/src/tarot_report_card_fact_original.json，所有本次真实随机盘牌位、组合结构、牌义与综合断语在 Rust 运行时动态生成。全表只有展示事实，可由原版源码重新生成。

原生 RPC tarot/complete-core-reading 现另外返回 Result.reportDetail 和 Result.reportPreview（综览和正文合并）；仍有 completeReportAvailable=false、fullReadingAvailable=false，主入口 calculate_chart("tarot") 仍 pending。页面 [定局]、[对读]、[开钥]、[生命牌]、雷诺曼组合和完整 AI/导出、原生移动端界面尚未完成，未宣称完整报表已上线。

## 原版真实运行的源代码黄金

脚本 scripts/import-tarot-report-detail-oracle.mjs 真正 esbuild+VM 运行星阙 buildReading、buildReadingText 和 cardSchema.astroLine；bridge 只提供 node-forge SHA256 的 Node crypto 同值接口，不代算报表。

原始源码版本 SHA256：
- engine/reading.js e2df0c8c5cb90f4140178e832950e873527b881ba54fd72d4e39d0d3407c78cb
- engine/reportText.js dac199134a0ec7d5363aedf674c5046939faf3e3d20f327f824415c40ed8d7c8
- engine/deckRegistry.js f996243459f3df496af769cc0d8ffafdb34576b435608ec5e27897ca0e5d02d5
- engine/cardSchema.js 1036fa6996fb83bea72ff9bfa87b46f674673d25949aa9b41f5182122ddfe12b
- engine/reversalModes.js 0c3f6959dfcaf7b30af5aa62044aefcc51c5473290fb069ee9082631481b9464

生成指令：
node scripts/import-tarot-report-detail-oracle.mjs "<original>/astrostudyui/src/components/tarot"

源动态测试对照：web/src-tauri/test-data/tarot-report-detail-original-oracle.json（仅测试读取，生产端绝不导入）。共 **768/768** 个原始排盘及完整正文字符串严格相等：4 核心牌组 × 6种牌阵 × 4种种子 × 8组设置。测试比较 [逐牌详解] 至 [综合断语] 末尾的完整原文，而不是只检验是否包含几个标题；另外逐个比较完整原版加盖对象，包括4个真正触发加盖的案例。

Rust 专项 cargo test --lib tarot_report_detail_engine：2/2 通过。
RPC 原生端到端 native_report_detail_and_synthesis_source_rpc_four_decks：1/1 通过。

**最终真实全库验收**：cargo test --lib **194/194 通过、0失败、0 ignored**；TypeScript tsc --noEmit **通过**；六个既有前端定向文件 Vitest **39/39 通过**。尚未运行全量前端套件、Windows/Android 安装包或真机验收。每阶段代码只在本地 master 独立提交并 push origin/master，不覆盖用户其他未提交文件。
