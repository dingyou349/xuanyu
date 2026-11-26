# R1 Rust 结构收敛计划：单一计算库 + 两个薄壳

> 目标（用户 m00768/m00775 原话）：「ts 代码只负责前端渲染和调度后端 rust 算法，技法的计算都用 rust 实现」。
> 本文件是**结构收敛**的实施计划与排程；金标验收本身见 `docs/architecture/2026-10-19-contract-batch-spec.md`。

## 1. 问题（实测，不是猜测）

| 编号 | 现象 | 证据 |
|---|---|---|
| P1 | 算法装在壳里 | crate `horosa` = `web/src-tauri`，197 个 `.rs` / 3.43MB，其中**只有 `lib.rs` 一个模块含 `#[tauri::command]`**（7 个命令），其余 170 个都是纯算法/测试模块 |
| P2 | 反向依赖 | `rust/horosa-engine/Cargo.toml` 里 `horosa_lib = { package = "horosa", path = "../../web/src-tauri" }` ⇒ 服务端契约层依赖桌面壳 |
| P3 | 两张分派表 | 桌面端 `web/src-tauri/src/lib.rs` 的 `calculate_chart` 只认 11 个 kind；BFF `rust/horosa-engine/src/contract/mod.rs` 认 39 个 kind ⇒ **同一技法在桌面端算不了** |
| P4 | 契约层在错的地方 | 39 kind 的 CATALOG/validate/信封全在 `rust/horosa-engine`（服务端 crate）里，桌面端拿不到 |

后果：桌面端能算的技法数量（11）远小于后端金标已验收的技法数量（当前 33 个 kind / 686 例）。

## 2. 目标结构

```
      ┌────────────────────────┐          ┌────────────────────────┐
      │ web/src-tauri  (壳)    │          │ rust/server-rs   (壳)  │
      │ tauri 命令/窗口/插件   │          │ axum 路由 + Spring 信封│
      └───────────┬────────────┘          └───────────┬────────────┘
                  │  calculate_chart()                 │  calculate_at()
                  └────────────►  horosa-core  ◄───────┘
                        （全部技法算法 + contract/** + 唯一 dispatch）
```

**唯一允许的依赖方向**：`horosa-core` ← `web/src-tauri`，`horosa-core` ← `horosa-engine` ← `server-rs`。
`horosa-core` 不许依赖上面三个中的任何一个（星历/历法底座一并搬进去）。

## 3. 机器排程（按依赖闭包切批，每批单独可编译）

- 生成器：`node scripts/audit/rust-move-plan.mjs`（只读分析，写 `.artifacts/rust-move-plan.json` 与本文件 AUTO 段）
- 分类口径：壳 = 出现 `#[tauri::command]` / `AppHandle` / `State<'` / `tauri::Wry` 等；测试专用 = `lib.rs` 里
  `#[cfg(test)] mod x;` 声明，或模块名以 `_tests`/`_goldens`/`_validation` 结尾；其余为算法。
- 依赖边同时统计三类引用，否则会把活模块误判成孤儿：`crate::m` / 裸 `m::`、`#[path = "..."]` 引入、
  兄弟 crate 的 `horosa_lib::m` 直调。

<!-- BEGIN AUTO (scripts/audit/rust-move-plan.mjs 生成，勿手改) -->

- 源：`web/src-tauri/src`，197 个 .rs、197 个顶层模块、3.43 MB
- 算法模块：170 个 / 3449 KB
- 测试专用模块（`#[cfg(test)]` 声明或 `*_tests/*_goldens/*_validation` 命名）：26 个 / 268 KB —— 随测试迁 `horosa-core/tests` 或留在壳里
- 壳模块（含 `#[tauri::command]` / `AppHandle` / `State<'`）：1 个 / 63 KB

| 批次 | 依赖深度 | 模块数 | 体积 KB | 模块 |
|---|---|---|---|---|
| B1 | 0–0 | 25 | 413 | `ephemeris` `bazi_lunar` `india_varga` `tarot_meaning_engine` `tarot_shuffle_engine` `bazi_columns` `shusuan_heluo` `india_rectification_rules` `jieqi_cnyibu_original` `qizheng_election_mansion` `western_time_lords` `astro_primary_terms_source` `qimen_settings_source` `qimen_standard_snapshot` `qizheng_election_snapshot` `shusuan_shaozi_foundations` `western_lots` `ziwei_engine` `astro_original_derived_antiscias` `bazi_ui_flows` `bazi_ui_gods` `bazi_ui_metadata` `cetian_natal` `cetian_yiyu` `fengshui_three_native` |
| B2 | 0–0 | 25 | 286 | `fixtures_engine` `guice_full_snapshot` `lingqi_engine` `planetarium_astrodata_original` `qimen_bagong_tables` `qimen_native_options` `qimen_native_shensha` `qimen_native_snapshot` `qimen_native_yuanju` `qizheng_election_interval` `qizheng_guolao_ancient` `secondary_source_kernels` `taiyi_duanfa` `taiyi_geju` `taiyi_nayin` `taiyi_school` `taiyi_shuli` `taiyi_tables` `western_classical_degrees` `western_original_guostar` `western_original_relations` `western_original_surround` `xuanshi` `main` `python_unicode14` |
| B3 | 1–1 | 25 | 372 | `western_objects` `traditional_solar_terms` `bazi_analysis` `bazi_calendar` `tarot_report_detail_engine` `tarot_timing_engine` `tarot_verdict_engine` `bazi_lunar_shouxing` `shusuan_heluo_judgement` `bazi_interpretation` `calendar_engine` `guice_xiaoliuren_source` `india_source_value` `qimen_fa_p1_original` `qizheng_election_rows` `tarot_opening_engine` `tarot_oracle36_engine` `tarot_oracle52_engine` `tarot_report_tail_engine` `astro_primary_projection_engine` `astro_primary_solar_keys` `astro_primary_special_points` `astro_primary_sphere_samples` `feigong_snapshot_native` `guice_source_qigua` |
| B4 | 1–3 | 25 | 422 | `qimen_native_shike` `qizheng_election_explain` `shusuan_shaozi_natal` `shusuan_zhengchuan_dading` `shusuan_zhengchuan_liuqin` `taiyi_engine` `western_six_techniques` `taiyi_snapshot` `astro_engine` `tarot_draw_engine` `qimen_native_planes` `guice_source_engine` `qizheng_election_dynamic` `auxiliary_gong12` `bazi_lunar_core` `feigong_original_native` `qimen_fa_p3_original` `shusuan_heluo_solar_term` `fenzhi_swiss_chart` `shusuan_heluo_snapshot` `taiyi_nongli` `western_original_receptions` `chart_parameters` `tarot_pair_engine` `bazi_ui` |
| B5 | 3–4 | 25 | 513 | `chart3d_state` `qimen_native_exegesis` `qizheng_natal` `tarot_report_verdict_pair_engine` `astro_original_chartcomp` `astro_original_derived_parity` `chart3d_legacy` `guice_full_remainder` `shusuan_heluo_birth` `western_original_besiegement` `india_kernel` `astro_predictive_original` `tarot_reading_envelope` `acg_engine` `qimen_jinhan_native` `qimen_native_birth` `tarot_etteilla_engine` `astro_original_cycles_audit` `astro_original_derived_fixed_stars` `astro_original_derived_su28_metadata` `astro_original_derived_su28_modes` `astro_primary_bounds_original` `astro_primary_event_chart` `astro_primary_legacy_original` `astro_primary_sky_geometry` |
| B6 | 4–6 | 25 | 677 | `astro_primary_term_direction_original` `qimen_bagong_native` `tarot_continental_engine` `tarot_historical_engine` `astroextra_engine` `india_basics` `astro_primary_direction_original` `india_yogas` `qimen_native_pan` `tarot_oracle36_report` `astro_primary_release_original` `astro_return_original` `astro_solar_arc_full_original` `astro_swiss_events_original` `astro_term_distributions_original` `india_graha_dasha` `tarot_etteilla_report` `india_virtual_points` `metaphysics_engine` `astro_direction_swiss_original` `election_scan_support` `qimen_core_contract` `astro_primary_event_markers` `astro_primary_release_dignity` `tarot_oracle52_report` |
| B7 | 7–12 | 20 | 767 | `india_primitives` `election_scan_leaves` `india_extended_dasha` `shusuan_canping` `india_dasha` `election_scan_ext_leaves` `india_kp_muhurta` `election_scan_engine` `india_transit` `india_natal` `india_rasi_dasha` `india_strengths` `india_tajaka_pure` `india_prashna_rules` `india_annual` `india_ayurdaya` `india_rectification_event` `india_prashna` `india_rectification_scan` `india_engine` |

- 壳模块清单（留在 `web/src-tauri`）：`lib`
- 零被引用的算法模块（搬迁时优先核对是否僵尸）：`main` `python_unicode14` `taiyi_snapshot`

<!-- END AUTO -->

## 4. 搬迁顺序（每步必须可编译、可回滚）

| 步 | 内容 | 验收 |
|---|---|---|
| 步 0 | 建 `rust/horosa-core` 骨架（本文件同期）：`supported_kinds() -> &[]`、`dispatch(...) -> Err("未搬迁")`、`assert_registry_matches_goldens()` + 2 个骨架单测 | `cargo test --offline --manifest-path rust/horosa-core/Cargo.toml` → 2 passed；**不动任何现有文件** |
| 步 1 | `git mv` 把 `rust/horosa-engine/src/contract/**` 迁进 `horosa-core/src/contract/**`，`horosa-engine` 改为转发 | 全量 `cargo test --test bff_goldens` 仍 33 kind 全 OK |
| 步 2 | 按 AUTO 表 B1→B7 分批搬 `web/src-tauri/src` 的算法模块（每批一个提交）；`horosa-core` 先 `depend horosa_lib` 打通星历 | 每批 `cargo build`（两壳 + core）绿；累计到 B7 后 `horosa-core` 自洽 |
| 步 3 | 剪反向依赖：`horosa-core` 不再依赖 `horosa`；`horosa`/`horosa-engine` 改为依赖 `horosa-core` | `cargo build` 三 crate 绿；`cargo tree` 中 `horosa` 不出现在 `horosa-core` 的依赖里 |
| 步 4 | 合并两张分派表：`calculate_chart` 与 `calculate_at` 都改成一行转发 `horosa_core::dispatch`；`supported_kinds()` 与 `bff_goldens::MIGRATED` 由 `assert_registry_matches_goldens()` 断言相等 | 桌面端可算 kind 数 11 → 39；两个断言测试绿 |
| 步 5 | 出证据：`cargo tree`、`supported_kinds()` 列表、桌面端/BFF 同参数同输出抽样（≥5 kind × 3 例） | 写进本节末尾 |

## 5. 硬约束

1. **金标是唯一真值**。搬迁只允许改位置与可见性，不允许改任何算法的数值行为；每批搬完必须重跑
   `cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test bff_goldens`（33 kind / 686 例）。
2. **不许删测试、不许加 `#[ignore]`** 来让搬迁通过。
3. **测试模块归属**：`*_tests/*_goldens/*_validation` 一族跟着 `#[cfg(test)]` 走 —— 搬 `horosa-core/tests/`
   或留在壳里，但**同一份断言只能存在一处**（禁止复制成两份 oracle）。
4. **一次只搬一批**，每批单独提交，便于二分定位回归。
5. 搬迁期间若有队友在改算法文件，先停并发、后搬迁（物理搬迁会与并行编辑冲突）。

## 6. 风险

| 风险 | 影响 | 处置 |
|---|---|---|
| `web/src-tauri` 的 `build.rs`/`tauri.conf.json`/Android·Harmony 工程引用源文件路径 | 桌面端打包失败 | 步 3 后跑 `cargo test --lib bazi` 基线（30 passed / 1 pre-existing failure）与 `pnpm build` 冒烟 |
| `#[path]` 引入与 `include!` 宏在搬迁后路径失效 | 编译红 | 按 AUTO 表逐批 `cargo build` 立即暴露；`bazi_lunar_core` 是两个模块 `#[path]` 共用的特例 |
| 星历会话是进程级 `SESSION_LOCK`（`src/ephemeris.rs`） | 并发测试死锁 | 搬迁不改语义；测试维持 `--test-threads=1` |
| 前端 `invokeRustBackend("calculate_chart")` 依赖命令名与参数形状 | 桌面端页面白屏 | 步 4 保持命令名与入参不变，只换内部转发 |
| 契约层搬迁触发 `contract/goldens.rs` 路径（`CARGO_MANIFEST_DIR` 相对路径） | 金标找不到 | `horosa-core` 内用 `env!("CARGO_MANIFEST_DIR")` 重新定位到 `rust/server-rs/tests/goldens`，并在步 1 验证 |

## 7. 复跑

```powershell
node scripts/audit/rust-move-plan.mjs                     # 重新生成排程与本文件 AUTO 段
node scripts/audit/rust-move-plan.mjs --check             # 只看摘要
cargo test --offline --manifest-path rust/horosa-core/Cargo.toml   # 骨架/一致性断言
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test bff_goldens  # 金标总验
```
