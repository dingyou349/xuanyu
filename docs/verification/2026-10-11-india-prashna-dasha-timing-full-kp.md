# KP 问事盘五层 Vimshottari 与 Timing Windows 原生服务全字段对齐

日期：2026-10-11。基线：最新 `master` 提交 `924901c`；本轮在上一阶段已验收的 KP 问数分宫、CSL、九曜 Significator、Vara 及七项 RP 之后继续。

## 独立真值

唯一独立服务真值是之前从 Windows 星阙**实际运行** Python `astropy/websrv/webindiasrv.py::_prashna_kp_block` 与 `astropy/astrostudy/india/prashna.py::assemble_kp_horary`，连同 Swiss 星历，取得并冻结在 `web/src-tauri/test-data/india-prashna-oracle.json` 的原版输出。该文件不在本轮从 Rust 生成；本轮未重跑原版 Python 生成器，不能称为“本轮重新生成独立 golden”。

本轮测试在 `india_prashna_rules::tests::original_frozen_kp_question_placidus_cusps_source_golden` 中选择全部 **249 个问数**及 **23 组事项／宫制／经纬度／时区／无本命输入的边界用例，共 272 组**。扩展比对 `dashaPath` 整体对象、`timingWindows` 完整有序数组，以及原版 KP 服务输出的全部 20 个源码字段；原有实际 Swiss 宫始采用不超过 0.00002° 的浮点容差，`dashaPath` 的数值与 datetime 逐层比较（数值 1e-8 容差），其他对象字段与评分／原因／排序严格比较。新增 `targetLon` 作为玄语 RPC 明示问数分段经度的额外展示字段，不冒充原版字段。

## 实际移植和集成

1. `web/src-tauri/src/india_prashna_rules.rs::kp_horary_cusps` 将已经按原版单元级对验的 `horary_vimshottari_path` 实际连接到**冻结问事时刻的真实月亮经度**，计算五层（Maha、Antar、Pratyantar、Sookshma、Prana），每层 9 个候选子运，共至多 45 个窗口，逐级仅沿问时所处的一支下钻，完整保留日期、分钟显示与微秒 ISO 日期。
2. 还原原版 `dashaYearLength` 入参及 **365.25／365.2425／360／365.2422／365.2563** 五个允许值和原版 1e-6 浮点容差，未知值退回 365.25，而非擅自接受任意运年。
3. `question_time_significators` 延续原版节点代理宫位处理，额外输出内部的 `houses_by_planet` 九曜真实占宫与所主宫并集，且**不会**错误地用 A/B/C/D 去重 ranked 列表代替应期窗口需要的原始宫集合。
4. `timing_windows` 正式接入真实七项 RP、事项宫组、节点代理后的九曜宫集合、五层子运。完全按原版「RP 命中 +2、每事项宫命中 +1、层级 +0.1」评分，并以原版稳定排序保留前 8 个候选；不会将其解读成事件必然发生的概率。
5. `kp_horary_cusps` 现在补齐原版 `matter`、`primaryHouse` 及 `dashaPath`、`timingWindows`，KP 子模块可以返回星阙原版 20 个字段的完整数据合同。额外回归发现未知问事主题时原版仍输出默认 `primaryHouse=1`，不能错误地从 `judgement` 的缺失键取 null；已改为按原版独立解析默认／手选主判宫。`completePrashnaAvailable:false` 仍保留，因为整个印度问事服务还包含其他流派。
6. `web/src/renderers/vedic/VedicKpHoraryPanel.tsx` 新增运年长度切换、五层运期的当前有效主星与九子期展开，以及前八个应期候选的主星、级别、起止、活动状态、分数和逐条评分依据。所有值来自真实 Rust RPC；响应缺失 5 层/九窗口结构或错误时拒绝展示。
7. `web/tests/vedic-kp-horary-native.test.tsx` 增加原生参数透传、旧时间窗口失效、运期层数与高分窗口渲染、缺失结构拒绝展示。测试桩仅供 React 消费验证，内含原版运行结果中的真实活动分支；非活动兄弟窗口由展示桩生成，**不得当作数学 golden**。

## 验证及剩余缺口

- 专项：`cargo test --manifest-path web/src-tauri/Cargo.toml original_frozen_kp_question_placidus_cusps_source_golden --lib`；`cargo test --manifest-path web/src-tauri/Cargo.toml kp_rpc_dasha_and_timing_are_dynamic_not_fixed_golden_values --lib`。
- 全 Rust：`cargo test --manifest-path web/src-tauri/Cargo.toml --lib`。
- UI：`pnpm --dir web typecheck`；`pnpm --dir web exec vitest run tests/vedic-kp-horary-native.test.tsx tests/native-india-routing.test.ts tests/vedic-studio.test.tsx tests/native-vedic-varga.test.tsx tests/native-vedic-dasha-display.test.tsx`；`pnpm --dir web build`。

**未完成与下阶段**：虽然 **KP 子模块本身**已按冻结原版 20 个字段对齐，`india_prashna::compute_india_prashna` 的整个问事多流派服务仍未原生合并，Parashari 与 Tajika 事项盘和其 UI/参数仍有缺口。完整 Indian Prashna/所有印度技法不能因此声明已 100% 移植。尚有其他星阙数算、紫微、七政四余、西占细节继续逐项对齐。

本轮只提交 `india_prashna_rules.rs`、KP 移动端面板、对应前端测试和本中文验收报告；保护此前其他会话留下的神数正传导入脚本、独立 oracle、Android 星历资源、`gradlew` 行尾等未提交变动。
