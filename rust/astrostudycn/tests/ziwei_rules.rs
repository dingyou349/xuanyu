#[path = "../src/ziwei_rules.rs"]
mod ziwei_rules;
use serde_json::Value;

#[test]
fn complete_rules_match_original_java_response_including_order() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/backend-ziwei-rules-original.json")).unwrap();
    let result = ziwei_rules::rules().expect("reference rules must be available");
    let actual = serde_json::to_string(&result).unwrap();
    let expected = serde_json::to_string(&fixture["expected"]).unwrap();
    let offset = expected.chars().zip(actual.chars()).position(|(a, b)| a != b)
        .unwrap_or_else(|| expected.chars().count().min(actual.chars().count()));
    let snippet = |s: &str| s.chars().skip(offset.saturating_sub(20)).take(60).collect::<String>();
    assert!(actual == expected, "payload differs near character {offset}: expected {:?}, got {:?}", snippet(&expected), snippet(&actual));
}
