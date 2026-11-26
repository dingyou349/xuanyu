//! The workbench display calendar is opt-in so old normalized API callers
//! retain their existing result. Synthetic times; no user records involved.
use flate2::read::GzDecoder;
use serde_json::{json, Value};

#[test]
fn flat_taiyi_matches_recorded_reference_responses() {
    let bytes = include_bytes!("../test-data/backend-taiyi-reference-original.json.gz");
    let fixture: Value = serde_json::from_reader(GzDecoder::new(bytes.as_slice())).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    let mut date = fixture["recordedAt"].as_str().unwrap()[..10].split('-').map(|part| part.parse().unwrap());
    let today = (date.next().unwrap(), date.next().unwrap(), date.next().unwrap());
    assert_eq!(cases.len(), 53);
    let mut differences = Vec::new();
    for case in cases {
        let expected = &case["response"];
        let actual = match horosa_contract::mancy_reference_api::calculate_at("taiyi", &case["request"], today) {
            Ok(result) => json!({"ResultCode": 0, "Result": result}),
            Err(_) => json!({"ResultCode": 1, "Result": "taiyi param error"}),
        };
        if &actual != expected {
            let changed_fields = actual["Result"].as_object().zip(expected["Result"].as_object())
                .map(|(actual, expected)| actual.keys().chain(expected.keys()).filter(|key| actual.get(*key) != expected.get(*key))
                    .collect::<std::collections::BTreeSet<_>>());
            differences.push(format!("{} codes {}/{}; {changed_fields:?}", case["id"], actual["ResultCode"], expected["ResultCode"]));
        }
    }
    assert!(differences.is_empty(), "{}", differences.join("\n"));
}

fn calculate(options: Value) -> Value {
    let request = json!({
        "kind": "taiyi", "name": "test",
        "params": {
            "date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
            "latitude": 30.0, "longitude": 120.0, "gender": "male", "options": options
        }
    });
    let input = horosa_contract::validate(&request).expect("valid Taiyi options");
    horosa_contract::calculate_legacy_at(&input, (2026, 11, 6)).expect("Taiyi calculation")
}

#[test]
fn display_metadata_does_not_change_default_raw_pan() {
    let legacy = calculate(json!({"style": 3, "tn": 0}));
    let display = calculate(json!({"style": 3, "tn": 0, "includeDisplayMetadata": true}));
    assert!(legacy.get("clockTime").is_none());
    assert!(legacy.get("calculationTime").is_none());
    assert_eq!(legacy["realSunTime"], "");
    assert_eq!(legacy["jiedelta"], "");
    assert_eq!(display["raw"], legacy["raw"]);
    assert_eq!(display["clockTime"], "1990-01-01 12:00:00");
    assert_eq!(display["calculationTime"], "1990-01-01 12:00:00");
    assert!(!display["realSunTime"].as_str().unwrap_or("").is_empty());
    assert!(!display["jiedelta"].as_str().unwrap_or("").is_empty());
}

#[test]
fn true_solar_changes_calculation_moment_and_game_is_opt_in() {
    let direct = calculate(json!({"style": 3, "tn": 0, "includeDisplayMetadata": true}));
    let solar = calculate(json!({"style": 3, "tn": 0, "timeBasis": "trueSolar", "includeDisplayMetadata": true}));
    assert_eq!(solar["clockTime"], direct["clockTime"]);
    assert_ne!(solar["calculationTime"], direct["calculationTime"]);
    assert_eq!(format!("{} {}", solar["dateStr"].as_str().unwrap(), solar["timeStr"].as_str().unwrap()), solar["calculationTime"]);
    assert!(direct["raw"].get("運籌博弈分析").is_none());
    let game = calculate(json!({"style": 3, "tn": 0, "gameTheory": true}));
    assert!(game["raw"].get("運籌博弈分析").is_some());
    assert!(game["sections"].as_array().unwrap().iter().any(|section| section["title"] == "博弈"));
}
