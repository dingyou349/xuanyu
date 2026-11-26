//! Reference service request parameter normalization.

use serde_json::Value;

fn text(value: &Value) -> String {
    match value {
        Value::Null => "None".to_owned(),
        Value::Bool(true) => "True".to_owned(),
        Value::Bool(false) => "False".to_owned(),
        Value::String(s) => s.clone(),
        other => other.to_string(),
    }
}

pub(super) fn str_param(payload: &Value, key: &str) -> Option<String> {
    let value = payload.get(key)?;
    if value.is_null() {
        return None;
    }
    let value = text(value).trim().to_owned();
    (!value.is_empty()).then_some(value)
}

pub(super) fn int_param(payload: &Value, key: &str) -> Option<i64> {
    match payload.get(key)? {
        Value::Bool(v) => Some(i64::from(*v)),
        Value::Number(n) => n.as_i64().or_else(|| {
            let v = n.as_f64()?;
            (v.is_finite() && v >= i64::MIN as f64 && v < -(i64::MIN as f64))
                .then(|| v.trunc() as i64)
        }),
        Value::String(s) => s.trim().parse().ok(),
        _ => None,
    }
}

pub(super) fn bool_param(payload: &Value, key: &str) -> Option<bool> {
    match payload.get(key)? {
        Value::Null => None,
        Value::Bool(v) => Some(*v),
        value => match text(value).trim().to_ascii_lowercase().as_str() {
            "1" | "true" | "yes" | "y" | "on" => Some(true),
            "0" | "false" | "no" | "n" | "off" => Some(false),
            _ => None,
        },
    }
}

pub(super) fn list_param(payload: &Value, key: &str) -> Option<Vec<String>> {
    let value = payload.get(key)?;
    if value.is_null() {
        return None;
    }
    let pieces: Vec<String> = if let Value::Array(values) = value {
        values.iter().map(text).collect()
    } else {
        text(value)
            .split([';', '；', '、', '，', ','])
            .map(str::to_owned)
            .collect()
    };
    let mut result = Vec::new();
    for item in pieces {
        let item = item.trim();
        if !item.is_empty() && !result.iter().any(|old| old == item) {
            result.push(item.to_owned());
        }
    }
    (!result.is_empty()).then_some(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn normalizes_reference_service_parameters() {
        let request = json!({
            "page": " 4 ", "size": 3.8, "selected": " YES ", "unknown": "maybe",
            "dynasty": "唐； 宋、唐,明，宋", "history": ["史记", " 史记 ", "汉书"],
            "empty": "  "
        });
        assert_eq!(int_param(&request, "page"), Some(4));
        assert_eq!(int_param(&request, "size"), Some(3));
        assert_eq!(bool_param(&request, "selected"), Some(true));
        assert_eq!(bool_param(&request, "unknown"), None);
        assert_eq!(str_param(&request, "empty"), None);
        assert_eq!(
            list_param(&request, "dynasty"),
            Some(vec!["唐".into(), "宋".into(), "明".into()])
        );
        assert_eq!(
            list_param(&request, "history"),
            Some(vec!["史记".into(), "汉书".into()])
        );
    }
}
