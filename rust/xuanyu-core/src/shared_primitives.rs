//! 跨 crate 复用的基础常量与纯辅助函数（零新依赖，保持与参考端完全一致的语义）。

use serde_json::Value;

/// 十天干。
pub const STEMS: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];

/// 十二地支。
pub const BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];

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

/// 七政传统天文序（Sun..Saturn）。
pub const SEVEN_PLANETS: [&str; 7] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
];

/// 印度/曜序七政（Sun, Moon, Mars..Saturn）。
pub const SEVEN_WEEKDAY_PLANETS: [&str; 7] = [
    "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn",
];

/// 将任意角度归一化到 `[0, 360)`，规范 `-0.0` 并保持 `NaN` 透传。
#[inline]
pub fn norm360(value: f64) -> f64 {
    if !value.is_finite() {
        return value;
    }
    let wrapped = value.rem_euclid(360.0);
    if wrapped == 360.0 || wrapped == 0.0 {
        0.0
    } else {
        wrapped
    }
}

/// JavaScript 语义真值：`[]` / `{}` 仍为真，仅 `null`、`false`、`0`/`NaN`、`""` 为假。
#[inline]
pub fn truthy_js(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64().is_some_and(|v| v != 0.0 && !v.is_nan()),
        Value::String(s) => !s.is_empty(),
        Value::Array(_) | Value::Object(_) => true,
    }
}

/// Python 语义真值：空数组与空对象亦为假。
#[inline]
pub fn truthy_py(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64().is_some_and(|v| v != 0.0 && !v.is_nan()),
        Value::String(s) => !s.is_empty(),
        Value::Array(a) => !a.is_empty(),
        Value::Object(o) => !o.is_empty(),
    }
}

/// 递归比较两个 JSON 值并返回首个差异路径与摘要（用于测试与对照断言）。
pub fn json_first_difference(
    expected: &Value,
    actual: &Value,
    path: &str,
    float_tolerance: Option<f64>,
) -> Option<String> {
    match (expected, actual) {
        (Value::Object(e), Value::Object(a)) => {
            for key in e.keys().chain(a.keys()) {
                if !e.contains_key(key) || !a.contains_key(key) {
                    return Some(format!("{path}/{key}: key missing on one side"));
                }
                if let Some(diff) = json_first_difference(
                    &e[key],
                    &a[key],
                    &format!("{path}/{key}"),
                    float_tolerance,
                ) {
                    return Some(diff);
                }
            }
            None
        }
        (Value::Array(e), Value::Array(a)) => {
            if e.len() != a.len() {
                return Some(format!(
                    "{path}: expected {} items, got {}",
                    e.len(),
                    a.len()
                ));
            }
            e.iter().zip(a).enumerate().find_map(|(i, (left, right))| {
                json_first_difference(left, right, &format!("{path}/{i}"), float_tolerance)
            })
        }
        (Value::Number(e), Value::Number(a)) if float_tolerance.is_some() => {
            let tol = float_tolerance.unwrap_or(0.0);
            match (e.as_f64(), a.as_f64()) {
                (Some(ev), Some(av)) if (ev - av).abs() <= tol => None,
                _ => Some(format!("{path}: expected {expected}, got {actual}")),
            }
        }
        _ if expected == actual => None,
        _ => {
            let brief = |v: &Value| v.to_string().chars().take(200).collect::<String>();
            Some(format!(
                "{path}: expected {}, got {}",
                brief(expected),
                brief(actual)
            ))
        }
    }
}
