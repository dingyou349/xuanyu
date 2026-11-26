# 关系量化评分输入边界

原版 `astroextra_parts/relative.py::build_relative_score` 使用双方出生资料计算 ChartComp，再交给纯函数 `score_relative_comp`。本地 `relative_score_auto` 沿用同一流程，既有双人出生资料和跨盘容许度参考金标位于 `rust/horosa-western/src/astro_original_chartcomp_goldens.rs`。

本地 `relative_score` 还支持直接评分已经计算的 ChartComp；与 `web/src/direction/AstroOriginalDerivedPanel.tsx` 的现行输入校验一致，须提供 `outToInAsp` 或 `inToOutAsp` 至少一个数组。空 `comp` 或两方向均未提供数组时返回错误；数组存在但为空仍可表示无相位，返回中性分 50。自动路径在内部传入没有 `comp` 外层的 ChartComp，因此直接输入这类对象仍受支持。此处只校验数组存在及类型，不验证每一行或出生盘来源真实性。

原版评分纯函数将 `{}` 算成 50。`web/tests/fixtures/relative-score-v3132.json` 的 `old-score-0` 及对应历史输入保持原样；`relative_score_v3132.rs` 显式保留该来源期望，同时核对本地公开评分入口对该无效输入的拒绝。其余参考金标继续逐字段核对。本地入口的严格边界不代表参考纯函数的行为发生改变。

2026-11-16，修复前主代理串行运行 `relative_score_v3132` 测试套件：合法空数组测试通过，空对象金标边界和缺失输入拒绝测试按预期失败。修复后该套件复跑退出码 0，3 项通过，测试耗时 0.14 秒；真实双人出生资料的 `relative_score_auto` 金标待后续 Western 库全量测试确认。
