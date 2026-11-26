# 端点金标批次 2（predict/native + predict/pd + pc-operations）进度与死锁复盘

日期：2026-10-23。基线提交 `2cbe7e6`。本文记录批次 2 已落地的三块改动、一次进程内死锁的根因与修法，
以及端点回放的当前真值（这是唯一判据，任何「某端点已对齐」的说法必须以这里的数字为准）。

## 1. 端点回放实测（唯一真值）

跑法：

```bash
export TMP=<repo>/.artifacts/tmp TEMP=$TMP TMPDIR=$TMP   # 不设会 link.exe LNK1104 假红
HOROSA_ENDPOINT_REPLAY=1 HOROSA_ENDPOINT_GOLDENS=predict-native,predict-pd,pc-operations \
  HOROSA_ENDPOINT_MAX_DIFFS=6 HOROSA_ENDPOINT_SAMPLES=39 \
  cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test endpoint_goldens -- --nocapture
```

| 端点 | 基线 2cbe7e6 | 本次 | 用例总数 |
| --- | --- | --- | --- |
| predict-pd | 4/14 | **9/14** | 14 |
| predict-native | 7/62 | **22/62** | 62 |
| pc-operations | 2/39 | **5/39** | 39 |

回放明细写 `.artifacts/endpoint-golden-report.json`（`rust/server-rs/tests/endpoint_goldens.rs:345-350` 按端点合并写，
避免单跑一个端点把另两个键抹掉导致记分卡第 ⑤ 面分母缩水）。

## 2. predict/pd：排序判据改成严格浮点序（9/14）

参考侧 `astropy/astrostudy/perpredict.py:752/775/927/1594/1651/1665/1896` 的排序是**精确浮点比较、无 epsilon**。
我方 `rust/horosa-western/src/astro_primary_direction_original.rs` 原先在 :781 用 `1e-10` 吸附，把两个相差
5.68e-14（4 ulp）的弧判成平手后按带符号排（负弧在前），金标 b01 的行 560/561 次序恰好相反。

改法：排序键改成 `(abs(arc), arc, prom, sig)` 严格浮点序；另补一趟**仅 ≤1 ulp** 的相邻平手回退，
用于保住 1946/11/08 corpus 指纹用例（该例 568/569 是镜像对，差 1.421e-14 = 1 ulp，参考侧金标是精确平手）。

540 例 corpus 全量回放实测（用于证明「任何确定性规则都无法 100% 复现参考自身的 ulp 噪声」）：

| 判据 | 不一致例 | 不一致行 |
| --- | --- | --- |
| 严格（无容差） | 137 | 286 |
| ≤1 ulp 吸附 | 131 | 272 |
| ≤2 ulp | 124 | 260 |
| ≤4 ulp | 128 | 264 |
| 1e-13 | 116 | 240 |
| 旧 1e-10 吸附 | 117 | 242 |

剩余 5 例根因已定性，均**不改算法凑**：
- b08/b09/b10：Java BFF 层把经纬度量化到 1/60°（-33.87→-33n52、151.21→151e13、40.71→40.7167、-0.13→-0.1333），
  使 `sig=N_Pars Fortuna_0` 的弧恒偏 −8.128536875e-3 / +5.038e-3 / +3.883e-3 年。属服务侧经纬度量化（M 级，另立项）。
- b11：经纬度恰好整分，只剩 2018+ 未来纪元 ΔT 分支（`astro_primary_direction_original.rs:419`
  `dt_ref = 42.33232 + 1.390136*t + 0.0036433*t*t`）在 1.4e-14…1e-13 量级的 186 行差异。
- b01-pd-placidus：`pdtype=1` + `pdFrame=ecliptic` 的世俗主限投影我方返回 400（未接通独立原版投影），
  金标 200 共 840 行。属新模块（M–L 级）。

## 3. predict/native：`pd_sky_geometry` 改成严格四键（+6 例）

金标 `Result` 只有 `frame` / `points` / `circles` / `rows` 四键，多一键即契约违约。
`rust/horosa-western/src/astro_primary_sky_geometry.rs` 从旧 8 键（`jd/latitude/longitude/ramc/obliquity/natalPoints/
fullPrimaryDirectionsSupported/note`）整段重写为四键构建器，b01–b06 六例整例通过。

三处易错口径（逐位对照金标确认，模块头注释 `:1-26` 有完整版）：
1. 虚点黄经 `S_<体>_<asp> = 本体 + asp`、`D_<体>_<asp> = 本体 − asp`、`N_<体>_180 = 本体 + 180`，黄纬一律继承本体；
2. 轴点黄纬**不是 0**：金标 `N_Asc_0.lat == N_MC_0.lat == 33.2516168952549`，来自赤道升点 RA 与固定 23.44 换算；
3. `points` 的赤道换算只用 `frame.epsMean`，轴点黄经/宫头才用 `frame.eps`，两者混用差 0.001236569°。

b01 金标锚点（回归时对这几个值即可，均为无容差 f64 相等）：`frame.armc=276.9509203972028`、`frame.phi=39.9`、
`frame.eps=23.442362123789202`、`frame.epsMean=23.440580404912346`、`frame.jd=2447892.6666666665`，
`points` 99 项、`circles` 15 项、`rows` 687 项，`rows[0]={i:0,arc:0.1202187830573962,prom:"S_Neptune_90",sig:"N_Asc_0",cat:"Z",date:"1990-02-14 01:06:59"}`。

## 4. ⚠️ 进程内死锁：`SESSION_LOCK` 不可重入（重要教训）

### 现象
`cargo test -p horosa-western --lib` 跑到 `astro_primary_sky_geometry::tests::golden_b01_frame_points_circles_rows`
就**永久挂起**：测试框架连续打印 `has been running for over 60 seconds`，全量 suite 卡死不返回。
端点上同一路径也表现为 HTTP 请求永不返回（不是 500，也不是超时错误）。

### 根因
`rust/horosa-ephe/src/lib.rs:17` 的 `SESSION_LOCK: Mutex<()>` 是**不可重入的进程级 Mutex**，
`EphemerisSession::new()`（`:255-258`）在 `_guard` 字段里持锁直到会话析构。
`astro_primary_sky_geometry::compute()` 先开 `let ep = EphemerisSession::new(...)`（旧 :167），
再调 `crate::astro_primary_direction_original::compute(params)`（旧 :283），而后者内部（`:402`）
**又**开一个 `EphemerisSession::new(None)` → 同一线程二次加同一把锁 ⇒ 自锁。

### 修法
新增 `fn directions_pdlist(params: &Value) -> Result<Vec<Value>, String>`（`astro_primary_sky_geometry.rs:156-168`），
把主限表提到 `compute()` 开头、**在开星历会话之前**取（`:181-185`），旧 :283 的嵌套调用删除。

### 通用规则（写给后来人）
**凡是写会开 `EphemerisSession` 的函数，先自问调用链里有没有别的函数也开会话。** 有，就把内层数据提前算好传进来，
绝不在会话存活期间再进一次会话。`horosa_ephe::ut1_to_utc_no_session`（`:698` 附近）就是为此存在的无会话变体。

复验：`cargo test --offline -p horosa-western --lib astro_primary_sky_geometry` → 2 passed / 0.04s；
全量 `-p horosa-western --lib` → **200 passed / 0 failed / 31.98s**。

## 5. pc-operations：`astro.analysis` 端点接线（+3 例）

`rust/horosa-service/src/lib.rs` 的 `pc_operations()` 原先把 `astro.analysis` 硬编码早退成
`501 NOT_MIGRATED`，但引擎 `horosa_western::astroextra_engine::analyze_chart`
（`rust/horosa-western/src/astroextra_engine.rs:2284`，输出 14 键）早已是 `astroextra.py` 的逐字移植 ——
端点一直没接线。改为 match 臂 `"astro.analysis" => horosa_western::astroextra_engine::analyze_chart(&params)` 后，
`actual-factory-default/{egypt-calendar/absent, analysis-lab/{False,True}}` 三例整例通过（pc 2/39 → 5/39）。

剩余 34 例红：26 例 `astro.chart` + 6 例 `astro.analysis` 小差 + 2 例 controlled（已 PASS）。
`astro.chart` 的头号根因写在 `docs/parity/2026-10-23-pc-chart-truth-spec.md`：端点走的是
`horosa_western::astro_engine::compute_western_chart`（只 6 键 chart），而正确实现是契约层
`horosa_contract::kinds::c_python_core::astrology::astrology`（27 键 chart + Java 专有 `LifeMasterDeg74` 注入）。

## 6. 契约层：撤掉两处过期 `#[ignore]`

`astrology_golden` 自 Phase-1 起挂着 `#[ignore = "astrology 的 chart 键待 kinperchart::chart_obj() 剩余 14 组字段"]`。
实测 `cargo test --offline -p horosa-contract --lib kinds::c_python_core::astrology::tests -- --ignored` →
「astrology: 25/25 例逐字段一致」，ignore 前提已消失，故删除；连带修三处失真注释
（`astrology.rs:30-31`、`astro_relative.rs:185-186`、`astro_relative.rs:726-728`）。
门禁 `cargo test --offline -p horosa-contract --lib` → **56 passed / 0 failed / 1 ignored**
（剩 `astro_relative.rs` 的 `debug_dump_astrology` 临时诊断）。

## 7. 本次门禁实录

| 门 | 结果 |
| --- | --- |
| `cargo test --offline -p horosa-western --lib` | 200 passed / 0 failed / 31.98s |
| `cargo test --offline -p horosa-contract --lib` | 56 passed / 0 failed / 1 ignored |
| `cargo run --offline -q -p xtask -- verify-goldens` | 1168/1168（39 kind）+ all 40 kinds covered，EXIT=0 |
| 端点回放（三端点） | pd 9/14 · native 22/62 · pc 5/39 |

## 8. 未完成（批次 2 剩余）

- `predict/pd` 5 例：b08/b09/b10 服务侧经纬度量化、b11 未来纪元 ΔT、b01-pd-placidus 世俗主限投影。
- `predict/native` 40 例：15 例 `status 500`（`Unsupported original astroextra method`，solar_return/lunar_return/profection 的 t0/t1/t2）、
  `pd_sky_geometry` 余例、`solar_arc`/`planetary_arc` 的 `chart.objects` 顺序与缺键、`ephemeris` 整组数值、
  `geo24`/`helio96` 的 bodies 数量、`planetreturn` 求根、`pdchart`、`solar_lunar_return`、`light`/`layers`。
- `pc-operations` 34 例：26 例 `astro.chart` 需接契约层（含 `inject_life_master_deg` 的 `asc` 分派与插入位置）、
  6 例 `astro.analysis` 小差（`extraLots` 1.75e-9、`egyptianCalendar.siriusRising` 应为 null、`temperaments` 计数差 1）。