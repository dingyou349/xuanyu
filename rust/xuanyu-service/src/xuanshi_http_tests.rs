//! The Web service must return the same raw query results as the reference,
//! including JSON null, without a fabricated ResultCode envelope.
use crate as xuanyu_service;
use axum::{body::Body, http::{header, Method, Request, StatusCode}};
use serde_json::{json, Value};
use std::collections::BTreeSet;
use tower::ServiceExt;

async fn post(action: &str, body: String) -> (StatusCode, Value) {
    post_on(xuanyu_service::app(), action, body).await
}

async fn post_on(app: axum::Router, action: &str, body: String) -> (StatusCode, Value) {
    let response = app.oneshot(Request::builder()
        .method(Method::POST).uri(format!("/api/v1/xuanshi/{action}"))
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(body)).unwrap()).await.unwrap();
    let status = response.status();
    let bytes = axum::body::to_bytes(response.into_body(), 16 * 1024 * 1024).await.unwrap();
    let value: Value = serde_json::from_slice(&bytes).unwrap_or_else(|_| json!({"unparsed":String::from_utf8_lossy(&bytes)}));
    (status, value)
}

#[tokio::test]
async fn all_26_queries_are_reachable_and_match_independent_reference_results() {
    let fixtures = [
        include_str!("../../xuanyu-core/tests/data/xuanshi-core-oracle.json"),
        include_str!("../../xuanyu-core/tests/data/xuanshi-editorial-oracle.json"),
        include_str!("../../xuanyu-core/tests/fixtures/xuanshi-celestial-oracle.json"),
        include_str!("../../xuanyu-core/tests/fixtures/xuanshi-events-original.json"),
    ];
    let mut tested = BTreeSet::new();
    for source in fixtures {
        let fixture: Value = serde_json::from_str(source).unwrap();
        for case in fixture["cases"].as_array().unwrap() {
            let action = case["action"].as_str().unwrap();
            if !tested.insert(action.to_owned()) { continue; }
            let payload = case.get("request").or_else(|| case.get("payload")).unwrap();
            let (status, actual) = post(action, payload.to_string()).await;
            assert_eq!(status, StatusCode::OK, "{action}: {actual}");
            assert_eq!(actual, case["expected"], "reference action {action}");
        }
    }
    assert_eq!(tested.len(), 26, "each reference action needs a real HTTP request");
}

#[tokio::test]
async fn missing_detail_is_null_and_action_aliases_are_equivalent() {
    let (status, missing) = post("figure", json!({"slug":"__missing_figure__"}).to_string()).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(missing, Value::Null);
    let (first_status, first) = post("celestial_terms", "{}".into()).await;
    let (second_status, second) = post("celestial-terms", "{}".into()).await;
    assert_eq!(first_status, StatusCode::OK);
    assert_eq!(second_status, StatusCode::OK);
    assert_eq!(first, second);
}

#[tokio::test]
async fn malformed_body_unknown_action_and_non_object_payloads_are_rejected() {
    for body in ["null", "42", "[]", "\"invalid\"", "{"] {
        let (status, error) = post("summary", body.into()).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{body}: {error}");
        assert!(error["code"].is_string());
        assert!(!error["message"].as_str().unwrap().is_empty());
    }
    let (status, error) = post("unknown-action", "{}".into()).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(error["code"], "INVALID_INPUT");
}

#[tokio::test]
async fn query_parameters_are_merged_with_body_taking_precedence() {
    let fixture: Value = serde_json::from_str(include_str!("../../xuanyu-core/tests/fixtures/xuanshi-events-original.json")).unwrap();
    let case = |name: &str| fixture["cases"].as_array().unwrap().iter().find(|case| case["name"] == name).unwrap();
    let (status, from_query) = post("events?page=99999&page_size=2", "{}".into()).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(from_query["page"], 99999);
    assert_eq!(from_query, case("events_empty_page")["expected"]);
    let (status, body_wins) = post("events?page=99999&page_size=2", json!({"page":1}).to_string()).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body_wins["page"], 1);
    assert_eq!(body_wins, case("events_first")["expected"]);
}

#[tokio::test]
async fn transport_body_limit_rejects_large_unrelated_fields() {
    let (status, _) = post("summary", json!({"padding":"a".repeat(70 * 1024)}).to_string()).await;
    assert_eq!(status, StatusCode::PAYLOAD_TOO_LARGE);
}

#[tokio::test]
async fn transport_capacity_is_bounded_before_reading_json_and_recovers_after_cancel() {
    use std::{sync::{Arc, atomic::{AtomicUsize, Ordering}}, task::Poll, time::Duration};
    let app = crate::xuanshi_api::with_isolated_admission(xuanyu_service::app());
    let polled = Arc::new(AtomicUsize::new(0));
    let changed = Arc::new(tokio::sync::Notify::new());
    let mut requests = Vec::new();
    for _ in 0..4 {
        let polled = polled.clone();
        let changed = changed.clone();
        let mut reported = false;
        let stream = futures_util::stream::poll_fn(move |_| -> Poll<Option<Result<axum::body::Bytes, std::convert::Infallible>>> {
            if !reported { reported = true; polled.fetch_add(1, Ordering::SeqCst); changed.notify_one(); }
            Poll::Pending
        });
        requests.push(tokio::spawn(app.clone().oneshot(Request::builder()
            .method(Method::POST).uri("/api/v1/xuanshi/summary")
            .header(header::CONTENT_TYPE,"application/json")
            .body(Body::from_stream(stream)).unwrap())));
    }
    tokio::time::timeout(Duration::from_secs(2), async {
        while polled.load(Ordering::SeqCst) != 4 { changed.notified().await; }
    }).await.expect("four admitted requests must reach the body reader");
    let (status, error) = post_on(app.clone(), "unknown", "{}".into()).await;
    for request in requests { request.abort(); let _ = request.await; }
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS, "{error}");
    assert_eq!(error["code"], "XUANSHI_BUSY");
    let (after_cancel, _) = post_on(app, "unknown", "{}".into()).await;
    assert_eq!(after_cancel, StatusCode::BAD_REQUEST);
}
