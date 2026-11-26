use super::calculate;
use serde_json::Value;
#[path = "astro_current_derived_fixture.rs"]
mod current_derived_fixture;

// Keep the Windows 3.13 inputs; compare every case with the independent
// current-source /chart13 and /chart12 responses for those same inputs.
#[test]
fn auxiliary_chart_positions_and_houses_match_windows_v313() {
    let mut fixture: Value = serde_json::from_str(include_str!(
        "../test-data/aux-derived-reference-v313.json"
    )).unwrap();
    current_derived_fixture::expectations("aux", &mut fixture, &["objects", "houses"]);
    for case in fixture["cases"].as_array().unwrap() {
        let name = case["id"].as_str().unwrap();
        let method = case["method"].as_str().unwrap();
        let result = calculate(method, &case["params"])
            .unwrap_or_else(|error| panic!("{name}: {error}"));
        for group in ["objects", "houses"] {
            let actual = result["chart"]["chart"][group].as_array()
                .unwrap_or_else(|| panic!("{name}: missing {group}"));
            for expected in case[group].as_array().unwrap() {
                let id = expected["id"].as_str().unwrap();
                let point = actual.iter().find(|point| point["id"] == id)
                    .unwrap_or_else(|| panic!("{name}: missing {group}/{id}"));
                for field in ["lon", "signlon"] {
                    let a = point[field].as_f64().unwrap();
                    let b = expected[field].as_f64().unwrap();
                    assert!((a - b).abs() < 0.0003,
                        "{name}/{id}/{field}: {a} != {b}");
                }
                for field in ["sign", "house", "size", "hsysDerived"] {
                    if expected.get(field).is_some() {
                        assert_eq!(point[field], expected[field], "{name}/{id}/{field}");
                    }
                }
            }
        }
    }
}

fn reinit_cases() -> Value {
    let mut fixture: Value = serde_json::from_str(include_str!("../test-data/aux-divisional-reinit-v313.json")).unwrap();
    current_derived_fixture::expectations("reinit", &mut fixture,
        &["objects", "lots", "positions", "surround", "guoStarSect"]);
    fixture
}

fn assert_reference(expected: &Value, actual: &Value, path: &str) {
    match (expected, actual) {
        (Value::Number(a), Value::Number(b)) => {
            let (a, b) = (a.as_f64().unwrap(), b.as_f64().unwrap());
            assert!((a - b).abs() < 0.0003, "{path}: {a} != {b}");
        },
        (Value::Array(a), Value::Array(b)) => {
            assert_eq!(a.len(), b.len(), "{path}: length");
            for (i, (x, y)) in a.iter().zip(b).enumerate() {
                assert_reference(x, y, &format!("{path}[{i}]"));
            }
        },
        (Value::Object(a), Value::Object(b)) => for (key, value) in a {
            assert_reference(value, b.get(key).unwrap_or(&Value::Null), &format!("{path}.{key}"));
        },
        _ => assert_eq!(expected, actual, "{path}"),
    }
}

#[test]
fn auxiliary_divisional_reinit_fortune_and_orbs_match_windows_v313() {
    for case in reinit_cases()["cases"].as_array().unwrap() {
        let name = case["id"].as_str().unwrap();
        let result = calculate(case["method"].as_str().unwrap(), &case["params"]).unwrap();
        let objects = result["chart"]["chart"]["objects"].as_array().unwrap();
        for expected in case["objects"].as_array().unwrap() {
            let id = expected["id"].as_str().unwrap();
            let actual = objects.iter().find(|object| object["id"] == id).unwrap();
            assert_reference(expected, actual, &format!("{name}/{id}"));
        }
    }
}

#[test]
fn auxiliary_divisional_reinit_surround_matches_windows_v313() {
    for case in reinit_cases()["cases"].as_array().unwrap() {
        let name = case["id"].as_str().unwrap();
        let result = calculate(case["method"].as_str().unwrap(), &case["params"]).unwrap();
        if !case["surround"].is_null() { assert_reference(&case["surround"], &result["chart"]["surround"], name); }
    }
}

#[test]
fn auxiliary_divisional_reinit_guostar_matches_windows_v313() {
    for case in reinit_cases()["cases"].as_array().unwrap() {
        let name = case["id"].as_str().unwrap();
        let result = calculate(case["method"].as_str().unwrap(), &case["params"]).unwrap();
        if !case["guoStarSect"].is_null() { assert_reference(&case["guoStarSect"], &result["chart"]["guoStarSect"], name); }
    }
}

#[test]
fn auxiliary_divisional_reinit_lots_match_windows_v313() {
    for case in reinit_cases()["cases"].as_array().unwrap() {
        let name = case["id"].as_str().unwrap();
        let result = calculate(case["method"].as_str().unwrap(), &case["params"]).unwrap();
        let lots = result["chart"]["lots"].as_array().unwrap();
        for expected in case["lots"].as_array().unwrap() {
            let id = expected["id"].as_str().unwrap();
            let actual = lots.iter().find(|lot| lot["id"] == id).unwrap();
            assert_reference(expected, actual, &format!("{name}/{id}"));
        }
    }
}

#[test]
fn auxiliary_harmonic_draconic_position_summaries_match_windows_v313() {
    for case in reinit_cases()["cases"].as_array().unwrap() {
        let Some(positions) = case["positions"].as_array() else { continue };
        let name = case["id"].as_str().unwrap();
        let result = calculate(case["method"].as_str().unwrap(), &case["params"]).unwrap();
        let actual = result["positions"].as_array().unwrap();
        for expected in positions {
            let id = expected["id"].as_str().unwrap();
            let row = actual.iter().find(|row| row["id"] == id).unwrap();
            assert_reference(expected, row, &format!("{name}/{id}"));
        }
    }
}

#[test]
fn auxiliary_divisional_summary_uses_the_final_positions() {
    for case in reinit_cases()["cases"].as_array().unwrap() {
        if !["chart13", "chart12"].contains(&case["method"].as_str().unwrap()) { continue; }
        let result = calculate(case["method"].as_str().unwrap(), &case["params"]).unwrap();
        let objects = result["chart"]["chart"]["objects"].as_array().unwrap();
        for row in result["positions"].as_array().unwrap() {
            let point = objects.iter().find(|point| point["id"] == row["id"]).unwrap();
            assert_reference(&point["lon"], &row["lon"], case["id"].as_str().unwrap());
        }
    }
}

#[test]
fn auxiliary_divisional_primary_settings_echo_matches_windows_v313() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/aux-divisional-params-v313.json")).unwrap();
    for case in fixture["cases"].as_array().unwrap() {
        let result = calculate(case["method"].as_str().unwrap(), &case["params"]).unwrap();
        assert_reference(&case["expected"], &result["chart"]["params"], case["id"].as_str().unwrap());
    }
}
