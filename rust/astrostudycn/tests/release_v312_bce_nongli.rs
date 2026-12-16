use serde_json::Value;

fn differences(actual: &Value, expected: &Value, path: &str, errors: &mut Vec<String>) {
    match (actual, expected) {
        (Value::Number(a), Value::Number(b)) if a.as_f64() == b.as_f64() => {}
        (Value::Object(a), Value::Object(b)) => {
            for key in a.keys().chain(b.keys()) {
                if a.get(key).is_none() || b.get(key).is_none() {
                    errors.push(format!("{path}/{key}: key mismatch"));
                } else {
                    differences(&a[key], &b[key], &format!("{path}/{key}"), errors);
                }
            }
        }
        (Value::Array(a), Value::Array(b)) => {
            if a.len() != b.len() {
                errors.push(format!("{path}: array length {} != {}", a.len(), b.len()));
            }
            for (index, (a, b)) in a.iter().zip(b).enumerate() {
                differences(a, b, &format!("{path}/{index}"), errors);
            }
        }
        (a, b) if a != b => errors.push(format!("{path}: actual={a}, source={b}")),
        _ => {}
    }
}

#[test]
fn v312_bce_western_nongli_matches_live_java_source() {
    let oracle: Value =
        serde_json::from_str(include_str!("../test-data/release-v3161-bce-astrology.json")).unwrap();
    let mut errors = Vec::new();
    for case in oracle["cases"].as_array().unwrap() {
        let args = &case["params"];
        let core = xuanyu_bazi::metaphysics::compute_java_bazi(args).unwrap();
        let actual = astrostudycn::shared_bazi::java_nongli(args, &core)
            .unwrap_or_else(|error| panic!("{}: {error}", case["id"]));
        let mut expected = case["expected"]["chart"]["nongli"].clone();
        expected.as_object_mut().unwrap().remove("bazi");
        expected.as_object_mut().unwrap().remove("direct");
        differences(
            &actual,
            &expected,
            case["id"].as_str().unwrap(),
            &mut errors,
        );
    }
    assert!(errors.is_empty(), "{}", errors.join("\n"));
}
