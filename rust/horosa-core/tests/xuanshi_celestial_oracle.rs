//! Oracle is recorded from the reference implementation and the full public
//! SQLite bundle, not the browser's abridged fallback files.
use horosa_core::xuanshi::handle_xuanshi_rpc;
use serde_json::Value;

fn first_difference(expected: &Value, actual: &Value, path: &str) -> Option<String> {
    match (expected, actual) {
        (Value::Object(expected), Value::Object(actual)) => {
            for (key, value) in expected {
                let child = format!("{path}.{key}");
                match actual.get(key) {
                    Some(actual_value) => {
                        if let Some(diff) = first_difference(value, actual_value, &child) {
                            return Some(diff);
                        }
                    }
                    None => return Some(format!("{child}: missing from actual")),
                }
            }
            for key in actual.keys() {
                if !expected.contains_key(key) {
                    return Some(format!("{path}.{key}: unexpected in actual"));
                }
            }
            None
        }
        (Value::Array(expected), Value::Array(actual)) => {
            if expected.len() != actual.len() {
                return Some(format!(
                    "{path}: expected {} items, got {}",
                    expected.len(),
                    actual.len()
                ));
            }
            expected
                .iter()
                .zip(actual)
                .enumerate()
                .find_map(|(i, (a, b))| first_difference(a, b, &format!("{path}[{i}]")))
        }
        _ if expected == actual => None,
        _ => Some(format!("{path}: expected {expected}, got {actual}")),
    }
}

#[test]
fn celestial_actions_match_complete_reference_database() {
    let fixture: Value =
        serde_json::from_str(include_str!("fixtures/xuanshi-celestial-oracle.json"))
            .expect("valid reference oracle");
    let cases = fixture["cases"].as_array().expect("reference cases");
    let mut differences = Vec::new();
    for case in cases {
        let name = case["name"].as_str().unwrap();
        let action = case["action"].as_str().unwrap();
        match handle_xuanshi_rpc(action, &case["payload"]) {
            Ok(actual) => {
                if let Some(diff) = first_difference(&case["expected"], &actual, "$") {
                    differences.push(format!("{name}: {diff}"));
                }
            }
            Err(err) => differences.push(format!("{name}: {err}")),
        }
    }
    assert!(
        differences.is_empty(),
        "reference differences:\n{}",
        differences.join("\n")
    );
}
