use astrostudycn::ziwei_luck;

use serde_json::{json, Value};
use xuanyu_core::shared_primitives::json_first_difference;

#[test]
fn target_layers_match_original_java_luck_endpoint() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../test-data/backend-ziwei-luck-original.json"
    )).unwrap();
    let mut failures = Vec::new();
    for case in fixture["cases"].as_array().unwrap() {
        let id = case["id"].as_str().unwrap();
        let request = &case["request"];
        match ziwei_luck::legacy(request, request.get("target")) {
            Ok(actual) => if let Some(diff) = json_first_difference(&case["expected"], &actual, "result", None) {
                failures.push(format!("{id}: {diff}"));
            },
            Err(err) => failures.push(format!("{id}: {err}")),
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

#[test]
fn malformed_target_or_date_returns_an_error() {
    let request = json!({"date":"1990-05-18","time":"10:00:00","zone":"+08:00",
        "lat":"31n12","lon":"121e30","gender":true,"timeAlg":1});
    assert!(ziwei_luck::legacy(&request, Some(&json!("not an object"))).is_err());
    assert!(ziwei_luck::legacy(&request, Some(&json!({"gregDate":"2026-02-30"}))).is_err());
}

#[test]
fn gender_coercions_match_the_reference_java_controller() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../test-data/backend-ziwei-luck-gender-original.json"
    )).unwrap();
    let mut failures = Vec::new();
    for case in fixture["cases"].as_array().unwrap() {
        let request = &case["request"];
        match ziwei_luck::legacy(request, request.get("target")) {
            Ok(actual) => if let Some(diff) = json_first_difference(&case["expected"], &actual, "result", None) {
                failures.push(format!("{} gender={}: {diff}", case["id"], request["gender"]));
            },
            Err(err) => failures.push(format!("{} gender={}: {err}", case["id"], request["gender"])),
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}
