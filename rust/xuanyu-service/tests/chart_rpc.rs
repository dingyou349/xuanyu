//! `/api/v1/chart-rpc` 网页原生通道验收。
//!
//! 成功响应必须与 Tauri `chart_rpc` 同形；缺 action、未知 action 与非法参数
//! 一律 400 `INVALID_INPUT`，不得 500，也不得返回示例/伪造结果。

use axum::body::Body;
use axum::http::{header, Method, Request, StatusCode};
use serde_json::{json, Value};
use tower::ServiceExt;

async fn post_chart_rpc(body: Value) -> (StatusCode, Value) {
    let response = xuanyu_service::app()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/chart-rpc")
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

fn four_columns() -> Value {
    json!({
        "year":  {"stem":{"cell":"甲"},"branch":{"cell":"子"}},
        "month": {"stem":{"cell":"乙"},"branch":{"cell":"丑"}},
        "day":   {"stem":{"cell":"丙"},"branch":{"cell":"寅"}},
        "time":  {"stem":{"cell":"丁"},"branch":{"cell":"卯"}}
    })
}

#[tokio::test]
async fn shusuan_gua_text_returns_tauri_shaped_envelope() {
    let (status, body) = post_chart_rpc(json!({
        "action": "shusuan/heluo-gua-text",
        "payload": {"name": "乾為天"}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body["Result"]["index"], 1, "{body}");
    assert!(body["Result"]["guaci"].as_str().is_some_and(|text| !text.is_empty()));
    assert!(body["Result"]["mingtiao"].is_object(), "{body}");
}

#[tokio::test]
async fn canping_annual_series_computes_real_rows() {
    let (status, body) = post_chart_rpc(json!({
        "action": "shusuan/canping-liunian-series",
        "payload": {"params": {
            "yearGz":"甲子","monthBranch":"卯","dayBranch":"巳","hourBranch":"申",
            "gender":"男","method":"gu","dayunRule":"mingGongQiyun","qiyunAge":1,
            "lunarMonth":1,"lunarDay":1,"liunianBranch":"子","birthYear":1980,
            "startAge":1,"endAge":36
        }}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    let rows = body["Result"]["rows"].as_array().expect("rows array");
    assert_eq!(rows.len(), 36, "{body}");
    assert_eq!(rows[0]["age"], 1);
    assert_eq!(rows[35]["age"], 36);
    // 原版语料对个别数号没有条文，空串是诚实缺失，不得以示例文案补造。
    assert!(rows.iter().all(|row| {
        row["ganzhi"].as_str().is_some_and(|text| text.chars().count() == 2)
            && row["verses"]["textShun"].is_string()
            && row["verses"]["textNi"].is_string()
    }));
}

#[tokio::test]
async fn bazi_flow_gods_uses_real_native_engine() {
    let (status, body) = post_chart_rpc(json!({
        "action": "bazi/flow-gods",
        "payload": {"params": {"fourColumns": four_columns(), "gan": "甲", "zhi": "子"}}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body["engine"], "rust-bazi-original-ui", "{body}");
    assert!(body["Result"].is_array(), "{body}");
    assert!(body["Result"]
        .as_array()
        .unwrap()
        .iter()
        .all(|name| name.as_str().is_some_and(|text| !text.is_empty())));
}

#[tokio::test]
async fn missing_or_unknown_action_is_invalid_input_not_500() {
    for body in [json!({}), json!({"action": ""}), json!({"action": "shusuan/not-real"})] {
        let (status, response) = post_chart_rpc(body.clone()).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{body} -> {response}");
        assert_eq!(response["code"], "INVALID_INPUT", "{body} -> {response}");
    }
    let (status, response) = post_chart_rpc(json!({"action": "shusuan/heluo-gua-text"}))
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{response}");
    assert_eq!(response["code"], "INVALID_INPUT", "{response}");
    assert!(response["message"]
        .as_str()
        .is_some_and(|message| message.contains("name")));
}

#[tokio::test]
async fn invalid_shusuan_parameters_fail_closed() {
    let (status, response) = post_chart_rpc(json!({
        "action": "shusuan/shaozi-foundations",
        "payload": {"params": {}}
    }))
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{response}");
    assert_eq!(response["code"], "INVALID_INPUT", "{response}");
    assert!(response["message"].as_str().is_some_and(|m| !m.is_empty()));

    let (status, response) = post_chart_rpc(json!({
        "action": "bazi/flow-gods",
        "payload": {"params": {"fourColumns": four_columns(), "gan": "X", "zhi": "子"}}
    }))
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{response}");
    assert_eq!(response["code"], "INVALID_INPUT", "{response}");
}
