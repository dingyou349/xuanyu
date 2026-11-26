# 数算河洛理数：十二大限全段与流年/月/日动态选运 Rust 源精确对齐

日期：2026-10-11。此阶段接续 master `594733d` 已实现的原生河洛本命、节气和命格判断。

## 背景：现有真正遗漏

此前 `shusuan_heluo::calculate_with_dynamics` 本身有完整真实算法，但后端只将**先天第一个和后天第一个**大限段的流年、先天首年 12 流月和首月 30 流日返回。前端无法基于任意大限/年/月/日定位对应的真实结果；若仅替换标题或从 fixture 做匹配，会引入错误。

## 本阶段 Rust 动态完整链

在 `web/src-tauri/src/shusuan_heluo.rs` 增加 `calculate_selected(input)`，复用原版验证过的 **真实 Rust `calculate`、`dayun`、`liunian`、`liuyue`、`liuri`** 实时计算。选择参数 `period`：
- `segmentIndex`：0..11，前六段先天，后六段后天，来自真实起命返回的十二大限；
- `yearIndex`：段内从 0 开始的流年，支持变体 `targetYear`（公历年份）或 `targetAge`（虚岁）；三者可同时提供但**必须指向同一年**；
- `month`：原版 1..12 的流月序数；
- `day`：原版 1..30 的示意流日序数，原版每 6 日 1 卦、日内动爻变化。**是原版的 30 日模型，不可宣称已有真实农历小月 29 天与公历日期自动映射**。
- 原既有 `opts.liuNianStep2='ying'|'sequential'` 与 `opts.liuYueMode='ying'|'legacy'` 对所选段**真正生效**；其他起命参数（年时四柱、寄宫、三至尊等）也继续参与 `calculate`。

返回 `selected.selection`（含真实年、虚岁、流派段）、`selected.segment`、`selected.years` 全段年份、`selected.year`、`selected.months` 十二流月、`selected.month`、`selected.days` 三十流日、`selected.day`。输入非法、过段、月份/日越界或 `targetYear/targetAge/yearIndex` 不一致均明确拒绝，绝不以固定默认盘伪造。

`selected_original_texts(selected)` 直接通过已源对验的完整星阙 `heluoTiaowen.json` 源正文库取得大限、流年、流月、流日对应的**原卦完整文本及动爻的完整爻辞、详解**；不是生成或拼造的断语。

### 正式原生入口

`chart_rpc("shusuan/heluo-select-period",{params:{fourPillars:{year,month,day,hour},birthYear,gender,hourZhi,monthZhi,opts,period:{segmentIndex,yearIndex,month,day}}})`

返回 `ResultCode=0`、`Result.reading` 真本命、`Result.daYun` 12 段、`Result.selected` 动态选运链、`Result.texts` 四级原文、`completeShusuanReportAvailable:false`。

**特别说明**：后端调用入口已经实现，不等于目前用户界面完整交互已经接线；`ShuSuanBoard.tsx` 等正被其它开发会话编辑，本阶段不覆盖或偷提交。下一阶段必须核对 UI 所有控件从参数传递到 Rust 选运接口以及报告内容显示。

## 星阙真实原版黄金验收

可重生成脚本 `scripts/import-shusuan-heluo-selectable-period-source.cjs` 使用 esbuild **直接加载运行原始星阙**
`.data/pc-build-spike/src/utils/heluoLocal.js` 的 `calculate`、`daYun`、`liuNian`、`liuYue`、`liuRi`，不从 Rust 输出生成验收快照。

冻结为 `web/src-tauri/test-data/shusuan-heluo-selectable-period-original-oracle.json`，**1,482 组完整源计算对照**，包括：
- 既有 960 个出生不同、性别不同、三元年份不同、法派设置不同的真盘；任意 12 段选择；
- 覆盖全部 12 段、6/9 年不同年位、所有 12 流月及所有 30 日位；
- 由 `yearIndex`、实际公历 `targetYear`、虚岁 `targetAge`、三者一致联合选择四种输入口径；
- 四类 `liuNianStep2 × liuYueMode` 真实算法组合；
- 直接对 Rust 计算出的全部结构（含段内完整流年数组、12 月数组、30 日数组）逐字段比较，而不仅比较卦名。

Rust 回归另外覆盖正式 RPC、多例原版全文/爻文、月份切换会改变卦、非法参数失败关闭以及仍未实现的总报告能力标记 `false`。

## 明确未完成范围

目前并没有接完数算 UI 的所有交互和参数，不等于全部九技法原生完整、原版全日期历法对应或真机通过。本阶段原生计算模型涵盖的是原版河洛「逐段选运」能力；尚需前端选择器、农历大小月与真实公历映射、导出、Android/iOS 真机及其余八项技法。
## 本阶段最终真实验收记录
- `shusuan_heluo::tests` **8/8 通过**，其中新增选运原版 1,482 组逐字段、正式 RPC 及原始卦/爻正文、非法选择边界测试 **3/3 通过**。
- Rust 全库 `cargo test --lib -- --test-threads=4`：**239/239 通过、零失败**。
- TypeScript `tsc --noEmit`：**通过**。
- Vite 生产构建：**通过**（仅原有静态/动态混合导入和 chunk 尺寸告警）。
- 实际星阙 JS 黄金文件重复生成 SHA-256 完全一致：`20C66F2476E6070A033A4ECF8F5945ED9935A1616ECB9538861E89EC7E772E76`。
- 未做 Android/iOS 真机安装实测；未与当前开发中、尚未提交的数算 UI 变更合并。本阶段只宣称后端专属接口和原版数算选运算法已验收。
