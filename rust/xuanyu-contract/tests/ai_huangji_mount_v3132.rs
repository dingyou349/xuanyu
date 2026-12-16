//! Real v3.13.2 reference responses used by the AI 皇极经世 mount.
use xuanyu_contract::{calculate_legacy_at, validate};
use serde_json::{json, Value};

#[path = "support/kin_calendar_current_source.rs"]
mod kin_calendar_current_source;

#[test]
fn huangji_mounted_inputs_match_reference_pan_and_selected_material() {
    let fixture: Value = serde_json::from_str(include_str!("../../../web/tests/fixtures/ai-huangji-mount-v3132-oracle.json")).unwrap();
    for case in fixture["cases"].as_array().unwrap() {
        let id = case["id"].as_str().unwrap();
        let mut reference = case["pan"].clone();
        kin_calendar_current_source::apply("wangji", &mut reference);
        let mut options = case["options"].as_object().unwrap().clone();
        options.remove("classicSectionIndex"); // formatting selection, not a calculation option
        options.insert("historyYear".into(), reference["historyYear"].clone());
        options.insert("classicKey".into(), reference["classics"]["selectedKey"].clone());
        let request = json!({"kind":"wangji", "name":"AI 皇极对照", "params":{
            "date":case["date"], "time":case["time"], "zone":"+08:00", "latitude":39.9,
            "longitude":116.4, "gender":"male", "options":options
        }});
        let validated = validate(&request).unwrap_or_else(|err| panic!("{id} request: {err:?}"));
        let actual = calculate_legacy_at(&validated, (2026, 11, 10)).unwrap();
        for key in ["dateStr", "timeStr", "historyYear", "lunarDate", "history"] {
            assert_eq!(actual[key], reference[key], "{id} {key}");
        }
        let left = reference["sections"].as_array().unwrap();
        let right = actual["sections"].as_array().unwrap();
        assert_eq!(left.len(), right.len(), "{id} section count");
        for (expected, got) in left.iter().zip(right) {
            assert_eq!(expected, got, "{id} section {}", expected["title"]);
        }
        for key in ["meta", "selectedKey"] {
            assert_eq!(actual["classics"][key], reference["classics"][key], "{id} classics {key}");
        }
        let left = reference["classics"]["sections"].as_array().unwrap();
        let right = actual["classics"]["sections"].as_array().unwrap();
        assert_eq!(left.len(), right.len(), "{id} classic count");
        for (expected, got) in left.iter().zip(right) {
            assert_eq!(expected["title"], got["title"], "{id} classic title");
            if expected.get("content").is_some() {
                assert_eq!(expected["content"], got["content"], "{id} selected classic content");
            }
        }
        if reference.get("xinyi").is_some() {
            assert_eq!(actual["xinyi"]["result"], reference["xinyi"]["result"], "{id} 心易");
            let expected_order: Vec<_> = reference["xinyi"]["result"].as_object().unwrap().keys().collect();
            let actual_order: Vec<_> = actual["xinyi"]["result"].as_object().unwrap().keys().collect();
            assert_eq!(expected_order, actual_order, "{id} 心易字段顺序");
        }
    }
}
