use flate2::read::GzDecoder;
use horosa_contract::qimen_reference_api;
use serde_json::{json, Value};
use std::io::Read;

#[test]
fn flat_year_uses_source_defaults_without_requiring_a_chart_or_location() {
    let got = qimen_reference_api::calculate(&json!({"year": 1990}))
        .expect("a flat year with default month, day and time must calculate");
    assert_eq!(got["source"], "kinqimen");
    assert_eq!(got["engine"], "kinqimen");
    assert_eq!(got["mode"], "hour");
    assert_eq!(got["dateStr"], "");
    assert_eq!(got["timeStr"], "");
    assert_eq!(got["qijuMethod"], "zhirun");
    assert_eq!(got["option"], 2);
    assert_eq!(got["school"], "转盘");
    assert_eq!(
        got["capabilities"]["modes"],
        json!(["year", "hour", "minute", "golden", "overall"])
    );
    assert_eq!(got["capabilities"]["methods"], json!(["chaibu", "zhirun"]));
}

#[test]
fn missing_year_reports_reference_failure() {
    let err = qimen_reference_api::calculate(&json!({})).unwrap_err();
    assert_eq!(err, "qimen calculation failed");
}

/// JSON object keys are unordered; arrays, strings, scalar types and every
/// field are compared exactly, including all four source pan objects.
fn first_difference(expected: &Value, actual: &Value, path: &str) -> Option<String> {
    match (expected, actual) {
        (Value::Object(want), Value::Object(got)) => {
            for (key, value) in want {
                let next = format!("{path}.{key}");
                match got.get(key) {
                    Some(actual) => {
                        if let Some(diff) = first_difference(value, actual, &next) {
                            return Some(diff);
                        }
                    }
                    None => return Some(format!("{next}: missing field")),
                }
            }
            for key in got.keys() {
                if !want.contains_key(key) {
                    return Some(format!("{path}.{key}: unexpected field"));
                }
            }
            None
        }
        (Value::Array(want), Value::Array(got)) => {
            if want.len() != got.len() {
                return Some(format!(
                    "{path}: expected {} entries, got {}",
                    want.len(),
                    got.len()
                ));
            }
            for (index, (value, actual)) in want.iter().zip(got).enumerate() {
                if let Some(diff) = first_difference(value, actual, &format!("{path}[{index}]")) {
                    return Some(diff);
                }
            }
            None
        }
        _ if expected == actual => None,
        _ => {
            let brief = |v: &Value| {
                serde_json::to_string(v)
                    .unwrap()
                    .chars()
                    .take(180)
                    .collect::<String>()
            };
            Some(format!(
                "{path}: expected {}, got {}",
                brief(expected),
                brief(actual)
            ))
        }
    }
}

fn replay_cases(fixture_bytes: &[u8], category: &str) {
    let mut raw = String::new();
    GzDecoder::new(fixture_bytes)
        .read_to_string(&mut raw)
        .unwrap();
    let fixture: Value = serde_json::from_str(&raw).unwrap();
    let cases: Vec<_> = fixture["cases"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|case| case["category"] == category)
        .collect();
    assert!(!cases.is_empty(), "missing reference cases for {category}");
    let mut failures = Vec::new();
    for case in cases {
        let id = case["id"].as_str().unwrap();
        let response: Value = serde_json::from_str(case["responseJson"].as_str().unwrap()).unwrap();
        assert_eq!(
            response["ResultCode"], case["code"],
            "{id}: recorded response code"
        );
        assert_eq!(case["http"], 200, "{id}: reference transport status");
        let actual = qimen_reference_api::calculate(&case["request"]);
        match (case["code"] == 0, actual) {
            (true, Ok(actual)) => {
                if let Some(diff) = first_difference(&response["Result"], &actual, "Result") {
                    failures.push(format!("{id}: {diff}"));
                }
            }
            (true, Err(error)) => failures.push(format!("{id}: unexpected error {error}")),
            (false, Err(error)) if Some(error.as_str()) == response["Result"].as_str() => {}
            (false, Err(error)) => failures.push(format!("{id}: unexpected error {error}")),
            (false, Ok(_)) => failures.push(format!("{id}: expected source failure")),
        }
    }
    assert!(
        failures.is_empty(),
        "{} mismatched {category} cases:\n{}",
        failures.len(),
        failures.join("\n")
    );
}

fn reference_cases(category: &str) {
    replay_cases(
        include_bytes!("../test-data/backend-qimen-reference-original.json.gz"),
        category,
    );
}

#[test]
fn source_defaults_match_complete_results() {
    reference_cases("defaults");
}
#[test]
fn source_modes_and_schools_match_complete_results() {
    reference_cases("modes");
}
#[test]
fn source_extra_ju_methods_match_complete_results() {
    reference_cases("methods");
}
#[test]
fn source_late_zi_switches_match_complete_results() {
    reference_cases("switches");
}
#[test]
fn source_solar_term_and_historical_dates_match_complete_results() {
    reference_cases("dates");
}
#[test]
fn source_arguments_and_display_fields_match_complete_results() {
    reference_cases("arguments");
}
#[test]
fn source_invalid_inputs_match_errors() {
    reference_cases("errors");
}

#[test]
fn source_unicode_integer_inputs_match_complete_results() {
    replay_cases(
        include_bytes!("../test-data/backend-qimen-reference-unicode.json.gz"),
        "unicode",
    );
}
