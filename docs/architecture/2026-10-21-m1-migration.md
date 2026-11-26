# B1 · M1 迁移记录（2026-10-21 起）

设计：`docs/superpowers/specs/2026-10-21-rust-offline-backend-design.md` §3/§12。
原则：每批必须 `cargo check`（core + Tauri）通过、BFF 金标 767/779（仅 `qizhengkin 0/12`）。

> 更新（2026-10-22）：767/779 是当时数字；当前 BFF 金标 779/779 全绿，`qizhengkin` 已迁移，`lingqijing` 无金标文件（39 个 kind 有），契约 catalog 共 40 kind。

## 批次 1（`88e110b`）

| 模块 | 依赖 | 备注 |
|---|---|---|
| `taiyi_tables` | 无 | 常量表，JS 源机械提取 |
| `taiyi_geju` | serde_json | 太乙格局 |
| `qimen_bagong_tables` | 无 | 八宫表 |

壳 `web/src-tauri/src/lib.rs` 用 `pub use horosa_core::{...}` 保留 `crate::<module>` 路径，调用方零改动。

验证：core 2 passed；Tauri check 通过；金标 2 passed。

## 批次 2（`6958ff0`）

| 模块 | 依赖 | 备注 |
|---|---|---|
| `ziwei_engine` + `ziwei_data/` | serde/serde_json | 紫微引擎与 20 份数据表 |
| `taiyi_engine` | serde_json + core `taiyi_tables` | 太乙核心排盘 |
| `taiyi_shuli` / `taiyi_duanfa` / `taiyi_school` / `taiyi_nayin` | serde_json | 自包含 |
| `xuanshi` | serde_json | 事件排序/fail-closed 辅助 |

core 新增 `serde` 依赖与紫微 12 宫冒烟测试。

验证：core **8 passed**；Tauri check 通过；金标 2 passed。

## 批次 3：`horosa-ephe`（`9bda684`）

| 内容 | 说明 |
|---|---|
| `ephemeris.rs` → `horosa-ephe/src/lib.rs` | Swiss FFI、会话锁、日/逆儒略日 |
| `vendor/swisseph` + `native/` | 1.6MB 固定上游源码与 I/O 胶水，C 只编译一次 |
| `chart_parameters` | 参数身份/宫制/岁差/时区/`chart_time`；依赖 ephe，不再依赖 Tauri |
| Tauri 壳 | `pub mod ephemeris { pub use horosa_ephe::*; }`、`chart_parameters` 同名转发；移除 `cc` 构建依赖 |
| `kinperchart` | 星历与 `chart_parameters` 改用 `horosa_ephe`；仍保留 Tauri 依赖用于 `compute_western_chart`/`astroextra` |
| 数据路径 | 生产仍由 Tauri `setup` 显式 `set_data_path(resource_dir/ephe)`；库内兜底 `HOROSA_EPHE_PATH` → crate resources → `web/src-tauri/resources/ephe`，缺 `sepl_18/semo_18` fail-closed |

验证：`cargo test -p horosa-ephe` 3 passed（含真实星历求太阳）；`kinperchart` lib **23 passed**；Tauri 集成测试 1 passed；BFF 金标 2 passed（767/779）。

## 批次 4：西占底座 `horosa-western` + `horosa-bazi`

| 内容 | 说明 |
|---|---|
| `horosa-western` | `astro_engine`、`western_objects`、`western_lots`、5 个 `western_original_*` 与 `resources/western-*`、`test-data/western-lots-oracle` |
| `planetary_hours` | 从 `astroextra_engine` 抽出（日出/日落 24 小时制），Tauri 保留同名 delegate |
| `horosa-bazi` | `bazi_lunar`（含 core/shouxing 子模块）、`bazi_columns/analysis/calendar/interpretation`、`bazi_ui` 家族、`auxiliary_gong12`、`metaphysics::compute_java_bazi`、`traditional_solar_terms`；`resources/bazi`、`resources/bazi-lunar`、`resources/bazi-ui`、对应 oracles 一并迁移 |
| 壳 | `pub use horosa_western::{...}`、`pub use horosa_bazi::{...}`；`metaphysics_engine::compute_java_bazi` 改为一行 delegate |
| 叶子 crate | `kinperchart`、`astrostudycn`、`kinwuzhao` 全部去掉 `horosa_lib`，纳入 root workspace；`check-layers` 把三者不得依赖壳写成硬门 |

验证：`horosa-western` **21 passed**、`horosa-bazi` **21 passed**、`astrostudycn`/`kinwuzhao` 全绿、`kinperchart` 23 passed、Tauri check 通过、BFF 金标待本批最终结果。`check-layers` 只剩 `engine -> horosa` 一条迁移期警告。

## 批次 5：西占扩展 + `horosa-contract`

| 内容 | 说明 |
|---|---|
| `horosa-western` 扩展 | `acg_engine`、`astroextra_engine`、`chart3d_legacy`、`astro_predictive_original`、`astro_direction_swiss_original`（含 4 个 path 子模块与 12 个金标子模块）、`western_time_lords`、`qizheng_election_mansion`；oracles/资源随迁 |
| `horosa-contract` | `rust/horosa-engine/src/contract/**` → `rust/horosa-contract/src/`（`mod.rs`→`lib.rs`），`contract/data`、`data/ziwei` 一并迁移；engine 改为 `pub use horosa_contract as contract` |
| 分派 | 移除 `calculate_chart_public` 通用回退；每个 legacy kind 必须有显式契约分支，缺失即 `Engine("contract branch missing…")` |
| 依赖 | 合同内 ephe/chart_parameters/western/bazi 调用改用新 crate；仅剩 `qimen`、`qizheng_natal`、`india_engine` 三处临时 `horosa_lib` |

验证：`horosa-contract` **42 passed / 2 ignored**；`horosa-western` **85 passed**；BFF 金标 2 passed（**767/779**）。`check-layers`：14 包，仅 `contract->horosa` 与 `engine->horosa` 两条迁移期警告。

## 批次 6：qimen / qizheng / india 三族

| 新 crate | 内容 | 验证 |
|---|---|---|
| `horosa-qizheng` | `qizheng_natal`、election dynamic/explain/rows/snapshot/interval + 资源/金标；Tauri RPC 测试改为本地函数 | 26 passed |
| `horosa-qimen` | 16 个 `qimen_*` 原生模块 + 13 份 test-data；`test_shim` 仅在测试中替代壳 RPC/calculate_chart | 44 passed |
| `horosa-india` | `india_engine` 依赖闭包 20 个模块 + 本地表 + 22 份 oracles + `python_unicode14`/`india_source_value` | 84 passed |

- 合同已删除 `horosa_lib` 依赖，`cargo tree -p horosa-contract` 不再出现 Tauri。
- `check-layers` 把 contract→horosa 改为硬失败；当前仅剩 `horosa-engine -> horosa` 一条迁移期警告（engine 兼容壳的 `calculate_chart_public` / `is_native_chart_kind`）。
- Tauri 壳保留同名 `pub use` 转发，桌面命令与旧路径不变。

## 已识别阻塞（下一批）

1. **engine 兼容壳**：`horosa-engine` 仍有 `horosa_lib::calculate_chart_public` 与 `is_native_chart_kind` 两条调用；M2 把 server-rs 切到 service 后，engine 只保留 `pub use horosa_contract`，即可删除 `horosa_lib`。
2. **资源路径**：`shusuan_heluo`、`cetian_*`、`fengshui_three_native`、`tarot_meaning_engine` 等仍引用 `web/src-tauri/{test-data,resources}`；后续按 `horosa-assets` / `assets-manifest.json` 收口。
3. **Tauri 剩余算法模块**：`shusuan_canping`、`lingqi_engine`、`chart3d_state`、`taiyi_nongli` 等尚未迁出；engine 的 `calculate_chart_public` 依赖它们。

## 下一批候选

- `horosa-service` 骨架 + `/api/v1/calculate` 新信封（M2）
- `shusuan_canping` / `lingqi_engine` / `chart3d_state` / `taiyi_nongli` 迁 core 或独立 L0b
- `tarot_shuffle_engine`（需 core 加 `sha2`）
