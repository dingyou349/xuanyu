//! Full responses recorded independently from the installed Java service.
use astrostudycn::bazi_birth;

use serde_json::Value;
use std::io::Read;

fn difference(expected: &Value, actual: &Value, path: &str) -> Option<String> {
    match (expected, actual) {
        (Value::Object(expected), Value::Object(actual)) => {
            for key in expected.keys().chain(actual.keys()) {
                if !expected.contains_key(key) || !actual.contains_key(key) {
                    return Some(format!("{path}.{key}: key missing on one side"));
                }
                if let Some(diff) =
                    difference(&expected[key], &actual[key], &format!("{path}.{key}"))
                {
                    return Some(diff);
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
                .find_map(|(index, (a, b))| difference(a, b, &format!("{path}[{index}]")))
        }
        // JSON numbers do not carry an integer/float type distinction. Compare
        // their numerical value exactly (no rounding tolerance), so 0 and 0.0
        // cannot hide the next genuinely different field.
        (Value::Number(expected), Value::Number(actual))
            if expected
                .as_f64()
                .zip(actual.as_f64())
                .is_some_and(|(a, b)| a == b) =>
        {
            None
        }
        _ if expected == actual => None,
        _ => Some(format!("{path}: expected {expected}, got {actual}")),
    }
}

#[test]
fn birth_matches_original_java_service() {
    let mut uncompressed = String::new();
    flate2::read::GzDecoder::new(
        &include_bytes!("../test-data/backend-bazi-birth-original.json.gz")[..],
    )
    .read_to_string(&mut uncompressed)
    .expect("unpack reference oracle");
    let fixture: Value = serde_json::from_str(&uncompressed).expect("reference oracle JSON");
    let cases = fixture["cases"].as_array().unwrap();
    assert!(cases.len() >= 38, "reference cases missing");
    let mut failures = Vec::new();
    for case in cases {
        let id = case["id"].as_str().unwrap();
        match (case.get("error"), bazi_birth::legacy(&case["request"])) {
            (Some(error), Err(actual)) => {
                let expected = error["message"].as_str().unwrap();
                if !actual.contains(expected) {
                    failures.push(format!("{id}: expected error {expected}, got {actual}"));
                }
            }
            (Some(error), Ok(_)) => failures.push(format!("{id}: expected error {error}")),
            (None, Ok(actual)) => {
                if let Some(diff) = difference(&case["expected"], &actual, "result") {
                    failures.push(format!("{id}: {diff}"));
                }
            }
            (None, Err(error)) => failures.push(format!("{id}: {error}")),
        }
    }
    assert!(
        failures.is_empty(),
        "reference differences:\n{}",
        failures.join("\n")
    );
}
