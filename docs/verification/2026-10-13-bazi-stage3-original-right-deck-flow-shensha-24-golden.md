# 八字第三阶段：原版断命辅助右栏、流运神煞真 Rust 与两维过滤

**日期：2026-10-13。分支：master。上一阶段提交：39d2eb4。**

**约束**：只提交八字相干源码与测试，不提交docs或运行中产生的新JSON。全部中文说明本地留存，不做跨端实机测试；保护Android、数算原有dirty。

## 核验来源
- 未修改的 Windows 星阙 `astrostudyui/src/components/cntradition/BaZiAppInfoPanel.js`：五行/格局、多流派、盲派结构、纳音古法五柱与生克链、分野、流运神煞、三元宫位源布局/规则。
- 未修改原版 `astrostudyui/src/utils/baziShenShaLocal.js::calcFlowShenSha` 和 `filterShenShaByGroups`、`SHENSHA_GROUP_TAGS`。直接从本地原始JS实时执行生成24组不同本命四柱×甲子庚午壬寅乙酉丁亥癸未的神煞数组后，写成Rust测试常量（不是fixture生产查表），完整保持名字及原始顺序。
- 既有 `web/src-tauri/test-data/bazi-ui-oracle.json` 为原始JS源码运行冻结Golden；通过解包其真实源本命数据测试右栏各章节，不造样例。
- 来源的 `gong12God={}` 和 `tiaohou=[]` 在原版主UI亦是空占位，不擅自将不同Java后端返回拼入生产。

## 本轮实际实现的多个原版功能
1. **关键数算显示纠错**：右栏此前每次用 JS 默认权重重算五行力量，导致 Rust `cangVersion=fenye` 原版已算结果与展示不一致；改为优先采用正式 Rust `bazi.wuxingStat`（包括分野加权/身强身弱/三维得令得地得势），旧版无源统计结果时保留兼容。
2. **盲派结构**：只有学校选 `mangpai`，展示真实 Rust `mangpai.cells` 四柱主宾、干支十神、`zuogong` 路线、`feishen`、`note`，严格保持原版做功为空时的提示。
3. **纳音古法**：只有选 `nayin`，按年柱纳音为纲，年/月/日/时/胎元五柱、各柱纳音长生，纳音五行生克比和/我生/我克/生我/克我，直接使用已经计算的原版 Rust `fourColumns`；不按日干另造结果。
4. **月令分野**：所有流派常驻展示原生 `fenYe.versionLabel,daysAfterJie,segments,ruler`，唯一当令余气/中气/本气区间高亮，无前端独立猜测。
5. **变格杂格**：原版 `gejuYongShen.bianGe,zaGe` 成立条件、真/假/待复核、破局、用神提示和原文笔记。
6. **三元宫位**：胎元/命宫/身宫/串宫四个原生附加宫位还原，缺失的数据空白而非补造。
7. **流运神煞完整Rust算法**：`bazi_ui_gods.rs::flow_gods` 完全移植原版10项神煞查表的来源/顺序/去重，`bazi/flow-gods` 独立官方Tauri路由；含年日主位、月令基准及金舆、灾煞、天医、月德合、天德合补充，生产完全运行Rust真四柱+流运干支，不从测试数据回放。
8. **右栏神煞四级联动**：通过BaZiResultStudio的`flowSelection`同步大运/流年/流月/流日选柱，异步请求各柱的Rust源神煞；旧请求完成后不能污染新选盘，非法数据/原生环境缺失显示失败态，不静默造神煞；`React.memo` 隔离本命右栏。
9. **G8神煞四类分组**：以原版 SHENSHA_GROUP_TAGS 表移植前端纯显示过滤，性质(吉神/凶煞)与来源(月令系/日柱系)为两个正交维度：维度内OR、维度间AND，避免错误的关闭来源仍显示、关闭吉神被来源复活问题。
10. 新增右栏多卡及神煞状态专用CSS，保留原主题变量与窄屏布局。

## 运行真实验证（更新于本轮）
- Rust专项 `cargo test --lib bazi_real_windows_flow_gods_twenty_four_source_goldens` 1/1，实际 24/24 源JS独立数组严格一致（含年/月/日基查表、顺序、补充神煞）。
- Rust集中八字 `cargo test --lib bazi`：**30/30 passed、0 failed**（相关八字前述真源Golden、日界、五行、布局、历法等）；没有触发全库所有非八字技法长时测试。
- TypeScript `tsc --noEmit`：通过。
- Vitest 七个八字前端测试文件共 **42/42 passed**；其中新增源右栏7项、流运神煞两维5项。
- Vite生产构建：构建成功；有原有大chunk warning、不影响交付。最后在CSS引入后又运行一次统一验证。
- 本批仍非八字整个一级模块所有原版设置排列与全部历史存档的100%穷尽测试。用户排除跨端实机。

## 后续仍需核销
- 原版更复杂时间域与阴阳节气来源所有组合、日时交界、命身宫不同起法、历史旧盘所有字段恢复；
- 八字古法盘/细盘/三栏个别功能与导出/AI数据链逐字段验收，流运跨古历大量案例边界；
- 全一级模块集中Rust全库、前端构建终验后才可称100%全功能完成。
