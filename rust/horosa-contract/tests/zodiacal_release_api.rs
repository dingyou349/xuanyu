//! Source-recorded `/predict/zr` request and complete result contracts.
//! `backend-zodiacal-release-record-oracle.py` runs the reference handler,
//! PerChart and ZR recursion unchanged; no result comes from this Rust code.
#[path = "../src/zodiacal_release_api.rs"]
mod zodiacal_release_api;

use flate2::read::GzDecoder;
use serde_json::{json, Value};
use std::sync::OnceLock;

fn source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let data = include_bytes!("../test-data/backend-zodiacal-release-original.json.gz");
        serde_json::from_reader(GzDecoder::new(&data[..])).expect("original ZR source recording")
    })
}

fn compare(expected: &Value, actual: &Value, path: &str) -> Option<String> {
    match (expected, actual) {
        (Value::Object(expected), Value::Object(actual)) => {
            if expected.len() != actual.len() {
                return Some(format!("{path}: different object keys"));
            }
            for (key, expected) in expected {
                let next = format!("{path}.{key}");
                let Some(actual) = actual.get(key) else {
                    return Some(format!("{next}: missing"));
                };
                if let Some(diff) = compare(expected, actual, &next) {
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
                .find_map(|(i, (a, b))| compare(a, b, &format!("{path}[{i}]")))
        }
        (Value::Number(expected), Value::Number(actual)) => {
            let (a, b) = (expected.as_f64().unwrap(), actual.as_f64().unwrap());
            ((a - b).abs() > 1e-8).then(|| format!("{path}: expected {a}, got {b}"))
        }
        _ if expected == actual => None,
        _ => Some(format!("{path}: expected {expected}, got {actual}")),
    }
}

#[test]
fn complete_release_trees_match_original_handler_for_each_recorded_request() {
    let mut successes = 0;
    let mut failures = Vec::new();
    for case in source()["cases"].as_array().unwrap() {
        if case["expected"].get("err").is_some() {
            continue;
        }
        successes += 1;
        let name = case["name"].as_str().unwrap();
        match zodiacal_release_api::calculate(&case["request"]) {
            Ok(actual) => {
                if let Some(diff) = compare(&case["expected"], &actual, "result") {
                    failures.push(format!("{name}: {diff}"));
                }
            }
            Err(error) => failures.push(format!("{name}: unexpected error {error}")),
        }
    }
    assert!(successes >= 25, "missing source cases");
    assert!(
        failures.is_empty(),
        "original ZR differences:\n{}",
        failures.join("\n")
    );
}

#[test]
fn source_invalid_requests_fail_without_fabricating_a_release_tree() {
    let mut errors = 0;
    for case in source()["cases"].as_array().unwrap() {
        if case["expected"].get("err").is_none() {
            continue;
        }
        errors += 1;
        assert!(
            zodiacal_release_api::calculate(&case["request"]).is_err(),
            "{}: original handler rejected {}",
            case["name"],
            case["request"]
        );
    }
    assert!(errors >= 6, "missing source error cases");
    for invalid in [json!(null), json!([]), json!(42), json!("bad")] {
        assert!(
            zodiacal_release_api::calculate(&invalid).is_err(),
            "{invalid}"
        );
    }
}

#[test]
fn source_default_sign_depends_on_the_actual_chart_fortune() {
    let cases = source()["cases"].as_array().unwrap();
    let day = cases
        .iter()
        .find(|case| case["name"] == "default-fortune-all-levels")
        .unwrap();
    let night = cases
        .iter()
        .find(|case| case["name"] == "default-fortune-night")
        .unwrap();
    for case in [day, night] {
        let actual = zodiacal_release_api::calculate(&case["request"]).unwrap();
        assert_eq!(
            actual["zr"][0]["sign"], case["expected"]["zr"][0]["sign"],
            "{}",
            case["name"]
        );
    }
    assert_ne!(
        day["expected"]["zr"][0]["sign"], night["expected"]["zr"][0]["sign"],
        "the independent recordings must distinguish the two source charts"
    );
}

#[test]
fn source_keeps_decimal_coordinates_and_ignores_nested_options() {
    let cases = source()["cases"].as_array().unwrap();
    let find = |name: &str| cases.iter().find(|case| case["name"] == name).unwrap();
    let exact = find("decimal-fortune-boundary");
    let quantized = find("quantized-fortune-boundary");
    assert_eq!(exact["expected"]["zr"][0]["sign"], "Taurus");
    assert_eq!(quantized["expected"]["zr"][0]["sign"], "Gemini");
    for case in [exact, quantized, find("nested-options-ignored")] {
        let actual = zodiacal_release_api::calculate(&case["request"]).unwrap();
        assert_eq!(
            actual["zr"][0]["sign"], case["expected"]["zr"][0]["sign"],
            "{}",
            case["name"]
        );
    }
}

#[test]
fn numeric_offsets_keep_source_precision_at_local_midnight() {
    let cases = source()["cases"].as_array().unwrap();
    for name in [
        "numeric-zone-5.51-midnight",
        "numeric-zone-5.504-midnight",
        "numeric-zone-negative-5.51-midnight",
    ] {
        let case = cases.iter().find(|case| case["name"] == name)
            .unwrap_or_else(|| panic!("missing independently recorded case {name}"));
        let actual = zodiacal_release_api::calculate(&case["request"])
            .unwrap_or_else(|error| panic!("{name}: {error}"));
        assert!(compare(&case["expected"], &actual, name).is_none(),
            "{}", compare(&case["expected"], &actual, name).unwrap());
    }
}
