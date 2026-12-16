//! `/api/v1/predict/native` 新增 secondary/astro 源码核端点验收：
//! 太乙/风水/奇门派生核与天文馆 astrodata 源码核必须复用 `xuanyu-secondary`
//! 的真实实现，信封与 Tauri `universal_backend_rpc` 逐字一致；缺参/非法参数
//! 一律 400 `INVALID_INPUT`，不得 500 或伪造成功。

use axum::body::Body;
use axum::http::{header, Method, Request, StatusCode};
use serde_json::{json, Value};
use tower::ServiceExt;
#[path = "../../xuanyu-contract/src/goldens_final_components.rs"]
mod current_final;

fn assert_reference(actual: &Value, expected: &Value, path: &str) {
    if path == "/Result/meta/timingMs/total" { return; }
    match (actual, expected) {
        (Value::Number(a), Value::Number(b)) => assert!((a.as_f64().unwrap() - b.as_f64().unwrap()).abs() < 1e-9, "{path}: {a} != {b}"),
        (Value::Array(a), Value::Array(b)) => {
            assert_eq!(a.len(), b.len(), "{path} length");
            for (i, (a, b)) in a.iter().zip(b).enumerate() { assert_reference(a, b, &format!("{path}/{i}")); }
        }
        (Value::Object(a), Value::Object(b)) => {
            assert_eq!(a.len(), b.len(), "{path} field count");
            for (key, b) in b { assert_reference(a.get(key).unwrap_or_else(|| panic!("{path}/{key} missing")), b, &format!("{path}/{key}")); }
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}

async fn post_native(body: Value) -> (StatusCode, Value) {
    let response = xuanyu_service::app()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/predict/native")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(body.to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    let status = response.status();
    let bytes = axum::body::to_bytes(response.into_body(), 16 * 1024 * 1024)
        .await
        .unwrap();
    let value = serde_json::from_slice(&bytes).unwrap_or_else(|error| {
        panic!(
            "non-json response ({status}): {error}; body={}",
            String::from_utf8_lossy(&bytes)
        )
    });
    (status, value)
}

#[tokio::test]
async fn secondary_source_kernels_share_tauri_envelope() {
    // 数理：shuliLabel(33,"阳") 原版源码结果含「重阳数」。
    let (status, body) = post_native(json!({
        "endpoint": "secondary/source-kernels",
        "params": {"family": "shuli", "method": "shuliLabel", "args": [33, "阳"]}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body["completeTechniqueAvailable"], false, "{body}");
    let labels = body["Result"].as_array().expect("shuli labels array");
    assert!(
        labels.iter().any(|v| v.as_str() == Some("重阳数(主火·亢旱)")),
        "{body}"
    );

    // 纳音：原版 computeTaiyiNayin 走真表实算。
    let (status, body) = post_native(json!({
        "endpoint": "secondary/source-kernels",
        "params": {
            "family": "nayin",
            "method": "computeTaiyiNayin",
            "args": [{"ganzhi": {"year": "甲子"}, "style": 0}]
        }
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body["completeTechniqueAvailable"], false, "{body}");
    assert_eq!(body["Result"]["pillar"], "年", "{body}");
    assert_eq!(body["Result"]["ganzhi"], "甲子", "{body}");
    assert_eq!(body["Result"]["nayin"], "海中金", "{body}");
    assert_eq!(body["Result"]["element"], "金", "{body}");

    // 非法 method / 缺 method：400 INVALID_INPUT，不是 500，也不是假成功。
    for params in [
        json!({"family": "nayin", "method": "imaginary", "args": []}),
        json!({"family": "shuli", "args": []}),
        json!({"method": "shuliLabel", "args": []}),
    ] {
        let (status, body) = post_native(json!({
            "endpoint": "secondary/source-kernels",
            "params": params,
        }))
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
        assert_eq!(body["code"], "INVALID_INPUT", "{body}");
        assert!(body.get("Result").is_none(), "{body}");
    }
}

#[tokio::test]
async fn planetarium_astrodata_secondary_source_shares_tauri_envelope() {
    // 天文馆：J2000 GMST 原版公式。
    let (status, body) = post_native(json!({
        "endpoint": "astro/secondary-source",
        "params": {"family": "planetarium", "method": "gmstDegrees", "args": [2451545.0]}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    // 端点金标 `predict-native` 62/62 无 `completeModuleAvailable`：主信封只留 ResultCode+Result。
    assert!(body.get("completeModuleAvailable").is_none(), "{body}");
    let gmst = body["Result"].as_f64().expect("gmst number");
    assert!((gmst - 280.46061837).abs() < 1e-6, "{body}");

    // astrodata iframe 缩放几何：frameCounterZoom(0.8) = "1.25"。
    let (status, body) = post_native(json!({
        "endpoint": "astro/secondary-source",
        "params": {"family": "astrodata", "method": "frameCounterZoom", "args": [0.8]}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert!(body.get("completeModuleAvailable").is_none(), "{body}");
    assert_eq!(body["Result"], "1.25", "{body}");

    // declaredZoom 只影响 readFrameHostZoom，且非法值回落 1。
    let (status, body) = post_native(json!({
        "endpoint": "astro/secondary-source",
        "params": {
            "family": "astrodata",
            "method": "readFrameHostZoom",
            "args": [],
            "declaredZoom": 2.0
        }
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["Result"].as_f64(), Some(2.0), "{body}");

    // 未知方法/未知 family/缺 args：400 INVALID_INPUT。
    for params in [
        json!({"family": "planetarium", "method": "fictional", "args": []}),
        json!({"family": "unknown", "method": "gmstDegrees", "args": [2451545.0]}),
        json!({"family": "planetarium", "method": "gmstDegrees"}),
    ] {
        let (status, body) = post_native(json!({
            "endpoint": "astro/secondary-source",
            "params": params,
        }))
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
        assert_eq!(body["code"], "INVALID_INPUT", "{body}");
        assert!(body.get("Result").is_none(), "{body}");
    }
}

#[tokio::test]
async fn legacy_planetarium_coordinates_use_the_final_java_chart_schema() {
    let old: Value = serde_json::from_reader(flate2::read::GzDecoder::new(&include_bytes!(
        "../../server-rs/tests/endpoints/predict-native.json.gz")[..])).unwrap();
    let case = old["cases"].as_array().unwrap().iter().find(|case| case["id"] == "b01-light").unwrap();
    let observed = current_final::observation("endpoint-predict-native", None, "b01-light", &case["request"]);
    let expected = json!({"ResultCode":0,"Result":observed["result"]});
    for (lat_key, lon_key, lat, lon) in [
        ("lat", "lon", json!(39.9), json!(116.4)),
        ("latitude", "longitude", json!(39.9), json!(116.4)),
        ("lat", "lon", json!("39n54"), json!("116e24")),
        ("latitude", "longitude", json!("39n54"), json!("116e24")),
    ] {
        let mut body = case["request"]["body"].clone();
        let map = body["params"].as_object_mut().unwrap();
        map.remove("lat"); map.remove("lon");
        map.insert(lat_key.into(), lat); map.insert(lon_key.into(), lon);
        let (status, actual) = post_native(body).await;
        assert_eq!(status, StatusCode::OK, "{lat_key}/{lon_key}: {actual}");
        assert_reference(&actual, &expected, "");
    }
}

#[tokio::test]
async fn legacy_planetarium_rejects_non_object_parameters() {
    for params in [Value::Null, json!([]), json!(true), json!(2), json!("chart")] {
        let (status, body) = post_native(json!({"endpoint":"astro/secondary-source","params":params})).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
        assert_eq!(body["code"], "INVALID_INPUT");
        assert!(body.get("Result").is_none());
    }
}
