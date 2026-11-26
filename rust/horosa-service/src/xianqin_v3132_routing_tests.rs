use serde_json::json;

fn current_cetian_reference_body(case: &serde_json::Value) -> String {
    // The v3132 fixture predates CeTianSrv.pan's UTC±HH:MM formatting.
    // Adapt only its single recorded timezone row and retain the full body.
    let legacy = case["expected"]["snapshot"].as_str().unwrap();
    let old_timezone = "时区：UTC+8.0\n";
    assert_eq!(legacy.matches(old_timezone).count(), 1);
    legacy.replacen(old_timezone, "时区：UTC+08:00\n", 1)
}

#[test]
fn main_chart_routes_female_input_and_rejects_missing_fields() {
    let (status, response) = super::predict_native(&json!({
        "endpoint":"mingother/xianqin/main",
        "params":{"date":"1988-04-30","time":"10:00:00","zone":"+08:00","gender":"female"}
    }));
    assert_eq!(status, 200);
    assert_eq!(response["Result"]["gender"], "女");
    assert_eq!(response["Result"]["xianqin"]["dayun"]["forward"], false);
    let (bad_status, _) = super::predict_native(&json!({"endpoint":"mingother/xianqin/main","params":{}}));
    assert_eq!(bad_status, 400);
}

#[test]
fn tieban_routes_witnesses_and_rejects_bad_years() {
    let params = json!({"date":"1990-01-01","time":"12:00:00","zone":"+08:00","gender":"female","fatherBirthYear":1960});
    let (status, response) = super::predict_native(&json!({"endpoint":"mingother/tieban/main","params":params}));
    assert_eq!(status, 200);
    assert_eq!(response["Result"]["gender"], "女");
    assert!(response["Result"]["sections"].as_array().unwrap().iter().any(|section| section["title"] == "六亲佐证"));
    let (bad_status, _) = super::predict_native(&json!({"endpoint":"mingother/tieban/main","params":{}}));
    assert_eq!(bad_status, 400);
}

#[test]
fn cetian_mount_routes_reference_body_and_rejects_missing_birth() {
    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../horosa-cnyibu/test-data/ai-cetian-reference-v3132.json"
    )).unwrap();
    let case = &fixture["cases"][0];
    let (status, response) = super::predict_native(&json!({
        "endpoint":"mingother/cetian/ai-mount", "params":case["params"]
    }));
    assert_eq!(status, 200);
    assert_eq!(response["Result"]["snapshot"].as_str().unwrap(), current_cetian_reference_body(case));
    let (bad_status, _) = super::predict_native(&json!({"endpoint":"mingother/cetian/ai-mount","params":{}}));
    assert_eq!(bad_status, 400);
}

#[tokio::test]
async fn http_route_accepts_the_browser_envelope_and_reports_invalid_data() {
    use axum::{body::{to_bytes, Body}, http::{Request, StatusCode}};
    use tower::ServiceExt;

    let post = |body: serde_json::Value| Request::builder()
        .method("POST")
        .uri("/api/v1/predict/native")
        .header("content-type", "application/json")
        .body(Body::from(body.to_string()))
        .unwrap();
    let female = json!({"date":"1988-04-30","time":"10:00:00","zone":"+08:00","gender":"female"});
    let response = super::app().oneshot(post(json!({"endpoint":"mingother/xianqin/main","params":female}))).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value = serde_json::from_slice(&to_bytes(response.into_body(), usize::MAX).await.unwrap()).unwrap();
    assert_eq!(body["Result"]["gender"], "女");
    assert_eq!(body["Result"]["xianqin"]["dayun"]["forward"], false);

    let params = json!({"date":"1990-01-01","time":"12:00:00","zone":"+08:00","gender":"female","fatherBirthYear":1960});
    let response = super::app().oneshot(post(json!({"endpoint":"mingother/tieban/main","params":params}))).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value = serde_json::from_slice(&to_bytes(response.into_body(), usize::MAX).await.unwrap()).unwrap();
    assert!(body["Result"]["sections"].as_array().unwrap().iter().any(|section| section["title"] == "六亲佐证"));

    let response = super::app().oneshot(post(json!({"endpoint":"mingother/tieban/main","params":{}}))).await.unwrap();
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);

    let fixture: serde_json::Value = serde_json::from_str(include_str!(
        "../../horosa-cnyibu/test-data/ai-cetian-reference-v3132.json"
    )).unwrap();
    let case = &fixture["cases"][0];
    let response = super::app().oneshot(post(json!({"endpoint":"mingother/cetian/ai-mount","params":case["params"]}))).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value = serde_json::from_slice(&to_bytes(response.into_body(), usize::MAX).await.unwrap()).unwrap();
    assert_eq!(body["Result"]["snapshot"].as_str().unwrap(), current_cetian_reference_body(case));

    let response = super::app().oneshot(post(json!({"endpoint":"mingother/cetian/ai-mount","params":{}}))).await.unwrap();
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}
