//! Verify the HTTP endpoint dispatches all four 3.13.2 techniques to the
//! same calculation as the native engine. Input is synthetic oracle data.
use axum::body::Body;
use axum::http::{header, Request, StatusCode};
use serde_json::{json, Value};
use tower::ServiceExt;

#[tokio::test]
async fn directed_figures_are_available_through_predict_native() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../xuanyu-western/test-data/directed-figures-v3132.json"
    )).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    for name in ["michon_default", "neroman_default", "bezza_default", "jay_default"] {
        let case = cases.iter().find(|case| case["name"] == name).unwrap();
        let method = case["method"].as_str().unwrap();
        let params = case["params"].clone();
        let expected = xuanyu_western::astro_direction_swiss_original::calculate(method, &params).unwrap();
        let request = json!({"endpoint": "astro_predictive_native", "method": method, "params": params});
        let response = crate::app().oneshot(Request::builder()
            .method("POST").uri("/api/v1/predict/native")
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(request.to_string())).unwrap()).await.unwrap();
        assert_eq!(response.status(), StatusCode::OK, "{name}");
        let body: Value = serde_json::from_slice(&axum::body::to_bytes(response.into_body(), 16 * 1024 * 1024).await.unwrap()).unwrap();
        assert_eq!(body["ResultCode"], 0, "{name}: {body}");
        assert_eq!(body["Result"], expected, "{name}: route must return the engine result");
    }
}

#[tokio::test]
async fn timelord_method_reaches_the_native_engine_without_losing_table_options() {
    let fixture: Value = serde_json::from_str(include_str!("../../xuanyu-western/test-data/timelords-v314.json")).unwrap();
    for name in ["turn-north", "moon-nine-classic"] {
        let case = fixture["cases"].as_array().unwrap().iter().find(|case| case["name"] == name).unwrap();
        let params = case["params"].clone();
        let expected = xuanyu_western::astro_direction_swiss_original::calculate("timelords", &params).unwrap();
        let request = json!({"endpoint":"astro_predictive_native", "method":"timelords", "params":params});
        let response = crate::app().oneshot(Request::builder().method("POST").uri("/api/v1/predict/native")
            .header(header::CONTENT_TYPE, "application/json").body(Body::from(request.to_string())).unwrap()).await.unwrap();
        assert_eq!(response.status(), StatusCode::OK, "{name}");
        let body: Value = serde_json::from_slice(&axum::body::to_bytes(response.into_body(), 16 * 1024 * 1024).await.unwrap()).unwrap();
        assert_eq!(body["ResultCode"], 0);
        assert_eq!(body["Result"], expected, "{name}");
    }
}

#[tokio::test]
async fn chart_details_reach_the_native_engine_over_http() {
    let fixture: Value = serde_json::from_str(include_str!("../../xuanyu-western/test-data/chart-details-v314.json")).unwrap();
    let params = fixture["cases"][2]["params"].clone();
    let expected = xuanyu_western::astro_direction_swiss_original::calculate("chartdetails", &params).unwrap();
    let request = json!({"endpoint":"astro_predictive_native", "method":"chartdetails", "params":params});
    let response = crate::app().oneshot(Request::builder().method("POST").uri("/api/v1/predict/native")
        .header(header::CONTENT_TYPE, "application/json").body(Body::from(request.to_string())).unwrap()).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = serde_json::from_slice(&axum::body::to_bytes(response.into_body(), 1024 * 1024).await.unwrap()).unwrap();
    assert_eq!(body["ResultCode"], 0);
    assert_eq!(body["Result"], expected);
}

#[tokio::test]
async fn unsafe_directed_parameters_return_an_error_over_http() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../xuanyu-western/test-data/directed-figures-v3132.json"
    )).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    for (name, method, key, value) in [
        ("neroman_default", "neroman", "nerK", json!(1e308)),
        ("jay_default", "jayprofection", "jayFrom", json!(2147483647)),
    ] {
        let mut params = cases.iter().find(|case| case["name"] == name).unwrap()["params"].clone();
        params[key] = value;
        let request = json!({"endpoint":"astro_predictive_native", "method":method, "params":params});
        let response = crate::app().oneshot(Request::builder()
            .method("POST").uri("/api/v1/predict/native")
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(request.to_string())).unwrap()).await.unwrap();
        assert!(!response.status().is_success(), "{name} must be rejected");
        let body: Value = serde_json::from_slice(&axum::body::to_bytes(response.into_body(), 1024 * 1024).await.unwrap()).unwrap();
        assert!(body["message"].as_str().is_some_and(|message| !message.is_empty()));
    }
}
