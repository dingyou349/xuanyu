# 数算：神数正传·邵子流派完整本命四项 Rust 源逐字对齐

日期：2026-10-11。接续 6dd1843 的「五基础数据/先后天命卦」移植。

## 明确技法归属与能力边界

本阶段原始出处是 **星阙的 `zhengchuanShaoziLocal.js`，属于「神数正传」中的邵子流派**。与截图中另一个独立入口「邵子神数」（部分来自 `webshaozisrv.py` 的服务端算法）不能等同，更不能宣布九项数算已经完成。

本次实现了神数正传·邵子流派，星阙源本命算法 `calcShaozi` 的真实五基础运算后续部分：
1. 后天卦六爻完整装卦：64 卦原始卦宫与爻名、纳甲、伏神、世应、阴阳、动爻和原生六爻结构字段。
2. 四项本命：性情（世爻五行本数）、祖业（最近世爻父母爻、五行生数）、财运（妻财爻太玄玉景）、职业（官鬼爻太玄玉景）。
3. 太玄玉景真实八十一首、九爻归藏数、归藏卦、96 气数及六十四卦配数。
4. 原版 `zhengchuanShaoziVerses.json` 的完整 6,144 条条文数据检索，按四项所算条文号提供原始正文。
5. 原版数表缺值导致 `undefined` 属性应被省略的分支保留；1,201 组中 100 组只输出真实半盘与缺数说明，不能补造后天或断语。

## 可重复生成的原版真实结果

脚本：`scripts/import-shusuan-shaozi-natal-source.cjs`

直接执行星阙存档源码：
- `.data/pc-build-spike/src/utils/zhengchuanShaoziLocal.js::calcShaozi` 及所有四项判读函数；
- `.data/pc-build-spike/src/components/gua/GuaConst.js` 的 64 卦定义；
- `.data/pc-build-spike/src/components/gua/LiuYaoEngine.js::analyzeGua`（非模拟六爻结果）；
- 原始八十一首、六亲/世应相关古籍数据 `zhengchuanShaoziTables.json`；
- 原版所有 `zhengchuanShaoziVerses.json` 条文。

原版 `liuyaoFacade.js` 会牵入 Umi、Ant Design、`print-js` 等 UI 依赖；脚本仅用包装器将 `guaFromLines` 转发原版 `GuaConst::getGua64`，将 `analyzeLiuyao` 转发**原始真实 `LiuYaoEngine::analyzeGua`**，因为 `dressGua` 仅使用 `yaos` 和 `palaceType` 两字段；不以自制解释或快照返回取代其算法。不要误写成无包装器直接加载完整 Web UI。

生成：
- `web/src-tauri/test-data/shusuan-shaozi-natal-original-oracle.json`，来自原版 JS 的 **1,201 组完整 `calcShaozi` 结果**、**384 组 64 卦×6 动爻装卦真值**；
- `web/src-tauri/test-data/shusuan-shaozi-natal-static-source.json`，来自原版的 64 卦逐字结构、先天卦宫、世应/卦身、伏神、源表和 6,144 条原文；
- 生成依赖实际原始源码，原文件缺失时直接报错，不从 Rust 结果反向写入金标。

## Rust 计算和接口

新增 `web/src-tauri/src/shusuan_shaozi_natal.rs` 真正实现动态计算；复用已通过 1,201 组验收的 `shusuan_shaozi_foundations::calculate`，依源静态数表逐爻生成动态字段，运行 Rust 计算四项本命，不存在按请求哈希返回历史整盘的 fixture 方式。

正式 Tauri 后端专属入口：
`chart_rpc(action="shusuan/zhengchuan-shaozi-natal",payload={params:{pillars:["癸巳","戊午","乙巳","辛巳"],gender:"男",fatherAge:27,motherAge:26,lunarMonth:5,lunarDay:13,isLeapMonth:false,yuan:"zhong"}})`

返回 `ResultCode:0`、`Result.reading`（等于原始 `calcShaozi` JSON）、`Result.verses`（四项编号与原版正文），`completeShusuanReportAvailable:false`。兼容别名 `shusuan/shaozi-natal`。

**未开启 `calculate_chart(kind="shaozi")` 也未宣称整体 `shusuan` 完成**，因为独立「邵子神数」服务原链、神数正传各派寿命/大运流年、完整 UI 参数与排盘结果尚未统一移植；错误提示必须保持真实，不容假成功。

## 验收

- `shusuan_shaozi_natal::tests::all_1201_original_shaozi_natal_calcs_match_each_field`：1,201/1,201 组完整本命原版逐字段对齐，1,101 组算至四项、100 组保留原版半盘。
- `shusuan_shaozi_natal::tests::all_64_guas_six_moving_lines_match_original_dress`：384/384 个真实原版装卦逐字段一致。
- `source_natal_classic_verdict_and_verse_texts`：古籍癸巳年例中先天「天风姤」、后天「火雷噬嗑」、性情 4323、祖业 7872、财运 8178、职业 10378、四项原版条文全部存在。
- `rpc_returns_original_full_natal_but_not_unported_longevity_and_annual`：原生 RPC 真实计算、世应位置、缺参错误与完整报告未完成标记。
- 原有 1,201 组五基础链仍需全库回归保持零误差。完整 Rust 和 TypeScript 验收以最终执行记录为准。

## 必须继续推进的其它项目

- 真正 **独立邵子神数** Python 本机服务路由与所有流派/干支/起数/条文。
- 「神数正传」其它四派、寿命／终身运／流年文本、参评、铁板、鬼谷、北极、南极、蠢子、河洛，原版全部参数和排盘完整结果。
- 数算原有 UI 仍存在历史固定数盘的兜底文本；另一个并行会话正在修改该页，**本次不应越过未提交工作合并或覆盖 UI**。后续需清除示例假值、让每一项可见参数真实进入原生 RPC、Android/iOS 真机验收。

本阶段严格只提交新增 Rust 模块、原版真值脚本与来源数据、相关 RPC 独有新增内容和中文说明，保持并行的参评数、塔罗、其他未提交改动原样。
## 本阶段终版验证记录
- 新增 Rust 专项测试 `shusuan_shaozi_natal`：**4/4 通过**。
- Rust 全库 `cargo test --lib -- --test-threads=4`：**222/222 通过**，零失败。
- TypeScript `tsc --noEmit`：通过。
- Vite 生产构建：通过；项目原有静动态混合导入和 chunk 体积警告存在。
- 原版源程序二次生成 `shusuan-shaozi-natal-original-oracle.json`、`shusuan-shaozi-natal-static-source.json`，SHA-256 均一致，不允许反向从 Rust 合成黄金数据。
