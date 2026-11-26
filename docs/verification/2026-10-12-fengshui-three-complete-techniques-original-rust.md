# 2026-10-12 风水三个独立技法一次性源对齐与原生交互验收

## 1. 交付范围与版本

本次严格遵循“一次性处理三个以上独立完整技法、实现完毕集中做一次正式 Rust 全库回归再提交 master”的工作方式。在最新 master、原版星阙 Windows Horosa 源码下，选择风水一级入口中的三个完整、边界明确的独立计算体系：

| 本轮技法 | 原版计算定义 | 原版纯函数与内含能力 |
|---|---|---|
| 八宅派（大游年） | fengshui/bazhai.js | dayouNian、guaRelation、bazhai 三函数；坐山/门上/三元三法脉，宅盘/命盘，东四西四，男女出生年命卦，门主灶三要，九星六事，静宅/动宅/变宅/化宅 |
| 大玄空单盘挨星 | fengshui/daxuankong.js | yuanOf、starNature、palaceStar、daxuankong 四函数；24 坐山、1-9 运、五运前后分元、阴阳宅、八宫形势、水口，正神零神顺逆飞、五黄水法、水破令星、合十和合生成、合局反局及原文断语 |
| 三合十三水法（原典所收正旺向一路） | fengshui/fengshuiSanheShuifa.js | shuifa13、shuifa13Hit 二函数；四局12长生环生成原版13条，火局逐字原例、另三局按原版环旋转并标识推演，去水口及水流向命中判别 |

三种都是整份星阙计算源文件内所有公开导出方法，合计 **3 个独立技法、9 个原版公开计算函数**。这里的“完整”指上述三个**源码明确界定的独立技法计算与移动端可操作工作流**，不是称风水全部子技法、Windows全部管理操作或全终端像素级界面已经100%覆盖。

特别声明：三合十三水法原版明确只收“向＝帝旺／正旺向一路”；其余向法传本未载。本轮 Rust 使用火局原文本、其余三局机械旋转，并保留对应原版“推演非原例”标志。不能把这项计算模块扩大表述为“整个三合派”或所有双山、黄泉、拔砂、立向诸法。

## 2. 唯一独立原版金标

新增生成脚本：
- scripts/generate-fengshui-three-complete-original-source.cjs

直接在本机真实星阙 Windows 目录下读取实际源码六文件：
- fengshui/bazhai.js
- fengshui/daxuankong.js
- fengshui/fengshuiSanheShuifa.js
- fengshui/fengshuiData.js
- fengshui/fengshuiLiqiDeepData.js
- fengshui/liqiCore.js

使用 esbuild 只对**未改动函数体与原模块 import**进行 Node 打包并直接执行；各源文件 SHA256 写入金标 meta。完整金标 **1,722 组**，覆盖 9 个公开函数在不同坐山、年命、法脉、坐山24山、九运、阴阳宅、五运前后、八宫环境、四局长生、十三条模板、水流方向/去水口等真实输入下的所有输出对象。原版常量保留文本、五星身份、八宅翻卦星表和九宫大玄空正零断法；不会用测试金标答案替代算法。

落库资产：
- web/src-tauri/test-data/fengshui-three-techniques-original-oracle.json
- web/src-tauri/test-data/fengshui-three-techniques-original-constants.json

金标表与源常量分别拥有相同六文件哈希，覆盖审计重算时检查 3/9/1722 与 6 个哈希一致。

## 3. Rust 全源函数实际运算

- web/src-tauri/src/fengshui_three_native.rs：九函数均真实 Rust 运算，无 JS 运行时算法回退，无针对金标的硬编码特定结果。
- web/src-tauri/src/lib.rs：增加 fengshui/three-original-native 原生 RPC，仅允许显式 tech/method/args；不认识的函数直接失败。返回 completeFengshuiModuleAvailable:false —— 不把三个学校判为全部风水一级模块完成。
- 额外工作流方法 shuifa13ForJu 不是伪装成第10个原版源函数；它只是原版四局真实十二长生环数据与原版 shuifa13 的 Rust 组合入口，随后独立调用原版 shuifa13Hit。
- Rust 独立金标测试运行 1,722 组全结果 JSON 严格 assert_eq；还测试三个 RPC 全部真正命中原生计算并对未知 method 拒绝。

## 4. 已接入风水一级原生页面

文件 web/src/renderers/FengshuiThreeSchoolsPanel.tsx 已嵌入现有风水一级页面 web/src/renderers/LuoPanDial.tsx，并保留旧风水工具、罗盘和户型交互。

同一组件三个互不混用的可切换技法页面：
- 八宅：坐卦、三种法脉、命宅双盘、门主灶卦、四宅类型、出生年男女、论命、运数，原版八宫游年可点、门主灶三要、宅命组别，显示完整 JSON。
- 大玄空：原版24坐山、1-9运、五运前十年/后十年、阴阳宅、八个宫各自的满实空虚来水去水环境，原版九宫与坐向、正零合反判读，显示全数据 JSON。
- 三合十三水法：火金水木四局、去水口、水流方向、原文全部13条及当前原版命中，展示原典未载向法标志及原版原文推演口径。
- 三法每一种参数与计算结果单独存入 localStorage，同一个用户再次打开风水原生页时可恢复每一派完整状态与九宫选择；**更改本流派任何参数立即撤销该流派旧盘**，保留其余流派原案例，必须重新执行 Rust 才显示新盘，绝不把旧盘冒充新参数对应结果。
- Rust 不可用、响应缺乏可信字段、非法原版起例明确阻断，不使用前端模仿的假定盘。

前端回归文件 web/tests/fengshui-three-complete-source-native.test.tsx 覆盖三种技法参数真实传入、九宫点击、四局文本、水法命中、切换不串盘、本地恢复和 Rust 不可用时严格拒绝；还与既有飞宫、皇极轨策、七政、太乙、策天等相关页面合并回归。

## 5. 必须保留的验收差距

这次**没有**完成的事情，不得凭金标数冒充已经核销：
- 风水一级整个门下更多流派（沈氏玄空飞星、玄空大卦、各门派三合全法、现场罗盘风水、户型水龙形势及其它页面）仍需独立源对照。
- 三合十三水法仅原版实际收录的一路十三法，其它“正生、正墓”等整体三合向法不是本次交付。
- 原版 Windows 风水完整三栏交互、同心罗盘 SVG 与高精度图上拖放、全局论堂 Kentang 档案抽屉和 AI 跨模块共享快照尚未逐项核销。本轮是触控式可用九宫面板、完整 JSON 与本机每派案例恢复。
- Android/HarmonyOS 以及原版 Windows 双端全参数真机 UI/持久化的整体系验收尚未执行。根级覆盖台账仍按 27 个一级入口 0 个“所有条件完全验收”记录，而不是宣称此次风水一级已完全移植。

## 6. 本轮统一集中测试

**本轮完成后的最后集中机器验收全部通过**（2026-10-12 21:47–21:53 UTC），原版 Windows 六份 JS 真函数直接执行得到 **9个方法／1,722个真实金标**，Rust全量逐 JSON 字段严格一致。**Rust 全库 336/336、零失败**（Rust阶段 **253.18 秒**）；**11 个相关前端文件 66/66、零失败**（Vitest阶段 **13.91 秒**，仅为相关前端范围，不冒充“所有前端测试”）；TypeScript `tsc --noEmit` 通过、Vite 正式生产构建通过（生产构建整阶段 **76.12 秒**，Vite 自身 **45.78 秒**），三阶段总耗时 **343.27 秒**。机器原始报告留本地 `.artifacts/fengshui-three-complete-1722-original-source-final.json`，不提交。

**验收边界**：原版全部三个独立源文件的公开计算函数均已 Rust 全量重算、原生页面参数及案例可操作；原版 27 一级模块中的风水其它流派、原版 PC 完整交互/论堂归档、Android/Harmony 真机仍未全部验证，因此顶层 0/27 全平台完全对齐不变。已有 Rust 静态分析/未用代码警告与 Vite 混合静态/动态导入、大分包预警未阻断测试及生产构建；主包约 5.24 MB 仍需后续独立优化。只对本轮真实修改文件选择性暂存，保持其它会话 Android/数算未提交文件原样，采用中文 Git commit 并推送到 `origin/master`。
