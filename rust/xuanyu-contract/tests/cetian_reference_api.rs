//! Full Python CeTianSrv.pan responses recorded with independent input data.
use flate2::read::GzDecoder;
use serde_json::Value;

fn difference(expected: &Value, actual: &Value, path: &str) -> Option<String> {
    match (expected, actual) {
        (Value::Object(left), Value::Object(right)) => {
            for (key, value) in left {
                let next = format!("{path}/{key}");
                match right.get(key) {
                    Some(other) => if let Some(diff) = difference(value, other, &next) { return Some(diff); },
                    None => return Some(format!("{next}: missing")),
                }
            }
            right.keys().find(|key| !left.contains_key(*key)).map(|key| format!("{path}/{key}: unexpected"))
        }
        (Value::Array(left), Value::Array(right)) => {
            if left.len() != right.len() {
                return Some(format!("{path}: length {} != {}", right.len(), left.len()));
            }
            for (index, (a, b)) in left.iter().zip(right).enumerate() {
                if let Some(diff) = difference(a, b, &format!("{path}/{index}")) { return Some(diff); }
            }
            None
        }
        // Swiss Julian days may differ by less than 0.01 seconds across the
        // independently linked C/Python bindings; all other numbers exact.
        (Value::Number(_), Value::Number(_)) if path.ends_with("/julian_day") => {
            let (a, b) = (expected.as_f64().unwrap(), actual.as_f64().unwrap());
            if (a - b).abs() < 1e-7 { None } else { Some(format!("{path}: {b} != reference {a}")) }
        }
        (Value::Number(_), Value::Number(_)) if expected.as_f64() == actual.as_f64() => None,
        _ if expected == actual => None,
        _ => Some(format!("{path}: actual {} != reference {}", actual.to_string().chars().take(160).collect::<String>(), expected.to_string().chars().take(160).collect::<String>())),
    }
}

#[test]
fn complete_pan_matches_independently_recorded_python_responses() {
    let bytes = include_bytes!("../test-data/backend-cetian-pan-original.json.gz");
    let fixture: Value = serde_json::from_reader(GzDecoder::new(&bytes[..])).expect("original source recording");
    let cases = fixture["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 20);
    for name in ["requested-classic", "corrected-leap-month", "book-default", "book-schools", "field-date-default-time", "historical-julian", "historical-bce", "missing-date", "source-invalid-sxtwl-month"] {
        assert!(cases.iter().any(|case| case["name"] == name), "missing {name}");
    }
    let mut differences = Vec::new();
    let (mut successes, mut failures) = (0, 0);
    for case in cases {
        let name = case["name"].as_str().unwrap();
        let expected = &case["response"];
        let actual = xuanyu_contract::cetian_reference_api::calculate(&case["request"]);
        let mismatch = match expected["ResultCode"].as_i64().unwrap() {
            0 => { successes += 1; match actual {
                Ok(actual) => difference(&expected["Result"], &actual, "Result"),
                Err(error) => Some(format!("unexpected error: {error}")),
            } },
            -1 => { failures += 1; actual.ok().map(|_| "source rejected but native succeeded".to_string()) },
            code => panic!("{name}: unexpected source status {code}"),
        };
        if let Some(mismatch) = mismatch { differences.push(format!("{name}: {mismatch}")); }
    }
    assert!(successes >= 10 && failures >= 4, "source mix changed: {successes} successes, {failures} errors");
    assert!(differences.is_empty(), "complete pan source differences:\n{}", differences.join("\n"));
}
