use serde_json::Value;
#[path = "support/historical_v3132.rs"]
mod historical_v3132;
#[path = "support/release_historical_current_source.rs"]
mod release_historical_current_source;
#[path = "support/release_historical_final_java.rs"]
mod release_historical_final_java;
#[path = "support/historical_astrology_v315.rs"]
mod historical_astrology_v315;

fn compare(actual: &Value, expected: &Value, path: &str, errors: &mut Vec<String>) {
    match (actual, expected) {
        (Value::Number(a), Value::Number(b)) if a.as_f64() == b.as_f64() => {}
        (Value::Object(a), Value::Object(b)) => {
            for key in a.keys() {
                match b.get(key) {
                    Some(value) => compare(&a[key], value, &format!("{path}/{key}"), errors),
                    None => errors.push(format!("{path}/{key}: extra key")),
                }
            }
            for key in b.keys() {
                if !a.contains_key(key) {
                    errors.push(format!("{path}/{key}: missing key"));
                }
            }
        }
        (Value::Array(a), Value::Array(b)) => {
            if a.len() != b.len() {
                errors.push(format!("{path}: array length {} != {}", a.len(), b.len()));
            }
            for (index, (a, b)) in a.iter().zip(b).enumerate() {
                compare(a, b, &format!("{path}/{index}"), errors);
            }
        }
        (a, b) if a != b => {
            if errors.len() < 80 {
                errors.push(format!("{path}: actual={a}, source={b}"));
            }
        }
        _ => {}
    }
}

#[test]
fn v312_bce_astrology_flat_matches_source_with_real_lunar_metadata() {
    let oracle: Value = serde_json::from_str(include_str!(
        "../../astrostudycn/test-data/release-v312-bce-astrology.json"
    ))
    .unwrap();
    let changes = historical_v3132::fixture();
    let mut errors = Vec::new();
    for (index, case) in oracle["cases"].as_array().unwrap().iter().enumerate() {
        let actual =
            xuanyu_contract::kinds::c_python_core::astrology::astrology_flat(&case["params"])
                .unwrap_or_else(|error| panic!("{}: {error:?}", case["id"]));
        if let Ok(directory) = std::env::var("XUANYU_BCE_DUMP_DIR") {
            std::fs::create_dir_all(&directory).unwrap();
            std::fs::write(
                std::path::Path::new(&directory).join(format!("{}.json", case["id"].as_str().unwrap())),
                serde_json::to_vec(&actual).unwrap(),
            ).unwrap();
        }
        let id = case["id"].as_str().unwrap();
        let mut expected = case["expected"].clone();
        let source = changes["bce"].get(id).expect("missing 3.13.2 BCE source case");
        historical_v3132::overlay_chart(&mut expected, &actual, source, id);
        release_historical_current_source::apply_bce(&mut expected, case, index);
        release_historical_final_java::apply_bce(&mut expected, case, index, source);
        let mut java_request = case["params"].clone();
        java_request["_su28Rev"] = oracle["cacheRevision"].clone();
        historical_astrology_v315::apply(&mut expected, id, &java_request);
        let mut case_errors = Vec::new();
        compare(
            &actual,
            &expected,
            id,
            &mut case_errors,
        );
        errors.extend(case_errors);
    }
    assert!(errors.is_empty(), "{}", errors.join("\n"));
}
