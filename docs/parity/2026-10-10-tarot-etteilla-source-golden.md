# 星阙 Etteilla 埃特拉 78 张牌系：Rust 真正源码对照

分支 master；原版只读源码 Horosa-Web-App-comprehensively-improved-Windows / astrostudyui/src/components/tarot。

## 已移植的实际原版规则

新增 web/src-tauri/src/tarot_etteilla_engine.rs。基于已完整源验证的 Rust 78 张核心洗牌、指示牌与牌阵运算，按原版 decks/etteilla.js 装载并动态组合 Etteilla 独立 78 张牌对象。

- 牌编号严格为 0..77，每张保留原版字段 etteillaNumber；
- 原版前 8 张的创世周 etteillaWeek 和本人指示牌标记 etteillaSig：库首=man、库第八=woman；
- 读取原版男女双指示牌模式 sig.mode=etteilla（male 0，female 7），与普通 manual / auto 指示牌并存，且在抽牌前从真正洗牌序列剔除；
- 支持原版 7 种牌阵：single、three、three_sit、horseshoe、celtic、relation、first_reversal；
- 原版逆位开关、全逆位 all、三指定牌 fingers3、首张逆位计数和解释、交叉横置、可选尊位、底牌、切牌、真实剩余序列；
- 大牌数量阈值触发小牌加盖时，依照真实洗牌中剩余顺序逐次抽取并使用来源朝向；
- 全部原始牌对象与马赛两牌解读 pairs 动态计算，不从原始黄金测试表返回固定值。
- Etteilla 原始 caps.blank 为 false，忽略 includeBlank 开关，避免误加79张牌。
- 部分原生入口 tarot/etteilla-reading 与 get_backend_info 能力标志 tarot_etteilla_78_dual_significator；全局 calculate_chart("tarot") 仍 pending，fullReadingAvailable=false。

注意：原版 Etteilla 明确声明自身没有完整的所有历史逐牌复原名义，本阶段也不声称复原了原版中不存在的其他历史资料；返回的是星阙实际定义并已逐字段对照的牌对象。

## 原版 JavaScript 执行并冻结正确输出

生成器 scripts/import-tarot-etteilla-source.mjs 真正执行原版 decks/etteilla.js 与 engine/reading.js，esbuild 仅用于打包并加载，node-forge 仅通过 node crypto SHA256 兼容桥接。

原始文件 SHA256：
- decks/etteilla.js 9b1a934c2ed695622d7df286f8d126da7f7b0e26c500c5c29ebfa65c2e474034
- engine/reading.js e2df0c8c5cb90f4140178e832950e873527b881ba54fd72d4e39d0d3407c78cb

生产源基础事实：web/src-tauri/src/tarot_etteilla_source.json。
独立仅测试黄金值：web/src-tauri/test-data/tarot-etteilla-original-oracle.json。

重新生成：
node scripts/import-tarot-etteilla-source.mjs "<original>/astrostudyui/src/components/tarot"

**462/462** 真正原版 buildReading 结果，与 Rust 逐字段相同：7种牌阵×6个种子×11种逆位、双指示牌、尊位、底牌、切牌、加盖参数组合；比对 draws 完整单牌元数据、姿态、crossed、dignity、overlay、restIds、significator、firstReversal、bottomCard、cutCard、pairs、ook/lenormand。

Rust 专项 cargo test --lib tarot_etteilla_engine：3/3 通过。原生 RPC 端到端 original_etteilla_dual_significator_native_rpc：1/1 通过（男0、女7、剩余牌67、牌位、边界守卫、完整主入口仍禁用）。

**最终全库真实验收**：cargo test --lib **184/184 通过、0失败、0 ignored**；TypeScript tsc --noEmit **通过**；六个既有前端定向文件 Vitest **39/39 通过**（并非前端全量套件）。未完成完整塔罗 UI/报告、其他古牌系（Visconti、Minchiate 等）、Windows/Android 安装包与真机联动测试。验收通过后按要求独立提交推送 master；不触及其他工作区未提交文件。
