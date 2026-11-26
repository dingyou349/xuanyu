use axum::{
    body::Body,
    http::{header, Method, Request, StatusCode},
};
use serde_json::{json, Value};
use tower::ServiceExt;

async fn post(params: Value) -> (StatusCode, Value) {
    let response=horosa_service::app().oneshot(Request::builder().method(Method::POST)
        .uri("/api/v1/predict/native").header(header::CONTENT_TYPE,"application/json")
        .body(Body::from(json!({"endpoint":"astro_predictive_native","method":"zhufang","params":params}).to_string())).unwrap())
        .await.unwrap();
    let status = response.status();
    let body = axum::body::to_bytes(response.into_body(), 1024 * 1024)
        .await
        .unwrap();
    (status, serde_json::from_slice(&body).unwrap())
}
fn birth() -> Value {
    json!({"date":"2000/02/29","time":"00:00:00","zone":"+00:00","lat":"33s52","lon":"151e12","hsys":1,
    "options":{"hdTrueNode":0,"spiritQuadrant":3}})
}

#[tokio::test]
async fn zhufang_http_preserves_complete_model_and_nested_options() {
    let q = birth();
    let (status, response) = post(q.clone()).await;
    assert_eq!(status, StatusCode::OK, "{response}");
    assert_eq!(response["ResultCode"], 0);
    let result = &response["Result"];
    assert_eq!(
        result,
        &horosa_western::astro_direction_swiss_original::calculate("zhufang", &q).unwrap()
    );
    assert_eq!(result["humanDesign"]["trueNode"], false);
    assert_eq!(
        result["humanDesign"]["personality"]
            .as_array()
            .unwrap()
            .len(),
        13
    );
    assert_eq!(
        result["humanDesign"]["design"].as_array().unwrap().len(),
        13
    );
    assert_eq!(result["spiritNames"]["quadrant"], 3);
    assert_eq!(
        result["spiritNames"]["quadrantRows"]
            .as_array()
            .unwrap()
            .len(),
        4
    );
}

#[tokio::test]
async fn zhufang_http_rejects_missing_birth_and_keeps_partial_results_explicit() {
    let (status, response) = post(json!({})).await;
    assert_ne!(response["ResultCode"], 0, "{status} {response}");
    let mut q = birth();
    q["lat"] = json!(100);
    let (status, response) = post(q).await;
    assert_eq!(status, StatusCode::OK, "{response}");
    assert!(response["Result"]["humanDesign"].is_object());
    assert!(response["Result"]["spiritNames"].is_null());
}
