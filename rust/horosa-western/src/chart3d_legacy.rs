//! `/chart3d/state`（python astrostudy/chart3d.py `state()`）旧 BFF 契约。
//!
//! 与 `chart3d_state.rs`（桌面 SpaceChart 形状）并存：本模块逐字复刻原版
//! `{center, jd, eps, includeMoon, bodies, aspects, orbits}` 载荷——
//! bodies 带 speed/ra/decl，orbits 按周期表推导 closed/trail 形态，
//! aspects = 中心黄经差相位（无宫无轴）。全部数值由 Swiss Ephemeris 真实求值。

use horosa_ephe::{EphemerisSession, EQUATORIAL, SPEED, SWIEPH};
use serde_json::{json, Value};

/// SEFLG_HELCTR：日心坐标标志。
const HELCTR: i32 = 8;
/// Swiss ECL_NUT：真黄赤交角（原版 true_obliquity 直取 xx[0]，flags=0）。
const ECL_NUT: i32 = -1;

/// 原版 `BODY_ORDER`（输出顺序即此序；中心体自身从 bodies 中剔除）。
const BODY_ORDER: [(&str, i32); 11] = [
    ("Sun", 0),
    ("Moon", 1),
    ("Mercury", 2),
    ("Venus", 3),
    ("Earth", 14),
    ("Mars", 4),
    ("Jupiter", 5),
    ("Saturn", 6),
    ("Uranus", 7),
    ("Neptune", 8),
    ("Pluto", 9),
];

/// 原版 `SIDEREAL_PERIOD_YEARS`（儒略年）——轨道线周期推导的单一来源。
fn sidereal_years(name: &str) -> Option<f64> {
    Some(match name {
        "Mercury" => 0.2408467,
        "Venus" => 0.61519726,
        "Earth" => 1.0000174,
        "Mars" => 1.8808476,
        "Jupiter" => 11.862615,
        "Saturn" => 29.447498,
        "Uranus" => 84.016846,
        "Neptune" => 164.79132,
        "Pluto" => 247.92065,
        _ => return None,
    })
}

const DAYS_PER_JULIAN_YEAR: f64 = 365.25;
const MOON_SIDEREAL_DAYS: f64 = 27.321661;
const DEFAULT_ASPECT_ANGLES: [f64; 5] = [0.0, 60.0, 90.0, 120.0, 180.0];
const DEFAULT_ASPECT_ORB: f64 = 3.0;
const DEFAULT_ORBIT_SAMPLES: i64 = 128;
const TRAIL_RATIO: f64 = 181.0 / 128.0;

fn norm360(v: f64) -> f64 {
    v.rem_euclid(360.0)
}

fn norm180(v: f64) -> f64 {
    (v + 180.0).rem_euclid(360.0) - 180.0
}

fn angle_distance(a: f64, b: f64) -> f64 {
    norm180(a - b).abs()
}

fn center_body_name(center: &str) -> &'static str {
    match center {
        "helio" => "Sun",
        "moon" => "Moon",
        "mercury" => "Mercury",
        "venus" => "Venus",
        "mars" => "Mars",
        "jupiter" => "Jupiter",
        "saturn" => "Saturn",
        "uranus" => "Uranus",
        "neptune" => "Neptune",
        "pluto" => "Pluto",
        _ => "Earth",
    }
}

fn center_helio_period_days(center: &str) -> f64 {
    let body = center_body_name(center);
    let key = if body == "Moon" { "Earth" } else { body };
    sidereal_years(key).unwrap() * DAYS_PER_JULIAN_YEAR
}

fn center_code(center: &str) -> Option<i32> {
    match center {
        "moon" => Some(1), "mercury" => Some(2), "venus" => Some(3), "mars" => Some(4),
        "jupiter" => Some(5), "saturn" => Some(6), "uranus" => Some(7),
        "neptune" => Some(8), "pluto" => Some(9), _ => None,
    }
}

fn synodic_period_days(body: &str, center: &str) -> Option<f64> {
    let key = if body == "Moon" { "Earth" } else { body };
    let t_a = sidereal_years(key)? * DAYS_PER_JULIAN_YEAR;
    let t_c = center_helio_period_days(center);
    let inv = (1.0 / t_a - 1.0 / t_c).abs();
    if inv < 1e-12 {
        return None;
    }
    Some(1.0 / inv)
}

/// 原版 `_orbit_plan`：(closed, period_days)。
fn orbit_plan(center: &str, body: &str) -> (bool, f64) {
    if center == "helio" {
        let key = if body == "Moon" { "Earth" } else { body };
        return (true, sidereal_years(key).unwrap() * DAYS_PER_JULIAN_YEAR);
    }
    if body == "Sun" {
        return (true, center_helio_period_days(center));
    }
    if center == "geo" && body == "Moon" {
        return (true, MOON_SIDEREAL_DAYS);
    }
    if center == "moon" && body == "Earth" {
        return (true, MOON_SIDEREAL_DAYS);
    }
    match synodic_period_days(body, center) {
        Some(t) => (false, t),
        None => {
            let key = if body == "Moon" { "Earth" } else { body };
            (true, sidereal_years(key).unwrap() * DAYS_PER_JULIAN_YEAR)
        }
    }
}

fn clamp_orbit_samples(n: i64) -> i64 {
    n.clamp(8, 1024)
}

fn trail_sample_count(orbit_samples: i64) -> i64 {
    let mut n = (orbit_samples as f64 * TRAIL_RATIO).round_ties_even() as i64;
    if n % 2 == 0 {
        n += 1;
    }
    n.max(3)
}

fn position(session: &EphemerisSession, jd: f64, code: i32, center: &str, flags: i32) -> Result<[f64; 6], String> {
    if let Some(center_id) = center_code(center) {
        session.planet_centered(jd, code, center_id, flags)
    } else {
        session.planet(jd, code, flags | if center == "helio" { HELCTR } else { 0 })
    }
}

fn orbit_for(
    session: &EphemerisSession,
    jd_ut: f64,
    center: &str,
    body: &str,
    code: i32,
    orbit_samples: i64,
) -> Value {
    let (closed, period) = orbit_plan(center, body);
    let n = clamp_orbit_samples(orbit_samples);
    let times: Vec<f64> = if closed {
        let step = period / (n - 1) as f64;
        (0..n).map(|k| jd_ut + k as f64 * step).collect()
    } else {
        let m = trail_sample_count(n);
        let half = (m - 1) / 2;
        let step = 2.0 * period / (m - 1) as f64;
        (0..m)
            .map(|k| jd_ut + (k - half) as f64 * step)
            .collect()
    };
    let mut samples = Vec::with_capacity(times.len());
    for t in times {
        match position(session, t, code, center, SWIEPH) {
            Ok(xx) => samples.push(json!({
                "lon": norm360(xx[0]),
                "lat": xx[1],
                "dist": xx[2],
            })),
            Err(_) => return Value::Null,
        }
    }
    json!({"closed": closed, "periodDays": period, "samples": samples})
}

fn compute_aspects(bodies: &[Value], angles: &[f64], orb: f64) -> Value {
    let mut out = Vec::new();
    let dt = 0.01;
    for i in 0..bodies.len() {
        for j in (i + 1)..bodies.len() {
            let (a, b) = (&bodies[i], &bodies[j]);
            let alon = a["lon"].as_f64().unwrap_or(0.0);
            let blon = b["lon"].as_f64().unwrap_or(0.0);
            let sep = angle_distance(alon, blon);
            for ang in angles {
                let d = (sep - ang).abs();
                if d <= orb {
                    let sep_next = angle_distance(
                        alon + a["speed"].as_f64().unwrap_or(0.0) * dt,
                        blon + b["speed"].as_f64().unwrap_or(0.0) * dt,
                    );
                    out.push(json!({
                        "a": a["id"],
                        "b": b["id"],
                        "aspect": ang,
                        "orb": d,
                        "applying": (sep_next - ang).abs() < d,
                    }));
                }
            }
        }
    }
    Value::Array(out)
}

// Python's float accepts numbers, booleans and numeric strings. This helper is
// used for the source options only; date/time have flatlib's distinct parser.
fn source_float(value: &Value) -> Option<f64> {
    match value {
        Value::Number(n) => n.as_f64(),
        Value::String(s) => s.trim().parse().ok(),
        Value::Bool(b) => Some(if *b { 1.0 } else { 0.0 }),
        _ => None,
    }
}

fn source_truth(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64().is_some_and(|n| n != 0.0),
        Value::String(s) => !s.is_empty(),
        Value::Array(a) => !a.is_empty(),
        Value::Object(o) => !o.is_empty(),
    }
}

fn source_bool(value: Option<&Value>, default: bool) -> bool {
    match value {
        None | Some(Value::Null) => default,
        Some(Value::String(s)) => matches!(s.trim().to_lowercase().as_str(), "1" | "true" | "yes" | "on"),
        Some(v) => source_truth(v),
    }
}

fn source_center(value: Option<&Value>) -> String {
    let center = value.and_then(Value::as_str).unwrap_or("geo").trim().to_lowercase();
    match center.as_str() {
        "geo" | "helio" | "moon" | "mercury" | "venus" | "mars" | "jupiter" | "saturn" | "uranus" | "neptune" | "pluto" => center,
        _ => "geo".to_owned(),
    }
}

fn source_samples(value: Option<&Value>) -> Option<i64> {
    let n = value.and_then(source_float).unwrap_or(DEFAULT_ORBIT_SAMPLES as f64);
    if n.is_nan() { return Some(DEFAULT_ORBIT_SAMPLES); }
    // Python round(infinity) raises OverflowError inside each orbit_for;
    // state catches it per body and keeps the rest of the chart.
    if !n.is_finite() { return None; }
    Some(n.round_ties_even().clamp(8.0, 1024.0) as i64)
}

fn source_aspects(value: Option<&Value>) -> Result<Vec<f64>, String> {
    let Some(value) = value.filter(|v| source_truth(v)) else {
        return Ok(DEFAULT_ASPECT_ANGLES.to_vec());
    };
    // Each requested angle can add an aspect for every body pair. Limit the
    // input before filtering to keep all native entry points bounded, without
    // silently truncating or deduplicating otherwise valid source requests.
    const MAX_ASPECT_ANGLES: usize = 256;
    let count = match value {
        Value::Array(items) => items.len(),
        Value::String(s) => s.chars().count(),
        Value::Object(map) => map.len(),
        _ => return Err("chart3d aspects must be iterable".into()),
    };
    if count > MAX_ASPECT_ANGLES {
        return Err(format!("chart3d aspects exceeds {MAX_ASPECT_ANGLES} entries"));
    }
    let mut parsed = Vec::new();
    let mut add = |candidate: &Value| {
        if let Some(n) = source_float(candidate).filter(|n| (0.0..=180.0).contains(n)) {
            parsed.push(n);
        }
    };
    match value {
        Value::Array(items) => items.iter().for_each(&mut add),
        // Python's source iterates strings by character and dictionaries by key.
        Value::String(s) => s.chars().for_each(|c| add(&Value::String(c.to_string()))),
        Value::Object(map) => map.keys().for_each(|key| add(&Value::String(key.clone()))),
        _ => return Err("chart3d aspects must be iterable".into()),
    }
    if parsed.is_empty() { Ok(DEFAULT_ASPECT_ANGLES.to_vec()) } else { Ok(parsed) }
}

// flatlib.angle.toFloat: strings are signed integer sexagesimal fields;
// numeric JSON values are already hours and arrays are signed lists.
fn source_time(value: &Value) -> Result<f64, String> {
    let number = |v: &Value| match v {
        Value::Number(n) => n.as_f64(),
        Value::Bool(b) => Some(if *b { 1.0 } else { 0.0 }),
        _ => None,
    };
    let result = match value {
        Value::String(s) => {
            if s.is_empty() { return Err("chart3d invalid time or zone".into()); }
            let mut parts = Vec::new();
            for part in s.split(':') {
                let n = part.trim().parse::<i64>().map_err(|_| "chart3d invalid time or zone")?;
                parts.push(n.unsigned_abs() as f64);
            }
            let mut v = 0.0;
            for (i, n) in parts.iter().take(3).enumerate() { v += n / 60_f64.powi(i as i32); }
            if s.starts_with('-') { -v } else { v }
        }
        Value::Array(items) => {
            let sign = items.first().ok_or("chart3d invalid time or zone")?;
            let mut v = 0.0;
            for (i, item) in items.iter().skip(1).enumerate() {
                v += number(item).ok_or("chart3d invalid time or zone")? / 60_f64.powi(i as i32);
            }
            if sign.as_str() == Some("-") { -v } else { v }
        }
        _ => number(value).ok_or("chart3d invalid time or zone")?,
    };
    if result.is_finite() { Ok(result) } else { Err("chart3d invalid time or zone".into()) }
}

fn source_integer(value: &Value) -> Option<i64> {
    match value {
        Value::Number(n) => n.as_i64().or_else(|| n.as_f64().filter(|v| v.is_finite()).map(|v| v as i64)),
        Value::String(s) => s.trim().parse().ok(),
        Value::Bool(b) => Some(if *b { 1 } else { 0 }),
        _ => None,
    }
}

// Match webchart3dsrv._normalize_date and flatlib.datetime.dateJDN,
// including the source's Julian-calendar treatment of the 1582 gap.
fn source_jdn(date: &str, ad: Option<&Value>) -> Result<i64, String> {
    let slash: Vec<_> = date.split('/').collect();
    let parts = if slash.len() == 1 { date.split('-').collect::<Vec<_>>() } else { slash };
    if parts.len() < 3 { return Err("chart3d 日期格式不合法".into()); }
    let (mut y, m, d) = if parts.len() == 4 {
        (format!("-{}", parts[1]), parts[2], parts[3])
    } else {
        (parts[0].to_owned(), parts[1], parts[2])
    };
    if let Some(era) = ad.filter(|v| !v.is_null()) {
        if source_integer(era).ok_or("chart3d invalid ad")? != 1 && !y.starts_with('-') {
            y.insert(0, '-');
        }
    }
    let year = y.trim().parse::<i32>().map_err(|_| "chart3d invalid year")? as i64;
    let month = m.trim().parse::<i32>().map_err(|_| "chart3d invalid month")? as i64;
    let day = d.trim().parse::<i32>().map_err(|_| "chart3d invalid day")? as i64;
    let a = (14 - month).div_euclid(12);
    let y = year + 4800 - a + if year < 0 { 1 } else { 0 };
    let m = month + 12 * a - 3;
    let common = day + (153 * m + 2).div_euclid(5) + 365 * y + y.div_euclid(4);
    Ok(if (year, month, day) >= (1582, 10, 15) {
        common - y.div_euclid(100) + y.div_euclid(400) - 32045
    } else {
        common - 32083
    })
}

/// Python REST source: top-level fields only, with its own missing defaults.
pub fn compute_python(params: &Value) -> Result<Value, String> {
    compute_impl(params, false)
}

/// Java Chart3DController: require its five inputs and decode JSON-list aspects
/// before forwarding its explicit whitelist to the Python calculation.
pub fn compute_java(params: &Value) -> Result<Value, String> {
    for key in ["date", "time", "zone", "lat", "lon"] {
        if params.get(key).is_none_or(Value::is_null) {
            return Err(format!("chart3d missing {key}"));
        }
    }
    let mut forwarded = serde_json::Map::new();
    for key in ["date", "time", "zone", "lat", "lon", "ad", "center", "includeMoon", "orbitSamples", "asporb", "aspects"] {
        if let Some(v) = params.get(key).filter(|v| !v.is_null()) {
            forwarded.insert(key.into(), v.clone());
        }
    }
    if let Some(ad) = forwarded.get("ad").cloned() {
        // ConvertUtility.getValueAsInt(..., 1) accepts decimal strings and
        // booleans, truncating toward zero; bad input falls back to 1.
        let n = source_float(&ad).filter(|n| n.is_finite()).map(|n| n as i64).unwrap_or(1);
        forwarded.insert("ad".into(), json!(n));
    }
    if let Some(Value::String(raw)) = forwarded.get("aspects") {
        let decoded: Value = serde_json::from_str(raw).map_err(|_| "chart3d invalid Java aspects JSON")?;
        let converted = match decoded {
            // Jackson's decodeList returns null for the JSON literal null.
            Value::Null => Value::Null,
            Value::Array(items) => {
                let mut strings = Vec::with_capacity(items.len());
                for value in items {
                    strings.push(match value {
                        Value::String(_) | Value::Null => value,
                        Value::Number(_) | Value::Bool(_) => Value::String(value.to_string()),
                        _ => return Err("chart3d invalid Java aspect entry".into()),
                    });
                }
                Value::Array(strings)
            }
            _ => return Err("chart3d invalid Java aspects JSON".into()),
        };
        forwarded.insert("aspects".into(), converted);
    }
    compute_python(&Value::Object(forwarded))
}

/// Existing mobile/contract form callers may provide fields in `options`.
pub fn compute(params: &Value) -> Result<Value, String> {
    compute_impl(params, true)
}

fn compute_impl(params: &Value, use_options: bool) -> Result<Value, String> {
    let date = params
        .get("date")
        .and_then(Value::as_str)
        .ok_or("chart3d 需要公历日期 date")?;
    let opt = |key: &str| {
        if use_options { params.get("options").and_then(|o| o.get(key)).or_else(|| params.get(key)) }
        else { params.get(key) }
    };
    let center = source_center(opt("center"));
    let include_moon = source_bool(opt("includeMoon"), center != "helio");
    let orbit_samples = source_samples(opt("orbitSamples"));
    let asporb = opt("asporb").and_then(source_float).unwrap_or(DEFAULT_ASPECT_ORB);
    let aspect_angles = source_aspects(opt("aspects"))?;

    let jdn = source_jdn(date, params.get("ad"))?;
    let time_v = params.get("time").map(source_time).transpose()?.unwrap_or(12.0);
    let zone_offset = params.get("zone").map(source_time).transpose()?.unwrap_or(0.0);
    // 原版 flatlib Datetime.jd：date.jdn + time/24 - offset/24 - 0.5（逐位浮点序）。
    let jd_ut = jdn as f64 + time_v / 24.0 - zone_offset / 24.0 - 0.5;

    let session = EphemerisSession::new(None)?;
    let flags = SWIEPH | SPEED;

    // bodies = 全集 − 中心体自身；includeMoon=false 时再剔除月球。
    let center_body = center_body_name(&center);
    let names: Vec<(&str, i32)> = BODY_ORDER
        .iter()
        .copied()
        .filter(|(n, _)| n != &center_body && (include_moon || n != &"Moon"))
        .collect();

    let mut bodies = Vec::with_capacity(names.len());
    for (name, code) in &names {
        let ecl = position(&session, jd_ut, *code, &center, flags)?;
        let equ = position(&session, jd_ut, *code, &center, flags | EQUATORIAL)?;
        bodies.push(json!({
            "id": name,
            "lon": norm360(ecl[0]),
            "lat": ecl[1],
            "dist": ecl[2],
            "speed": ecl[3],
            "ra": norm360(equ[0]),
            "decl": equ[1],
        }));
    }

    let eps = session.planet(jd_ut, ECL_NUT, 0)?[0];

    let aspects = compute_aspects(&bodies, &aspect_angles, asporb);

    let mut orbits = serde_json::Map::new();
    for (name, code) in &names {
        let orbit = match orbit_samples {
            Some(samples) => orbit_for(&session, jd_ut, &center, name, *code, samples),
            None => Value::Null,
        };
        orbits.insert((*name).to_string(), orbit);
    }

    Ok(json!({
        "center": center,
        "jd": jd_ut,
        "eps": eps,
        "includeMoon": include_moon,
        "bodies": bodies,
        "aspects": aspects,
        "orbits": orbits,
    }))
}
