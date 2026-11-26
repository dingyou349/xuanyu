# 星阙原始输出验收：塔罗抽牌、牌库、71 牌阵、元素尊位与综合统计

基准：只读项目 Horosa-Web-App-comprehensively-improved-Windows，目录 astrostudyui/src/components/tarot。
原则：执行星阙原始 JavaScript 获取黄金 oracle；Rust 自己即时计算并逐项对照。不允许固定示例充当用户盘、不允许后修饰日期充当计算。

## 已真实移植

1. 四种原版 78 张牌体系：rws、tdm、thoth、golden_dawn；共用官方原始 core78 全部 78 张牌属性，保留不同体系的默认参数和牌名、元素、旬星、星座等字典。原文只读规则数据为 web/src-tauri/src/tarot_core78_original.json（非结果 fixture）。
2. 共 71 种牌阵，原始 SPREADS 的位置编号、名称、意义、几何位置、矩阵、alwaysUpright、crossFixed、firstReversal、subset、各类特别配置全部保存在 web/src-tauri/src/tarot_spreads_original.json，生产期由该原始规则实时查表、用 Rust 算法抽牌。不是预先生成 71 个排盘输出。
3. 源 SHA256(seed) → Mulberry32 → Fisher-Yates 洗牌；逆位独立选择、逆位关闭不影响抽牌序；此前 319 个原版洗牌样例通过。
4. Rust buildReading 的确定性抽牌阶段：四核心牌组默认及用户设置，指示牌手动/自动/Etteilla（按源端剔除），22 大牌专用池、可选第 79 张空白牌、三指定牌逆位模式、全逆位模式、逆位第一张讯息模式、凯尔特交叉牌的横置且恒正读、牌底牌、切牌、余牌消费序，结果均由真实 seed 动态推算。
5. 金色黎明/托特元素尊位：邻牌友敌关系、同元素强化、Mathers 四档“稍微支持”、火风元素互换，按源端 cardElement、dignify 计算返回每张牌尊位。
6. 结构化 synthesize 摘要：大/小牌、花色、元素、宫廷、逆位密度、阴阳主动被动、重复数字、尊位/本位固定变动、星座/行星共现、数字奇偶/阶段、元素相生冲突等；逐字段复刻星阙 verdict.js 原始数值/字符串。不是人工编写的预测文案。

## 独立星阙源码验收

- 生成器 scripts/import-tarot-draw-oracle.mjs 直接执行原 spreads.js + shuffle.js，得 71 个源牌阵、429 组原始 drawSpread 结果；Rust 429/429 逐字段一致。
- 生成器 scripts/import-tarot-reading-oracle.mjs 将源 reading.js 和依赖模块用 esbuild 原样打包执行，仅用 Node crypto 的等价 SHA256 适配源 node-forge 接口。生成四套完整 78 张核心卡牌、真实牌阵及 2,560 组源 buildReading 输出，比较 Rust 的牌位、牌号、指示牌、正逆位、位置关系、首张逆位讯息、牌底牌、切牌、余牌、每张 dignity、完整 synthesize 摘要：2,560/2,560 样例通过。
- test-only oracles 分别位于 web/src-tauri/test-data/tarot-draw-original-oracle.json、tarot-reading-original-oracle.json。生产端不会读取 oracle。
- 原始 spreads.js SHA256：e25f7b64cae9ae1503553899e1010a91347a0e2ba2783558974fbb7052c66499。
- 原始 core78.js SHA256：43f34d6311cb56c50b39d021e767ff64c6811ec93fc5a707d1956bf37ec62d55。
- 原始 reading.js SHA256：e2df0c8c5cb90f4140178e832950e873527b881ba54fd72d4e39d0d3407c78cb。
- 对照指令（传入星阙原始 tarot 源目录）：
  node scripts/import-tarot-draw-oracle.mjs "<original>/astrostudyui/src/components/tarot"
  node scripts/import-tarot-reading-oracle.mjs "<original>/astrostudyui/src/components/tarot"
  cd web/src-tauri && cargo test --lib tarot_draw_engine

## 生产调用与严格声明

- 新的原生局部端点：universal_backend_rpc("tarot/reading-core") 和 ("tarot/spread-draw")，都返回 ResultCode 0 和计算数据，且显式声明 fullReadingAvailable:false。
- tarot/reading-core 的响应 stage=original-StarQue-tarot-deterministic-draw-only、interpretationReady:false。真实原牌记录通过 fullCards 随抽牌返回。
- get_backend_info().capabilities 新增 tarot_reading_core；pendingRustTechniques 仍包括 tarot。
- 整体 calculate_chart("tarot") **仍不开放**，明确返回尚未实现，而非使用样例和模拟牌义。

## 2026-10-10 实际最终回归结果

- `cargo test --lib tarot_draw_engine`：3/3 通过，验证 429 组原版直接牌阵 + 2,560 组真正 buildReading 源抽牌、尊位及综合统计。
- `cargo test --lib`：**147/147 通过、0 失败、0 ignored**，包括灵棋经、印度、西占、八字、紫微及塔罗新端点参数与错误契约。
- TypeScript `tsc --noEmit`：通过（本轮仅新增 Rust 的计算/源文献，无前端源码变更）。
- 定向前端 `vitest run`（灵棋经 + 印度占星等六个既有文件）：**39/39 通过**。
- 上一阶段前端**全量**测试有独立残留失败，此次未重新全面扫除；不可用定向测试冒充全量通过。Windows/Android 安装包以及实机仍未验收。

## 尚未移植，不能声称 100% 对齐

- 78 牌以外的所有历史体系/雷诺曼/扑克牌等原始 deck registry、专属牌阵组合和特殊解读。
- cardMeaning 的 manual/waite/degrees 三条牌义轨、13 式逆位模板及退前课；各变体叙述/注释、图像、部分宫廷系统。
- 元素尊位本轮已对照，但完整 verdict yes/no 多模式、quintessence、特殊计时、数值连锁、开钥 Opening of Key 五步、Lenormand、配牌和报告文字仍需对应完整原版输出。
- 展示层尚未接入这个局部 RPC，完整 tarot 后端入口故意保持不可用。Android 设备/安装包端到端没有验收证据。
- 未运行或未通过全量前端回归之前，不可宣称整套工程全绿。

仅检查 Rust 全库和专项的真实退出码为通过证据，不能以文件存在或能力标签替代实际输出验收。保留用户原有 dirty worktree 的所有未提交改动。
