# 2026-10-12 七政原版逐叶解释与多条件嵌套编辑阶段验收

## 工程基线及范围

上一提交 master/origin/master 8557a15f3bf5a4b5ea570f651cc25aad72a45787。本轮原版依据为 Windows 星阙 qizheng_election_scan.py 中 explain_at 和 guolao_const.py 中 qizheng_sign_statuses；从原版 Python 未修改的 AST 函数体实际编译、执行、生成独立源码结果。原版全部技术家族仍有未核销的跨端页面、参数、数据恢复，不把本轮单家族新增源函数等同于27项一级模块完全完成。

## 九项实质批量补齐

1. 原版 all / AND：从真实子叶或嵌套组逐项计算，各子通过才算全通过，返回包含 pass 和 children 的原始树。
2. 原版 any / OR：有任意一项通过即通过。
3. 原版 not / NOT：原函数执行 not all(passes)，与原版 NOT 组只允许一子叶的校验器一致，不能当作多子 XOR 误解。
4. 原版 xor / XOR：统计通过叶的奇数个数，支持嵌套组合。
5. 原版 leaf 实际说明：kind、type、pass、actual 的结构、11个判据类型、没有 body 时的空文本及 body:地支宫·宿名宿·速±0.000 形式，原版七态追加 垣/庙/旺/乐/喜/怒 字串或 无，精确顺序匹配源 Python。
6. 原版 explain_at ±30秒单时刻查询：每个叶使用 source true_intervals 搜索真实 Swiss 曜星在候选JD前后30秒的时间窗，再以 JD 是否落区间判定。与上期所有11类叶、mode2/3动态28宿、真立春化禄及四余 Swiss 実算同源。输入要求有限 JD 与合法经纬地点、真叶参数、15层和24叶，错误拒绝并不返回模拟。
7. 真实原生运行 RPC qizheng/election/explain-at：新原生 Rust 逐叶说明引擎、正负速度及嵌套布尔判词，返回额外 stats 和 completeQizhengElectionScanAvailable=false；原生 scanner 构造被统一复用以保证 Swiss 模式与原主扫描完全一致。
8. 原生复合条件 GUI：图形方式支持添加/删除叶、添加嵌套组、四种逻辑切换、叶参数编辑；高级 JSON 导入任意支持层次的合法11叶树，拒绝预填 intervals、未知叶、NOT 多子、过深和过多叶。单条件简易界面仍可切换，独立操作不覆盖当前树。
9. 候选分钟与逐叶解释 GUI 联动：扫描出的原始 minuteRows 行旁可直接针对 pick 时刻执行真实 Swiss 解释，也支持自行输入一个本地时间查看完整 AND/OR/NOT/XOR 逐叶成功/失败、宫宿位置、速度与七态。

这里的九项属于同一个七政择日技术家族，是函数/业务能力，不是九个额外的一级技法。之前上期已实现的11类 Swiss 动态叶和原版分钟缩窗持续保留。

## 可重算的850组原版源码真实输出

生成脚本 scripts/generate-rust-qizheng-election-explain-oracle.py，输出 web/src-tauri/test-data/qizheng-election-explain-original-source-oracle.json。

生成器从真实原版文件提取 explain_at 与 qizheng_sign_statuses 完整 AST 源函数体，不重写，不用 Rust 反推 expected；实际运行850组，由原版 Python 直接产生完整递归树输出。覆盖十一叶类型、正负速度文本、七态原始顺序、AND/OR/NOT/XOR 单层及多层组合、无 body 空字符串，所有树字段与中文文案逐字比较。Rust 文件为 web/src-tauri/src/qizheng_election_explain.rs。

**限制：**当前 Windows Python 环境缺少 swisseph；源 explain_at 金标将 QizhengMoment 的实际宫宿速度与每叶区间作为明确注入的实验输入，因此真值验证的是未修改原版源码的组合逻辑和文字语义，不能假冒原版完整 Python+Swiss end-to-end 天文真值。本轮真机运行会直接从真实 Rust Swiss Ephemeris 查询即时位置，不使用 source golden 数据作为算法查表。仍需后续独立原版真实天文输出核销，才算全功能验收。

## 本轮路径

原版源提取生成器 scripts/generate-rust-qizheng-election-explain-oracle.py；
Rust 新模块 web/src-tauri/src/qizheng_election_explain.rs；
真实后端 web/src-tauri/src/qizheng_election_dynamic.rs、web/src-tauri/src/qizheng_election_snapshot.rs、web/src-tauri/src/lib.rs；
UI web/src/renderers/qizheng/QiZhengElectionTreeEditor.tsx、web/src/renderers/qizheng/QiZhengElectionDynamicPanel.tsx；
UI 新测试 web/tests/qizheng-election-explain-tree-native.test.tsx；
覆盖台账脚本 scripts/audit-technique-parity-coverage.py 与 docs/parity/2026-10-12-technique-coverage.json/md。

## 保守全功能剩余声明

原版27个一级模块均未获得全算法、全输入参数、全页面交互、保存恢复、全三端及原版实盘端到端对验的完全验收证据；不表示这27项均缺乏已实现算法。历史36条缺口与静态693锚点不视为当前尚缺独立技法准确数量。另有已知9项旧模块展示断言尚未重新核销，不在本轮选择的前端回归测试内。

原版解释文本入口接受 t 日期与 ad 纪年，本轮用户 GUI转换为 UTC JD 后输入原生引擎，而非完整复刻全部负年、古历、历史时区和所有源参数组合。完整真实 Python Swiss scan/explain_at 的独立实盘核对、完整历史日期及 Android/Harmony 真机与存档恢复仍缺。

## 真实已执行的专项

未修改原版 Python 函数 AST 成功产出850案例；Rust 源解释专项2/2通过，Rust 动态11叶+解释专项7/7通过；新增 UI 6/6 与旧七政动态 UI 7/7，共13/13通过，TypeScript类型检查通过。

**最终批量集中验收（真实执行）**：Rust 全库317/317通过、0失败，测试执行247.05秒、Rust阶段297.23秒；受影响7个前端测试文件46/46通过，前端阶段10.78秒；TypeScript静态类型检查以及Vite正式生产构建通过，Vite自身50.31秒、构建阶段80.73秒；全部三阶段总耗时388.80秒。只有此前已有的混合静动态模块导入及5.2MB构建chunk非阻断警告，Rust已有非阻断编译警告，无失败。

机器报告保留本机 .artifacts/qizheng-election-source-explain-nested-editor-final-validation.json，源代码提交不包含本地 .artifacts、Android或其他会话残留数算资产；本轮没有运行旧 modules.test.tsx 9项历史展示断言，不能将范围外测试称为通过。
