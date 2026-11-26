//! Complete results from the current Python source predictive handlers.
//! The recorder invokes the original PredictSrv/PerChart/flatlib, not Rust.
use flate2::read::GzDecoder;
use serde_json::{json, Value};
use std::sync::OnceLock;

fn source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let data = include_bytes!("../test-data/backend-predictive-python-original.json.gz");
        serde_json::from_reader(GzDecoder::new(&data[..])).expect("original Python source recording")
    })
}

fn compare(expected: &Value, actual: &Value, path: &str) -> Option<String> {
    match (expected, actual) {
        (Value::Object(expected), Value::Object(actual)) => {
            if expected.len() != actual.len() {
                return Some(format!("{path}: object key counts {} != {}", expected.len(), actual.len()));
            }
            for (key, expected) in expected {
                let next = format!("{path}.{key}");
                let Some(actual) = actual.get(key) else { return Some(format!("{next}: missing")); };
                if let Some(diff) = compare(expected, actual, &next) { return Some(diff); }
            }
            None
        }
        (Value::Array(expected), Value::Array(actual)) => {
            if expected.len() != actual.len() {
                return Some(format!("{path}: array lengths {} != {}", expected.len(), actual.len()));
            }
            expected.iter().zip(actual).enumerate()
                .find_map(|(i, (a, b))| compare(a, b, &format!("{path}[{i}]")))
        }
        (Value::Number(expected), Value::Number(actual)) => {
            let (expected, actual) = (expected.as_f64().unwrap(), actual.as_f64().unwrap());
            ((expected - actual).abs() > 1e-8).then(|| format!("{path}: expected {expected}, got {actual}"))
        }
        _ if expected == actual => None,
        _ => Some(format!("{path}: expected {expected}, got {actual}")),
    }
}

fn check_cases(arrays: bool) {
    let mut count = 0;
    let mut failures = Vec::new();
    for case in source()["cases"].as_array().expect("source cases") {
        let expected = &case["expected"];
        if expected.get("err").is_some() || expected.is_array() != arrays { continue; }
        count += 1;
        let name = case["name"].as_str().unwrap();
        let method = case["method"].as_str().unwrap();
        match horosa_contract::predictive_reference_api::calculate(method, &case["request"]) {
            Ok(actual) => if let Some(diff) = compare(expected, &actual, name) { failures.push(diff); },
            Err(error) => failures.push(format!("{name}: unexpected error {error}")),
        }
    }
    assert!(count >= if arrays { 8 } else { 7 }, "missing source cases: {count}");
    assert!(failures.is_empty(), "source differences:\n{}", failures.join("\n"));
}

#[test]
fn python_annual_series_match_complete_source_response() { check_cases(true); }

#[test]
fn python_dated_snapshots_match_complete_source_response() { check_cases(false); }

#[test]
fn python_source_rejections_remain_errors() {
    let mut count = 0;
    for case in source()["cases"].as_array().unwrap() {
        if case["expected"].get("err").is_none() { continue; }
        count += 1;
        assert!(horosa_contract::predictive_reference_api::calculate(
            case["method"].as_str().unwrap(), &case["request"]).is_err(),
            "{}: source rejected the request", case["name"]);
    }
    assert!(count >= 4, "missing source error cases");
    for request in [json!(null), json!([]), json!(42), json!("bad")] {
        for method in ["profection", "solararc", "planetaryarc"] {
            assert!(horosa_contract::predictive_reference_api::calculate(method, &request).is_err());
        }
    }
}

// Complete wire results from the installed Java controller, including its
// own conversion and forwarding rules. The request body is retained as JSON
// text so its input types and exact key omission survive serialization.
fn java_source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let data = include_bytes!("../test-data/backend-predictive-java-original.json.gz");
        serde_json::from_reader(GzDecoder::new(&data[..])).expect("installed Java predictive recording")
    })
}

fn check_java_cases(annual_inputs: bool) {
    let fixture = java_source();
    assert_eq!(fixture["meta"]["sourceBuildVerified"], false);
    assert!(fixture["meta"]["runtimeJars"]["astrostudy-1.0.0.jar"].is_string());
    assert!(fixture["meta"]["runtimeJars"]["boundless-1.2.1.2.jar"].is_string());
    let mut count = 0;
    let mut success = 0;
    let mut failures = Vec::new();
    for case in fixture["cases"].as_array().expect("Java predictive source cases") {
        let request: Value = serde_json::from_str(case["requestJson"].as_str().unwrap()).unwrap();
        let is_annual = request.get("datetime").is_none_or(|value| value.is_null() || value.as_str() == Some(""));
        if is_annual != annual_inputs { continue; }
        count += 1;
        let name = case["id"].as_str().unwrap();
        let method = case["method"].as_str().unwrap();
        let actual = horosa_contract::predictive_reference_api::calculate_java(method, &request);
        if case["ok"].as_bool().expect("recorded Java status") {
            success += 1;
            match actual {
                Ok(actual) => if let Some(diff) = compare(&case["response"]["Result"], &actual, name) { failures.push(diff); },
                Err(error) => failures.push(format!("{name}: unexpected error {error}")),
            }
        } else if let Ok(actual) = actual {
            failures.push(format!("{name}: source rejected request, native returned {actual}"));
        }
    }
    assert_eq!(count, if annual_inputs { 6 } else { 19 }, "unexpected Java fixture coverage");
    if !annual_inputs { assert!(success >= 4, "missing successful Java dated results"); }
    assert!(failures.is_empty(), "installed Java predictive differences:\n{}", failures.join("\n"));
}

#[test]
fn java_missing_null_and_empty_datetime_match_installed_source() { check_java_cases(true); }

#[test]
fn java_dated_settings_and_rejections_match_installed_source() { check_java_cases(false); }

#[test]
fn java_zero_target_zone_obeys_each_methods_installed_semantics() {
    let fixture: Value = serde_json::from_reader(GzDecoder::new(&include_bytes!(
        "../test-data/backend-predictive-java-zone-original.json.gz"
    )[..])).expect("installed Java target-zone recording");
    assert_eq!(fixture["meta"]["sourceBuildVerified"], false);
    let cases = fixture["cases"].as_array().expect("Java target-zone cases");
    assert_eq!(cases.len(), 8);
    let mut failures = Vec::new();
    for case in cases {
        let name = case["id"].as_str().unwrap();
        assert_eq!(case["httpStatus"], 200, "{name} source HTTP status");
        assert_eq!(case["response"]["ResultCode"], 0, "{name} source result code");
        let request: Value = serde_json::from_str(case["requestJson"].as_str().unwrap()).unwrap();
        let method = case["method"].as_str().unwrap();
        for (adapter, result) in [
            ("Java", horosa_contract::predictive_reference_api::calculate_java(method, &request)),
            // These requests explicitly include the Java-forwarded defaults and
            // non-null fields, so their underlying Python calls are identical.
            ("Python", horosa_contract::predictive_reference_api::calculate(method, &request)),
        ] {
            match result {
                Ok(actual) => if let Some(diff) = compare(&case["response"]["Result"], &actual, name) {
                    failures.push(format!("{adapter}: {diff}"));
                },
                Err(error) => failures.push(format!("{adapter}: {name}: unexpected error {error}")),
            }
        }
    }
    assert!(failures.is_empty(), "target-zone differences:\n{}", failures.join("\n"));
}

#[test]
fn python_ad_and_zodiacal_coercions_match_current_source() {
    let fixture: Value = serde_json::from_reader(GzDecoder::new(&include_bytes!(
        "../test-data/backend-predictive-python-boundaries-original.json.gz"
    )[..])).expect("Python predictive parameter-boundary recording");
    let cases = fixture["cases"].as_array().expect("Python parameter-boundary cases");
    assert_eq!(cases.len(), 27);
    let mut failures = Vec::new();
    for case in cases {
        let name = case["name"].as_str().unwrap();
        let expected = &case["expected"];
        let method = case["method"].as_str().unwrap();
        let actual = horosa_contract::predictive_reference_api::calculate(method, &case["request"]);
        if expected.get("err").is_some() {
            if actual.is_ok() { failures.push(format!("{name}: source rejected request")); }
        } else {
            match actual {
                Ok(actual) => if let Some(diff) = compare(expected, &actual, name) { failures.push(diff); },
                Err(error) => failures.push(format!("{name}: unexpected error {error}")),
            }
        }
    }
    assert!(failures.is_empty(), "Python parameter-boundary differences:\n{}", failures.join("\n"));
}
