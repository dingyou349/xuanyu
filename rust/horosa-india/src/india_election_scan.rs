//! [Z8] India / Muhurta election scan engine.
//!
//! Direct port of the Windows source
//! `astropy/astrostudy/india_election_scan.py` (695 lines).  The public JSON
//! shape, condition registry, minute grid, interval semantics and
//! `{err: ...}` contracts are kept byte-for-byte where the original is
//! deterministic.
//!
//! Source-verified reuse inside this workspace:
//!   * Swiss Ephemeris access, sidereal modes and houses: `horosa-ephe`.
//!   * 47-mode ayanamsa key table: `horosa_ephe::chart_parameters::AYANAMSA_KEYS`
//!     (the source `india_chart_kernel.normalize_ayanamsa` table).
//!   * 30-muhurta table / Choghadia cycle / hora lord: `india_kp_muhurta`.
//!   * angle normalisation: `india_primitives::norm`.
//!
//! The interval algebra and the sunrise equation are intentionally reproduced
//! from the source because the shared Rust interval kernel in `horosa-qizheng`
//! is `pub(crate)` and the source sunrise is a fixed-offset standard equation
//! (not `rise_trans`), so neither can be borrowed across crates.

use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use std::rc::Rc;

use horosa_ephe::chart_parameters::AYANAMSA_KEYS;
use horosa_ephe::civil_calendar as civil;
use horosa_ephe::{
    julian_day, reverse_julian_day, EphemerisSession, SiderealMode, SPEED, SWIEPH,
};
use serde_json::{json, Value};

use crate::india_kp_muhurta::{
    hora_lord, muhurta_nature, CHOGHADIA_CYCLE, CHOGHADIA_DAY_FIRST,
};
use crate::india_primitives::{norm, segment_index};

type Interval = (f64, f64);

pub const MAX_SPAN_DAYS: f64 = 93.0;
pub const MAX_INTERVALS: usize = 1000;

pub const GROUP_TYPES: [&str; 4] = ["all", "any", "not", "xor"];

const NAK_SIZE: f64 = 360.0 / 27.0;

const STEP_MOON: f64 = 20.0 / 1440.0;
const STEP_ASC: f64 = 15.0 / 1440.0;
const STEP_SLOW: f64 = 6.0 / 24.0;
const STEP_FAST: f64 = 2.0 / 24.0;

// Swiss Ephemeris body numbers (swephexp.h).
const SWE_SUN: i32 = 0;
const SWE_MOON: i32 = 1;
const SWE_MERCURY: i32 = 2;
const SWE_VENUS: i32 = 3;
const SWE_MARS: i32 = 4;
const SWE_JUPITER: i32 = 5;
const SWE_SATURN: i32 = 6;
const SWE_MEAN_NODE: i32 = 10;
const SWE_TRUE_NODE: i32 = 11;

// Rahu Kalam / Yama Ganda / Gulika segment index by vara (0 = Sunday).
const RAHU_KALAM_IDX: [usize; 7] = [7, 1, 6, 4, 5, 3, 2];
const YAMA_GANDA_IDX: [usize; 7] = [4, 3, 2, 1, 0, 6, 5];
const GULIKA_IDX: [usize; 7] = [6, 5, 4, 3, 2, 1, 0];

const KARANA_MOVABLE: [&str; 7] = [
    "Bava", "Balava", "Kaulava", "Taitila", "Garaja", "Vanija", "Vishti",
];

const CONDITION_TYPE_NAMES: [&str; 18] = [
    "bhava_from_lagna",
    "chandra_bala",
    "choghadia",
    "day_kalam",
    "day_night_in",
    "hora_vedic",
    "karana",
    "lagna",
    "muhurta_seg",
    "nak_pada",
    "nakshatra",
    "panchaka",
    "planet_sign",
    "retro",
    "tara_bala",
    "tithi",
    "vara",
    "yoga",
];

// ── generic helpers ────────────────────────────────────────────────────────

fn truthy(v: &Value) -> bool {
    match v {
        Value::Null | Value::Bool(false) => false,
        Value::Number(n) => n.as_f64().unwrap_or(0.0) != 0.0,
        Value::String(s) => !s.is_empty(),
        Value::Array(a) => !a.is_empty(),
        Value::Object(o) => !o.is_empty(),
        Value::Bool(true) => true,
    }
}

/// Python `str()` approximation for the scalar values used by this engine.
fn py_str(v: &Value) -> String {
    match v {
        Value::Null => "None".to_string(),
        Value::Bool(true) => "True".to_string(),
        Value::Bool(false) => "False".to_string(),
        Value::String(s) => s.clone(),
        Value::Number(n) => n.to_string(),
        _ => py_repr(v),
    }
}

/// Python `repr()` approximation for error details.
fn py_repr(v: &Value) -> String {
    match v {
        Value::Null => "None".to_string(),
        Value::Bool(true) => "True".to_string(),
        Value::Bool(false) => "False".to_string(),
        Value::String(s) => {
            if s.contains('\'') && !s.contains('"') {
                format!("{:?}", s)
            } else {
                format!("'{}'", s.replace('\\', "\\\\").replace('\'', "\\'"))
            }
        }
        Value::Number(n) => n.to_string(),
        Value::Array(a) => format!(
            "[{}]",
            a.iter().map(py_repr).collect::<Vec<_>>().join(", ")
        ),
        Value::Object(o) => format!(
            "{{{}}}",
            o.iter()
                .map(|(k, v)| format!("{}: {}", py_repr(&json!(k)), py_repr(v)))
                .collect::<Vec<_>>()
                .join(", ")
        ),
    }
}

fn py_float_display(v: f64) -> String {
    if v.is_nan() {
        "nan".to_string()
    } else if v.is_infinite() {
        if v.is_sign_negative() { "-inf".to_string() } else { "inf".to_string() }
    } else if v.fract() == 0.0 && v.abs() < 1e16 {
        format!("{:.1}", v)
    } else {
        format!("{}", v)
    }
}

fn py_type_name(v: &Value) -> &'static str {
    match v {
        Value::Null => "NoneType",
        Value::Bool(_) => "bool",
        Value::Number(n) => {
            if n.is_i64() || n.is_u64() {
                "int"
            } else {
                "float"
            }
        }
        Value::String(_) => "str",
        Value::Array(_) => "list",
        Value::Object(_) => "dict",
    }
}

fn py_float(v: &Value) -> Result<f64, String> {
    match v {
        Value::Null => Err(
            "float() argument must be a string or a real number, not 'NoneType'".to_string(),
        ),
        Value::Bool(b) => Ok(if *b { 1.0 } else { 0.0 }),
        Value::Number(n) => n
            .as_f64()
            .ok_or_else(|| format!("float() argument invalid: {n}")),
        Value::String(s) => {
            let t = s.trim().replace('_', "");
            let lower = t.to_ascii_lowercase();
            let parsed = match lower.as_str() {
                "nan" | "+nan" | "-nan" => Some(f64::NAN),
                "inf" | "+inf" | "infinity" | "+infinity" => Some(f64::INFINITY),
                "-inf" | "-infinity" => Some(f64::NEG_INFINITY),
                _ => t.parse::<f64>().ok(),
            };
            parsed.ok_or_else(|| format!("could not convert string to float: {}", py_repr(v)))
        }
        _ => Err(format!(
            "float() argument must be a string or a real number, not '{}'",
            py_type_name(v)
        )),
    }
}

fn py_int(v: &Value) -> Result<i64, String> {
    match v {
        Value::Null => Err(
            "int() argument must be a string, a bytes-like object or a real number, not 'NoneType'"
                .to_string(),
        ),
        Value::Bool(b) => Ok(if *b { 1 } else { 0 }),
        Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                Ok(i)
            } else if let Some(f) = n.as_f64() {
                if f.is_finite() && f.abs() <= i64::MAX as f64 {
                    Ok(f.trunc() as i64)
                } else {
                    Err(format!("cannot convert float {f} to integer"))
                }
            } else {
                Err(format!("cannot convert {n} to integer"))
            }
        }
        Value::String(s) => {
            let t = s.trim().replace('_', "");
            t.parse::<i64>().map_err(|_| {
                format!("invalid literal for int() with base 10: {}", py_repr(v))
            })
        }
        _ => Err(format!(
            "int() argument must be a string, a bytes-like object or a real number, not '{}'",
            py_type_name(v)
        )),
    }
}

fn param_str(params: &Value, key: &str, default: &str) -> String {
    match params.get(key) {
        Some(v) if truthy(v) => py_str(v),
        _ => default.to_string(),
    }
}

fn values_ints(params: &Value) -> Result<Vec<i64>, String> {
    match params.get("values") {
        None | Some(Value::Null) => Ok(Vec::new()),
        Some(Value::Array(a)) => a.iter().map(py_int).collect(),
        Some(Value::String(s)) if !s.is_empty() => s
            .chars()
            .map(|c| {
                py_int(&Value::String(c.to_string())).map_err(|_| {
                    format!("invalid literal for int() with base 10: {}", py_repr(&json!(c)))
                })
            })
            .collect(),
        Some(v) if !truthy(v) => Ok(Vec::new()),
        Some(v) => Err(format!("'{}' object is not iterable", py_type_name(v))),
    }
}

fn strings_from(v: &Value) -> Result<Vec<String>, String> {
    match v {
        Value::Array(a) => Ok(a.iter().map(py_str).collect()),
        Value::String(s) if !s.is_empty() => Ok(s.chars().map(|c| c.to_string()).collect()),
        v if !truthy(v) => Ok(Vec::new()),
        v => Err(format!("'{}' object is not iterable", py_type_name(v))),
    }
}

fn values_strings(params: &Value) -> Result<Vec<String>, String> {
    match params.get("values") {
        None | Some(Value::Null) => Ok(Vec::new()),
        Some(v) => strings_from(v),
    }
}

fn contains_i64(values: &[i64], needle: i64) -> bool {
    values.contains(&needle)
}

fn contains_str(values: &[String], needle: &str) -> bool {
    values.iter().any(|v| v == needle)
}

// ── intervals (source election_scan.py algebra) ────────────────────────────

fn norm_intervals(ivs: &[Interval]) -> Vec<Interval> {
    let mut sorted: Vec<Interval> = ivs.iter().copied().filter(|(s, e)| e > s).collect();
    sorted.sort_by(|a, b| {
        a.0.partial_cmp(&b.0)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| a.1.partial_cmp(&b.1).unwrap_or(std::cmp::Ordering::Equal))
    });
    let mut out: Vec<Interval> = Vec::new();
    for (s, e) in sorted {
        if let Some(last) = out.last_mut() {
            if s <= last.1 {
                last.1 = last.1.max(e);
                continue;
            }
        }
        out.push((s, e));
    }
    out
}

fn iv_and(a: &[Interval], b: &[Interval]) -> Vec<Interval> {
    let (a, b) = (norm_intervals(a), norm_intervals(b));
    let (mut out, mut i, mut j) = (Vec::new(), 0usize, 0usize);
    while i < a.len() && j < b.len() {
        let s = a[i].0.max(b[j].0);
        let e = a[i].1.min(b[j].1);
        if e > s {
            out.push((s, e));
        }
        if a[i].1 < b[j].1 {
            i += 1;
        } else {
            j += 1;
        }
    }
    out
}

fn iv_or(a: &[Interval], b: &[Interval]) -> Vec<Interval> {
    norm_intervals(&a.iter().chain(b.iter()).copied().collect::<Vec<_>>())
}

fn iv_not(a: &[Interval], domain: Interval) -> Vec<Interval> {
    let (d0, d1) = domain;
    let mut out = Vec::new();
    let mut cur = d0;
    for (s, e) in norm_intervals(a) {
        let (s, e) = (s.max(d0), e.min(d1));
        if e <= s {
            continue;
        }
        if s > cur {
            out.push((cur, s));
        }
        cur = cur.max(e);
    }
    if cur < d1 {
        out.push((cur, d1));
    }
    out
}

fn iv_xor(sets: &[Vec<Interval>], domain: Interval) -> Vec<Interval> {
    let (d0, d1) = domain;
    let mut events: Vec<(f64, i32)> = Vec::new();
    for ivs in sets {
        for (s, e) in norm_intervals(ivs) {
            let (s, e) = (s.max(d0), e.min(d1));
            if e > s {
                events.push((s, 1));
                events.push((e, -1));
            }
        }
    }
    if events.is_empty() {
        return Vec::new();
    }
    events.sort_by(|a, b| {
        a.0.partial_cmp(&b.0)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then(a.1.cmp(&b.1))
    });
    let (mut out, mut depth, mut prev) = (Vec::new(), 0i32, None::<f64>);
    for (x, delta) in events {
        if let Some(p) = prev {
            if x > p && depth % 2 == 1 {
                out.push((p, x));
            }
        }
        depth += delta;
        prev = Some(x);
    }
    norm_intervals(&out)
}

fn flips<F: Fn(f64) -> bool>(pred: &F, jd0: f64, jd1: f64, step: f64, iters: usize) -> Vec<f64> {
    let mut out = Vec::new();
    let n = (((jd1 - jd0) / step) as usize).max(1);
    let (mut d0, mut p0) = (jd0, pred(jd0));
    for i in 1..=n + 1 {
        let d1 = (jd0 + i as f64 * step).min(jd1);
        if d1 <= d0 {
            break;
        }
        let p1 = pred(d1);
        if p1 != p0 {
            let (mut a, mut b) = (d0, d1);
            for _ in 0..iters {
                let mid = 0.5 * (a + b);
                if pred(mid) == p0 {
                    a = mid;
                } else {
                    b = mid;
                }
            }
            out.push(0.5 * (a + b));
        }
        d0 = d1;
        p0 = p1;
        if d1 >= jd1 {
            break;
        }
    }
    out
}

fn true_intervals<F: Fn(f64) -> bool>(
    pred: &F,
    jd0: f64,
    jd1: f64,
    step: f64,
) -> Vec<Interval> {
    let mut pts = vec![jd0];
    pts.extend(flips(pred, jd0, jd1, step, 40));
    pts.push(jd1);
    let mut out = Vec::new();
    for p in pts.windows(2) {
        let (s, e) = (p[0], p[1]);
        if e > s && pred(0.5 * (s + e)) {
            out.push((s, e));
        }
    }
    norm_intervals(&out)
}

// ── local time / Julian day (source _jd_from / date_time_from_jd) ──────────

#[derive(Clone, Debug)]
struct DateTimeParts {
    datetime: String,
}

fn zone_value(zone: &str) -> Result<f64, String> {
    let txt = if zone.is_empty() { "+00:00" } else { zone };
    let sign = if txt.starts_with('-') { -1.0 } else { 1.0 };
    let bare = txt.trim_start_matches(['+', '-']);
    let parts: Vec<&str> = bare.split(':').collect();
    let hours = if parts.first().is_some_and(|p| !p.is_empty()) {
        parts[0]
            .parse::<i64>()
            .map_err(|_| format!("invalid literal for int() with base 10: {}", py_repr(&json!(parts[0]))))?
    } else {
        0
    };
    let minutes = if parts.len() > 1 {
        parts[1]
            .parse::<i64>()
            .map_err(|_| format!("invalid literal for int() with base 10: {}", py_repr(&json!(parts[1]))))?
    } else {
        0
    };
    Ok(sign * (hours as f64 + minutes as f64 / 60.0))
}

fn zone_float(zone: &str, default: &str) -> Result<f64, String> {
    let txt = if zone.is_empty() { default } else { zone };
    let neg = txt.starts_with('-');
    let bare = txt.replace('+', "").replace('-', "");
    let parts: Vec<&str> = bare.split(':').collect();
    let hours = parts
        .first()
        .map(|p| p.parse::<f64>())
        .transpose()
        .map_err(|_| format!("could not convert string to float: {}", py_repr(&json!(parts[0]))))?
        .unwrap_or(0.0);
    let minutes = if parts.len() > 1 {
        parts[1]
            .parse::<f64>()
            .map_err(|_| format!("could not convert string to float: {}", py_repr(&json!(parts[1]))))?
    } else {
        0.0
    };
    let v = hours + minutes / 60.0;
    Ok(if neg { -v } else { v })
}

fn zone_hours(zone: &str) -> Result<f64, String> {
    zone_float(zone, "+08:00")
}

fn zone_days(zone: &str) -> Result<f64, String> {
    Ok(zone_hours(zone)? / 24.0)
}

fn int_text(text: &str) -> Result<i64, String> {
    text.trim()
        .replace('_', "")
        .parse::<i64>()
        .map_err(|_| format!("invalid literal for int() with base 10: {}", py_repr(&json!(text))))
}

fn jd_from(date_text: &str, time_text: &str, zone: &str, ad: i64) -> Result<f64, String> {
    let normalized = date_text.trim().split(' ').next().unwrap_or("").replace('/', "-");
    let negative = normalized.starts_with('-');
    let parts: Vec<&str> = normalized.trim_start_matches('-').split('-').collect();
    // Python evaluates each int(parts[i]) from left to right; a malformed
    // year therefore precedes a later missing component error.
    let part = |index| int_text(parts.get(index).copied().ok_or("list index out of range")?);
    let mut y = part(0)?;
    let m = part(1)?;
    let d = part(2)?;
    if y == 0 {
        return Err("历史纪年没有公元 0 年".into());
    }
    if negative || ad < 0 {
        y = -y.abs();
    }
    let (y, m, d) = (y as i32, u32::try_from(m).unwrap_or(0), u32::try_from(d).unwrap_or(0));
    if !civil::ymd_valid(y, m, d) {
        return Err(format!("日期不存在: {}(1582-10-05 至 10-14 为改历缺口)", date_text.trim()));
    }
    let time_text = if time_text.is_empty() { "00:00:00" } else { time_text };
    let mut seg: Vec<String> = time_text.split(':').map(str::to_string).collect();
    seg.push("0".to_string());
    seg.push("0".to_string());
    let hh = int_text(&seg[0])?;
    let mm = if seg[1].is_empty() { 0 } else { int_text(&seg[1])? };
    let ss = if seg[2].is_empty() { 0 } else { int_text(&seg[2])? };
    let hour = hh as f64 + mm as f64 / 60.0 + ss as f64 / 3600.0;
    let local_jd = civil::julday(civil::astro_year(y), m, d, hour);
    Ok(local_jd - zone_value(zone)? / 24.0)
}

fn date_time_from_jd(jd: f64, zone: &str) -> Result<DateTimeParts, String> {
    let result = civil::local_datetime(jd, zone_value(zone)?);
    Ok(DateTimeParts { datetime: result["datetime"].as_str().unwrap().to_owned() })
}

// The sunrise equation and weekday use Gregorian astronomical years, while
// user inputs and displayed dates use historical years and the civil reform.
fn greg_local_ymd(jd: f64, zone: &str) -> Result<(i32, u32, u32), String> {
    let (y, m, d, _) = reverse_julian_day(jd + zone_value(zone)? / 24.0, true);
    Ok((y, m, d))
}

fn greg_local_jd((y, m, d): (i32, u32, u32), hour: f64, zone: &str) -> Result<f64, String> {
    Ok(julian_day(y, m, d, hour, true) - zone_value(zone)? / 24.0)
}

fn weekday_sunday0(year: i32, month: u32, day: u32) -> Result<i64, String> {
    use chrono::Datelike;
    // Match datetime.date's Gregorian year range even though chrono supports
    // a wider range. Explain catches this error and displays an absent vara.
    if !(1..=9999).contains(&year) {
        return Err(format!("year {year} is out of range"));
    }
    let date = chrono::NaiveDate::from_ymd_opt(year, month, day)
        .ok_or_else(|| format!("date out of range: {year}-{month:02}-{day:02}"))?;
    let monday0 = date.weekday().num_days_from_monday() as i64;
    Ok((monday0 + 1) % 7)
}

fn vara_of_rise(rise_jd: f64, zone: &str) -> Result<i64, String> {
    let (y, m, d) = greg_local_ymd(rise_jd + 1e-6, zone)?;
    weekday_sunday0(y, m, d)
}

// ── ayanamsa resolution (source india_chart_kernel.normalize_ayanamsa) ─────

fn ayanamsa_alias(key: &str) -> &str {
    match key {
        "chitrapaksha" => "lahiri",
        "kp" => "krishnamurti",
        "krishnamurti-vp291" | "senthilathiban" => "krishnamurti_vp291",
        "truecitra" | "true-citra" => "true_citra",
        "truerevati" | "true-revati" => "true_revati",
        "fagan" | "fagan-bradley" => "fagan_bradley",
        "icrc" | "lahiri-icrc" => "lahiri_icrc",
        "pushya" | "pushya_paksha" => "true_pushya",
        "chandrahari" | "chandra_hari" => "true_mula",
        "sheoran" => "true_sheoran",
        "bhasin" => "jn_bhasin",
        "wilhelm" | "galactic" => "galcent_mula_wilhelm",
        "galactic_center" => "galcent_0sag",
        other => other,
    }
}

/// Returns `(resolved key, Swiss sidereal mode)`. Unknown keys fall back to
/// Lahiri exactly like `INDIA_AYANAMSA_MODES.get(key, ...['lahiri'])`.
fn normalize_ayanamsa(value: Option<&Value>) -> (String, SiderealMode) {
    let raw = match value {
        Some(v) if truthy(v) => py_str(v),
        _ => "lahiri".to_string(),
    };
    let key = ayanamsa_alias(raw.trim().to_lowercase().as_str()).to_string();
    let index = AYANAMSA_KEYS
        .iter()
        .position(|item| *item == key)
        .unwrap_or(1);
    (
        key,
        SiderealMode {
            mode: index as i32,
            t0: 0.0,
            ayan_t0: 0.0,
        },
    )
}

// ── context / moment ──────────────────────────────────────────────────────

#[derive(Debug)]
enum ContextError {
    /// Python ValueError / TypeError caught by scan/explain as invalid_conditions.
    Invalid(String),
    /// Anything the source would let escape to the endpoint as `internal`.
    Internal(String),
}

struct IndiaScanContext {
    zone: String,
    lat: f64,
    lon: f64,
    node_swe: i32,
    ayan_key: String,
    natal_moon_nak: i64,
    natal_moon_sign: i64,
    session: EphemerisSession,
    moments: RefCell<HashMap<u64, Rc<IndiaMoment>>>,
    ayan_cache: RefCell<HashMap<i64, f64>>,
    sunrise_cache: RefCell<HashMap<(i32, u32, u32), (f64, f64, f64)>>,
    eval_points: Cell<usize>,
    /// Ephemeris/IO failures: the source lets these escape as `internal`.
    error: RefCell<Option<String>>,
    /// Source ValueError/TypeError/KeyError raised inside a predicate and
    /// therefore routed through scan/explain's condition-error handling.
    pred_error: RefCell<Option<String>>,
}

impl IndiaScanContext {
    fn new(data: &Value) -> Result<Self, ContextError> {
        let zone = match data.get("zone") {
            None => "+08:00".to_string(),
            Some(Value::Null) => String::new(),
            Some(v) => py_str(v),
        };
        let lat = py_float(data.get("gpsLat").unwrap_or(&Value::Null))
            .map_err(ContextError::Invalid)?;
        let lon = py_float(data.get("gpsLon").unwrap_or(&Value::Null))
            .map_err(ContextError::Invalid)?;
        // `stats.ayanamsa` exposes the request's raw key, while the Swiss
        // sidereal mode comes from the normalized source table.
        let ayan_key = match data.get("ayanamsa") {
            Some(v) if truthy(v) => py_str(v),
            _ => "lahiri".to_string(),
        };
        let (_, ayan_mode) = normalize_ayanamsa(Some(&json!(ayan_key)));
        let node_type = param_str(data, "nodeType", "mean").to_lowercase();
        let node_swe = if node_type == "true" {
            SWE_TRUE_NODE
        } else {
            SWE_MEAN_NODE
        };
        let natal = data.get("natal").filter(|v| v.is_object());
        let natal_moon_nak = match natal.and_then(|n| n.get("moonNak")) {
            Some(v) if truthy(v) => py_int(v).map_err(ContextError::Invalid)?,
            _ => 0,
        };
        let natal_moon_sign = match natal.and_then(|n| n.get("moonSign")) {
            None | Some(Value::Null) => -1,
            Some(v) => py_int(v).map_err(ContextError::Invalid)?,
        };
        let session = EphemerisSession::new(Some(ayan_mode))
            .map_err(ContextError::Internal)?;
        Ok(Self {
            zone,
            lat,
            lon,
            node_swe,
            ayan_key,
            natal_moon_nak,
            natal_moon_sign,
            session,
            moments: RefCell::new(HashMap::new()),
            ayan_cache: RefCell::new(HashMap::new()),
            sunrise_cache: RefCell::new(HashMap::new()),
            eval_points: Cell::new(0),
            error: RefCell::new(None),
            pred_error: RefCell::new(None),
        })
    }

    fn fail(&self, message: String) {
        let mut slot = self.error.borrow_mut();
        if slot.is_none() {
            *slot = Some(message);
        }
    }

    fn fail_pred(&self, message: String) {
        let mut slot = self.pred_error.borrow_mut();
        if slot.is_none() {
            *slot = Some(message);
        }
    }

    fn take_pred_error(&self) -> Option<String> {
        self.pred_error.borrow_mut().take()
    }

    fn ayan(&self, jd: f64) -> f64 {
        let key = jd.trunc() as i64;
        if let Some(v) = self.ayan_cache.borrow().get(&key).copied() {
            return v;
        }
        let v = self.session.ayanamsa(jd);
        self.ayan_cache.borrow_mut().insert(key, v);
        v
    }

    fn moment(&self, jd: f64) -> Rc<IndiaMoment> {
        let key = jd.to_bits();
        if let Some(m) = self.moments.borrow().get(&key) {
            return Rc::clone(m);
        }
        let m = Rc::new(IndiaMoment::new(jd));
        self.moments.borrow_mut().insert(key, Rc::clone(&m));
        self.eval_points.set(self.eval_points.get() + 1);
        m
    }

    fn cached_bounds(&self, date: (i32, u32, u32)) -> Result<(f64, f64, f64), String> {
        let cached = self.sunrise_cache.borrow().get(&date).copied();
        if let Some(v) = cached {
            return Ok(v);
        }
        let v = self.day_bounds(date)?;
        self.sunrise_cache
            .borrow_mut()
            .insert(date, v);
        Ok(v)
    }

    fn sunrise_bounds(&self, jd: f64) -> Result<(f64, f64, f64), String> {
        let date = greg_local_ymd(jd, &self.zone)?;
        let cached = self.cached_bounds(date)?;
        if jd < cached.0 {
            let prev = greg_local_ymd(jd - 1.0, &self.zone)?;
            return self.cached_bounds(prev);
        }
        Ok(cached)
    }

    fn day_bounds(&self, date: (i32, u32, u32)) -> Result<(f64, f64, f64), String> {
        let (y, m, d) = date;
        let rise = self.sun_event(y, m, d, true)?;
        let set_ = self.sun_event(y, m, d, false)?;
        let jd_next = greg_local_jd(date, 12.0, &self.zone)? + 1.0;
        let (ny, nm, nd) = greg_local_ymd(jd_next, &self.zone)?;
        let next_rise = self.sun_event(ny, nm, nd, true)?;
        Ok((rise, set_, next_rise))
    }

    /// Source `_sun_event`: standard sunrise/sunset equation, zenith 90.833°,
    /// fixed day-of-year approximation (365 days) and a 06:00/18:00 polar
    /// fallback. Not Swiss `rise_trans`.
    fn sun_event(&self, y: i32, m: u32, d: u32, is_rise: bool) -> Result<f64, String> {
        let n0 = (julian_day(y, m, d, 0.0, true) - julian_day(y, 1, 1, 0.0, true))
            .trunc() as i64
            + 1;
        let gamma = 2.0 * std::f64::consts::PI / 365.0 * (n0 - 1) as f64;
        let decl = 0.006918 - 0.399912 * gamma.cos() + 0.070257 * gamma.sin()
            - 0.006758 * (2.0 * gamma).cos()
            + 0.000907 * (2.0 * gamma).sin()
            - 0.002697 * (3.0 * gamma).cos()
            + 0.00148 * (3.0 * gamma).sin();
        let eot = 229.18
            * (0.000075 + 0.001868 * gamma.cos() - 0.032077 * gamma.sin()
                - 0.014615 * (2.0 * gamma).cos()
                - 0.040849 * (2.0 * gamma).sin());
        let latr = self.lat.to_radians();
        let zen = 90.833f64.to_radians();
        let cosh = (zen.cos() - latr.sin() * decl.sin()) / (latr.cos() * decl.cos());
        let zone_h = zone_hours(&self.zone)?;
        let hh = if cosh <= -1.0 || cosh >= 1.0 {
            if is_rise {
                6.0
            } else {
                18.0
            }
        } else {
            let ha = cosh.acos().to_degrees();
            let noon_min = 720.0 - 4.0 * (self.lon - zone_h * 15.0) - eot;
            (noon_min + (if is_rise { -ha } else { ha }) * 4.0) / 60.0
        };
        let base = greg_local_jd((y, m, d), 0.0, &self.zone)?;
        Ok(base + hh / 24.0)
    }
}

struct IndiaMoment {
    jd: f64,
    sid: RefCell<HashMap<String, f64>>,
    asc: Cell<Option<i64>>,
}

impl IndiaMoment {
    fn new(jd: f64) -> Self {
        Self {
            jd,
            sid: RefCell::new(HashMap::new()),
            asc: Cell::new(None),
        }
    }

    fn sid_lon(&self, ctx: &IndiaScanContext, body: &str) -> f64 {
        if let Some(v) = self.sid.borrow().get(body).copied() {
            return v;
        }
        let value = if body == "Ketu" {
            norm(self.sid_lon(ctx, "Rahu") + 180.0)
        } else {
            let id = if body == "Rahu" {
                ctx.node_swe
            } else {
                match body {
                    "Sun" => SWE_SUN,
                    "Moon" => SWE_MOON,
                    "Mercury" => SWE_MERCURY,
                    "Venus" => SWE_VENUS,
                    "Mars" => SWE_MARS,
                    "Jupiter" => SWE_JUPITER,
                    "Saturn" => SWE_SATURN,
                    _ => {
                        ctx.fail(py_repr(&json!(body)));
                        return 0.0;
                    }
                }
            };
            match ctx.session.planet(self.jd, id, SWIEPH) {
                Ok(rec) => norm(rec[0] - ctx.ayan(self.jd)),
                Err(err) => {
                    ctx.fail(err);
                    0.0
                }
            }
        };
        self.sid.borrow_mut().insert(body.to_string(), value);
        value
    }

    fn trop_lon(&self, ctx: &IndiaScanContext, body: &str) -> f64 {
        norm(self.sid_lon(ctx, body) + ctx.ayan(self.jd))
    }

    fn nak(&self, ctx: &IndiaScanContext, body: &str) -> i64 {
        segment_index(self.sid_lon(ctx, body), NAK_SIZE, 27) + 1
    }

    fn sign(&self, ctx: &IndiaScanContext, body: &str) -> i64 {
        (self.sid_lon(ctx, body) / 30.0).floor() as i64 % 12
    }

    fn tithi(&self, ctx: &IndiaScanContext) -> i64 {
        let diff = norm(self.trop_lon(ctx, "Moon") - self.trop_lon(ctx, "Sun"));
        (diff / 12.0).floor() as i64 + 1
    }

    fn karana(&self, ctx: &IndiaScanContext) -> &'static str {
        let diff = norm(self.trop_lon(ctx, "Moon") - self.trop_lon(ctx, "Sun"));
        let n = (diff / 6.0).floor() as i64;
        if n == 0 {
            return "Kimstughna";
        }
        if n >= 57 {
            return ["Shakuni", "Chatushpada", "Naga"][(n - 57) as usize];
        }
        KARANA_MOVABLE[((n - 1) % 7) as usize]
    }

    fn yoga(&self, ctx: &IndiaScanContext) -> i64 {
        segment_index(norm(self.sid_lon(ctx, "Sun") + self.sid_lon(ctx, "Moon")), NAK_SIZE, 27) + 1
    }

    fn vara(&self, ctx: &IndiaScanContext) -> Result<i64, String> {
        let (rise, _, _) = ctx.sunrise_bounds(self.jd)?;
        vara_of_rise(rise, &ctx.zone)
    }

    fn asc_sign(&self, ctx: &IndiaScanContext) -> Result<i64, String> {
        if let Some(v) = self.asc.get() {
            return Ok(v);
        }
        let houses = ctx
            .session
            .houses(self.jd, ctx.lat, ctx.lon, b'W', 0)?;
        let asc = norm(houses.angles[0] - ctx.ayan(self.jd));
        let v = (asc / 30.0).floor() as i64 % 12;
        self.asc.set(Some(v));
        Ok(v)
    }
}

// ── evaluator errors ──────────────────────────────────────────────────────

enum EvalError {
    /// Python ValueError: caught by scan as invalid_conditions, and by the
    /// India explain leaf as `pass:false, actual:<message>`.
    Value(String),
    /// Python KeyError: caught by scan, but escapes explain to `internal`.
    Key(String),
    /// Python TypeError: same handling as KeyError at both entry points.
    Type(String),
}

impl EvalError {
    fn detail(&self) -> String {
        match self {
            Self::Value(m) | Self::Key(m) | Self::Type(m) => m.clone(),
        }
    }
}

// ── leaf evaluators (source _eval_*) ──────────────────────────────────────

fn needed_step(body: &str) -> f64 {
    match body {
        "Moon" => STEP_MOON,
        "Sun" | "Mercury" | "Venus" => STEP_FAST,
        _ => STEP_SLOW,
    }
}

fn known_body(body: &str) -> bool {
    matches!(
        body,
        "Sun" | "Moon" | "Mercury" | "Venus" | "Mars" | "Jupiter" | "Saturn" | "Rahu" | "Ketu"
    )
}

fn asc_step(lat: f64) -> f64 {
    let a = lat.abs();
    if a >= 60.0 {
        return 2.0 / 1440.0;
    }
    if a >= 50.0 {
        return 5.0 / 1440.0;
    }
    STEP_ASC
}

fn eval_tithi(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    let wants = values_ints(params).map_err(EvalError::Type)?;
    Ok(true_intervals(
        &|jd| contains_i64(&wants, ctx.moment(jd).tithi(ctx)),
        domain.0,
        domain.1,
        STEP_MOON,
    ))
}

fn eval_vara(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    let wants = values_ints(params).map_err(EvalError::Type)?;
    let ivs = true_intervals(
        &|jd| match ctx.moment(jd).vara(ctx) {
            Ok(v) => contains_i64(&wants, v),
            Err(e) => {
                ctx.fail_pred(e);
                false
            }
        },
        domain.0,
        domain.1,
        2.0 / 24.0,
    );
    match ctx.take_pred_error() {
        Some(message) => Err(EvalError::Value(message)),
        None => Ok(ivs),
    }
}

fn eval_nakshatra(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    let body = param_str(params, "body", "Moon");
    if !known_body(&body) {
        return Err(EvalError::Key(py_repr(&json!(body))));
    }
    let wants = values_ints(params).map_err(EvalError::Type)?;
    let step = if body == "Moon" { STEP_MOON } else { STEP_SLOW };
    Ok(true_intervals(
        &|jd| contains_i64(&wants, ctx.moment(jd).nak(ctx, &body)),
        domain.0,
        domain.1,
        step,
    ))
}

fn eval_yoga(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    let wants = values_ints(params).map_err(EvalError::Type)?;
    Ok(true_intervals(
        &|jd| contains_i64(&wants, ctx.moment(jd).yoga(ctx)),
        domain.0,
        domain.1,
        STEP_MOON,
    ))
}

fn eval_karana(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    let wants = values_strings(params).map_err(EvalError::Type)?;
    Ok(true_intervals(
        &|jd| contains_str(&wants, ctx.moment(jd).karana(ctx)),
        domain.0,
        domain.1,
        STEP_MOON,
    ))
}

fn eval_lagna(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    let wants: Vec<i64> = values_ints(params)
        .map_err(EvalError::Type)?
        .into_iter()
        .map(|v| v - 1)
        .collect();
    let step = asc_step(ctx.lat);
    let ivs = true_intervals(
        &|jd| match ctx.moment(jd).asc_sign(ctx) {
            Ok(v) => contains_i64(&wants, v),
            Err(e) => {
                ctx.fail_pred(e);
                false
            }
        },
        domain.0,
        domain.1,
        step,
    );
    match ctx.take_pred_error() {
        Some(message) => Err(EvalError::Value(message)),
        None => Ok(ivs),
    }
}

fn eval_planet_sign(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    let body = param_str(params, "body", "Jupiter");
    if !known_body(&body) {
        return Err(EvalError::Key(py_repr(&json!(body))));
    }
    let wants: Vec<i64> = values_ints(params)
        .map_err(EvalError::Type)?
        .into_iter()
        .map(|v| v - 1)
        .collect();
    let step = if body == "Moon" { STEP_MOON } else { STEP_SLOW };
    Ok(true_intervals(
        &|jd| contains_i64(&wants, ctx.moment(jd).sign(ctx, &body)),
        domain.0,
        domain.1,
        step,
    ))
}

fn eval_retro(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    let body = param_str(params, "body", "Mercury");
    if ["Rahu", "Ketu", "Sun", "Moon"].contains(&body.as_str()) {
        return Err(EvalError::Value(format!(
            "retro not applicable to {body}"
        )));
    }
    let id = match body.as_str() {
        "Mercury" => SWE_MERCURY,
        "Venus" => SWE_VENUS,
        "Mars" => SWE_MARS,
        "Jupiter" => SWE_JUPITER,
        "Saturn" => SWE_SATURN,
        _ => return Err(EvalError::Key(py_repr(&json!(body)))),
    };
    let want = param_str(params, "state", "retro");
    Ok(true_intervals(
        &|jd| match ctx.session.planet(jd, id, SWIEPH | SPEED) {
            Ok(rec) => {
                if want == "retro" {
                    rec[3] < 0.0
                } else {
                    rec[3] > 0.0
                }
            }
            Err(e) => {
                ctx.fail(e);
                false
            }
        },
        domain.0,
        domain.1,
        STEP_SLOW,
    ))
}

fn day_segment_ivs(
    ctx: &IndiaScanContext,
    domain: Interval,
    table: [usize; 7],
) -> Result<Vec<Interval>, String> {
    let mut out = Vec::new();
    let mut jd = domain.0;
    let mut guard = 0;
    while jd < domain.1 && guard < 200 {
        guard += 1;
        let (rise, set_, next_rise) = ctx.sunrise_bounds(jd + 1e-6)?;
        if set_ > rise {
            let vara = vara_of_rise(rise, &ctx.zone)?;
            let seg = (set_ - rise) / 8.0;
            let i = *table.get(vara.rem_euclid(7) as usize).unwrap_or(&0);
            let s = rise + seg * i as f64;
            let e = s + seg;
            if e > domain.0 && s < domain.1 {
                out.push((s.max(domain.0), e.min(domain.1)));
            }
        }
        jd = if next_rise > jd {
            next_rise + 1e-6
        } else {
            jd + 1.0
        };
    }
    Ok(norm_intervals(&out))
}

fn eval_day_kalam(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    let kind = param_str(params, "kind", "rahu");
    let table = match kind.as_str() {
        "rahu" => RAHU_KALAM_IDX,
        "yama" => YAMA_GANDA_IDX,
        "gulika" => GULIKA_IDX,
        _ => return Err(EvalError::Key(py_repr(&json!(kind)))),
    };
    let ivs = day_segment_ivs(ctx, domain, table).map_err(EvalError::Value)?;
    if param_str(params, "mode", "avoid") == "avoid" {
        Ok(iv_not(&ivs, domain))
    } else {
        Ok(ivs)
    }
}

fn iter_days(
    ctx: &IndiaScanContext,
    domain: Interval,
) -> Result<Vec<(f64, f64, f64, i64)>, String> {
    let mut out = Vec::new();
    let mut jd = domain.0;
    let mut guard = 0;
    while jd < domain.1 && guard < 200 {
        guard += 1;
        let (rise, set_, next_rise) = ctx.sunrise_bounds(jd + 1e-6)?;
        if set_ > rise && next_rise > set_ {
            let vara = vara_of_rise(rise, &ctx.zone)?;
            out.push((rise, set_, next_rise, vara));
        }
        jd = if next_rise > jd {
            next_rise + 1e-6
        } else {
            jd + 1.0
        };
    }
    Ok(out)
}

fn eval_muhurta_seg(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    let pick = param_str(params, "pick", "grade");
    let grades: Vec<String> = match params.get("grades") {
        Some(v) if truthy(v) => strings_from(v).map_err(EvalError::Type)?,
        _ => vec!["auspicious".to_string()],
    };
    let days = iter_days(ctx, domain).map_err(EvalError::Value)?;
    let mut out = Vec::new();
    for (rise, set_, next_rise, _vara) in days {
        let dslot = (set_ - rise) / 15.0;
        let nslot = (next_rise - set_) / 15.0;
        if pick == "abhijit" {
            let s0 = rise + dslot * 7.0;
            out.push((s0, s0 + dslot));
            continue;
        }
        for i in 0..15 {
            if let Some(nature) = muhurta_nature(true, i) {
                if contains_str(&grades, nature) {
                    let s0 = rise + dslot * i as f64;
                    out.push((s0, s0 + dslot));
                }
            }
        }
        for i in 0..15 {
            if let Some(nature) = muhurta_nature(false, i) {
                if contains_str(&grades, nature) {
                    let s0 = set_ + nslot * i as f64;
                    out.push((s0, s0 + nslot));
                }
            }
        }
    }
    let out: Vec<Interval> = out
        .into_iter()
        .map(|(a, b)| (a.max(domain.0), b.min(domain.1)))
        .filter(|(a, b)| *b > domain.0 && *a < domain.1)
        .collect();
    Ok(norm_intervals(&out))
}

fn eval_choghadia(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    let wants = match params.get("values") {
        Some(v) if truthy(v) => values_strings(params).map_err(EvalError::Type)?,
        _ => Vec::new(),
    };
    let natures = match params.get("natures") {
        Some(v) if truthy(v) => strings_from(v).map_err(EvalError::Type)?,
        _ => Vec::new(),
    };
    let days = iter_days(ctx, domain).map_err(EvalError::Value)?;
    let mut out = Vec::new();
    for (rise, set_, next_rise, vara) in days {
        let day_first = CHOGHADIA_DAY_FIRST[vara.rem_euclid(7) as usize];
        let night_first = (day_first + 5) % 7;
        let dslot = (set_ - rise) / 8.0;
        let nslot = (next_rise - set_) / 8.0;
        for i in 0..8 {
            let (key, _cn, nature, _planet) = CHOGHADIA_CYCLE[(day_first + i) % 7];
            if (!wants.is_empty() && contains_str(&wants, key))
                || (!natures.is_empty() && contains_str(&natures, nature))
            {
                let s0 = rise + dslot * i as f64;
                out.push((s0, s0 + dslot));
            }
        }
        for i in 0..8 {
            let (key, _cn, nature, _planet) = CHOGHADIA_CYCLE[(night_first + 5 * i) % 7];
            if (!wants.is_empty() && contains_str(&wants, key))
                || (!natures.is_empty() && contains_str(&natures, nature))
            {
                let s0 = set_ + nslot * i as f64;
                out.push((s0, s0 + nslot));
            }
        }
    }
    let out: Vec<Interval> = out
        .into_iter()
        .map(|(a, b)| (a.max(domain.0), b.min(domain.1)))
        .filter(|(a, b)| *b > domain.0 && *a < domain.1)
        .collect();
    Ok(norm_intervals(&out))
}

fn eval_hora_vedic(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    let wants = match params.get("values") {
        Some(v) if truthy(v) => values_strings(params).map_err(EvalError::Type)?,
        _ => Vec::new(),
    };
    let cn2en = |w: &str| -> String {
        match w {
            "日" => "Sun",
            "月" => "Moon",
            "火" => "Mars",
            "水" => "Mercury",
            "木" => "Jupiter",
            "金" => "Venus",
            "土" => "Saturn",
            other => other,
        }
        .to_string()
    };
    let want_en: Vec<String> = wants.iter().map(|w| cn2en(w)).collect();
    let days = iter_days(ctx, domain).map_err(EvalError::Value)?;
    let mut out = Vec::new();
    for (rise, set_, next_rise, vara) in days {
        let dslot = (set_ - rise) / 12.0;
        let nslot = (next_rise - set_) / 12.0;
        for i in 0..24i64 {
            let lord = hora_lord(vara, i);
            if want_en.iter().any(|k| lord.contains(k.as_str())) {
                if i < 12 {
                    let s0 = rise + dslot * i as f64;
                    out.push((s0, s0 + dslot));
                } else {
                    let s0 = set_ + nslot * (i - 12) as f64;
                    out.push((s0, s0 + nslot));
                }
            }
        }
    }
    let out: Vec<Interval> = out
        .into_iter()
        .map(|(a, b)| (a.max(domain.0), b.min(domain.1)))
        .filter(|(a, b)| *b > domain.0 && *a < domain.1)
        .collect();
    Ok(norm_intervals(&out))
}

fn panchaka_type(rem: i64) -> Option<&'static str> {
    match rem {
        1 => Some("Mrityu"),
        2 => Some("Agni"),
        4 => Some("Raja"),
        6 => Some("Chora"),
        8 => Some("Roga"),
        _ => None,
    }
}

fn panchaka_remainder(m: &IndiaMoment, ctx: &IndiaScanContext) -> Result<i64, String> {
    Ok((m.tithi(ctx) + m.vara(ctx)? + 1 + m.nak(ctx, "Moon") + m.asc_sign(ctx)? + 1) % 9)
}

/// Each Panchaka component is piecewise constant. Find its own transitions
/// before combining them, so nearby changes cannot hide a short interval.
fn value_change_points<F: Fn(f64) -> Result<i64, String>>(
    value: F, jd0: f64, jd1: f64, step: f64,
) -> Result<Vec<f64>, String> {
    let n = ((jd1 - jd0) / step).trunc().max(1.0) as usize;
    let (mut d0, mut v0) = (jd0, value(jd0)?);
    let mut points = Vec::new();
    for i in 1..n + 2 {
        let d1 = (jd0 + i as f64 * step).min(jd1);
        if d1 <= d0 { break; }
        let v1 = value(d1)?;
        if v1 != v0 {
            let (mut a, mut b) = (d0, d1);
            for _ in 0..40 {
                let mid = 0.5 * (a + b);
                if value(mid)? == v0 { a = mid; } else { b = mid; }
            }
            points.push(0.5 * (a + b));
        }
        (d0, v0) = (d1, v1);
        if d1 >= jd1 { break; }
    }
    Ok(points)
}

fn eval_panchaka(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    let wants: Vec<String> = match params.get("values") {
        Some(v) if truthy(v) => values_strings(params).map_err(EvalError::Type)?,
        _ => ["Mrityu", "Agni", "Raja", "Chora", "Roga"]
            .iter()
            .map(|s| s.to_string())
            .collect(),
    };
    let (a, b) = domain;
    let mut points = value_change_points(|jd| Ok(ctx.moment(jd).tithi(ctx)), a, b, STEP_MOON)
        .map_err(EvalError::Value)?;
    points.extend(value_change_points(|jd| Ok(ctx.moment(jd).nak(ctx, "Moon")), a, b, STEP_MOON)
        .map_err(EvalError::Value)?);
    points.extend(value_change_points(|jd| ctx.moment(jd).vara(ctx), a, b, 2.0 / 24.0)
        .map_err(EvalError::Value)?);
    points.extend(value_change_points(|jd| ctx.moment(jd).asc_sign(ctx), a, b, asc_step(ctx.lat))
        .map_err(EvalError::Value)?);
    points.retain(|p| a < *p && *p < b);
    points.sort_by(f64::total_cmp);
    points.dedup();
    let mut edges = vec![a];
    edges.extend(points);
    edges.push(b);
    let mut ivs = Vec::new();
    for edge in edges.windows(2) {
        let (s, e) = (edge[0], edge[1]);
        if e <= s { continue; }
        let rem = panchaka_remainder(&ctx.moment(0.5 * (s + e)), ctx).map_err(EvalError::Value)?;
        if panchaka_type(rem).is_some_and(|t| contains_str(&wants, t)) {
            ivs.push((s, e));
        }
    }
    let ivs = norm_intervals(&ivs);
    if param_str(params, "mode", "avoid") == "avoid" {
        Ok(iv_not(&ivs, domain))
    } else {
        Ok(ivs)
    }
}

fn eval_nak_pada(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    let body = param_str(params, "body", "Moon");
    if !known_body(&body) {
        return Err(EvalError::Key(py_repr(&json!(body))));
    }
    let wants = values_ints(params).map_err(EvalError::Type)?;
    let step = if body == "Moon" {
        STEP_MOON
    } else {
        needed_step(&body)
    };
    Ok(true_intervals(
        &|jd| {
            let lon = ctx.moment(jd).sid_lon(ctx, &body);
            let pada = segment_index(lon, NAK_SIZE / 4.0, 108) % 4 + 1;
            contains_i64(&wants, pada)
        },
        domain.0,
        domain.1,
        step,
    ))
}

fn eval_bhava_from_lagna(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    let body = param_str(params, "body", "Jupiter");
    if !known_body(&body) {
        return Err(EvalError::Key(py_repr(&json!(body))));
    }
    let group = param_str(params, "group", "");
    let mut wants = values_ints(params).map_err(EvalError::Type)?;
    match group.as_str() {
        "kendra" => wants = vec![1, 4, 7, 10],
        "trikona" => wants = vec![1, 5, 9],
        "dusthana" => wants = vec![6, 8, 12],
        _ => {}
    }
    let step = asc_step(ctx.lat);
    Ok(true_intervals(
        &|jd| {
            let m = ctx.moment(jd);
            let asc = match m.asc_sign(ctx) {
                Ok(v) => v,
                Err(e) => {
                    ctx.fail(e);
                    return false;
                }
            };
            let h = (m.sign(ctx, &body) - asc).rem_euclid(12) + 1;
            contains_i64(&wants, h)
        },
        domain.0,
        domain.1,
        step,
    ))
}

fn eval_day_night_in(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    let want = param_str(params, "value", "day");
    let days = iter_days(ctx, domain).map_err(EvalError::Value)?;
    let mut out = Vec::new();
    for (rise, set_, next_rise, _vara) in days {
        if want == "day" {
            out.push((rise, set_));
        } else {
            out.push((set_, next_rise));
        }
    }
    let out: Vec<Interval> = out
        .into_iter()
        .map(|(a, b)| (a.max(domain.0), b.min(domain.1)))
        .filter(|(a, b)| *b > domain.0 && *a < domain.1)
        .collect();
    Ok(norm_intervals(&out))
}

fn eval_tara_bala(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    if ctx.natal_moon_nak == 0 {
        return Err(EvalError::Value(
            "tara_bala requires natal.moonNak".to_string(),
        ));
    }
    let wants: Vec<i64> = match params.get("values") {
        Some(v) if truthy(v) => values_ints(params).map_err(EvalError::Type)?,
        _ => vec![2, 4, 6, 8, 9],
    };
    Ok(true_intervals(
        &|jd| {
            let t = (ctx.moment(jd).nak(ctx, "Moon") - ctx.natal_moon_nak).rem_euclid(27)
                % 9
                + 1;
            contains_i64(&wants, t)
        },
        domain.0,
        domain.1,
        STEP_MOON,
    ))
}

fn eval_chandra_bala(params: &Value, ctx: &IndiaScanContext, domain: Interval) -> Result<Vec<Interval>, EvalError> {
    if ctx.natal_moon_sign < 0 {
        return Err(EvalError::Value(
            "chandra_bala requires natal.moonSign".to_string(),
        ));
    }
    let wants: Vec<i64> = match params.get("values") {
        Some(v) if truthy(v) => values_ints(params).map_err(EvalError::Type)?,
        _ => vec![1, 3, 6, 7, 10, 11],
    };
    Ok(true_intervals(
        &|jd| {
            let pos = (ctx.moment(jd).sign(ctx, "Moon") - ctx.natal_moon_sign)
                .rem_euclid(12)
                + 1;
            contains_i64(&wants, pos)
        },
        domain.0,
        domain.1,
        STEP_MOON,
    ))
}

fn eval_leaf(
    ttype: &str,
    params: &Value,
    ctx: &IndiaScanContext,
    domain: Interval,
) -> Result<Vec<Interval>, EvalError> {
    match ttype {
        "tithi" => eval_tithi(params, ctx, domain),
        "vara" => eval_vara(params, ctx, domain),
        "nakshatra" => eval_nakshatra(params, ctx, domain),
        "yoga" => eval_yoga(params, ctx, domain),
        "karana" => eval_karana(params, ctx, domain),
        "lagna" => eval_lagna(params, ctx, domain),
        "planet_sign" => eval_planet_sign(params, ctx, domain),
        "retro" => eval_retro(params, ctx, domain),
        "day_kalam" => eval_day_kalam(params, ctx, domain),
        "muhurta_seg" => eval_muhurta_seg(params, ctx, domain),
        "choghadia" => eval_choghadia(params, ctx, domain),
        "hora_vedic" => eval_hora_vedic(params, ctx, domain),
        "panchaka" => eval_panchaka(params, ctx, domain),
        "nak_pada" => eval_nak_pada(params, ctx, domain),
        "bhava_from_lagna" => eval_bhava_from_lagna(params, ctx, domain),
        "day_night_in" => eval_day_night_in(params, ctx, domain),
        "tara_bala" => eval_tara_bala(params, ctx, domain),
        "chandra_bala" => eval_chandra_bala(params, ctx, domain),
        _ => Err(EvalError::Key(py_repr(&json!(ttype)))),
    }
}

// ── condition registry / tree validation ─────────────────────────────────

fn required_params(ttype: &str) -> Option<&'static [&'static str]> {
    match ttype {
        "tithi" | "vara" | "nakshatra" | "yoga" | "karana" | "lagna" => Some(&["values"]),
        "planet_sign" => Some(&["body", "values"]),
        "retro" => Some(&["body"]),
        "day_kalam" | "muhurta_seg" | "choghadia" | "panchaka" | "day_night_in"
        | "tara_bala" | "chandra_bala" => Some(&[]),
        "hora_vedic" | "nak_pada" => Some(&["values"]),
        "bhava_from_lagna" => Some(&["body"]),
        _ => None,
    }
}

fn params_or_empty(node: &Value) -> &Value {
    match node.get("params") {
        // Python `node.get('params') or {}` treats null/empty containers as {}.
        Some(v) if truthy(v) => v,
        _ => &Value::Null,
    }
}

fn validate_tree(node: &Value) -> Result<(), String> {
    let obj = match node.as_object() {
        Some(obj) => obj,
        None => return Err("condition node must be an object".to_string()),
    };
    let ttype = obj.get("type").and_then(Value::as_str).unwrap_or("");
    if GROUP_TYPES.contains(&ttype) {
        let subs = node
            .get("conditions")
            .and_then(Value::as_array)
            .filter(|a| !a.is_empty())
            .ok_or_else(|| format!("group {} needs non-empty conditions", py_repr(&json!(ttype))))?;
        if ttype == "not" && subs.len() != 1 {
            return Err("not group takes exactly one child".to_string());
        }
        for sub in subs {
            validate_tree(sub)?;
        }
        return Ok(());
    }
    let required = match required_params(ttype) {
        Some(req) => req,
        None => {
            return Err(format!(
                "unknown condition type: {}",
                py_repr(&json!(ttype))
            ))
        }
    };
    let params = params_or_empty(node);
    for key in required {
        if params.get(*key).is_none() {
            return Err(format!(
                "condition {} missing param {}",
                py_repr(&json!(ttype)),
                py_repr(&json!(key))
            ));
        }
    }
    Ok(())
}

fn tree_has_types(node: &Value, kinds: &[&str]) -> bool {
    let obj = match node.as_object() {
        Some(o) => o,
        None => return false,
    };
    let ttype = obj.get("type").and_then(Value::as_str).unwrap_or("");
    if GROUP_TYPES.contains(&ttype) {
        return node
            .get("conditions")
            .and_then(Value::as_array)
            .map(|subs| subs.iter().any(|c| tree_has_types(c, kinds)))
            .unwrap_or(false);
    }
    kinds.contains(&ttype)
}

fn eval_node(
    node: &Value,
    ctx: &IndiaScanContext,
    domain: Interval,
) -> Result<Vec<Interval>, EvalError> {
    let ttype = node.get("type").and_then(Value::as_str).unwrap_or("");
    if GROUP_TYPES.contains(&ttype) {
        let empty = Vec::new();
        let subs = node
            .get("conditions")
            .and_then(Value::as_array)
            .unwrap_or(&empty);
        match ttype {
            "all" => {
                let mut acc: Option<Vec<Interval>> = None;
                for child in subs {
                    let ivs = eval_node(child, ctx, domain)?;
                    acc = Some(match acc {
                        Some(prev) => iv_and(&prev, &ivs),
                        None => ivs,
                    });
                    if acc.as_ref().is_some_and(Vec::is_empty) {
                        return Ok(Vec::new());
                    }
                }
                Ok(acc.unwrap_or_default())
            }
            "any" => {
                let mut acc = Vec::new();
                for child in subs {
                    acc = iv_or(&acc, &eval_node(child, ctx, domain)?);
                }
                Ok(acc)
            }
            "not" => {
                if subs.is_empty() {
                    return Err(EvalError::Key("list index out of range".to_string()));
                }
                Ok(iv_not(&eval_node(&subs[0], ctx, domain)?, domain))
            }
            _ => {
                let mut sets = Vec::new();
                for child in subs {
                    sets.push(eval_node(child, ctx, domain)?);
                }
                Ok(iv_xor(&sets, domain))
            }
        }
    } else {
        eval_leaf(ttype, params_or_empty(node), ctx, domain)
    }
}

// ── geo validation (source websrv/_guards.validate_geo) ──────────────────

fn coordinate_to_float(value: &Value) -> Result<f64, String> {
    match value {
        Value::Bool(b) => Ok(if *b { 1.0 } else { 0.0 }),
        Value::Number(n) => n.as_f64().ok_or_else(|| "invalid coordinate".to_string()),
        Value::String(text) => {
            let stripped = text.trim();
            if is_plain_decimal(stripped) {
                return stripped
                    .parse::<f64>()
                    .map_err(|_| "invalid coordinate".to_string());
            }
            if let Some((number, dir)) = decimal_with_direction(stripped) {
                let sign = match dir {
                    'S' | 'W' => -1.0,
                    _ => 1.0,
                };
                return number
                    .parse::<f64>()
                    .map(|v| sign * v)
                    .map_err(|_| "invalid coordinate".to_string());
            }
            let upper = text.to_uppercase();
            let dir = ['N', 'S', 'E', 'W']
                .into_iter()
                .find(|c| upper.contains(*c));
            let (sign, prepared) = match dir {
                Some(c) => {
                    let sign = if c == 'S' || c == 'W' { "-" } else { "+" };
                    (sign, upper.replace(c, ":"))
                }
                None => {
                    let sign = if upper.starts_with('-') { "-" } else { "+" };
                    (sign, upper.clone())
                }
            };
            let segments: Vec<&str> = prepared.split(':').collect();
            let mut values = Vec::new();
            for segment in &segments {
                let v = segment
                    .trim()
                    .trim_start_matches(['+', '-'])
                    .parse::<i64>()
                    .map_err(|_| "invalid coordinate".to_string())?;
                values.push(v.unsigned_abs() as f64);
            }
            let mut total = 0.0;
            // angle.strSlist keeps exactly four slots: sign + d + m + s.
            for (i, v) in values.iter().take(3).enumerate() {
                total += v / 60f64.powi(i as i32);
            }
            Ok(if sign == "-" { -total } else { total })
        }
        Value::Array(items) => {
            // angle.slistFloat: first element is the sign, rest are d/m/s.
            let negative = matches!(items.first(), Some(Value::String(s)) if s == "-");
            let mut total = 0.0;
            for (i, item) in items.iter().skip(1).enumerate() {
                total += py_float(item)? / 60f64.powi(i as i32);
            }
            Ok(if negative { -total } else { total })
        }
        _ => Err("invalid coordinate".to_string()),
    }
}

fn is_plain_decimal(text: &str) -> bool {
    let bytes: Vec<char> = text.chars().collect();
    if bytes.is_empty() {
        return false;
    }
    let mut i = 0;
    if bytes[0] == '+' || bytes[0] == '-' {
        i = 1;
    }
    let mut digits = 0;
    while i < bytes.len() && bytes[i].is_ascii_digit() {
        i += 1;
        digits += 1;
    }
    if digits == 0 {
        return false;
    }
    if i < bytes.len() && bytes[i] == '.' {
        i += 1;
        let mut frac = 0;
        while i < bytes.len() && bytes[i].is_ascii_digit() {
            i += 1;
            frac += 1;
        }
        if frac == 0 {
            return false;
        }
    }
    i == bytes.len()
}

fn decimal_with_direction(text: &str) -> Option<(String, char)> {
    let chars: Vec<char> = text.chars().collect();
    if chars.len() < 2 {
        return None;
    }
    let dir = chars[chars.len() - 1].to_ascii_uppercase();
    if !['N', 'S', 'E', 'W'].contains(&dir) {
        return None;
    }
    let number: String = chars[..chars.len() - 1].iter().collect();
    if !is_unsigned_decimal(&number) {
        return None;
    }
    Some((number, dir))
}

fn is_unsigned_decimal(text: &str) -> bool {
    let bytes: Vec<char> = text.chars().collect();
    let mut i = 0;
    let mut digits = 0;
    while i < bytes.len() && bytes[i].is_ascii_digit() {
        i += 1;
        digits += 1;
    }
    if digits == 0 {
        return false;
    }
    if i < bytes.len() && bytes[i] == '.' {
        i += 1;
        let mut frac = 0;
        while i < bytes.len() && bytes[i].is_ascii_digit() {
            i += 1;
            frac += 1;
        }
        if frac == 0 {
            return false;
        }
    }
    i == bytes.len()
}

fn validate_geo(data: &Value) -> Option<Value> {
    for (key, lo, hi) in [("gpsLat", -90.0, 90.0), ("gpsLon", -180.0, 180.0)] {
        if let Some(v) = data.get(key) {
            if v.is_null() {
                continue;
            }
            if let Ok(number) = py_float(v) {
                if number < lo || number > hi {
                    return Some(json!({
                        "err": "invalid_coordinates",
                        "detail": format!("{} must be within [{}, {}], got {}", key, lo as i64, hi as i64, py_float_display(number))
                    }));
                }
            }
        }
    }
    for (key, lo, hi) in [("lat", -90.0, 90.0), ("lon", -180.0, 180.0)] {
        let raw = match data.get(key) {
            None | Some(Value::Null) => continue,
            Some(Value::String(s)) if s.is_empty() => continue,
            Some(v) => v,
        };
        let value = match coordinate_to_float(raw) {
            Ok(v) => v,
            Err(_) => {
                return Some(json!({
                    "err": "invalid_coordinates",
                    "detail": format!("{} is not a parsable coordinate: {}", key, py_repr(raw))
                }))
            }
        };
        if value < lo || value > hi {
            return Some(json!({
                "err": "invalid_coordinates",
                "detail": format!("{} must be within [{}, {}], got {}", key, py_float_display(lo), py_float_display(hi), py_float_display(value))
            }));
        }
    }
    None
}

// ── public API ────────────────────────────────────────────────────────────

/// Condition registry payload, matching
/// `india_election_scan.CONDITION_TYPES` / `GROUP_TYPES`.
pub fn conditiontypes() -> Value {
    json!({
        "types": CONDITION_TYPE_NAMES,
        "groups": GROUP_TYPES,
    })
}

/// Thin-shell variant of `conditiontypes`: `{ResultCode, Result}` as returned
/// by `webindiaelectionscansrv.py`.
pub fn conditiontypes_envelope() -> Value {
    json!({"ResultCode": 0, "Result": conditiontypes()})
}

fn envelope(result: Value) -> Value {
    let code = if result.get("err").is_some() { -1 } else { 0 };
    json!({"ResultCode": code, "Result": result})
}

/// Thin-shell variant of `scan`: adds the Windows endpoint's
/// `{ResultCode, Result}` wrapper and the `ping` smoke-probe short circuit.
pub fn scan_envelope(data: &Value) -> Value {
    if data.get("ping").is_some_and(truthy) {
        return json!({"ResultCode": 0, "Result": "ok"});
    }
    envelope(scan(data))
}

/// Thin-shell variant of `explain_at`, same `{ResultCode, Result}` contract.
pub fn explain_at_envelope(data: &Value) -> Value {
    envelope(explain_at(data))
}

fn ad_value(data: &Value) -> Result<i64, String> {
    match data.get("ad") {
        Some(v) if truthy(v) => py_int(v),
        _ => Ok(1),
    }
}

fn py_minute(datetime: &str) -> String {
    datetime
        .rsplit_once(':')
        .map(|(head, _)| head.to_string())
        .unwrap_or_else(|| datetime.to_string())
}

fn invalid(err: &str, detail: String) -> Value {
    json!({"err": err, "detail": detail})
}

/// `india_election_scan.scan` port. Returns the original JSON document or an
/// `{err: ...}` object. Never fabricates a partial result.
pub fn scan(data: &Value) -> Value {
    if let Some(geo) = validate_geo(data) {
        return geo;
    }
    let zone = match data.get("zone") {
        None => "+08:00".to_string(),
        Some(Value::Null) => String::new(),
        Some(v) => py_str(v),
    };
    let ad = match ad_value(data) {
        Ok(ad) => ad,
        Err(detail) => return invalid("internal", detail),
    };
    let start_date = match data.get("startDate") {
        Some(v) => py_str(v),
        None => return invalid("invalid_range", "'startDate'".to_string()),
    };
    let end_date = match data.get("endDate") {
        Some(v) => py_str(v),
        None => return invalid("invalid_range", "'endDate'".to_string()),
    };
    let time_or = |key: &str, default: &str| -> String {
        match data.get(key) {
            Some(v) if truthy(v) => py_str(v),
            _ => default.to_string(),
        }
    };
    let start_time = time_or("startTime", "00:00:00");
    let end_time = time_or("endTime", "23:59:59");
    let jd0 = match jd_from(&start_date, &start_time, &zone, ad) {
        Ok(v) => v,
        Err(detail) => return invalid("invalid_range", detail),
    };
    let jd1 = match jd_from(&end_date, &end_time, &zone, ad) {
        Ok(v) => v,
        Err(detail) => return invalid("invalid_range", detail),
    };
    if jd1 <= jd0 {
        return invalid("invalid_range", "end must be after start".to_string());
    }
    if jd1 - jd0 > MAX_SPAN_DAYS {
        return invalid(
            "span_too_large",
            format!(
                "span {:.1}d exceeds {}d; split the request",
                jd1 - jd0,
                py_float_display(MAX_SPAN_DAYS)
            ),
        );
    }
    let tree = data.get("conditions").unwrap_or(&Value::Null);
    if let Err(detail) = validate_tree(tree) {
        return invalid("invalid_conditions", detail);
    }
    let ctx = match IndiaScanContext::new(data) {
        Ok(c) => c,
        Err(ContextError::Invalid(detail)) => return invalid("invalid_conditions", detail),
        Err(ContextError::Internal(detail)) => return invalid("internal", detail),
    };
    if ad == -1 && tree_has_types(tree, &["vara", "day_kalam"]) {
        return invalid(
            "invalid_conditions",
            "vara/day_kalam depend on Gregorian sunrise dates; BC era not supported".to_string(),
        );
    }
    let mut ivs = match eval_node(tree, &ctx, (jd0, jd1)) {
        Ok(v) => v,
        Err(err) => {
            return invalid("invalid_conditions", err.detail());
        }
    };
    if let Some(detail) = ctx.error.borrow().clone() {
        return invalid("internal", detail);
    }
    ivs = norm_intervals(&ivs);
    let truncated = ivs.len() > MAX_INTERVALS;
    if truncated {
        ivs.truncate(MAX_INTERVALS);
    }
    let off = match zone_days(&zone) {
        Ok(v) => v,
        Err(detail) => return invalid("internal", detail),
    };
    let mut out = Vec::new();
    for (s, e) in ivs {
        let ceil_min = |x: f64| ((x + off) * 1440.0 - 1e-6).ceil() / 1440.0 - off;
        let s2 = ceil_min(s);
        let mut e2 = ceil_min(e);
        let clamp =
            ((jd1 + off) * 1440.0 + 1e-6).floor() / 1440.0 - off;
        e2 = e2.min(clamp);
        if e2 - s2 < 0.5 / 1440.0 {
            continue;
        }
        let rec_s = match date_time_from_jd(s2, &zone) {
            Ok(v) => v,
            Err(detail) => return invalid("internal", detail),
        };
        let rec_e = match date_time_from_jd(e2, &zone) {
            Ok(v) => v,
            Err(detail) => return invalid("internal", detail),
        };
        let eps: f64 = (90.0_f64 / 86400.0).min(((e - s2).max(0.0)) / 4.0);
        let rec_p = match date_time_from_jd(s2 + eps, &zone) {
            Ok(v) => v,
            Err(detail) => return invalid("internal", detail),
        };
        out.push(json!({
            "start": py_minute(&rec_s.datetime),
            "end": py_minute(&rec_e.datetime),
            "pick": py_minute(&rec_p.datetime),
        }));
    }
    json!({
        "intervals": out,
        "truncated": truncated,
        "stats": {
            "evalPoints": ctx.eval_points.get(),
            "ayanamsa": ctx.ayan_key,
        }
    })
}

fn explain_time_jd(data: &Value, zone: &str, ad: i64) -> Result<f64, String> {
    let t = match data.get("t") {
        Some(v) if truthy(v) => py_str(v),
        _ => String::new(),
    };
    let parts: Vec<&str> = t.split(' ').collect();
    if parts.len() < 2 {
        return Err("not enough values to unpack (expected 2, got 1)".to_string());
    }
    if parts.len() > 2 {
        return Err("too many values to unpack (expected 2)".to_string());
    }
    let d_part = parts[0];
    let t_part = parts[1];
    let time_text = if t_part.chars().count() == 5 {
        format!("{t_part}:00")
    } else {
        t_part.to_string()
    };
    jd_from(d_part, &time_text, zone, ad)
}

fn node_explain(
    node: &Value,
    ctx: &IndiaScanContext,
    jd: f64,
) -> Result<Value, String> {
    let ttype = node.get("type").and_then(Value::as_str).unwrap_or("");
    if GROUP_TYPES.contains(&ttype) {
        let empty = Vec::new();
        let subs = node
            .get("conditions")
            .and_then(Value::as_array)
            .unwrap_or(&empty);
        let mut children = Vec::new();
        for child in subs {
            children.push(node_explain(child, ctx, jd)?);
        }
        let passes: Vec<bool> = children
            .iter()
            .map(|c| c.get("pass").and_then(Value::as_bool).unwrap_or(false))
            .collect();
        let ok = match ttype {
            "any" => passes.iter().any(|p| *p),
            "not" => !passes.iter().all(|p| *p),
            "xor" => passes.iter().filter(|p| **p).count() % 2 == 1,
            _ => passes.iter().all(|p| *p),
        };
        return Ok(json!({
            "kind": "group",
            "op": ttype,
            "pass": ok,
            "children": children,
        }));
    }

    let eps = 30.0 / 86400.0;
    let params = params_or_empty(node);
    let ivs = match eval_leaf(ttype, params, ctx, (jd - eps, jd + eps)) {
        Ok(v) => v,
        Err(EvalError::Value(message)) => {
            return Ok(json!({
                "kind": "leaf",
                "type": ttype,
                "pass": false,
                "actual": message,
            }))
        }
        Err(other) => return Err(other.detail()),
    };
    let ok = ivs.iter().any(|(s, e)| *s <= jd && jd <= *e);
    let m = ctx.moment(jd);
    let vara_txt = match m.vara(ctx) {
        Ok(v) => v.to_string(),
        Err(_) => "—".to_string(),
    };
    let asc = m.asc_sign(ctx)?;
    let mut actual = format!(
        "tithi{}·vara{}·月宿{}·yoga{}·lagna{}",
        m.tithi(ctx),
        vara_txt,
        m.nak(ctx, "Moon"),
        m.yoga(ctx),
        asc + 1
    );
    match ttype {
        "nak_pada" => {
            let body = param_str(params, "body", "Moon");
            let lon = m.sid_lon(ctx, &body);
            let pada = segment_index(lon, NAK_SIZE / 4.0, 108) % 4 + 1;
            actual.push_str(&format!("·{body}宿足{pada}"));
        }
        "bhava_from_lagna" => {
            let body = param_str(params, "body", "Jupiter");
            let h = (m.sign(ctx, &body) - m.asc_sign(ctx)?).rem_euclid(12) + 1;
            actual.push_str(&format!("·{body}落第{h}宫"));
        }
        "panchaka" => {
            let rem = panchaka_remainder(&m, ctx)?;
            actual.push_str(&format!(
                "·panchaka余{rem}({})",
                panchaka_type(rem).unwrap_or("无忌")
            ));
        }
        _ => {}
    }
    Ok(json!({
        "kind": "leaf",
        "type": ttype,
        "pass": ok,
        "actual": actual,
    }))
}

/// `india_election_scan.explain_at` port (single-moment leaf explanation).
pub fn explain_at(data: &Value) -> Value {
    let zone = match data.get("zone") {
        None => "+08:00".to_string(),
        Some(Value::Null) => String::new(),
        Some(v) => py_str(v),
    };
    let ad = match ad_value(data) {
        Ok(ad) => ad,
        Err(detail) => return invalid("internal", detail),
    };
    let jd = match explain_time_jd(data, &zone, ad) {
        Ok(v) => v,
        Err(detail) => return invalid("invalid_time", detail),
    };
    let tree = data.get("conditions").unwrap_or(&Value::Null);
    if let Err(detail) = validate_tree(tree) {
        return invalid("invalid_conditions", detail);
    }
    let ctx = match IndiaScanContext::new(data) {
        Ok(c) => c,
        Err(ContextError::Invalid(detail)) => return invalid("invalid_conditions", detail),
        Err(ContextError::Internal(detail)) => return invalid("internal", detail),
    };
    if ad == -1 && tree_has_types(tree, &["vara", "day_kalam"]) {
        return invalid(
            "invalid_conditions",
            "vara/day_kalam depend on Gregorian sunrise dates; BC era not supported".to_string(),
        );
    }
    match node_explain(tree, &ctx, jd) {
        Ok(node) => {
            if let Some(detail) = ctx.error.borrow().clone() {
                return invalid("internal", detail);
            }
            json!({"tree": node})
        }
        Err(detail) => invalid("internal", detail),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn oracle() -> Value {
        let mut gold: Value = serde_json::from_str(include_str!(
            "../test-data/india-election-scan-oracle.json"
        ))
        .expect("india election scan oracle");
        // The original bytes and all 117 inputs remain intact. Only these
        // reviewed source changes use the independently captured final HTTP
        // result; no expected value is calculated by the candidate engine.
        use std::io::Read;
        use sha2::{Digest, Sha256};
        let bytes = include_bytes!("../../horosa-contract/test-data/technique-http-python-scans-final.json.gz");
        assert_eq!(format!("{:x}", Sha256::digest(bytes)),
            "8a74fee285afb0fbd1102bfea5514d9804e86531d2ca4f61c46bd9170a844159");
        let mut text = String::new();
        flate2::read::GzDecoder::new(&bytes[..]).read_to_string(&mut text).unwrap();
        let capture: Value = serde_json::from_str(&text).unwrap();
        for flag in ["complete", "sourceUnchanged", "runtimeUnchanged", "inputsUnchanged"] {
            assert_eq!(capture["meta"][flag], true, "reference recording {flag}");
        }
        assert_eq!(capture["meta"]["faults"], 0);
        for (method, names) in [
            ("scan", &[
                "nakshatra_Moon_4", "choghadia_values_amrit", "choghadia_natures_good",
                "choghadia_natures_bad", "panchaka_avoid", "panchaka_free", "panchaka_mrityu",
                "tara_janma", "ayan_lahiri", "bc_planet_sign_ok", "scan_ayan_alias_stats",
                "scan_bc_panchaka", "scan_bc_nakshatra_ok",
            ][..]),
            ("explain", &["leaf_panchaka", "explain_bc_planet_sign"][..]),
        ] {
            for name in names {
                let id = format!("indiaelectionscan-{method}/{name}");
                let observed = capture["cases"].as_array().unwrap().iter()
                    .find(|case| case["id"] == id).expect("reviewed final HTTP observation");
                let case = gold[method]["cases"].as_array_mut().unwrap().iter_mut()
                    .find(|case| case["name"] == *name).expect("retained original case");
                let request: Value = serde_json::from_str(observed["requestText"].as_str().unwrap()).unwrap();
                assert_eq!(case["request"], request, "source input changed: {id}");
                let response: Value = serde_json::from_str(observed["decodedText"].as_str().unwrap()).unwrap();
                case["expected"] = response["Result"].clone();
            }
        }
        gold
    }

    fn assert_close(actual: f64, expected: f64, tol: f64, what: &str) {
        assert!(
            (actual - expected).abs() <= tol,
            "{what}: got {actual}, expected {expected}"
        );
    }

    #[test]
    fn condition_registry_matches_original() {
        let gold = oracle();
        let expected = &gold["conditiontypes"];
        assert_eq!(&conditiontypes()["types"], &expected["types"]);
        assert_eq!(&conditiontypes()["groups"], &expected["groups"]);
        assert_eq!(CONDITION_TYPE_NAMES.len(), 18);
    }

    #[test]
    fn moment_anchors_match_original_engine() {
        let gold = oracle();
        let cases = gold["anchors"].as_array().unwrap();
        assert!(cases.len() >= 9);
        for case in cases {
            let name = case["name"].as_str().unwrap();
            let data = &case["request"];
            let expected = &case["expected"];
            let jd = jd_from(
                case["date"].as_str().unwrap(),
                case["time"].as_str().unwrap(),
                data.get("zone").and_then(Value::as_str).unwrap_or("+08:00"),
                case["ad"].as_i64().unwrap_or(1),
            )
            .unwrap_or_else(|e| panic!("{name}: jd_from {e}"));
            assert_close(jd, case["jd"].as_f64().unwrap(), 1e-9, name);
            let ctx = IndiaScanContext::new(data).unwrap_or_else(|_| panic!("{name}: context"));
            let m = ctx.moment(jd);
            assert_close(
                ctx.ayan(jd),
                expected["ayan"].as_f64().unwrap(),
                1e-9,
                &format!("{name}: ayan"),
            );
            let (rise, set_, next_rise) = ctx.sunrise_bounds(jd).unwrap();
            assert_close(rise, expected["sunrise"].as_f64().unwrap(), 1e-8, name);
            assert_close(set_, expected["sunset"].as_f64().unwrap(), 1e-8, name);
            assert_close(
                next_rise,
                expected["nextSunrise"].as_f64().unwrap(),
                1e-8,
                name,
            );
            assert_eq!(m.tithi(&ctx), expected["tithi"].as_i64().unwrap(), "{name}: tithi");
            assert_eq!(m.vara(&ctx).unwrap(), expected["vara"].as_i64().unwrap(), "{name}: vara");
            assert_eq!(m.yoga(&ctx), expected["yoga"].as_i64().unwrap(), "{name}: yoga");
            assert_eq!(
                m.karana(&ctx),
                expected["karana"].as_str().unwrap(),
                "{name}: karana"
            );
            assert_eq!(
                m.asc_sign(&ctx).unwrap(),
                expected["ascSign0"].as_i64().unwrap(),
                "{name}: asc"
            );
            let bodies = expected["bodies"].as_object().unwrap();
            for (body, values) in bodies {
                assert_close(
                    m.sid_lon(&ctx, body),
                    values["sid"].as_f64().unwrap(),
                    1e-9,
                    &format!("{name}: {body} sid"),
                );
                assert_eq!(
                    m.nak(&ctx, body),
                    values["nak"].as_i64().unwrap(),
                    "{name}: {body} nak"
                );
                assert_eq!(
                    m.sign(&ctx, body),
                    values["sign"].as_i64().unwrap(),
                    "{name}: {body} sign"
                );
            }
        }
    }

    #[test]
    fn scan_matches_original_source_oracle() {
        let gold = oracle();
        let cases = gold["scan"]["cases"].as_array().unwrap();
        assert_eq!(cases.len(), gold["scan"]["caseCount"].as_u64().unwrap() as usize);
        for case in cases {
            let name = case["name"].as_str().unwrap();
            let actual = scan(&case["request"]);
            assert_eq!(
                actual, case["expected"],
                "scan case {name} diverged from original source"
            );
        }
    }

    #[test]
    fn explain_matches_original_source_oracle() {
        let gold = oracle();
        let cases = gold["explain"]["cases"].as_array().unwrap();
        assert_eq!(
            cases.len(),
            gold["explain"]["caseCount"].as_u64().unwrap() as usize
        );
        for case in cases {
            let name = case["name"].as_str().unwrap();
            let actual = explain_at(&case["request"]);
            assert_eq!(
                actual, case["expected"],
                "explain case {name} diverged from original source"
            );
        }
    }

    #[test]
    fn anchor_panchanga_and_sunrise_boundary_documented_values() {
        // Source test_india_election_scan.py anchors (independent of the JSON oracle).
        let geo = json!({"gpsLat": 39.9, "gpsLon": 116.46, "zone": "+08:00"});
        let ctx = IndiaScanContext::new(&geo).unwrap();
        let jd = jd_from("2026-01-01", "12:30:00", "+08:00", 1).unwrap();
        let m = ctx.moment(jd);
        assert_eq!(m.tithi(&ctx), 13);
        assert_eq!(m.vara(&ctx).unwrap(), 4);
        assert_eq!(m.nak(&ctx, "Moon"), 4);
        assert_eq!(m.yoga(&ctx), 23);
        drop(ctx);
        let rahu = scan(&json!({
            "gpsLat": 39.9, "gpsLon": 116.46, "zone": "+08:00",
            "startDate": "2026-01-01", "endDate": "2026-01-01",
            "conditions": {"type": "day_kalam", "params": {"kind": "rahu", "mode": "in"}}
        }));
        let start = rahu["intervals"][0]["start"].as_str().unwrap();
        let end = rahu["intervals"][0]["end"].as_str().unwrap();
        assert!(start.starts_with("2026-01-01 13:"), "{start}");
        assert!(end.starts_with("2026-01-01 14:"), "{end}");
    }

    #[test]
    fn endpoint_envelopes_follow_thin_shell_contract() {
        assert_eq!(
            scan_envelope(&json!({"ping": true})),
            json!({"ResultCode": 0, "Result": "ok"})
        );
        let ok = scan_envelope(&json!({
            "gpsLat": 39.9, "gpsLon": 116.46, "zone": "+08:00",
            "startDate": "2026-01-01", "endDate": "2026-01-01",
            "conditions": {"type": "tithi", "params": {"values": [13]}}
        }));
        assert_eq!(ok["ResultCode"], 0);
        assert!(ok["Result"].get("intervals").is_some(), "{ok}");
        let bad = scan_envelope(&json!({
            "gpsLat": 39.9, "gpsLon": 116.46,
            "conditions": {"type": "tithi", "params": {"values": [13]}}
        }));
        assert_eq!(bad["ResultCode"], -1);
        assert_eq!(bad["Result"]["err"], "invalid_range");
        assert_eq!(conditiontypes_envelope()["ResultCode"], 0);
        let explain_ok = explain_at_envelope(&json!({
            "gpsLat": 39.9, "gpsLon": 116.46, "zone": "+08:00",
            "t": "2026-01-01 12:30",
            "conditions": {"type": "tithi", "params": {"values": [13]}}
        }));
        assert_eq!(explain_ok["ResultCode"], 0);
        assert_eq!(explain_ok["Result"]["tree"]["pass"], true);
        let explain_bad = explain_at_envelope(&json!({
            "gpsLat": 39.9, "gpsLon": 116.46,
            "t": "not-a-time",
            "conditions": {"type": "tithi", "params": {"values": [13]}}
        }));
        assert_eq!(explain_bad["ResultCode"], -1);
        assert_eq!(explain_bad["Result"]["err"], "invalid_time");
    }

    #[test]
    fn minute_grid_rows_are_true_for_every_minute() {
        // Source test_tithi_scan_pointwise: every displayed minute is really true.
        let geo = json!({"gpsLat": 39.9, "gpsLon": 116.46, "zone": "+08:00"});
        let r = scan(&json!({
            "gpsLat": 39.9, "gpsLon": 116.46, "zone": "+08:00",
            "startDate": "2026-01-01", "endDate": "2026-01-01",
            "conditions": {"type": "tithi", "params": {"values": [13]}}
        }));
        assert!(r.get("err").is_none(), "{r}");
        // Created only after scan(): the session mutex is not re-entrant.
        let ctx = IndiaScanContext::new(&geo).unwrap();
        let jd0 = jd_from("2026-01-01", "00:00:00", "+08:00", 1).unwrap();
        let rows: Vec<(String, String)> = r["intervals"]
            .as_array()
            .unwrap()
            .iter()
            .map(|iv| {
                (
                    iv["start"].as_str().unwrap().to_string(),
                    iv["end"].as_str().unwrap().to_string(),
                )
            })
            .collect();
        let mut mismatches = 0;
        for k in 0..48 {
            let jd = jd0 + k as f64 * (30.0 / 1440.0);
            let truth = ctx.moment(jd).tithi(&ctx) == 13;
            let text = py_minute(&date_time_from_jd(jd, "+08:00").unwrap().datetime);
            let inside = rows.iter().any(|(s, e)| *s <= text && text <= *e);
            if truth != inside {
                mismatches += 1;
            }
        }
        assert_eq!(mismatches, 0);
    }
}
