//! Full response parity against synthetic inputs executed by the original Java
//! QizhengMoiraRuleService and MoiraPropRuleEngine, with the original prop file.
use horosa_qizheng::qizheng_moira;
use serde_json::{json, Value};

fn assert_matches(actual: &Value, expected: &Value, path: &str) {
    match (actual, expected) {
        (Value::Number(a), Value::Number(e)) => {
            let (a, e) = (a.as_f64().unwrap(), e.as_f64().unwrap());
            assert!((a - e).abs() <= 1e-9, "{path}: {a} != {e}");
        }
        (Value::Array(a), Value::Array(e)) => {
            assert_eq!(a.len(), e.len(), "{path} length");
            for (i, (a, e)) in a.iter().zip(e).enumerate() {
                assert_matches(a, e, &format!("{path}[{i}]"));
            }
        }
        (Value::Object(a), Value::Object(e)) => {
            assert_eq!(
                a.len(),
                e.len(),
                "{path}: keys actual={:?}, expected={:?}",
                a.keys().collect::<Vec<_>>(),
                e.keys().collect::<Vec<_>>()
            );
            for (key, value) in e {
                assert_matches(
                    a.get(key)
                        .unwrap_or_else(|| panic!("{path}: missing {key}")),
                    value,
                    &format!("{path}.{key}"),
                );
            }
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}

fn compare_fields(fields: &[&str]) {
    let oracle: Value = serde_json::from_str(include_str!(
        "../test-data/backend-moira-original-oracle.json"
    ))
    .unwrap();
    let empty = json!({});
    for case in oracle["cases"].as_array().unwrap() {
        if case["scope"] == "controller" {
            continue;
        }
        let name = case["id"].as_str().unwrap();
        let req = &case["request"];
        let result = qizheng_moira::analyze(
            &req["chartObj"],
            req.get("params").unwrap_or(&empty),
            req.get("transitChartObj"),
            req.get("transitParams"),
        )
        .unwrap_or_else(|err| panic!("{name}: {err}"));
        for key in fields {
            assert_matches(
                &result[*key],
                &case["expected"][*key],
                &format!("{name}.{key}"),
            );
        }
    }
}

#[test]
fn controller_type_fallback_inputs_match_original_java_service_after_boundary_normalization() {
    let oracle: Value = serde_json::from_str(include_str!(
        "../test-data/backend-moira-original-oracle.json"
    ))
    .unwrap();
    let empty = json!({});
    let mut count = 0;
    for case in oracle["cases"].as_array().unwrap() {
        if case["scope"] != "controller" {
            continue;
        }
        count += 1;
        let name = case["id"].as_str().unwrap();
        let req = &case["request"];
        // This is the reference controller boundary, outside the core: the
        // production service must independently apply the same normalization.
        let object_or_empty = |key: &str| req.get(key).filter(|v| v.is_object()).unwrap_or(&empty);
        let result = qizheng_moira::analyze(
            &req["chartObj"],
            object_or_empty("params"),
            Some(object_or_empty("transitChartObj")),
            Some(object_or_empty("transitParams")),
        )
        .unwrap_or_else(|error| panic!("{name}: {error}"));
        assert_matches(&result, &case["expected"], name);
    }
    assert_eq!(count, 15, "reference controller cases must all be recorded");
}

#[test]
fn natal_and_transit_year_stars_weak_solid_gods_and_sign_status_match_java() {
    compare_fields(&[
        "weakSolid",
        "yearStars",
        "natalYearStars",
        "transitYearStars",
        "godHits",
        "transitGodHits",
        "signStatus",
        "nativeRules",
    ]);
}

#[test]
fn style_rules_patterns_and_hints_match_java() {
    compare_fields(&[
        "patterns",
        "patternHints",
        "styleRuleCount",
        "styleLevel",
        "styleLevelMin",
        "styleLevelMax",
        "styleDisplayLevel",
        "styleFillMax",
    ]);
}

#[test]
fn life_self_houses_and_planet_rows_match_java() {
    compare_fields(&["anchors", "houses", "planets", "lifeMode", "lifeModeName"]);
}

#[test]
fn summaries_and_snapshot_match_java() {
    compare_fields(&[
        "engine",
        "engineLabel",
        "version",
        "isFallback",
        "styleSource",
        "styleWarning",
        "params",
        "transitParams",
        "summary",
        "snapshot",
    ]);
}
