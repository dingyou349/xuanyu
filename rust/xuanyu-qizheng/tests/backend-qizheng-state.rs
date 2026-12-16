//! Behavioural parity with independently executed reference service methods.
#[path = "../src/qizheng_election_state.rs"]
mod state;

use serde_json::{json, Value};

fn assert_matches(actual: &Value, expected: &Value, path: &str) {
    match (actual, expected) {
        (Value::Number(a), Value::Number(e)) => {
            let (a, e) = (a.as_f64().unwrap(), e.as_f64().unwrap());
            // At most 9 ms for times, 0.072 arcsec for angles; this also
            // tolerates sub-ULP differences in Swiss JD evaluation order.
            let tolerance =
                if path.ends_with("Jd") || path.ends_with("jd") || path.ends_with("jdUt") {
                    1e-7
                } else {
                    2e-5
                };
            assert!((a - e).abs() <= tolerance, "{path}: {a} != {e}");
        }
        (Value::Array(a), Value::Array(e)) => {
            assert_eq!(a.len(), e.len(), "{path} length");
            for (i, (a, e)) in a.iter().zip(e).enumerate() {
                assert_matches(a, e, &format!("{path}[{i}]"));
            }
        }
        (Value::Object(a), Value::Object(e)) => {
            assert_eq!(
                a.len(),
                e.len(),
                "{path} keys: actual={:?}, expected={:?}",
                a.keys().collect::<Vec<_>>(),
                e.keys().collect::<Vec<_>>()
            );
            for (key, value) in e {
                assert_matches(
                    a.get(key).unwrap_or_else(|| panic!("{path} missing {key}")),
                    value,
                    &format!("{path}.{key}"),
                );
            }
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}

fn compare_original(method: &str) {
    let fixture: Value = serde_json::from_str(include_str!(
        "../test-data/backend-qizheng-state-v3161.json"
    ))
    .unwrap();
    assert_eq!(fixture["meta"]["gitHead"], "3ce47211ae9a433cc4a621d9c0496c980a8a4750");
    assert_eq!(fixture["cases"].as_array().unwrap().len(), 49);
    for case in fixture["cases"].as_array().unwrap() {
        if case["method"].as_str().unwrap() != method {
            continue;
        }
        let name = case["name"].as_str().unwrap();
        let outcome = match case["method"].as_str().unwrap() {
            "pan" => state::pan(&case["request"]),
            "eclipses" => state::eclipses(&case["request"]),
            "azimuthsearch" => state::azimuth_search(&case["request"]),
            method => panic!("unknown oracle method: {method}"),
        };
        if case["expectedError"] == true {
            assert!(
                outcome.is_err(),
                "{name}: expected reference failure, got {outcome:?}"
            );
            continue;
        }
        let got = outcome.unwrap_or_else(|e| panic!("{name}: {e}"));
        assert_matches(&got, &case["expected"], name);
    }
}

#[test]
fn original_swiss_pan_results_match() {
    compare_original("pan");
}

#[test]
fn original_swiss_eclipse_results_match() {
    compare_original("eclipses");
}

#[test]
fn original_swiss_azimuth_results_match() {
    compare_original("azimuthsearch");
}

#[test]
fn invalid_input_returns_an_error_instead_of_fabricated_results() {
    let missing_geo = json!({"date":"2026-10-12", "time":"12:00:00"});
    assert!(state::pan(&missing_geo).is_err());
    assert!(state::pan(&json!({"date":"2026-02-30","gpsLat":39.9,"gpsLon":116.4})).is_err());
    assert!(state::azimuth_search(
        &json!({"date":"2026-10-12","gpsLat":91,"gpsLon":116.4,"targetAz":0})
    )
    .is_err());
    assert!(state::azimuth_search(&json!({"date":"2026-10-12","gpsLat":0,"gpsLon":0})).is_err());
    assert!(state::eclipses(&json!({"date":"no-date"})).is_err());
    assert!(state::eclipses(&json!({"date":"2026-10-12","count":-1})).is_err());
    assert!(state::azimuth_search(
        &json!({"date":"2026-10-12","gpsLat":0,"gpsLon":0,"targetAz":0,"days":-1})
    )
    .is_err());
}

#[test]
fn original_pan_ping_does_not_require_location_or_ephemeris() {
    assert_eq!(state::pan(&json!({"ping": true})).unwrap(), json!("ok"));
}

#[test]
fn original_pan_preserves_the_chart_when_legacy_extra_bodies_are_iterable() {
    let mut request = json!({
        "date": "2026-10-12", "time": "12:00:00", "zone": "8:00",
        "gpsLat": 39.9, "gpsLon": 116.4
    });
    let baseline = state::pan(&request).unwrap();
    for (extras, skipped) in [
        (
            json!({"first": {"lon": 1}, "second": {"lon": 2}}),
            json!([0, 1]),
        ),
        (json!("炁🪐é"), json!([0, 1, 2])),
    ] {
        request["extraBodies"] = extras;
        let mut expected = baseline.clone();
        expected["skippedExtraBodies"] = skipped;
        assert_eq!(state::pan(&request).unwrap(), expected, "{request}");
    }
    for extras in [
        json!({}),
        json!(""),
        json!([]),
        Value::Null,
        json!(false),
        json!(0),
    ] {
        request["extraBodies"] = extras;
        assert_eq!(state::pan(&request).unwrap(), baseline, "{request}");
    }
    for extras in [json!(true), json!(42)] {
        request["extraBodies"] = extras;
        assert!(state::pan(&request).is_err(), "{request}");
    }
}
