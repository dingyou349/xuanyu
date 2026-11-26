use axum::{
    body::Body,
    http::{header, Method, Request, StatusCode},
};
use serde_json::{json, Value};
use tower::ServiceExt;

async fn post(endpoint: &str, params: Value) -> (StatusCode, Value) {
    let response = horosa_service::app()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/predict/native")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({"endpoint":endpoint,"method":"mundanecycles","params":params})
                        .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    let status = response.status();
    let body = axum::body::to_bytes(response.into_body(), 32 * 1024 * 1024)
        .await
        .unwrap();
    (status, serde_json::from_slice(&body).unwrap())
}
fn reference() -> Value {
    serde_json::from_str(include_str!(
        "../../horosa-western/test-data/mundane-cycles-v314.json"
    ))
    .unwrap()
}
fn compare(expected: &Value, actual: &Value, label: &str) {
    match expected {
        Value::Number(n) => assert!(
            (actual.as_f64().unwrap() - n.as_f64().unwrap()).abs() < 1e-7,
            "{label}: {actual} versus {expected}"
        ),
        Value::Array(rows) => {
            assert_eq!(rows.len(), actual.as_array().unwrap().len(), "{label}");
            for (index, (e, a)) in rows.iter().zip(actual.as_array().unwrap()).enumerate() {
                compare(e, a, &format!("{label}/{index}"));
            }
        }
        Value::Object(fields) => {
            assert_eq!(fields.len(), actual.as_object().unwrap().len(), "{label}");
            for (key, value) in fields {
                compare(value, &actual[key], &format!("{label}/{key}"));
            }
        }
        _ => assert_eq!(expected, actual, "{label}"),
    }
}
#[tokio::test]
async fn mundane_v314_universal_http_preserves_all_fourteen_complete_tables() {
    let fixture = reference();
    for case in fixture["cases"]
        .as_array()
        .unwrap()
        .iter()
        .take(28)
        .step_by(2)
    {
        let name = case["name"].as_str().unwrap();
        let (status, body) = post(
            "astroextra/mundanecycles",
            json!({"options":case["params"]}),
        )
        .await;
        assert_eq!(status, StatusCode::OK, "{name}: {body}");
        assert_eq!(body["ResultCode"], 0);
        compare(&case["result"], &body["Result"], name);
    }
}
#[tokio::test]
async fn mundane_v314_predictive_http_and_chartless_empty_tables_are_explicit() {
    let fixture = reference();
    for name in [
        "chartless-parts",
        "chartless-weather",
        "chartless-directions",
        "firdaria-lesser-classic",
        "direction-Naibod",
    ] {
        let case = fixture["cases"]
            .as_array()
            .unwrap()
            .iter()
            .find(|c| c["name"] == name)
            .unwrap();
        let (status, body) = post("astro_predictive_native", case["params"].clone()).await;
        assert_eq!(status, StatusCode::OK, "{name}: {body}");
        assert_eq!(body["ResultCode"], 0);
        compare(&case["result"], &body["Result"], name);
    }
}
#[tokio::test]
async fn mundane_v314_invalid_birth_target_or_unbounded_year_input_is_rejected() {
    for endpoint in ["astroextra/mundanecycles", "astro_predictive_native"] {
        for params in [
            json!({"date":"1582/10/10"}),
            json!({"targetDate":"2000/02/31"}),
            json!({"table":"thousands","startYear":1e308}),
            json!({"table":"turns","targetDate":17}),
            json!({"table":"turns","targetDate":"1000001/01/01"}),
            json!({"date":"2000/01/01","lat":91}),
        ] {
            let (status, body) = post(endpoint, params).await;
            assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
            assert_ne!(body["ResultCode"], 0);
        }
    }
}
