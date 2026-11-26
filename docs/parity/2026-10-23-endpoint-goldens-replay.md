# 端点金标 Rust 回放门禁（115 例）

- 任务：把 `rust/server-rs/tests/endpoints/` 的 115 例端点金标变成真门禁（此前无人回放）。测试：新建 `rust/server-rs/tests/endpoint_goldens.rs`（350 行）+ `rust/server-rs/Cargo.toml` 三个 dev-deps。
- **当前状态：114/115 红**（`predict-pd` 0/14、`predict-native` 0/62、`pc-operations` 1/39）。不是测试写错：回放走真实 HTTP 层、比较语义与 1,168 例 kind 金标同源，每条差异都能落到具体实现路径（§5）。**未放宽、未跳过任何一例。**

## 1 怎么跑

```bash
export PATH="$HOME/.cargo/bin:$PATH"
export TMP="$(cygpath -w $PWD/.artifacts/tmp)"; export TEMP="$TMP"
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test endpoint_goldens -- --nocapture
```

单端点 `HOROSA_ENDPOINT_GOLDENS=predict-pd`；诊断 `HOROSA_ENDPOINT_MAX_DIFFS`(8) / `HOROSA_ENDPOINT_SAMPLES`(3)；全量明细 `.artifacts/endpoint-golden-report.json`。实测尾部：`test result: FAILED. 0 passed; 1 failed; finished in 7.13s`。

## 2 回放方式与比较语义

- 入口 `horosa_service::app()`（`rust/horosa-service/src/lib.rs:62`）+ `tower::ServiceExt::oneshot`，**走 HTTP 层**（`predict_native`/`pc_operations` 是私有 fn，HTTP 才是用户路径）；请求按金标 `method/path/headers/body` 重建，body 经 `serde_json::to_vec`。
- 相等语义逐字照抄 `bff_goldens.rs` 的 `diff`（键集合双向、数组长度+逐元素、字符串、f64，`-0.0==0.0`、`1==1.0`）。唯一加强：`strip_volatile` 递归删键（`timingMs` 嵌在 `Result.meta`，照 `bff_goldens.rs:166-172` 只删顶层会漏）。
- 忽略键 = `SUMMARY.volatileKeys`(`receivedAt`/`coreVersion`/`timingMs`) ∪ 文件级 `volatileKeys` ∪ `calculatedAt`；并断言 volatile 集合仍含 `receivedAt`/`coreVersion`（录制器口径漂移会静默放宽）。
- 非 200 只比 status + `code`。面积断言三处：`SUMMARY.totalCases==115`、逐文件 `cases.len()==14/62/39` 且文件 `endpoint` 字段与文件名一致、全量回放 `declared_total`/`replayed_total` 都 ==115。

## 3 门禁输出（每端点一行）

```
      predict-pd: FAIL    0/14   cases=14 first=b01-pd-default /ResultCode: missing (expected 0)
  predict-native: FAIL    0/62   cases=62 first=b01-primary_direction /Result/pd: missing (expected [[0.1202…])
   pc-operations: FAIL    1/39   cases=39 first=actual-factory-default /response/Result/params/birth: "2000/01/01 12:34:56" != expected "2000-01-01 12:34:56"
```

## 4 负例自检（比较器非空转）

`HOROSA_ENDPOINT_GOLDEN_DIR` 指向副本，把副本中**唯一通过**的 `controlled-Julian-last-day` 的 `response.Result.date` 由 `1582-10-04 12:00:00` 篡改为 `1582-10-05 12:00:00`（副本 `.artifacts/endpoint-neg/`，脚本 `.artifacts/endpoint-neg-tamper.py`）：

```
baseline pc 1 / 39 tampered_case_failing= False
tampered pc 0 / 39 tampered_case_failing= True /response/Result/date: "1582-10-04 12:00:00" != expected "1582-10-05 12:00:00"
```

⇒ 该例由 PASS 转 FAIL，证明那 1/39 的"通过"不是比较器失效。

## 5 缺陷分簇（114 例，actual=Rust，expected=legacy 金标）

| 簇 | endpoint / method | 例数 | 首个证据（截断） | 性质 |
| --- | --- | --- | --- | --- |
| A1 | predict-pd default（b03/04/07/12） | 4 | `/ResultCode: missing (expected 0)` | 信封缺 `ResultCode`（`horosa-service/src/lib.rs:1417-1432` 只返回 `{"Result":{"pd":…}}`） |
| A2 | predict-pd default（9 例） | 9 | `/Result/pd/560/0: -81.353508… != 81.353508…`、`/560/1 "N_North Node_180" != "N_Pars Fortuna_180"` | 相邻两行成对互换 + 翻符号（排序/符号差，非纯精度） |
| A3 | predict-pd `b01-pd-placidus` | 1 | 400「ptolemy 的世俗主限仍未接通独立原版投影，拒绝黄道假数据」 | Rust 主动拒算，金标 200 |
| B1 | predict-native `primary_direction` | 6 | `/Result/pd: missing`；我方 `pdlist/count/projection/pdTimeKey/zodiacal/siderealAyanamsa` | 信封与字段名不同 |
| B2 | predict-native `pd_sky_geometry` | 6 | `/Result/frame: missing`（金标 frame/points/circles/rows，我方 jd/latitude/longitude/ramc…） | 结构完全不同 |
| B3 | predict-native `solar_return`/`lunar_return`/`profection`/`transits` | 20 | 500 `ENGINE_ERROR`「Unsupported original astroextra method: …」/「行运需要真实目标日期」 | 功能缺口（含参数契约不一致） |
| B5 | `planetary_arc`/`solar_arc`/`solar_lunar_return` | 12 | `/Result/date: missing`（或 `"2026-10-21"` 截断到日）；`objects/0/id "Pallas" != "Pluto"`；`/lat`/`/ra`/pos/chart missing | 截断 + 对象集合/字段缺 |
| B7 | `planetreturn` | 4 | `/Result/returns/0/jd 2458521.6221 != 2458521.6224`、datetime 差 29 s；Moon → 500「原版多重回归未支持此星体: Moon」 | 精度 + 功能缺口 |
| B8 | `chart3d`/`ephemeris`/`progressions`/`secondary-source`/`primary_directed_chart` | 14 | `/Result/eps: missing`、`bodies` 12 != 10；`rise/jd 2447891.749375 != 2447892.483126`；`target/time "12:00" != "12:00:00"`；400「original family missing」；500「请选择具有真实主限弧的事件」 | 字段缺 + 精度 + 入参契约 + 2 例主动拒算 |
| C1 | pc-operations `*/params/*` | 28 | `birth "2000/01/01 12:34:56" != "2000-01-01 12:34:56"`、`lat 26.0666… != "26n04"`、缺省键 termsVariant/showPdBounds/pdtype/pdMethod/pdTimeKey/pdDirect | 回显口径（金标原样回 DMS 串 + 补默认值，我方规范化数字 + 不补） |
| C2 | pc-operations `astro.analysis` | 9 | 501 `NOT_MIGRATED`「astro.analysis 尚未移植到本地 Rust 服务」（`horosa-service/src/lib.rs:409-414`） | 功能缺口 |
| C3 | pc-operations `controlled-J2000-UTC` | 1 | `/response/Result/date "2000-01-01 11:59:59" != "12:00:00"` | 1 秒差 |

## 6 m0 落地与决策点

- `scripts/ci/m0.sh` 在 `cargo xtask verify-goldens` 之后新增一步 `cargo test --test endpoint_goldens`（注释含 115 例来源、volatile 口径、负例开关）。
- **该步今天会红**（114/115），m0 会停在此处。三条路需决策：①先修实现（B3/B4/C2 等 26 例纯功能缺口，A1/A3/B1/B2 是信封口径，C1 需先定"回显原样还是规范化"）；②本步改 opt-in（等于暂不设门禁）；③判定金标口径已过期（录制自 legacy，Rust 有意改信封）→ 按新契约重录，属另一任务（需改录制器 + 契约文档）。
- 未擅自做的事：不放宽比较、不 skip、不改金标、不动 `bff_goldens.rs`/`conclusion_assertions.rs`/`support/`。

## 7 未覆盖 / 诚实边界

1. 未复核金标 `deterministic`（录制器已两轮验过），也不做 `coreFingerprint` 与 `.runtime/active-core.json` 交叉校验（端点录制与核心版本无耦合，kind 金标那边已做）。
2. 金标 `headers` 全是 `Content-Type: application/json`，未覆盖鉴权/错误头路径。
3. `pc-operations` 顶层本就没有 `ResultCode`（金标也没有），故"缺 ResultCode"只对 `predict-pd` 成立；`predict-native` 我方多出 `completeModuleAvailable`，diff 报 unexpected key。
4. `MAX_DIFFS=8` 会截断长 diff（A2 每例真差异多于 8 条），完整清单需提高该值复跑。

## 8 产物

| 路径 | 说明 |
| --- | --- |
| `rust/server-rs/tests/endpoint_goldens.rs` | 新建测试（回放 + 三处面积断言 + 负例开关） |
| `rust/server-rs/Cargo.toml` + `scripts/ci/m0.sh` | dev-deps（axum `=0.8` / tower `=0.5`(util) / http-body-util `0.1`）+ 新增一步（verify-goldens 之后） |
| `.artifacts/endpoint-golden-report{,-neg}.json`、`.artifacts/endpoint-neg/`、`endpoint-neg-tamper.py` | 全量失败明细（基线/篡改副本）+ 篡改副本与脚本（负例可复跑） |
## 9 决策记录（Lead 2026-10-23）

选 **① 修实现**，分三步走；不选「判定口径过期后重录」，也不删除门禁：

1. **金标是唯一真值，不重录**。114 例差异是要被消灭的缺陷清单，不是「录制口径过期」。
2. **门禁先 opt-in，不删、不放宽**：`scripts/ci/m0.sh` 这一步改为读 `HOROSA_ENDPOINT_REPLAY=1` 才跑，
   未设置时打印 skipped 与本轮分母（114/115）。理由：让 m0 保持可用，同时把 115 例金标留在仓库里当目标；
   修绿后把这一行改成无条件执行。测试本身没有跳过分支（`HOROSA_ENDPOINT_GOLDENS` 只用于选子集，选择即必须全过）。
3. **按簇分批修，每批都要缩小分母并更新本文逐簇表**：
   - 批次 1（信封与回显口径，改动小影响面大）：`predict-pd` 补 `ResultCode` 外壳、`pc-operations` 的 `params` 原样回显
     （DMS 串 + 补默认键）、`predict-native` 多出的 `completeModuleAvailable` 与字段名对齐。
   - 批次 2（结构差异 27 例）：`primary_direction` / `pd_sky_geometry` / `chart3d` / `ephemeris` / `progressions` /
     `planetreturn` 的字段结构与符号。
   - 批次 3（缺失实现 36 例）：`solar_return` / `lunar_return` / `profection` / `transits` / `astro.analysis` /
     `secondary-source` / `primary_directed_chart` / Moon `planetreturn` / placidus `pd`。
4. 若某条 Rust 是**有意改契约**（安全或性能原因），必须在本表逐条登记理由并由 Lead 裁决，不得静默跳过。
