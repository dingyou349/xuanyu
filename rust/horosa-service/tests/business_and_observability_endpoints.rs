//! 业务端点补齐 (P2) 与生产可观测性 (P3) 验收测试。
//!
//! 验证：
//! 1. `/health/live`、`/health/ready`
//! 2. `/metrics`、`/api/v1/metrics`
//! 3. 追踪响应头：`x-request-id`、`x-response-time-ms`
//! 4. `/predict/persianchart` (波斯向运/象限推进)
//! 5. `/liureng/runyear` (大六壬行年)
//! 6. `/qizheng/moira` (七政四余原生规则层)
use axum::body::Body;
use axum::http::{header, Method, Request, StatusCode};
use serde_json::{json, Value};
use tower::ServiceExt;
use sha2::{Digest, Sha256};

fn assert_complete_moira(actual: &Value, expected: &Value, path: &str) {
    match (actual, expected) {
        (Value::Number(a), Value::Number(b)) => assert!((a.as_f64().unwrap() - b.as_f64().unwrap()).abs() < 1e-9, "{path}: {a} != {b}"),
        (Value::Array(a), Value::Array(b)) => {
            assert_eq!(a.len(), b.len(), "{path} length");
            for (i, (a, b)) in a.iter().zip(b).enumerate() { assert_complete_moira(a, b, &format!("{path}/{i}")); }
        }
        (Value::Object(a), Value::Object(b)) => {
            assert_eq!(a.len(), b.len(), "{path} field count");
            for (key, b) in b { assert_complete_moira(a.get(key).unwrap_or_else(|| panic!("{path}/{key} missing")), b, &format!("{path}/{key}")); }
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}

fn moira_final_http() -> Value {
    let bytes = include_bytes!("../../horosa-qizheng/test-data/backend-moira-java-final.json.gz");
    let hash = |bytes: &[u8]| Sha256::digest(bytes).iter().map(|byte| format!("{byte:02x}")).collect::<String>();
    assert_eq!(hash(bytes), "2ed4ecf2314b30e3c5b7ae1b6371760af1f3cd12ea9100956aefbad44e055892");
    let source_bytes = include_bytes!("../../horosa-qizheng/test-data/backend-moira-original-oracle.json");
    assert_eq!(hash(source_bytes), "05d3c242b131af44f5a816b986d50563b86eb0b1dfdd71c4ba766e6e74d7fac9");
    let original: Value = serde_json::from_slice(source_bytes).unwrap();
    let capture: Value = serde_json::from_reader(flate2::read::GzDecoder::new(&bytes[..])).unwrap();
    for key in ["complete", "sourceUnchanged", "runtimeUnchanged", "inputsUnchanged"] { assert_eq!(capture["meta"][key], true); }
    assert_eq!(capture["meta"]["source"], "java-direct");
    assert_eq!(capture["meta"]["sourceBuildVerified"], false);
    assert_eq!(capture["meta"]["caseCount"], 4);
    assert_eq!(capture["meta"]["http200"], 4);
    assert_eq!(capture["meta"]["successfulResults"], 4);
    let cases = capture["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 4);
    for (case, id) in cases.iter().zip(["cycle-000", "cycle-060", "cycle-119", "controller-all-null"]) {
        assert_eq!(case["id"], id);
        assert_eq!(case["endpoint"], "/qizheng/moira");
        let source = original["cases"].as_array().unwrap().iter().find(|case| case["id"] == id).unwrap();
        assert_complete_moira(&case["request"], &source["request"], &format!("{id}/request"));
        let text = case["decodedText"].as_str().unwrap();
        assert_eq!(hash(text.as_bytes()), case["decodedSha256"].as_str().unwrap());
        let decoded: Value = serde_json::from_str(text).unwrap();
        assert_complete_moira(&decoded, &case["decoded"], &format!("{id}/decoded"));
        assert_eq!(case["httpStatus"], 200);
        assert_eq!(decoded["ResultCode"], 0);
        assert_complete_moira(&decoded["Result"], &source["expected"], &format!("{id}/source-probe"));
    }
    capture
}

#[tokio::test]
async fn health_and_observability_probes() {
    let app = horosa_service::app();

    // 1. Live probe
    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::GET)
                .uri("/api/v1/health/live")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    assert!(response.headers().contains_key("x-request-id"));
    assert!(response.headers().contains_key("x-response-time-ms"));

    let bytes = axum::body::to_bytes(response.into_body(), 1024 * 1024).await.unwrap();
    let body: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(body["status"], "UP");
    assert_eq!(body["liveness"], true);

    // 2. Ready probe
    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::GET)
                .uri("/health/ready")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let bytes = axum::body::to_bytes(response.into_body(), 1024 * 1024).await.unwrap();
    let body: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(body["status"], "UP");
    assert_eq!(body["readiness"], true);
    assert_eq!(body["ephemeris"], "ready");

    // 3. Prometheus metrics
    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::GET)
                .uri("/metrics")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let bytes = axum::body::to_bytes(response.into_body(), 1024 * 1024).await.unwrap();
    let text = String::from_utf8_lossy(&bytes);
    assert!(text.contains("horosa_requests_total"));
    assert!(text.contains("horosa_requests_active"));
    assert!(text.contains("horosa_request_duration_ms_total"));
}

#[tokio::test]
async fn persianchart_endpoint_computes_directed_chart() {
    let app = horosa_service::app();
    let payload = json!({
        "date": "2000-01-01",
        "time": "12:00:00",
        "zone": "+08:00",
        "lon": "120e00",
        "lat": "30n00",
        "datetime": "2020-01-01 12:00:00",
        "rateKey": "persian",
        "direction": "direct"
    });

    let response = app
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/predict/persianchart")
                .header(header::CONTENT_TYPE, "application/json")
                .header("x-request-id", "test-req-persian-123")
                .body(Body::from(payload.to_string()))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(
        response.headers().get("x-request-id").unwrap().to_str().unwrap(),
        "test-req-persian-123"
    );

    let bytes = axum::body::to_bytes(response.into_body(), 1024 * 1024).await.unwrap();
    let body: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(body["ResultCode"], 0);
    let chart = &body["Result"];
    assert!(chart["chart"]["objects"].is_array());
    assert!(chart["chart"]["aspects"].is_array());
    assert!(chart["lots"].is_array());
}

#[tokio::test]
async fn liureng_runyear_endpoint_computes_runyear() {
    let app = horosa_service::app();
    let payload = json!({
        "date": "1990-05-15",
        "time": "10:30:00",
        "zone": "+08:00",
        "lat": "39n54",
        "lon": "116e24",
        "gender": "male",
        "guaYearGanZi": "甲辰"
    });

    let response = app
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/liureng/runyear")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(payload.to_string()))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let bytes = axum::body::to_bytes(response.into_body(), 1024 * 1024).await.unwrap();
    let body: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(body["ResultCode"], 0);
    assert!(body["year"].is_string());
    assert!(body["age"].is_number());
    assert!(body["ageCycle"].is_number());
}

#[tokio::test]
async fn qizheng_moira_endpoint_analyzes_chart() {
    let app = horosa_service::app();
    let chart_obj = json!({
        "chart": {
            "displayCoord": "ecliptic",
            "objects": [
                {"id": "Sun", "lon": 15.5, "lonspeed": 0.98},
                {"id": "Moon", "lon": 75.2, "lonspeed": 12.5},
                {"id": "Asc", "lon": 10.0},
                {"id": "LifeMasterDeg74", "lon": 12.0}
            ],
            "houses": [
                {"id": "House1", "lon": 10.0, "size": 30.0}
            ]
        },
        "params": {
            "guolaoLifeMode": "asc"
        }
    });

    let response = app
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/qizheng/moira")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(chart_obj.to_string()))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let bytes = axum::body::to_bytes(response.into_body(), 1024 * 1024).await.unwrap();
    let body: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(body["ResultCode"], 0);
    let res = &body["Result"];
    assert_eq!(res["engine"], "moira-prop-native");
    assert!(res["anchors"].is_object());
    assert_eq!(res["houses"].as_array().unwrap().len(), 12);
    assert!(res["planets"].is_array());
    assert!(res["summary"].is_string());
}

#[tokio::test]
async fn predict_native_dispatches_persianchart_runyear_moira() {
    let app = horosa_service::app();

    // 1. predict/persianchart via predict_native
    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/predict/native")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({
                    "endpoint": "predict/persianchart",
                    "params": {
                        "date": "2000-01-01",
                        "time": "12:00:00",
                        "zone": "+08:00",
                        "lon": "120e00",
                        "lat": "30n00",
                        "datetime": "2020-01-01 12:00:00",
                        "rateKey": "persian",
                        "direction": "direct"
                    }
                }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let bytes = axum::body::to_bytes(response.into_body(), 1024 * 1024).await.unwrap();
    let body: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(body["ResultCode"], 0);
    assert!(body["Result"]["chart"]["objects"].is_array());

    // 2. liureng/runyear via predict_native
    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/predict/native")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({
                    "endpoint": "liureng/runyear",
                    "params": {
                        "date": "1990-05-15",
                        "time": "10:30:00",
        "zone": "+08:00",
        "lat": "39n54",
        "lon": "116e24",
                        "gender": "female",
                        "guaYearGanZi": "甲辰"
                    }
                }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let bytes = axum::body::to_bytes(response.into_body(), 1024 * 1024).await.unwrap();
    let body: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(body["ResultCode"], 0);
    assert!(body["year"].is_string());

    // 3. An incomplete chart must retain its explicit error, including through
    // predict_native. The historical success assertion supplied no Moon.
    let response = app
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/predict/native")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({
                    "endpoint": "qizheng/moira",
                    "params": {
                        "chart": {
                            "objects": [
                                {"id": "Sun", "lon": 15.5},
                                {"id": "Asc", "lon": 10.0}
                            ],
                            "houses": []
                        }
                    }
                }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let bytes = axum::body::to_bytes(response.into_body(), 1024 * 1024).await.unwrap();
    let body: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(body["code"], "INVALID_INPUT");
    assert!(body.get("Result").is_none());

    // Complete requests exercise both HTTP dispatch paths against actual Java
    // final envelopes, while keeping the independently compiled source probe.
    for case in moira_final_http()["cases"].as_array().unwrap() {
        for path in ["/api/v1/qizheng/moira", "/api/v1/predict/native"] {
            let request = if path.ends_with("/predict/native") {
                json!({"endpoint":"qizheng/moira", "params":case["request"]})
            } else { case["request"].clone() };
            let response = horosa_service::app().oneshot(Request::builder().method(Method::POST).uri(path)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(request.to_string())).unwrap()).await.unwrap();
            assert_eq!(response.status(), StatusCode::OK, "{path} {}", case["id"]);
            let bytes = axum::body::to_bytes(response.into_body(), 2 * 1024 * 1024).await.unwrap();
            let body: Value = serde_json::from_slice(&bytes).unwrap();
            assert_complete_moira(&body, &case["decoded"], &format!("{path}/{}", case["id"]));
        }
    }
}
