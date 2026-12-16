use xuanyu_western::calc_coordinates::{azimuth, azimuth_python, cotrans, cotrans_python};
use serde_json::{json, Value};

// Captured by running the unchanged reference WebCalcSrv methods against
// pyswisseph 2.10.3.2. The fixture records the source hashes and the precise
// Java-controller-normalized request sent to Python.
#[test]
fn original_coordinate_calculations_match_source_results() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../test-data/backend-calc-coordinates-original.json"
    ))
    .unwrap();
    for case in fixture["cases"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let result = match case["kind"].as_str().unwrap() {
            "azimuth" => azimuth(&case["request"]),
            "cotrans" => cotrans(&case["request"]),
            kind => panic!("unknown fixture kind {kind}"),
        }
        .unwrap_or_else(|err| panic!("{name}: {err}"));
        let actual = result.as_object().unwrap();
        let expected = case["expected"].as_object().unwrap();
        assert_eq!(actual.len(), expected.len(), "{name}: result fields");
        for (key, value) in expected {
            let wanted = value.as_f64().unwrap();
            let got = actual.get(key).and_then(Value::as_f64)
                .unwrap_or_else(|| panic!("{name}: missing numeric {key}"));
            assert!((got - wanted).abs() < 1e-8,
                "{name}.{key}: got {got}, expected {wanted}");
        }
    }
}

#[test]
fn missing_or_non_numeric_required_parameters_are_errors() {
    let complete_azimuth = json!({
        "jdn": 2451545.0, "lat": 39.9, "lon": 116.4, "height": 0,
        "temp": 20, "press": 1000, "coordLat": 12, "coordLon": 120
    });
    for field in ["jdn", "lat", "lon", "height", "temp", "press", "coordLat", "coordLon"] {
        let mut missing = complete_azimuth.clone();
        missing.as_object_mut().unwrap().remove(field);
        assert!(azimuth(&missing).is_err(), "missing {field} must fail");
        for invalid in [json!(null), json!("bad"), json!("NaN"), json!("Infinity"), json!(true), json!([])] {
            let mut request = complete_azimuth.clone();
            request[field] = invalid.clone();
            assert!(azimuth(&request).is_err(), "invalid {field}: {invalid}");
        }
    }
    for field in ["lat", "lon"] {
        let mut missing = json!({"lat": 12, "lon": 120});
        missing.as_object_mut().unwrap().remove(field);
        assert!(cotrans(&missing).is_err(), "missing {field} must fail");
        for invalid in [json!(null), json!("bad"), json!("NaN"), json!("Infinity"), json!(true), json!([])] {
            let mut request = json!({"lat": 12, "lon": 120});
            request[field] = invalid.clone();
            assert!(cotrans(&request).is_err(), "invalid {field}: {invalid}");
        }
    }
    assert!(azimuth(&json!(null)).is_err());
    assert!(cotrans(&json!([])).is_err());
}

#[test]
fn unrepresentable_swiss_result_is_an_error() {
    // Swiss computes NaN pressure for this height when pressure=0. It must not
    // become a successful JSON response with a fabricated/null altitude.
    let request = json!({
        "jdn": 2451545, "lat": 0, "lon": 0, "height": 100000, "temp": 20,
        "press": 0, "coordType": 1, "coordLon": 190.457072438026, "coordLat": 0
    });
    assert!(azimuth(&request).is_err());
}

// These requests are sent directly to the current Python handler. The source
// catches parameter exceptions and returns {"err":"param error"}; both that
// body and successful coordinate results are kept in the source fixture.
#[test]
fn raw_python_coordinate_protocol_matches_current_source() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../test-data/backend-calc-python-original.json"
    )).unwrap();
    assert_eq!(fixture["metadata"]["referenceHead"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
    assert_eq!(fixture["metadata"]["unhandledExceptions"], 0);
    let cases = fixture["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 20);
    for case in cases {
        let name = case["name"].as_str().unwrap();
        let result = match case["kind"].as_str().unwrap() {
            "azimuth" => azimuth_python(&case["request"]),
            "cotrans" => cotrans_python(&case["request"]),
            kind => panic!("unknown fixture kind {kind}"),
        }.unwrap_or_else(|err| panic!("{name}: {err}"));
        let actual = result.as_object().unwrap_or_else(|| panic!("{name}: non-object output"));
        let expected = case["expected"].as_object().unwrap_or_else(|| panic!("{name}: no source output"));
        assert_eq!(actual.len(), expected.len(), "{name}: result fields");
        for (key, wanted) in expected {
            let got = actual.get(key).unwrap_or_else(|| panic!("{name}: missing {key}"));
            if let Some(wanted) = wanted.as_f64() {
                let got = got.as_f64().unwrap_or_else(|| panic!("{name}: nonnumeric {key}"));
                assert!((got - wanted).abs() < 1e-8, "{name}.{key}: got {got}, expected {wanted}");
            } else {
                assert_eq!(got, wanted, "{name}.{key}");
            }
        }
    }
}

#[test]
fn raw_python_requires_each_coordinate_without_java_string_coercion() {
    let complete = json!({
        "jdn": 2451545.0, "lat": 39.9, "lon": 116.4, "height": 0,
        "temp": 20, "press": 1000, "coordType": 0, "coordLat": 12, "coordLon": 120
    });
    let expected = json!({"err": "param error"});
    for field in ["jdn", "lat", "lon", "height", "temp", "press", "coordLat", "coordLon"] {
        let mut missing = complete.clone();
        missing.as_object_mut().unwrap().remove(field);
        assert_eq!(azimuth_python(&missing).unwrap(), expected, "missing {field}");
        for invalid in [json!(null), json!("12"), json!([]), json!({})] {
            let mut request = complete.clone();
            request[field] = invalid.clone();
            assert_eq!(azimuth_python(&request).unwrap(), expected, "{field}: {invalid}");
        }
    }
    for field in ["lat", "lon"] {
        let mut missing = json!({"lat": 12, "lon": 120, "type": -1});
        missing.as_object_mut().unwrap().remove(field);
        assert_eq!(cotrans_python(&missing).unwrap(), expected, "missing {field}");
        for invalid in [json!(null), json!("12"), json!([]), json!({})] {
            let mut request = json!({"lat": 12, "lon": 120, "type": -1});
            request[field] = invalid.clone();
            assert_eq!(cotrans_python(&request).unwrap(), expected, "{field}: {invalid}");
        }
    }
}
