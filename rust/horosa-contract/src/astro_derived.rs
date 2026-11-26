//! 占星派生盘（harmonic / draconic / relocation / germany）
//!
//! 负责 kind：harmonic, draconic, relocation, germany
//! 每个 kind 的验收：`cargo test -p horosa-engine <kind>`（金标 = rust/server-rs/tests/goldens/<kind>.json.gz）
//!
//! ## provenance（旧 BFF 口径 → 本仓实现）
//! 旧链路：Spring BFF → 固定核心 `astropy/astrostudy/astroextra.py` + `astrostudy/germany/*.py`。
//!
//! - `harmonic` / `draconic` / `relocation`：本仓已有逐字 Rust 移植
//!   `web/src-tauri/src/astro_original_derived_parity.rs:66-238`（经
//!   `horosa_western::astro_direction_swiss_original::calculate` 对外导出）。本模块做「旧 Spring
//!   `ModuleArguments` → 引擎入参」与「引擎回包 → 旧 BFF `result` 壳」两层映射，不做数值加工。
//!   ⚠️ 其 `chart` 为 Windows 口径，与 Python `PerChart.getChartObj()` 的 26 键序列化有差异
//!   （缺 signsRA/beidou/timerStar/sunRiseTime 等 12 键、houses 语义不同）；共享 crate
//!   `rust/kinperchart` 就绪后再切到 Python 口径（见 Lead 决策）。
//!
//! - `germany`（`/germany/midpoint`）：Python 源码
//!   `astropy/astrostudy/germany/midpoint.py:90-238`（uranian=True 分支 = 量化盘专用）、
//!   `houseframes.py:53-133`（六大宫框）、`declination.py:66-152`（赤纬平行/反平行）。
//!   本模块按其行号逐条移植；行星/角度/赤纬来自 `horosa_western::astro_engine::compute_western_chart`
//!   （同一 Swiss 历表端口），8 颗 TNP 虚星（Cupido…Poseidon，Swiss body 40–47）与
//!   子午局分宫用 `horosa_ephe::EphemerisSession` 现算，绝不近似/占位。
use super::{calculate_engine_error as engine_err, map_arguments, ContractError, Validated};
use serde_json::{json, Map, Value};

/// 旧核心 `PerChart.getChartObj()` 的顶层键（顺序无关）。
#[allow(dead_code)]
const CHART_OBJ_KEYS: [&str; 7] = [
    "params",
    "chart",
    "aspects",
    "lots",
    "receptions",
    "mutuals",
    "declParallel",
];

// ─────────────────────── harmonic / draconic / relocation ───────────────────────
//
// 三个端点都是 `astroextra.py` 的「命盘派生」分支，结构一致：
//   1. `PerChart(base_params(data))` —— 只算一次命盘；
//   2. `positions` = `chart_points()`（`chart.objects` 去掉 `LIST_MIDDLE_POINTS`，再拼
//      `chart.angles`）里只保留 `DEFAULT_EVENT_PLANETS + Asc + MC + Pars Fortuna`，
//      并对黄经施加派生变换（harmonic 乘、draconic 减北交点；relocation 无）；
//   3. `conjunctions` = 上面那批点自比 `[0°]`、orb 默认 2.0 的合相表（`a != b`，截断 120）；
//   4. `chart` = `getChartObj()` 同形的 7 段（params/chart/aspects/lots/receptions/mutuals/
//      declParallel），其中 `chart` 段由 `kinperchart::PerChart::chart_obj()`（26 键）提供。
//
// 关键口径（金标实测，勿省）：
// - `chart.params` 是**独立重建**的 10 个键（`astroextra.py:1963-1974`），不是引擎 params 回显：
//   `birth/ad/lat/lon/hsys/zone/tradition/zodiacal/termsVariant` + `harmonic`（relocation 换成
//   `relocation/natalLat/natalLon`，draconic 没有 `harmonic`）；
// - `chart.lots` 取自 `getPars(perchart.chart)`，即**变换后**盘面的阿拉伯点段（`PerChart::warp_*`
//   已同步变换 `chart.lots`）；
// - `chart.aspects` 在变换后盘面上重算（`getAspects` 依赖对象等级/宫位，变换后 house 变了）。

/// `astroextra.py:35-38 DEFAULT_EVENT_PLANETS`。
const EVENT_PLANETS: [&str; 10] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
];

/// `astroextra.py:1777-1781`：`aspects_between` 允许作为相位两端的角度（`const.ASC`/`const.MC`）。
const EVENT_ANGLES: [&str; 2] = ["Asc", "MC"];

/// `astroextra.py:1943/2479`：positions 保留集合的第四类成员（`const.PARS_FORTUNA`）。
const PARS_FORTUNA: &str = "Pars Fortuna";

/// `astroextra.angle_distance(a, b)` = `abs(flatlib.angle.distance(a, b))`
/// （`flatlib/angle.py`：`distance = (b - a) % 360`，取绝对值后与 `norm180(a-b).abs()` 同值）。
fn unsigned_distance(left: f64, right: f64) -> f64 {
    horosa_western::astroextra_engine::norm180(left - right).abs()
}

/// `astroextra.parse_terms_variant`：合法域 0..=4，越界/缺省回落 0（埃及）。
pub(crate) fn terms_variant_of(value: Option<&Value>) -> i64 {
    value
        .and_then(|raw| {
            raw.as_i64()
                .or_else(|| raw.as_f64().map(|number| number as i64))
                .or_else(|| raw.as_str().and_then(|text| text.trim().parse().ok()))
        })
        .filter(|variant| (0..=4).contains(variant))
        .unwrap_or(0)
}

/// `astroextra.py:1942-1953`（harmonic）/ `:2478-2488`（draconic）的 points 段。
///
/// 顺序 = `chart_points()` 的顺序：先 `chart.objects`（去掉中点、四轴在后），再 `chart.angles`。
/// 本端口把四轴与阿拉伯点同存于 `chart.objects`，故按「十政 → Pars Fortuna → Asc → MC」
/// 显式指定顺序（金标 24 例该顺序恒定），不顺带依赖数组存放次序。
pub(crate) fn derived_positions(
    pc: &kinperchart::PerChart,
    warp: &dyn Fn(f64) -> f64,
    harmonic: Option<i64>,
) -> Vec<Value> {
    let objects = pc.objects();
    let mut out = Vec::with_capacity(13);
    let ids = EVENT_PLANETS
        .iter()
        .map(|id| (*id).to_string())
        .chain(std::iter::once(PARS_FORTUNA.to_string()))
        .chain(EVENT_ANGLES.iter().map(|id| (*id).to_string()));
    for id in ids {
        let Some(point) = objects.iter().find(|object| object["id"].as_str() == Some(id.as_str()))
        else {
            continue;
        };
        let Some(natal_lon) = point["lon"].as_f64() else { continue };
        let lon = warp(natal_lon);
        // `astroextra.sign_name_from_lon`：`LIST_SIGNS[int(norm360(lon)/30) % 12]`。
        let index = ((horosa_western::astroextra_engine::norm360(lon) / 30.0) as i64 % 12) as usize;
        let mut entry = Map::new();
        entry.insert("id".into(), Value::String(id));
        entry.insert("natalLon".into(), json!(natal_lon));
        entry.insert("lon".into(), json!(lon));
        entry.insert("sign".into(), Value::String(SIGNS[index].to_string()));
        // `lon % 30`（Python 对非负数即截断余数）：**不能**写 `lon - index*30`，
        // 金标 `signlon` 是 `327.4392634249857 % 30 = 27.43926342498571`。
        entry.insert("signlon".into(), json!(lon % 30.0));
        if let Some(harmonic) = harmonic {
            entry.insert("harmonic".into(), json!(harmonic));
        }
        out.push(Value::Object(entry));
    }
    out
}

/// `astroextra.py:1774-1789 aspects_between(points, points, [0], orb)` +
/// `:1955/:2490` 的 `a != b` 过滤 + `[:120]` 截断。
///
/// 注意 `aspects_between` 是**有序双重循环**（a 外层、b 内层），`sorted(key=orb)` 为稳定排序
/// → 同 orb 的行保持生成序；此处用稳定性排序逐字复刻。
pub(crate) fn derived_conjunctions(positions: &[Value], orb: f64) -> Vec<Value> {
    let eligible = |id: &str| EVENT_PLANETS.contains(&id) || EVENT_ANGLES.contains(&id);
    let mut rows = Vec::new();
    for point_a in positions {
        let Some(id_a) = point_a["id"].as_str() else { continue };
        if !eligible(id_a) {
            continue;
        }
        let Some(lon_a) = point_a["lon"].as_f64() else { continue };
        for point_b in positions {
            let Some(id_b) = point_b["id"].as_str() else { continue };
            // Python 先全量生成再 `a != b` 过滤；过滤不改变相对序，故此处内联等价。
            if !eligible(id_b) || id_a == id_b {
                continue;
            }
            let Some(lon_b) = point_b["lon"].as_f64() else { continue };
            let delta = unsigned_distance(lon_a, lon_b);
            if delta <= orb {
                rows.push(json!({"a": id_a, "b": id_b, "aspect": 0, "orb": delta}));
            }
        }
    }
    rows.sort_by(|left, right| {
        left["orb"]
            .as_f64()
            .unwrap_or(f64::INFINITY)
            .total_cmp(&right["orb"].as_f64().unwrap_or(f64::INFINITY))
    });
    rows.truncate(120);
    rows
}

/// 旧 `helper.getChartObj` 回显的 `params`（`astroextra.py:1963-1974` / `:2017-2030` /
/// `:2498-2508` 三处同构）。
pub(crate) fn python_chart_params(
    raw: &Value,
    geo: &Value,
    terms_variant: i64,
    extras: &[(&str, Value)],
) -> Value {
    let mut out = Map::new();
    out.insert(
        "birth".into(),
        Value::String(
            match (geo.get("date").and_then(Value::as_str), geo.get("time").and_then(Value::as_str)) {
                // v3.12 getChartObj preserves the caller's historical year
                // spelling. core_birth normalizes its numeric year and loses
                // the leading zeroes in -0044.
                (Some(date), Some(time)) => format!("{} {}", date.replace('/', "-"), time),
                _ => raw.get("birth").and_then(Value::as_str)
                    .map(super::astro_relative::core_birth).unwrap_or_default(),
            },
        ),
    );
    out.insert("ad".into(), raw.get("ad").cloned().unwrap_or_else(|| json!(1)));
    for key in ["lat", "lon", "hsys", "zone", "tradition", "zodiacal"] {
        // `:1963-1974` 的 `lat/lon` 直接取 `data['lat']`/`data['lon']`，即 Spring
        // `ModuleArguments.direction` 的 `39n54` / `116e24` 字面串（不是浮点）。
        let source = if key == "lat" || key == "lon" { geo } else { raw };
        out.insert(key.into(), source.get(key).cloned().unwrap_or(Value::Null));
    }
    out.insert("termsVariant".into(), json!(terms_variant));
    for (key, value) in extras {
        out.insert((*key).to_string(), value.clone());
    }
    Value::Object(out)
}

/// 三端点共用的 `chart` 段（`getChartObj()` 同形 7 键；**不多不少**）。
pub(crate) fn derived_chart(
    pc: &kinperchart::PerChart,
    params: Value,
) -> Result<Value, ContractError> {
    let mut out = Map::new();
    out.insert("params".into(), params);
    out.insert("chart".into(), pc.chart_obj().map_err(engine_err)?);
    out.insert(
        "aspects".into(),
        json!({
            "normalAsp": pc.aspects().map_err(engine_err)?,
            "immediateAsp": pc.immediate_aspects().map_err(engine_err)?,
            "signAsp": pc.sign_aspects().map_err(engine_err)?,
        }),
    );
    out.insert("lots".into(), pc.pars().map_err(engine_err)?);
    out.insert("receptions".into(), pc.receptions().map_err(engine_err)?);
    out.insert("mutuals".into(), pc.mutuals().map_err(engine_err)?);
    out.insert("declParallel".into(), pc.decl_parallel().map_err(engine_err)?);
    Ok(Value::Object(out))
}

/// `/astroextra/*` 族的引擎字典：`AstroExtraController.getBaseParams()`（`.data/pc-core-build-spike/
/// source/astrostudy/src/main/java/spacex/astrostudy/controller/AstroExtraController.java:20-76`）
/// **只转发请求里存在的键**，不像 `ChartController.java:459` 那样无条件塞 `strongRecption=false`；
/// 因此本族走 `PerChart.__init__` 的类默认值 `strongRecption = True`（`perchart.py:891`，仅当
/// 请求显式带 `strongRecption` 时才在 `perchart.py:933-934` 被覆盖）。
/// `getReceptions()`（`perchart.py:2229`）与 `_computeMutuals()`（`:2275`）都读这个开关：
/// 缺省 True 时只认 `exalt/ruler` 双向强互容，false 时 `len(list) > 1` 也算 —— 二者结果不同，
/// 必须按族区分（`/chart` 族另走 `astro_relative::western_params` 的 false 口径）。
pub(crate) fn astroextra_args(v: &Validated) -> Value {
    let mut args = map_arguments(v);
    if let Some(map) = args.as_object_mut() {
        map.entry("strongRecption".to_string()).or_insert(Value::Bool(true));
    }
    args
}

// ──────────── 共享：星座名表（`derived_positions` 与 germany 共用） ────────────

pub(crate) const SIGNS: [&str; 12] = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio",
    "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];
