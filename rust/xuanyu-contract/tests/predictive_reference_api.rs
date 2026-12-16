//! Complete results from the current Python source predictive handlers.
//! The recorder invokes the original PredictSrv/PerChart/flatlib, not Rust.
use flate2::read::GzDecoder;
use serde_json::{json, Value};
use std::sync::OnceLock;

#[test]
fn acg_reference_routes_preserve_the_source_envelopes() {
    use xuanyu_contract::reference_techniques::{dispatch, envelope};

    let event = json!({"kind":"newmoon","direction":"next","fromDate":"0044/03/15","ad":-1,"zone":"+08:00"});
    let base = json!({"date":"1900/01/bad","time":"00:00:00","zone":"+00:00","lat":"39n54","lon":"116e24"});
    for (prefix, error, missing, date, zone) in [
        ("reference/python/location", (200, json!({"ResultCode":0,"Result":{"err":"param error"}})),
            (200, json!({"ResultCode":0,"Result":{"err":"param error"}})), "-0044/03/20", "+08:00"),
        ("reference/java/location", (500, json!({"ResultCode":200001,"Result":"param error"})),
            (500, json!({"ResultCode":120001,"Result":"miss.date"})), "0044/03/18", "+00:00"),
    ] {
        let request = |action, params: &Value| {
            let endpoint = format!("{prefix}/{action}");
            envelope(&endpoint, dispatch(&endpoint, params).expect("ACG route registered"))
        };
        assert_eq!(request("acg", &base), error);
        assert_eq!(request("acgpoint", &json!({})), missing);
        let (status, value) = request("acgevent", &event);
        assert_eq!(status, 200);
        assert_eq!(value["Result"]["date"], date);
        assert_eq!(value["Result"]["zone"], zone);
    }
}

#[test]
fn acg_workbench_uses_java_event_clock_inside_its_existing_envelope() {
    use xuanyu_contract::predictive_rpc::calculate;

    let params = json!({"kind":"newmoon","direction":"next","fromDate":"0044/03/15","ad":-1,"zone":"+08:00"});
    let call = |endpoint| {
        calculate(&json!({"endpoint":endpoint,"params":params}),
            || panic!("ACG expects its supplied date"), || panic!("ACG does not use wall time"))
    };
    let (_, python) = call("reference/python/location/acgevent");
    let (_, java) = call("reference/java/location/acgevent");
    let (status, workbench) = call("location/acgevent");
    assert_eq!(status, 200);
    assert_eq!(python["Result"]["date"], "-0044/03/20");
    assert_eq!(java["Result"]["date"], "0044/03/18");
    assert_eq!(java["Result"]["zone"], "+00:00");
    assert_eq!(workbench, json!({
        "ResultCode": 0, "Result": java["Result"], "completeAcgAvailable": false
    }));
}

#[test]
fn acg_source_preserves_numeric_zero_and_raw_text_house_codes() {
    use xuanyu_contract::reference_techniques::{dispatch, envelope};

    let mut params = json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
        "lat":"39n54","lon":"116e24","clickLat":39.9,"clickLon":116.4});
    for (hsys, expected) in [(json!(0), "W"), (json!(0.0), "W"), (json!("0"), "0")] {
        params["hsys"] = hsys;
        for lang in ["java", "python"] {
            let endpoint = format!("reference/{lang}/location/acgpoint");
            let (status, reply) = envelope(&endpoint, dispatch(&endpoint, &params).expect("ACG route registered"));
            assert_eq!(status, 200);
            assert_eq!(reply["Result"]["hsys"], expected, "{lang} hsys={}", params["hsys"]);
            if expected == "W" {
                assert_eq!(reply["Result"]["cusps"][0], 0.0);
            }
        }
    }
}

#[test]
fn java_bazi_direct_preserves_invalid_civil_date_error() {
    use xuanyu_contract::reference_techniques::{dispatch, envelope};

    let endpoint = "reference/java/bazi/direct";
    let request = json!({"date":"2020-13-01","time":"12:00:00","zone":"+08:00",
        "lat":"39n54","lon":"116e24","gender":true});
    let result = dispatch(endpoint, &request).expect("BaZi direct route registered");
    assert_eq!(envelope(endpoint, result), (500, json!({"ResultCode":200001,"Result":"param error"})));
}

#[test]
fn raw_python_dice_requires_houses_but_java_supplies_the_default() {
    use xuanyu_contract::reference_techniques::{dispatch, envelope};

    let mut params = json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
        "lat":"39n54","lon":"116e24","planet":"Sun","sign":"Aries","house":0});
    let call = |endpoint, params: &Value| {
        envelope(endpoint, dispatch(endpoint, params).expect("dice route registered"))
    };
    assert_eq!(call("reference/python/predict/dice", &params),
        (200, json!({"ResultCode":0,"Result":{"err":"param error"}})));
    let (status, java) = call("reference/java/predict/dice", &params);
    assert_eq!(status, 200);
    assert!(java["Result"]["diceChart"]["chart"]["objects"].is_array());
    params["hsys"] = json!(0);
    let (status, python) = call("reference/python/predict/dice", &params);
    assert_eq!(status, 200);
    assert!(python["Result"]["diceChart"]["chart"]["objects"].is_array());
}

fn source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let data = include_bytes!("../test-data/backend-predictive-python-original.json.gz");
        serde_json::from_reader(GzDecoder::new(&data[..])).expect("original Python source recording")
    })
}

fn compare(expected: &Value, actual: &Value, path: &str) -> Option<String> {
    compare_with_tolerance(expected, actual, path, 1e-8)
}

fn compare_with_tolerance(expected: &Value, actual: &Value, path: &str, tolerance: f64) -> Option<String> {
    match (expected, actual) {
        (Value::Object(expected), Value::Object(actual)) => {
            if expected.len() != actual.len() {
                return Some(format!("{path}: object key counts {} != {}", expected.len(), actual.len()));
            }
            for (key, expected) in expected {
                let next = format!("{path}.{key}");
                let Some(actual) = actual.get(key) else { return Some(format!("{next}: missing")); };
                if let Some(diff) = compare_with_tolerance(expected, actual, &next, tolerance) { return Some(diff); }
            }
            None
        }
        (Value::Array(expected), Value::Array(actual)) => {
            if expected.len() != actual.len() {
                return Some(format!("{path}: array lengths {} != {}", expected.len(), actual.len()));
            }
            expected.iter().zip(actual).enumerate()
                .find_map(|(i, (a, b))| compare_with_tolerance(a, b, &format!("{path}[{i}]"), tolerance))
        }
        (Value::Number(expected), Value::Number(actual)) => {
            let (expected, actual) = (expected.as_f64().unwrap(), actual.as_f64().unwrap());
            ((expected - actual).abs() > tolerance).then(|| format!("{path}: expected {expected}, got {actual}"))
        }
        _ if expected == actual => None,
        _ => Some(format!("{path}: expected {expected}, got {actual}")),
    }
}

fn check_cases(arrays: bool) {
    let mut count = 0;
    let mut failures = Vec::new();
    for case in source()["cases"].as_array().expect("source cases") {
        let expected = &case["expected"];
        if expected.get("err").is_some() || expected.is_array() != arrays { continue; }
        count += 1;
        let name = case["name"].as_str().unwrap();
        let method = case["method"].as_str().unwrap();
        match xuanyu_contract::predictive_reference_api::calculate(method, &case["request"]) {
            Ok(actual) => if let Some(diff) = compare(expected, &actual, name) { failures.push(diff); },
            Err(error) => failures.push(format!("{name}: unexpected error {error}")),
        }
    }
    assert!(count >= if arrays { 8 } else { 7 }, "missing source cases: {count}");
    assert!(failures.is_empty(), "source differences:\n{}", failures.join("\n"));
}

#[test]
fn python_annual_series_match_complete_source_response() { check_cases(true); }

#[test]
fn python_dated_snapshots_match_complete_source_response() { check_cases(false); }

#[test]
fn python_source_rejections_remain_errors() {
    let mut count = 0;
    for case in source()["cases"].as_array().unwrap() {
        if case["expected"].get("err").is_none() { continue; }
        count += 1;
        assert!(xuanyu_contract::predictive_reference_api::calculate(
            case["method"].as_str().unwrap(), &case["request"]).is_err(),
            "{}: source rejected the request", case["name"]);
    }
    assert!(count >= 4, "missing source error cases");
    for request in [json!(null), json!([]), json!(42), json!("bad")] {
        for method in ["profection", "solararc", "planetaryarc"] {
            assert!(xuanyu_contract::predictive_reference_api::calculate(method, &request).is_err());
        }
    }
}

// Complete wire results from the installed Java controller, including its
// own conversion and forwarding rules. The request body is retained as JSON
// text so its input types and exact key omission survive serialization.
fn java_source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let data = include_bytes!("../test-data/backend-predictive-java-original.json.gz");
        serde_json::from_reader(GzDecoder::new(&data[..])).expect("installed Java predictive recording")
    })
}

fn check_java_cases(annual_inputs: bool) {
    let fixture = java_source();
    assert_eq!(fixture["meta"]["sourceBuildVerified"], false);
    assert!(fixture["meta"]["runtimeJars"]["astrostudy-1.0.0.jar"].is_string());
    assert!(fixture["meta"]["runtimeJars"]["boundless-1.2.1.2.jar"].is_string());
    let mut count = 0;
    let mut success = 0;
    let mut failures = Vec::new();
    for case in fixture["cases"].as_array().expect("Java predictive source cases") {
        let request: Value = serde_json::from_str(case["requestJson"].as_str().unwrap()).unwrap();
        let is_annual = request.get("datetime").is_none_or(|value| value.is_null() || value.as_str() == Some(""));
        if is_annual != annual_inputs { continue; }
        count += 1;
        let name = case["id"].as_str().unwrap();
        let method = case["method"].as_str().unwrap();
        let actual = xuanyu_contract::predictive_reference_api::calculate_java(method, &request);
        if case["ok"].as_bool().expect("recorded Java status") {
            success += 1;
            match actual {
                Ok(actual) => if let Some(diff) = compare(&case["response"]["Result"], &actual, name) { failures.push(diff); },
                Err(error) => failures.push(format!("{name}: unexpected error {error}")),
            }
        } else if let Ok(actual) = actual {
            failures.push(format!("{name}: source rejected request, native returned {actual}"));
        }
    }
    assert_eq!(count, if annual_inputs { 6 } else { 19 }, "unexpected Java fixture coverage");
    if !annual_inputs { assert!(success >= 4, "missing successful Java dated results"); }
    assert!(failures.is_empty(), "installed Java predictive differences:\n{}", failures.join("\n"));
}

#[test]
fn java_missing_null_and_empty_datetime_match_installed_source() { check_java_cases(true); }

#[test]
fn java_dated_settings_and_rejections_match_installed_source() { check_java_cases(false); }

#[test]
fn java_zero_target_zone_obeys_each_methods_installed_semantics() {
    let fixture: Value = serde_json::from_reader(GzDecoder::new(&include_bytes!(
        "../test-data/backend-predictive-java-zone-original.json.gz"
    )[..])).expect("installed Java target-zone recording");
    assert_eq!(fixture["meta"]["sourceBuildVerified"], false);
    let cases = fixture["cases"].as_array().expect("Java target-zone cases");
    assert_eq!(cases.len(), 8);
    let mut failures = Vec::new();
    for case in cases {
        let name = case["id"].as_str().unwrap();
        assert_eq!(case["httpStatus"], 200, "{name} source HTTP status");
        assert_eq!(case["response"]["ResultCode"], 0, "{name} source result code");
        let request: Value = serde_json::from_str(case["requestJson"].as_str().unwrap()).unwrap();
        let method = case["method"].as_str().unwrap();
        for (adapter, result) in [
            ("Java", xuanyu_contract::predictive_reference_api::calculate_java(method, &request)),
            // These requests explicitly include the Java-forwarded defaults and
            // non-null fields, so their underlying Python calls are identical.
            ("Python", xuanyu_contract::predictive_reference_api::calculate(method, &request)),
        ] {
            match result {
                Ok(actual) => if let Some(diff) = compare(&case["response"]["Result"], &actual, name) {
                    failures.push(format!("{adapter}: {diff}"));
                },
                Err(error) => failures.push(format!("{adapter}: {name}: unexpected error {error}")),
            }
        }
    }
    assert!(failures.is_empty(), "target-zone differences:\n{}", failures.join("\n"));
}

#[test]
fn flat_native_arcs_and_profection_match_java_era_and_zero_zone_inputs() {
    use xuanyu_contract::astro_predictive::{arc_native, profection_native};
    use xuanyu_contract::reference_techniques::dispatch;

    let eras: Value = serde_json::from_reader(GzDecoder::new(&include_bytes!(
        "../test-data/backend-predictive-python-boundaries-original.json.gz"
    )[..])).unwrap();
    let zones: Value = serde_json::from_reader(GzDecoder::new(&include_bytes!(
        "../test-data/backend-predictive-java-zone-original.json.gz"
    )[..])).unwrap();
    let era_cases = eras["cases"].as_array().unwrap().iter().filter_map(|case| {
        let request = &case["request"];
        let ad = &request["ad"];
        (*ad == json!(false) || *ad == json!(0.9) || *ad == json!("0.9"))
            .then_some((case["method"].as_str().unwrap(), request.clone(), None))
    });
    let zone_cases = zones["cases"].as_array().unwrap().iter().filter_map(|case| {
        let method = case["method"].as_str().unwrap();
        let request: Value = serde_json::from_str(case["requestJson"].as_str().unwrap()).unwrap();
        (request["dirZone"] == json!(0) || request["dirZone"] == json!(false))
            .then_some((method, request, Some(&case["response"]["Result"])))
    });
    let mut checked = 0;
    let mut differences = Vec::new();
    for (method, request, recorded) in era_cases.chain(zone_cases) {
        let endpoint = format!("reference/java/predict/{method}");
        let source = dispatch(&endpoint, &request).unwrap().unwrap();
        let source = &source["Result"];
        if let Some(recorded) = recorded {
            assert!(compare(recorded, source, &endpoint).is_none(), "changed original target-zone result");
        }
        let mut native = request.clone();
        let (date, time) = request["datetime"].as_str().unwrap().split_once(' ').unwrap();
        native["targetDate"] = json!(date);
        native["targetTime"] = json!(time);
        let calculate = |params: &Value| match method {
            "profection" => profection_native(params),
            "solararc" => arc_native(params, false),
            "planetaryarc" => arc_native(params, true),
            _ => unreachable!("non-arc fixture method {method}"),
        };
        let actual = calculate(&native).unwrap();
        if let Some(difference) = compare_with_tolerance(source, &actual, &endpoint, 0.0) {
            differences.push(format!("ad={}, dirZone={}: {difference}", native["ad"], native["dirZone"]));
        }
        if recorded.is_none() {
            // The shipped date controls keep the signed natal date and send
            // the target era independently after editing the target date.
            native["date"] = json!(format!("-{}", request["date"].as_str().unwrap()));
            native["ad"] = json!(1);
            let signed = calculate(&native).unwrap();
            if let Some(difference) = compare_with_tolerance(source, &signed, &endpoint, 0.0) {
                differences.push(format!("signed natal: {difference}"));
            }
        }
        checked += 1;
    }
    assert_eq!(checked, 13);
    assert!(differences.is_empty(), "flat native versus original Java:\n{}", differences.join("\n"));
}

#[test]
fn native_predictive_scalar_options_match_signed_java_results() {
    use xuanyu_contract::western_calculation_endpoints::predict_method;
    use sha2::{Digest, Sha256};

    let recording: Value = serde_json::from_reader(GzDecoder::new(&include_bytes!(
        "../test-data/native-predictive-java-scalar-original.json.gz"
    )[..]))
    .unwrap();
    assert_eq!(
        recording["referenceRevision"],
        "b4c252f0d8aa7844c2983baf4bc727f72e2670fc"
    );
    let cases = recording["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 7);
    let mut differences = Vec::new();
    let digest = |text: &str| format!("{:x}", Sha256::digest(text.as_bytes()));
    for case in cases {
        let label = case["caseId"].as_str().unwrap();
        let raw = case["requestText"].as_str().unwrap();
        let decoded = case["decodedText"].as_str().unwrap();
        assert_eq!(digest(raw), case["requestSha256"].as_str().unwrap());
        assert_eq!(digest(decoded), case["decodedSha256"].as_str().unwrap());
        let mut params: Value = serde_json::from_str(raw).unwrap();
        let source: Value = serde_json::from_str(decoded).unwrap();
        assert_eq!(source["ResultCode"], 0);
        let mut expected = source["Result"].clone();
        let datetime = params["datetime"].as_str().unwrap();
        let (date, time) = datetime.split_once(' ').unwrap_or((datetime, "00:00:00"));
        let (target_date, target_time) = (json!(date), json!(time));
        params["targetDate"] = target_date;
        params["targetTime"] = target_time;
        let method = match case["endpoint"].as_str().unwrap() {
            "/predict/solararc" => "solar_arc",
            "/predict/profection" => "profection",
            "/predict/solarreturn" | "/predict/lunarreturn" => {
                let is_solar = case["endpoint"] == "/predict/solarreturn";
                params["returnType"] = json!(if is_solar { "solar" } else { "lunar" });
                for (target, direction, natal) in [
                    ("returnLat", "dirLat", "lat"),
                    ("returnLon", "dirLon", "lon"),
                    ("returnZone", "dirZone", "zone"),
                ] {
                    params[target] = params.get(direction).unwrap_or(&params[natal]).clone();
                }
                if is_solar && expected.get("pos").is_none() {
                    // The native workbench also displays its explicit return
                    // location when it coincides with the source natal place.
                    expected["pos"] = json!({"lat":39.9,"lon":116.4});
                }
                "solar_lunar_return"
            }
            endpoint => panic!("unexpected endpoint {endpoint}"),
        };
        let actual = predict_method(method, &params, || panic!("explicit real wire target"));
        match actual {
            Ok(actual) => {
                if let Some(diff) = compare_with_tolerance(&expected, &actual, "", 0.0) {
                    differences.push(format!("{label}: {diff}"));
                }
            }
            Err(error) => differences.push(format!("{label}: {error}")),
        }
    }
    assert!(differences.is_empty(), "native Java scalar differences:\n{}", differences.join("\n"));
}

#[test]
fn python_ad_and_zodiacal_coercions_match_current_source() {
    let fixture: Value = serde_json::from_reader(GzDecoder::new(&include_bytes!(
        "../test-data/backend-predictive-python-boundaries-original.json.gz"
    )[..])).expect("Python predictive parameter-boundary recording");
    let cases = fixture["cases"].as_array().expect("Python parameter-boundary cases");
    assert_eq!(cases.len(), 27);
    let mut failures = Vec::new();
    for case in cases {
        let name = case["name"].as_str().unwrap();
        let expected = &case["expected"];
        let method = case["method"].as_str().unwrap();
        let actual = xuanyu_contract::predictive_reference_api::calculate(method, &case["request"]);
        if expected.get("err").is_some() {
            if actual.is_ok() { failures.push(format!("{name}: source rejected request")); }
        } else {
            match actual {
                Ok(actual) => if let Some(diff) = compare(expected, &actual, name) { failures.push(diff); },
                Err(error) => failures.push(format!("{name}: unexpected error {error}")),
            }
        }
    }
    assert!(failures.is_empty(), "Python parameter-boundary differences:\n{}", failures.join("\n"));
}
