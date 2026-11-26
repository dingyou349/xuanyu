use serde_json::Value;
#[path = "support/historical_v3132.rs"]
mod historical_v3132;
#[path = "../src/legacy_western_current.rs"]
mod legacy_western_current;

fn exact(expected: &Value, actual: &Value, path: &str) {
    match (expected, actual) {
        (Value::Object(left), Value::Object(right)) => {
            assert_eq!(left.len(), right.len(), "{path}: object keys");
            for (key, value) in left { exact(value, right.get(key).unwrap_or_else(|| panic!("{path}/{key}: missing")), &format!("{path}/{key}")); }
        }
        (Value::Array(left), Value::Array(right)) => {
            assert_eq!(left.len(), right.len(), "{path}: array length");
            for (index, (left, right)) in left.iter().zip(right).enumerate() { exact(left, right, &format!("{path}/{index}")); }
        }
        (Value::Number(left), Value::Number(right)) => assert_eq!(left.as_f64(), right.as_f64(), "{path}"),
        _ => assert_eq!(expected, actual, "{path}"),
    }
}

#[test]
fn v312_western_historical_full_source_responses() {
    let fixture: Value = serde_json::from_str(include_str!("fixtures/release-v312-western-civil.json")).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    let changes = historical_v3132::fixture();
    assert_eq!(cases.len(), 10);
    for case in cases {
        let input = horosa_contract::validate(&case["request"]).unwrap_or_else(|_| panic!("{}: invalid request", case["id"]));
        let result = horosa_contract::calculate_legacy_at(&input, (2026, 10, 29)).unwrap_or_else(|_| panic!("{}: calculation failed", case["id"]));
        let id = case["id"].as_str().unwrap();
        let mut expected = case["expected"].clone();
        if case["kind"] != "chart3d" {
            let source = changes["civil"].get(id).expect("missing 3.13.2 civil source case");
            if case["kind"] == "lunarreturn" {
                historical_v3132::replace_eros(&mut expected["lots"], &source["eros"]);
                // The source UI synchronizes this revision into the directed chart.
                expected["dirChart"]["params"]["pdSyncRev"] = changes["pdSyncRev"].clone();
                historical_v3132::overlay_chart(&mut expected["dirChart"], &result["dirChart"], &source["dirChart"], id);
            } else {
                historical_v3132::overlay_chart(&mut expected["chart"], &result["chart"], &source["chart"], id);
                if case["kind"] == "draconic" {
                    expected["chart"]["params"]["draconicHouses"] = source["draconicHouses"].clone();
                }
            }
        }
        legacy_western_current::apply_civil(case, &mut expected);
        exact(&expected, &result, id);
    }
}
