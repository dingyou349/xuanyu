use xuanyu_bazi::bazi_lunar;
use serde_json::Value;
use std::sync::OnceLock;

fn oracle() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| {
        use sha2::{Digest,Sha256};
        let old=include_bytes!("../../../rust/xuanyu-shusuan/test-data/bazi-lunar-oracle.json");
        let current=include_bytes!("../test-data/bazi-lunar-current-source-oracle.json");
        let sha=|bytes:&[u8]|Sha256::digest(bytes).iter().map(|b|format!("{b:02x}")).collect::<String>();
        assert_eq!(sha(old),"1cf845acb449c53f2abcfc8a6f9bbaec03601783c0b4186e4323d9c9be0cb59e");
        assert_eq!(sha(current),"ab5bb92bbee7828ec6aa16dcc5e8e3ef4c6c255d1bd1a8b2e721d0a97be1261e");
        let old:Value=serde_json::from_slice(old).unwrap();let current:Value=serde_json::from_slice(current).unwrap();
        let a=old["cases"].as_array().unwrap();let b=current["cases"].as_array().unwrap();
        assert_eq!(a.len(),958);assert_eq!(b.len(),958);
        for (a,b) in a.iter().zip(b) {assert_eq!(a["id"],b["id"]);assert_eq!(a["params"],b["params"]);}
        assert_eq!(old["yearCases"],current["yearCases"],"579 independent lunar-year series unchanged");
        current
    })
}
fn compare(actual: &Value, expected: &Value, path: &str) {
    match (actual, expected) {
        (Value::Object(got), Value::Object(want)) => {
            let got_filtered: serde_json::Map<String, Value> = got
                .iter()
                .filter(|(k, _)| want.contains_key(*k))
                .map(|(k, v)| (k.clone(), v.clone()))
                .collect();
            assert_eq!(got_filtered.len(), want.len(), "{path} field count");
            for (key, value) in want {
                compare(
                    got_filtered
                        .get(key)
                        .unwrap_or_else(|| panic!("{path}/{key} missing")),
                    value,
                    &format!("{path}/{key}"),
                );
            }
        }
        (Value::Array(got), Value::Array(want)) => {
            assert_eq!(got.len(), want.len(), "{path} length");
            for (i, (got, want)) in got.iter().zip(want).enumerate() {
                compare(got, want, &format!("{path}/{i}"));
            }
        }
        (Value::Number(got), Value::Number(want)) => {
            let (got, want) = (got.as_f64().unwrap(), want.as_f64().unwrap());
            assert!((got - want).abs() < 1e-8, "{path}: {got} != {want}");
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}

#[test]
fn original_ui_lunar_calendar_nongli_pillars_terms_and_yun_match_full_fields() {
    let mut count = 0;
    for case in oracle()["cases"].as_array().unwrap() {
        if case["id"].as_str().unwrap().starts_with("probe-") {
            continue;
        }
        if case.get("expected").is_none() {
            continue;
        }
        let id = case["id"].as_str().unwrap();
        let actual = bazi_lunar::compute_ui_calendar(&case["params"])
            .unwrap_or_else(|error| panic!("{id}: {error}"));
        compare(&actual, &case["expected"], id);
        count += 1;
    }
    assert_eq!(count, 869);
}

#[test]
fn original_lunar_year_matches_historical_months_rare_leaps_and_solar_series() {
    for case in oracle()["yearCases"].as_array().unwrap() {
        let year = case["year"].as_i64().unwrap() as i32;
        let actual = bazi_lunar::compute_lunar_year(year).unwrap();
        compare(&actual, case, &format!("year {year}"));
    }
    assert_eq!(oracle()["yearCases"].as_array().unwrap().len(), 579);
}

#[test]
fn original_ui_rejects_out_of_domain_bce_and_bad_calendar_inputs() {
    let mut count = 0;
    for case in oracle()["cases"].as_array().unwrap() {
        if case["id"].as_str().unwrap().starts_with("probe-") {
            continue;
        }
        if let Some(expected) = case.get("error") {
            let error = bazi_lunar::compute_ui_calendar(&case["params"]).unwrap_err();
            assert_eq!(error, expected.as_str().unwrap(), "{}", case["id"]);
            count += 1;
        }
    }
    assert_eq!(count, 7);
}

#[test]
fn source_public_option_and_fractional_clock_conversion_matches_original() {
    let mut count = 0;
    for case in oracle()["cases"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|case| case["id"].as_str().unwrap().starts_with("probe-"))
    {
        let actual = bazi_lunar::compute_ui_calendar(&case["params"]);
        if let Some(expected) = case.get("error") {
            assert_eq!(
                actual
                    .err()
                    .unwrap_or_else(|| panic!("{} expected rejection", case["id"])),
                expected.as_str().unwrap(),
                "{}",
                case["id"]
            );
        } else {
            compare(
                &actual.unwrap_or_else(|error| panic!("{} {error}", case["id"])),
                &case["expected"],
                case["id"].as_str().unwrap(),
            );
        }
        count += 1;
    }
    assert_eq!(count, 82);
}

#[test]
fn original_ui_retains_javascript_scientific_subsecond_clock_strings() {
    for id in ["probe-79", "probe-80", "probe-81"] {
        let case = oracle()["cases"]
            .as_array()
            .unwrap()
            .iter()
            .find(|case| case["id"] == id)
            .unwrap();
        let actual = bazi_lunar::compute_ui_calendar(&case["params"]).unwrap();
        compare(&actual, &case["expected"], id);
    }
}
