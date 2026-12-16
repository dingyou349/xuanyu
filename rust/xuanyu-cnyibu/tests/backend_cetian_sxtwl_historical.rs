use serde_json::{json, Value};

/// The original corrected calendar, book options and full chart are recorded
/// alongside sxtwl's real lunar getters, covering BCE, the civil reform and
/// dates on both sides of the previous 1900–2050-only public domain.
#[test]
fn backend_cetian_sxtwl_historical_matches_original_charts() {
    let oracle: Value = serde_json::from_str(include_str!(
        "../test-data/backend-cetian-sxtwl-historical-original.json"
    ))
    .unwrap();
    let cases = oracle["cases"].as_array().unwrap();
    assert!(cases.len() >= 45);
    for case in cases {
        let name = case["name"].as_str().unwrap();
        let input = if case.get("expected_error").is_some() {
            let p = &case["request"];
            json!({"date":p["date"],"time":p["time"],"zone":p["zone"],
                "latitude":p["latitude"],"longitude":p["longitude"],"gender":"男",
                "method":p["method"],"lunar_mode":"sxtwl"})
        } else {
            case["params"].clone()
        };
        let got = xuanyu_cnyibu::cetian_full_chart::compute(&input)
            .unwrap_or_else(|error| panic!("{name}: {error}"));
        if case.get("expected_error").is_some() {
            assert_eq!(case["source_lunar_month"], 136, "{name}");
            assert_eq!(got["completeCetianAvailable"], false, "{name}: {got}");
            assert!(got["palaces"].as_array().unwrap().is_empty(), "{name}");
            continue;
        }
        assert_eq!(got["completeCetianAvailable"], true, "{name}: {got}");
        assert_eq!(got["lunar_conversion_performed"], true, "{name}");
        let year = case["params"]["year"].as_i64().unwrap();
        let month = case["params"]["month"].as_i64().unwrap();
        let day = case["params"]["day"].as_i64().unwrap();
        if (year, month, day) < (1582, 10, 15) {
            assert_eq!(got["lunar_input_source"], "computed_from_civil", "{name}");
        }
        assert!(got["missing_sections"].as_array().unwrap().is_empty(), "{name}");
        for (key, want) in case["expected"].as_object().unwrap() {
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
    }
}

#[test]
fn bce_source_lookup_preserves_astronomical_zero_and_the_midmonth_transition() {
    use xuanyu_bazi::kin_civil_calendar::{source_sxtwl_astronomical_bce_date, source_sxtwl_lunar_date};

    assert_eq!(source_sxtwl_astronomical_bce_date(0, 12, 31).unwrap(),
        json!({"year":0,"month":11,"day":17,"leap":false}));
    assert_eq!(source_sxtwl_astronomical_bce_date(-722, 12, 27).unwrap(),
        json!({"year":-722,"month":11,"day":11,"leap":false}));
    assert_eq!(source_sxtwl_astronomical_bce_date(-722, 12, 28).unwrap(),
        json!({"year":-721,"month":1,"day":12,"leap":false}));
    assert_eq!(source_sxtwl_astronomical_bce_date(-722, 12, 31).unwrap(),
        json!({"year":-721,"month":1,"day":15,"leap":false}));
    // Other kin callers keep the previous signed-year contract and data.
    assert!(source_sxtwl_lunar_date(0, 12, 31).is_err());
    assert_eq!(source_sxtwl_lunar_date(-722, 12, 28).unwrap(),
        json!({"year":-722,"month":11,"day":12,"leap":false}));
}
