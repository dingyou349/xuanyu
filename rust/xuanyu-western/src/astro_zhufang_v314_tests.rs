use serde_json::{json, Value};
use std::sync::OnceLock;

fn reference() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| {
        serde_json::from_str(include_str!("../test-data/zhufang-v314.json")).unwrap()
    })
}
fn compare(path: &str, expected: &Value, actual: &Value) {
    match expected {
        Value::Number(n) => {
            let a = actual
                .as_f64()
                .unwrap_or_else(|| panic!("{path} missing number"));
            assert!(
                (a - n.as_f64().unwrap()).abs() < 1e-7,
                "{path}: {a} versus {n}"
            );
        }
        Value::Array(rows) => {
            let values = actual
                .as_array()
                .unwrap_or_else(|| panic!("{path} missing rows"));
            assert_eq!(rows.len(), values.len(), "{path} row count");
            for (i, (row, value)) in rows.iter().zip(values).enumerate() {
                compare(&format!("{path}/{i}"), row, value);
            }
        }
        Value::Object(fields) => {
            let values = actual
                .as_object()
                .unwrap_or_else(|| panic!("{path} missing object"));
            assert_eq!(
                fields.keys().collect::<std::collections::BTreeSet<_>>(),
                values.keys().collect::<std::collections::BTreeSet<_>>(),
                "{path} fields"
            );
            for (key, value) in fields {
                compare(&format!("{path}/{key}"), value, &actual[key]);
            }
        }
        _ => assert_eq!(expected, actual, "{path}"),
    }
}

#[test]
fn zhufang_complete_models_match_v314_reference() {
    let mut types = std::collections::BTreeSet::new();
    let mut authorities = std::collections::BTreeSet::new();
    for case in reference()["cases"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let actual = crate::astro_direction_swiss_original::calculate("zhufang", &case["params"])
            .expect(name);
        compare(name, &case["result"], &actual);
        types.insert(actual["humanDesign"]["type"].as_str().unwrap().to_owned());
        authorities.insert(
            actual["humanDesign"]["authority"]
                .as_str()
                .unwrap()
                .to_owned(),
        );
    }
    assert_eq!(
        types.len(),
        5,
        "all five types must have real reference births"
    );
    assert_eq!(
        authorities.len(),
        7,
        "all authority branches must have real reference births"
    );
}

#[test]
fn zhufang_nested_options_are_used_and_missing_birth_fails_closed() {
    let case = &reference()["cases"][1];
    let mut nested = case["params"].clone();
    let quadrant = nested
        .as_object_mut()
        .unwrap()
        .remove("spiritQuadrant")
        .unwrap();
    let node = nested
        .as_object_mut()
        .unwrap()
        .remove("hdTrueNode")
        .unwrap();
    nested["options"] = json!({"spiritQuadrant":quadrant,"hdTrueNode":node});
    let actual = crate::astro_direction_swiss_original::calculate("zhufang", &nested).unwrap();
    compare("nested", &case["result"], &actual);
    for invalid in [
        json!({}),
        json!({"date":"not-a-date"}),
        json!({"date":"2000/02/31"}),
    ] {
        assert!(crate::astro_direction_swiss_original::calculate("zhufang", &invalid).is_err());
    }
}

#[test]
fn zhufang_gate_lines_letters_and_degree_scores_match_all_reference_boundaries() {
    use crate::astro_zhufang_v314 as kernel;
    for case in reference()["gates"].as_array().unwrap() {
        let (gate, line) = kernel::gate_line(case["lon"].as_f64().unwrap());
        assert_eq!(
            json!([gate, line]),
            json!([case["gate"], case["line"]]),
            "{case}"
        );
    }
    for case in reference()["almuten"].as_array().unwrap() {
        let (planet, score) = kernel::degree_almuten(case["lon"].as_f64().unwrap());
        assert_eq!(
            json!([planet, score]),
            json!([case["planet"], case["score"]]),
            "{case}"
        );
    }
    for case in reference()["letters"].as_array().unwrap() {
        assert_eq!(
            json!(kernel::letter_index(
                case["lon"].as_f64().unwrap(),
                case["asc"].as_f64().unwrap()
            )),
            case["index"],
            "{case}"
        );
    }
}

#[test]
fn zhufang_common_coordinate_aliases_preserve_spirit_houses() {
    let case = &reference()["cases"][0];
    let mut q = case["params"].clone();
    let fields = q.as_object_mut().unwrap();
    let lat = fields.remove("lat").unwrap();
    let lon = fields.remove("lon").unwrap();
    fields.insert("latitude".into(), lat);
    fields.insert("longitude".into(), lon);
    let actual = crate::astro_direction_swiss_original::calculate("zhufang", &q).unwrap();
    compare("aliases", &case["result"], &actual);
}
