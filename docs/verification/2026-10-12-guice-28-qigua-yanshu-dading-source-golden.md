# 2026-10-12 皇极轨策28项原版真实算法集中对齐：起卦十二法、双制策轨演数与四柱大定

## 实施目标与来源基线

- 本轮玄语 horosa-mobile 项目真实 master/origin/master 基线为 \`95503e8930a2dcd9e2ebfd2b8316b5e7accb1f23\`。
- 星阙 Windows 源路径：\`C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astrostudyui\src\components\`。
- 用户要求多技法批量成组完整移植后再统一执行 Rust 全库测试。本批围绕原版其他卜术皇极轨策，实际集中实现 28 个真正计算源函数，含起卦、演数及大定的一条有用户输入的串联可用路径。**28是原版独立导出纯函数数目，非28个一级技法，更非原版其他卜术全部流派完成。**

## 28个无修改原版 JS 计算函数与6,585份独立真值

独立原版金标生成器：\`scripts/generate-guice-qi-yanshu-dading-original-oracle.cjs\`，实际运行 Windows 源仓的六份JS：
1. \`gua/GuaConst.js\`：原版八卦三爻的直接真实静态常量，不重新拟定卦位。
2. \`guice/core/guiceQiGua.js\`：14个原版导出源函数：guaByNumber、yaoByNumber、zhiNum、qiGuaByTime、qiGuaByBaoShu、qiGuaByWuShu、qiGuaByShengYin、ziZhanSplit、qiGuaByZi、qiGuaByZhangChi、qiGuaByChiCun、qiGuaByWuFang、qiGuaByJingWu、qiGua；涵盖全部12个原版起例分派及十一档字占和报数、物数等。
3. \`guice/core/guiceConst.js\`：原版先天/后天正数、36/24策数、128/112轨数、九畴借宫、寄宫法与大定支辰老少阴阳表，保留原文。
4. \`guice/core/guiceEngine.js\`：9个独立导出原版函数：bodyNumber、moveNumber、splitYuanHuiYunShi、jiGongOf、digitToGua、borrowEmptyDigits、yuanHuiYunShiOf、yanShu、buildGuiceTable（后者每次从原公式派生8×8×6=384爻完整表，策/轨双制）。
5. \`guice/core/guiceDading.js\`：5个原版完整大定函数：guaCeShu、jiaziDingShu、yinYangJiaCe、keSuiShu、calcDading（按四步串联及九畴配卦生成完整逐字解释）。
6. \`guice/core/guiceJiaziShu.js\`：原始 \`心易发微本\` 和 \`大定本\` 不同的60甲子天地立成数表均原样保留，绝不推导古籍所未记载的表。

generator 只在 Node ESM 环境中将被引依赖的 module path 改为同一真实源代码的 data URL，并直接从原版 \`GuaConst.js\` 抽取原文 \`Gua8\` 声明注入到原模块，**不修改这28个函数体**。输入由固定种子随机生成 + 384爻双表的真实原版执行结果，独立于 Rust。真正金标保存在 \`web/src-tauri/test-data/guice-qi-yanshu-dading-original-oracle.json\`，含六份原始文件 SHA256、所有方法名和每个测试入参与完整结果的逐JSON输出，**28个函数，6,585组真实Windows源码运算期望**。原古籍常量另置 \`web/src-tauri/test-data/guice-qi-yanshu-dading-source-constants.json\`；不是完整计算答案索引。

## Rust 真算法及端到端串联

新增 \`web/src-tauri/src/guice_source_qigua.rs\`：计算十二起例/字数十一档/平仄/一字草楷/单报数双报数/动爻整除得六/八卦整除得八/静物禁断。所有结果的上卦、下卦、动爻、每步中文断语从实际输入实时产生，错误返回源 \`null\` 或原版 \`error\`，无固定例子回退。
新增 \`web/src-tauri/src/guice_source_engine.rs\`：策轨双制、上/下动爻独立公式、先天/后天/九畴配卦、五十寄宫/刚柔日、千百十零/空位隔位借位、六十甲子双表、四柱老少支辰阴阳加策、克岁数、原版大定完整六步结果。384爻整表由 Rust 真公式派生，不查询 golden 结果。组合 \`cnyibu/guice-complete-native\` RPC 仅返回真实 Result 与 \`completeModuleAvailable:false\`，未实现方法拒绝。

新用户页面 \`web/src/renderers/GuiceCompleteSourcePanel.tsx\` 嵌入已存在的 \`OtherDivinationSourcePanel.tsx\`（移动技法页「其他卜术」折叠入口）。12起例可切换，配置月/日/时支/报数/字占声调/丈尺尺寸/物卦方位、策轨双制、三种配卦方法、刚柔/五十寄宫、两种大定书本版、真正四柱。按钮一次性向原生Rust请求 \`qiGua\` → \`yanShu\` 与 \`calcDading\`、上轮原版卦变 \`guaBianAll\`，显示同一冻结卦、四位借数、体用、四柱大定的每步算法/中文推导；localStorage 保存用户自行输入而非自动随时间重新排起初卦。无原生宿主不采用模拟服务；四柱不完整不能跑大定，也不回填预设四柱。

\`web/tests/guice-complete-source-native.test.tsx\` 新增5个前端用例：完整真RPC复合调用/中文显示，报数+轨数+后天配卦+大定本+输入持久化，无原生时停止、四柱缺失不调用，原版禁断不再后续假演数。保留旧版其他卜术面板测试确保兼容。

## 已知不能核销的完整原版功能

- 本批28个独立纯函数测试及计算链是**皇极轨策核心部分的阶段性闭环**；原版全盘还需 \`guiceDuanfa.js\` 断法层、\`guiceShiYing.js\` 十应、\`guiceShiFang.js\` 时方、\`guicePan.js\` 全盘联动及原版浏览/UI/保存还原、多参数稳定性，不能称其它卜术一级全功能100%完工。
- 其他卜术独立二级流派（金口诀、太玄、小成图、同舍法、飞宫、堪舆等）尚需逐流派源对验和UI。
- 分至盘已在前阶段改为真实原生Swiss天文链，但还缺独立执行的星阙原版 Python 完整分至盘、二十八宿/岁差/跨端输出golden；Android、Harmony实机仍待验收。本批没有将其虚报为完成。
- 27个一级菜单中「所有算法、所有参数、完整页面/存储/Web Android Harmony」全部已验证的证据计数仍为0，不表示27模块为空，而是目前未满足全部端到端验收条件。

## 集中最终验证及发布记录

本轮一次性成组实现28个真实原版计算函数、由星阙Windows未改动JS直接生成6,585笔严格源golden并逐JSON匹配。**最终正式全库机器验收全部通过**：Rust全库 **330/330、0失败**，Rust阶段 **364.88秒**；9个相关前端测试文件 **54/54、0失败**，前端阶段 **20.16秒**；TypeScript类型检查与Vite正式生产构建成功，前端构建阶段 **124.85秒**（Vite自身约77秒）。最后一轮三个阶段总耗时 **510.00秒**。验收机器结果在 .artifacts/guice-28-qigua-yanshu-dading-6585-source-final.json（本地保留不纳入仓库）。现有Rust代码风格/未用项、Vite tauriBridge静态/动态混合引入以及5.219MB主包警告不阻断构建。专项Rust 2/2（6585真值+RPC）、新增页面5/5及旧其他卜术6/6均已包含在最终上述总数中；这些指标不等于其他卜术全家族/Android/Harmony实机验收。提交前核查暂存改动只涉及本轮范围，中文commit并推送master。

保护其它会话用户未提交：Android gradlew及assets、\`.artifacts\`、数算导入源文件和oracle，无归属不修改、不误纳入提交。
