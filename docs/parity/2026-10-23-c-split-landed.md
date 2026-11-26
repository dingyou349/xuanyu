# C 类 17 kind 拆分落地（一技法一文件）

日期：2026-10-23
参考根：`C:\Users\mi\Desktop\Horosa\horosa-mobile`（HEAD `801443f` 后的未提交工作区）
任务：task-101（契约冻结 Phase A 收尾项之一）。原则 **只 move 不改语义**：算法实现仍在各引擎 crate，本目录只放契约层适配/组装代码。

## 1. 拆分结果

| 原文件（HEAD 行数 → 现值） | 新文件（行数 / 搬走的入口 fn） | 共享层留下（标 † 的为本次提升 `pub(crate)`） |
| --- | --- | --- |
| `rust/horosa-contract/src/astro_derived.rs`（759 → 240） | `harmonic.rs` 47 / `harmonic`；`draconic.rs` 38 / `draconic`；`relocation.rs` 56 / `relocation`；`germany.rs` 400 / `germany`（含 `germany_golden`） | `CHART_OBJ_KEYS`、`EVENT_PLANETS`、`EVENT_ANGLES`、`PARS_FORTUNA`、`SIGNS`†、`unsigned_distance`、`terms_variant_of`†、`derived_positions`†、`derived_conjunctions`†、`python_chart_params`†、`derived_chart`†、`astroextra_args`† |
| `rust/horosa-contract/src/astro_relative.rs`（1290 → 937） | `astrology.rs` 137 / `astrology`；`india.rs` 67 / `india_at`；`synastry.rs` 100 / `synastry`；`composite.rs` 75 / `composite` | 18 个 helper 全部 `pub(crate)`：`direction_text`、`western_params`、`planet_sign_predict`、`western_predictives`、`perchart_sections`、`patch_angle_objects`、`apply_via_combusta`、`refresh_fixed_star_keys`、`project_java_four_columns`、`project_java_direction`、`inject_life_master_deg`、`relative_pair`、`relative_result`、`object_lons`、`angle_lon`、`short_arc_midpoint`、`angles_sorted_by_lon`、`const ANGLE_IDS` |
| `rust/horosa-contract/src/astro_predictive.rs`（HEAD 1470 → 搬移时盘上 1611 → 1412） | `profection.rs` 71 / `profection`；`solararc.rs` 19 / `solararc`；`planetaryarc.rs` 31 / `planetaryarc`；`zodiacalrelease.rs` 83 / `zodiacalrelease`；`solarreturn.rs` 37 / `solarreturn`；`lunarreturn.rs` 18 / `lunarreturn` | 返照建盘主流程全部留原文件（均 `pub(crate)`）：`NatalChart`（struct + `jd`/`aspect_objects` 字段 + `load`/`object_lon`/`rotated_objects`/`rotated_aspect_objects`/`rotated_lots`）、`TROPICAL_YEAR`、`LIST_SIGNS`、`aspects_to_natal`、`chart_order_objects`、`solar_return_jd`、`target_moment`、`ephemeris_session`、`source_truthy`、`arc_snapshot`、`return_chart` |

**关于 1611**：搬移时 `astro_predictive.rs` 已含 rust-engine 并行新增的 `dir_chart_for` / `dir_chart_from` / `givenyear` / `predict_native_args` / `geo_arg`，脚本按当前盘上版本一次性读取-搬移-写回，未覆盖其改动；`git diff --stat` 该文件净减少 198 行，新增行只有 `pub(crate)` 前缀与 `debug_dump_case` 一行改写。

### 1.1 注册与分派

- `rust/horosa-contract/src/kinds/c-python-core/mod.rs`：17 个 `pub mod`（analysis / astrology / chart3d / composite / draconic / germany / harmonic / india / lunarreturn / planetaryarc / profection / relocation / secondary / solararc / solarreturn / synastry / zodiacalrelease）。
- `rust/horosa-contract/src/kinds/mod.rs`：新增 `#[path = "d-frontend-js/mod.rs"] pub mod d_frontend_js;`。
- `rust/horosa-contract/src/kinds/d-frontend-js/{mod.rs,lingqijing.rs}`（6 + 14 行）：`lingqijing` 为薄转发，调用 `horosa_qimen::lingqi_engine::compute_lingqi(&v.params)`。理由：算法与 6 行金标断言归属 `horosa-qimen`，跨 crate 整体搬动会牵动依赖图，违反 move-only。
- `rust/horosa-contract/src/lib.rs:798-841`（`calculate_legacy_at`）：10 条分派臂改为 `kinds::c_python_core::<kind>::<kind>(v)` 与 `kinds::c_python_core::india::india_at(v, today)`；`astro_relative::legacy_at`、`astro_predictive::legacy` 在本 crate 内引用数 = 0（两函数与其 `legacy` 包装已删除）。
- 文档注释同步：`astro_relative.rs:24-25` 的 `legacy_at` 说明改为指向 `crate::kinds::c_python_core::india::india_at`；`astro_derived.rs` 原 germany 段头改为「共享：星座名表（`derived_positions` 与 germany 共用）」。

## 2. 门禁实测（2026-10-23 11:5x–12:2x +0800）

| # | 命令 | 实测结果 |
| --- | --- | --- |
| ① | `TMP=.artifacts/tmp/contract TEMP=.artifacts/tmp/contract cargo run -p xtask --offline -- verify-goldens` | exit 0，`verify-goldens: 1168/1168（39 kind，全部）`、`all 40 kinds covered (39 BFF goldens + lingqijing JS oracle)`；39 个金标 kind 全 PASS（profection 28/28、solararc 25/25、solarreturn 22/22、synastry 18/18、zodiacalrelease 42/42、germany 28/28） |
| ② | `node scripts/audit/technique-dod.mjs --write` 后 `--check` | `split=40/40`、G1–G7 全 PASS、`CHECK PASS all`；`docLines=100 rows=40` 与 JSON 一致 |
| ③ | `node scripts/audit/alignment-scorecard.mjs --write` 后 `--check` | ④ 拆分 40/40 OK；`OK --check 一致（108 行）`。⑤ 端点级 1/115 WARN、⑦ 跨平台 ABI 611/1022 WARN（stale）为既有项，与本拆分无关 |
| ④ | `cargo test -p horosa-contract --lib --offline` | exit 0，`test result: ok. 55 passed; 0 failed; 2 ignored; finished in 235.56s`。搬进 kind 文件的 10 个金标测试均运行并通过（`kinds::c_python_core::{solararc,zodiacalrelease,lunarreturn,solarreturn,synastry}::tests::*_golden` 等）；2 个 ignored 分别是 `kinds/c-python-core/astrology.rs:133` 的 `astrology_golden`（Phase-2 chart 键）与 `astro_relative.rs:922` 的 `#[ignore = "临时诊断"]`，均为拆分前既有 |

## 3. 遗留与风险

- **dead_code 均为 move 前已存在**（非拆分引入）：`astro_derived.rs:27 const CHART_OBJ_KEYS`（HEAD 版本即只有定义）、`astro_relative.rs:332 fn find_house_for_lon`（HEAD 版本即只有定义）、`kinds/c-python-core/germany.rs:22 const BASIC_FIVE`（原 germany 段内即未使用）、`astro_predictive.rs` 的 `NatalChart.stamp_date` 字段。保留原样以免在 move-only 任务里扩大改动面，建议单开清理任务。
- **`astrology` 的 chart 键仍未就绪**：`astrology_golden` 保留原 `#[ignore = "astrology 的 chart 键待 kinperchart::chart_obj() 剩余 14 组字段（Phase-2 未完）"]`；`astrology_golden_non_chart` 仍在共享层 `astro_relative.rs`。40/40「专属测试」门禁对 astrology 靠该 `#[ignore]` 测试占位，Phase-2 完成后需去掉 `#[ignore]`。
- **并发协作**：`astro_predictive.rs` 在搬移期间被 rust-engine 修改；脚本一次性读取-计算-写回，事后核对 `dir_chart_for` / `dir_chart_from` / `givenyear` / `predict_native_args` 均仍在盘上。若后续继续拆该文件 `transits` 段，需重读现场。
- 未提交（按纪律由 Lead 统一 commit）。本轮涉及：`rust/horosa-contract/src/{lib.rs,astro_derived.rs,astro_relative.rs,astro_predictive.rs}`、`rust/horosa-contract/src/kinds/{mod.rs,c-python-core/*.rs,d-frontend-js/*.rs}`，外加 `--write` 生成的看板文档（`docs/parity/2026-10-23-{technique-dod-board,alignment-scorecard,renderer-dod-board}.md`）。
