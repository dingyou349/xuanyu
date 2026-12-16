use serde_json::Value;

/// Source: unmodified Python compute_cetian_ziwei_chart; see the companion
/// recorder and its reference-file hashes, selected Swiss flags and inputs.
/// Catches accidental substitution of sxtwl for the legacy new-moon method,
/// including its within-day boundary and known post-leap-month displacement.
#[test]
fn backend_cetian_classic_matches_original_full_charts() {
    let oracle: Value = serde_json::from_str(include_str!(
        "../test-data/backend-cetian-classic-original.json"
    ))
    .unwrap();
    let cases = oracle["cases"].as_array().unwrap();
    assert!(cases.len() >= 44);
    for case in cases {
        let name = case["name"].as_str().unwrap();
        let result = xuanyu_cnyibu::cetian_full_chart::compute(&case["params"])
            .unwrap_or_else(|error| panic!("{name}: {error}"));
        assert_eq!(result["completeCetianAvailable"], true, "{name}: {result}");
        assert_eq!(result["lunar_conversion_performed"], true, "{name}");
        if case["params"]["method"] == "kentang" && case["params"]["lunar_mode"] == "classic" {
            assert_eq!(result["lunar_conversion_engine"],
                "cetian_ziwei::_solar_to_lunar (Swiss Moshier new-moon iteration)", "{name}");
        }
        assert!(result["missing_sections"].as_array().unwrap().is_empty(), "{name}");
        for (key, expected) in case["expected"].as_object().unwrap() {
            let actual = &result[key];
            if key == "julian_day" {
                assert!(
                    (actual.as_f64().unwrap() - expected.as_f64().unwrap()).abs() < 1e-7,
                    "{name}: {key}: {actual} != {expected}"
                );
            } else {
                assert_eq!(actual, expected, "{name}: {key}");
            }
        }
    }
}
