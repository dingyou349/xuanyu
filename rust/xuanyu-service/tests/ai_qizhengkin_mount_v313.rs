//! Exercise the real HTTP router with reference Starque qizhengkin snapshots.
use axum::{body::Body, http::{header, Request, StatusCode}};
use chrono::{FixedOffset, TimeZone, Utc};
use serde_json::{json, Value};
use tower::ServiceExt;
#[path = "../../xuanyu-contract/tests/support/kinastro_timezone_current_source.rs"]
mod kinastro_timezone_current_source;

fn fixture() -> Value {
    let mut fixture: Value = serde_json::from_str(include_str!("../../xuanyu-contract/tests/data/ai-qizhengkin-mount-v313.json")).unwrap();
    for case in fixture["cases"].as_array_mut().unwrap() {
        kinastro_timezone_current_source::apply_ai(case);
        kinastro_timezone_current_source::apply_qizheng_rule_projection(&mut case["pan"]);
    }
    fixture
}

async fn calculate(path: &str, params: Value) -> Value {
    let response = xuanyu_service::app().oneshot(Request::builder().method("POST").uri(path)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(json!({"kind":"qizhengkin","name":"AI 对照","params":params}).to_string())).unwrap())
        .await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body = axum::body::to_bytes(response.into_body(), 16 * 1024 * 1024).await.unwrap();
    serde_json::from_slice(&body).unwrap()
}

#[tokio::test]
async fn web_http_routes_return_reference_snapshots() {
    for case in fixture()["cases"].as_array().unwrap() {
        if case["options"]["qizhengKinTransitMode"] == "now" { continue; }
        let mut params = case["params"].clone();
        let mut options = case["options"].as_object().unwrap().clone();
        options.entry("qizhengKinCurrentYear").or_insert(json!(2026));
        for key in ["after23NewDay", "lateZiHourUseNextDay"] {
            if let Some(value) = options.get_mut(key) { *value = json!(value.as_i64().unwrap() == 1); }
        }
        options.insert("qizhengkinSex".into(), params["gender"].clone());
        params["options"] = Value::Object(options);
        for path in ["/api/v1/charts/calculate", "/api/v1/calculate"] {
            let actual = calculate(path, params.clone()).await;
            assert_eq!(actual["result"]["snapshot"], case["snapshot"], "{path}: {}", case["params"]);
        }
    }
}

#[tokio::test]
async fn live_transit_uses_requested_local_clock_and_real_positions() {
    let before = Utc::now().timestamp();
    let params = json!({"date":"1988-05-20","time":"23:30:00","zone":"+08:00",
        "latitude":31.2,"longitude":121.5,"gender":"female",
        "options":{"qizhengkinSex":"female","qizhengKinCurrentYear":2004,"qizhengKinTransitMode":"now"}});
    let now = calculate("/api/v1/charts/calculate", params.clone()).await;
    let after = Utc::now().timestamp();
    let transit = &now["result"]["qizheng"]["transit"];
    let i = |key: &str| transit[key].as_i64().unwrap();
    let local = FixedOffset::east_opt(8 * 3600).unwrap().with_ymd_and_hms(
        i("year") as i32, i("month") as u32, i("day") as u32, i("hour") as u32, i("minute") as u32, 0).unwrap();
    assert!(local.timestamp() >= before - 60 && local.timestamp() <= after + 60);
    let mut custom = params;
    custom["options"]["qizhengKinTransitMode"] = json!("custom");
    custom["options"]["qizhengKinTransitDate"] = json!(local.format("%Y-%m-%d").to_string());
    custom["options"]["qizhengKinTransitTime"] = json!(local.format("%H:%M:00").to_string());
    let same = calculate("/api/v1/charts/calculate", custom).await;
    assert_eq!(transit, &same["result"]["qizheng"]["transit"]);
}
