# 河洛理数：Rust 起命、后天、元堂、岁运及原始卦辞对齐（阶段验收）

日期：2026-10-11；对应「数算九技法」源精确迁移下一阶段。

## 真实范围

这一阶段新增 `shusuan_heluo.rs`，**原生移植真正的星阙 `.data/pc-build-spike/src/utils/heluoLocal.js` 起命与大限/流年/流月/流日子链**，不使用 fixture 查单个生日回填结果。以下原版参数在 Rust 中确实参与运算：

- `fourPillars.year/month/day/hour`；`gender`；`hourZhi`；`birthYear`；`monthZhi`；可选 `monthYangLing`。
- `opts.ziShuMode='pair'|'single'`：地支河图两数全取／仅取一数（原版标注后者是实验异说）。
- `opts.jiGongMode='manualSanYuan'|'legacy'`：5 寄中宫按三元古籍表／保留早期旧式，按 1864 起每 180 年循环，涵盖 1804/2044 年边界。
- `opts.zhiZunEnabled=true|false`：三至尊卦九五/上六的变而不易规则。
- `opts.pureGanKunVariant='current'|'alt'`：乾坤纯卦元堂落爻是否反向。
- `opts.liuNianStep2='ying'|'sequential'`：流年阳爻变应爻／逐爻简化；`opts.liuYueMode='ying'|'legacy'`：流月应爻原典校准／旧版累计变。
- 先天地数及余数、年命阴阳与男女顺序、64 卦、上下经卦、元堂、后天卦；先/后天全部 12 段大运，每段流年变化；精确流月十二卦和流日三十日。
- 原版 `heluoTiaowen.json` 全部 64 卦原始正文，包括卦辞、爻辞、解说，查询时按原版卦名精确获取。

## 源黄金样本及生成方法

`scripts/import-shusuan-heluo-source.cjs` 使用 esbuild 打包后**直接执行原版 `heluoLocal.js`**（所需 `lunar-javascript` 等源依赖按原版模块加载），调用其 `calculate`、`daYun`、`liuNian`、`liuYue`、`liuRi`、`yuanTang`、`transformHoutian`、`linesToGua`。不是 Rust 结果反填 oracle。

- `shusuan-heluo-natal-original-oracle.json`：**960 组完整起命＋大限＋年、月、日排盘**；64 卦 × 6 爻 × 2 阳令 × 2 至尊设置 = **1,536 组后天变卦**；64 卦 × 12 时辰 × 2 性别 × 2 抄本口径 = **3,072 组元堂定位**。合计 **5,568 组真实原版对验**。
- `shusuan-heluo-source-names-and-texts.json`：源全部 64 卦的六爻 bit 映射、原始 `heluoTiaowen.json` 正文；不是用户案例输出的模拟表。
- 每次重生成须保持两份文件 SHA-256 不变，源文件不可用时应报错而非回退到自造金标。较大黄金样本文件用 Git LFS 管理。

## Rust API

`chart_rpc("shusuan/heluo-natal", {params:{...}})` → `ResultCode=0`，
`Result.reading`（原版 `calculate` 输出）、
`Result.daYun`（12 段）、
`Result.years`（先/后天首段流年）、
`Result.months`（首年 12 月）、
`Result.days`（首月 30 日）、
`Result.completeShusuanReportAvailable=false`。

`chart_rpc("shusuan/heluo-gua-text",{name:"風天小畜"})` 返回原版该卦 **完整原始文本**，非法卦名直接拒绝。

请注意：本阶段对于流年/月/日展示的是每段首年和对应首月的确定性例图，可以进一步扩展到按用户选定年、月和日随时计算；不能把这里固定选取演示基准点误称完整交互。源运算本身已经是真的，不是固定求测结果。

**没有开放 `calculate_chart(kind="heluo")`，没有改变现有九数算工作台的占位内容，也不宣称所有河洛功能已 100% 对齐**。因为 `judge`、`chartExtras`、真实节气 `heluoSolarTermOfDate` 与 `solarTermHuagong` 的完整参数、节气化工/反化工、三才先天关系、命格/化工及其他流派仍未移植，而且当前 ShuSuanBoard 有并行未提交改动，必须保留，不能越权覆盖。

## 真实测试

- Rust `shusuan_heluo::tests::all_original_heluo_charts_and_dynasties_exact`：960 组全路径逐字段。
- Rust `all_64_guas_transformation_four_per_line_exact`：1,536 组。
- Rust `original_64_guas_12_hours_both_genders_and_pure_variants`：3,072 组。
- Rust `official_rpc_resolves_dynamic_results_and_source_gua_texts`：真实后端 RPC、全文查询、错误分支和能力假值保护。
- Rust `invalid_options_and_pillars_fail_closed`：参数合法性、原版不支持参数必须拒绝。
- 下一阶段继续：河洛判断层与节气化工全参数、动态指定流年月日，现有 UI 与结果通路，真机操作及其它八项数算。

完整 Rust 全库、TypeScript 与构建状态以本阶段终版执行记录为准。原工作区中进行中的 `shusuan_canping.rs` 和 UI/塔罗文件均不纳入本次提交。
## 本阶段终版实测记录
- Rust 河洛专项测试 **5/5 通过**。
- Rust 全库 `cargo test --lib -- --test-threads=4` **227/227 通过**，无失败。
- TypeScript `tsc --noEmit` 通过。
- Vite 生产构建通过，保留现有大 chunk 与混合导入告警。
- 真实星阙源黄金数据二次生成 SHA-256 均一致；案例数据源 SHA-256：`CCF8696152C85F2008A8B1BA5A2B8CEE34C2BBAC99E489B9404BE52E4C6C50FE`。
