# pc-operations `astro.chart` 全量收口：请求级古典口径 + extraAspects / vulcan

日期：2026-10-23。基线 `bb6e8e3`。本文记录 `actual-factory-all-39-backend-registry-choices`
（39 例里唯一带全套 46+8 个条件键的用例）从 6 条 chart 差异 + 缺 2 个 Result 段到整例通过的根因链，
以及 pc-operations 端点回放的当前真值。

## 1. 端点回放实测（唯一真值）

```bash
export TMP=<repo>/.artifacts/tmp TEMP=$TMP TMPDIR=$TMP   # 不设会 link.exe LNK1104 假红
HOROSA_ENDPOINT_REPLAY=1 HOROSA_ENDPOINT_GOLDENS=pc-operations \
  HOROSA_ENDPOINT_MAX_DIFFS=6 HOROSA_ENDPOINT_SAMPLES=39 \
  cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test endpoint_goldens -- --nocapture
```

| 端点 | 基线 bb6e8e3 | 本次 | 用例总数 |
| --- | --- | --- | --- |
| pc-operations | 27/39 | **28/39** | 39 |
| predict-pd | 9/14 | 9/14 | 14 |
| predict-native | 22/62 | 22/62 | 62 |

## 2. 头号根因：参考侧在 `PerChart` 构造**之前**就压入古典口径

`astropy/websrv/webchartsrv.py:287` 的 `push_classical_request(data)` 早于 `:289` 的 `PerChart(data)`。
因此参考的 `setupPlanets` / `setupDignities` / `setupSpecial` **整段构造期都在古典口径下**，金标的尊贵值、
燃烧之路、相位轨体系都不是默认表算出来的。我方此前把这三块各自写死默认值，等价于「参考在古典区、我们在默认区」。

本轮把「请求级口径」做成一等公民（四处），而不是给 all-39 单独打补丁：

1. **`rust/kinperchart/src/dignities.rs`** 新增 `pub struct DignityContext { terms, trip, node_exalt, debilities }`
   + `DignityContext::from_params(params, is_diurnal)`，`get_info/score/is_peregrine/in_dignities` 走上下文；
   旧的自由函数保留为默认口径薄封装（`ruleHouses` 等调用点不受影响）。
   七族 push 对齐 `perchart.py`：terms（`push_request_terms` :445-473，tv 0..4 + Leo/Gemini 变体 + 自定义表）、
   trip（`push_request_trip` :491-527，Dorothean/Ptolemaic/PtolemaicWaterVariant 昼夜切换）、
   nodeExaltation（`:569-604`）、dignityDebilities（`:660-670`）。
2. **`rust/kinperchart/src/chinese.rs`** 新增 `pub struct ViaCombusta { combusta, repression }` + `from_params`
   （`perchart.py:1357-1362` 四档：standard 195–225 / narrow 208–217 / scorpioFull 195–240 / bothFull 180–240），
   `serialize_angle` / `serialize_angles` / `enriched_object` 逐层透传。
3. **`rust/kinperchart/src/aspects.rs`** 新增 `pub struct OrbPolicy { mode, lum_bonus }` + `from_params`
   （`orbSystem` 四档 + `luminaryOrbBonus`，公式照 `flatlib/aspects.py:83-89` 的 `_effOrb`），
   `aspect_dict` / `get_aspect` / `aspects_by_cat_scan` / `is_aspecting` / `get_aspects` / `get_immediate_aspects` 全部吃 policy。
4. **`PerChart::aspects / immediate_aspects / receptions / mutuals`** 从 `self.params` 现取 policy 与 `DignityContext`。

## 3. 三条反直觉但必须照抄的参考行为

### 3.1 nodeExaltation 会被 triplicity push 抹掉
`perchart.py:1867-1868` 在 `setupPlanets` 里对昼盘做 `essential.TABLE = _PUSH_TRIP_DAY_ACTIVE`，
而该表是 `_PTOLEMAIC_DIGNITIES` 的 deepcopy、**不含 node-exalt overlay**。
实测（固定核心 Python）：`push_classical_request` 之后立刻读 `essential.TABLE[Sagittarius][exalt] == [South Node, 3]`，
但 `PerChart(d)` 构造完再读已回到 `[None, 0]` ⇒ 金标 Venus/Sagittarius 的 `exalt`/`fall` 确实是 `null`。
实现口径：`node_exalt = truthy(nodeExaltation) && matches!(trip, TripMode::Dorothean)`（`dignities.rs` 的 `from_params`）。

### 3.2 `partTrip` 在 Ptolemaic 下是空串而不是 null
`perchart.py:491-494` 的 `_PTOL_TRIP` 第三槽是 Python 空字符串。金标 all-39 的 Jupiter/Saturn/Moon 全部 `partTrip: ""`。
实现：`TripMode::Ptolemaic` 与两条 `PtolemaicWaterVariant` 分支的第三元素返回 `Some("")`。

### 3.3 金标 `Sun/Mars/45°/2.6697` 是次相位，靠 byAspect 封顶才活下来
`45` 不在 `MAJOR_ASPECTS` 里，所以它只受 `MAX_MINOR_ASP_ORB = 3` 管；而 `byAspect` 档对主相位按
`_BY_ASPECT_ORBS = {0:8, 180:8, 90:8, 120:8, 60:4}` 封顶，正好把我们此前多出来的
`Sun Separative [Mars 60 12.330, Jupiter 120 14.813]` 与 `immediateAsp/Sun` 整段判掉。
探针佐证（固定核心 Python，`.artifacts/tmp/probe_asp.py`）：`_orbPolicy == {mode:byAspect, lumBonus:0.1}`、
`closestdistance(Sun,Mars)=47.66972`、`_aspectDict(sun,mars,MAJOR)==None` ⇒ 参考也没把它当主相位。

## 4. 请求级 `antisciaOrb`
`perchart.py:846-848` 的 `_antisciaOrb = _optional_float(data.get("antisciaOrb")) or 1.0`，all-39 请求 0.5。
我方 `chart_obj.rs` 的 `same_signlon_objs` 原先写死 `const ORB: f64 = 1.0` ⇒ 金标 `antiscia` 1 条我们是 3 条、
`cantiscia` 0 条我们是 1 条。改为从 `base.params()` 取（缺失/空/解析失败回落 1.0）。

## 5. 两个整段缺失的 Result 段

- **`extraAspects`**（`perchart.py:3727-3787` 的 `getExtraAspects`）：`aspectIncludeCusps/Lots/Midpoints` 三段开关，
  宫头与希腊点用 MAJOR 封顶 3.0°，中点用 HARD（0/90/180）封顶 1.5°；`_pairs` 是目标外层、行星内层，
  命中第一个相位即 `break`。落点 `rust/kinperchart/src/extra_aspects.rs`。
- **`vulcan`**（`perchart.py:3686-3725` 的 `getVulcan`）：`vulcanCalc` 只认 `weston`/`baker`；`weston` 走
  `swe.calc_ut(jd, 55, flags)`（body 55 = 祝融/Kronos），失败才回落 baker 几何并标 `method="baker(fallback)"`；
  输出 `round(lon,6)` / `round(lon%30,6)` / `round(distToSun,4)`。
  实测 `swe.calc_ut(2451544.690925926, 55, 258) = 286.7292698861783` == 金标 `vulcan.lon 286.72927`。
  接线位置按 `webchartsrv.py:348-355`：`guoStarSect → extraAspects → vulcan → predictives`（先于 predictives）。

## 6. 剩余 11 例红（判据已定，不改算法凑）

| 类 | 例数 | 判据 |
| --- | --- | --- |
| 负年（BCE） | 2 | `rust/horosa-bazi/src/bazi_lunar.rs:229` 的 `1..=9999` 早退 400；参考侧无此下界（L 级：需 BCE 走星历实算月表，`astropy/jieqi/NongLi.py` 整族未移植） |
| `primaryDirection` 弧值 | 6 | 每例恰 6 行 4–5 ulp 尾差，同 `docs/parity/2026-10-23-endpoint-pd.md` 已登记的「参考自身 1 ulp 噪声 + 1/60° 经纬度量化」 |
| `extraLots/20,21` | 3 | 金标侧 Syzygy 收敛点差 9 ulp（我们与固定核心 Python `analyze_chart` 逐位相同）⇒ 不可复现 |

## 7. 门禁实录

| 门 | 结果 |
| --- | --- |
| `cargo test --offline -p kinperchart` | 全绿（lib 32 passed + 14 个 test binary，2 例既有 ignored） |
| `cargo test --offline -p horosa-western --lib` | 200 passed / 0 failed |
| `cargo test --offline -p horosa-contract --lib` | 56 passed / 0 failed / 1 ignored |
| `cargo run --offline -q -p xtask -- verify-goldens` | 1168/1168（39 kind）+ all 40 kinds covered，EXIT=0 |

日志：`.artifacts/tmp/gate-aspects.log`。

## 8. 通用教训

**参考侧的口径切换是函数调用式的临界区，不是参数。** 凡是被 `push_classical_request` 包住的段
（`/chart`、`analyze_chart`、`/nongli` 等），默认表就是错的默认值；照抄时必须把「push 覆盖了哪几张模块级全局」
（`essential.TABLE` / `essential.TERMS` / `essential.FACES` / 计分表 / `_orbPolicy` / `_viaCombustaRange`）
逐一在 Rust 侧变成显式上下文，并注意 push 之间的**相互覆盖顺序**（本文 §3.1 就是顺序坑）。