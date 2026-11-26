//! The web PC route must carry the selected Guolao settings to the full engine.
use axum::{body::Body, http::{header, Request, StatusCode}};
use serde_json::{json, Value};
use tower::ServiceExt;

#[tokio::test]
async fn pc_chart_preserves_life_mode_and_zheng_mansion_settings() {
    let oracle: Value = serde_json::from_str(include_str!("../../horosa-contract/test-data/guolao-full-life-v3132.json")).unwrap();
    for id in ["shanghai-direct-apparent", "zheng-custom-boundary"] {
        let case = oracle["cases"].as_array().unwrap().iter().find(|c| c["id"] == id).unwrap();
        let request = Request::post("/api/v1/pc/operations")
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(json!({"version":1,"operation":"astro.chart","params":case["params"]}).to_string())).unwrap();
        let response = super::app().oneshot(request).await.unwrap();
        assert_eq!(response.status(), StatusCode::OK, "{id}");
        let body: Value = serde_json::from_slice(&axum::body::to_bytes(response.into_body(), 16 * 1024 * 1024).await.unwrap()).unwrap();
        let chart = &body["response"]["Result"]["chart"];
        let life = chart["objects"].as_array().unwrap().iter().find(|o| o["id"] == "LifeMasterDeg74").unwrap();
        assert_eq!(life["sign"], case["expected"]["sign"], "{id}");
        assert_eq!(life["su28"], case["expected"]["su28"], "{id}");
        assert!((life["lon"].as_f64().unwrap() - case["expected"]["lon"].as_f64().unwrap()).abs() < 0.0003, "{id}");
    }
}
