# 星阙原版大陆派 Wirth / BOTA / Egyptian：原生 Rust 源码级对齐

开发分支 master。原始源码路径 Horosa-Web-App-comprehensively-improved-Windows / astrostudyui/src/components/tarot。

## 实际移植范围

新增 web/src-tauri/src/tarot_continental_engine.rs，真正由 Rust 逐次计算；使用源牌池、牌组结构和位置表，绝不在运行时读取任何原始排盘 golden 结果。

- Wirth 22 张大牌，默认不用逆位，默认数字度牌义；不包含小牌。
- Egyptian 埃及式 22 张大牌，与 Wirth 共享原始 22 张结构但具不同牌系配置。
- BOTA 78 张，支持 79 张可选空白牌、22 大牌子集因果七杯、从原始牌池剔除指示牌、真实逆位及切/底牌。
- 严格按原牌组 caps 限制牌阵；三套含6种代表性牌阵，BOTA 专测第一逆位和子集，Wirth / Egyptian 专测马蹄铁、关系等。
- 真实 SHA256→mulberry32→Fisher–Yates（含 reversals）、three-fingers 独立翻转、all 模式、first_reversal 无/首逆位分支及对应中英文原始文案。
- 原版 BOTA 人物自动/手动指示牌、原大小写敏感星座键（Aries 有效、aries 无效），保持先洗牌后剔除指示牌。
- Celtic 横置态、源牌位置及完整原始牌对象、剩余牌池、牌底牌、独立 seed|cut 切牌、大牌加盖触发门槛与逐次抽取、原始马赛 pairReading。
- 新增原生 RPC tarot/continental-reading 和能力标记 tarot_continental_wirth_bota_egyptian；主入口 tarot 依然 pending，fullReadingAvailable=false，不假称原版全量综述/导出等其他模块已全部移植。

## 原版真实函数运行生成源黄金

脚本 scripts/import-tarot-continental-source.mjs 用 esbuild 加载并执行原版 decks/continental.js、decks/core78.js、engine/reading.js、engine/spreads.js；node-forge 仅以兼容接口桥接 SHA256。源静态牌池写入 web/src-tauri/src/tarot_continental_source.json；不可作为生产答案的全部原始排盘 golden 写入 web/src-tauri/test-data/tarot-continental-original-oracle.json，只通过 Rust cfg(test) 读取。

源码 SHA-256：
- decks/continental.js 8494e357041896c6bd5915fc412d75940d35a6fbb577036c9fb25a4171a5c721
- engine/reading.js e2df0c8c5cb90f4140178e832950e873527b881ba54fd72d4e39d0d3407c78cb
- engine/spreads.js e25f7b64cae9ae1503553899e1010a91347a0e2ba2783558974fbb7052c66499

再生指令：
node scripts/import-tarot-continental-source.mjs "<original>/astrostudyui/src/components/tarot"

原始源码精确比对矩阵：**1080/1080 组通过**（Wirth / BOTA / Egyptian 各 360组：6种子 × 6种牌阵 × 10种设置）。核验 draws 完整真实牌对象、cardId、牌位、朝向、crossed、overlay、significator、restIds、firstReversal、bottomCard、cutCard、pairs、ook/lenormand 无关时 null。

原始边界差异已记录：小写 aries 不被原版自动指示牌识别，Rust 经实际失败用例定位后改为严格大小写 StarQue SIGN_ELEMENT 键名；添加源自动指示牌及大牌加盖覆盖后重新执行全部 1080 组，最终全对齐。

专项 Rust cargo test --lib tarot_continental_engine：3/3 通过。原生 RPC 端到端 continental_wirth_bota_egyptian_original_native_rpc：1/1 通过。

本阶段尚未完成：完整塔罗主入口、其他历史牌系（Etteilla、Visconti、Minchiate 等）、导出报表及移动端完整 UI。**最终完整回归实际验收**：cargo test --lib **180/180 通过，0 失败，0 ignored**；TypeScript tsc --noEmit **通过**；6 个既有前端定向文件 Vitest **39/39 通过**（非前端全量套件）。本阶段按要求在 master 独立提交并 push origin/master，不提交用户无关工作区修改。
