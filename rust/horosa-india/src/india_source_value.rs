//! Python source scalar and object-attribute semantics for focused India ports.
use serde_json::Value;
mod unicode {
    include!("python_unicode14.rs");
}
pub fn truth(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64() != Some(0.),
        Value::String(s) => !s.is_empty(),
        Value::Array(a) => !a.is_empty(),
        Value::Object(o) => !o.is_empty(),
    }
}
pub fn repr(v: &Value) -> String {
    match v {
        Value::Null => "None".into(),
        Value::Bool(b) => if *b { "True" } else { "False" }.into(),
        Value::String(s) => {
            let quote = if s.contains('\'') && !s.contains('"') {
                '"'
            } else {
                '\''
            };
            let mut out = String::new();
            out.push(quote);
            for ch in s.chars() {
                match ch {
                    '\\' => out.push_str("\\\\"),
                    '\n' => out.push_str("\\n"),
                    '\r' => out.push_str("\\r"),
                    '\t' => out.push_str("\\t"),
                    ch if ch == quote => {
                        out.push('\\');
                        out.push(ch)
                    }
                    ch if unicode::NON_PRINTABLE_RANGES
                        .binary_search_by(|(a, b)| {
                            let cp = ch as u32;
                            if cp < *a {
                                std::cmp::Ordering::Greater
                            } else if cp > *b {
                                std::cmp::Ordering::Less
                            } else {
                                std::cmp::Ordering::Equal
                            }
                        })
                        .is_ok() =>
                    {
                        let cp = ch as u32;
                        if cp <= 255 {
                            out.push_str(&format!("\\x{cp:02x}"))
                        } else if cp <= 65535 {
                            out.push_str(&format!("\\u{cp:04x}"))
                        } else {
                            out.push_str(&format!("\\U{cp:08x}"))
                        }
                    }
                    ch => out.push(ch),
                }
            }
            out.push(quote);
            out
        }
        Value::Array(a) => format!("[{}]", a.iter().map(repr).collect::<Vec<_>>().join(", ")),
        Value::Object(o) => format!(
            "{{{}}}",
            o.iter()
                .map(|(k, v)| format!("{}: {}", repr(&Value::String(k.clone())), repr(v)))
                .collect::<Vec<_>>()
                .join(", ")
        ),
        Value::Number(n) => n.to_string(),
    }
}
pub fn float(v: &Value) -> Result<f64, String> {
    if let Some(n) = v.as_f64() {
        return Ok(n);
    }
    if let Some(b) = v.as_bool() {
        return Ok(if b { 1. } else { 0. });
    }
    if let Some(s) = v.as_str() {
        if let Some(raw) = crate::india_varga::normalize_python_numeric_string(s) {
            if let Ok(v) = raw.parse::<f64>() {
                return Ok(v);
            }
        }
        return Err(format!("could not convert string to float: {}", repr(v)));
    }
    // serde_json arbitrary_precision retains Python-sized JSON integers that
    // cannot be represented as f64. Python's float(big_int) reports overflow,
    // not a dictionary type error.
    if v.is_number() {
        return Err("int too large to convert to float".into());
    }
    Err(format!(
        "float() argument must be a string or a real number, not '{}'",
        if v.is_null() {
            "NoneType"
        } else if v.is_array() {
            "list"
        } else {
            "dict"
        }
    ))
}
pub fn attr<'a>(o: &'a Value, key: &str) -> Result<&'a Value, String> {
    o.get(key).ok_or_else(|| {
        format!(
            "'{}' object has no attribute '{key}'",
            if ["Asc", "MC", "Desc", "IC"].iter().any(|id| o["id"] == *id) {
                "GenericObject"
            } else {
                "Object"
            }
        )
    })
}
pub fn hashable(v: &Value) -> Result<(), String> {
    if v.is_array() {
        Err("unhashable type: 'list'".into())
    } else if v.is_object() {
        Err("unhashable type: 'dict'".into())
    } else {
        Ok(())
    }
}
pub fn int_float(v: f64) -> Result<i64, String> {
    if v.is_nan() {
        Err("cannot convert float NaN to integer".into())
    } else if v.is_infinite() {
        Err("cannot convert float infinity to integer".into())
    } else {
        Ok(v.trunc() as i64)
    }
}
pub fn integer_decimal(raw: &str) -> Option<String> {
    let normalized = crate::india_varga::normalize_python_numeric_string(raw)?;
    let digits = normalized
        .strip_prefix('-')
        .or_else(|| normalized.strip_prefix('+'))
        .unwrap_or(&normalized);
    if digits.is_empty() || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    // CPython 3.11 rejects conversion of decimal text longer than its
    // default 4300-digit safety limit. A failed House number conversion
    // must fall back to its geometric house, not preserve a fake 4301-digit
    // palace identifier in analysis evidence.
    if digits.len() > 4300 {
        return None;
    }
    let digits = digits.trim_start_matches('0');
    if digits.is_empty() {
        return Some("0".into());
    }
    Some(format!(
        "{}{}",
        if normalized.starts_with('-') { "-" } else { "" },
        digits
    ))
}
