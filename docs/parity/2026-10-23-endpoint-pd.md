# 端点金标批次 2-A：predict-pd 14 例（2026-10-23）

## 0. 结论
- `predict-pd` 回放 **4/14 → 9/14**（`HOROSA_ENDPOINT_GOLDENS=predict-pd`，报告 `.artifacts/endpoint-golden-report.json`）。
- 唯一改动文件 `rust/horosa-western/src/astro_primary_direction_original.rs`：排序 `:776-786`（1e-10 吸附 → 严格浮点序）+ `:787-807`（≤1 ulp 平手回退）。
- 通过 9 例：b01/b02/b03/b04/b05/b06/b07/b12-pd-default + b01-pd-alchabitius；失败 5 例全部是**数值输入口径**或**未接通投影**，与排序无关。

## 1. 排序：旧的 epsilon 吸附违背参考语义
- 参考 `astropy\astrostudy\perpredict.py:752/775/927/1594/1651/1665/1896` 是 `pdlist.sort(key=lambda r: (abs(r[0]), r[0], r[1], r[2]))`，**精确浮点比较、无 epsilon**。
- 旧实现用 1e-10 吸附：|direct| 与 |converse| 被判等值后按带符号排（负数在前）。端点金标 b01 行 560/561 恰是反例——`[81.35350838376223,"N_Pars Fortuna_180","N_North Node_0"]` 在 `[-81.35350838376229,"N_North Node_180","N_Pars Fortuna_0"]` 之前，两值差 5.68e-14 = **4 ulp**，参考明确不等。
- 改严格序后 12 个 bXX-pd-default 通过 8 例（原 3 例：b03/b04/b07），b01-pd-alchabitius 仍过。

## 2. 1946 corpus 指纹回归 → ≤1 ulp 平手判据
- 严格序会让 `independent_historical_and_future_original_corpus_cases`（`:1038`，用例定义 `:1045-1080` 段）的 1946/11/08 例（726 行）指纹变 `445fb7224eb52350` ≠ `9d3449f01626b62e`：该例 568/569 行是镜像对，我方 `+79.50606574239986912` / `-79.50606574239988333`（差 1.421e-14 = **1 ulp**），参考 `golden_alcabitius_ptolemy_v266.ndjson.gz` case_0004 idx568 `[-79.50606574239936,"N_Pars Fortuna_0","N_North Node_0"]` 是**精确平手** → Python 按 signed 排 → 负数在前。
- 故在 `:787-807` 补单趟相邻修正：仅当相邻两行 |arc| 的 f64 位模式相差 ≤1 ulp 时视为平手、回退带符号比较；4 ulp 的 b01 不受影响（回放已验证）。1946 指纹恢复 `9d3449f01626b62e`。
- 540 例 corpus 全量回放（探针已删，输出 `.artifacts/tmp/pd_corpus_ours.json`）：行数与数值无系统性偏差（big>1e-9 共 4855 行、small 233832 行、maxSmall 9.99e-10），但**参考自身 1 ulp 噪声方向随机**（case_0008 负数在前、case_0019 正数在前），任何确定性规则都无法 100% 复现参考行序。各判据 badCases/badRows：严格 137/286、≤1 ulp 131/272、≤2 ulp 124/260、≤4 ulp 128/264、绝对 1e-13 116/240、**旧 1e-10 117/242**——旧吸附同样与参考不一致，只是恰好让被采样的两个用例通过。

## 3. 剩余 5 例逐条
| 例 | 实测差异 | 根因 |
| --- | --- | --- |
| b08-pd-default | big 262 行 / small 122 行 / 日期错 262 行 / 名字互换 23 行 | 输入 1/60° 量化：-33.87→-33n52(-33.8667)、151.21→151e13(151.2167)，我方直传原始小数 → Asc/MC/Vertex/Pars Fortuna 黄经偏移；sig=`N_Pars Fortuna_0` 的 50 行弧恒 **-0.008128536875 年**。small 差另来自 2024 出生例的未来 ΔT 外推 |
| b09-pd-default | big 190 行 / small 0 | 量化 40.71→40.7167（lon -74 本身整分）→ sig=`N_Pars Fortuna_0` 恒 **+5.038e-3** |
| b10-pd-default | big 247 行 / small 0 | 量化 -0.13→-0.1333（lat 51.5=51n30 整分）→ sig=`N_Pars Fortuna_0` 恒 **+3.883e-3** |
| b11-pd-default | small 186 行（1.4e-14…1e-13），日期全同 | 经纬度恰好整分，只剩 2018+ 未来 ΔT 分支：`:419` `dt_ref = 42.33232 + 1.390136 * t + 0.0036433 * t * t` 与金标参考 ΔT 差 |
| b01-pd-placidus | 我方 400 `INVALID_INPUT: placidus 的世俗主限仍未接通独立原版投影，拒绝黄道假数据`；金标 200 共 840 行（pd={pdMethod:core_placidus,pdtype:1,pdTimeKey:Ptolemy,pdFrame:ecliptic}） | `normalized_options` `:77-182` 的 pdtype=1 只放行 placidus/regiomontanus/campanus/topocentric；`pdFrame=ecliptic` 的世俗主限投影未实现（新模块，M–L 级） |

## 4. 门禁实测
- `cargo test --offline -p horosa-western --lib` → `200 passed; 0 failed`（含 1946 指纹用例；日志 `.artifacts/tmp/pd_lib2.log`）。
- `cargo run --offline -q -p xtask -- verify-goldens` → `1168/1168（39 kind，全部）` + `all 40 kinds covered (39 BFF goldens + lingqijing JS oracle)`，**EXIT=0**（日志 `.artifacts/tmp/gate_pd2.log`）。期间一次 LNK1104 是并行任务占用 `target\debug\deps\bff_goldens-*.exe`，与本改动无关。
- `cargo build --offline -p horosa-service` → EXIT=0（`.artifacts/tmp/build_pd.log`）。
- 同次三端点回放：predict-pd **9/14**（本任务）；predict-native 16/62、pc-operations 5/39 当刻受其他并行任务改动影响，不作为本任务结论。

## 5. 后续（不在本批）
- b08/b09/b10 要闭环需在服务侧复刻 Java BFF PerChart 的 1/60° 经纬度量化（可参考 `horosa_contract::java_args` 里的 `direction()`，`rust/horosa-contract/src/lib.rs:560`）；影响 pd 的 Asc/MC/角点，属 M 级，需与 pc/native 同批评估。
- b11/b08 的 small 差需校准 2018+ ΔT 分支（`:419`）与金标参考口径（corpus note：mean eps + ΔT(date)、DE441）。
- b01-pd-placidus 需实现 pdtype=1 + pdFrame=ecliptic 的世俗主限投影（M–L 新模块）。
- `original_fnv_6dp`（`:844`）按行序哈希，对 1 ulp 噪声敏感；建议用例外注明「镜像对行序参考侧噪声不可复现」，避免数值微调反复对指纹。
