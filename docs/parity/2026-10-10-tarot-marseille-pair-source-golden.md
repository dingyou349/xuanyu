# 星阙塔罗马赛对读：原版 JavaScript → 原生 Rust

日期：2026-10-10；开发分支 codex/rust-backend-parity。
原始只读源文件：Horosa-Web-App-comprehensively-improved-Windows / astrostudyui/src/components/tarot

## 本阶段移植范围

生产代码 web/src-tauri/src/tarot_pair_engine.rs：真正逐牌、逐对计算，运行时只引用原版书写的 gaze/major-couple 静态常量，不读取预计算 golden 测试结果。

- 十进对 decadePartner：0↔21、1..10↔11..20；反复使用原版马赛编号（力量=XI、正义=VIII），而非 RWS 号码。
- 和21 sum21Partner：每张大牌 n↔(21-n)，如与十进伙伴相同不重复报告。
- 七组原版定义的配偶牌，分别检测相邻与阵内任意两张大牌。
- 度值 degreeOf 与 degreeRelation：同度共振、+1 进化、-1 退行，原版动静张力文案精确保留；愚者/世界/宫廷不强造度值。
- 牌面视线 gazeInteraction：只读原版 cardNotes.gaze 的方向事实，分左右牌、正面观者，原版无注则保持 null。
- 支持原始 CORE78＋第 79 张可选空白牌，顺序、重复与任意长度输入都符合原版行为（原生公网接口限制输入至 79 项）。
- reading-core 在真实抽牌之后动态给出 pairs；tarot/marseille-pairs 原生 RPC 可单独按 cardIds 调用。get_backend_info 增加 tarot_marseille_pair_reading；完整 calculate_chart("tarot") 不开放，避免冒充其它尚未对齐牌系。

## 独立原始输出对照

生成器 scripts/import-tarot-pair-oracle.mjs 运行原版 engine/pairReading.js、engine/reading.js、decks/marseilleMeanings.js 和 decks/cardNotes.js（esbuild 仅用于加载原模块、Node crypto 仅为依赖适配）；源码 SHA256：

- engine/pairReading.js：93aaafbf6b144e95b9f931bbed88888b9d42fed25ce28dca36d1ea46f03055ef

写出只读事实字典 web/src-tauri/src/tarot_pair_rules_original.json 与仅测试读取的 web/src-tauri/test-data/tarot-pair-original-oracle.json。

生成命令：

node scripts/import-tarot-pair-oracle.mjs "<original>/astrostudyui/src/components/tarot"

原始 golden：
- **6241/6241** 全部有序两牌：79×79，完整结果 majors / adjacent / couples 逐字段一致；
- **11/11** 特殊牌列：空牌列、全部22大牌、全部78牌、含空白牌、重复牌、高密度配偶命中；
- **192/192** 真正 buildReading：4 个核心牌系×4个种子×6种牌阵×两种空白牌设置；
- Rust 专项 cargo test --lib tarot_pair_engine：4/4 通过；
- 原生端到端测试 native_starque_marseille_pairs：1/1 通过，包含与动态 reading-core 组合一致性、非法 cardId 报错、完整塔罗入口仍禁用。

**最终回归实际通过**：全量 `cargo test --lib` **167/167、0 失败、0 ignored**；前端定向 Vitest **39/39**；TypeScript tsc --noEmit 通过。尚未运行全量前端套件及 Windows/Android 安装包真机验收。未完成的牌组：Lenormand、Kipper、Sibilla、Visconti、Etteilla、Minchiate 等，以及导出/终端 UI、其他原版扩展读法，不得因此宣称全部技法对齐。

按用户要求：每阶段独立 git commit，再 push 到 origin/codex/rust-backend-parity。
