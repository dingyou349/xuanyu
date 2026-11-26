# 星阙原版扑克占卜 / Sibilla 52 张：Rust 真正源码对齐

项目 horosa-mobile；目标 master。
原始只读目录：Horosa-Web-App-comprehensively-improved-Windows / astrostudyui/src/components/tarot

## 真正移植

新增 web/src-tauri/src/tarot_oracle52_engine.rs，支持原版两副 52 张牌：
- cartomancy 扑克占卜：完整 4 花色 × 13 张，原版关键词、名称、正逆牌义、颜色、吉凶极性等原始卡片事实。
- sibilla 西比拉：依星阙源码真实定义，基于上述52张同构扑克结构，把 sid 与 arcana 映射至 Sibilla；不捏造星阙未给出的独立场景牌义。

牌阵按原版 deck caps 限制：扑克占卜支持 single、three、three_sit、celtic、lenormand_box9；Sibilla 支持 single、three、three_sit、lenormand_box9。

每次原生 Rust 动态计算：SHA256(seed)→Mulberry32→Fisher–Yates，52 张不放回；用户逆位开关、三指定牌 fingers3、全部逆位 all、凯尔特横牌 crossed、对应 alwaysUpright、底牌、切牌(seed|cut 独立种子流)、restIds。每张牌带原版完整事实字典、真实牌阵位置元数据。没有运行时读取 golden 预期输出。

新增原生 RPC tarot/oracle52-reading 和 get_backend_info 子能力 tarot_cartomancy_sibilla_oracle52。鉴于其它扩展牌组、牌义解释、报表和 UI 尚未全部移植，仍明确将完整 tarot 主入口列为 pending，所有局部 API 结果标记 fullReadingAvailable=false。

## 真正执行原版源码的测试

生成脚本：scripts/import-tarot-oracle52-source.mjs

执行命令：

node scripts/import-tarot-oracle52-source.mjs "<original>/astrostudyui/src/components/tarot"

直接 esbuild 加载并执行原版 deck/cartomancy.js、decks/sibilla.js、engine/reading.js；用于兼容 node-forge 的桥接只替换 SHA256 依赖。源文件 SHA-256：

- decks/cartomancy.js: 168e81ac9d6291a93c601f0340fdb977c7c8eb8d145e86d0e67cf15992f05e0d
- decks/sibilla.js: c1d07b5e4b9eaaf4e23bfe752367895c0d60a6e6e41acb3be9eb6d15a3e7854b
- engine/reading.js: e2df0c8c5cb90f4140178e832950e873527b881ba54fd72d4e39d0d3407c78cb

生产静态源字典（非源输出预设）：web/src-tauri/src/tarot_oracle52_source.json。
独立 test-only 源结果：web/src-tauri/test-data/tarot-oracle52-original-oracle.json。

严格源输出验证：
- **378/378** 原版 buildReading 真正抽牌及上下文：两牌组×适用原始牌阵×7种seed×6种设置，逐字段对照 draws 全卡对象 / 位置 / isReversed / crossed / restIds / bottomCard / cutCard / lenormand(null) / pairs(null) / ook(null) / firstReversal(null)。
- **104/104** 原始卡片数据结构、编号、独立 sid 和原版静态含义检查。
- 原生端到端 RPC 检查同种子幂等性、两牌系不同 sid、切牌、底牌、celtic 交叉牌、无效输入守卫。
- 专项 cargo test --lib tarot_oracle52_engine：3/3 通过。
- RPC 端到端 native_cartomancy_sibilla_52_source_rpc：1/1 通过。

**最终全库实际验收**：cargo test --lib **176/176 通过、0失败、0 ignored**；TypeScript tsc --noEmit **通过**；现有六个前端定向文件 Vitest **39/39 通过**。完整塔罗排盘入口、全量前端、Android/Windows 设备和安装验收未在此阶段声称完成。每个独立阶段验收后直接 git commit 并 push origin/master，不动未确认修改。
