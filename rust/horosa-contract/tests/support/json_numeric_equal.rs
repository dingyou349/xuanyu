//! Strict JSON structural comparison with mathematically equal JSON numbers.
pub(super) fn assert_same(left: &serde_json::Value, right: &serde_json::Value, path: &str) {
    use serde_json::Value;
    match (left, right) {
        (Value::Number(a), Value::Number(b)) => {
            let left = a.as_f64().filter(|value| value.is_finite()).expect("finite source number");
            let right = b.as_f64().filter(|value| value.is_finite()).expect("finite recorded number");
            assert_eq!(left, right, "numeric source mismatch at {path}");
        }
        (Value::Array(a), Value::Array(b)) => {
            assert_eq!(a.len(), b.len(), "array source mismatch at {path}");
            for (index, (x, y)) in a.iter().zip(b).enumerate() { assert_same(x, y, &format!("{path}/{index}")); }
        }
        (Value::Object(a), Value::Object(b)) => {
            assert_eq!(a.len(), b.len(), "object source mismatch at {path}");
            for (key, value) in a {
                let next = format!("{path}/{}", key.replace('~', "~0").replace('/', "~1"));
                assert_same(value, b.get(key).unwrap_or_else(|| panic!("missing source field {next}")), &next);
            }
        }
        _ => assert_eq!(left, right, "source mismatch at {path}"),
    }
}
