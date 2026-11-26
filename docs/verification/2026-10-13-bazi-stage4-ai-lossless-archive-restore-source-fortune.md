# 2026-10-13 八字第四阶段：原典 AI 全真实数据链、无损文本导出、存档口径恢复与缺源伪运限清理

> 本地中文阶段验收。依用户既定规则，本文件**不加入 Git**，生成的测试 JSON 均不加入 Git，保留其他模块 Android/数算既有脏文件。不进行跨端实机测试。

## 基础
- 最新 master 起点 ecc8d81：之前已完成八字真实 Rust 四柱/流月流日流时、盲派/纳音/分野/右栏、24 原始 JS 神煞源金标并推送。
- 真实未修改 Windows 星阙原版 `astrostudyui/src/components/cntradition`、`utils/baziLunarLocal.js` 以及先前从原始源码运行生成的 `web/src-tauri/test-data/bazi-ui-oracle.json` 真实冻结 393 样例为独立数据依据。本批前端不另造盘样例，不伪造 Rust 结果。

## 实际新增/修复
1. **AI 真源嵌套形状关键缺口**：通用 `extractChartTechniqueContext` 原先只查询 `chart.result.fourColumns` / `result.direction`，忽略正式原生八字 `result.bazi.fourColumns` / `result.bazi.direction`，导致已排盘还提示“待推算”、AI不读真实大运。现在引入 `baziOriginalContext.ts` 统一正常读取原版嵌套和旧版顶层；完整注入原生的年/月/日/时、胎元/命宫/身宫、藏干、纳音与长生、五行计分及身强、原版格局成败、各流派真实喜忌、调候、分野与起运时刻；大运逐运读取原版 `mainDirect`、`startYear`、`endYear` 和真实十神，不编造。
2. **男女命性别链一致**：Rust 源 `Male`/`Female` 首字母大写；前端原来只认 `female` 小写，导致真实坤造被显示为乾造，AI `params.gender=0` 因假值不显示或标男。统一规范接受真源大小写、旧档 male/female、原版0/1及汉字；未知返回“未知”而不假标男。元数据和八字右栏/顶部都复用相同规则。
3. **历史存盘算法口径恢复**：全局上次八字设置不能覆盖历史本命盘所算原典 11 个算法选项；新增 `baziChartRestore.ts`，按原保存 `chart.params` 顶层优先、嵌套 `options` 次之，回显 gender/timeAlg/phaseType/godKeyPos/ziHourMode/minggongMethod/fenyeVersion/southMonth/dayunPrecision/cangVersion/zodiacBoundary。旧档只有 `after23NewDay`/`lateZiHourUseNextDay` 双数值标志时恢复原版四种子时口径；旧字符串性别数值化。非计算显示偏好仍保持用户本地偏好。畸形值拒绝污染。
4. **无损八字全文文本导出**：主八字专业三栏顶部新增可操作的“导出全文”按钮，`buildBaZiFullSourceText` 组合真实源命主、生辰/时区、完整四柱/纳音/胎命身宫/分野/用神、大运起运，末尾附 `{params,bazi}` **全量原生字段结构 JSON**，无损包含四柱余项、流运、神煞、象法、神煞起盘选项，不只是截图或摘要；浏览器下载 TXT UTF-8、文件名过滤不安全符号。不存在完整原生盘则拒绝声称已导出。
5. **剔除遗留伪童限**：`getBaZiLuckList` 的小运/真实流年原先即使缺少原版 `smallDirection.direct` 或 `yearGanzi` 还用本地六十甲子公式补齐假盘，主大运缺盘时还默认“甲子”，起运岁数按 `idx*10` 自创。现在原始`year`与两份干支缺失的童限行不生成，原生起运年/年龄、主运干支不完整则对应大运不生成；原版完整盘功能不受影响。

## 实证测试
- 八字 AI/存档/无损TXT 源回归测试：`tests/bazi-source-ai-snapshot-restore.test.tsx` 12项。使用两个原版真实原生 `Male` 和 `Female` 数据与真实 `direction`、`smallDirection` 断言全字段源匹配；文本TXT尾部 JSON 解包深等于 `{params,bazi}`，不能伪造；旧档优先级/四子时源标志/缺损大运和童限全部验证。
- 八字相关前端八个套件，总计54/54通过，TypeScript `tsc --noEmit` 通过。
- Vite生产构建统一验证中，完成后更新；历史既有 chunk 分包警告不等于失败。
- 本轮修改仅TS/TSX，没有更动 Rust 算法，故未重复长时 Rust 全库编译；上一阶段 Rust 30/30 结果不作为本轮新测试声称。
- 八字一级模块后续仍需更多古法/细盘每项操作、其他辅助判读与档案迁移、导出与源语料逐字段审查；不宣称100%。

## Git 管理
仅本轮八字及通用AI八字分支相关源码和测试，中文提交推送master。docs、生成JSON、Android gradlew、数算脚本等无关脏文件一律不提交。
