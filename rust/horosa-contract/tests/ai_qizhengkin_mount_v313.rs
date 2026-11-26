//! Real Starque v3.13.2 qizhengkin natal snapshots for both sexes.
use horosa_contract::{calculate_legacy_at, validate};
use serde_json::{json, Value};
#[path = "support/kinastro_timezone_current_source.rs"]
mod kinastro_timezone_current_source;

fn fixture() -> Value {
    let mut fixture: Value = serde_json::from_str(include_str!("data/ai-qizhengkin-mount-v313.json")).unwrap();
    for case in fixture["cases"].as_array_mut().unwrap() {
        kinastro_timezone_current_source::apply_ai(case);
        kinastro_timezone_current_source::apply_qizheng_rule_projection(&mut case["pan"]);
        case["pan"]["snapshot"] = case["snapshot"].clone();
        kinastro_timezone_current_source::apply_qizheng_daxian_v315(&mut case["pan"]);
        case["snapshot"] = case["pan"]["snapshot"].clone();
    }
    fixture
}

fn request(case: &Value) -> Value {
    json!({"kind":"qizhengkin", "name":"AI 对照", "params": case["params"]})
}

fn assert_data(actual: &Value, expected: &Value, path: &str) {
    match (actual, expected) {
        (Value::Number(a), Value::Number(b)) => assert!((a.as_f64().unwrap() - b.as_f64().unwrap()).abs() < 1e-7, "{path}: {a} != {b}"),
        (Value::Array(a), Value::Array(b)) => {
            assert_eq!(a.len(), b.len(), "{path} length");
            for (i, (a, b)) in a.iter().zip(b).enumerate() { assert_data(a, b, &format!("{path}/{i}")); }
        }
        (Value::Object(a), Value::Object(b)) => {
            assert_eq!(a.len(), b.len(), "{path} field count");
            for (key, b) in b { assert_data(a.get(key).unwrap_or(&Value::Null), b, &format!("{path}/{key}")); }
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}

#[test]
fn explicit_sex_produces_the_reference_natal_chart_for_both_sexes() {
    for case in fixture()["cases"].as_array().unwrap() {
        let mut input = request(case);
        let mut options = case["options"].as_object().unwrap().clone();
        for key in ["after23NewDay", "lateZiHourUseNextDay"] {
            if let Some(value) = options.get_mut(key) { *value = json!(value.as_i64().unwrap() == 1); }
        }
        // The source "now" fixture contains its actual captured wall clock.
        // Reproduce that minute via custom mode for a deterministic comparison;
        // the service test separately exercises the live clock path.
        if case["options"]["qizhengKinTransitMode"] == "now" {
            let time = &case["pan"]["qizheng"]["transit"];
            options.insert("qizhengKinTransitMode".into(), json!("custom"));
            options.insert("qizhengKinTransitDate".into(), json!(format!("{:04}-{:02}-{:02}",
                time["year"].as_i64().unwrap(), time["month"].as_i64().unwrap(), time["day"].as_i64().unwrap())));
            options.insert("qizhengKinTransitTime".into(), json!(format!("{:02}:{:02}:00",
                time["hour"].as_i64().unwrap(), time["minute"].as_i64().unwrap())));
        }
        options.insert("qizhengkinSex".into(), case["params"]["gender"].clone());
        input["params"]["options"] = Value::Object(options);
        let validated = validate(&input).unwrap();
        let actual = calculate_legacy_at(&validated, (2026, 11, 10)).unwrap();
        for key in ["dateStr", "timeStr", "gender", "timezone", "latitude", "longitude", "dayBoundary", "sections"] {
            assert_data(&actual[key], &case["pan"][key], &format!("{} {}: {key}", case["params"]["date"], case["params"]["gender"]));
        }
        for key in ["chart", "bazi", "houses", "planets", "dasha", "transit", "electional", "zhangguo"] {
            assert_data(&actual["qizheng"][key], &case["pan"]["qizheng"][key], &format!("{} {}: {key}", case["params"]["date"], case["params"]["gender"]));
        }
        assert_eq!(actual["snapshot"], case["snapshot"], "{} {}: snapshot", case["params"]["date"], case["params"]["gender"]);
    }
}

#[test]
fn explicit_sex_is_validated_and_legacy_calls_remain_unchanged() {
    let case = &fixture()["cases"][0];
    let legacy = calculate_legacy_at(&validate(&request(case)).unwrap(), (2026, 11, 10)).unwrap();
    assert_eq!(legacy["gender"], "男");
    let mut explicit = request(case);
    explicit["params"]["options"] = json!({"qizhengkinSex":"female"});
    let actual = calculate_legacy_at(&validate(&explicit).unwrap(), (2026, 11, 10)).unwrap();
    assert_eq!(actual["gender"], "女");
    explicit["params"]["options"]["qizhengkinSex"] = json!("invalid");
    assert!(validate(&explicit).is_err());
}

#[test]
fn first_original_input_matches_current_qizheng_source_projection() {
    let fixture = fixture();
    let case = &fixture["cases"][0];
    let mut input = request(case);
    input["params"]["options"] = json!({"qizhengkinSex":case["params"]["gender"]});
    let actual = calculate_legacy_at(&validate(&input).unwrap(), (2026, 11, 10)).unwrap();
    let mut current = kinastro_timezone_current_source::qizheng_record().clone();
    kinastro_timezone_current_source::apply_qizheng_daxian_v315(&mut current);
    // Check the observed trigram fixes first, so a stale output cannot be
    // mistaken for a pass merely because the old snapshot still matches.
    for path in ["/qizheng/zhangguo/patternsByCategory/政余/7/name",
        "/qizheng/zhangguo/patternsByCategory/政余/7/note",
        "/qizheng/zhangguo/readings/27/description"] {
        assert_eq!(actual.pointer(path), current.pointer(path), "current reference {path}");
    }
    for key in ["dateStr", "timeStr", "gender", "timezone", "latitude", "longitude", "dayBoundary", "sections"] {
        assert_data(&actual[key], &current[key], key);
    }
    for key in ["chart", "bazi", "houses", "planets", "dasha", "transit", "electional", "zhangguo"] {
        assert_data(&actual["qizheng"][key], &current["qizheng"][key], &format!("qizheng/{key}"));
    }
    assert_eq!(actual["snapshot"], current["snapshot"]);
}

#[test]
fn raw_options_match_installed_qizhengkin_source() {
    use std::io::Read;

    // Captured from the installed runtime's public /qizhengkin/pan route.
    // The fixture records the runtime PID and source hash; its selected values
    // retain the complete outputs affected by these raw input options.
    let compressed = include_bytes!("data/qizhengkin-raw-options-source-20261120.json.gz");
    let mut raw = String::new();
    flate2::read::GzDecoder::new(&compressed[..]).read_to_string(&mut raw).unwrap();
    let fixture: Value = serde_json::from_str(&raw).unwrap();
    for case in fixture["cases"].as_array().unwrap() {
        let id = case["id"].as_str().unwrap();
        let actual = horosa_contract::mancy_reference_api::calculate("qizhengkin", &case["request"])
            .unwrap_or_else(|error| panic!("{id}: {error}"));
        let mut expected = case["selected"].clone();
        kinastro_timezone_current_source::apply_qizheng_daxian_v315(&mut expected);
        for key in ["dateStr", "timeStr", "gender", "location", "sections", "snapshot"] {
            assert_data(&actual[key], &expected[key], &format!("{id}/{key}"));
        }
        for key in ["dasha", "transit", "electional"] {
            assert_data(&actual["qizheng"][key], &expected["qizheng"][key], &format!("{id}/qizheng/{key}"));
        }
    }
}
