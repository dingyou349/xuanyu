use serde_json::{json, Value};

#[test]
fn tauri_ziwei_contract_uses_reference_day_and_custom_pattern() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../tests/fixtures/ai-ziwei-java-compat-v313.json"
    )).unwrap();
    let case = fixture["cases"].as_array().unwrap().iter()
        .find(|case| case["id"] == "late-custom-pattern").unwrap();
    let table = case["request"]["sihua"].to_string();
    let params = json!({"date":"1988-05-20", "time":"23:30:00", "zone":"+08:00",
        "latitude":31.2, "longitude":121.5, "gender":"female", "options":{
            "timeAlg":1, "after23NewDay":true, "lateZiHourUseNextDay":true, "sihua":table
        }});
    let response = super::calculate_contract_chart("ziwei".into(), "测试".into(), params).unwrap();
    let result = &response["result"];
    assert_eq!(result["chart"]["bazi"]["bazi"]["day"]["ganzi"], "丙子");
    assert_eq!(result["chart"]["ziweiIndex"], case["expected"]["ziweiIndex"]);
    let names: Vec<&str> = result["patterns"].as_array().unwrap().iter()
        .filter_map(|item| item["name"].as_str()).collect();
    assert!(names.contains(&"羊陀夹忌"));
    let invalid = json!({"date":"1988-05-20", "time":"23:30:00", "zone":"+08:00",
        "latitude":31.2, "longitude":121.5, "gender":"female", "options":{"sihua":"{}"}});
    assert!(super::calculate_contract_chart("ziwei".into(), "测试".into(), invalid).is_err());
}
