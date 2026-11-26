# 星阙塔罗「定局＋对读」原生 Rust 报告源码对齐

项目 horosa-mobile，工作分支 master，2026-10-11。

## 源码移植范围

新增 web/src-tauri/src/tarot_report_verdict_pair_engine.rs，按原版 engine/reportText.js 对每次实际抽牌生成「定局」和「对读」两大段，并与先前的牌阵综览、逐牌详解和综合断语合并输出。

- 定局 YES/NO 八法：majority 多数、orientation 朝向、single 首牌、numeric 数字阈值、polarity 极性、weighted_center 中位加权、anchor 答案锚位、single3 单张三态。动态计算原版结果、score 和标签。修复前阶段完整排盘引擎的 verdictMode 白名单，使其与原版 YESNO_MODES 一致；无效配置严格回落 majority。
- 精华牌与愚人廿二口径；三张牌时真实计算四组数值加法。
- 按牌序真实生成相邻串、镜像对、首尾桥接；仅 reportOptions.clarifier 为 true 时根据原始牌池选择最小未抽 id 作为澄清牌，原生牌义引擎生成解读。
- 计数链从首张牌的 countingValue 逐位跳跃，遇重停止。组合征象使用原始 comboThemes.js 静态规则、逆位和出现门槛实时计算，健康/孕育与重大转化的护栏按源码显示。
- 五种计时：直接使用已原版校验的 native Rust timingMethods 结果，尊重 timingMethod 和 timingUnit。
- 宫廷指认：原始 courtSystems.js 的年龄、外貌、基础星座、同阵伴牌触发顺序作为静态规则，实际名单由 Rust 根据本次牌局实时推理。
- 对读：由已验证 6241 组有序双牌的 Rust 对读引擎产生本盘 majors、adjacent、couples，按原始源码条件显示大牌十进/和21补牌、关系、配偶、凝视，空段不写标题。

生产可读的源规则文件：web/src-tauri/src/tarot_report_verdict_rules_original.json。仅存固定组合条件、标签和伴牌检测规则，不包含任何种子相关、预先生成的牌阵或报告字符串。实际牌位、判词和时间由 Rust 运行时计算。

原版真实源码生成器：scripts/import-tarot-report-verdict-pair-oracle.mjs，esbuild/VM 真正执行原版 buildReading、buildReadingText 和 courtSignDetect；node-forge SHA256 只用 Node crypto 等价桥接。

原始源码 SHA256：
- engine/reading.js e2df0c8c5cb90f4140178e832950e873527b881ba54fd72d4e39d0d3407c78cb
- engine/reportText.js dac199134a0ec7d5363aedf674c5046939faf3e3d20f327f824415c40ed8d7c8
- engine/verdict.js bad794fa36e95d4ce2077ba580c3b1509808e600be2936a0106ecbc7d295900c
- engine/timingMethods.js 9867c976dfd5e1e4e8de0f3484cb16c77870dba916ce109a674e218240cf2d44
- decks/comboThemes.js 05313d0461fd42734fd7c29f22bc4f3ac98de5b52c1150ff2299e53f6060fe5b
- decks/courtSystems.js 17e39164397a63aca7d2ce8ee8cc1f49ae5e10ee358bd69bfae3b3046ef86642

重生成：
node scripts/import-tarot-report-verdict-pair-oracle.mjs "<original>/astrostudyui/src/components/tarot"

test-only 源黄金文件：web/src-tauri/test-data/tarot-report-verdict-pair-original-oracle.json，使用 Git LFS 跟踪，生产不读取。

**2016/2016** 星阙原始定局＋对读的完整文本逐字对照：4核心牌组×7牌阵×4种子×9种设置×澄清牌双模式；1928组有定局段，1490组有对读段。除完整报告正文外，每组还对照原始 resolveSettings 设置，覆盖全部八种原版 Yes/No 模式与无效参数回落，不靠固定 golden 模拟运行时结果。

新增端点返回：tarot/complete-core-reading → Result.reportVerdictPairs、Result.reportPreview，保留原来的 reading、reportOverview、reportDetail。get_backend_info 能力标志 tarot_original_report_verdict_and_pairs。

未完成：原版出生生命牌、开钥报告段、单张尾句、雷诺曼组合报告及完整 UI/AI/导出、Windows/Android 安装测试。完整报告标记 completeReportAvailable=false、fullReadingAvailable=false，主入口 calculate_chart("tarot") 仍 pending，不假称全量完成。

Rust 专项 cargo test --lib tarot_report_verdict_pair_engine：2/2 通过；原生 RPC native_tarot_verdict_pair_report_rpc_all_four_core_decks：1/1 通过。**最终真实回归结果**：cargo test --lib **197/197 通过，0失败，0 ignored**；原有报告预览兼容性单测重新执行 **1/1 通过**；TypeScript tsc --noEmit **通过**；六个前端定向文件 Vitest **39/39 通过**（不是整个前端测试套件）。完成后单独提交推送 origin/master，不提交无关未保存改动。
