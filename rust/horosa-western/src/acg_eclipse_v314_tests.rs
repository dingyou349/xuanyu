use serde_json::Value;

fn oracle() -> Value {
    serde_json::from_str(include_str!("../test-data/acg-eclipse-v314.json")).unwrap()
}

fn compare(actual: &Value, expected: &Value, path: &str) {
    match expected {
        Value::Object(object) => {
            let got = actual
                .as_object()
                .unwrap_or_else(|| panic!("{path}: expected object, got {actual}"));
            assert_eq!(got.len(), object.len(), "{path}: complete payload shape");
            for (key, value) in object {
                compare(&actual[key], value, &format!("{path}/{key}"));
            }
        }
        Value::Array(rows) => {
            let got = actual
                .as_array()
                .unwrap_or_else(|| panic!("{path}: expected array"));
            assert_eq!(got.len(), rows.len(), "{path}: sampling/edge count");
            for (i, (a, e)) in got.iter().zip(rows).enumerate() {
                compare(a, e, &format!("{path}/{i}"));
            }
        }
        Value::Number(number) => {
            let a = actual
                .as_f64()
                .unwrap_or_else(|| panic!("{path}: expected number"));
            let e = number.as_f64().unwrap();
            assert!(
                (a - e).abs() < 2e-7,
                "{path}: actual={a}, reference={e}, delta={}",
                a - e
            );
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}

#[test]
fn acg_eclipse_complete_payloads_match_v314_reference() {
    let data = oracle();
    for case in data["cases"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let actual = super::compute(&case["params"]).unwrap_or_else(|e| panic!("{name}: {e}"));
        assert!(
            actual.get("eclipse").is_some(),
            "{name}: ACG response must expose the eclipse result"
        );
        compare(&actual["eclipse"], &case["expected"], name);
        eprintln!("{name}: complete payload matched");
    }
}

#[test]
fn acg_eclipse_ground_limits_agree_with_independent_local_events() {
    let data = oracle();
    let session = horosa_ephe::EphemerisSession::new(None).unwrap();
    let witnesses = data["boundaryCases"].as_array().unwrap();
    assert!(witnesses.len() >= 100);
    for row in witnesses {
        let jd = row["eclipseJd"].as_f64().unwrap();
        let (flag, times) = session
            .solar_eclipse_local(
                jd - 0.3,
                [
                    row["lon"].as_f64().unwrap(),
                    row["lat"].as_f64().unwrap(),
                    0.,
                ],
            )
            .unwrap();
        let inside =
            flag & crate::acg_eclipse_v314::CENTRAL_KINDS != 0 && (times[0] - jd).abs() < 0.3;
        assert_eq!(inside, row["inside"].as_bool().unwrap(), "{row}");
    }
}

#[test]
fn acg_eclipse_default_and_invalid_modes_preserve_existing_map_results() {
    let mut params = serde_json::json!({"date":"1990/01/01","time":"12:00:00",
        "zone":"+08:00","lat":"30n00","lon":"120e00"});
    let baseline = super::compute(&params).unwrap();
    assert_eq!(baseline["eclipse"], Value::Null);
    for which in ["off", "sideways", ""] {
        params["eclipse"] = serde_json::json!(which);
        assert_eq!(super::compute(&params).unwrap(), baseline);
    }
}

#[test]
fn acg_eclipse_numeric_zone_readout_matches_reference() {
    let data = oracle();
    let case = data["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|c| c["name"] == "numeric-fraction-zone")
        .unwrap();
    let actual = super::compute(&case["params"]).unwrap();
    compare(
        &actual["eclipse"],
        &case["expected"],
        "numeric-fraction-zone",
    );
}
