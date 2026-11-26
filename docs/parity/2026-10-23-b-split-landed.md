# B 类 17 kind 拆分落地（2026-10-23）

拆分目标：把 17 个 B 类（Python 厂商引擎）kind 从大杂烩文件搬进 `rust/horosa-contract/src/kinds/b-vendor-python/<kind>.rs`，**只 move 不改语义**，使每个 kind 能单独跑门禁。依据 `docs/architecture/2026-10-23-type-migration-plan.md`（目标目录）与 `docs/architecture/2026-10-23-technique-module-map.md`（切割点）。

## 0. 结论（数字均可复算）

- 17/17 已拆分，新文件合计 **12827 行**（`cd rust/horosa-contract/src && wc -l kinds/b-vendor-python/*.rs`）。
- 单技法门禁：17 个 kind 逐个 PASS，例数与 `rust/server-rs/tests/goldens/SUMMARY.json` 一致；`--type B` 17 行全 PASS；全量 1168/1168（39 kind）。
- 机器化自检：`node scripts/audit/technique-dod.mjs --check` → G1–G7 全 PASS，`split=22/40`（=A 类 5 + B 类 17）、`tests=40/40`。
- 语义零改动：未动金标、未改比较器、未加白名单；`git diff` 对搬走代码逐字等价（仅 import 前缀 `super::` → `crate::`、可见性 pub(crate) 化、`include_str!` 相对路径调整）。

## 1. 17 行映射表（kind | 新文件（行数）| 原文件现状）

| kind | 新文件 `rust/horosa-contract/src/kinds/b-vendor-python/` | 原文件现状 |
|---|---|---|
| qimen | qimen.rs（28） | `rust/horosa-contract/src/qimen.rs` 整体迁走，文件已删（0 行） |
| taiyi | taiyi.rs（104） | `rust/horosa-contract/src/taiyi.rs` 已删（0） |
| jinkou | jinkou.rs（92） | `rust/horosa-contract/src/jinkou.rs` 已删（0） |
| wuzhao | wuzhao.rs（85） | `rust/horosa-contract/src/wuzhao.rs` 已删（0） |
| geomancy | geomancy.rs（2555） | `rust/horosa-contract/src/geomancy.rs` 已删（0） |
| tieban | tieban.rs（696） | `rust/horosa-contract/src/tieban.rs` 已删（0） |
| qizhengkin | qizhengkin.rs（1076） | `rust/horosa-contract/src/qizhengkin.rs` 已删（0） |
| chunzi | chunzi.rs（1488） | `rust/horosa-contract/src/shusuan_kinastro/chunzi.rs` 已删（0） |
| jingjue | jingjue.rs（478） | `rust/horosa-contract/src/kin_python.rs` 3771 → **203** |
| taixuan | taixuan.rs（813） | 同上（kin_python.rs 剩余共享层） |
| shenyishu | shenyishu.rs（792） | 同上 |
| wangji | wangji.rs（1539） | 同上 |
| fendjing | fendjing.rs（232） | `rust/horosa-contract/src/shusuan_kinastro.rs` 15790 → **12797** |
| shaozi | shaozi.rs（593） | 同上（剩共享层 + 12k 行数据区） |
| nanji | nanji.rs（657） | 同上 |
| beiji | beiji.rs（629） | 同上 |
| xianqin | xianqin.rs（946） | 同上 |

前 8 个由 Lead 提交 `18493df`（`git show --name-status --format="" 18493df` 可查 R 记录）；后 9 个为本轮工作区改动（未 commit）。每个新文件头部 5 行 provenance 注释写明切出日期、原文件、数据表归属。

## 2. 接线（唯一分派表）

`rust/horosa-contract/src/lib.rs:802-835` 的 `calculate_legacy_at` 是 40 kind 唯一入口，B 类 17 臂全部指向新文件：`:802` qimen、`:806` taiyi、`:807` jinkou、`:821` chunzi、`:822` fendjing、`:823` shaozi、`:824` nanji、`:825` beiji、`:826` xianqin、`:827` qizhengkin、`:828` tieban、`:829` jingjue、`:830` taixuan、`:831` shenyishu、`:832` wangji、`:833` wuzhao、`:834` geomancy。模块声明见 `rust/horosa-contract/src/kinds/b-vendor-python/mod.rs:8-24`（17 个 `pub mod`，文件头 `:1-6` 写明「只放契约层适配，算法仍在引擎 crate」）。

## 3. 共享件登记（task-63 约束 #4）

搬到契约层后仍被多个 kind 复用、因此**留在原位并提 pub(crate)**（位置 = `rust/horosa-contract/src/shusuan_kinastro.rs`）：

| 共享件 | 位置 | 调用点（证据 `file:line`） |
|---|---|---|
| 基础层 clean_text/json_safe/display_text/row/build_snapshot/gender_cn_java/timezone_to_float/utc_label/split_datetime/next_day_gz/TIANGAN/DIZHI | `:120-:441` | `fendjing.rs:7`、`nanji.rs:7`、`beiji.rs:7`、`xianqin.rs:7`、`shaozi.rs:7`，另 `tieban.rs:33`/`qizhengkin.rs:41`/`chunzi.rs:14` 既有 import |
| PillarBase + pillar_base/lunar_month_ganzhi/hour_ganzhi（日级柱） | `:454-:538` | `fendjing.rs:7`、`shaozi.rs:7`（authoritative_pillars） |
| authoritative_pillars / table_str / value_text（本轮新上提） | `:554` / `:582` / `:591` | authoritative_pillars → `shaozi.rs:7`；table_str → `shaozi.rs:7`、`nanji.rs:7`；value_text → `shaozi.rs:7`、`nanji.rs:7`、`beiji.rs:7`、`xianqin.rs:7` |
| 数据表 TWOGAN / SHAOZI_*（8 个）/ NANJI_TIAOWEN_JSON / BEIJI_*（2 个）/ CHINSTAR+GUI_JIAN_GE+XIANGTAI_FU | `:607`、`:12629-:12729` 起 | `fendjing.rs:8`、`shaozi.rs:8`、`nanji.rs:8`、`beiji.rs:8`、`xianqin.rs:8`（各 1-8 项） |

`rust/horosa-contract/src/kin_python.rs:1-24` 登记了跨 kind 共享件（PyRandom/MT_* 及 jj_row/jj_build_snapshot/tx_*）与 TODO：命名待统一为 `py_kin_common::*`，需与 28 处调用点同批改（2026-10-23 决定本轮不改）。

## 4. 门禁与验证（实测输出）

| 命令 | 实测结果 |
|---|---|
| `cargo build --offline -p horosa-contract` | Finished，exit 0 |
| `cargo run --offline -q -p xtask -- verify-goldens --kinds fendjing,shaozi,nanji,beiji,xianqin` | 39 kind 行全 PASS；beiji 24/24、fendjing 24/24、nanji 24/24、shaozi 24/24、xianqin 21/21；末行 `verify-goldens: 1168/1168（39 kind，--kinds ...）` |
| `cargo run ... --type B` | `verify-goldens: 1168/1168（39 kind，--type B（17 kind））`，17 行全 PASS |
| `cargo run ... -- verify-goldens`（全量） | `verify-goldens: 1168/1168（39 kind，全部）` |
| `cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test bff_goldens` | `ok. 4 passed; 0 failed; 0 ignored`，finished in 312.67s（单二进制串行跑 39 kind，门禁耗时主要在此） |
| `cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test conclusion_assertions` | `ok. 5 passed; 0 failed; 0 ignored`，finished in 315.44s（log `.artifacts/tmp/conclusion_assertions.log`，EXIT=0） |
| `node scripts/audit/technique-dod.mjs --check` | G1–G7 PASS、`split=22/40`、`tests=40/40`、`docLines=100`、`CHECK PASS all` |

每 kind 专属单技法测试：golden 断言随实现搬到新文件底部，函数名 `<kind>_golden` → `cargo test --offline -p horosa-contract <kind>_golden` 可单跑。证据：`fendjing.rs:229`、`shaozi.rs:590`、`nanji.rs:654`、`beiji.rs:626`、`xianqin.rs:943`（前 12 个同理，`scripts/audit/technique-dod.mjs` 的 `TEST_EVIDENCE` 已同步到新路径）。

## 5. 遗留 / 风险 / 未做

1. **数据区未搬**：`shusuan_kinastro.rs` 仍剩 12198 行数据表（`:607` TWOGAN 起至文件尾）。理由：ZH_CN 繁简表被全族共享，且 `scripts/kin-contract-tables/` 生成脚本按该文件路径回写 → 搬迁会同时改生成器，收益低风险高。同批 `geomancy` 的数据留在 `rust/horosa-contract/src/data/geomancy/`，靠 `include_str!("../../data/geomancy/...")` 引用。
2. **pre-existing dead_code 警告未清**（拆分前就有，逐字搬运带出）：`shusuan_kinastro.rs:709` TWOGAN_FIELDS；`nanji.rs:28/34/40/45/49` 5 个常量；`nanji.rs:169/176/189` 3 个 fn；`beiji.rs`、`shaozi.rs`、`xianqin.rs` 亦有个别。清理属单独任务，本轮不动语义。
3. **DOD 看板文档未重生成**：`docs/parity/2026-10-23-technique-dod-board.md` 主表仍显示旧位置与「未拆分」，需 `node scripts/audit/technique-dod.mjs --write` 刷新（`--check` 只校验真值源，不比对文档正文）。
4. **每批次 `docs/parity/2026-10-23-b-phase-<kind>.md` 未逐份补**：本文合并了 17 kind 的红因/改法/证据/复跑命令，逐 kind 小文档留待需要时从本文拆出。
5. **共享件命名不统一**（kin_python.rs 的 jj_/tx_ 前缀）与 `shusuan_kinastro.rs` 巨型数据文件，是后续「契约层瘦身」的既定技术债，见 `docs/architecture/2026-10-23-technique-module-map.md`。
6. **无法单点验证的偶发**：本轮一次全量 xtask 曾报 `cargo test exit 101` 但报告 1168/1168，直接跑 `--test bff_goldens` 得 4 passed（疑为并发持锁/瞬时），已于 10:33 干净重跑复核：`.artifacts/tmp/gate_full.log` 末行 `verify-goldens: 1168/1168（39 kind，全部）` + `EXIT=0`。

## 6. 待清 dead_code 清单（这些是 move 前就有的，不是本轮引入）

`shusuan_kinastro.rs:709` TWOGAN_FIELDS；`nanji.rs:28/34/40/45/49`（NANJI_WUHU_DUN / NANJI_WUSHU_DUN / NANJI_SOLAR_MONTH_ZHI / NANJI_JIANCHU_ALIASES / NANJI_XIU_ALIASES）；`nanji.rs:169/176/189`（nanji_year_pillar / nanji_month_pillar / nanji_hour_pillar）；另 `wangji.rs:452`、`shenyishu.rs:26` 属上一批。清理时需另开任务并复跑全量金标（删 public 常量可能影响 wire 可读性）。

---
复跑命令（全绿口径）：`cargo run --offline -q -p xtask -- verify-goldens` + `cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test bff_goldens` + `node scripts/audit/technique-dod.mjs --check`。
