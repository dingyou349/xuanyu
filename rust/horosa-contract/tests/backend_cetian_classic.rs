use serde_json::Value;

/// The display and snapshot oracle comes from real CeTianSrv.pan, including
/// forward/reverse placement, inactive book options, flags, timezone and the
/// ignored timeAlg inputs. Missing classic support used to reject this route.
#[test]
fn backend_cetian_classic_mount_matches_original_pan() {
    let oracle: Value = serde_json::from_str(include_str!(
        "../../horosa-cnyibu/test-data/backend-cetian-classic-original.json"
    ))
    .unwrap();
    for case in oracle["cases"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let got = horosa_contract::cetian_mount::compute(&case["request"])
            .unwrap_or_else(|error| panic!("{name}: {error}"));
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
        assert_eq!(got["sections"], expected["sections"], "{name}: sections");
        assert_eq!(got["snapshot"], expected["snapshot"], "{name}: snapshot");
    }
}
