//! DianJi classical library queries, scan cache proxy, and optional figure storage.

#[path = "dianji_figures.rs"]
pub(crate) mod figures;

use axum::{
    extract::{
        rejection::{JsonRejection, QueryRejection},
        Extension, Path, Query, Request,
    },
    http::{header, StatusCode},
    middleware::Next,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    fs,
    path::{Path as FilePath, PathBuf},
    sync::{Arc, OnceLock},
    time::{Duration, Instant},
};
use tokio::sync::{Mutex as AsyncMutex, OwnedSemaphorePermit, Semaphore};

const MAX_QUERIES: usize = 4;
const SCAN_UA: &str = "XuanyuDianji/1.0 (desktop classics reader; facsimile page viewer)";
const SCAN_NET_GAP: Duration = Duration::from_millis(350);

fn queries() -> &'static Arc<Semaphore> {
    static QUERIES: OnceLock<Arc<Semaphore>> = OnceLock::new();
    QUERIES.get_or_init(|| Arc::new(Semaphore::new(MAX_QUERIES)))
}

type Admission = Arc<OwnedSemaphorePermit>;

pub(crate) async fn admit(request: Request, next: Next) -> Response {
    crate::request_body::admit_with_limit(
        request,
        next,
        queries(),
        "DIANJI_BUSY",
        "典籍查询繁忙，请稍后重试",
    )
    .await
}

pub(crate) async fn query(
    Path(action): Path<String>,
    query: Result<Query<HashMap<String, String>>, QueryRejection>,
    Extension(permit): Extension<Admission>,
    body: Result<Json<Value>, JsonRejection>,
) -> Response {
    match crate::request_body::run_json_rpc(
        query,
        permit,
        body,
        "典籍请求必须是 JSON 对象",
        "典籍查询未能完成",
        move |payload| xuanyu_core::dianji::handle_dianji_rpc(&action, &payload),
    )
    .await
    {
        Ok(response) => response,
        Err(message) if message == "dianji.data.missing" => (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({"err":"dianji.data.missing","code":"DIANJI_UNAVAILABLE","message":"典籍数据库未就绪"})),
        )
            .into_response(),
        Err(message)
            if message.contains("未知典籍 action") || message.contains("必须是 JSON 对象") =>
        {
            (
                StatusCode::BAD_REQUEST,
                Json(json!({"code":"INVALID_INPUT","message":message})),
            )
                .into_response()
        }
        Err(message) => (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({"code":"DIANJI_UNAVAILABLE","message":message})),
        )
            .into_response(),
    }
}

fn scan_cache_root(base: &FilePath) -> PathBuf {
    let dir = base.join("dianji_scans");
    let _ = fs::create_dir_all(&dir);
    dir
}

fn detect_image_mime(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() >= 3 && bytes[0..3] == [0xFF, 0xD8, 0xFF] {
        Some("image/jpeg")
    } else if bytes.len() >= 8 && bytes[0..8] == [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A] {
        Some("image/png")
    } else {
        None
    }
}

fn scan_net_gate() -> &'static AsyncMutex<Option<Instant>> {
    static GATE: OnceLock<AsyncMutex<Option<Instant>>> = OnceLock::new();
    GATE.get_or_init(|| AsyncMutex::new(None))
}

fn scan_http_client() -> Result<&'static reqwest::Client, String> {
    static CLIENT: OnceLock<Result<reqwest::Client, String>> = OnceLock::new();
    CLIENT
        .get_or_init(|| {
            reqwest::Client::builder()
                .user_agent(SCAN_UA)
                .timeout(Duration::from_secs(30))
                .build()
                .map_err(|e| format!("dianji.scan.offline: {e}"))
        })
        .as_ref()
        .map_err(Clone::clone)
}

async fn throttled_get(url: &str) -> Result<Vec<u8>, &'static str> {
    let client = scan_http_client().map_err(|_| "dianji.scan.offline")?;
    for attempt in 0..2 {
        let mut last = scan_net_gate().lock().await;
        if let Some(prev) = *last {
            let elapsed = prev.elapsed();
            if elapsed < SCAN_NET_GAP {
                tokio::time::sleep(SCAN_NET_GAP - elapsed).await;
            }
        }
        *last = Some(Instant::now());
        let resp = match client.get(url).send().await {
            Ok(r) => r,
            Err(_) => return Err("dianji.scan.offline"),
        };
        let status = resp.status();
        if (status == StatusCode::TOO_MANY_REQUESTS || status == StatusCode::SERVICE_UNAVAILABLE)
            && attempt == 0
        {
            let retry_after = resp
                .headers()
                .get(header::RETRY_AFTER)
                .and_then(|v| v.to_str().ok())
                .and_then(|s| s.parse::<f64>().ok())
                .map(|secs| secs.clamp(0.5, 5.0))
                .unwrap_or(2.0);
            drop(last);
            tokio::time::sleep(Duration::from_secs_f64(retry_after)).await;
            continue;
        }
        if status == StatusCode::TOO_MANY_REQUESTS || status == StatusCode::SERVICE_UNAVAILABLE {
            return Err("dianji.scan.busy");
        }
        if !status.is_success() {
            return Err("dianji.scan.upstream");
        }
        return resp
            .bytes()
            .await
            .map(|b| b.to_vec())
            .map_err(|_| "dianji.scan.offline");
    }
    Err("dianji.scan.busy")
}

async fn fetch_wikimedia_thumb_url(file: &str, page: i64, width: i64) -> Result<String, &'static str> {
    let mut url = reqwest::Url::parse("https://commons.wikimedia.org/w/api.php")
        .map_err(|_| "dianji.scan.upstream")?;
    url.query_pairs_mut()
        .append_pair("action", "query")
        .append_pair("format", "json")
        .append_pair("titles", &format!("File:{file}"))
        .append_pair("prop", "imageinfo")
        .append_pair("iiprop", "url")
        .append_pair("iiurlwidth", &width.to_string())
        .append_pair("iiurlparam", &format!("page{page}-{width}px"));
    let body = throttled_get(url.as_str()).await?;
    let parsed: Value = serde_json::from_slice(&body).map_err(|_| "dianji.scan.upstream")?;
    if let Some(pages) = parsed
        .get("query")
        .and_then(|q| q.get("pages"))
        .and_then(Value::as_object)
    {
        for pg in pages.values() {
            if let Some(thumb) = pg
                .get("imageinfo")
                .and_then(Value::as_array)
                .and_then(|arr| arr.first())
                .and_then(|ii| ii.get("thumburl"))
                .and_then(Value::as_str)
            {
                if thumb.starts_with("https://upload.wikimedia.org/") {
                    return Ok(thumb.to_owned());
                }
            }
        }
    }
    Err("dianji.scan.upstream")
}

pub async fn scan_image(
    data_root: &FilePath,
    file: String,
    page: i64,
    width: i64,
) -> Result<(Vec<u8>, &'static str), String> {
    let width = if width == 0 { 1280 } else { width };
    let (clean_file, valid_page, snapped_w) = tokio::task::spawn_blocking(move || {
        xuanyu_core::dianji::queries::validate_scan_request(&file, page, width)
    })
    .await
    .map_err(|_| "dianji.data.missing".to_owned())??;

    let digest = Sha256::digest(clean_file.as_bytes());
    let mut key = String::with_capacity(20);
    for byte in &digest[..10] {
        key.push_str(&format!("{byte:02x}"));
    }
    let cache_path = scan_cache_root(data_root).join(format!("{key}-{valid_page}-{snapped_w}.img"));
    if let Ok(bytes) = fs::read(&cache_path) {
        if let Some(mime) = detect_image_mime(&bytes) {
            return Ok((bytes, mime));
        }
        let _ = fs::remove_file(&cache_path);
    }

    let thumb_url = fetch_wikimedia_thumb_url(&clean_file, valid_page, snapped_w).await?;
    let bytes = throttled_get(&thumb_url).await?;
    let mime = detect_image_mime(&bytes).ok_or("dianji.scan.upstream")?;
    let tmp_path = cache_path.with_extension("part");
    if fs::write(&tmp_path, &bytes).is_ok() {
        let _ = fs::rename(&tmp_path, &cache_path);
    }
    Ok((bytes, mime))
}

async fn serve_scan(file: String, page: i64, width: i64) -> Response {
    let base = std::env::var_os("XUANYU_DATA_DIR")
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(crate::storage::default_data_dir);
    match scan_image(&base, file, page, width).await {
        Ok((bytes, mime)) => (
            StatusCode::OK,
            [
                (header::CONTENT_TYPE, mime),
                (header::CACHE_CONTROL, "max-age=31536000, immutable"),
            ],
            bytes,
        )
            .into_response(),
        Err(code) => Json(json!({ "err": code })).into_response(),
    }
}

pub(crate) async fn scan_get(
    query: Result<Query<HashMap<String, String>>, QueryRejection>,
) -> Response {
    let Ok(Query(map)) = query else {
        return (StatusCode::OK, Json(json!({ "err": "dianji.scan.bad_page" }))).into_response();
    };
    let file = map.get("file").cloned().unwrap_or_default();
    let page = map
        .get("page")
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(0);
    let width = map
        .get("w")
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(1280);
    serve_scan(file, page, width).await
}

pub(crate) async fn scan_post(
    query: Result<Query<HashMap<String, String>>, QueryRejection>,
    body: Result<Json<Value>, JsonRejection>,
) -> Response {
    let mut map = query.map(|Query(q)| q).unwrap_or_default();
    if let Ok(Json(Value::Object(obj))) = body {
        for (k, v) in obj {
            let text = match v {
                Value::String(s) => s,
                Value::Number(n) => n.to_string(),
                _ => continue,
            };
            map.insert(k, text);
        }
    }
    let file = map.get("file").cloned().unwrap_or_default();
    let page = map
        .get("page")
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(0);
    let width = map
        .get("w")
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(1280);
    serve_scan(file, page, width).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use tower::ServiceExt;

    #[tokio::test]
    async fn dianji_http_endpoints_return_catalog_and_reject_unregistered_scan() {
        let app = crate::app();
        let req = axum::http::Request::builder()
            .method("POST")
            .uri("/api/v1/dianji/catalog")
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from("{}"))
            .unwrap();
        let resp = app.clone().oneshot(req).await.unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let bytes = axum::body::to_bytes(resp.into_body(), 1024 * 1024).await.unwrap();
        let val: Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(val["totals"]["books"], 186);

        let scan_req = axum::http::Request::builder()
            .method("GET")
            .uri("/api/v1/dianji/scan?file=not-in-db.pdf&page=1&w=1280")
            .body(Body::empty())
            .unwrap();
        let scan_resp = app.oneshot(scan_req).await.unwrap();
        assert_eq!(scan_resp.status(), StatusCode::OK);
        let scan_bytes = axum::body::to_bytes(scan_resp.into_body(), 64 * 1024).await.unwrap();
        let scan_val: Value = serde_json::from_slice(&scan_bytes).unwrap();
        assert_eq!(scan_val["err"], "dianji.scan.unknown_file");
    }

    #[tokio::test]
    async fn dianji_http_search_supports_also_and_para_texts() {
        let app = crate::app();
        let req = axum::http::Request::builder()
            .method("POST")
            .uri("/api/v1/dianji/search")
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(
                r#"{"q":"羊刃","q_any":["陽刃"],"also":[["七杀","七殺"]],"texts":5,"limit":5}"#,
            ))
            .unwrap();
        let resp = app.oneshot(req).await.unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let bytes = axum::body::to_bytes(resp.into_body(), 2 * 1024 * 1024).await.unwrap();
        let val: Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(val["also"], json!([["七杀", "七殺"]]));
        assert!(val["paraTexts"].as_array().is_some_and(|arr| !arr.is_empty() && arr.len() <= 5));
        assert!(val["textsTruncated"].is_boolean());
    }

    #[tokio::test]
    async fn dianji_scan_shared_reader_uses_the_configured_cache() {
        let root = tempfile::tempdir().unwrap();
        let files = xuanyu_core::dianji::queries::allowed_scan_files().unwrap();
        let file = files.keys().min().unwrap();
        let digest = Sha256::digest(file.as_bytes());
        let key: String = digest[..10].iter().map(|byte| format!("{byte:02x}")).collect();
        let png = b"\x89PNG\r\n\x1a\n";
        let cache = scan_cache_root(root.path());
        fs::write(cache.join(format!("{key}-1-1280.img")), png).unwrap();
        let (data, mime) = scan_image(root.path(), file.clone(), 1, 1200).await.unwrap();
        assert_eq!(data, png);
        assert_eq!(mime, "image/png");
        assert_eq!(scan_image(root.path(), file.clone(), 1, 0).await.unwrap().0, png);
        assert_eq!(
            scan_image(root.path(), file.clone(), files[file] + 1, 1200).await.unwrap_err(),
            "dianji.scan.bad_page",
        );
    }

    #[tokio::test]
    async fn dianji_figure_routes_report_the_registry_and_enforce_write_origin() {
        let app = crate::app().layer(Extension(figures::LocalWrites(true)));
        let cases = [
            ("figures_status", "application/json", "{}", "total", json!(1222)),
            ("figure", "application/json", r#"{"book":"shuilong","img":"aabbccdd.png"}"#, "err", json!("dianji.figure.unknown")),
            ("figure_put?book=shuilong&img=aabbccdd.png", "application/octet-stream", "", "err", json!("dianji.figure.forbidden")),
            ("figures_remove", "application/json", "{}", "err", json!("dianji.figure.forbidden")),
        ];
        for (action, content_type, body, key, expected) in cases {
            let request = Request::builder()
                .method("POST")
                .uri(format!("/api/v1/dianji/{action}"))
                .header(header::CONTENT_TYPE, content_type)
                .header(header::ORIGIN, "https://example.test")
                .body(Body::from(body))
                .unwrap();
            let response = app.clone().oneshot(request).await.unwrap();
            assert_eq!(response.status(), StatusCode::OK, "{action}");
            let bytes = axum::body::to_bytes(response.into_body(), 4096).await.unwrap();
            let result: Value = serde_json::from_slice(&bytes).unwrap();
            assert_eq!(result[key], expected, "{action}");
        }
    }
}
