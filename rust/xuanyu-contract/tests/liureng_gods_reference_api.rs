use xuanyu_contract::liureng_gods_reference_api as reference_api;
use flate2::read::GzDecoder;
use serde_json::{json, Value};
use std::io::Read;

fn brief(value: &Value) -> String {
    value.to_string().chars().take(100).collect()
}

fn difference(expected: &Value, actual: &Value, path: &str) -> Option<String> {
    match (expected, actual) {
        (Value::Object(left), Value::Object(right)) => {
            for (key, value) in left {
                let next = format!("{path}/{key}");
                match right.get(key) {
                    Some(other) => if let Some(diff) = difference(value, other, &next) { return Some(diff); },
                    None => return Some(format!("{next}: missing")),
                }
            }
            right.keys().find(|key| !left.contains_key(*key)).map(|key| format!("{path}/{key}: unexpected"))
        }
        (Value::Array(left), Value::Array(right)) => {
            if left.len() != right.len() {
                return Some(format!("{path}: length {} != {}", right.len(), left.len()));
            }
            for (index, (a, b)) in left.iter().zip(right).enumerate() {
                if let Some(diff) = difference(a, b, &format!("{path}/{index}")) { return Some(diff); }
            }
            None
        }
        (Value::Number(_), Value::Number(_)) if expected.as_f64() == actual.as_f64() => None,
        _ if expected == actual => None,
        _ => Some(format!("{path}: actual {} != reference {}", brief(actual), brief(expected))),
    }
}

#[test]
fn flat_api_matches_all_81_reference_responses_or_rejects_reference_errors() {
    let mut text = String::new();
    GzDecoder::new(&include_bytes!("../test-data/backend-liureng-gods-original.json.gz")[..])
        .read_to_string(&mut text).unwrap();
    let fixture: Value = serde_json::from_str(&text).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 81);

    let mut successes = 0;
    let mut failures = 0;
    let mut differences = Vec::new();
    for case in cases {
        let id = case["id"].as_str().unwrap();
        let original: Value = serde_json::from_str(case["responseJson"].as_str().unwrap()).unwrap();
        assert_eq!(original["ResultCode"], case["code"], "{id}: reference status");
        let result = reference_api::calculate(&case["request"]);
        let mismatch = if case["code"] == 0 {
            successes += 1;
            match result {
                Ok(actual) => difference(&original["Result"], &actual, "Result"),
                Err(err) => Some(format!("unexpected error: {err:?}")),
            }
        } else {
            failures += 1;
            result.ok().map(|value| format!("reference error returned success: {}", brief(&value)))
        };
        if let Some(mismatch) = mismatch {
            differences.push(format!("{id}: {mismatch}"));
        }
    }
    assert_eq!((successes, failures), (73, 8));
    assert!(differences.is_empty(), "{} mismatches; first examples:\n{}", differences.len(), differences.iter().take(12).cloned().collect::<Vec<_>>().join("\n"));
}

#[test]
fn flat_api_matches_reference_time_algorithms_at_civil_date_boundaries() {
    let mut text = String::new();
    GzDecoder::new(&include_bytes!("../test-data/backend-liureng-gods-algorithms-original.json.gz")[..])
        .read_to_string(&mut text).unwrap();
    let fixture: Value = serde_json::from_str(&text).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 12);
    let mut differences = Vec::new();
    for algorithm in 0..=3 {
        for family in ["early-cross-day", "late-cross-day", "julian-leap"] {
            let id = format!("{family}-{algorithm}");
            let case = cases.iter().find(|case| case["id"] == id)
                .unwrap_or_else(|| panic!("missing reference case {id}"));
            assert_eq!(case["request"]["timeAlg"], algorithm, "{id}: algorithm");
            assert_eq!(case["code"], 0, "{id}: source request must succeed");
            let original: Value = serde_json::from_str(case["responseJson"].as_str().unwrap()).unwrap();
            assert_eq!(original["ResultCode"], 0, "{id}: recorded result status");
            match reference_api::calculate(&case["request"]) {
                Ok(actual) => if let Some(diff) = difference(&original["Result"], &actual, "Result") {
                    differences.push(format!("{id}: {diff}"));
                },
                Err(error) => differences.push(format!("{id}: unexpected error: {error}")),
            }
        }
    }
    assert!(differences.is_empty(), "reference time algorithm differences:\n{}", differences.join("\n"));
}

#[test]
fn flat_api_rejects_missing_or_malformed_base_parameters() {
    for input in [Value::Null, json!({}), json!({"date": null, "time": "12:30:00", "zone": "+08:00", "lat": "30n00", "lon": "120e00"})] {
        assert!(reference_api::calculate(&input).is_err(), "invalid request must not fabricate a result: {input}");
    }
}
