use serde_json::Value;

#[test]
fn backend_cetian_classic_historical_mount_matches_original_pan() {
    let oracle: Value = serde_json::from_str(include_str!(
        "../../horosa-cnyibu/test-data/backend-cetian-classic-historical-original.json"
    ))
    .unwrap();
    for case in oracle["cases"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let result = horosa_contract::cetian_mount::compute(&case["request"]);
        if let Some(expected) = case.get("expected_pan") {
            let got = result.unwrap_or_else(|error| panic!("{name}: {error}"));
            for (key, want) in expected["cetian"].as_object().unwrap() {
                let actual = &got["cetian"][key];
                if ["julian_day", "timezone", "latitude", "longitude"].contains(&key.as_str()) {
                    assert!(
                        (actual.as_f64().unwrap() - want.as_f64().unwrap()).abs() < 1e-7,
                        "{name}: chart {key}: {actual} != {want}"
                    );
                } else {
                    assert_eq!(actual, want, "{name}: chart {key}");
                }
            }
            assert_eq!(got["sections"], expected["sections"], "{name}: sections");
            assert_eq!(got["snapshot"], expected["snapshot"], "{name}: snapshot");
        } else {
            assert!(result.is_err(), "{name} must fail like the reference");
        }
    }
}
