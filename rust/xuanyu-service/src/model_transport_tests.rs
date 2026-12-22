use axum::{
    body::{to_bytes, Body, Bytes},
    http::{header, Request, StatusCode},
    response::Redirect,
    routing::{get, post},
    Router,
};
use serde_json::json;
use futures_util::StreamExt;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
use tokio::sync::mpsc;
use tower::ServiceExt;

fn local_app() -> Router {
    crate::app_with_state(crate::AppState {
        storage: None,
        model_transport: Some((8090, std::sync::Arc::new(tokio::sync::Semaphore::new(4)))),
    })
}

fn request(uri: &str, origin: Option<&str>, host: &str, payload: serde_json::Value) -> Request<Body> {
    let mut builder = Request::builder().method("POST").uri(uri)
        .header(header::HOST, host)
        .header(header::CONTENT_TYPE, "application/json")
        .header("x-xuanyu-model-transport", "1");
    if let Some(origin) = origin { builder = builder.header(header::ORIGIN, origin); }
    builder.body(Body::from(payload.to_string())).unwrap()
}

fn payload(url: String) -> serde_json::Value {
    json!({"url": url, "headers": {"authorization": "Bearer fixture-key"},
        "body": {"model": "fixture", "messages": [{"role": "user", "content": "synthetic"}], "stream": true}})
}

async fn mock_server(router: Router) -> (std::net::SocketAddr, tokio::task::JoinHandle<()>) {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let task = tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
    (address, task)
}

#[tokio::test]
async fn forwards_json_and_stream_without_changing_the_upstream_payload() {
    let (tx, mut rx) = mpsc::channel(1);
    let upstream = Router::new().route("/v1/chat/completions", post(move |headers: axum::http::HeaderMap, body: axum::Json<serde_json::Value>| {
        let tx = tx.clone();
        async move {
            tx.send((headers, body.0)).await.unwrap();
            ([(header::CONTENT_TYPE, "text/event-stream")], "data: {\"choices\":[{\"delta\":{\"content\":\"ok\"}}]}\n\ndata: [DONE]\n\n")
        }
    }));
    let (address, task) = mock_server(upstream).await;
    let data = payload(format!("http://{address}/v1/chat/completions"));
    let response = local_app().oneshot(request("/api/v1/model-transport", Some("http://127.0.0.1:5173"), "127.0.0.1:8090", data.clone())).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(response.headers().get(header::CONTENT_TYPE).unwrap(), "text/event-stream");
    assert_eq!(response.headers().get(header::X_CONTENT_TYPE_OPTIONS).unwrap(), "nosniff");
    let bytes = to_bytes(response.into_body(), 1024).await.unwrap();
    assert!(String::from_utf8_lossy(&bytes).contains("data: [DONE]"));
    let (headers, received) = rx.recv().await.unwrap();
    assert_eq!(headers.get(header::AUTHORIZATION).unwrap(), "Bearer fixture-key");
    assert_eq!(received, data["body"]);
    task.abort();
}

#[tokio::test]
async fn forwards_only_model_list_gets_with_pagination_and_authentication() {
    let (tx, mut rx) = mpsc::channel(1);
    let upstream = Router::new().route("/v1/models", get(move |headers: axum::http::HeaderMap, uri: axum::http::Uri| {
        let tx = tx.clone();
        async move {
            tx.send((headers, uri)).await.unwrap();
            axum::Json(json!({"data": [{"id": "fixture-model"}]}))
        }
    }));
    let (address, task) = mock_server(upstream).await;
    let data = json!({"url": format!("http://{address}/v1/models?after_id=fixture"), "method":"GET", "headers":{"authorization":"Bearer fixture-key"}});
    let response = local_app().oneshot(request("/api/v1/model-transport", Some("http://127.0.0.1:5173"), "127.0.0.1:8090", data)).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let (headers, uri) = rx.recv().await.unwrap();
    assert_eq!(headers.get(header::AUTHORIZATION).unwrap(), "Bearer fixture-key");
    assert_eq!(uri.query(), Some("after_id=fixture"));
    for path in ["/v1/chat/completions", "/v1/models?key=secret", "/admin"] {
        let data = json!({"url": format!("http://{address}{path}"), "method":"GET", "headers":{}});
        let response = local_app().oneshot(request("/api/v1/model-transport", Some("http://127.0.0.1:5173"), "127.0.0.1:8090", data)).await.unwrap();
        assert_eq!(response.status(), StatusCode::BAD_REQUEST, "{path}");
    }
    task.abort();
}

#[tokio::test]
async fn rejects_nonlocal_listeners_untrusted_origins_and_rebound_hosts() {
    let data = payload("http://127.0.0.1:9/v1/chat/completions".to_string());
    let disabled = crate::app().oneshot(request("/api/v1/model-transport", Some("http://127.0.0.1:5173"), "127.0.0.1:8090", data.clone())).await.unwrap();
    assert_eq!(disabled.status(), StatusCode::FORBIDDEN);
    for (origin, host) in [
        (Some("https://attacker.example"), "127.0.0.1:8090"),
        (None, "127.0.0.1:8090"),
        (Some("http://127.0.0.1:5173"), "attacker.example:8090"),
    ] {
        let response = local_app().oneshot(request("/api/v1/model-transport", origin, host, data.clone())).await.unwrap();
        assert_eq!(response.status(), StatusCode::FORBIDDEN);
    }
}

#[tokio::test]
async fn does_not_follow_redirects_with_credentials() {
    let (tx, mut rx) = mpsc::channel(1);
    let upstream = Router::new()
        .route("/v1/chat/completions", post(|| async { Redirect::temporary("/leak") }))
        .route("/leak", post(move || { let tx = tx.clone(); async move { tx.send(()).await.unwrap(); "leaked" } }));
    let (address, task) = mock_server(upstream).await;
    let response = local_app().oneshot(request("/api/v1/model-transport", Some("http://localhost:5173"), "localhost:8090", payload(format!("http://{address}/v1/chat/completions")))).await.unwrap();
    assert!(!response.status().is_success());
    assert!(rx.try_recv().is_err());
    task.abort();
}

#[tokio::test]
async fn response_is_incremental_and_dropping_it_cancels_the_upstream() {
    let (tx, rx) = mpsc::channel::<Result<Bytes, std::io::Error>>(4);
    let receiver = std::sync::Arc::new(tokio::sync::Mutex::new(Some(rx)));
    let upstream = Router::new().route("/v1/chat/completions", post(move || {
        let receiver = receiver.clone();
        async move {
            let rx = receiver.lock().await.take().unwrap();
            let stream = futures_util::stream::unfold(rx, |mut rx| async move { rx.recv().await.map(|item| (item, rx)) });
            ([(header::CONTENT_TYPE, "text/event-stream")], Body::from_stream(stream))
        }
    }));
    let (address, task) = mock_server(upstream).await;
    tx.send(Ok(Bytes::from_static(b"data: first\n\n"))).await.unwrap();
    let response = local_app().oneshot(request("/api/v1/model-transport", Some("http://127.0.0.1:5173"), "127.0.0.1:8090", payload(format!("http://{address}/v1/chat/completions")))).await.unwrap();
    let mut stream = response.into_body().into_data_stream();
    let first = tokio::time::timeout(std::time::Duration::from_secs(2), stream.next()).await.unwrap().unwrap().unwrap();
    assert_eq!(first, Bytes::from_static(b"data: first\n\n"));
    assert!(tokio::time::timeout(std::time::Duration::from_millis(30), stream.next()).await.is_err());
    drop(stream);
    for _ in 0..10 {
        if !matches!(tokio::time::timeout(std::time::Duration::from_millis(200), tx.send(Ok(Bytes::from_static(b"data: more\n\n")))).await, Ok(Ok(()))) { break; }
        if tokio::time::timeout(std::time::Duration::from_millis(100), tx.closed()).await.is_ok() { break; }
    }
    tokio::time::timeout(std::time::Duration::from_secs(2), tx.closed()).await.expect("upstream connection must close");
    task.abort();
}

#[tokio::test]
async fn rejects_an_oversized_stream_instead_of_buffering_it_all() {
    let upstream = Router::new().route("/v1/chat/completions", post(|| async { vec![b'x'; 8 * 1024 * 1024 + 1] }));
    let (address, task) = mock_server(upstream).await;
    let response = local_app().oneshot(request("/api/v1/model-transport", Some("http://127.0.0.1:5173"), "127.0.0.1:8090", payload(format!("http://{address}/v1/chat/completions")))).await.unwrap();
    assert!(to_bytes(response.into_body(), 9 * 1024 * 1024).await.is_err());
    task.abort();
}

#[tokio::test]
async fn rejects_private_targets_unsafe_paths_and_protected_headers_before_connecting() {
    for url in ["http://169.254.169.254/v1/chat/completions", "http://192.168.1.1/v1/chat/completions",
        "http://user:pass@127.0.0.1:9/v1/chat/completions", "http://127.0.0.1:9/admin", "http://127.0.0.1:9/v1/chat/completions?key=secret"] {
        let response = local_app().oneshot(request("/api/v1/model-transport", Some("http://127.0.0.1:5173"), "127.0.0.1:8090", payload(url.to_string()))).await.unwrap();
        assert_eq!(response.status(), StatusCode::BAD_REQUEST, "{url}");
        assert_eq!(response.headers().get("x-xuanyu-transport-not-sent").unwrap(), "1");
    }
    let mut data = payload("http://127.0.0.1:9/v1/chat/completions".to_string());
    data["headers"]["cookie"] = json!("bad");
    let response = local_app().oneshot(request("/api/v1/model-transport", Some("http://127.0.0.1:5173"), "127.0.0.1:8090", data)).await.unwrap();
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn an_upstream_error_cannot_forge_the_not_sent_marker() {
    let upstream = Router::new().route("/v1/chat/completions", post(|| async {
        (StatusCode::BAD_REQUEST, [("x-xuanyu-transport-not-sent", "1")], "upstream error")
    }));
    let (address, task) = mock_server(upstream).await;
    let response = local_app().oneshot(request("/api/v1/model-transport", Some("http://127.0.0.1:5173"), "127.0.0.1:8090", payload(format!("http://{address}/v1/chat/completions")))).await.unwrap();
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    assert!(response.headers().get("x-xuanyu-transport-not-sent").is_none());
    task.abort();
}

#[test]
fn public_destination_classification_rejects_private_special_and_tunneled_addresses() {
    use crate::model_transport::is_public_address;
    assert!(is_public_address(IpAddr::V4(Ipv4Addr::new(1, 1, 1, 1))));
    for ip in ["127.0.0.1", "10.0.0.1", "100.64.0.1", "169.254.169.254", "192.168.1.1", "198.18.0.1", "224.0.0.1", "::1", "::ffff:127.0.0.1", "fc00::1", "fe80::1", "2002:7f00:1::1", "2001:db8::1"] {
        assert!(!is_public_address(ip.parse().unwrap()), "{ip}");
    }
    assert!(is_public_address(IpAddr::V6(Ipv6Addr::new(0x2606, 0x4700, 0x4700, 0, 0, 0, 0, 0x1111))));
}

#[tokio::test]
async fn p1_rejects_public_cleartext_http_self_port_and_loopback_billing_paths() {
    // 1. Public cleartext http:// must be rejected (R-M2)
    for url in [
        "http://1.1.1.1/v1/chat/completions",
        "http://[2606:4700:4700::1111]/v1/chat/completions",
    ] {
        let response = local_app()
            .oneshot(request("/api/v1/model-transport", Some("http://127.0.0.1:5173"), "127.0.0.1:8090", payload(url.to_string())))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::BAD_REQUEST, "{url}");
        assert_eq!(response.headers().get("x-xuanyu-transport-not-sent").unwrap(), "1");
    }

    // 2. Self listening port (8090) and blocked internal ports (8091, 5173, 5199, 5432, 6379, 8766) must be rejected (R-M1)
    for port in [8090u16, 8091, 5173, 5199, 5432, 6379, 8766] {
        let url = format!("http://127.0.0.1:{port}/v1/chat/completions");
        let response = local_app()
            .oneshot(request("/api/v1/model-transport", Some("http://127.0.0.1:5173"), "127.0.0.1:8090", payload(url.clone())))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::BAD_REQUEST, "{url}");
        assert_eq!(response.headers().get("x-xuanyu-transport-not-sent").unwrap(), "1");
    }

    // 3. Cloud billing/account paths must never be forwarded to loopback (R-M1)
    for path in ["/api/v1/key", "/api/v1/users/me", "/user/balance", "/api/profile/balance", "/v1/dashboard/billing/subscription"] {
        let data = json!({"url": format!("http://127.0.0.1:11434{path}"), "method": "GET", "headers": {}});
        let response = local_app()
            .oneshot(request("/api/v1/model-transport", Some("http://127.0.0.1:5173"), "127.0.0.1:8090", data))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::BAD_REQUEST, "{path}");
        assert_eq!(response.headers().get("x-xuanyu-transport-not-sent").unwrap(), "1");
    }

    // 4. Encoded path traversal must be rejected before connecting
    for url in [
        "http://127.0.0.1:11434/v1/%2e%2e/admin/chat/completions",
        "http://127.0.0.1:11434/v1/../admin/chat/completions",
    ] {
        let response = local_app()
            .oneshot(request("/api/v1/model-transport", Some("http://127.0.0.1:5173"), "127.0.0.1:8090", payload(url.to_string())))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::BAD_REQUEST, "{url}");
    }
}
