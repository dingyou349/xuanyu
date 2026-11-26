use serde_json::json;

#[test]
fn main_chart_routes_female_input_and_rejects_missing_fields() {
    let response = super::universal_backend_rpc(
        "mingother/xianqin/main".to_string(),
        Some(json!({"date":"1988-04-30","time":"10:00:00","zone":"+08:00","gender":"female"})),
    ).unwrap();
    assert_eq!(response["Result"]["gender"], "女");
    assert_eq!(response["Result"]["xianqin"]["dayun"]["forward"], false);
    assert!(super::universal_backend_rpc("mingother/xianqin/main".to_string(), Some(json!({}))).is_err());
}

#[test]
fn tieban_routes_witnesses_and_rejects_missing_fields() {
    let response = super::universal_backend_rpc(
        "mingother/tieban/main".to_string(),
        Some(json!({"date":"1990-01-01","time":"12:00:00","zone":"+08:00","gender":"female","fatherBirthYear":1960})),
    ).unwrap();
    assert_eq!(response["Result"]["gender"], "女");
    assert!(response["Result"]["sections"].as_array().unwrap().iter().any(|section| section["title"] == "六亲佐证"));
    assert!(super::universal_backend_rpc("mingother/tieban/main".to_string(), Some(json!({}))).is_err());
}

#[test]
fn cetian_mount_routes_reference_body_and_rejects_missing_birth() {
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../../rust/horosa-cnyibu/test-data/ai-cetian-reference-v3132.json"
    )).unwrap();
    let case = &fixture["cases"][0];
    let response = super::universal_backend_rpc(
        "mingother/cetian/ai-mount".to_string(), Some(case["params"].clone()),
    ).unwrap();
    // The recorded v3132 body used UTC+8.0. Current CeTianSrv.pan formats
    // that same offset as UTC+08:00; retain every other character of the
    // original full-body fixture in this route assertion.
    let legacy_body = case["expected"]["snapshot"].as_str().unwrap();
    let legacy_timezone = "时区：UTC+8.0\n";
    assert_eq!(legacy_body.matches(legacy_timezone).count(), 1);
    let current_reference_body = legacy_body.replacen(legacy_timezone, "时区：UTC+08:00\n", 1);
    assert_eq!(response["Result"]["snapshot"].as_str().unwrap(), current_reference_body);
    assert!(super::universal_backend_rpc("mingother/cetian/ai-mount".to_string(), Some(json!({}))).is_err());
}
