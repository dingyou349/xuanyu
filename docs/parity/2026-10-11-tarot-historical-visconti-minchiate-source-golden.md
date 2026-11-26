# 星阙 Visconti-Sforza／Minchiate 历史扩展牌：原生 Rust 源码对齐验收

项目 horosa-mobile；分支 master；原版只读目录 Horosa-Web-App-comprehensively-improved-Windows / astrostudyui/src/components/tarot。

## 真正实现的范围

新增 web/src-tauri/src/tarot_historical_engine.rs。每次调用 Rust 原生动态执行：原版 SHA256 → mulberry32 → Fisher–Yates 洗牌，按原版 5 种牌阵位置及 caps 从真实 78/97 张牌池取牌；逆位开关／三指定逆位／全逆位（用户显式开启时）、凯尔特交叉横置、可选元素尊位、底牌、切牌及剩余牌序。真实大牌阈值下支持小牌加盖，但完全遵守原版源码只以严格 arcana==="minor" 选择加盖小牌的规则；Minchiate 的 minchiate_minor 不被擅自改写。动态计算原版马赛两两对读（王牌判据兼容 *_trump），并保持指示牌/空白牌/开钥不被两个原版 deck caps 允许的事实。

- **Visconti-Sforza**：源代码实际 78 张＝22 张 visconti_trump ＋56 minor，沿用基础 78 牌原名；元数据保存 Dummett A/B/C 三种地区顺序说明，但仅以源 deck 当前 C 标注，不伪造原版尚未实现的真正 A/B 洗牌重排。
- **Minchiate**：源代码实际 97 张＝41 minchiate_trump（21 基本大牌去女教皇＋4 德＋4 元素＋12 星座）和56 minchiate_minor。以逐张源对象 id/sid/arcana/原始文字执行，绝不改写为普通 78 张或主观补全未复原的佛罗伦萨年代编号。

新增 native RPC：tarot/historical-reading 与子能力标志 tarot_visconti_minchiate_historical，返回 fullReadingAvailable:false；完整 calculate_chart("tarot") 仍保持 pending，避免假装历史还原、报告和移动端 UI 均已完成。

## 原始源运行的黄金验收

通过脚本 scripts/import-tarot-historical-source.mjs 实际使用 esbuild 装载并执行原始 decks/visconti.js、decks/minchiate.js 和 engine/reading.js，使用 Node crypto 作为 node-forge SHA256 兼容桥接。原始源码哈希：
- decks/visconti.js: a6cf463679f43c0d4dca12189126d3543021a391ccd2bc233d0f70a89b31d61b
- decks/minchiate.js: a72df1473f87a5229231e010471bdad0d37a85295b3f1bbda4cb3bc43d526b08
- engine/reading.js: e2df0c8c5cb90f4140178e832950e873527b881ba54fd72d4e39d0d3407c78cb
- engine/spreads.js: e25f7b64cae9ae1503553899e1010a91347a0e2ba2783558974fbb7052c66499

源基础静态事实（非动态预测）：web/src-tauri/src/tarot_historical_source.json；仅 Rust 测试读取的源计算结果：web/src-tauri/test-data/tarot-historical-original-oracle.json。

重生成：
node scripts/import-tarot-historical-source.mjs "<original>/astrostudyui/src/components/tarot"

**720/720** 组原版 buildReading 完全逐字段匹配：两牌组各 360 组＝5种牌阵×6种种子×12种设置。校验原牌对象、位置、朝向、横置态、尊位、可选加盖、剩余牌、底牌、切牌、指示牌空值、马赛对读、开钥和雷诺曼空值。Rust 按输入参数真实实时计算，无运行时读取 golden 对照表。

**发现并修复真正源码边界**：Minchiate 添加的星座、元素、德性大牌 number=null；JavaScript 源中 21 - null 数值强转得到21，因而每张会生成世界补牌。Rust tarot_pair_engine.rs 现在只对显式 null 的大牌编号按源规则处理，缺失字段不假装数值；此前全部 6,241 对普通牌与其他塔罗方案的回归仍通过。

- Rust cargo test --lib tarot_：42/42 通过，覆盖全部历史/非历史塔罗回归。
- 原生 RPC native_historical_visconti_minchiate_source_rpc_78_97_guards：1/1 通过，含两牌池、尊位、横置、余牌、底牌、切牌、无效牌组/缺失种子守卫。
- **最终全库正式回归**：cargo test --lib **188/188 通过，0失败，0 ignored**；TypeScript tsc --noEmit **通过**；前端六个既有定向文件 Vitest **39/39 通过**。未在此轮执行整个前端测试集、Windows/Android 安装包与真机验收。

本阶段没有实现原源码并不存在的精确 15 世纪存世 74 张还原、Minchiate 历史宫廷 Maid 独立牌图、Dummett A/B 动态重排。尚缺完整塔罗报告、UI 和 Windows/Android 安装/真机验收。按约定所有本阶段文件单独提交、推送至 origin/master，保留其他原有未提交修改。
