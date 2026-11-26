# 端点金标批次 3：92/115（2026-10-23）

回放命令（唯一真值）：

```bash
export TMP=$PWD/.artifacts/tmp TEMP=$PWD/.artifacts/tmp TMPDIR=$PWD/.artifacts/tmp
HOROSA_ENDPOINT_REPLAY=1 HOROSA_ENDPOINT_GOLDENS=predict-native,predict-pd,pc-operations \
  HOROSA_ENDPOINT_MAX_DIFFS=8 HOROSA_ENDPOINT_SAMPLES=99 \
  cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test endpoint_goldens -- --nocapture
```

## 1. 分数

| 端点 | 本轮前 | 本轮后 | 分母 |
| --- | --- | --- | --- |
| predict-native | 25 | **55** | 62 |
| predict-pd | 9 | 9 | 14 |
| pc-operations | 28 | 28 | 39 |
| 合计 | 62 | **92** | 115 |

基线（本阶段起始）为 1/115。

## 2. 本轮新增的两处实现（976bb8a）

### 2.1 五法改走契约层（+27 例）

`solar_arc` / `planetary_arc` / `profection` / `solar_return` / `lunar_return` 五条 method 的
端点金标 `Result` 与 **kind 级金标逐字节相同**（实测 `solararc` / `planetaryarc` / `profection`
0 处差异；`solarreturn` / `lunarreturn` 仅 `dirParams.zodiacal` 一处，原因是参考
`astropy/websrv/webpredictsrv.py:68-69` 只在请求带 `zodiacal` 时才写进 dirParams）。

因此端点层**不再保留第二份实现**：新增 `fn contract_kind(kind, params, option_keys)`，把 Spring
扁平入参归一成 `horosa_contract::Validated` 后调 `calculate_legacy_at`，与
`POST /api/v1/charts/calculate` 同一条实现。旧 `astro_direction_swiss_original::calculate` 在
`solar_arc`/`planetary_arc` 上的扁平形状、`astro_return_original::compute` 的 return 形状在这五条
method 上作废（第二份实现 = 第二个真值源）。`solar_lunar_return` 是同族两用入口，按
`returnType ∈ {solar,lunar}` 二选一。

### 2.2 astroextra 经纬度归一（ephemeris 3 例转绿）

此前把请求的 `latitude/longitude`（十进制 39.9/116.4）直接交给 `build_ephemeris`，而参考侧
`AstroExtraController.getBaseParams`（`astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/AstroExtraController.java:47-76`）
只认 `lat/lon`，`astropy/astrostudy/astroextra.py:147-157 base_params` 又**只在缺键时**补
`0n00/0e00` ⇒ `calc_rise_set` / `calc_heliacal` 的 `geopos` 静默退化成 (0,0)，升落四个时刻整套
落到另一次地平线穿越（金标 b01-ephemeris 的 Sun rise 是 `1990-01-01 07:35:42`，我方出
`1989-12-31 13:59:06`，差 6 小时）。

修法：`fn spring_geo_args(params)` 只做整形（十进制 → 旧 Java 的 `39n54` / `116e24`），已是方向串
的原样保留、缺键就交给引擎缺省，绝不在端点层伪造坐标。为避免抄第三份格式化，把
`horosa-contract` 的 `direction()` 以 `pub fn java_direction()` 公开。

实测（固定核心 Python 复现）：同一 params 传 `lat=39n54,lon=116e24` 时 riseSet[0] 四个 jd
与金标逐位相同；传 `latitude=39.9,longitude=116.4` 时正是我方旧的错误四值。

## 3. 剩余 23 例红的判据（全部已取证到根因，不是「待查」）

| 类 | 例数 | 端点 | 根因 | 处置 |
| --- | --- | --- | --- | --- |
| 负年农历/干支 | 2 | pc-operations | 请求 `date=-1/01/01`，我方 `rust/horosa-bazi/src/bazi_lunar.rs:229-233` 直接 400；参考侧无年域限制，靠 `astropy/astrostudy/jieqi/NongLi.py` 的朔望月表实算 | 需整模块移植 `NongLi.py`（月表 + 16 个朔望链 + setupMonth 闰月规则），L 级；**不放宽年域守卫**（实测放宽后下游 ShouXing 表引擎对天文年 0/-1 直接抛 `Cannot read properties of null (reading getSolar)`） |
| 主限弧尾差 | 6 | pc-operations | `conditional-{mean,off}×primary{direct,chart,sphere}` 只剩 6 行弧值差 4–5 ulp（例 `-40.415602204599224` vs `-40.41560220459917`） | 与 `docs/parity/2026-10-23-endpoint-pd.md` 同源：参考自身 1 ulp 噪声方向随机（540 例 corpus 六档容差实测：严格 137 例不一致 / ≤1ulp 131 / ≤4ulp 128 / 旧 1e-10 117，**任何确定性规则都无法 100% 复现**）+ 1/60° 经纬度量化；登记不改算法 |
| extraLots 尾差 | 3 | pc-operations | `extraLots[20]/[21]` lon 差 1.75e-9 | 已证是**金标侧** Syzygy 收敛点 f64 末位差（反解 jd 差 −9 ulp）；我方值与固定核心 Python `analyze_chart` 逐位相同，改算法就是改真值 |
| 行星回归 jd | 2 | predict-native | `b01-planetreturn-{saturn,jupiter}` 差 26/45 秒 | 金标自身星历口径不一致：同文件里 b01-moon/b08-saturn 像 SWIEPH、b01-saturn/jupiter 像 Moshier；`scripts/generate-endpoint-goldens.py:202-211` 只对每端点**首例**做 determinism 校验，逐例漂移查不出来 |
| 主限法盘 by-date | 2 | predict-native | `primary_directed_chart` 请求带 `datetime` 而非 `eventArc`，我方 `astro_primary_event_chart::compute` 直接 500「请选择具有真实主限弧的事件」 | 参考 `astropy/astrostudy/perpredict.py:1323-1410 getPrimaryDirectionChartByDate` 需三件：①`SignAscTime.getPDArcFromDate`（`signasctime.py:263-290` 二分 64 次，我方已有等价的 `pd_anniversary_date`）②按 `arc` 建 houses_armc 盘（已有）③对象必须是 **`getChartObj()` 的富字段对象**（含 mansion/su28/dignities…），而我方 event chart 的 natal 来自 `compute_western_chart` 的简化对象 ⇒ 需要把 natal 换成 kinperchart 全量对象再投影，M 级 |
| 天文馆 planetarium-v1 | 3 | predict-native | `b01-light`/`b01-layers`/`b08-light` 走 endpoint `astro/secondary-source`，金标 `Result` 是 `version:"planetarium-v1"` + `schema`/`observer`/`bodies(12)`/`stars`/`overlays`/`traditions`/`sky`/`meta`；我方 `horosa_secondary::planetarium_astrodata_original::from_request` 是**逐函数 JS oracle**（family/method/args 形态），直接 400 `original family missing` | 需移植 `astropy/websrv/webplanetariumsrv.py:783-912` 的 `state()`（`_visibility_info`/`_moon_phase_info`/`_build_overlays`/`_build_traditions`/星表），L 级新模块 |

## 4. 门禁

```
cargo build --offline -p horosa-service            -> EXIT=0
cargo test  --offline -p horosa-contract --lib     -> 56 passed / 0 failed / 1 ignored
cargo run   --offline -p xtask -- verify-goldens   -> 1168/1168（39 kind）+ all 40 kinds covered，EXIT=0
```

## 5. 不变量（写改动前后都要复核）

- 端点层**不许**出现第二份算法实现：能走契约层就走契约层（`contract_kind` 是先例）。
- 端点层**不许**伪造参数缺省（`spring_geo_args` 只整形，缺经纬度就交给引擎按参考缺省补齐）。
- 差在 ulp 级的一律**登记不改算法**，理由必须带「参考自身噪声不可复现」的实测证据。