//! Source-recorded `/predict/zr` request and complete result contracts.
//! `backend-zodiacal-release-record-oracle.py` runs the reference handler,
//! PerChart and ZR recursion unchanged; no result comes from this Rust code.
#[path = "../src/zodiacal_release_api.rs"]
mod zodiacal_release_api;
#[path = "support/western_v3161.rs"]
mod western_v3161;

use flate2::read::GzDecoder;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::sync::OnceLock;

fn source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let data = include_bytes!("../test-data/backend-zodiacal-release-original.json.gz");
        assert_eq!(format!("{:x}", Sha256::digest(data)),
            "4e188ba39333552c7eff188ca32b64ee538c80411414ca7cfeeef020ff20d775");
        let mut recording: Value = serde_json::from_reader(std::io::BufReader::new(GzDecoder::new(&data[..])))
            .expect("original ZR source recording");
        let cases = recording["cases"].as_array_mut().unwrap();
        assert_eq!(cases.len(), 45);
        for case in cases {
            let current = western_v3161::response(
                "python-zr", case["name"].as_str().unwrap(), &case["request"],
            );
            assert_eq!(current.get("err"), case["expected"].get("err"), "{}", case["name"]);
            case["expected"] = current;
        }
        recording
    })
}

fn compare(expected: &Value, actual: &Value, path: &str) -> Option<String> {
    match (expected, actual) {
        (Value::Object(expected), Value::Object(actual)) => {
            if expected.len() != actual.len() {
                return Some(format!("{path}: different object keys"));
            }
            for (key, expected) in expected {
                let next = format!("{path}.{key}");
                let Some(actual) = actual.get(key) else {
                    return Some(format!("{next}: missing"));
                };
                if let Some(diff) = compare(expected, actual, &next) {
                    return Some(diff);
                }
            }
            None
        }
        (Value::Array(expected), Value::Array(actual)) => {
            if expected.len() != actual.len() {
                return Some(format!(
                    "{path}: expected {} items, got {}",
                    expected.len(),
                    actual.len()
                ));
            }
            expected
                .iter()
                .zip(actual)
                .enumerate()
                .find_map(|(i, (a, b))| compare(a, b, &format!("{path}[{i}]")))
        }
        (Value::Number(expected), Value::Number(actual)) => {
            let (a, b) = (expected.as_f64().unwrap(), actual.as_f64().unwrap());
            ((a - b).abs() > 1e-8).then(|| format!("{path}: expected {a}, got {b}"))
        }
        _ if expected == actual => None,
        _ => Some(format!("{path}: expected {expected}, got {actual}")),
    }
}

#[test]
fn complete_release_trees_match_original_handler_for_each_recorded_request() {
    let mut successes = 0;
    let mut failures = Vec::new();
    for case in source()["cases"].as_array().unwrap() {
        if case["expected"].get("err").is_some() {
            continue;
        }
        successes += 1;
        let name = case["name"].as_str().unwrap();
        match zodiacal_release_api::calculate(&case["request"]) {
            Ok(actual) => {
                if let Some(diff) = compare(&case["expected"], &actual, "result") {
                    failures.push(format!("{name}: {diff}"));
                }
            }
            Err(error) => failures.push(format!("{name}: unexpected error {error}")),
        }
    }
    assert!(successes >= 25, "missing source cases");
    assert!(
        failures.is_empty(),
        "original ZR differences:\n{}",
        failures.join("\n")
    );
}

#[test]
fn source_invalid_requests_fail_without_fabricating_a_release_tree() {
    let mut errors = 0;
    for case in source()["cases"].as_array().unwrap() {
        if case["expected"].get("err").is_none() {
            continue;
        }
        errors += 1;
        assert!(
            zodiacal_release_api::calculate(&case["request"]).is_err(),
            "{}: original handler rejected {}",
            case["name"],
            case["request"]
        );
    }
    assert!(errors >= 6, "missing source error cases");
    for invalid in [json!(null), json!([]), json!(42), json!("bad")] {
        assert!(
            zodiacal_release_api::calculate(&invalid).is_err(),
            "{invalid}"
        );
    }
}

#[test]
fn source_default_sign_depends_on_the_actual_chart_fortune() {
    let cases = source()["cases"].as_array().unwrap();
    let day = cases
        .iter()
        .find(|case| case["name"] == "default-fortune-all-levels")
        .unwrap();
    let night = cases
        .iter()
        .find(|case| case["name"] == "default-fortune-night")
        .unwrap();
    for case in [day, night] {
        let actual = zodiacal_release_api::calculate(&case["request"]).unwrap();
        assert_eq!(
            actual["zr"][0]["sign"], case["expected"]["zr"][0]["sign"],
            "{}",
            case["name"]
        );
    }
    assert_ne!(
        day["expected"]["zr"][0]["sign"], night["expected"]["zr"][0]["sign"],
        "the independent recordings must distinguish the two source charts"
    );
}

#[test]
fn standard_chart_uses_original_fortune_and_full_depth() {
    let bytes = include_bytes!("../test-data/reference-public-zr-defaults.json");
    assert_eq!(format!("{:x}", Sha256::digest(bytes)),
        "f29e05cf08caa487c72db7889e575a508910d3658723a83041890b0b2ae6fb21");
    let fixture: Value = serde_json::from_slice(bytes).unwrap();
    assert_eq!(fixture["sourceEndpoint"], "/predict/zr");
    assert_eq!(fixture["referenceRevision"], "b4c252f0d8aa7844c2983baf4bc727f72e2670fc");
    let cases = fixture["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 24);
    let current = |case: &Value| {
        let validated = xuanyu_contract::validate(&case["request"]).unwrap();
        // The original public requests omit the default depth. Our validator
        // materializes it explicitly before forwarding to the ZR controller.
        let mut input = Value::Object(xuanyu_contract::java_args(&validated));
        assert_eq!(input.as_object_mut().unwrap().remove("stopLevelIdx"), Some(json!(3)));
        let row = western_v3161::row("public-zr", case["id"].as_str().unwrap(), &input);
        assert_eq!(row["requestSha256"], case["sourceRequestSha256"]);
        assert_eq!(row["firstSign"], case["firstSign"]);
        row
    };
    for case in cases {
        let validated = xuanyu_contract::validate(&case["request"]).unwrap();
        let result = xuanyu_contract::calculate_legacy(&validated).unwrap();
        assert_eq!(result["zr"][0]["sign"], case["firstSign"], "{}", case["id"]);
        let mut digest = Sha256::new();
        hash_tree(&mut digest, &result);
        assert_eq!(format!("{:x}", digest.finalize()), current(case)["resultSha256"],
            "complete original Fortune tree for {}", case["id"]);
    }

    let mut explicit_fortune = cases[0]["request"].clone();
    explicit_fortune["params"]["options"] = json!({"startSign": "Pars Fortuna"});
    let result = xuanyu_contract::calculate_legacy(&xuanyu_contract::validate(&explicit_fortune).unwrap()).unwrap();
    let mut digest = Sha256::new();
    hash_tree(&mut digest, &result);
    assert_eq!(format!("{:x}", digest.finalize()), current(&cases[0])["resultSha256"]);
}

// Matches record-public-zr-defaults.py. Numeric spelling and object order are
// transport details. All JSON primitive types, keys and array order are hashed.
fn hash_tree(digest: &mut Sha256, tree: &Value) {
    let size = |n: usize| u32::try_from(n).unwrap().to_be_bytes();
    match tree {
        Value::Null => digest.update(b"n"),
        Value::Bool(value) => digest.update(if *value { b"t" } else { b"f" }),
        Value::Number(value) => {
            digest.update(b"d");
            let number = value.as_f64().unwrap();
            digest.update((if number == 0.0 { 0.0 } else { number }).to_be_bytes());
        }
        Value::String(value) => {
            digest.update(b"s");
            digest.update(size(value.len()));
            digest.update(value.as_bytes());
        }
        Value::Array(values) => {
            digest.update(b"[");
            digest.update(size(values.len()));
            for value in values { hash_tree(digest, value); }
        }
        Value::Object(values) => {
            digest.update(b"{");
            digest.update(size(values.len()));
            let mut keys: Vec<_> = values.keys().collect();
            keys.sort_unstable();
            for key in keys {
                hash_tree(digest, &Value::String(key.clone()));
                hash_tree(digest, &values[key]);
            }
        }
    }
}

#[test]
fn source_keeps_decimal_coordinates_and_ignores_nested_options() {
    let cases = source()["cases"].as_array().unwrap();
    let find = |name: &str| cases.iter().find(|case| case["name"] == name).unwrap();
    let exact = find("decimal-fortune-boundary");
    let quantized = find("quantized-fortune-boundary");
    assert_eq!(exact["expected"]["zr"][0]["sign"], "Taurus");
    assert_eq!(quantized["expected"]["zr"][0]["sign"], "Gemini");
    for case in [exact, quantized, find("nested-options-ignored")] {
        let actual = zodiacal_release_api::calculate(&case["request"]).unwrap();
        assert_eq!(
            actual["zr"][0]["sign"], case["expected"]["zr"][0]["sign"],
            "{}",
            case["name"]
        );
    }

    let mut public = json!({
        "kind": "zodiacalrelease", "name": "Fortune bounds",
        "params": {"date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
            "latitude": 39.9013, "longitude": -160.65445, "gender": "male",
            "hsys": 1, "options": {"stopLevelIdx": 0}}
    });
    for (keep_decimals, source) in [(true, exact), (false, quantized)] {
        public["params"]["options"]["exactCoordinates"] = json!(keep_decimals);
        let validated = xuanyu_contract::validate(&public).unwrap();
        let actual = xuanyu_contract::calculate_legacy(&validated).unwrap();
        assert_eq!(compare(&source["expected"], &actual, "result"), None);
    }
}

#[test]
fn numeric_offsets_keep_source_precision_at_local_midnight() {
    let cases = source()["cases"].as_array().unwrap();
    for name in [
        "numeric-zone-5.51-midnight",
        "numeric-zone-5.504-midnight",
        "numeric-zone-negative-5.51-midnight",
    ] {
        let case = cases.iter().find(|case| case["name"] == name)
            .unwrap_or_else(|| panic!("missing independently recorded case {name}"));
        let actual = zodiacal_release_api::calculate(&case["request"])
            .unwrap_or_else(|error| panic!("{name}: {error}"));
        assert!(compare(&case["expected"], &actual, name).is_none(),
            "{}", compare(&case["expected"], &actual, name).unwrap());
    }
}
