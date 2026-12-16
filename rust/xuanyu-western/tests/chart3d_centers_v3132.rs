//! J2000 values are from the reference astropy/tests/test_chart3d_multicenter.py.
use xuanyu_western::{chart3d_legacy, chart3d_state};
use serde_json::{json, Value};

fn longitude(result: &Value, id: &str) -> f64 {
    result["bodies"].as_array().unwrap().iter().find(|body| body["id"] == id)
        .unwrap_or_else(|| panic!("missing {id}")).get("lon").unwrap().as_f64().unwrap()
}

#[test]
fn all_planet_centres_use_reference_tt_positions_and_body_sets() {
    let cases = [
        ("moon", 280.500212116, 43.323751211, "Moon"),
        ("mercury", 73.773692037, 91.889280737, "Mercury"),
        ("venus", 2.593493625, 61.565787873, "Venus"),
        ("mars", 179.438846461, 147.963302087, "Mars"),
        ("jupiter", 216.288182665, 205.253086751, "Jupiter"),
        ("saturn", 225.716473699, 220.395663352, "Saturn"),
        ("uranus", 136.413527522, 134.809187515, "Uranus"),
        ("neptune", 123.923960427, 123.193011200, "Neptune"),
        ("pluto", 70.541226038, 71.454778861, "Pluto"),
    ];
    for (center, sun, earth, excluded) in cases {
        let params = json!({"date":"2000-01-01", "time":"12:00:00", "zone":"+00:00",
            "options":{"center":center,"includeMoon":true,"orbitSamples":24}});
        let result = chart3d_legacy::compute(&params).unwrap();
        assert_eq!(result["center"], center);
        assert!((longitude(&result, "Sun") - sun).abs() < 0.00002, "{center} Sun");
        assert!((longitude(&result, "Earth") - earth).abs() < 0.00002, "{center} Earth");
        assert!(result["bodies"].as_array().unwrap().iter().all(|body| body["id"] != excluded));
        assert!(result["eps"].as_f64().unwrap().is_finite());
    }
}

#[test]
fn native_top_level_centre_and_orbit_window_follow_reference() {
    let params = json!({"date":"2000-01-01", "time":"12:00:00", "zone":"+00:00",
        "center":"mars", "includeMoon":true, "orbitSamples":24});
    let result = chart3d_state::compute(&params).unwrap();
    assert_eq!(result["center"], "mars");
    assert_eq!(result["orbits"]["Sun"]["closed"], true);
    assert!((result["orbits"]["Sun"]["periodDays"].as_f64().unwrap() - 1.8808476 * 365.25).abs() < 1e-9);
    assert!((longitude(&result, "Earth") - 147.963302087).abs() < 0.00002);
}

#[test]
fn original_python_full_3d_states_honor_source_request_options() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/backend-chart3d-source-oracle.json"))
        .expect("recorded original Python Chart3DSrv results");
    let cases = fixture["cases"].as_array().unwrap();
    assert!(cases.len() >= 30);
    for case in cases {
        let id = case["id"].as_str().unwrap();
        if case.get("expectedError").is_some() {
            assert!(chart3d_legacy::compute_python(&case["params"]).is_err(), "{id}: source rejected input");
            continue;
        }
        let actual = chart3d_legacy::compute_python(&case["params"])
            .unwrap_or_else(|err| panic!("{id}: {err}"));
        let mut differences = Vec::new();
        source_differences(&case["expected"], &actual, "", &mut differences);
        assert!(differences.is_empty(), "{id}:\n{}", differences.join("\n"));
    }
}

#[test]
fn installed_java_chart3d_forwards_source_options_and_era() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/backend-chart3d-java-candidate.json"))
        .expect("recorded installed Java Chart3DController responses");
    assert_eq!(fixture["meta"]["sourceBuildVerified"], false);
    let cases = fixture["cases"].as_array().unwrap();
    assert!(cases.len() >= 10);
    for case in cases {
        let id = case["id"].as_str().unwrap();
        let actual = chart3d_legacy::compute_java(&case["params"])
            .unwrap_or_else(|err| panic!("{id}: {err}"));
        let mut differences = Vec::new();
        source_differences(&case["expected"], &actual, "", &mut differences);
        assert!(differences.is_empty(), "{id}:\n{}", differences.join("\n"));
    }
}

fn check_infinite_orbit_samples_against_python_source(
    calculate: fn(&Value) -> Result<Value, String>,
) {
    let fixture: Value = serde_json::from_str(include_str!(
        "../test-data/backend-chart3d-infinite-samples-source.json"
    )).expect("recorded original Python Chart3DSrv infinite-sample responses");
    let cases = fixture["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 2);
    let mut failures = Vec::new();
    for (case, (id, sample)) in cases.iter().zip([
        ("positive-infinity", "Infinity"),
        ("negative-infinity", "-Infinity"),
    ]) {
        assert_eq!(case["id"], id);
        assert_eq!(case["params"]["orbitSamples"], sample);
        let expected = &case["expected"];
        let bodies = expected["bodies"].as_array().expect("source bodies");
        let orbits = expected["orbits"].as_object().expect("source orbits");
        assert_eq!(bodies.len(), 10, "{id}: source geo body set");
        assert_eq!(orbits.len(), bodies.len(), "{id}: one orbit per body");
        for body in bodies {
            let name = body["id"].as_str().unwrap();
            assert_eq!(orbits.get(name), Some(&Value::Null), "{id}: {name} orbit");
        }
        match calculate(&case["params"]) {
            Ok(actual) => {
                let mut differences = Vec::new();
                source_differences(expected, &actual, "", &mut differences);
                if !differences.is_empty() {
                    failures.push(format!("{id}:\n{}", differences.join("\n")));
                }
            }
            Err(err) => failures.push(format!("{id}: unexpected error: {err}")),
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

#[test]
fn python_infinite_orbit_samples_preserve_full_source_chart() {
    check_infinite_orbit_samples_against_python_source(chart3d_legacy::compute_python);
}

#[test]
fn java_infinite_orbit_samples_forward_to_python_source_chart() {
    // The installed Java fixture above tests the option whitelist; the
    // controller's orbitSamples line forwards the original value. This checks
    // native Java forwarding against the Python response, not a new Java
    // runtime recording for Infinity.
    check_infinite_orbit_samples_against_python_source(chart3d_legacy::compute_java);
}

#[test]
fn python_and_java_request_boundaries_are_not_conflated() {
    // Java rejects a missing or null field before forwarding, while Python's
    // handler supplies a default time and zone and does not require location.
    assert!(chart3d_legacy::compute_java(&json!({"date":"2000-01-01"})).is_err());
    assert!(chart3d_legacy::compute_java(&json!({"date":"2000-01-01", "time":"12:00:00", "zone":"+00:00", "lat":null, "lon":"0e00"})).is_err());
    assert!(chart3d_legacy::compute_python(&json!({"date":"2000-01-01", "aspects":3})).is_err());
    assert!(chart3d_legacy::compute_java(&json!({"date":"2000-01-01", "time":"12:00:00", "zone":"+00:00", "lat":"0n00", "lon":"0e00", "aspects":"60"})).is_err());
}

#[test]
fn every_chart3d_entry_rejects_overlong_aspect_sets_without_truncating() {
    let angles = vec![60; 257];
    let base = json!({"date":"2000-01-01", "time":"12:00:00", "zone":"+00:00", "lat":"0n00", "lon":"0e00", "orbitSamples":8});
    let mut top = base.clone();
    top["aspects"] = json!(angles);
    assert!(chart3d_legacy::compute_python(&top).is_err());
    assert!(chart3d_legacy::compute_java(&top).is_err());
    assert!(chart3d_legacy::compute(&top).is_err());

    let mut options = base.clone();
    options["options"] = json!({"aspects":vec![60; 257]});
    assert!(chart3d_legacy::compute(&options).is_err());
    let mut encoded = base.clone();
    encoded["aspects"] = json!(serde_json::to_string(&vec![60; 257]).unwrap());
    assert!(chart3d_legacy::compute_java(&encoded).is_err());
    let mut text = base.clone();
    text["aspects"] = json!("6".repeat(257));
    assert!(chart3d_legacy::compute_python(&text).is_err());
    let many_keys = (0..257).map(|i| (i.to_string(), json!(1))).collect::<serde_json::Map<_, _>>();
    let mut object = base.clone();
    object["aspects"] = Value::Object(many_keys);
    assert!(chart3d_legacy::compute_python(&object).is_err());

    // At the boundary, every duplicate must survive rather than being
    // truncated or deduplicated. The identical 60-degree aspect repeats.
    let mut boundary = base;
    boundary["aspects"] = json!(vec![60; 256]);
    boundary["asporb"] = json!(180);
    let result = chart3d_legacy::compute_python(&boundary).unwrap();
    let aspects = result["aspects"].as_array().unwrap();
    assert_eq!(aspects.len(), 45 * 256);
    assert!(aspects.iter().all(|item| item["aspect"].as_f64() == Some(60.0)));
}

fn source_differences(expected: &Value, actual: &Value, path: &str, diffs: &mut Vec<String>) {
    if diffs.len() >= 20 { return; }
    match (expected, actual) {
        (Value::Object(left), Value::Object(right)) => {
            for (key, value) in left {
                let path = format!("{path}/{key}");
                match right.get(key) {
                    Some(found) => source_differences(value, found, &path, diffs),
                    None => diffs.push(format!("{path}: missing")),
                }
                if diffs.len() >= 20 { return; }
            }
            for key in right.keys().filter(|key| !left.contains_key(*key)) {
                diffs.push(format!("{path}/{key}: unexpected"));
                if diffs.len() >= 20 { return; }
            }
        }
        (Value::Array(left), Value::Array(right)) => {
            if left.len() != right.len() { diffs.push(format!("{path}: length {} != {}", right.len(), left.len())); }
            for (i, (a, b)) in left.iter().zip(right).enumerate() {
                source_differences(a, b, &format!("{path}/{i}"), diffs);
                if diffs.len() >= 20 { return; }
            }
        }
        (Value::Number(a), Value::Number(b)) => {
            let (a, b) = (a.as_f64().unwrap(), b.as_f64().unwrap());
            let tolerance = if path.ends_with("/jd") { 1e-9 } else { 1e-8 };
            if (a - b).abs() > tolerance { diffs.push(format!("{path}: {b} != {a}")); }
        }
        _ if expected != actual => diffs.push(format!("{path}: {actual} != {expected}")),
        _ => {}
    }
}
