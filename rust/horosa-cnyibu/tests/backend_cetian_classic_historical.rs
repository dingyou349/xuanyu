use serde_json::{json, Value};

/// Full charts are recorded from the reference, including Julian leap days,
/// the Gregorian reform, BCE/no year zero, timezone crossings and source
/// Moshier errors; see the companion recorder for the original code and hashes.
#[test]
fn backend_cetian_classic_historical_matches_original_charts() {
    let oracle: Value = serde_json::from_str(include_str!(
        "../test-data/backend-cetian-classic-historical-original.json"
    ))
    .unwrap();
    let cases = oracle["cases"].as_array().unwrap();
    assert!(cases.len() >= 31);
    for case in cases {
        let name = case["name"].as_str().unwrap();
        if let Some(expected) = case.get("expected") {
            let got = horosa_cnyibu::cetian_full_chart::compute(&case["params"])
                .unwrap_or_else(|error| panic!("{name}: {error}"));
            assert_eq!(got["completeCetianAvailable"], true, "{name}: {got}");
            assert_eq!(got["lunar_conversion_performed"], true, "{name}");
            assert!(got["missing_sections"].as_array().unwrap().is_empty(), "{name}");
            for (key, want) in expected.as_object().unwrap() {
                let actual = &got[key];
                if key == "julian_day" {
                    assert!(
                        (actual.as_f64().unwrap() - want.as_f64().unwrap()).abs() < 1e-7,
                        "{name}: {key}: {actual} != {want}"
                    );
                } else {
                    assert_eq!(actual, want, "{name}: {key}");
                }
            }
        } else {
            let p = &case["request"];
            let input = json!({"date":p["date"],"time":p["time"],"zone":p["zone"],
                "latitude":p["latitude"],"longitude":p["longitude"],"gender":"男",
                "method":"kentang","lunar_mode":"classic"});
            let got = horosa_cnyibu::cetian_full_chart::compute(&input)
                .unwrap_or_else(|error| panic!("{name}: {error}"));
            assert_eq!(got["completeCetianAvailable"], false, "{name}");
            assert!(got["palaces"].as_array().unwrap().is_empty(), "{name}");
            assert!(!got["missing_sections"].as_array().unwrap().is_empty(), "{name}");
        }
    }
}
