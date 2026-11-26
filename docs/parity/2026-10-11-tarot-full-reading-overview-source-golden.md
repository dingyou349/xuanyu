# 星阙完整塔罗排盘对象及报告「牌阵综览」源码级 Rust 验收

日期：2026-10-11；仓库 horosa-mobile；分支 master。

## 实际完成的边界

新增 web/src-tauri/src/tarot_reading_envelope.rs，通过 Rust 真正洗牌/抽牌和已逐项源校验的牌义、组合断局、综合摘要、马赛对读与开钥计算，动态还原 engine/reading.js::buildReading 在四套核心牌组上的全部 **18 字段**：
deckId、deckTitle、deckCaps、spreadType、spreadTitle、seed、question、settings、significator、draws、summary、lenormand、ook、firstReversal、pairs、bottomCard、restIds、cutCard。

- 原始设置按星阙 resolveSettings 的枚举白名单、默认值和 JS 布尔转换归一，完整保留全部25项有效设置。
- 原生抽牌结果还原为原版完整卡对象，而非只给 cardId；横置 crossed 只在原版需要时存在，尊位 dignity 属性按原版开关出现或省略。
- 指示牌、牌底、切牌均由已校验的 native SHA256 洗牌实时生成，不把源 golden 当运行时答案。
- 使用原版 deckRegistry 的静态牌组注册表、cardSchema 中各卡的静态名称和 reversalModes 的标签事实，以 Rust 动态生成 engine/reportText.js::buildReadingText 首段 [牌阵综览]，包含牌组、牌阵、种子、有效设置、非缺省读法、问题、指示牌、首张逆位、底牌与切牌原版文案；空牌阵严格返回原版「尚未抽牌」提示。
- 新增 native RPC tarot/complete-core-reading。返回 Result.reading（完整18字段）、Result.reportOverview（综览）、Result.completeReadingEnvelope=true、Result.completeReportAvailable=false、Result.fullReadingAvailable=false。
- get_backend_info 新增 tarot_complete_core_reading_envelope_and_report_overview。完整 calculate_chart("tarot") 仍为 pending，因本阶段未实现后续 [逐牌详解]、[定局]、[对读] 完整文本和 AI/导出/全部UI，不假称整体塔罗已完成。

## 原始源码实际执行的黄金对照

生成器 scripts/import-tarot-full-reading-overview-oracle.mjs 通过 esbuild 加载并执行原版 JavaScript buildReading 和 buildReadingText，node-forge 接口仅替换为 Node crypto SHA256 兼容桥，未代算结果。

源源码 SHA256：
- engine/reading.js e2df0c8c5cb90f4140178e832950e873527b881ba54fd72d4e39d0d3407c78cb
- engine/reportText.js dac199134a0ec7d5363aedf674c5046939faf3e3d20f327f824415c40ed8d7c8
- engine/deckRegistry.js f996243459f3df496af769cc0d8ffafdb34576b435608ec5e27897ca0e5d02d5
- engine/cardSchema.js 1036fa6996fb83bea72ff9bfa87b46f674673d25949aa9b41f5182122ddfe12b
- engine/reversalModes.js 0c3f6959dfcaf7b30af5aa62044aefcc51c5473290fb069ee9082631481b9464

生产静态事实：web/src-tauri/src/tarot_reading_envelope_original.json，仅包含原始牌组元数据、各卡显示名、逆位模式标签，不包含动态源预测结果。
仅测试阶段读取：web/src-tauri/test-data/tarot-complete-overview-original-oracle.json（使用 Git LFS 保存）。

重生成：
node scripts/import-tarot-full-reading-overview-oracle.mjs "<original>/astrostudyui/src/components/tarot"

**576/576**：四核心牌组 RWS、tdm、thoth、golden_dawn × 6种牌阵 single/three/celtic/first_reversal/opening_of_key/major_causation_7 × 4种子 × 6套设置。

每组都逐字段核对18字段的完整原版构造对象和「牌阵综览」文本全字符串等价，包括三指定逆位、空白、尊位、开钥、指示牌、横置、所问、底牌/切牌、首逆无结果、全设置字段。

专项 Rust tarot_reading_envelope：2/2 通过；原生 RPC native_starque_complete_reading_envelope_and_report_overview_rpc：1/1 通过，覆盖四副牌和无牌阵的严格边界。

**最终真实回归结果**：cargo test --lib **191/191 通过，0 失败、0 ignored**；六个前端定向测试文件 Vitest **39/39 通过**；TypeScript tsc --noEmit **通过**。未执行全部前端测试套件、Windows/Android 安装包构建与真机验收。阶段文件独立提交推送至 origin/master，保留其他工作区未提交文件。
