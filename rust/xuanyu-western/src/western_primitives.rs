//! 跨模块复用的西方占星基础常量与角度归一化纯函数（无额外依赖）。
use serde_json::Value;

/// 黄道十二星座英文名（Aries 起）。
pub const SIGNS: [&str; 12] = [
    "Aries",
    "Taurus",
    "Gemini",
    "Cancer",
    "Leo",
    "Virgo",
    "Libra",
    "Scorpio",
    "Sagittarius",
    "Capricorn",
    "Aquarius",
    "Pisces",
];

/// 古典七政（日、月、水、金、火、木、土）。
pub const SEVEN: [&str; 7] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
];

/// 黄道十二宫传统守护星（白羊起：火星..木星）。
pub(crate) const SIGN_RULERS: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Saturn", "Jupiter",
];

/// 角度归一化到 `[0, 360)`（`rem_euclid` 语义）。
#[inline]
pub(crate) fn norm360(x: f64) -> f64 {
    x.rem_euclid(360.0)
}

/// 角度归一化到 `[-180, 180)`（`(x + 180).rem_euclid(360) - 180`）。
#[inline]
pub(crate) fn norm180(x: f64) -> f64 {
    (x + 180.0).rem_euclid(360.0) - 180.0
}

/// CPython `%`（地板取模；结果符号随除数）。
#[inline]
pub(crate) fn py_mod(x: f64, m: f64) -> f64 {
    let r = x % m;
    if r != 0.0 {
        if (m < 0.0) != (r < 0.0) {
            r + m
        } else {
            r
        }
    } else {
        0.0f64.copysign(m)
    }
}

/// CPython `round(x, digits)`（十进制定点半数取偶）。
pub(crate) fn py_round_digits(x: f64, digits: usize) -> f64 {
    if !x.is_finite() {
        return x;
    }
    let text = format!("{x:.digits$}");
    text.parse::<f64>().unwrap_or(x)
}

/// Python `float(value)`（不可解析返回 `None`；bool 视为 `0.0`/`1.0`）。
pub(crate) fn py_float(value: &Value) -> Option<f64> {
    match value {
        Value::Number(number) => number.as_f64(),
        Value::String(text) => text.trim().parse::<f64>().ok(),
        Value::Bool(flag) => Some(if *flag { 1.0 } else { 0.0 }),
        _ => None,
    }
}

/// 时区串转小时偏移（`'+08:00'` → `8.0`；`'-05:30'` → `-5.5`）。
pub(crate) fn zone_value(zone: &str) -> f64 {
    let text = if zone.trim().is_empty() { "+00:00" } else { zone };
    let sign = if text.starts_with('-') { -1.0 } else { 1.0 };
    let body = text.trim_start_matches(['+', '-']);
    let mut parts = body.split(':');
    let hours: f64 = parts.next().and_then(|p| p.trim().parse().ok()).unwrap_or(0.0);
    let minutes: f64 = parts.next().and_then(|p| p.trim().parse().ok()).unwrap_or(0.0);
    sign * (hours + minutes / 60.0)
}
