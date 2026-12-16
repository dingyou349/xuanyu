use axum::{body::Body, http::{header, Method, Request, StatusCode}};
use serde_json::{json, Value};
use tower::ServiceExt;

async fn post(endpoint: &str, params: Value) -> (StatusCode, Value) {
    let response = xuanyu_service::app().oneshot(Request::builder().method(Method::POST)
        .uri("/api/v1/predict/native").header(header::CONTENT_TYPE,"application/json")
        .body(Body::from(json!({"endpoint":endpoint,"params":params}).to_string())).unwrap())
        .await.unwrap();
    let status = response.status();
    let body = axum::body::to_bytes(response.into_body(), 32 * 1024 * 1024).await.unwrap();
    (status, serde_json::from_slice(&body).unwrap())
}
fn birth() -> Value {
    json!({"date":"2024/04/05","time":"12:06:00","zone":"+05:45","lat":"47n36","lon":"122w20","hsys":5,
        "options":{"transitStart":"2024/04/01","transitPlanet":"Mercury","transitKind":"pada","transitDays":30,"siderealAyanamsa":"raman"}})
}

#[tokio::test]
async fn india_transit_http_v314_preserves_nested_selection_and_native_rows() {
    let params = birth();
    let (status, body) = post("astroextra/transitevents", params.clone()).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    let expected = xuanyu_india::india_transit_events_v314::compute_transit_events(&params).unwrap();
    assert_eq!(body["Result"], expected);
    assert!(body["Result"]["rows"].as_array().unwrap().iter().any(|row| row["retrograde"] == true));
}

#[tokio::test]
async fn india_transit_http_v314_rejects_bad_birth_and_keeps_legitimate_empty_windows() {
    let (status, body) = post("astroextra/transitevents", json!({})).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_ne!(body["ResultCode"], 0);
    let mut params = birth();
    params["options"]["transitPlanet"] = json!("Saturn");
    params["options"]["transitKind"] = json!("sign");
    params["options"]["transitDays"] = json!(1);
    let (status, body) = post("astroextra/transitevents", params).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["Result"]["rows"], json!([]));
    assert_eq!(body["Result"]["total"], 0);
    assert_eq!(body["Result"]["truncated"], false);
}

#[tokio::test]
async fn india_chart_http_v314_includes_full_new_tables_for_the_selected_varga() {
    let mut params = birth();
    params["chartnum"] = json!(9);
    let (status, body) = post("india/chart", params).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["Result"]["jyotish"]["yogaTable"]["rows"].as_array().unwrap().len(), 111);
    assert_eq!(body["Result"]["jyotish"]["extraTables"]["samaya"].as_array().unwrap().len(), 7);
    assert_eq!(body["Result"]["jyotish"]["extraTables"]["sphuta"].as_array().unwrap().len(), 7);
    assert_eq!(body["Result"]["params"]["chartnum"], 9);
}
