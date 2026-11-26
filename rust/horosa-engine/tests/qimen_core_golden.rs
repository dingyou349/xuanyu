//! 第一组 BFF 契约金标：旧 webqimensrv 的 qimen golden 回包逐字段对拍。
use serde_json::{json, Value};

fn diff(got: &Value, expected: &Value, path: &str) {
    match (got, expected) {
        (Value::Object(a), Value::Object(b)) => {
            let ka: Vec<&String> = a.keys().collect();
            let kb: Vec<&String> = b.keys().collect();
            if ka != kb {
                panic!("{path}: key order/set differs\n got={ka:?}\n exp={kb:?}");
            }
            for (k, av) in a {
                diff(av, b.get(k).unwrap(), &format!("{path}.{k}"));
            }
        }
        (Value::Array(a), Value::Array(b)) => {
            if a.len() != b.len() {
                panic!("{path}: array length {} != {}", a.len(), b.len());
            }
            for (i, (av, bv)) in a.iter().zip(b).enumerate() {
                diff(av, bv, &format!("{path}[{i}]"));
            }
        }
        _ => {
            if got != expected {
                panic!("{path}: {got:?} != {expected:?}");
            }
        }
    }
}

#[test]
fn rust_bff_reproduces_original_qimen_golden_contract() {
    let expected: Value = serde_json::from_str(include_str!(
        "../../../web/tests/fixtures/qimen-core-golden.json"
    ))
    .expect("qimen-core-golden.json");
    let got = horosa_engine::calculate_contract(
        "qimen",
        "golden",
        json!({
            "date": "1990-01-01",
            "time": "12:00:00",
            "zone": "+08:00",
            "latitude": 0,
            "longitude": 0,
            "options": {"qimenMode": "golden", "qijuMethod": "zhirun"}
        }),
    )
    .expect("contract calculation");

    for key in [
        "mode", "modeLabel", "dateStr", "timeStr", "realSunTime", "jiedelta",
        "qijuMethod", "option", "school", "selected", "raw", "allRaw",
        "sections", "capabilities",
    ] {
        diff(&got[key], &expected[key], key);
    }
    assert_eq!(got["source"], "kinqimen", "algorithm lineage");
    assert_eq!(got["engine"], "rust-kinqimen-port", "honest implementation label");
}

fn contract(mode: &str) -> Value {
    horosa_engine::calculate_contract(
        "qimen",
        mode,
        json!({
            "date": "1990-01-01",
            "time": "12:00:00",
            "zone": "+08:00",
            "latitude": 0,
            "longitude": 0,
            "options": {"qimenMode": mode, "qijuMethod": "zhirun"}
        }),
    )
    .unwrap_or_else(|e| panic!("contract mode {mode}: {e}"))
}

#[test]
fn all_backend_modes_share_the_same_all_raw_and_pick_the_right_selected() {
    let expected: Value = serde_json::from_str(include_str!(
        "../../../web/tests/fixtures/qimen-core-golden.json"
    ))
    .unwrap();
    let family_hour = expected["allRaw"]["時家奇門"].clone();
    let family_minute = expected["allRaw"]["刻家奇門"].clone();

    for (mode, selected) in [
        ("hour", family_hour.clone()),
        ("overall", family_hour.clone()),
        ("minute", family_minute.clone()),
        ("year", json!({"年家": "陰七局"})),
    ] {
        let got = contract(mode);
        diff(&got["selected"], &selected, &format!("{mode}.selected"));
        diff(&got["raw"], &selected, &format!("{mode}.raw"));
        diff(&got["allRaw"], &expected["allRaw"], &format!("{mode}.allRaw"));
        assert_eq!(got["mode"], mode);
        assert_eq!(got["sections"].as_array().unwrap().first().unwrap()["title"], "起盘");
        assert_eq!(got["capabilities"], expected["capabilities"]);
    }
}
