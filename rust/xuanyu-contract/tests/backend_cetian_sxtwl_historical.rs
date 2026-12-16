use serde_json::Value;

#[test]
fn backend_cetian_sxtwl_historical_mount_matches_original_pan() {
    let oracle: Value = serde_json::from_str(include_str!(
        "../../xuanyu-cnyibu/test-data/backend-cetian-sxtwl-historical-original.json"
    ))
    .unwrap();
    for case in oracle["cases"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let result = xuanyu_contract::cetian_mount::compute(&case["request"]);
        if case.get("expected_error").is_some() {
            assert!(result.is_err(), "{name} must fail like the reference pan");
            continue;
        }
        let got = result.unwrap_or_else(|error| panic!("{name}: {error}"));
        let expected = &case["expected_pan"];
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
        if let Some(want) = expected.get("yiyu") {
            assert_eq!(&got["yiyu"], want, "{name}: yiyu");
        }
        assert_eq!(got["sections"], expected["sections"], "{name}: sections");
        assert_eq!(got["snapshot"], expected["snapshot"], "{name}: snapshot");
    }
}
