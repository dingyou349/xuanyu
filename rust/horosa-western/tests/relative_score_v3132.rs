use horosa_western::astro_direction_swiss_original::calculate;
use serde_json::{json, Value};

// The frozen expectations come from the actual v3.13.2 Python score function.
#[test]
fn relative_score_matches_v3132_oracle_for_mirrors_orbs_and_real_chartcomp_rows() {
    let oracle: Value = serde_json::from_str(include_str!(
        "../../../web/tests/fixtures/relative-score-v3132.json"
    )).unwrap();
    let historical: Value = serde_json::from_str(include_str!(
        "../../../web/tests/fixtures/relative-extra-original-source-oracle.json"
    )).unwrap();
    for case in oracle["cases"].as_array().unwrap() {
        let comp = if let Some(source) = case.get("source") {
            let index = source["index"].as_u64().unwrap() as usize;
            match source["group"].as_str().unwrap() {
                "score" => &historical["cases"]["score"][index]["comp"],
                "pairs" => &historical["cases"]["pairs"][index]["expected"]["comp"],
                group => panic!("unknown historical input group {group}"),
            }
        } else { &case["comp"] };
        assert!(comp.is_object(), "missing chart comparison for {}", case["id"]);
        let mut params = json!({"comp": comp});
        if let Some(weights) = case.get("bodyWeight") {
            params["bodyWeight"] = weights.clone();
        }
        let actual = calculate("relative_score", &params);
        if case["id"] == "old-score-0" {
            // The upstream pure function treats `{}` as a neutral score, but
            // the native endpoint requires a ChartComp aspect array. Keep the
            // upstream fixture as evidence of this intentional API boundary.
            assert_eq!(comp, &json!({}));
            assert_eq!(case["expected"], json!({
                "score": 50, "aspects": [], "highlights": [], "challenges": []
            }));
            assert!(actual.is_err(), "an empty object is not a ChartComp result");
        } else {
            assert_value_close(&actual.unwrap(), &case["expected"], case["id"].as_str().unwrap());
        }
    }
}

#[test]
fn relative_score_rejects_missing_chartcomp_aspect_arrays() {
    for params in [
        json!({}),
        json!({"comp": {}}),
        json!({"comp": null}),
        json!({"comp": {"outToInAsp": {}, "inToOutAsp": null}}),
    ] {
        assert!(calculate("relative_score", &params).is_err(), "accepted {params}");
    }
}

#[test]
fn relative_score_accepts_present_empty_aspect_arrays_as_neutral() {
    for params in [
        json!({"comp": {"outToInAsp": []}}),
        json!({"comp": {"inToOutAsp": []}}),
        json!({"outToInAsp": [], "inToOutAsp": []}),
    ] {
        let actual = calculate("relative_score", &params).unwrap();
        assert_eq!(actual["score"].as_f64(), Some(50.0), "{params}");
        assert_eq!(actual["aspects"], json!([]), "{params}");
        assert_eq!(actual["highlights"], json!([]), "{params}");
        assert_eq!(actual["challenges"], json!([]), "{params}");
    }
}

fn assert_value_close(actual: &Value, expected: &Value, path: &str) {
    match (actual, expected) {
        (Value::Number(a), Value::Number(e)) => {
            let a = a.as_f64().unwrap();
            let e = e.as_f64().unwrap();
            assert!((a - e).abs() < 1e-10, "{path}: {a} != {e}");
        }
        (Value::Object(a), Value::Object(e)) => {
            assert_eq!(a.len(), e.len(), "{path} keys");
            for (key, value) in e {
                assert_value_close(a.get(key).unwrap_or(&Value::Null), value, &format!("{path}.{key}"));
            }
        }
        (Value::Array(a), Value::Array(e)) => {
            assert_eq!(a.len(), e.len(), "{path} length");
            for (i, (a, e)) in a.iter().zip(e).enumerate() {
                assert_value_close(a, e, &format!("{path}[{i}]"));
            }
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}
