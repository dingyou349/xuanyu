# 旧 Spring BFF 端点覆盖面台账（39 个金标 kind 之外还剩什么）

日期：2026-10-20　脚本：`scripts/audit/endpoint-coverage.mjs`　产物：`.artifacts/endpoint-coverage.json`

## 0. 为什么需要这份台账

「全功能完整迁移」的验收面有两层，缺一不可：

1. **契约层**：`/api/v1/charts/calculate` 的 39 个 kind，真值＝`rust/server-rs/tests/goldens/<kind>.json.gz`，
   由 `cargo test --test bff_goldens` 严格比较。当前 **33 kind / 686 例绿**，剩 6 kind 在途。
2. **旧后端全功能面**：旧 Spring BFF 有 53 个 Controller / **162 个端点**。39 kind 只覆盖其中 21 个端点
   （20 个已绿 + `liureng/gods` 在途）。**其余 141 个端点**要么是基础设施（登录/AI/文件/统计/运维），
   要么是尚未进契约的技法端点 —— 后者才是「全功能」能不能算完成的判据。

本台账把每个旧端点归到唯一归宿，给出量化缺口。

## 1. 方法与两个记账修正

- 端点来源：`.data/pc-core-build-spike/source/**/*Controller.java` 的 `@RequestMapping` + 方法级
  `@(Post|Get|Request)Mapping`。
- **修正一（假端点）**：旧脚本把类级 `@RequestMapping("/astroextra")` 也当成端点，凭空多出
  `/astroextra/astroextra`、`/predict/predict`、`/common/common` 一类 49 条假端点。现按
  「`public class` 之前的注解＝类级 base，之后＝方法级」切分，端点数 211 → **162**（真实值）。
- **修正二（原生面判定）**：旧脚本按 `.rs` 文件名 token 猜「桌面端已实现」，假阳性极高。现改为读
  `web/src-tauri/src/lib.rs` 的**路由表**：
  - `universal_backend_rpc` 的 `clean == "…"`（73 条）与 `clean.starts_with("…")`（`xuanshi`、`chart`）
  - `chart_rpc` 的 match 臂（`charts/calculate`、`bazi/flow-*`、`shusuan/*` …）
  - `astro_predictive_native` 的 method 名（29 个）——**与 Java 路径不同名字面量**，只能按语义别名对齐，
    单独标 `NATIVE-ALIAS` 表示「有待逐条核验」。

## 2. 结果总账（162 端点）

| 状态 | 数量 | 含义 |
|---|---|---|
| `GOLDEN` | 20 | 命中 39-kind 契约且该 kind 已进 `MIGRATED`（金标 100%） |
| `CONTRACT` | 1 | 命中契约但 kind 未绿（`/liureng/gods`，在途） |
| `NATIVE` | 10 | 桌面壳路由表有同名端点（`universal_backend_rpc` 字面量直连） |
| `NATIVE-ALIAS` | 16 | 只能语义对齐到 `astro_predictive_native:<method>`，**需逐条核验** |
| `MISSING` | 21 | **没有任何 Rust 入口** —— 真缺口 |
| `N/A` | 94 | 基础设施（登录/用户/第三方接入/统计/备份/心跳/AI/文件/验证码） |

即：技法类端点 ≈ 68 条，其中 21 条已被契约覆盖、26 条有原生入口、**21 条无入口**。

### 2.1 `NATIVE`（10，桌面壳可直达）

`/location/acg`、`/location/acgevent`、`/location/acgpoint`、`/astroextra/ephemeris`、
`/common/gong12`、`/common/gong12gods`、`/jdn/date`、`/jdn/num`、
`/chart12`、`/chart13`（`chart*` 前缀进 `chart_rpc`）。

### 2.2 `NATIVE-ALIAS`（16，需核验）

| 旧端点 | 疑似 Rust method |
|---|---|
| `/astroextra/prenatal_syzygy` | `natal` |
| `/astroextra/jaynesprog` | `jaynesprog` |
| `/astroextra/greatconj` | `great_conjunctions` |
| `/astroextra/planetcycles` | `planet_cycles` |
| `/astroextra/barbault` | `barbault` |
| `/astroextra/eclipsedetail` | `eclipse_detail` |
| `/astroextra/relative` | `relative_score` |
| `/common/inversebazi` | `bazi` |
| `/india/rectify` | `india` |
| `/predict/dist` | `term_distributions` |
| `/predict/agepoint` | `agepoint` |
| `/bazi/birth` | `bazi` |
| `/bazi/pattern`、`/bazi/pattern/update` | `bazi` |
| `/ziwei/rules`、`/ziwei/luck` | `ziwei` |

核验口径：对同一入参，用旧端点响应与 `astro_predictive_native(method)` 响应逐字段对齐；不一致的
要么补 method、要么在契约层新增 kind 并补金标。**这张表不能当成已交付**。

## 3. `MISSING`（21 条真缺口）

分组，附 Rust 侧已有证据（`grep` 命中文件）与结论：

### A. 返照 / 行星返照（2）

| 端点 | Rust 证据 | 结论 |
|---|---|---|
| `/astroextra/returns` | `astro_predictive_original.rs`、`astro_planet_return_original_goldens.rs` | 引擎已在；缺「旧端点形状 → 契约」装配 |
| `/astroextra/planetreturn` | `astro_planet_return_original_goldens.rs` | 同上 |

### B. 主限 / 推运（7）

`/predict/pd`、`/predict/pdchart`、`/predict/pd3d`、`/predict/pdpoles`、`/predict/givenyear`、
`/predict/persianchart`、`/predict/dice`

Rust 证据：`astro_primary_direction_original.rs`(61KB)、`astro_primary_term_direction_original.rs`、
`astro_primary_bounds_original.rs`、`astro_primary_projection_engine.rs`、`web/src/direction/**`(4950+ 行前端)、
`western_six_techniques.rs`（波斯盘）、`astro_predictive_native` 的 `primary_directed_chart`/`pd_sky_geometry`。
结论：主限四端点的**算法与桌面壳入口都在**，只是没有进 `universal_backend_rpc` 路由表、也没有金标；
`givenyear`、`dice` 未找到对应引擎（需回旧源码确认是否属「前端本地算法」）。

### C. 工具类计算（8）

`/calc/azimuth`、`/calc/cotrans`、`/calc/formula`、`/calc/calculate`、
`/common/naying`、`/common/pithy`、`/jieqi/year`、`/gua/desc`、`/gua/meiyi`

Rust 证据：`cotrans`/`azimuth` 在多处引擎内（`acg_engine.rs`、`astro_primary_*`、`astro_engine.rs`），
`/jieqi/year` 与 `traditional_solar_terms::compute_solar_terms` 同域；`naying`（纳音）在 `bazi` 相关模块。
结论：属**工具级端点**，是否进契约取决于前端是否真的调；前端若已本地算，则与「计算全下沉 Rust」冲突，
应改为调 Rust 或明确标注为 UI 工具。

### D. 其他技法（4）

| 端点 | Rust 证据 | 结论 |
|---|---|---|
| `/qizheng/moira` | `qizheng_natal.rs`、`qizheng_election_*`、`lib.rs` 有 moira 命中 | 需确认与 `/qizheng/natal` 的差异 |
| `/planetarium/state` | `planetarium_astrodata_original.rs`、`chart3d_state.rs` | 星象馆状态端点，可能纯前端 |
| `/liureng/runyear` | `rust/kintaiyi`、`contract/liureng.rs`（在途） | 随 `liureng-gods` 一并补 |
| `/common/naying` | 见 C | |

## 4. 与「全功能」的关系 / 建议执行顺序

1. **先收口 39 kind**（剩 6：wuzhao、chunzi、qizhengkin、tieban、liureng-gods、geomancy）。这是唯一有
   **逐字段 oracle** 的部分，必须先 100%。
2. **核验 `NATIVE-ALIAS` 16 条**，把「语义别名」升级为「已验证对齐」或「新增契约 kind」。这一步会把
   「14 条技法端点」从模糊态变成明确态。
3. **补 `MISSING` 里引擎已存在的 10 条**（返照 2、主限 4、工具 4）到 `universal_backend_rpc` 路由表，
   并按需给契约层加 kind（无金标的部分要新录：旧栈仍是唯一 oracle，`.runtime/core/**` 可直连 Python 核心录）。
4. `givenyear`/`dice`/`/gua/*` 需回旧源码确认归属（可能属前端本地算法，与「计算下沉」冲突）。
5. 最后才是「删前端本地算法」——顺序反了会导致功能真空。

## 5. 复跑

```powershell
node scripts/audit/endpoint-coverage.mjs           # 打印总账 + 缺口清单
node scripts/audit/endpoint-coverage.mjs --write   # 另写 .artifacts/endpoint-coverage.json
```

脚本是**只读分析**，不修改任何源码；`MIGRATED` 与 `CATALOG` 直接读 Rust 源码，不会与实际实现漂移。
