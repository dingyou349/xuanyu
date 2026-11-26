use serde_json::Value;
use std::io::Read;
#[path = "support/kin_calendar_current_source.rs"]
mod kin_calendar_current_source;

fn compare(expected: &Value, actual: &Value, path: &str, errors: &mut Vec<String>) {
    if errors.len() >= 25 { return; }
    match (expected, actual) {
        (Value::Object(left), Value::Object(right)) => {
            for key in left.keys().chain(right.keys()).collect::<std::collections::BTreeSet<_>>() {
                match (left.get(key), right.get(key)) {
                    (Some(left), Some(right)) => compare(left, right, &format!("{path}/{key}"), errors),
                    _ => errors.push(format!("{path}/{key}: object key set differs")),
                }
            }
        }
        (Value::Array(left), Value::Array(right)) => {
            if left.len() != right.len() { errors.push(format!("{path}: array lengths {} != {}", left.len(), right.len())); }
            for (index, (left, right)) in left.iter().zip(right).enumerate() { compare(left, right, &format!("{path}/{index}"), errors); }
        }
        (Value::Number(left), Value::Number(right)) if left.as_f64() == right.as_f64() => {}
        _ if expected == actual => {}
        _ => errors.push(format!("{path}: source={}, actual={}", expected.to_string().chars().take(180).collect::<String>(), actual.to_string().chars().take(180).collect::<String>())),
    }
}
fn check(kind: &str) {
    let mut text = String::new();
    flate2::read::GzDecoder::new(&include_bytes!("fixtures/release-v312-taixuan-shenyishu-civil.json.gz")[..]).read_to_string(&mut text).unwrap();
    let fixture: Value = serde_json::from_str(&text).unwrap();
    assert_eq!(fixture["cases"].as_array().unwrap().len(), 10);
    let mut errors = Vec::new();
    for case in fixture["cases"].as_array().unwrap().iter().filter(|case| case["kind"] == kind) {
        let input = horosa_contract::validate(&case["request"]).unwrap_or_else(|_| panic!("{}: invalid input", case["id"]));
        match horosa_contract::calculate_legacy_at(&input, (2026, 10, 29)) {
            Ok(result) => {
                let mut expected = case["expected"].clone();
                if kind == "shenyishu" {
                    kin_calendar_current_source::apply_shenyishu(case, &mut expected);
                }
                compare(&expected, &result, case["id"].as_str().unwrap(), &mut errors);
            }
            Err(_) => errors.push(format!("{}: calculation failed", case["id"])),
        }
    }
    assert!(errors.is_empty(), "{}", errors.join("\n"));
}
#[test] fn v312_taixuan_historical_full_source() { check("taixuan"); }
#[test] fn v312_shenyishu_historical_full_source() { check("shenyishu"); }
