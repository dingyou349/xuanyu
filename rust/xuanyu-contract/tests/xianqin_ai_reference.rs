use xuanyu_contract::kinds::b_vendor_python::xianqin::xianqin_native;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

const LITERATURE_LABELS: [&str; 4] = ["贵格", "贱格", "福禄上格", "贫贱下命"];

fn cases() -> Vec<Value> {
    let data: Value = serde_json::from_str(include_str!("fixtures/ai-xianqin-reference-v3132.json")).unwrap();
    data["cases"].as_array().unwrap().clone()
}

fn assert_unchanged_sections(actual: &Value, expected: &Value, index: usize) {
    let actual_sections = actual["sections"].as_array().unwrap();
    let expected_sections = expected["sections"].as_array().unwrap();
    assert_eq!(actual_sections.len(), expected_sections.len(), "case {index}");
    for (i, (actual, expected)) in actual_sections.iter().zip(expected_sections).enumerate() {
        assert_eq!(actual["title"], expected["title"], "case {index}, section {i}");
        if actual["title"] != "情性与格局" {
            assert_eq!(actual["rows"], expected["rows"], "case {index}, section {i}");
            continue;
        }
        let actual_rows = actual["rows"].as_array().unwrap();
        let expected_rows = expected["rows"].as_array().unwrap();
        assert_eq!(actual_rows.len(), expected_rows.len(), "case {index}, section {i}");
        for (actual, expected) in actual_rows.iter().zip(expected_rows) {
            assert_eq!(actual["label"], expected["label"], "case {index}, section {i}");
            if !LITERATURE_LABELS.contains(&actual["label"].as_str().unwrap()) {
                assert_eq!(actual, expected, "case {index}, section {i}");
            }
        }
    }
}

#[test]
fn automatic_lunar_matches_reference_chart_and_unchanged_sections() {
    for (index, case) in cases().iter().enumerate().take(3) {
        let actual = xianqin_native(&case["params"]).unwrap();
        let expected = &case["expected"];
        for key in ["lunar", "calendarMode", "calendarModeLabel", "gender"] {
            assert_eq!(actual[key], expected[key], "case {index}, {key}");
        }
        for (key, value) in expected["xianqin"].as_object().unwrap() {
            assert_eq!(actual["xianqin"][key], *value, "case {index}, chart.{key}");
        }
        assert_unchanged_sections(&actual, expected, index);
    }
}

#[test]
fn manual_and_solar_input_modes_match_reference() {
    for (index, case) in cases().iter().enumerate().skip(3) {
        let actual = xianqin_native(&case["params"]).unwrap();
        let expected = &case["expected"];
        for key in ["lunar", "calendarMode", "calendarModeLabel", "gender", "xianqin"] {
            assert_eq!(actual[key], expected[key], "case {index}, {key}");
        }
        assert_unchanged_sections(&actual, expected, index);
    }
}

#[test]
fn v315_literature_rows_and_complete_snapshots_match_reference() {
    let reference: Value = serde_json::from_str(include_str!("fixtures/ai-xianqin-reference-v315.json")).unwrap();
    for case in reference["cases"].as_array().unwrap() {
        let id = case["id"].as_str().unwrap();
        let actual = xianqin_native(&case["params"]).unwrap();
        let literature = actual["sections"].as_array().unwrap().iter()
            .find(|section| section["title"] == "情性与格局").unwrap();
        let rows: Vec<&Value> = literature["rows"].as_array().unwrap().iter()
            .filter(|row| LITERATURE_LABELS.contains(&row["label"].as_str().unwrap())).collect();
        assert_eq!(json!(rows), case["literatureRows"], "{id}, literature rows");
        let bytes = actual["snapshot"].as_str().unwrap().as_bytes();
        assert_eq!(
            format!("{:x}", Sha256::digest(bytes)),
            case["snapshotSha256"].as_str().unwrap(),
            "{id}, complete native snapshot",
        );
    }
}
