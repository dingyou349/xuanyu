//! 原版 Windows ACG 线引擎移植 —— `astropy/astrostudy/acg/ACGraph.py`
//! (sha256 `68b31365f50a5649bc051e63b4a74f4e17da990c633bfb43f30840d1043eec96`, 1499 行)。
//!
//! 逐函数对照移植：`hsys_code` / `norm360` / `norm180` / `findMundaneEvent` / `ACGraph` 的全部方法
//! （`_obliquity` `_gmst` `_radec` `_minorKepler` `_j2000Lon` `_objPos(_Raw)` `createChart` `_mcLon` `_icLon`
//! `_ascDescLines` `_hLine` `_geoLines` `_localSpace` `_lsRhumb` `_aspectMeridian` `_aspectLines`
//! `_eastWestLines` `_antisciaLines` `_cuspLines` `_lotObj` `_lotsLines` `_customLot` `_midpointLines`
//! `_lsAzAlt` `_vibrationLines` `_geodeticLines` `_vertexLines` `_eventLST` `_fixedVarLats` `_varVarLats`
//! `_parans` `_crossings` `_relCrossings` `_crossParans` `_starRaDec` `_starLines` `_starParans`
//! `_ccgJd` `_ccgLines` `pointReport` 与 `compute` 输出装配）。
//!
//! 数值全部真算：线几何、升落曲线、交映、中点均为解析/迭代计算；没有查表、没有按例常量、没有近似顶替。
//! 依赖 Swiss Ephemeris 2.10.03（复用 `ephemeris` 的会话与既有 FFI；本模块新增的 FFI 仅做声明，
//! 既有函数一律不动）。口径默认与钳制逐项照抄原版（mundo/zodiac、great/rhumb、geodetic 三派、
//! cuspLines、coord geo/helio/topo、posType、horizon、draconic/harmonic、vibration、midpointMode、
//! nodeType/lilithType、asteroids、ayanamsa、stars、ccg、relMode）。
//!
//! Python 语义保真点：
//!   * `x % 360` 为**地板取模**（CPython float_rem），非 Rust 的 `%`（截断余数）→ `py_mod`；
//!   * `round(x, n)` 为**十进制半数取偶**（CPython float_round = dtoa mode3 + strtod）→ `py_round`；
//!   * 浮点字面量格式化按 CPython `repr`（json.dumps 用 repr）→ `py_float_repr`（曲线 sha 依赖它）；
//!   * `math.radians/degrees` 用同一常量 `pi/180`、`180/pi` 逐步运算，浮点加法次序与 Python `sum` 一致。

use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::ffi::CString;
use std::os::raw::{c_char, c_double, c_int};

use xuanyu_ephe as ephemeris;
use xuanyu_ephe::{EphemerisSession, SiderealMode};

/// 被移植原版引擎的源文件 sha256（`astropy/astrostudy/acg/ACGraph.py`）——金标 meta 必须与之一致。
pub const ACG_ENGINE_SOURCE_SHA256: &str =
    "68b31365f50a5649bc051e63b4a74f4e17da990c633bfb43f30840d1043eec96";

#[cfg(test)]
#[path = "acg_eclipse_v314_tests.rs"]
mod eclipse_v314_tests;

// ── Swiss Ephemeris 常量（与 pyswisseph / swephexp.h 同值） ─────────────────────────
const FLG_SWIEPH: i32 = 2;
const FLG_HELCTR: i32 = 8;
const FLG_TRUEPOS: i32 = 16;
const FLG_J2000: i32 = 32;
const FLG_NONUT: i32 = 64;
const FLG_SPEED: i32 = 256;
const FLG_XYZ: i32 = 4096;
const FLG_TOPOCTR: i32 = 32 * 1024;
const ECL_NUT: i32 = -1;
const SUN: i32 = 0;
const TRUE_NODE: i32 = 11;
const MEAN_APOG: i32 = 12;
const OSCU_APOG: i32 = 13;
const INTP_APOG: i32 = 21;
const AST_OFFSET: i32 = 10000;
const CERES: i32 = 17;
const PALLAS: i32 = 18;
const JUNO: i32 = 19;
const VESTA: i32 = 20;

// 本模块新增的 FFI 声明（既有 `ephemeris.rs` 函数一律不改、不重复定义）。
extern "C" {
    fn swe_fixstar2_ut(
        star: *mut c_char,
        jd: c_double,
        flags: c_int,
        result: *mut c_double,
        error: *mut c_char,
    ) -> c_int;
    /// 原版 `swisseph.solcross`（pyswisseph）→ `swe_solcross`（**ET 口径**，非 _ut 变体）。
    fn swe_solcross(x2cross: c_double, jd_et: c_double, flag: c_int, serr: *mut c_char) -> c_double;
    fn swe_sol_eclipse_when_glob(
        jd_start: c_double,
        flags: c_int,
        eclipse_type: c_int,
        tret: *mut c_double,
        backwards: c_int,
        err: *mut c_char,
    ) -> c_int;
    fn swe_lun_eclipse_when(
        jd_start: c_double,
        flags: c_int,
        eclipse_type: c_int,
        tret: *mut c_double,
        backwards: c_int,
        err: *mut c_char,
    ) -> c_int;
}

// ── 原版模块常量（ACGraph.py 24-142 行） ───────────────────────────────────────────
const ACG_LIST_OBJECTS: [&str; 15] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
    "North Node", "Chiron", "South Node", "Dark Moon", "Purple Clouds",
];
const ACG_LIST_OBJECTS_NOCHIRON: [&str; 14] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
    "North Node", "South Node", "Dark Moon", "Purple Clouds",
];
/// flatlib object id → Swiss Ephemeris planet number（日心 / CCG 重算）。
fn swe_num(oid: &str) -> Option<i32> {
    Some(match oid {
        "Sun" => 0,
        "Moon" => 1,
        "Mercury" => 2,
        "Venus" => 3,
        "Mars" => 4,
        "Jupiter" => 5,
        "Saturn" => 6,
        "Uranus" => 7,
        "Neptune" => 8,
        "Pluto" => 9,
        "Chiron" => 15,
        _ => return None,
    })
}
const ACG_ASTEROIDS: [&str; 5] = ["Ceres", "Pallas", "Juno", "Vesta", "Eris"];
fn asteroid_swe(oid: &str) -> Option<i32> {
    Some(match oid {
        "Ceres" => CERES,
        "Pallas" => PALLAS,
        "Juno" => JUNO,
        "Vesta" => VESTA,
        "Eris" => AST_OFFSET + 136199,
        _ => return None,
    })
}
/// 两体开普勒兜底根数（仅当 .se1 缺失；Eris 136199 / 小行星 1181 Lilith）。
struct MinorElement {
    epoch: f64,
    a: f64,
    e: f64,
    i: f64,
    om: f64,
    w: f64,
    ma: f64,
    n: f64,
}
fn minor_element(oid: &str) -> Option<MinorElement> {
    match oid {
        "Eris" => Some(MinorElement {
            epoch: 2461200.5,
            a: 67.93394687853566,
            e: 0.4382385347971672,
            i: 43.9258279471791,
            om: 36.00477044417249,
            w: 150.7949235840312,
            ma: 211.774434275007,
            n: 0.001760247770619088,
        }),
        "LilithBody" => Some(MinorElement {
            epoch: 2461200.5,
            a: 2.664329683955941,
            e: 0.1932594693436852,
            i: 5.592148573497838,
            om: 260.5598407152684,
            w: 156.6598979328811,
            ma: 357.2425263883717,
            n: 0.2266324683061821,
        }),
        _ => None,
    }
}
/// CCG 标准混合：内行星二次推运、外行星行运。
const CCG_PROGRESSED_SET: [&str; 5] = ["Sun", "Moon", "Mercury", "Venus", "Mars"];
/// 日心视角只保留绕日天体（日 → 地）。
const HELIO_OBJECTS: [&str; 10] = [
    "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto", "Chiron",
];
/// 升落大圆曲线纬度采样步长（度）。
const ACG_LAT_STEP: f64 = 0.5;
const DEFAULT_OBLIQUITY: f64 = 23.4392911;
/// 本地空间大圆采样步长（弧段度）。
const LS_STEP: f64 = 3.0;
/// 入相位角线集（合/冲即 MC/IC）。
const ACG_ASPECTS: [f64; 5] = [60.0, 90.0, 120.0, 45.0, 135.0];
/// geodetic 地理等价流派零点。
fn geodetic_zero_school(school: &str) -> f64 {
    match school {
        "sepharial" | "mcrae" => 0.0,
        "johndro" => -30.0,
        _ => 0.0,
    }
}
/// 恒星（Brady Starlight）线/交映用的 18 颗传统星名。
const ACG_STARS: [(&str, &str, &str); 18] = [
    ("Sirius", "天狼", "sirius"),
    ("Canopus", "老人", "canopus"),
    ("Arcturus", "大角", "arcturus"),
    ("Vega", "织女一", "vega"),
    ("Capella", "五车二", "capella"),
    ("Rigel", "参宿七", "rigel"),
    ("Procyon", "南河三", "procyon"),
    ("Betelgeuse", "参宿四", "betelgeuse"),
    ("Altair", "河鼓二", "altair"),
    ("Aldebaran", "毕宿五", "aldebaran"),
    ("Antares", "心宿二", "antares"),
    ("Spica", "角宿一", "spica"),
    ("Pollux", "北河三", "pollux"),
    ("Fomalhaut", "北落师门", "fomalhaut"),
    ("Deneb", "天津四", "deneb"),
    ("Regulus", "轩辕十四", "regulus"),
    ("Algol", "大陵五", "algol"),
    ("Alcyone", "昴宿六", "alcyone"),
];
/// 交映只算主行星。
const PARAN_OBJECTS: [&str; 10] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
];
const PARAN_EVENTS: [&str; 4] = ["rise", "set", "mc", "ic"];
const PARAN_LAT_LIMIT: f64 = 66.0;

/// 47 个 ayanamsa 模式的显示名（与原版 `INDIA_AYANAMSA_MODES[*]['label']` 同序，索引 = SIDM 号）。
const AYANAMSA_LABELS: [&str; 47] = [
    "Fagan/Bradley",
    "Lahiri / Chitrapaksha",
    "De Luce",
    "Raman",
    "Usha/Shashi",
    "Krishnamurti / KP",
    "Djwhal Khul",
    "Yukteshwar",
    "J.N. Bhasin",
    "Babylonian/Kugler 1",
    "Babylonian/Kugler 2",
    "Babylonian/Kugler 3",
    "Babylonian/Huber",
    "Babylonian/Eta Piscium",
    "Aldebaran 15°Tau",
    "Hipparchos",
    "Sassanian",
    "Galactic Center 0°Sag",
    "J2000",
    "J1900",
    "B1950",
    "Surya Siddhanta",
    "Surya Siddhanta (mean Sun)",
    "Aryabhata",
    "Aryabhata (mean Sun)",
    "SS Revati",
    "SS Citra",
    "True Citra",
    "True Revati",
    "True Pushya",
    "Galactic Center (Gil Brand)",
    "Galactic Equator (IAU1958)",
    "Galactic Equator (true)",
    "Galactic Equator (mid-Mula)",
    "Skydram (Mardyks)",
    "True Mula (Chandra Hari)",
    "Galactic Center/Mula (Wilhelm)",
    "Aryabhata 522",
    "Babylonian/Britton",
    "Vedic / Sheoran",
    "Galactic Center (Cochrane)",
    "Galactic Equator (Fiorenza)",
    "Vettius Valens",
    "Lahiri 1940",
    "Lahiri VP285",
    "Krishnamurti VP291",
    "Lahiri ICRC (官定2022)",
];

/// 原版 ayanamsa 别名表（`INDIA_AYANAMSA_ALIASES`，同名同义）。
fn ayanamsa_alias(key: &str) -> &str {
    match key {
        "chitrapaksha" => "lahiri",
        "kp" => "krishnamurti",
        "krishnamurti-vp291" => "krishnamurti_vp291",
        "senthilathiban" => "krishnamurti_vp291",
        "truecitra" => "true_citra",
        "true-citra" => "true_citra",
        "truerevati" => "true_revati",
        "true-revati" => "true_revati",
        "fagan" => "fagan_bradley",
        "fagan-bradley" => "fagan_bradley",
        "icrc" => "lahiri_icrc",
        "lahiri-icrc" => "lahiri_icrc",
        "pushya" => "true_pushya",
        "pushya_paksha" => "true_pushya",
        "chandrahari" => "true_mula",
        "chandra_hari" => "true_mula",
        "sheoran" => "true_sheoran",
        "bhasin" => "jn_bhasin",
        "wilhelm" => "galcent_mula_wilhelm",
        "galactic" => "galcent_mula_wilhelm",
        "galactic_center" => "galcent_0sag",
        other => other,
    }
}

// ── Python 数值语义 ───────────────────────────────────────────────────────────────

use crate::western_primitives::py_mod;

#[inline]
pub fn norm360(x: f64) -> f64 {
    py_mod(x, 360.0)
}

#[inline]
pub fn norm180(x: f64) -> f64 {
    py_mod(x + 180.0, 360.0) - 180.0
}

#[inline]
fn to_rad(deg: f64) -> f64 {
    deg * (std::f64::consts::PI / 180.0)
}

#[inline]
fn to_deg(rad: f64) -> f64 {
    rad * (180.0 / std::f64::consts::PI)
}

/// CPython `round(x, n)`：对**精确二进制值**做十进制定点舍入（半数取偶），再取最近双精度。
pub fn py_round(x: f64, digits: usize) -> f64 {
    crate::western_primitives::py_round_digits(x, digits)
}

/// CPython `repr(float)`（json.dumps 对浮点即用 repr）：最短往返十进制，定点/科学计数切换同原版。
pub fn py_float_repr(v: f64) -> String {
    if v == 0.0 {
        return if v.is_sign_negative() { "-0.0".into() } else { "0.0".into() };
    }
    let magnitude = v.abs();
    if magnitude < 1e-4 || magnitude >= 1e16 {
        let scientific = format!("{v:e}");
        let (mantissa, exponent) = scientific.split_once('e').unwrap();
        let exponent: i32 = exponent.parse().unwrap();
        format!(
            "{mantissa}e{}{abs:02}",
            if exponent < 0 { "-" } else { "+" },
            abs = exponent.unsigned_abs()
        )
    } else if v.fract() == 0.0 {
        format!("{v:.1}")
    } else {
        format!("{v}")
    }
}

/// Python `str(value)`（`data.get(k, default)` 后的 str() 口径）。
fn py_str(v: &Value) -> String {
    match v {
        Value::Null => "None".into(),
        Value::Bool(b) => if *b { "True".into() } else { "False".into() },
        Value::String(s) => s.clone(),
        other => other.to_string(),
    }
}

/// `data.get(key, default)` → `str(...)`（原版对字符串开关统一 `str(...).lower()`）。
fn opt_str(data: &Map<String, Value>, key: &str, default: &str) -> String {
    match data.get(key) {
        Some(v) => py_str(v),
        None => default.to_string(),
    }
}

fn opt_house_system(data: &Map<String, Value>, default: &str) -> String {
    // Python hsys_code checks truthiness before converting to text.
    // Numeric zero selects Whole Sign, while the raw text code "0" survives.
    if data.get("hsys").and_then(Value::as_f64) == Some(0.0) {
        return "whole".into();
    }
    opt_str(data, "hsys", default)
}

/// 原版开关判据：`str(x) in ('1','true','True','yes')`（cuspLines / stars）。
fn opt_flag(data: &Map<String, Value>, key: &str) -> bool {
    matches!(opt_str(data, key, "0").as_str(), "1" | "true" | "True" | "yes")
}
/// vibration 开关另含 'on'。
fn opt_flag_on(data: &Map<String, Value>, key: &str) -> bool {
    matches!(opt_str(data, key, "0").as_str(), "1" | "true" | "True" | "yes" | "on")
}
/// asteroids 开关（小写后比对）。
fn opt_flag_lower(data: &Map<String, Value>, key: &str) -> bool {
    matches!(opt_str(data, key, "0").to_lowercase().as_str(), "1" | "true" | "yes" | "on")
}

/// Python `float(str(...))` 风格的数值读取（失败返回 None，对应 try/except）。
fn opt_float(data: &Map<String, Value>, key: &str) -> Option<f64> {
    data.get(key).and_then(crate::western_primitives::py_float)
}

/// Python `int(...)`（截断向零）。
fn py_int(v: f64) -> i64 {
    v.trunc() as i64
}

// ── flatlib 等价物（Datetime / GeoPos / Chart 的位置与四轴） ─────────────────────────

fn python_integer(value: &Value) -> Option<i64> {
    match value {
        Value::Number(number) => number.as_f64().filter(|number| number.is_finite()).map(py_int),
        Value::Bool(value) => Some(i64::from(*value)),
        Value::String(value) => value.trim().parse().ok(),
        _ => None,
    }
}

/// flatlib strings validate every integer segment, then retain three fields;
/// signed lists instead sum all numeric fields after their sign without abs().
fn checked_angle(value: &Value) -> Result<f64, String> {
    let number = |value: &Value| match value {
        Value::Number(value) => value.as_f64(),
        Value::Bool(value) => Some(f64::from(u8::from(*value))),
        _ => None,
    };
    match value {
        Value::String(text) => {
            if text.is_empty() { return Err("invalid flatlib angle".into()); }
            let fields = text.split(':').map(|field| field.trim().parse::<i64>())
                .collect::<Result<Vec<_>, _>>().map_err(|_| "invalid flatlib angle")?;
            let mut result = 0.0;
            for (index, field) in fields.iter().take(3).enumerate() {
                result += (*field as f64).abs() / 60.0_f64.powi(index as i32);
            }
            Ok(if text.starts_with('-') { -result } else { result })
        }
        Value::Array(fields) => {
            if fields.is_empty() { return Err("invalid flatlib signed list".into()); }
            let mut result = 0.0;
            for (index, field) in fields.iter().skip(1).enumerate() {
                result += number(field).ok_or("invalid flatlib signed-list number")?
                    / 60.0_f64.powi(index as i32);
            }
            Ok(if fields[0] == "-" { -result } else { result })
        }
        value => number(value).ok_or_else(|| "invalid flatlib angle".into()),
    }
}

/// Internal optional channels retain their existing failure fallback; required
/// birth inputs are checked before the first chart is constructed.
fn flatlib_str_float(text: &str) -> f64 {
    checked_angle(&json!(text)).unwrap_or(0.0)
}

/// flatlib `angle.toFloat` / `Time(...)`
fn flatlib_angle_to_float(v: &Value) -> f64 {
    checked_angle(v).unwrap_or(0.0)
}

fn checked_geopos(value: &Value) -> Result<f64, String> {
    if let Value::String(raw) = value {
        let stripped = raw.trim();
        if is_plain_decimal(stripped) {
            return stripped.parse::<f64>().map_err(|_| "invalid coordinate".into());
        }
        if let Some((number, direction)) = decimal_with_dir(stripped) {
            return Ok(if matches!(direction, 'S' | 's' | 'W' | 'w') { -number } else { number });
        }
        let upper = raw.to_uppercase();
        for (direction, sign) in [('N', "+"), ('S', "-"), ('E', "+"), ('W', "-")] {
            if upper.contains(direction) {
                return checked_angle(&json!(format!("{sign}{}", upper.replace(direction, ":"))));
            }
        }
        return checked_angle(&json!(upper));
    }
    checked_angle(value)
}

/// flatlib `GeoPos.toFloat`（`'39n54'` / `'116e24'` / 纯十进制 / 尾随方向字符）。
fn geopos_to_float(v: &Value) -> f64 {
    match v {
        Value::Number(n) => n.as_f64().unwrap_or(0.0),
        Value::String(raw) => {
            let stripped = raw.trim();
            if is_plain_decimal(stripped) {
                return stripped.parse::<f64>().unwrap_or(0.0);
            }
            if let Some((number, dir)) = decimal_with_dir(stripped) {
                let sign = if matches!(dir, 'S' | 's' | 'W' | 'w') { -1.0 } else { 1.0 };
                return sign * number;
            }
            let upper = raw.to_uppercase();
            for (ch, sign) in [('N', "+"), ('S', "-"), ('E', "+"), ('W', "-")] {
                if upper.contains(ch) {
                    let replaced = upper.replace(ch, ":");
                    return flatlib_str_float(&format!("{sign}{replaced}"));
                }
            }
            flatlib_str_float(&upper)
        }
        _ => 0.0,
    }
}

fn is_plain_decimal(text: &str) -> bool {
    let body = text.strip_prefix(['+', '-']).unwrap_or(text);
    if body.is_empty() {
        return false;
    }
    let mut seen_dot = false;
    for (index, ch) in body.chars().enumerate() {
        if ch == '.' {
            if seen_dot || index == 0 || index == body.len() - 1 {
                return false;
            }
            seen_dot = true;
        } else if !ch.is_ascii_digit() {
            return false;
        }
    }
    true
}

fn decimal_with_dir(text: &str) -> Option<(f64, char)> {
    let bytes = text.as_bytes();
    if bytes.len() < 2 {
        return None;
    }
    let last = text.chars().last()? as char;
    if !matches!(last, 'N' | 'S' | 'E' | 'W' | 'n' | 's' | 'e' | 'w') {
        return None;
    }
    let body = &text[..text.len() - 1];
    if !is_plain_decimal(body) || body.starts_with(['+', '-']) {
        return None;
    }
    Some((body.parse::<f64>().ok()?, last))
}

/// flatlib `Datetime.cnStrToEnStr` + `Date.__init__` + `dateJDN`。
fn flatlib_date_jdn(year: i64, month: i64, day: i64) -> i64 {
    let a = (14 - month) / 12; // Python 向下取整除法：month>0 时同 Rust
    let mut y = year + 4800 - a;
    if year < 0 {
        y += 1;
    }
    let m = month + 12 * a - 3;
    let julian = year < 1582 || (year == 1582 && month < 10) || (year == 1582 && month == 10 && day < 15);
    if julian {
        day + (153 * m + 2) / 5 + 365 * y + y / 4 - 32083
    } else {
        day + (153 * m + 2) / 5 + 365 * y + y / 4 - y / 100 + y / 400 - 32045
    }
}

/// flatlib `Datetime(date, time, utcoffset).jd`
fn flatlib_datetime_jd(date: &str, time: &Value, zone: &Value) -> f64 {
    let mut text = date.to_string();
    let dash_parts: Vec<&str> = text.split('-').collect();
    if dash_parts.len() == 3 {
        text = format!("{}/{}/{}", dash_parts[0], dash_parts[1], dash_parts[2]);
    } else if dash_parts.len() == 4 {
        text = format!("-{}/{}/{}", dash_parts[1], dash_parts[2], dash_parts[3]);
    }
    let parts: Vec<i64> = text
        .split('/')
        .map(|part| part.trim().parse::<i64>().unwrap_or(0))
        .collect();
    let (year, month, day) = if parts.len() >= 3 {
        (parts[0], parts[1], parts[2])
    } else {
        (0, 1, 1)
    };
    let jdn = flatlib_date_jdn(year, month, day);
    let time_value = flatlib_angle_to_float(time);
    let zone_value = flatlib_angle_to_float(zone);
    jdn as f64 + time_value / 24.0 - zone_value / 24.0 - 0.5
}

/// flatlib `utils.eqCoords`（固定 23.44° 黄赤交角，非本盘 obliquity！）。
fn flatlib_eq_coords(lon: f64, lat: f64) -> (f64, f64) {
    let x = to_rad(lon);
    let y = to_rad(lat);
    let e = to_rad(23.44);
    let decl = (e.sin() * x.sin() * y.cos() + e.cos() * y.sin()).asin();
    let ed = (x.cos() * y.cos() / decl.cos()).acos();
    let mut ra = if lon < 180.0 { ed } else { to_rad(360.0) - ed };
    if (lon - 0.0).abs() < 5.0 || (lon - 180.0).abs() < 5.0 {
        let a = ra.sin() * decl.cos();
        let b = e.cos() * x.sin() * y.cos() - e.sin() * y.sin();
        if (a - b).abs() > 0.0003 {
            ra = to_rad(360.0) - ra;
        }
    }
    (to_deg(ra), to_deg(decl))
}

/// flatlib `utils.ascdiff` / `dnarcs` / `isAboveHorizon`。
fn flatlib_ascdiff(decl: f64, lat: f64) -> f64 {
    let x = to_rad(decl).tan() * to_rad(lat).tan();
    if x >= 1.0 {
        return 90.0;
    }
    if x <= -1.0 {
        return -90.0;
    }
    to_deg(x.asin())
}

fn flatlib_is_above_horizon(ra: f64, decl: f64, mc_ra: f64, lat: f64) -> bool {
    let d_arc = 180.0 + 2.0 * flatlib_ascdiff(decl, lat);
    let dist = znorm(mc_ra - ra).abs();
    dist <= d_arc / 2.0 + 0.0003
}

/// flatlib `angle.znorm`
fn znorm(angle: f64) -> f64 {
    let angle = py_mod(angle, 360.0);
    if angle <= 180.0 {
        angle
    } else {
        angle - 360.0
    }
}

/// flatlib `angle.norm`
fn flatlib_norm(angle: f64) -> f64 {
    py_mod(angle, 360.0)
}

// ── 线点 ─────────────────────────────────────────────────────────────────────────

#[derive(Clone, Copy, Debug)]
pub struct AcgPoint {
    pub lat: f64,
    pub lon: f64,
}

impl AcgPoint {
    fn json(&self) -> Value {
        json!({"lat": self.lat, "lon": self.lon})
    }
}

fn points_json(points: &[AcgPoint]) -> Value {
    Value::Array(points.iter().map(AcgPoint::json).collect())
}

// ── hsys_code（原版 113-120 行） ──────────────────────────────────────────────────

/// Friendly name 或单字符代码 → swe 宫制字节码（缺省整宫 W）。
pub fn hsys_code(hsys: Option<&str>) -> u8 {
    let Some(raw) = hsys else { return b'W' };
    if raw.is_empty() {
        return b'W';
    }
    if raw.chars().count() == 1 {
        return raw.as_bytes()[0];
    }
    let key = raw.to_lowercase().replace(' ', "").replace('-', "");
    match key.as_str() {
        "placidus" => b'P',
        "koch" => b'K',
        "whole" | "wholesign" => b'W',
        "equal" | "equalasc" => b'A',
        "equalmc" => b'D',
        "vehlow" => b'V',
        "aries" => b'N',
        "porphyry" => b'O',
        "alcabitius" => b'B',
        "regiomontanus" => b'R',
        "campanus" => b'C',
        "topocentric" => b'T',
        "meridian" | "axial" => b'X',
        "morinus" => b'M',
        "krusinski" => b'U',
        "apc" => b'Y',
        "horizon" => b'H',
        "gauquelin" => b'G',
        "carter" => b'F',
        "sunshine" => b'I',
        "sripati" => b'S',
        "pullensd" => b'L',
        "pullensr" => b'Q',
        _ => b'W',
    }
}

// ── findMundaneEvent（原版 153-202 行） ───────────────────────────────────────────

/// 世运事件时刻（UTC JD）。需持有 `EphemerisSession`（Swiss 全局态）。
pub fn find_mundane_event(
    session: &EphemerisSession,
    kind: &str,
    jd_from: f64,
    direction: &str,
) -> Option<f64> {
    let back = direction == "prev";
    let mut err = [0 as c_char; 256];
    if kind == "solar_eclipse" || kind == "lunar_eclipse" {
        let mut times = [0.0f64; 10];
        let status = unsafe {
            if kind == "solar_eclipse" {
                swe_sol_eclipse_when_glob(
                    jd_from,
                    FLG_SWIEPH,
                    0,
                    times.as_mut_ptr(),
                    i32::from(back),
                    err.as_mut_ptr(),
                )
            } else {
                swe_lun_eclipse_when(
                    jd_from,
                    FLG_SWIEPH,
                    0,
                    times.as_mut_ptr(),
                    i32::from(back),
                    err.as_mut_ptr(),
                )
            }
        };
        if status < 0 || !times[0].is_finite() {
            return None;
        }
        return Some(times[0]);
    }
    if kind.ends_with("_ingress") {
        let target = match kind {
            "aries_ingress" => 0.0,
            "cancer_ingress" => 90.0,
            "libra_ingress" => 180.0,
            "capricorn_ingress" => 270.0,
            _ => return None,
        };
        if back {
            let mut t = unsafe { swe_solcross(target, jd_from - 400.0, 0, err.as_mut_ptr()) };
            if !t.is_finite() {
                return None;
            }
            let mut nxt = unsafe { swe_solcross(target, t + 1.0, 0, err.as_mut_ptr()) };
            while nxt.is_finite() && nxt < jd_from {
                t = nxt;
                nxt = unsafe { swe_solcross(target, t + 1.0, 0, err.as_mut_ptr()) };
            }
            return Some(t);
        }
        let value = unsafe { swe_solcross(target, jd_from, 0, err.as_mut_ptr()) };
        return if value.is_finite() { Some(value) } else { None };
    }
    if kind == "newmoon" || kind == "fullmoon" {
        let offset = if kind == "newmoon" { 0.0 } else { 180.0 };
        let f = |j: f64| -> Option<f64> {
            let sun = session.planet(j, SUN, FLG_SWIEPH).ok()?[0];
            let moon = session.planet(j, 1, FLG_SWIEPH).ok()?[0];
            Some(norm180(moon - sun - offset))
        };
        let step = if back { -1.0 } else { 1.0 };
        let mut j = jd_from;
        let mut f0 = f(j)?;
        for _ in 0..35 {
            let j2 = j + step;
            let f2 = f(j2)?;
            // ±180 wrap 处的假变号要排除
            if f0.abs() < 90.0 && f2.abs() < 90.0 && f0 * f2 <= 0.0 {
                let (mut lo, mut hi) = if back { (j2, j) } else { (j, j2) };
                let mut flo = f(lo)?;
                for _ in 0..45 {
                    let mid = (lo + hi) / 2.0;
                    let fm = match f(mid) {
                        Some(v) => v,
                        None => break,
                    };
                    if (flo <= 0.0) == (fm <= 0.0) {
                        lo = mid;
                        flo = fm;
                    } else {
                        hi = mid;
                    }
                }
                return Some((lo + hi) / 2.0);
            }
            j = j2;
            f0 = f2;
        }
        return None;
    }
    None
}

// ── ACGraph 引擎 ─────────────────────────────────────────────────────────────────

struct RelData {
    date: String,
    time: String,
    zone: String,
    lat: String,
    lon: String,
}

pub struct AcgEngine<'a> {
    sess: &'a EphemerisSession,
    // 出生资料（原版 self.zone 供 CCG 复用；time/date 只在 __init__ 内使用）
    zone_raw: Value,
    lat: f64,
    lon: f64,
    birth_position: Value,
    // 口径开关
    mode: String,
    ls_mode: String,
    geodetic: String,
    geodetic_var: String,
    cusp_lines: bool,
    acg_hsys: u8,
    coord: String,
    topo: bool,
    pos_type: String,
    horizon: String,
    draconic: String,
    drac_node: f64,
    harmonic_h: i64,
    vibration: bool,
    midpoint_mode: String,
    lots_custom: String,
    geodetic_zero: Option<f64>,
    asteroids: bool,
    node_type: String,
    lilith_type: String,
    ayanamsa: String,
    ayan_val: Option<f64>,
    stars: bool,
    ccg_date: String,
    ccg_time: String,
    ccg_mix: String,
    eclipse: String,
    eclipse_filter: String,
    rel_mode: String,
    rel_data: Option<RelData>,
    davison: Option<Value>,
    // 本盘
    objlists: Vec<&'static str>,
    jd: f64,
    eps: f64,
    theta0: f64,
    chart_pos: HashMap<&'static str, (f64, f64)>,
    chart_asc: f64,
    chart_mc: f64,
    chart_b: Option<HashMap<&'static str, (f64, f64)>>,
}

/// 解析请求里的 ayanamsa 键（原版：lower/strip/'-'→'_'，别名归一，注册表外 → 关闭）。
fn ayanamsa_key(raw: &str) -> Option<(&'static str, i32)> {
    let lowered = raw.trim().to_lowercase().replace('-', "_");
    let key = ayanamsa_alias(&lowered);
    xuanyu_ephe::chart_parameters::AYANAMSA_KEYS
        .iter()
        .position(|item| *item == key)
        .map(|index| (xuanyu_ephe::chart_parameters::AYANAMSA_KEYS[index], index as i32))
}

/// 会话按 ayanamsa 建立（原版 `set_sid_mode` + `get_ayanamsa_ut`；不做恒星盘时保持缺省）。
fn session_sidereal_mode(params: &Map<String, Value>) -> Option<SiderealMode> {
    let raw = opt_str(params, "ayanamsa", "");
    let (_, mode) = ayanamsa_key(&raw)?;
    Some(SiderealMode {
        mode,
        t0: 0.0,
        ayan_t0: 0.0,
    })
}

impl<'a> AcgEngine<'a> {
    pub fn new(sess: &'a EphemerisSession, data: &Value) -> Result<Self, String> {
        let map = data.as_object().ok_or("ACG 参数必须是对象")?;

        // ── 日期分解（原版 __init__ 206-233 行） ──
        let raw_date = map
            .get("date")
            .and_then(Value::as_str)
            .ok_or("ACG 请求缺少原始出生日期 date")?;
        let mut parts: Vec<String> = raw_date.split('/').map(|s| s.to_string()).collect();
        if parts.len() == 1 {
            parts = raw_date.split('-').map(|s| s.to_string()).collect();
        }
        let (year_text, month_text, day_text) = if parts.len() == 4 {
            (format!("-{}", parts[1]), parts[2].clone(), parts[3].clone())
        } else if parts.len() >= 3 {
            (parts[0].clone(), parts[1].clone(), parts[2].clone())
        } else {
            return Err("ACG 请求的出生日期无法解析".into());
        };
        let mut date_text = format!("{year_text}/{month_text}/{day_text}");
        for component in [&year_text, &month_text, &day_text] {
            component.trim().parse::<i64>().map_err(|_| "invalid ACG date")?;
        }
        if let Some(ad) = map.get("ad") {
            let ad_value = python_integer(ad).ok_or("invalid ACG era")?;
            if ad_value != 1 && !date_text.starts_with('-') {
                date_text = format!("-{date_text}");
            }
        }
        // ACGraph indexes these required inputs; flatlib cannot calculate with None.
        for key in ["time", "zone", "lat", "lon"] {
            if map.get(key).is_none_or(Value::is_null) {
                return Err(format!("ACG 请求缺少有效参数 {key}"));
            }
        }
        let time_raw = map["time"].clone();
        let zone_raw = map["zone"].clone();
        checked_angle(&time_raw)?;
        checked_angle(&zone_raw)?;
        let mut lat = checked_geopos(&map["lat"])?;
        let mut lon = checked_geopos(&map["lon"])?;

        // ── 口径开关（原版 237-335 行，默认=现状、越界回缺省） ──
        let mut mode = opt_str(map, "mode", "mundo").to_lowercase();
        if mode != "mundo" && mode != "zodiac" {
            mode = "mundo".into();
        }
        let mut ls_mode = opt_str(map, "lsMode", "great").to_lowercase();
        if ls_mode != "great" && ls_mode != "rhumb" {
            ls_mode = "great".into();
        }
        let mut geodetic = opt_str(map, "geodetic", "sepharial").to_lowercase();
        if !matches!(geodetic.as_str(), "sepharial" | "mcrae" | "johndro") {
            geodetic = "sepharial".into();
        }
        let mut geodetic_var = opt_str(map, "geodeticVar", "longitude").to_lowercase();
        if geodetic_var != "longitude" && geodetic_var != "ra" {
            geodetic_var = "longitude".into();
        }
        let cusp_lines = opt_flag(map, "cuspLines");
        let acg_hsys = if cusp_lines {
            hsys_code(Some(&opt_house_system(map, "placidus")))
        } else {
            b'P'
        };
        let mut coord = opt_str(map, "coord", "geo").to_lowercase();
        if !matches!(coord.as_str(), "geo" | "helio" | "topo") {
            coord = "geo".into();
        }
        let topo = coord == "topo";
        let mut pos_type = opt_str(map, "posType", "apparent").to_lowercase();
        if !matches!(pos_type.as_str(), "apparent" | "true" | "j2000") {
            pos_type = "apparent".into();
        }
        let mut horizon = opt_str(map, "horizon", "geometric").to_lowercase();
        if horizon != "geometric" && horizon != "apparent" {
            horizon = "geometric".into();
        }
        let mut draconic = opt_str(map, "draconic", "off").to_lowercase();
        if !matches!(draconic.as_str(), "off" | "mean" | "true") {
            draconic = "off".into();
        }
        let mut harmonic_h = opt_float(map, "harmonic").map(py_int).unwrap_or(1);
        if !(1..=32).contains(&harmonic_h) {
            harmonic_h = 1;
        }
        let vibration = opt_flag_on(map, "vibration");
        let mut midpoint_mode = opt_str(map, "midpointMode", "zodiac").to_lowercase();
        if midpoint_mode != "zodiac" && midpoint_mode != "mundo" {
            midpoint_mode = "zodiac".into();
        }
        let lots_custom = opt_str(map, "lotsCustom", "").trim().to_string();
        let geodetic_zero = {
            let raw = opt_str(map, "geodeticZero", "");
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                None
            } else {
                trimmed.parse::<f64>().ok().map(norm180)
            }
        };
        let asteroids = opt_flag_lower(map, "asteroids");
        let mut node_type = opt_str(map, "nodeType", "mean").to_lowercase();
        if node_type != "mean" && node_type != "true" {
            node_type = "mean".into();
        }
        let mut lilith_type = opt_str(map, "lilithType", "mean").to_lowercase();
        if !matches!(lilith_type.as_str(), "mean" | "true" | "intp" | "body") {
            lilith_type = "mean".into();
        }
        let mut ayanamsa = String::new();
        let mut ayan_val: Option<f64> = None;
        let ayan_raw = opt_str(map, "ayanamsa", "").trim().to_lowercase().replace('-', "_");
        if let Some((key, _)) = ayanamsa_key(&ayan_raw) {
            ayanamsa = key.to_string();
        }
        let stars = opt_flag(map, "stars");
        let ccg_date = opt_str(map, "ccgDate", "").trim().to_string();
        let ccg_time = {
            let value = opt_str(map, "ccgTime", "12:00:00").trim().to_string();
            if value.is_empty() { "12:00:00".into() } else { value }
        };
        let mut ccg_mix = opt_str(map, "ccgMix", "mixed").to_lowercase();
        if !matches!(ccg_mix.as_str(), "mixed" | "transit" | "progressed") {
            ccg_mix = "mixed".into();
        }
        let eclipse = opt_str(map, "eclipse", "off").to_lowercase();
        let eclipse_filter = opt_str(map, "eclipseFilter", "any").to_lowercase();

        // ── Datetime / GeoPos（原版 337-338 行） ──
        let mut dt_jd = flatlib_datetime_jd(&date_text, &time_raw, &zone_raw);

        // ── 关系盘（原版 343-386 行） ──
        let mut rel_mode = opt_str(map, "relMode", "").to_lowercase();
        if !matches!(rel_mode.as_str(), "davison" | "composite" | "synastry") {
            rel_mode = String::new();
        }
        let mut rel_data: Option<RelData> = None;
        let mut davison: Option<Value> = None;
        if !rel_mode.is_empty() {
            let rd = opt_str(map, "relDate", "").trim().replace('-', "/");
            if rd.is_empty() {
                rel_mode = String::new();
            } else {
                let rel_zone = {
                    let value = opt_str(map, "relZone", &opt_str(map, "zone", "")).trim().to_string();
                    if value.is_empty() { opt_str(map, "zone", "") } else { value }
                };
                rel_data = Some(RelData {
                    date: rd,
                    time: {
                        let value = opt_str(map, "relTime", "12:00:00").trim().to_string();
                        if value.is_empty() { "12:00:00".into() } else { value }
                    },
                    zone: rel_zone,
                    lat: opt_str(map, "relLat", &py_str(map.get("lat").unwrap_or(&json!("")))),
                    lon: opt_str(map, "relLon", &py_str(map.get("lon").unwrap_or(&json!("")))),
                });
            }
        }
        if rel_mode == "davison" {
            if let Some(rel) = &rel_data {
                let jd_b = flatlib_datetime_jd(&rel.date, &json!(rel.time), &json!(rel.zone));
                let lat_b = geopos_to_float(&json!(rel.lat));
                let lon_b = geopos_to_float(&json!(rel.lon));
                let jd_mid = (dt_jd + jd_b) / 2.0;
                let mid = ephemeris::civil_calendar::parts_from_jd(jd_mid);
                let lat_d = (lat + lat_b) / 2.0;
                let lon_d = norm180(lon + norm180(lon_b - lon) / 2.0);
                let date_d = ephemeris::civil_calendar::format_display_date(
                    mid["year"].as_i64().unwrap() as i32,
                    mid["month"].as_u64().unwrap() as u32,
                    mid["day"].as_u64().unwrap() as u32, '/');
                let time_d = mid["time"].as_str().unwrap().to_string();
                dt_jd = flatlib_datetime_jd(&date_d, &json!(time_d), &json!("+00:00"));
                lat = lat_d;
                lon = lon_d;
                davison = Some(json!({
                    "date": date_d,
                    "time": time_d,
                    "lat": py_round(lat_d, 4),
                    "lon": py_round(lon_d, 4),
                }));
            }
        }

        // ── 天体集（原版 388-398 行） ──
        let base: Vec<&'static str> = ACG_LIST_OBJECTS.to_vec();
        let jd = dt_jd;
        let no_chiron = jd > 3419437.5 || jd < 1967601.5;
        let mut objlists: Vec<&'static str> = if no_chiron {
            ACG_LIST_OBJECTS_NOCHIRON.to_vec()
        } else {
            base
        };
        if coord == "helio" {
            objlists = HELIO_OBJECTS
                .iter()
                .copied()
                .filter(|oid| !(no_chiron && *oid == "Chiron"))
                .collect();
        }
        if asteroids {
            // 小行星走 swisseph 直算（_objPos 顶部旁路），地心/日心均可。
            objlists.extend(ACG_ASTEROIDS.iter().copied());
        }

        // ── 站心（原版 399-404 行） ──
        if topo {
            sess.set_topocentric(lon, lat, 0.0);
        }

        // ── 恒星黄道读数（原版 406-414 行） ──
        if !ayanamsa.is_empty() {
            ayan_val = Some(sess.ayanamsa(jd));
            if !ayan_val.map(|v| v.is_finite()).unwrap_or(false) {
                ayan_val = None;
                ayanamsa = String::new();
            }
        }

        // ── Chart（flatlib 对象位置 + 整宫四轴）(原版 416-427 行) ──
        let chart_pos = compute_chart_positions(sess, jd, &objlists)?;
        let (chart_asc, chart_mc) = compute_chart_angles(sess, jd, lat, lon)?;
        let chart_b = if rel_mode == "composite" {
            if let Some(rel) = &rel_data {
                let jd_b = flatlib_datetime_jd(&rel.date, &json!(rel.time), &json!(rel.zone));
                Some(compute_chart_positions(sess, jd_b, &objlists)?)
            } else {
                None
            }
        } else {
            None
        };

        let birth_position = json!({
            "lat": if davison.is_none() && map["lat"].is_boolean() { map["lat"].clone() } else { json!(lat) },
            "lon": if davison.is_none() && map["lon"].is_boolean() { map["lon"].clone() } else { json!(lon) },
        });
        let mut engine = AcgEngine {
            sess,
            zone_raw,
            lat,
            lon,
            birth_position,
            mode,
            ls_mode,
            geodetic,
            geodetic_var,
            cusp_lines,
            acg_hsys,
            coord,
            topo,
            pos_type,
            horizon,
            draconic,
            drac_node: 0.0,
            harmonic_h,
            vibration,
            midpoint_mode,
            lots_custom,
            geodetic_zero,
            asteroids,
            node_type,
            lilith_type,
            ayanamsa,
            ayan_val,
            stars,
            ccg_date,
            ccg_time,
            ccg_mix,
            eclipse,
            eclipse_filter,
            rel_mode,
            rel_data,
            davison,
            objlists,
            jd,
            eps: 0.0,
            theta0: 0.0,
            chart_pos,
            chart_asc,
            chart_mc,
            chart_b,
        };
        engine.eps = engine.obliquity(jd);
        engine.theta0 = engine.gmst(jd);

        // 龙黄道基准节点（原版 432-441 行）
        if engine.draconic != "off" {
            if engine.draconic == "true" {
                match sess.planet(jd, TRUE_NODE, FLG_SWIEPH) {
                    Ok(xx) => engine.drac_node = norm360(xx[0]),
                    Err(_) => engine.draconic = "off".into(),
                }
            } else {
                match engine.chart_pos.get("North Node") {
                    Some((node_lon, _)) => engine.drac_node = norm360(*node_lon),
                    None => engine.draconic = "off".into(),
                }
            }
        }
        Ok(engine)
    }

    // ----- 天文基元 ----------------------------------------------------------------

    /// `_obliquity`：真黄赤交角（度）。
    fn obliquity(&self, jd: f64) -> f64 {
        match self.sess.planet(jd, ECL_NUT, FLG_SWIEPH) {
            Ok(nut) => nut[0],
            Err(_) => DEFAULT_OBLIQUITY,
        }
    }

    /// `_gmst`：格林尼治视恒星时（度）。失败时用 ARMC 反推。
    fn gmst(&self, jd: f64) -> f64 {
        let sid = self.sess.sidereal_time(jd);
        if sid.is_finite() {
            return norm360(sid);
        }
        match self
            .sess
            .houses(jd, self.lat, self.lon, b'P', 0)
            .or_else(|_| self.sess.houses(jd, self.lat, self.lon, b'W', 0))
        {
            Ok(positions) => norm360(positions.angles[2] - self.lon),
            Err(_) => norm360(sid),
        }
    }

    /// `_radec`：黄道 (lon, lat) → 视赤经/赤纬。mode='zodiac' 时 β 置 0。
    fn radec(&self, lon: f64, lat: f64) -> (f64, f64) {
        let beta = if self.mode == "zodiac" { 0.0 } else { lat };
        let eq = self.sess.transform_coordinates(lon, beta, -self.eps);
        (norm360(eq[0]), eq[1])
    }

    /// `_minorKepler`：两体开普勒兜底（仅 .se1 缺失时）。含一阶岁差 J2000→of-date。
    fn minor_kepler(&self, el: &MinorElement) -> (Option<f64>, Option<f64>) {
        let jd = self.jd;
        let m = to_rad(py_mod(el.ma + el.n * (jd - el.epoch), 360.0));
        let e = el.e;
        let mut ecc = m;
        for _ in 0..60 {
            let de = (ecc - e * ecc.sin() - m) / (1.0 - e * ecc.cos());
            ecc -= de;
            if de.abs() < 1e-13 {
                break;
            }
        }
        let nu = 2.0
            * ((1.0 + e).sqrt() * (ecc / 2.0).sin()).atan2((1.0 - e).sqrt() * (ecc / 2.0).cos());
        let r = el.a * (1.0 - e * ecc.cos());
        let om = to_rad(el.om);
        let w = to_rad(el.w);
        let inc = to_rad(el.i);
        let u = w + nu;
        let xh = r * (om.cos() * u.cos() - om.sin() * u.sin() * inc.cos());
        let yh = r * (om.sin() * u.cos() + om.cos() * u.sin() * inc.cos());
        let zh = r * (u.sin() * inc.sin());
        let sun = match self
            .sess
            .planet(jd, SUN, FLG_SWIEPH | FLG_J2000 | FLG_NONUT | FLG_XYZ)
        {
            Ok(xx) => xx,
            Err(_) => return (None, None),
        };
        let (gx, gy, gz) = (xh + sun[0], yh + sun[1], zh + sun[2]);
        let mut lon = to_deg(gy.atan2(gx));
        let lat = to_deg(gz.atan2((gx * gx + gy * gy).sqrt()));
        // 一般岁差 50.2877″/yr
        lon += 50.2877 * (jd - 2451545.0) / 365.25 / 3600.0;
        (Some(norm360(lon)), Some(lat))
    }

    /// `_j2000Lon`：J2000 历元黄经读数（不参与线几何）。
    fn j2000_lon(&self, oid: &str) -> Option<f64> {
        let num = swe_num(oid)?;
        let xx = self
            .sess
            .planet(self.jd, num, FLG_SWIEPH | FLG_J2000 | FLG_NONUT)
            .ok()?;
        Some(py_round(norm360(xx[0]), 4))
    }

    /// `_objPos`：派生坐标变换（龙黄道刚性旋转 / 谐波乘性）统一作用于每个天体。
    fn obj_pos(&self, oid: &str) -> (Option<f64>, Option<f64>) {
        let (lon, lat) = self.obj_pos_raw(oid);
        let Some(mut lon) = lon else {
            return (None, None);
        };
        let Some(mut lat) = lat else {
            return (None, None);
        };
        if self.draconic != "off" {
            lon = norm360(lon - self.drac_node);
        }
        if self.harmonic_h > 1 {
            lon = norm360(self.harmonic_h as f64 * lon);
            lat = 0.0;
        }
        (Some(lon), Some(lat))
    }

    /// `_objPosRaw`：当前坐标系下的黄道 (lon, lat)。
    fn obj_pos_raw(&self, oid: &str) -> (Option<f64>, Option<f64>) {
        // 小行星：swisseph 直算（flatlib 无对象 ID）；缺星历 → 守卫跳过/开普勒兜底。
        if let Some(body) = asteroid_swe(oid) {
            let mut flags = FLG_SWIEPH | FLG_SPEED;
            if self.coord == "helio" {
                flags |= FLG_HELCTR;
            } else {
                if self.topo {
                    flags |= FLG_TOPOCTR;
                }
                if self.pos_type == "true" {
                    flags |= FLG_TRUEPOS;
                }
            }
            return match self.sess.planet(self.jd, body, flags) {
                Ok(xx) => (Some(norm360(xx[0])), Some(xx[1])),
                Err(_) => {
                    if let (Some(el), false) = (minor_element(oid), self.coord == "helio") {
                        return self.minor_kepler(&el);
                    }
                    (None, None)
                }
            };
        }
        // composite 合盘行星 = 两盘对应行星短弧中点（β=0）。
        if self.rel_mode == "composite" {
            if let Some(chart_b) = &self.chart_b {
                let a = self.chart_pos.get(oid);
                let b = chart_b.get(oid);
                if let (Some(a), Some(b)) = (a, b) {
                    return (Some(norm360(a.0 + norm180(b.0 - a.0) / 2.0)), Some(0.0));
                }
            }
            return (None, None);
        }
        // 交点 true：mean 走 flatlib（字节零回归）；true 走 swisseph TRUE_NODE（β=0）。
        if self.node_type == "true" && (oid == "North Node" || oid == "South Node") {
            let xx = match self.sess.planet(self.jd, TRUE_NODE, FLG_SWIEPH) {
                Ok(xx) => xx,
                Err(_) => return (None, None),
            };
            let offset = if oid == "South Node" { 180.0 } else { 0.0 };
            return (Some(norm360(xx[0] + offset)), Some(0.0));
        }
        // 月孛变体：mean 走 flatlib；true/intp/body 走 swisseph（body 缺星历 → 开普勒兜底）。
        if self.lilith_type != "mean" && oid == "Dark Moon" {
            let body = match self.lilith_type.as_str() {
                "true" => Some(OSCU_APOG),
                "intp" => Some(INTP_APOG),
                "body" => Some(AST_OFFSET + 1181),
                _ => None,
            };
            if let Some(body) = body {
                return match self.sess.planet(self.jd, body, FLG_SWIEPH | FLG_SPEED) {
                    Ok(xx) => (Some(norm360(xx[0])), Some(xx[1])),
                    Err(_) => {
                        if self.lilith_type == "body" {
                            return self.minor_kepler(&minor_element("LilithBody").unwrap());
                        }
                        (None, None)
                    }
                };
            }
        }
        if self.coord == "helio" {
            let Some(num) = swe_num(oid) else {
                return (None, None);
            };
            if oid == "Sun" {
                // 日心视角下"太阳" = 地球（= 地心太阳 ±180°）
                return match self.sess.planet(self.jd, SUN, FLG_SWIEPH) {
                    Ok(xx) => (Some(norm360(xx[0] + 180.0)), Some(0.0)),
                    Err(_) => (None, None),
                };
            }
            return match self.sess.planet(self.jd, num, FLG_SWIEPH | FLG_HELCTR) {
                Ok(xx) => (Some(norm360(xx[0])), Some(xx[1])),
                Err(_) => (None, None),
            };
        }
        // 站心/真位置：swisseph 可算体直算叠加标志；apparent 默认走 flatlib。
        if let Some(num) = swe_num(oid) {
            if self.topo || self.pos_type == "true" {
                let mut flags = FLG_SWIEPH | FLG_SPEED;
                if self.topo {
                    flags |= FLG_TOPOCTR;
                }
                if self.pos_type == "true" {
                    flags |= FLG_TRUEPOS;
                }
                if let Ok(xx) = self.sess.planet(self.jd, num, flags) {
                    return (Some(norm360(xx[0])), Some(xx[1]));
                }
            }
        }
        match self.chart_pos.get(oid) {
            Some((lon, lat)) => (Some(*lon), Some(*lat)),
            None => (None, None),
        }
    }

    /// `createChart`：迁移点单天体盘。行星黄经与观测地无关（flatlib Chart 同口径）。
    pub fn create_chart(&self, _lat: f64, _lon: f64, planet_id: &str) -> (Option<f64>, Option<f64>) {
        match self.chart_pos.get(planet_id) {
            Some((lon, lat)) => (Some(*lon), Some(*lat)),
            None => (None, None),
        }
    }

    // ----- 行星/角线 ---------------------------------------------------------------

    /// `_mcLon`：赤经 ra 的上中天经度。
    fn mc_lon(&self, ra: f64) -> f64 {
        norm180(ra - self.theta0)
    }

    fn ic_lon(&self, ra: f64) -> f64 {
        norm180(ra - self.theta0 + 180.0)
    }

    /// `_ascDescLines`：升/降大圆曲线（逐纬度 cos H = −tanφ tanδ；极区自然截断）。
    fn asc_desc_lines(&self, ra: f64, dec: f64) -> (Vec<AcgPoint>, Vec<AcgPoint>) {
        let mut asc = Vec::new();
        let mut desc = Vec::new();
        let tan_dec = to_rad(dec).tan();
        let band = if tan_dec.abs() < 1e-6 {
            89.5
        } else {
            89.5f64.min(90.0 - dec.abs())
        };
        if band <= 0.0 {
            return (asc, desc);
        }
        // 地平折射：horizon='apparent' 取真高度 h0=−0.5667°；h0=0 即几何地平。
        let refract = self.horizon == "apparent";
        let sin_h0 = if refract { to_rad(-34.0 / 60.0).sin() } else { 0.0 };
        let dec_r = to_rad(dec);
        let sin_dec = dec_r.sin();
        let cos_dec = dec_r.cos();
        // 细采样 + 精确波段端点，使曲线平滑且闭合到 MC/IC 子午线。
        let mut lats = Vec::new();
        let mut la = -band;
        while la < band {
            lats.push(la);
            la += ACG_LAT_STEP;
        }
        lats.push(band);
        for la in lats {
            let c = if refract {
                let phi = to_rad(la);
                let denom = phi.cos() * cos_dec;
                if denom.abs() > 1e-9 {
                    (sin_h0 - phi.sin() * sin_dec) / denom
                } else {
                    -2.0
                }
            } else {
                -to_rad(la).tan() * tan_dec
            };
            let c = c.clamp(-1.0, 1.0);
            let h = to_deg(c.acos());
            asc.push(AcgPoint {
                lat: la,
                lon: norm180(ra - h - self.theta0),
            });
            desc.push(AcgPoint {
                lat: la,
                lon: norm180(ra + h - self.theta0),
            });
        }
        (asc, desc)
    }

    // ----- 地理参考线 ---------------------------------------------------------------

    /// `_hLine`：多点纬线（2 点线在日界线退化，需跨展采样）。
    fn h_line(&self, lat: f64) -> Vec<AcgPoint> {
        let mut points = Vec::new();
        let mut lon = -179i32;
        while lon < 180 {
            points.push(AcgPoint {
                lat,
                lon: lon as f64,
            });
            lon += 20;
        }
        points.push(AcgPoint { lat, lon: 179.0 });
        points
    }

    /// `_geoLines`：赤道/南北回归线/黄道当顶曲线。
    fn geo_lines(&self) -> Value {
        let equator = self.h_line(0.0);
        let tropic_n = self.h_line(self.eps);
        let tropic_s = self.h_line(-self.eps);
        // 黄道当顶：tan(phi) = tan(eps) sin(LST)
        let tan_eps = to_rad(self.eps).tan();
        let mut ecliptic = Vec::new();
        let mut ilon = -180.0;
        while ilon <= 180.0 {
            let lst = to_rad(self.theta0 + ilon);
            let phi = to_deg((tan_eps * lst.sin()).atan());
            ecliptic.push(AcgPoint { lat: phi, lon: ilon });
            ilon += 3.0;
        }
        json!({
            "equator": points_json(&equator),
            "tropicN": points_json(&tropic_n),
            "tropicS": points_json(&tropic_s),
            "ecliptic": points_json(&ecliptic),
        })
    }

    // ----- 本地空间线 ---------------------------------------------------------------

    /// `_localSpace`：自出生地沿天体罗盘方位的本地空间线（大圆 / 等角航线）。
    fn local_space(&self, ra: f64, dec: f64) -> Vec<AcgPoint> {
        let phi0 = to_rad(self.lat);
        let lon0 = self.lon;
        let h0 = to_rad(norm360(self.theta0 + lon0 - ra));
        let dec_r = to_rad(dec);
        let az = (-dec_r.cos() * h0.sin())
            .atan2(phi0.cos() * dec_r.sin() - phi0.sin() * dec_r.cos() * h0.cos());
        if self.ls_mode == "rhumb" {
            return self.ls_rhumb(self.lat, lon0, to_deg(az));
        }
        let mut points = Vec::new();
        let mut d = 0.0;
        while d <= 360.0 {
            let dr = to_rad(d);
            let lat_r = (phi0.sin() * dr.cos() + phi0.cos() * dr.sin() * az.cos()).asin();
            let lon_r = (az.sin() * dr.sin() * phi0.cos())
                .atan2(dr.cos() - phi0.sin() * lat_r.sin());
            points.push(AcgPoint {
                lat: to_deg(lat_r),
                lon: norm180(lon0 + to_deg(lon_r)),
            });
            d += LS_STEP;
        }
        points
    }

    /// `_lsRhumb`：等角航线采样（过出生地双向，近极点停止）。
    fn ls_rhumb(&self, lat0: f64, lon0: f64, bearing_deg: f64) -> Vec<AcgPoint> {
        let phi1 = to_rad(lat0);
        let lam1 = to_rad(lon0);
        let point = |bearing: f64, dist: f64| -> AcgPoint {
            let theta = to_rad(bearing);
            let delta = to_rad(dist);
            let dphi = delta * theta.cos();
            let phi2 = (phi1 + dphi).clamp(-(std::f64::consts::PI / 2.0 - 1e-9), std::f64::consts::PI / 2.0 - 1e-9);
            let dpsi = ((std::f64::consts::PI / 4.0 + phi2 / 2.0).tan()
                / (std::f64::consts::PI / 4.0 + phi1 / 2.0).tan())
            .ln();
            let q = if dpsi.abs() > 1e-12 {
                (phi2 - phi1) / dpsi
            } else {
                phi1.cos()
            };
            let dlam = if q.abs() > 1e-12 {
                delta * theta.sin() / q
            } else {
                0.0
            };
            AcgPoint {
                lat: to_deg(phi2),
                lon: norm180(to_deg(lam1 + dlam)),
            }
        };
        let sample = |bearing: f64| -> Vec<AcgPoint> {
            let mut out = Vec::new();
            let mut d = 0.0;
            while d <= 180.0 {
                let pt = point(bearing, d);
                out.push(pt);
                if pt.lat.abs() > 84.0 {
                    break;
                }
                d += LS_STEP;
            }
            out
        };
        let mut back = sample(py_mod(bearing_deg + 180.0, 360.0));
        back.remove(0); // 去掉出生地重复点
        let fwd = sample(py_mod(bearing_deg, 360.0));
        back.reverse();
        back.extend(fwd);
        back
    }

    // ----- 入相位角线 ---------------------------------------------------------------

    /// `_aspectMeridian`：MC 黄道度 == target 的竖直子午线。
    fn aspect_meridian(&self, target_mc_lon: f64) -> f64 {
        let ra = self
            .sess
            .transform_coordinates(norm360(target_mc_lon), 0.0, -self.eps)[0];
        norm180(norm360(ra) - self.theta0)
    }

    /// `_aspectLines`：行星黄道度对 MC/IC 的相位子午线（±60/90/120/45/135）。
    fn aspect_lines(&self, plon: f64) -> Vec<Value> {
        let mut out = Vec::new();
        for asp in ACG_ASPECTS {
            for sign in [-1.0, 1.0] {
                out.push(json!({
                    "aspect": asp as i64,
                    "sign": sign as i64,
                    "lon": self.aspect_meridian(plon + sign * asp),
                }));
            }
        }
        out
    }

    /// `_eastWestLines`：东点/西点（赤道上升）子午线。
    fn east_west_lines(&self, plon: f64) -> (Value, Value) {
        let ra_z = norm360(
            self.sess
                .transform_coordinates(norm360(plon), 0.0, -self.eps)[0],
        );
        (
            json!({"lon": norm180(ra_z - 90.0 - self.theta0)}),
            json!({"lon": norm180(ra_z + 90.0 - self.theta0)}),
        )
    }

    /// `_antisciaLines`：映点 / 反映点 MC 子午线。
    fn antiscia_lines(&self, plon: f64) -> Value {
        json!({
            "antiscion": {
                "lon": self.aspect_meridian(180.0 - plon),
                "deg": py_round(norm360(180.0 - plon), 3),
            },
            "contra": {
                "lon": self.aspect_meridian(-plon),
                "deg": py_round(norm360(-plon), 3),
            },
        })
    }

    /// `_cuspLines`：宫尖线（逐纬度对 ARMC 根搜，opt-in）。
    fn cusp_lines(&self, plon: f64) -> Option<Value> {
        if !self.cusp_lines {
            return None;
        }
        let code = self.acg_hsys;
        let eps = self.eps;
        let mids: [(usize, usize); 8] = [(2, 1), (3, 2), (5, 4), (6, 5), (8, 7), (9, 8), (11, 10), (12, 11)];
        let mut out: Vec<(usize, Vec<AcgPoint>)> =
            mids.iter().map(|(house, _)| (*house, Vec::new())).collect();
        let cuspval = |armc: f64, lat: f64, hi: usize| -> Option<f64> {
            match self.sess.houses_armc(armc, lat, eps, code) {
                // 原版 cuspval 对 swisseph.Error 返回 None（不做 Porphyry 静默兜底）。
                // pyswisseph 的 cusps[0] = 第 1 宫 → 原版 cs[hi] 对应零基 cusps[hi]。
                Ok(positions) if positions.fallback.is_none() && (1..=11).contains(&hi) => {
                    Some(norm180(positions.cusps[hi] - plon))
                }
                _ => None,
            }
        };
        let mut la = -60.0;
        while la <= 60.0 {
            for (slot, &(_, hi)) in out.iter_mut().zip(mids.iter()) {
                let mut prev = cuspval(0.0, la, hi);
                let mut prev_a = 0.0;
                let mut a = 6.0;
                while a <= 360.0 {
                    let cur = cuspval(a, la, hi);
                    if let (Some(p), Some(c)) = (prev, cur) {
                        if p.abs() < 90.0 && c.abs() < 90.0 && p * c <= 0.0 {
                            let mut lo = prev_a;
                            let mut hi2 = a;
                            let mut flo = p;
                            for _ in 0..18 {
                                let mid = (lo + hi2) / 2.0;
                                let fm = match cuspval(mid, la, hi) {
                                    Some(v) => v,
                                    None => break,
                                };
                                if flo * fm <= 0.0 {
                                    hi2 = mid;
                                } else {
                                    lo = mid;
                                    flo = fm;
                                }
                            }
                            slot.1.push(AcgPoint {
                                lat: la,
                                lon: norm180((lo + hi2) / 2.0 - self.theta0),
                            });
                            break;
                        }
                    }
                    prev_a = a;
                    prev = cur;
                    a += 6.0;
                }
            }
            la += 3.0;
        }
        let mut object = Map::new();
        for (house, mut points) in out {
            points.sort_by(|a, b| a.lat.partial_cmp(&b.lat).unwrap_or(std::cmp::Ordering::Equal));
            object.insert(house.to_string(), points_json(&points));
        }
        Some(Value::Object(object))
    }

    // ----- Lots / 中点 / 振动 / 地理等价 / 顶点 -------------------------------------

    /// `_lotObj`：冻结的 Lot 黄经 L → 角线（β=0 虚拟体）。
    fn lot_obj(&self, l: f64, curves: bool) -> Value {
        let (ra0, dec0) = self.radec(norm360(l), 0.0);
        let mut object = Map::new();
        object.insert("deg".into(), json!(py_round(norm360(l), 3)));
        object.insert("mc".into(), json!({"lon": self.mc_lon(ra0)}));
        object.insert("ic".into(), json!({"lon": self.ic_lon(ra0)}));
        if curves {
            let (asc, desc) = self.asc_desc_lines(ra0, dec0);
            object.insert("asc".into(), points_json(&asc));
            object.insert("desc".into(), points_json(&desc));
        }
        Value::Object(object)
    }

    /// `_lotsLines`：Fortune/Spirit（冻结四线）+ 古典 lots（MC/IC）+ 自定义 A+B−C。
    fn lots_lines(&self) -> Value {
        let asc = self.chart_asc;
        let mc = self.chart_mc;
        let (Some(sun), Some(moon)) = (
            self.chart_pos.get("Sun").map(|v| v.0),
            self.chart_pos.get("Moon").map(|v| v.0),
        ) else {
            return json!({});
        };
        let day = self.is_diurnal();
        let fortune = norm360(asc + if day { moon - sun } else { sun - moon });
        let spirit = norm360(asc + if day { sun - moon } else { moon - sun });
        let mut object = Map::new();
        object.insert("day".into(), json!(day));
        object.insert("fortune".into(), self.lot_obj(fortune, true));
        object.insert("spirit".into(), self.lot_obj(spirit, true));
        if let (Some(venus), Some(mars), Some(jup), Some(sat), Some(merc)) = (
            self.chart_pos.get("Venus").map(|v| v.0),
            self.chart_pos.get("Mars").map(|v| v.0),
            self.chart_pos.get("Jupiter").map(|v| v.0),
            self.chart_pos.get("Saturn").map(|v| v.0),
            self.chart_pos.get("Mercury").map(|v| v.0),
        ) {
            let classical = [
                ("eros", asc + if day { venus - spirit } else { spirit - venus }),
                ("necessity", asc + if day { fortune - merc } else { merc - fortune }),
                ("courage", asc + if day { fortune - mars } else { mars - fortune }),
                ("victory", asc + if day { jup - spirit } else { spirit - jup }),
                ("nemesis", asc + if day { fortune - sat } else { sat - fortune }),
            ];
            let mut classical_object = Map::new();
            for (key, value) in classical {
                classical_object.insert(key.into(), self.lot_obj(value, false));
            }
            object.insert("classical".into(), Value::Object(classical_object));
        }
        if !self.lots_custom.is_empty() {
            if let Some((deg, formula)) = self.custom_lot(asc, mc, sun, moon, day) {
                let mut custom = self.lot_obj(deg, true);
                if let Some(map) = custom.as_object_mut() {
                    map.insert("formula".into(), json!(formula));
                }
                object.insert("custom".into(), custom);
            }
        }
        Value::Object(object)
    }

    /// `_customLot`：解析 `lotsCustom="A,B,C[,sect]"` → 冻结黄经 A+B−C。
    fn custom_lot(&self, asc: f64, mc: f64, sun: f64, moon: f64, day: bool) -> Option<(f64, String)> {
        let parts: Vec<String> = self
            .lots_custom
            .split(',')
            .map(|part| part.trim().to_lowercase())
            .collect();
        if parts.len() < 3 {
            return None;
        }
        let mut src: HashMap<&str, f64> = HashMap::new();
        src.insert("asc", asc);
        src.insert("mc", mc);
        src.insert("sun", sun);
        src.insert("moon", moon);
        for (oid, key) in [
            ("Mercury", "mercury"),
            ("Venus", "venus"),
            ("Mars", "mars"),
            ("Jupiter", "jupiter"),
            ("Saturn", "saturn"),
            ("Uranus", "uranus"),
            ("Neptune", "neptune"),
            ("Pluto", "pluto"),
            ("North Node", "node"),
        ] {
            if let Some(value) = self.chart_pos.get(oid) {
                src.insert(key, value.0);
            }
        }
        let (a, b, c) = (parts[0].as_str(), parts[1].as_str(), parts[2].as_str());
        let sect = parts.len() >= 4 && matches!(parts[3].as_str(), "1" | "sect" | "true" | "yes");
        let (a_value, b_value, c_value) = (*src.get(a)?, *src.get(b)?, *src.get(c)?);
        let (mut bb, mut cc) = (b_value, c_value);
        if sect && !day {
            std::mem::swap(&mut bb, &mut cc);
        }
        let formula = if sect {
            format!("{a}+{b}-{c}·sect")
        } else {
            format!("{a}+{b}-{c}")
        };
        Some((norm360(a_value + bb - cc), formula))
    }

    /// `_midpointLines`：短弧中点四线（zodiac 黄经中点 / mundo 赤经中点）。
    fn midpoint_lines(&self, plon_map: &HashMap<&'static str, f64>, bodies: &[(String, f64, f64)]) -> Vec<Value> {
        let ids: Vec<&'static str> = PARAN_OBJECTS
            .iter()
            .copied()
            .filter(|oid| plon_map.contains_key(oid))
            .collect();
        let mut radec: HashMap<&str, (f64, f64)> = HashMap::new();
        for (id, ra, dec) in bodies {
            radec.insert(id.as_str(), (*ra, *dec));
        }
        let mut out = Vec::new();
        for i in 0..ids.len() {
            for j in (i + 1)..ids.len() {
                let a = plon_map[ids[i]];
                let b = plon_map[ids[j]];
                let mid = norm360(a + norm180(b - a) / 2.0);
                let mut entry = Map::new();
                entry.insert("a".into(), json!(ids[i]));
                entry.insert("b".into(), json!(ids[j]));
                entry.insert("deg".into(), json!(py_round(mid, 3)));
                if self.midpoint_mode == "mundo" && radec.contains_key(ids[i]) && radec.contains_key(ids[j]) {
                    let (ra_a, dec_a) = radec[ids[i]];
                    let (ra_b, dec_b) = radec[ids[j]];
                    let mid_ra = norm360(ra_a + norm180(ra_b - ra_a) / 2.0);
                    let mid_dec = (dec_a + dec_b) / 2.0;
                    entry.insert("lon".into(), json!(self.mc_lon(mid_ra)));
                    entry.insert("ic".into(), json!({"lon": self.ic_lon(mid_ra)}));
                    let (asc, desc) = self.asc_desc_lines(mid_ra, mid_dec);
                    entry.insert("asc".into(), points_json(&asc));
                    entry.insert("desc".into(), points_json(&desc));
                } else {
                    entry.insert("lon".into(), json!(self.aspect_meridian(mid)));
                    let (ra0, dec0) = self.radec(mid, 0.0);
                    entry.insert("ic".into(), json!({"lon": self.ic_lon(ra0)}));
                    let (asc, desc) = self.asc_desc_lines(ra0, dec0);
                    entry.insert("asc".into(), points_json(&asc));
                    entry.insert("desc".into(), points_json(&desc));
                }
                out.push(Value::Object(entry));
            }
        }
        out
    }

    /// `_lsAzAlt`：本地空间罗盘方位（北起东正）+ 地平高度。
    fn ls_az_alt(&self, ra: f64, dec: f64) -> Value {
        let phi = to_rad(self.lat);
        let h = to_rad(norm180(self.theta0 + self.lon - ra));
        let dec_r = to_rad(dec);
        let alt = to_deg((phi.sin() * dec_r.sin() + phi.cos() * dec_r.cos() * h.cos()).asin());
        let az_s = to_deg(h.sin().atan2(h.cos() * phi.sin() - dec_r.tan() * phi.cos()));
        json!({"az": py_round(norm360(az_s + 180.0), 3), "alt": py_round(alt, 3)})
    }

    /// `_vibrationLines`：Cochrane 5/7/9 振动线（不动行星位置）。
    fn vibration_lines(&self, plon: f64) -> Option<Value> {
        if !self.vibration {
            return None;
        }
        let mut out = Map::new();
        for h in [5, 7, 9] {
            let step = 360.0 / h as f64;
            let mut group = Vec::new();
            for m in 0..h {
                let t = norm360(plon + m as f64 * step);
                let (ra0, dec0) = self.radec(t, 0.0);
                let (asc, desc) = self.asc_desc_lines(ra0, dec0);
                group.push(json!({
                    "m": m,
                    "deg": py_round(t, 3),
                    "mc": {"lon": self.mc_lon(ra0)},
                    "asc": points_json(&asc),
                    "desc": points_json(&desc),
                }));
            }
            out.insert(h.to_string(), Value::Array(group));
        }
        Some(Value::Object(out))
    }

    /// `_geodeticLines`：地理等价 MC/IC 子午线（时间无关映射）。
    fn geodetic_lines(&self, plon: f64) -> Value {
        let val = if self.geodetic_var == "ra" {
            norm360(
                self.sess
                    .transform_coordinates(norm360(plon), 0.0, -self.eps)[0],
            )
        } else {
            norm360(plon)
        };
        let zero = self
            .geodetic_zero
            .unwrap_or_else(|| geodetic_zero_school(&self.geodetic));
        let mc = norm180(val + zero);
        json!({"mc": {"lon": mc}, "ic": {"lon": norm180(mc + 180.0)}})
    }

    /// `_vertexLines`：Vertex / Antivertex 曲线（逐纬度，近赤道无定义）。
    fn vertex_lines(&self, plon: f64) -> (Vec<AcgPoint>, Vec<AcgPoint>) {
        let eq = self
            .sess
            .transform_coordinates(norm360(plon), 0.0, -self.eps);
        let ra = norm360(eq[0]);
        let tan_dec = to_rad(eq[1]).tan();
        let mut vtx = Vec::new();
        let mut avtx = Vec::new();
        let mut la = 12.0;
        while la <= 84.0 {
            for sign in [1.0, -1.0] {
                let phi = sign * la;
                let t = to_rad(phi).tan();
                if t.abs() < 1e-9 {
                    continue;
                }
                let c = -(tan_dec / t);
                if (-1.0..=1.0).contains(&c) {
                    let hv = to_deg(c.acos());
                    vtx.push(AcgPoint {
                        lat: phi,
                        lon: norm180(ra - hv - 180.0 - self.theta0),
                    });
                    avtx.push(AcgPoint {
                        lat: phi,
                        lon: norm180(ra + hv - 180.0 - self.theta0),
                    });
                }
            }
            la += ACG_LAT_STEP;
        }
        vtx.sort_by(|a, b| a.lat.partial_cmp(&b.lat).unwrap_or(std::cmp::Ordering::Equal));
        avtx.sort_by(|a, b| a.lat.partial_cmp(&b.lat).unwrap_or(std::cmp::Ordering::Equal));
        (vtx, avtx)
    }

    /// flatlib `Chart.isDiurnal()`（固定 23.44° 交角 + 周日弧判据）。
    fn is_diurnal(&self) -> bool {
        let Some(sun) = self.chart_pos.get("Sun") else {
            return false;
        };
        let (sun_ra, sun_decl) = flatlib_eq_coords(sun.0, sun.1);
        let (mc_ra, _) = flatlib_eq_coords(self.chart_mc, 0.0);
        flatlib_is_above_horizon(sun_ra, sun_decl, mc_ra, self.lat)
    }

    // ----- 交映（纬度穿越线） -------------------------------------------------------

    /// `_eventLST`：某体在纬度 phi 上升/落下/中天/天底时的 LST。
    fn event_lst(&self, event: &str, ra: f64, dec: f64, phi: f64) -> Option<f64> {
        if event == "mc" {
            return Some(ra);
        }
        if event == "ic" {
            return Some(norm360(ra + 180.0));
        }
        let c = -to_rad(phi).tan() * to_rad(dec).tan();
        if !(-1.0..=1.0).contains(&c) {
            return None;
        }
        let h = to_deg(c.acos());
        Some(if event == "rise" { norm360(ra - h) } else { norm360(ra + h) })
    }

    /// `_fixedVarLats`：一体在子午线上（LST=c），解另一体的升/落纬度。
    fn fixed_var_lats(&self, c: f64, event: &str, ra: f64, dec: f64) -> Vec<f64> {
        let h = if event == "rise" { norm360(ra - c) } else { norm360(c - ra) };
        if h > 180.0 {
            return Vec::new();
        }
        let tan_d = to_rad(dec).tan();
        if tan_d.abs() < 1e-9 {
            return Vec::new();
        }
        vec![to_deg((-to_rad(h).cos() / tan_d).atan())]
    }

    /// `_varVarLats`：两体同时升/落，根搜事件时刻相等的纬度。
    fn var_var_lats(&self, ea: &str, ara: f64, adec: f64, eb: &str, bra: f64, bdec: f64) -> Vec<f64> {
        let f = |phi: f64| -> Option<f64> {
            let la = self.event_lst(ea, ara, adec, phi)?;
            let lb = self.event_lst(eb, bra, bdec, phi)?;
            Some(norm180(la - lb))
        };
        let mut res = Vec::new();
        let mut phi = -PARAN_LAT_LIMIT;
        let mut prev: Option<f64> = None;
        let mut prev_phi = 0.0;
        while phi <= PARAN_LAT_LIMIT {
            let v = f(phi);
            if let (Some(p), Some(c)) = (prev, v) {
                if p.abs() < 90.0 && c.abs() < 90.0 && ((p <= 0.0 && 0.0 <= c) || (p >= 0.0 && 0.0 >= c)) {
                    let (mut lo, mut hi, mut flo) = (prev_phi, phi, p);
                    for _ in 0..40 {
                        let mid = (lo + hi) / 2.0;
                        let fm = match f(mid) {
                            Some(v) => v,
                            None => break,
                        };
                        if (flo <= 0.0 && 0.0 <= fm) || (flo >= 0.0 && 0.0 >= fm) {
                            hi = mid;
                        } else {
                            lo = mid;
                            flo = fm;
                        }
                    }
                    res.push((lo + hi) / 2.0);
                }
            }
            prev = v;
            prev_phi = phi;
            phi += 1.0;
        }
        res
    }

    /// `_parans`：主行星两两之间的事件纬度交叉。
    fn parans(&self, bodies: &[(String, f64, f64)]) -> Vec<Value> {
        let main: Vec<&(String, f64, f64)> = bodies
            .iter()
            .filter(|b| PARAN_OBJECTS.contains(&b.0.as_str()))
            .collect();
        let mut res = Vec::new();
        for i in 0..main.len() {
            for j in (i + 1)..main.len() {
                let (ai, ara, adec) = (&main[i].0, main[i].1, main[i].2);
                let (bi, bra, bdec) = (&main[j].0, main[j].1, main[j].2);
                for ea in PARAN_EVENTS {
                    for eb in PARAN_EVENTS {
                        let fa = matches!(ea, "mc" | "ic");
                        let fb = matches!(eb, "mc" | "ic");
                        if fa && fb {
                            continue;
                        }
                        let lats = if fa {
                            let c = if ea == "mc" { ara } else { norm360(ara + 180.0) };
                            self.fixed_var_lats(c, eb, bra, bdec)
                        } else if fb {
                            let c = if eb == "mc" { bra } else { norm360(bra + 180.0) };
                            self.fixed_var_lats(c, ea, ara, adec)
                        } else {
                            self.var_var_lats(ea, ara, adec, eb, bra, bdec)
                        };
                        let ptype = if !fa && !fb { "RSRS" } else { "RSCA" };
                        for lat in lats {
                            if lat.abs() > PARAN_LAT_LIMIT {
                                continue;
                            }
                            res.push(json!({
                                "lat": py_round(lat, 3),
                                "a": ai,
                                "aEvent": ea,
                                "b": bi,
                                "bEvent": eb,
                                "type": ptype,
                            }));
                        }
                    }
                }
            }
        }
        res
    }

    // ----- 线交点 ---------------------------------------------------------------

    /// `_crossings`：一体在 MC/IC、另一体在 ASC/DSC 同时成立的"命运点"。
    fn crossings(&self, planets: &Map<String, Value>) -> Vec<Value> {
        let mut verts: Vec<(String, &str, f64)> = Vec::new();
        let mut curves: Vec<(String, &str, Vec<AcgPoint>)> = Vec::new();
        for pid in PARAN_OBJECTS {
            let Some(pd) = planets.get(pid) else { continue };
            let Some(lines) = pd.get("lines") else { continue };
            verts.push((
                pid.to_string(),
                "mc",
                lines["mc"]["lon"].as_f64().unwrap_or(f64::NAN),
            ));
            verts.push((
                pid.to_string(),
                "ic",
                lines["ic"]["lon"].as_f64().unwrap_or(f64::NAN),
            ));
            curves.push((
                pid.to_string(),
                "asc",
                json_points(lines.get("asc")),
            ));
            curves.push((
                pid.to_string(),
                "desc",
                json_points(lines.get("desc")),
            ));
        }
        crossings_inner(&verts, &curves, |pv, pc| pv != pc)
    }

    /// `_relCrossings`：A 线 × B 线交点（标注 aWho/bWho）。
    fn rel_crossings(&self, planets_a: &Map<String, Value>, planets_b: &Map<String, Value>) -> Vec<Value> {
        let collect = |planets: &Map<String, Value>| {
            let mut verts: Vec<(String, &'static str, f64)> = Vec::new();
            let mut curves: Vec<(String, &'static str, Vec<AcgPoint>)> = Vec::new();
            for pid in PARAN_OBJECTS {
                let Some(pd) = planets.get(pid) else { continue };
                let Some(lines) = pd.get("lines") else { continue };
                verts.push((pid.to_string(), "mc", lines["mc"]["lon"].as_f64().unwrap_or(f64::NAN)));
                verts.push((pid.to_string(), "ic", lines["ic"]["lon"].as_f64().unwrap_or(f64::NAN)));
                curves.push((pid.to_string(), "asc", json_points(lines.get("asc"))));
                curves.push((pid.to_string(), "desc", json_points(lines.get("desc"))));
            }
            (verts, curves)
        };
        let (verts_a, curves_a) = collect(planets_a);
        let (verts_b, curves_b) = collect(planets_b);
        let mut out = Vec::new();
        let push_cross = |verts: &[(String, &str, f64)],
                              curves: &[(String, &str, Vec<AcgPoint>)],
                              who_v: &str,
                              who_c: &str,
                              out: &mut Vec<Value>| {
            for (pv, av, lonv) in verts {
                for (pc, ac, pts) in curves {
                    if pts.is_empty() {
                        continue;
                    }
                    for k in 0..pts.len().saturating_sub(1) {
                        let a = pts[k];
                        let b = pts[k + 1];
                        if norm180(b.lon - a.lon).abs() > 90.0 {
                            continue;
                        }
                        let la = norm180(a.lon - lonv);
                        let lb = norm180(b.lon - lonv);
                        if la.abs() < 90.0 && lb.abs() < 90.0 && la * lb <= 0.0 {
                            let denom = la - lb;
                            let t = if denom.abs() > 1e-12 { la / denom } else { 0.0 };
                            let lat = a.lat + t * (b.lat - a.lat);
                            out.push(json!({
                                "lon": py_round(*lonv, 3),
                                "lat": py_round(lat, 3),
                                "a": pv,
                                "aWho": who_v,
                                "aAngle": av,
                                "b": pc,
                                "bWho": who_c,
                                "bAngle": ac,
                            }));
                            break;
                        }
                    }
                }
            }
        };
        push_cross(&verts_a, &curves_b, "A", "B", &mut out);
        push_cross(&verts_b, &curves_a, "B", "A", &mut out);
        out
    }

    /// `_crossParans`：A 体 × B 体同时角化的纬度（复用 paran 求解器）。
    fn cross_parans(&self, ba: &[(String, f64, f64)], bb: &[(String, f64, f64)]) -> Vec<Value> {
        let mut res = Vec::new();
        for (ai, ara, adec) in ba {
            for (bi, bra, bdec) in bb {
                for ea in PARAN_EVENTS {
                    for eb in PARAN_EVENTS {
                        let fa = matches!(ea, "mc" | "ic");
                        let fb = matches!(eb, "mc" | "ic");
                        if fa && fb {
                            continue;
                        }
                        let lats = if fa {
                            let c = if ea == "mc" { *ara } else { norm360(ara + 180.0) };
                            self.fixed_var_lats(c, eb, *bra, *bdec)
                        } else if fb {
                            let c = if eb == "mc" { *bra } else { norm360(bra + 180.0) };
                            self.fixed_var_lats(c, ea, *ara, *adec)
                        } else {
                            self.var_var_lats(ea, *ara, *adec, eb, *bra, *bdec)
                        };
                        for lat in lats {
                            if lat.abs() > PARAN_LAT_LIMIT {
                                continue;
                            }
                            res.push(json!({
                                "lat": py_round(lat, 3),
                                "a": ai,
                                "aEvent": ea,
                                "b": bi,
                                "bEvent": eb,
                            }));
                        }
                    }
                }
            }
        }
        res
    }

    // ----- 恒星 ------------------------------------------------------------------

    /// `_starRaDec`：恒星黄道 (λ,β) → 赤经/赤纬（同 `_radec`）。
    fn star_ra_dec(&self, lon: f64, lat: f64) -> (f64, f64) {
        self.radec(lon, lat)
    }

    /// `_starLines`：恒星 MC/IC/ASC/DSC 线；bodies 供交映。opt-in。
    fn star_lines(&self) -> (Option<Value>, Vec<(String, f64, f64)>) {
        if !self.stars {
            return (None, Vec::new());
        }
        let mut out = Vec::new();
        let mut bodies = Vec::new();
        for (swe_name, cn_name, key) in ACG_STARS {
            let Ok(xx) = self.fixstar2(swe_name) else { continue };
            let (slon, slat) = (xx[0], xx[1]);
            let (ra, dec) = self.star_ra_dec(slon, slat);
            let (asc, desc) = self.asc_desc_lines(ra, dec);
            bodies.push((key.to_string(), ra, dec));
            out.push(json!({
                "key": key,
                "name": cn_name,
                "lon": py_round(slon, 3),
                "lat": py_round(slat, 3),
                "ra": py_round(ra, 3),
                "decl": py_round(dec, 3),
                "zenith": {"lat": dec, "lon": self.mc_lon(ra)},
                "lines": {
                    "mc": {"lon": self.mc_lon(ra)},
                    "ic": {"lon": self.ic_lon(ra)},
                    "asc": points_json(&asc),
                    "desc": points_json(&desc),
                },
            }));
        }
        (Some(Value::Array(out)), bodies)
    }

    /// `swisseph.fixstar2_ut(name, jd, FLG_SWIEPH)`
    fn fixstar2(&self, name: &str) -> Result<[f64; 6], String> {
        let input = CString::new(name).map_err(|_| "Invalid fixed star name".to_string())?;
        let mut buffer = [0 as c_char; 256];
        for (index, byte) in input.as_bytes().iter().enumerate() {
            if index >= buffer.len() - 1 {
                return Err("Fixed star name too long".into());
            }
            buffer[index] = *byte as c_char;
        }
        let mut result = [0.0f64; 6];
        let mut error = [0 as c_char; 256];
        let code = unsafe {
            swe_fixstar2_ut(
                buffer.as_mut_ptr(),
                self.jd,
                FLG_SWIEPH,
                result.as_mut_ptr(),
                error.as_mut_ptr(),
            )
        };
        if code < 0 || result.iter().any(|v| !v.is_finite()) {
            return Err(format!("Swiss fixstar2 {name}"));
        }
        Ok(result)
    }

    /// `_starParans`：Brady Starlight 交映（恒星 × 主行星）。
    fn star_parans(
        &self,
        star_bodies: &[(String, f64, f64)],
        planet_bodies: &[(String, f64, f64)],
    ) -> Vec<Value> {
        let mut res = Vec::new();
        for (si, sra, sdec) in star_bodies {
            for (pi, pra, pdec) in planet_bodies {
                for ea in PARAN_EVENTS {
                    for eb in PARAN_EVENTS {
                        let fa = matches!(ea, "mc" | "ic");
                        let fb = matches!(eb, "mc" | "ic");
                        if fa && fb {
                            continue;
                        }
                        let lats = if fa {
                            let c = if ea == "mc" { *sra } else { norm360(sra + 180.0) };
                            self.fixed_var_lats(c, eb, *pra, *pdec)
                        } else if fb {
                            let c = if eb == "mc" { *pra } else { norm360(pra + 180.0) };
                            self.fixed_var_lats(c, ea, *sra, *sdec)
                        } else {
                            self.var_var_lats(ea, *sra, *sdec, eb, *pra, *pdec)
                        };
                        for lat in lats {
                            if lat.abs() > PARAN_LAT_LIMIT {
                                continue;
                            }
                            res.push(json!({
                                "lat": py_round(lat, 3),
                                "star": si,
                                "sEvent": ea,
                                "planet": pi,
                                "pEvent": eb,
                            }));
                        }
                    }
                }
            }
        }
        res
    }

    // ----- CCG 时间地图（Lewis 1982） ---------------------------------------------

    /// `_ccgJd`：目标日期 jd（本命时区，缺省正午）。未设/坏值 → None。
    fn ccg_jd(&self) -> Option<f64> {
        if self.ccg_date.is_empty() {
            return None;
        }
        let text = self.ccg_date.replace('-', "/");
        let parts: Vec<&str> = text.split('/').filter(|part| !part.is_empty()).collect();
        if parts.len() != 3 {
            return None;
        }
        let date = format!("{}/{}/{}", parts[0], parts[1], parts[2]);
        Some(flatlib_datetime_jd(
            &date,
            &json!(self.ccg_time),
            &self.zone_raw,
        ))
    }

    /// `_ccgLines`：对选定日期的行运/推运位置画 ACG 角化线（复用本命框架 gmst/eps）。
    fn ccg_lines(&self) -> Option<Value> {
        let jd_t = self.ccg_jd()?;
        let jd_p = self.jd + (jd_t - self.jd) / 365.2425; // 次限：一天=一年
        let mut planets = Map::new();
        for pid in PARAN_OBJECTS {
            let Some(num) = swe_num(pid) else { continue };
            let prog = self.ccg_mix == "progressed"
                || (self.ccg_mix == "mixed" && CCG_PROGRESSED_SET.contains(&pid));
            let xx = match self.sess.planet(if prog { jd_p } else { jd_t }, num, FLG_SWIEPH) {
                Ok(xx) => xx,
                Err(_) => continue,
            };
            let (plon, plat) = (norm360(xx[0]), xx[1]);
            let (ra, dec) = self.radec(plon, plat);
            let (asc, desc) = self.asc_desc_lines(ra, dec);
            planets.insert(
                pid.to_string(),
                json!({
                    "kind": if prog { "progressed" } else { "transit" },
                    "lon": py_round(plon, 4),
                    "lat": py_round(plat, 4),
                    "ra": py_round(ra, 4),
                    "decl": py_round(dec, 4),
                    "lines": {
                        "mc": {"lon": self.mc_lon(ra)},
                        "ic": {"lon": self.ic_lon(ra)},
                        "asc": points_json(&asc),
                        "desc": points_json(&desc),
                    },
                }),
            );
        }
        Some(json!({
            "date": self.ccg_date,
            "time": self.ccg_time,
            "mix": self.ccg_mix,
            "jd": py_round(jd_t, 6),
            "jdProgressed": py_round(jd_p, 6),
            "planets": Value::Object(planets),
        }))
    }

    // ----- 落点报告 ---------------------------------------------------------------

    /// `pointReport`：某地角上行星 + 迁移四轴/宫尖/敏感点（含恒星黄道读数）。
    pub fn point_report(&self, lat: f64, lon: f64, orb: f64, hsys: &str) -> Value {
        let (asc, mc) = compute_chart_angles(self.sess, self.jd, lat, lon).unwrap_or((f64::NAN, f64::NAN));
        let angles = [("Asc", asc), ("Desc", flatlib_norm(asc + 180.0)), ("MC", mc), ("IC", flatlib_norm(mc + 180.0))];
        let mut sensitive = Map::new();
        // 原版：swisseph.houses('P') 高纬抛错 → 再试 'O'；两者都失败才是 None。
        let high_lat = |positions: &xuanyu_ephe::HousePositions| positions.fallback.is_some();
        let am = match self.sess.houses(self.jd, lat, lon, b'P', 0) {
            Ok(positions) if !high_lat(&positions) => Some(positions),
            _ => self
                .sess
                .houses(self.jd, lat, lon, b'O', 0)
                .ok()
                .filter(|positions| positions.fallback.is_none()),
        };
        if let Some(positions) = am {
            let a = &positions.angles;
            sensitive.insert("vertex".into(), json!(py_round(norm360(a[3]), 3)));
            sensitive.insert("eastpoint".into(), json!(py_round(norm360(a[4]), 3)));
            sensitive.insert("coasc_koch".into(), json!(py_round(norm360(a[5]), 3)));
            sensitive.insert("coasc_munkasey".into(), json!(py_round(norm360(a[6]), 3)));
            sensitive.insert("polarasc".into(), json!(py_round(norm360(a[7]), 3)));
            sensitive.insert("antiscia_mc".into(), json!(py_round(norm360(180.0 - mc), 3)));
            sensitive.insert("antiscia_asc".into(), json!(py_round(norm360(180.0 - asc), 3)));
        }
        let mut hits: Vec<Value> = Vec::new();
        for id in &self.objlists {
            let (plon, _plat) = self.obj_pos(id);
            let Some(plon) = plon else { continue };
            let mut best: Option<(f64, &str)> = None;
            for (angle, angle_lon) in angles {
                let d = norm180(plon - angle_lon).abs();
                if d <= orb && best.map(|(b, _)| d < b).unwrap_or(true) {
                    best = Some((d, angle));
                }
            }
            if let Some((d, angle)) = best {
                hits.push(json!({"planet": id, "angle": angle, "orb": py_round(d, 3)}));
            }
        }
        hits.sort_by(|a, b| {
            a["orb"]
                .as_f64()
                .partial_cmp(&b["orb"].as_f64())
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        // 迁移盘 12 宫尖（高纬失效回退 Porphyry，返回结构标注实际使用的制）
        let code = hsys_code(Some(hsys));
        let mut used = code;
        let mut cusps: Option<Vec<Value>> = None;
        match self.sess.houses(self.jd, lat, lon, code, 0) {
            Ok(positions) if positions.fallback.is_none() => {
                cusps = Some(positions.cusps.iter().map(|c| json!(py_round(*c, 3))).collect());
            }
            _ => {
                if let Ok(positions) = self.sess.houses(self.jd, lat, lon, b'O', 0) {
                    used = b'O';
                    cusps = Some(positions.cusps.iter().map(|c| json!(py_round(*c, 3))).collect());
                }
            }
        }
        let mut out = Map::new();
        out.insert("lat".into(), json!(lat));
        out.insert("lon".into(), json!(lon));
        out.insert("orb".into(), json!(orb));
        out.insert("hits".into(), Value::Array(hits));
        let mut reloc = Map::new();
        for (angle, value) in angles {
            reloc.insert(angle.to_string(), json!(py_round(value, 3)));
        }
        out.insert("relocAngles".into(), Value::Object(reloc));
        out.insert("sensitive".into(), Value::Object(sensitive));
        out.insert("hsys".into(), json!(String::from(used as char)));
        out.insert(
            "cusps".into(),
            match cusps {
                Some(values) => Value::Array(values),
                None => Value::Null,
            },
        );
        if let Some(ayan_val) = self.ayan_val {
            out.insert("ayanVal".into(), json!(py_round(ayan_val, 4)));
            let mut sid_angles = Map::new();
            for (angle, value) in angles {
                sid_angles.insert(angle.to_string(), json!(py_round(norm360(value - ayan_val), 3)));
            }
            out.insert("sidAngles".into(), Value::Object(sid_angles));
            out.insert(
                "sidCusps".into(),
                match &out["cusps"] {
                    Value::Array(values) => Value::Array(
                        values
                            .iter()
                            .map(|v| json!(py_round(norm360(v.as_f64().unwrap_or(0.0) - ayan_val), 3)))
                            .collect(),
                    ),
                    _ => Value::Null,
                },
            );
        }
        Value::Object(out)
    }

    // ----- 入口 ------------------------------------------------------------------

    /// `compute()`：完整输出装配。
    pub fn compute(&mut self) -> Result<Value, String> {
        let mut planets = Map::new();
        let mut bodies: Vec<(String, f64, f64)> = Vec::new();
        let mut plon_map: HashMap<&'static str, f64> = HashMap::new();
        for id in self.objlists.clone() {
            let (plon, plat) = self.obj_pos(id);
            let (Some(plon), Some(plat)) = (plon, plat) else {
                continue;
            };
            let (ra, dec) = self.radec(plon, plat);
            bodies.push((id.to_string(), ra, dec));
            plon_map.insert(id, plon);
            let (asc, desc) = self.asc_desc_lines(ra, dec);
            let (ep, wp) = self.east_west_lines(plon);
            let (vtx, avtx) = self.vertex_lines(plon);
            let sid_lon = match self.ayan_val {
                Some(value) => json!(py_round(norm360(plon - value), 4)),
                None => Value::Null,
            };
            let j2000 = if self.pos_type == "j2000" {
                match self.j2000_lon(id) {
                    Some(value) => json!(value),
                    None => Value::Null,
                }
            } else {
                Value::Null
            };
            planets.insert(
                id.to_string(),
                json!({
                    "ra": ra,
                    "decl": dec,
                    "lon": plon,
                    "lat": plat,
                    "sidLon": sid_lon,
                    "j2000Lon": j2000,
                    "zenith": {"lat": dec, "lon": self.mc_lon(ra)},
                    "oob": dec.abs() > self.eps,
                    "lines": {
                        "mc": {"lon": self.mc_lon(ra)},
                        "ic": {"lon": self.ic_lon(ra)},
                        "asc": points_json(&asc),
                        "desc": points_json(&desc),
                        "ls": points_json(&self.local_space(ra, dec)),
                        "lsAz": self.ls_az_alt(ra, dec),
                        "aspects": self.aspect_lines(plon),
                        "vibration": self.vibration_lines(plon),
                        "ep": ep,
                        "wp": wp,
                        "antiscia": self.antiscia_lines(plon),
                        "vertex": points_json(&vtx),
                        "antivertex": points_json(&avtx),
                        "geodetic": self.geodetic_lines(plon),
                        "cusps": if PARAN_OBJECTS.contains(&id) { self.cusp_lines(plon) } else { None },
                    },
                }),
            );
        }

        let (star_lines, star_bodies) = self.star_lines();

        // synastry 双人叠加：B 盘完整四轴线（B 用自己的 gmst） + A×B 交叉/派状。
        let mut second: Option<Value> = None;
        if self.rel_mode == "synastry" {
            if let Some(rel) = &self.rel_data {
                let sub_params = json!({
                    "date": rel.date,
                    "time": rel.time,
                    "zone": rel.zone,
                    "lat": rel.lat,
                    "lon": rel.lon,
                    "mode": self.mode,
                });
                if let Ok(mut sub) = AcgEngine::new(self.sess, &sub_params) {
                    if let Ok(sres) = sub.compute() {
                        let sub_planets = sres["planets"].as_object().cloned().unwrap_or_default();
                        let mut second_planets = Map::new();
                        for (pid, value) in &sub_planets {
                            second_planets.insert(
                                pid.clone(),
                                json!({
                                    "lon": value["lon"],
                                    "lines": {
                                        "mc": value["lines"]["mc"],
                                        "ic": value["lines"]["ic"],
                                        "asc": value["lines"]["asc"],
                                        "desc": value["lines"]["desc"],
                                    },
                                }),
                            );
                        }
                        let b_bodies: Vec<(String, f64, f64)> = sub_planets
                            .iter()
                            .filter(|(pid, _)| PARAN_OBJECTS.contains(&pid.as_str()))
                            .map(|(pid, v)| {
                                (
                                    pid.clone(),
                                    v["ra"].as_f64().unwrap_or(0.0),
                                    v["decl"].as_f64().unwrap_or(0.0),
                                )
                            })
                            .collect();
                        let a_bodies: Vec<(String, f64, f64)> = bodies
                            .iter()
                            .filter(|b| PARAN_OBJECTS.contains(&b.0.as_str()))
                            .cloned()
                            .collect();
                        let rel_crossings = self.rel_crossings(&planets, &second_planets);
                        let rel_parans = self.cross_parans(&a_bodies, &b_bodies);
                        second = Some(json!({
                            "meta": {
                                "gmst": sres["meta"]["gmst"],
                                "birth": sres["meta"]["birth"],
                            },
                            "planets": Value::Object(second_planets),
                            "relCrossings": rel_crossings,
                            "relParans": rel_parans,
                        }));
                    }
                }
            }
        }

        let parans = self.parans(&bodies);
        let planet_bodies: Vec<(String, f64, f64)> = bodies
            .iter()
            .filter(|b| PARAN_OBJECTS.contains(&b.0.as_str()))
            .cloned()
            .collect();
        let star_parans = if self.stars {
            Some(self.star_parans(&star_bodies, &planet_bodies))
        } else {
            None
        };
        let midpoints = self.midpoint_lines(&plon_map, &bodies);
        let geo = self.geo_lines();
        let lots = self.lots_lines();
        let crossings = self.crossings(&planets);
        let ccg = self.ccg_lines();
        let eclipse = crate::acg_eclipse_v314::calculate(self.sess,self.jd,&self.eclipse,
            &self.eclipse_filter,&self.zone_raw);

        Ok(json!({
            "meta": {
                "gmst": self.theta0,
                "obliquity": self.eps,
                "jd": self.jd,
                "birth": self.birth_position,
                "mode": self.mode,
                "lsMode": self.ls_mode,
                "geodetic": self.geodetic,
                "geodeticVar": self.geodetic_var,
                "coord": self.coord,
                "posType": self.pos_type,
                "horizon": self.horizon,
                "nodeType": self.node_type,
                "lilithType": self.lilith_type,
                "asteroids": self.asteroids,
                "draconic": if self.draconic != "off" { json!(self.draconic) } else { Value::Null },
                "harmonic": if self.harmonic_h > 1 { json!(self.harmonic_h) } else { Value::Null },
                "vibration": if self.vibration { json!(true) } else { Value::Null },
                "ayanamsa": if !self.ayanamsa.is_empty() { json!(self.ayanamsa) } else { Value::Null },
                "ayanLabel": ayanamsa_label(&self.ayanamsa),
                "ayanVal": match self.ayan_val { Some(v) => json!(py_round(v, 4)), None => Value::Null },
                "relMode": if !self.rel_mode.is_empty() { json!(self.rel_mode) } else { Value::Null },
                "davison": match &self.davison { Some(v) => v.clone(), None => Value::Null },
            },
            "planets": Value::Object(planets),
            "geo": geo,
            "parans": parans,
            "midpoints": midpoints,
            "lots": lots,
            "crossings": crossings,
            "stars": match star_lines { Some(v) => v, None => Value::Null },
            "starParans": match star_parans { Some(v) => Value::Array(v), None => Value::Null },
            "ccg": match ccg { Some(v) => v, None => Value::Null },
            "eclipse": eclipse,
            "second": match second { Some(v) => v, None => Value::Null },
        }))
    }
}

/// MC/IC 子午线交点求解（`_crossings` 的插值判据）。
fn crossings_inner<F: Fn(&str, &str) -> bool>(
    verts: &[(String, &str, f64)],
    curves: &[(String, &str, Vec<AcgPoint>)],
    allow: F,
) -> Vec<Value> {
    let mut out = Vec::new();
    for (pv, av, lonv) in verts {
        for (pc, ac, pts) in curves {
            if !allow(pv, pc) || pts.is_empty() {
                continue;
            }
            for k in 0..pts.len().saturating_sub(1) {
                let a = pts[k];
                let b = pts[k + 1];
                if norm180(b.lon - a.lon).abs() > 90.0 {
                    continue;
                }
                let la = norm180(a.lon - lonv);
                let lb = norm180(b.lon - lonv);
                if la.abs() < 90.0 && lb.abs() < 90.0 && la * lb <= 0.0 {
                    let denom = la - lb;
                    let t = if denom.abs() > 1e-12 { la / denom } else { 0.0 };
                    let lat = a.lat + t * (b.lat - a.lat);
                    out.push(json!({
                        "lon": py_round(*lonv, 3),
                        "lat": py_round(lat, 3),
                        "a": pv,
                        "aAngle": av,
                        "b": pc,
                        "bAngle": ac,
                    }));
                    break;
                }
            }
        }
    }
    out
}

fn json_points(value: Option<&Value>) -> Vec<AcgPoint> {
    value
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .map(|item| AcgPoint {
                    lat: item["lat"].as_f64().unwrap_or(0.0),
                    lon: item["lon"].as_f64().unwrap_or(0.0),
                })
                .collect()
        })
        .unwrap_or_default()
}

fn ayanamsa_label(key: &str) -> Value {
    if key.is_empty() {
        return Value::Null;
    }
    match ayanamsa_key(key) {
        Some((_, mode)) if (mode as usize) < AYANAMSA_LABELS.len() => {
            json!(AYANAMSA_LABELS[mode as usize])
        }
        _ => Value::Null,
    }
}

/// flatlib `Chart(...).objects` 的黄道位置（SWIEPH+SPEED；South Node = 北交 +180；紫炁 = 公式）。
fn compute_chart_positions(
    sess: &EphemerisSession,
    jd: f64,
    objlists: &[&'static str],
) -> Result<HashMap<&'static str, (f64, f64)>, String> {
    let mut positions = HashMap::new();
    for id in objlists {
        if *id == "Purple Clouds" {
            // flatlib ephem/tools.pcLon
            let res = py_mod(188.6849 + 360.0 * (jd - 2451543.5) / 10226.78132, 360.0);
            let res = if res >= 0.0 { res } else { res + 360.0 };
            positions.insert("Purple Clouds", (res, 0.0));
            continue;
        }
        let body = match *id {
            "Sun" => 0,
            "Moon" => 1,
            "Mercury" => 2,
            "Venus" => 3,
            "Mars" => 4,
            "Jupiter" => 5,
            "Saturn" => 6,
            "Uranus" => 7,
            "Neptune" => 8,
            "Pluto" => 9,
            "Chiron" => 15,
            "North Node" | "South Node" => 10, // MEAN_NODE
            "Dark Moon" => MEAN_APOG,
            _ => continue,
        };
        let xx = match sess.planet(jd, body, FLG_SWIEPH | FLG_SPEED) {
            Ok(xx) => xx,
            // flatlib getObjectList 跳过域外天体（与 ACG 单星降级同语义）。
            Err(_) => continue,
        };
        if *id == "South Node" {
            positions.insert("South Node", (flatlib_norm(xx[0] + 180.0), xx[1]));
        } else {
            positions.insert(id, (xx[0], xx[1]));
        }
    }
    Ok(positions)
}

/// flatlib `Chart(...).angles` 的 ASC/MC（整宫 'W'，flags=0）。
fn compute_chart_angles(
    sess: &EphemerisSession,
    jd: f64,
    lat: f64,
    lon: f64,
) -> Result<(f64, f64), String> {
    let positions = sess.houses(jd, lat, lon, b'W', 0)?;
    Ok((positions.angles[0], positions.angles[1]))
}

#[cfg(test)]
mod v312_acg_calendar_tests {
    use super::*;
    #[test]
    fn acg_cusp_line_targets_match_reference() {
        let result = compute(&json!({
            "date":"1990/01/01", "time":"12:00:00", "zone":"+08:00",
            "lat":"30n00", "lon":"120e00", "ad":1,
            "cuspLines":"1", "hsys":"regiomontanus"
        })).unwrap();
        let planets = result["planets"].as_object().unwrap();
        for id in PARAN_OBJECTS {
            assert!(planets[id]["lines"]["cusps"].is_object(), "{id} should have cusp lines");
        }
        for id in ["North Node", "South Node", "Chiron", "Dark Moon", "Purple Clouds"] {
            assert!(planets[id]["lines"]["cusps"].is_null(), "{id} should not have cusp lines");
        }
    }

    #[test]
    fn davison_midpoint_keeps_the_julian_leap_day() {
        let session = EphemerisSession::new(None).unwrap();
        let engine = AcgEngine::new(&session, &json!({
            "date":"1500/02/28","time":"12:00:00","zone":"+00:00",
            "lat":"30n00","lon":"31e00","relMode":"davison",
            "relDate":"1500/03/01","relTime":"12:00:00","relZone":"+00:00",
            "relLat":"30n00","relLon":"31e00"
        })).unwrap();
        let davison = engine.davison.unwrap();
        assert_eq!(davison["date"], "1500/02/29");
        assert_eq!(davison["time"], "12:00:00");
    }
}

/// 原版入口：`ACGraph(params).compute()`。
pub fn compute(params: &Value) -> Result<Value, String> {
    let map = params.as_object().ok_or("ACG 参数必须是对象")?;
    let session = EphemerisSession::new(session_sidereal_mode(map))?;
    let mut engine = AcgEngine::new(&session, params)?;
    engine.compute()
}

/// 原版 `ACGraph(params).pointReport(clickLat, clickLon, orb, hsys)`（`/location/acgpoint` 引擎侧）。
pub fn point_report(params: &Value, lat: f64, lon: f64, orb: f64, hsys: &str) -> Result<Value, String> {
    let map = params.as_object().ok_or("ACG 参数必须是对象")?;
    let session = EphemerisSession::new(session_sidereal_mode(map))?;
    let engine = AcgEngine::new(&session, params)?;
    Ok(engine.point_report(lat, lon, orb, hsys))
}

// ── `/location/acgpoint`、`/location/acgevent` 端点参数口径（websrv/webacgsrv.py） ──

/// 原版 `float(data[k])`（数字或数字串；缺失/不可解析 → None，调用方给缺省）。
pub fn float_arg(params: &Value, key: &str) -> Option<f64> {
    match params.get(key) {
        Some(Value::Number(n)) => n.as_f64(),
        Some(Value::String(s)) => s.trim().parse::<f64>().ok(),
        Some(Value::Bool(value)) => Some(f64::from(u8::from(*value))),
        _ => None,
    }
}

/// 原版 `_zone_to_hours`：'+08:00' / '-05:30' / '8' / 8.0 / '+0800' → 小时数(float)；
/// 空或不可解析 → 0.0（= UT，旧调用零回归）。
pub fn zone_to_hours(zone: Option<&Value>) -> f64 {
    let Some(value) = zone else { return 0.0 };
    if let Some(n) = value.as_f64() {
        return n;
    }
    if let Some(value) = value.as_bool() { return f64::from(u8::from(value)); }
    let Some(text) = value.as_str() else { return 0.0 };
    let text = text.trim();
    if text.is_empty() {
        return 0.0;
    }
    let sign = if text.starts_with('-') { -1.0 } else { 1.0 };
    let body = text.trim_start_matches(['+', '-']);
    if body.contains(':') {
        let mut parts = body.split(':');
        let hh = parts.next().unwrap();
        let mm = parts.next().unwrap();
        let mm = if mm.is_empty() { "0" } else { mm };
        let (Ok(hh), Ok(mm)) = (hh.trim().parse::<f64>(), mm.trim().parse::<f64>()) else {
            return 0.0;
        };
        return sign * (hh + mm / 60.0);
    }
    if body.len() == 4 && body.bytes().all(|b| b.is_ascii_digit()) {
        let hh: f64 = body[..2].parse().unwrap_or(0.0);
        let mm: f64 = body[2..].parse().unwrap_or(0.0);
        return sign * (hh + mm / 60.0);
    }
    sign * body.parse::<f64>().unwrap_or(0.0)
}

/// Direct AcgSrv operations; transport envelopes and Java filtering live above.
pub fn source_request(action: &str, params: &Value) -> Result<Value, String> {
    let map = params.as_object().ok_or("ACG 参数必须是对象")?;
    match action {
        "acg" => compute(params),
        "acgpoint" => {
            let lat = float_arg(params, "clickLat").ok_or("invalid clickLat")?;
            let lon = float_arg(params, "clickLon").ok_or("invalid clickLon")?;
            let orb = if map.contains_key("orb") { float_arg(params, "orb").ok_or("invalid orb")? } else { 2.0 };
            let house = opt_house_system(map, "whole");
            point_report(params, lat, lon, orb, &house)
        }
        "acgevent" => {
            let kind = opt_str(map, "kind", "solar_eclipse");
            let direction = opt_str(map, "direction", "next");
            let start = (|| -> Option<f64> {
                let raw = opt_str(map, "fromDate", "");
                let text = raw.trim().split(' ').next()?.replace('/', "-");
                let fields = text.trim_start_matches('-').split('-').collect::<Vec<_>>();
                let mut year = fields.first()?.trim().parse::<i32>().ok()?;
                let month = fields.get(1)?.trim().parse::<u32>().ok()?;
                let day = fields.get(2)?.trim().parse::<u32>().ok()?;
                if year == 0 { return None; }
                let ad = match map.get("ad") {
                    None | Some(Value::Null) | Some(Value::Bool(false)) => 1,
                    Some(Value::Bool(true)) => 1,
                    Some(Value::Number(value)) => {
                        let value = value.as_f64()?;
                        if value == 0.0 { 1 } else { value as i64 }
                    }
                    Some(Value::String(value)) if value.is_empty() => 1,
                    Some(Value::String(value)) => value.trim().parse::<i64>().ok()?,
                    _ => return None,
                };
                if text.starts_with('-') || ad < 0 { year = -year.abs(); }
                Some(ephemeris::civil_calendar::julday_display(year, month, day, 12.0))
            })().unwrap_or_else(|| ephemeris::civil_calendar::julday(2026, 1, 1, 0.0));
            let session = EphemerisSession::new(None)?;
            let Some(jd) = find_mundane_event(&session, &kind, start, &direction) else {
                return Ok(json!({"err":"not found"}));
            };
            let zone = zone_to_hours(map.get("zone"));
            let local = ephemeris::civil_calendar::parts_from_jd(jd + zone / 24.0);
            Ok(json!({"kind":kind,"jd":py_round(jd,6),
                "date":ephemeris::civil_calendar::format_display_date(
                    local["year"].as_i64().unwrap() as i32, local["month"].as_u64().unwrap() as u32,
                    local["day"].as_u64().unwrap() as u32, '/'),
                "time":local["time"],"zone":if zone != 0.0 {
                    map.get("zone").cloned().unwrap_or(Value::Null)
                } else { json!("+00:00") }}))
        }
        _ => Err("unknown ACG operation".into()),
    }
}
