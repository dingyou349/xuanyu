#[path = "../src/cetian_texts.rs"]
mod cetian_texts;
use serde_json::Value;

#[test]
fn complete_texts_match_original_python_response_including_order() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/backend-cetian-texts-original.json")).unwrap();
    let result = cetian_texts::texts().expect("reference full texts must be available");
    let actual = serde_json::to_string(&result).unwrap();
    let expected = serde_json::to_string(&fixture["expected"]).unwrap();
    let offset = expected.chars().zip(actual.chars()).position(|(a, b)| a != b)
        .unwrap_or_else(|| expected.chars().count().min(actual.chars().count()));
    let snippet = |s: &str| s.chars().skip(offset.saturating_sub(20)).take(60).collect::<String>();
    assert!(actual == expected, "payload differs near character {offset}: expected {:?}, got {:?}", snippet(&expected), snippet(&actual));
}
