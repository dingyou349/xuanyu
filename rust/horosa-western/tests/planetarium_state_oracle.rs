//! Full state outputs recorded by directly executing the reference Python
//! state method with real Swiss Ephemeris and the complete BSC5 catalog.
use horosa_western::planetarium_state;
use serde_json::Value;

fn first_difference(expected: &Value, actual: &Value, path: &str) -> Option<String> {
    if path == "$.meta.timingMs.total" {
        return match actual.as_f64() {
            Some(ms) if ms.is_finite() && ms >= 0.0 => None,
            _ => Some(format!("{path}: expected a non-negative runtime")),
        };
    }
    match (expected, actual) {
        (Value::Number(a), Value::Number(b)) => {
            let (Some(a), Some(b)) = (a.as_f64(), b.as_f64()) else {
                return (expected != actual)
                    .then(|| format!("{path}: expected {expected}, got {actual}"));
            };
            // Swiss output is floating-point astronomy, never a hardcoded
            // answer. The absolute bound is under 0.000001 degrees/days.
            ((a - b).abs() > 0.0000002).then(|| {
                format!(
                    "{path}: expected {a:.12}, got {b:.12}, delta {:.12}",
                    (a - b).abs()
                )
            })
        }
        (Value::Object(a), Value::Object(b)) => {
            for (key, value) in a {
                let child = format!("{path}.{key}");
                match b.get(key) {
                    Some(actual_value) => {
                        if let Some(diff) = first_difference(value, actual_value, &child) {
                            return Some(diff);
                        }
                    }
                    None => return Some(format!("{child}: missing from actual")),
                }
            }
            for key in b.keys() {
                if !a.contains_key(key) {
                    return Some(format!("{path}.{key}: unexpected in actual"));
                }
            }
            None
        }
        (Value::Array(a), Value::Array(b)) => {
            if a.len() != b.len() {
                return Some(format!(
                    "{path}: expected {} items, got {}",
                    a.len(),
                    b.len()
                ));
            }
            a.iter()
                .zip(b)
                .enumerate()
                .find_map(|(index, (a, b))| first_difference(a, b, &format!("{path}[{index}]")))
        }
        _ if expected == actual => None,
        _ => Some(format!("{path}: expected {expected}, got {actual}")),
    }
}

#[test]
fn full_planetarium_state_matches_reference_python_and_swiss() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../test-data/backend-planetarium-state-original-oracle.json"
    ))
    .expect("valid reference oracle");
    let cases = fixture["cases"].as_array().expect("reference cases");
    let mut differences = Vec::new();
    for case in cases {
        let name = case["name"].as_str().unwrap();
        let actual = planetarium_state::compute(&case["params"]);
        if case.get("expectedError").is_some() {
            if actual.is_ok() {
                differences.push(format!(
                    "{name}: reference rejected the request, but Rust returned success"
                ));
            }
            continue;
        }
        match actual {
            Ok(actual) => {
                let expected = case["expected"].as_object().unwrap();
                if let Some(actual) = actual.as_object() {
                    // Report one diagnostic per top-level section so a
                    // mismatch in bodies does not mask overlays or stars.
                    for (key, value) in expected {
                        let path = format!("$.{key}");
                        let diff = match actual.get(key) {
                            Some(actual) => first_difference(value, actual, &path),
                            None => Some(format!("{path}: missing from actual")),
                        };
                        if let Some(diff) = diff {
                            differences.push(format!("{name}: {diff}"));
                        }
                    }
                    for key in actual.keys() {
                        if !expected.contains_key(key) {
                            differences.push(format!("{name}: $.{key}: unexpected in actual"));
                        }
                    }
                } else {
                    differences.push(format!("{name}: expected a state object"));
                }
            }
            Err(error) => differences.push(format!("{name}: {error}")),
        }
    }
    assert!(
        differences.is_empty(),
        "planetarium reference differences:\n{}",
        differences.join("\n")
    );
}

#[test]
fn missing_required_observer_fields_fail() {
    for value in [
        serde_json::json!({}),
        serde_json::json!({"date":"2026/01/01"}),
    ] {
        assert!(planetarium_state::compute(&value).is_err());
    }
}

fn assert_java_controller_fixture(content: &str) {
    // The input and expected state are independently recorded from the
    // already-running Java controller. Its jar/source relationship is not
    // asserted by this fixture. In particular, forwarding Python-only keys
    // (such as trailDays or objlists) is a protocol regression.
    let fixture: Value = serde_json::from_str(content).expect("valid Java candidate oracle");
    assert_eq!(fixture["meta"]["sourceBuildVerified"], false);
    let cases = fixture["cases"].as_array().expect("Java candidate cases");
    let mut differences = Vec::new();
    for case in cases {
        let name = case["id"].as_str().unwrap();
        let actual = planetarium_state::compute_java(&case["params"]);
        if case["ok"] == false {
            if actual.is_ok() {
                differences.push(format!("{name}: reference rejected request, Rust returned success"));
            }
            continue;
        }
        match actual {
            Ok(actual) => {
                if let Some(diff) = first_difference(&case["expected"], &actual, "$") {
                    differences.push(format!("{name}: {diff}"));
                }
            }
            Err(error) => differences.push(format!("{name}: {error}")),
        }
    }
    assert!(differences.is_empty(), "Java controller reference differences:\n{}", differences.join("\n"));
}

#[test]
fn java_controller_state_matches_recorded_full_responses() {
    assert_java_controller_fixture(include_str!(
        "../test-data/backend-planetarium-state-java-candidate.json"
    ));
}

#[test]
fn java_south_and_coercion_boundaries_match_recorded_responses() {
    assert_java_controller_fixture(include_str!(
        "../test-data/backend-planetarium-state-java-extra-candidate.json"
    ));
}
