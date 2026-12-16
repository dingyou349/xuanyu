//! Full responses recorded independently from the installed Java service.
use astrostudycn::bazi_birth;

use serde_json::Value;
use std::io::Read;
use xuanyu_core::shared_primitives::json_first_difference;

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
                if let Some(diff) = json_first_difference(&case["expected"], &actual, "result", Some(0.0)) {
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

#[test]
fn out_of_range_birth_and_luck_match_original_java() {
    let capture = include_bytes!("../../xuanyu-contract/test-data/historical-technique-boundaries-v315.json.gz");
    let source: Value = serde_json::from_reader(flate2::read::GzDecoder::new(&capture[..])).unwrap();
    let mut seen = Vec::new();
    for case in source["cases"].as_array().unwrap() {
        let result = match case["endpoint"].as_str() {
            Some("/bazi/birth") => bazi_birth::legacy(&case["input"]),
            Some("/bazi/direct") => astrostudycn::bazi::reference_direct(&case["input"]),
            _ => continue,
        };
        let id = case["id"].as_str().unwrap();
        let actual = result.unwrap_or_else(|error| panic!("{id}: {error}"));
        let expected = &case["expected"]["data"]["Result"];
        assert!(case["expected"]["status"] == 200 && case["expected"]["data"]["ResultCode"] == 0);
        assert_eq!(json_first_difference(expected, &actual, "Result", Some(0.0)), None, "{id}");
        seen.push(id);
    }
    assert_eq!(seen, ["java-bazi-birth-ce", "java-bazi-birth-bc", "java-bazi-direct-ce", "java-bazi-direct-bc"]);
}
