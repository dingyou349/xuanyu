//! `perchart.py:3686-3725 getVulcan` 与 `:3727-3787 getExtraAspects` 的逐字移植。
//!
//! 两段都是**请求级可选输出**，默认全关时返回 `None`（响应里不出现该键）：
//! - `vulcanCalc`（`weston`/`baker`）→ `vulcan`；
//! - `aspectIncludeCusps` / `aspectIncludeLots` / `aspectIncludeMidpoints` → `extraAspects`。
//!
//! 两条易错口径：
//! 1. `extraAspects` 的三段**不吃 `orbSystem`**（对象无自有星轨，半距语义不适用），
//!    固定 `MAJOR` + 3°、中点 `HARD` + 1.5°；
//! 2. `_pairs` 是「目标 outer / 行星 inner」并且**命中第一个相位就 `break`**（行序与 collect 顺序相关）。
use serde_json::{json, Map, Value};

use crate::PerChart;

/// `const.LIST_SEVEN_PLANETS`。
const SEVEN: [&str; 7] = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
/// `const.LIST_SIGNS`。
const SIGNS: [&str; 12] = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius",
    "Capricorn", "Aquarius", "Pisces",
];
/// `perchart.py:3742` `MAJOR = (0, 60, 90, 120, 180)`。
const MAJOR: [f64; 5] = [0.0, 60.0, 90.0, 120.0, 180.0];
/// `perchart.py:3743` `HARD = (0, 90, 180)`。
const HARD: [f64; 3] = [0.0, 90.0, 180.0];

/// `perchart.py:3735-3736 _on(k)`：`str(data.get(k, 0)) in ('1','true','True')`。
fn on(params: &Value, key: &str) -> bool {
    match params.get(key) {
        None | Some(Value::Null) => false,
        Some(Value::String(s)) => matches!(s.as_str(), "1" | "true" | "True"),
        Some(Value::Bool(b)) => *b,
        Some(Value::Number(n)) => n.as_f64() == Some(1.0),
        _ => false,
    }
}

/// Python `round(x, 4)`（半取偶，十进制位）。
fn round4(x: f64) -> f64 {
    format!("{x:.4}").parse::<f64>().unwrap_or(x)
}

/// `_pairs(targets, asps, orbcap)`（`perchart.py:3746-3757`）。
fn pairs(targets: &[(String, f64)], planets: &[(String, f64)], asps: &[f64], orbcap: f64) -> Vec<Value> {
    let mut rows: Vec<Value> = Vec::new();
    for (t_id, t_lon) in targets {
        for (p_id, p_lon) in planets {
            let d = (((p_lon - t_lon + 180.0).rem_euclid(360.0)) - 180.0).abs();
            for &asp in asps {
                let orb = (d - asp).abs();
                if orb <= orbcap {
                    rows.push(json!({
                        "planet": p_id,
                        "target": t_id,
                        "asp": asp,
                        "orb": round4(orb),
                    }));
                    break;
                }
            }
        }
    }
    rows
}

/// `getExtraAspects()`：三段任一开关打开才返回 `Some`，否则 `None`（响应零字段）。
pub fn extra_aspects(base: &PerChart) -> Result<Option<Value>, String> {
    let params = base.params();
    let want_cusps = on(params, "aspectIncludeCusps");
    let want_lots = on(params, "aspectIncludeLots");
    let want_mid = on(params, "aspectIncludeMidpoints");
    if !(want_cusps || want_lots || want_mid) {
        return Ok(None);
    }
    let chart = base.chart();
    let objects = chart["chart"]["objects"]
        .as_array()
        .ok_or_else(|| "extra_aspects: 本命盘缺少 objects".to_string())?;
    let lon_of = |id: &str| -> Option<f64> {
        objects
            .iter()
            .find(|o| o["id"].as_str() == Some(id))
            .and_then(|o| o["lon"].as_f64())
    };
    // `planets = [chart.getObject(o) for o in LIST_SEVEN_PLANETS]` 过滤 None。
    let planets: Vec<(String, f64)> = SEVEN
        .iter()
        .filter_map(|id| lon_of(id).map(|lon| ((*id).to_string(), lon)))
        .collect();
    let mut out: Map<String, Value> = Map::new();
    if want_cusps {
        let mut targets: Vec<(String, f64)> = Vec::new();
        if let Some(houses) = chart["chart"]["houses"].as_array() {
            for h in houses {
                if let (Some(id), Some(lon)) = (h["id"].as_str(), h["lon"].as_f64()) {
                    targets.push((id.to_string(), lon));
                }
            }
        }
        out.insert("cusps".into(), Value::Array(pairs(&targets, &planets, &MAJOR, 3.0)));
    }
    if want_lots {
        // 目标序 = Pars Fortuna 先（在 objects 里）再 `chart.pars`（`lots` 段）——
        // 若 Pars Fortuna 同时也在 pars 里，参考侧会**出现两次**（原样复现）。
        let mut targets: Vec<(String, f64)> = Vec::new();
        if let Some(lon) = lon_of("Pars Fortuna") {
            targets.push(("Pars Fortuna".to_string(), lon));
        }
        if let Some(lots) = chart["lots"].as_array() {
            for lot in lots {
                if let (Some(id), Some(lon)) = (lot["id"].as_str(), lot["lon"].as_f64()) {
                    targets.push((id.to_string(), lon));
                }
            }
        }
        out.insert("lots".into(), Value::Array(pairs(&targets, &planets, &MAJOR, 3.0)));
    }
    if want_mid {
        let mut pts: Vec<(String, f64)> = Vec::new();
        for id in ["Sun", "Moon"] {
            if let Some(lon) = lon_of(id) {
                pts.push((id.to_string(), lon));
            }
        }
        for id in ["Asc", "MC"] {
            if let Some(lon) = lon_of(id) {
                pts.push((id.to_string(), lon));
            }
        }
        let mut targets: Vec<(String, f64)> = Vec::new();
        for i in 0..pts.len() {
            for j in (i + 1)..pts.len() {
                let (id1, l1) = (&pts[i].0, pts[i].1);
                let (id2, l2) = (&pts[j].0, pts[j].1);
                // 短弧中点：l1 + 有向短弧差的一半（模 360）。
                let mid = (l1 + (((l2 - l1 + 180.0).rem_euclid(360.0)) - 180.0) / 2.0).rem_euclid(360.0);
                targets.push((format!("{id1}/{id2}"), mid));
            }
        }
        out.insert("midpoints".into(), Value::Array(pairs(&targets, &planets, &HARD, 1.5)));
    }
    Ok(Some(Value::Object(out)))
}

/// `getVulcan()`（`perchart.py:3686-3725`）：`vulcanCalc` 非 `weston`/`baker` 时返回 `None`。
///
/// `weston` 用 Swiss Ephemeris 的 55 号虚构行星（需 `seorbel.txt`）；失败时**诚实回落**
/// baker 几何并标 `method='baker(fallback)'`。恒星黄道下要进 `_siderealContext()`（会话带
/// sidereal mode），与 `astro_engine.rs:598-602` 的建会话口径一致。
pub fn vulcan(base: &PerChart) -> Result<Option<Value>, String> {
    let params = base.params();
    let mode = match params.get("vulcanCalc").and_then(Value::as_str) {
        Some(m) if m == "weston" || m == "baker" => m,
        _ => return Ok(None),
    };
    let chart = base.chart();
    let objects = chart["chart"]["objects"]
        .as_array()
        .ok_or_else(|| "vulcan: 本命盘缺少 objects".to_string())?;
    let lon_of = |id: &str| -> Option<f64> {
        objects
            .iter()
            .find(|o| o["id"].as_str() == Some(id))
            .and_then(|o| o["lon"].as_f64())
    };
    let (Some(sun_lon), Some(mercury_lon)) = (lon_of("Sun"), lon_of("Mercury")) else {
        return Ok(None);
    };
    let jd = base.jd();
    let mut lon: Option<f64> = None;
    let mut method = mode.to_string();
    if mode == "weston" {
        let sidereal = horosa_ephe::chart_parameters::is_sidereal(params);
        let (_, sidereal_mode) = horosa_ephe::chart_parameters::ayanamsa(params);
        let flags = horosa_ephe::SWIEPH
            | horosa_ephe::SPEED
            | if sidereal { horosa_ephe::SIDEREAL } else { 0 };
        let attempt = horosa_ephe::EphemerisSession::new(if sidereal { Some(sidereal_mode) } else { None })
            .and_then(|session| session.planet(jd, 55, flags));
        match attempt {
            Ok(xx) => lon = Some(xx[0].rem_euclid(360.0)),
            Err(_) => {
                lon = None;
                method = "baker(fallback)".to_string();
            }
        }
    }
    let lon = match lon {
        Some(v) => v,
        None => {
            let d = ((mercury_lon - sun_lon + 180.0).rem_euclid(360.0)) - 180.0;
            let step = d.clamp(-3.0, 3.0);
            (sun_lon + step).rem_euclid(360.0)
        }
    };
    let sign_idx = ((lon / 30.0).floor() as i64).rem_euclid(12) as usize;
    Ok(Some(json!({
        "lon": round6(lon),
        "sign": SIGNS[sign_idx],
        "signlon": round6(lon.rem_euclid(30.0)),
        "method": method,
        "distToSun": round4((((lon - sun_lon + 180.0).rem_euclid(360.0)) - 180.0).abs()),
    })))
}

/// Python `round(x, 6)`。
fn round6(x: f64) -> f64 {
    format!("{x:.6}").parse::<f64>().unwrap_or(x)
}
