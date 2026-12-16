use axum::{
    body::Body,
    http::{header, Method, Request, StatusCode},
};
use serde_json::{json, Value};
use tower::ServiceExt;

async fn post(endpoint: &str, params: Value) -> (StatusCode, Value) {
    let response = xuanyu_service::app()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/predict/native")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({"endpoint":endpoint,"method":"babylontables","params":params})
                        .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    let status = response.status();
    let body = axum::body::to_bytes(response.into_body(), 1024 * 1024)
        .await
        .unwrap();
    (status, serde_json::from_slice(&body).unwrap())
}
fn reference() -> Value {
    serde_json::from_str(include_str!(
        "../../xuanyu-western/test-data/babylon-tables-v314.json"
    ))
    .unwrap()
}
fn compare(expected: &Value, actual: &Value) {
    match expected {
        Value::Number(n) => assert!(
            (actual.as_f64().unwrap() - n.as_f64().unwrap()).abs() < 1e-7,
            "{actual} versus {expected}"
        ),
        Value::Array(rows) => {
            assert_eq!(rows.len(), actual.as_array().unwrap().len());
            for (e, a) in rows.iter().zip(actual.as_array().unwrap()) {
                compare(e, a);
            }
        }
        Value::Object(fields) => {
            assert_eq!(fields.len(), actual.as_object().unwrap().len());
            for (key, value) in fields {
                compare(value, &actual[key]);
            }
        }
        _ => assert_eq!(expected, actual),
    }
}

#[tokio::test]
async fn babylon_v314_universal_http_preserves_all_four_reference_blocks() {
    let fixture = reference();
    let case = &fixture["cases"][2];
    let (status, body) = post(
        "astroextra/babylontables",
        json!({"options":case["params"]}),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    compare(&case["result"], &body["Result"]);
}

#[tokio::test]
async fn babylon_v314_predictive_http_keeps_polar_visibility_unknown() {
    let fixture = reference();
    let case = &fixture["cases"][10];
    let (status, body) = post("astro_predictive_native", case["params"].clone()).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    compare(&case["result"], &body["Result"]);
    for row in body["Result"]["phenomena"].as_array().unwrap() {
        assert_eq!(row["polar"], true);
        assert!(row["visible"].is_null());
        assert!(!row["events"].as_array().unwrap().is_empty());
    }
}

#[tokio::test]
async fn babylon_v314_http_rejects_invalid_births_instead_of_substituting_defaults() {
    for endpoint in ["astroextra/babylontables", "astro_predictive_native"] {
        for invalid in [
            json!({}),
            json!({"date":"1582/10/10"}),
            json!({"date":"2000/01/01","lat":91}),
        ] {
            let (status, body) = post(endpoint, invalid).await;
            assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
            assert_ne!(body["ResultCode"], 0);
        }
    }
}
