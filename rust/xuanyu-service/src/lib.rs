//! Local Rust service (axum): migrated techniques use the real Rust engines;
//! SQLite persists archives and profiles for the web client.
mod ai_material;
pub mod storage;
pub mod storage_api;
pub mod portless;
#[cfg(test)]
mod portless_tests;
#[cfg(test)]
mod xuanshi_http_tests;
#[cfg(test)]
mod reference_techniques_tests;
#[cfg(test)]
mod predictive_protocol_reference_tests;
#[cfg(test)]
mod pc_analysis_boundary_tests;
#[cfg(test)]
#[path = "../../xuanyu-contract/tests/support/western_v3161.rs"]
mod western_v3161;
pub mod version;
mod bazi_workbench;
mod model_transport;
mod archive_calculation;
mod reference_runtime;
mod reference_maven_version;
mod reference_system_clock;
mod dianji_api;
pub use dianji_api::scan_image as dianji_scan_image;
mod xuanshi_api;
mod request_body;
pub mod reference_techniques;
#[cfg(test)]
mod model_transport_tests;

use axum::{
    extract::{rejection::JsonRejection, DefaultBodyLimit, Extension, FromRequest, Request, State},
    http::{header, HeaderMap, HeaderValue, Method, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post, MethodRouter},
    Json, Router,
};
use serde_json::{json, Value};
use xuanyu_contract::calculation_endpoints::{predict_dice, predict_persianchart};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;
use tokio::sync::Semaphore;
use tower_http::{cors::AllowOrigin, cors::CorsLayer};

/// 生产级指标收集器。
pub struct ServiceMetrics {
    pub requests_total_2xx: AtomicU64,
    pub requests_total_4xx: AtomicU64,
    pub requests_total_5xx: AtomicU64,
    pub requests_active: AtomicU64,
    pub duration_ms_total: AtomicU64,
}

impl ServiceMetrics {
    pub const fn new() -> Self {
        Self {
            requests_total_2xx: AtomicU64::new(0),
            requests_total_4xx: AtomicU64::new(0),
            requests_total_5xx: AtomicU64::new(0),
            requests_active: AtomicU64::new(0),
            duration_ms_total: AtomicU64::new(0),
        }
    }
}

pub static METRICS: ServiceMetrics = ServiceMetrics::new();
pub static CALCULATION_SEMAPHORE: Semaphore = Semaphore::const_new(64);

/// 与 Spring `Limits.JSON_BYTES` 一致的请求体上限。
pub const MAX_BODY_BYTES: usize = 8 * 1024 * 1024;

/// Archive writes may carry an 8 MiB result plus settings/notes and JSON
/// envelope overhead, so they get a slightly larger extractor limit.
pub const MAX_ARCHIVE_BODY_BYTES: usize = 16 * 1024 * 1024;

/// 开发环境默认允许来源（等价于 CorsConfig 的开发期白名单）。
const DEFAULT_ORIGINS: &[&str] = &[
    "http://127.0.0.1:5173",
    "http://localhost:5173",
    "https://appassets.androidplatform.net",
    "https://xuanyu.local",
];

/// Shared state: the calculation routes keep working without storage, while
/// archive routes return an explicit `STORAGE_NOT_READY` instead of pretending
/// data was persisted.
#[derive(Clone, Default)]
pub struct AppState {
    pub storage: Option<storage::Storage>,
    model_transport: Option<(u16, std::sync::Arc<Semaphore>)>,
}

/// Bind and serve the local API (shared by the `xuanyu-service` and compat bins).
pub async fn serve(addr: &str) -> Result<(), String> {
    let fallback_enabled = parse_toggle_env("XUANYU_PORT_FALLBACK", true);
    let fallback_range = std::env::var("XUANYU_PORT_FALLBACK_RANGE")
        .ok()
        .and_then(|v| v.trim().parse::<u16>().ok())
        .map(|v| v.min(1000))
        .unwrap_or(20);
    let allow_ephemeral = parse_toggle_env("XUANYU_PORT_FALLBACK_EPHEMERAL", true);
    let (listener, preferred_port, actual_port) = bind_with_fallback(
        addr,
        fallback_enabled,
        fallback_range,
        allow_ephemeral,
    )
    .await?;
    let storage = storage::Storage::open_default()
        .await
        .map_err(|error| format!("open SQLite storage: {error}"))?;
    if !storage.integrity_ok().await {
        return Err("SQLite storage failed PRAGMA quick_check".into());
    }
    if let Some(path) = storage.path() {
        eprintln!("xuanyu-service SQLite: {}", path.display());
    }
    let local = listener.local_addr().map_err(|error| format!("local address: {error}"))?;
    let drifted = preferred_port > 0 && actual_port != preferred_port;
    if drifted {
        eprintln!(
            "WARN: preferred port {preferred_port} was occupied; xuanyu-service listening on http://{local}"
        );
    } else {
        eprintln!("xuanyu-service listening on http://{local}");
    }
    let _endpoint_guard = write_endpoint_manifest_if_configured(preferred_port, local);
    let model_transport = local.ip().is_loopback().then(|| (local.port(), std::sync::Arc::new(Semaphore::new(4))));
    let pattern_access = reference_techniques::PatternAccess::for_listener(local.ip().is_loopback());
    let mut app = app_with_state(AppState { storage: Some(storage), model_transport })
        .layer(Extension(pattern_access))
        .layer(Extension(dianji_api::figures::LocalWrites(local.ip().is_loopback())));
    if local.ip().is_loopback() {
        app = app.layer(Extension(reference_runtime::LaunchProbe::from_environment()));
    }
    let app = app_with_http_boundary(app, local);
    axum::serve(listener, app)
        .await
        .map_err(|error| format!("serve: {error}"))
}

fn parse_toggle_env(key: &str, default_value: bool) -> bool {
    match std::env::var(key) {
        Ok(raw) => match raw.trim().to_ascii_lowercase().as_str() {
            "" => default_value,
            "1" | "true" | "on" | "yes" => true,
            "0" | "false" | "off" | "no" => false,
            _ => default_value,
        },
        Err(_) => default_value,
    }
}

pub async fn bind_with_fallback(
    addr: &str,
    fallback_enabled: bool,
    fallback_range: u16,
    allow_ephemeral: bool,
) -> Result<(tokio::net::TcpListener, u16, u16), String> {
    let parsed: std::net::SocketAddr = addr
        .parse()
        .map_err(|error| format!("bind {addr}: {error}"))?;
    let preferred_port = parsed.port();
    let is_conflict = |kind: std::io::ErrorKind| {
        matches!(kind, std::io::ErrorKind::AddrInUse | std::io::ErrorKind::PermissionDenied)
    };
    match tokio::net::TcpListener::bind(parsed).await {
        Ok(listener) => {
            let actual = listener
                .local_addr()
                .map_err(|e| format!("local address: {e}"))?
                .port();
            Ok((listener, preferred_port, actual))
        }
        Err(err) if parsed.ip().is_loopback() && preferred_port > 0 && fallback_enabled && is_conflict(err.kind()) => {
            let mut last_err = err;
            let max_candidate = preferred_port.saturating_add(fallback_range);
            for candidate in preferred_port.saturating_add(1)..=max_candidate {
                let candidate_addr = std::net::SocketAddr::new(parsed.ip(), candidate);
                match tokio::net::TcpListener::bind(candidate_addr).await {
                    Ok(listener) => {
                        let actual = listener
                            .local_addr()
                            .map_err(|e| format!("local address: {e}"))?
                            .port();
                        return Ok((listener, preferred_port, actual));
                    }
                    Err(c_err) if is_conflict(c_err.kind()) => {
                        last_err = c_err;
                    }
                    Err(c_err) => return Err(format!("bind {candidate_addr}: {c_err}")),
                }
            }
            if allow_ephemeral {
                let zero_addr = std::net::SocketAddr::new(parsed.ip(), 0);
                if let Ok(listener) = tokio::net::TcpListener::bind(zero_addr).await {
                    let actual = listener
                        .local_addr()
                        .map_err(|e| format!("local address: {e}"))?
                        .port();
                    return Ok((listener, preferred_port, actual));
                }
            }
            Err(format!("bind {addr}: {last_err}"))
        }
        Err(err) => Err(format!("bind {addr}: {err}")),
    }
}

struct EndpointManifestGuard {
    path: std::path::PathBuf,
    instance_id: String,
    pid: u32,
}

impl Drop for EndpointManifestGuard {
    fn drop(&mut self) {
        let Ok(raw) = std::fs::read_to_string(&self.path) else {
            return;
        };
        let Ok(parsed) = serde_json::from_str::<Value>(&raw) else {
            return;
        };
        if parsed.get("instanceId").and_then(|v| v.as_str()) == Some(self.instance_id.as_str())
            && parsed.get("pid").and_then(|v| v.as_u64()) == Some(u64::from(self.pid))
        {
            let _ = std::fs::remove_file(&self.path);
        }
    }
}

fn write_endpoint_manifest_if_configured(
    preferred_port: u16,
    local: std::net::SocketAddr,
) -> Option<EndpointManifestGuard> {
    let raw_path = std::env::var("XUANYU_ENDPOINT_FILE").ok()?;
    let trimmed = raw_path.trim();
    if trimmed.is_empty() {
        return None;
    }
    let path = std::path::PathBuf::from(trimmed);
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            let _ = std::fs::create_dir_all(parent);
            storage::restrict_unix_dir_permissions(parent);
        }
    }
    let workspace = std::env::var("XUANYU_WORKSPACE")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or_else(|| std::env::current_dir().ok().map(|p| p.display().to_string()))
        .unwrap_or_default();
    let pid = std::process::id();
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let instance_id = format!("rust-{pid}-{nanos}");
    let host = if local.ip().is_ipv6() {
        format!("[{}]", local.ip())
    } else {
        local.ip().to_string()
    };
    let origin = format!("http://{host}:{}", local.port());
    let manifest = json!({
        "schema": 1,
        "service": "rust",
        "instanceId": instance_id,
        "pid": pid,
        "startedAt": format!("{nanos}"),
        "workspace": workspace,
        "bindAddress": local.ip().to_string(),
        "preferredPort": preferred_port,
        "port": local.port(),
        "origin": origin,
        "drifted": preferred_port > 0 && local.port() != preferred_port,
    });
    let body = serde_json::to_string_pretty(&manifest).ok()? + "\n";
    let tmp_name = format!(
        ".{}.{}.{}.tmp",
        path.file_name().and_then(|n| n.to_str()).unwrap_or("rust.json"),
        pid,
        nanos
    );
    let tmp_path = path.parent().unwrap_or_else(|| std::path::Path::new(".")).join(tmp_name);
    if std::fs::write(&tmp_path, body.as_bytes()).is_err() {
        let _ = std::fs::remove_file(&tmp_path);
        return None;
    }
    storage::restrict_unix_file_permissions(&tmp_path);
    if std::fs::rename(&tmp_path, &path).is_err() {
        let _ = std::fs::remove_file(&tmp_path);
        return None;
    }
    storage::restrict_unix_file_permissions(&path);
    Some(EndpointManifestGuard {
        path,
        instance_id,
        pid,
    })
}

pub fn app() -> Router {
    app_with_state(AppState::default())
}

pub fn app_with_storage(storage: storage::Storage) -> Router {
    app_with_state(AppState {
        storage: Some(storage),
        model_transport: None,
    })
}

#[derive(Clone)]
struct HttpBoundaryConfig {
    allowed_hosts: std::sync::Arc<std::collections::HashSet<String>>,
    allowed_origins: std::sync::Arc<std::collections::HashSet<String>>,
}

/// Wraps a router with global HTTP Host (anti-DNS-rebinding), Origin allowlist,
/// and cross-site Sec-Fetch-Site guards for network-exposed listeners.
/// In-process `PortlessLocalApi` bypasses TCP and does not mount this layer.
pub fn app_with_http_boundary(router: Router, listen_addr: std::net::SocketAddr) -> Router {
    let mut allowed_hosts = std::collections::HashSet::from([
        "127.0.0.1".to_string(),
        "localhost".to_string(),
        "::1".to_string(),
    ]);
    if !listen_addr.ip().is_loopback() {
        allowed_hosts.insert(listen_addr.ip().to_string().to_ascii_lowercase());
    }
    if let Ok(extra_hosts) = std::env::var("XUANYU_ALLOWED_HOSTS") {
        for raw in extra_hosts.split(',') {
            if let Some(norm) = normalize_request_host(raw) {
                allowed_hosts.insert(norm);
            }
        }
    }

    let raw_origins = std::env::var("XUANYU_CORS_ORIGINS")
        .unwrap_or_else(|_| DEFAULT_ORIGINS.join(","));
    let mut allowed_origins: std::collections::HashSet<String> = parse_origins(&raw_origins)
        .into_iter()
        .filter_map(|v| v.to_str().ok().map(ToString::to_string))
        .collect();
    let port = listen_addr.port();
    if port > 0 {
        allowed_origins.insert(format!("http://127.0.0.1:{port}"));
        allowed_origins.insert(format!("http://localhost:{port}"));
        allowed_origins.insert(format!("http://[::1]:{port}"));
    }

    let cfg = HttpBoundaryConfig {
        allowed_hosts: std::sync::Arc::new(allowed_hosts),
        allowed_origins: std::sync::Arc::new(allowed_origins),
    };
    router.layer(middleware::from_fn_with_state(cfg, http_boundary_middleware))
}

fn normalize_request_host(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty()
        || trimmed
            .bytes()
            .any(|b| b <= 0x20 || b == 0x7f || matches!(b, b'/' | b'\\' | b'@' | b'?' | b'#'))
    {
        return None;
    }
    let host_only = if let Some(rest) = trimmed.strip_prefix('[') {
        let (inside, after) = rest.split_once(']')?;
        if !after.is_empty() {
            let port_str = after.strip_prefix(':')?;
            if port_str.is_empty() || !port_str.bytes().all(|b| b.is_ascii_digit()) {
                return None;
            }
        }
        inside
    } else if let Some((h, port_str)) = trimmed.rsplit_once(':') {
        if h.contains(':') {
            trimmed
        } else {
            if port_str.is_empty() || !port_str.bytes().all(|b| b.is_ascii_digit()) {
                return None;
            }
            h
        }
    } else {
        trimmed
    };
    let normalized = host_only.trim_end_matches('.').to_ascii_lowercase();
    if normalized.is_empty() {
        None
    } else {
        Some(normalized)
    }
}

fn boundary_forbidden(code: &'static str, message: &'static str) -> Response {
    (
        StatusCode::FORBIDDEN,
        [
            (header::CACHE_CONTROL, "no-store"),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        ],
        Json(json!({"code": code, "message": message})),
    )
        .into_response()
}

async fn http_boundary_middleware(
    State(cfg): State<HttpBoundaryConfig>,
    req: Request,
    next: Next,
) -> Response {
    // 1. Strict Host header allowlist (blocks DNS rebinding attacks against loopback).
    let mut host_iter = req.headers().get_all(header::HOST).iter();
    let Some(host_val) = host_iter.next() else {
        return boundary_forbidden("HOST_FORBIDDEN", "缺少受信任的主机头");
    };
    if host_iter.next().is_some() {
        return boundary_forbidden("HOST_FORBIDDEN", "不允许重复的主机头");
    }
    let Ok(host_str) = host_val.to_str() else {
        return boundary_forbidden("HOST_FORBIDDEN", "主机头格式无效");
    };
    let Some(norm_host) = normalize_request_host(host_str) else {
        return boundary_forbidden("HOST_FORBIDDEN", "主机头格式无效");
    };
    if !cfg.allowed_hosts.contains(&norm_host) {
        return boundary_forbidden("HOST_FORBIDDEN", "拒绝未授权的主机访问本机服务");
    }

    // 2. Strict Origin allowlist (blocks cross-origin browser requests before handlers run).
    let mut origin_iter = req.headers().get_all(header::ORIGIN).iter();
    let mut has_trusted_origin = false;
    if let Some(origin_val) = origin_iter.next() {
        if origin_iter.next().is_some() {
            return boundary_forbidden("ORIGIN_FORBIDDEN", "不允许重复的来源头");
        }
        let Ok(origin_str) = origin_val.to_str() else {
            return boundary_forbidden("ORIGIN_FORBIDDEN", "来源头格式无效");
        };
        let origin_trimmed = origin_str.trim();
        if !cfg.allowed_origins.contains(origin_trimmed) {
            return boundary_forbidden("ORIGIN_FORBIDDEN", "拒绝来自未授权页面的跨源请求");
        }
        has_trusted_origin = true;
    }

    // 3. Block cross-site navigations / simple forms that omit a trusted Origin.
    if let Some(fetch_site) = req
        .headers()
        .get("sec-fetch-site")
        .and_then(|v| v.to_str().ok())
    {
        if fetch_site.trim().eq_ignore_ascii_case("cross-site") && !has_trusted_origin {
            return boundary_forbidden("CROSS_SITE_FORBIDDEN", "拒绝跨站访问本机服务");
        }
    }

    next.run(req).await
}

fn app_with_state(state: AppState) -> Router {
    Router::new()
        .merge(reference_techniques::router())
        .merge(reference_runtime::router())
        .route("/api/v1/health", get(storage_api::health))
        .route("/api/v1/health/live", get(storage_api::live))
        .route("/health/live", get(storage_api::live))
        .route("/api/v1/health/ready", get(storage_api::ready))
        .route("/health/ready", get(storage_api::ready))
        .route("/api/v1/metrics", get(metrics_handler))
        .route("/metrics", get(metrics_handler))
        // 技法目录与前端单一真值源一致（web/src/components/moduleForm/
        // completeModuleDirectory.ts），构建期生成，运行时零 Node/Java/Python。
        .route("/api/v1/modules", get(modules))
        .route("/api/v1/version", get(version))
        .route("/api/v1/model-transport", get(model_transport::capability).post(model_transport::send)
            .layer(DefaultBodyLimit::max(model_transport::MAX_REQUEST_BYTES)))
        .route("/api/v1/charts/calculate", calculation_route(calculate))
        .route(
            "/api/v1/charts/calculate/bazi",
            post(bazi_workbench::handler).layer(middleware::from_fn(reference_techniques::admit)),
        )
        .route("/api/v1/calculate", calculation_route(|body| calculate_v1_with_clock(body, None)))
        // 数算六派 + bazi/flow-gods：与桌面 `chart_rpc` 同一分派、同一信封。
        .route("/api/v1/chart-rpc", calculation_route(xuanyu_contract::calculation_endpoints::chart_rpc))
        .route("/api/v1/xuanshi/{action}", post(xuanshi_api::query).layer(DefaultBodyLimit::max(64 * 1024)).layer(middleware::from_fn(xuanshi_api::admit)))
        .route("/api/v1/dianji/scan", get(dianji_api::scan_get).post(dianji_api::scan_post).layer(DefaultBodyLimit::max(16 * 1024)))
        .route("/api/v1/dianji/figures_status", post(dianji_api::figures::status))
        .route("/api/v1/dianji/figure", post(dianji_api::figures::get).layer(DefaultBodyLimit::max(16 * 1024)))
        .route("/api/v1/dianji/figure_put", post(dianji_api::figures::put))
        .route("/api/v1/dianji/figures_remove", post(dianji_api::figures::remove))
        .route("/api/v1/dianji/{action}", post(dianji_api::query).layer(DefaultBodyLimit::max(64 * 1024)).layer(middleware::from_fn(dianji_api::admit)))
        .route("/api/v1/pc/operations", post(pc_operations_handler))
        .route("/api/v1/predict/native", post(predict_native_handler).layer(middleware::from_fn(reference_techniques::admit)))
        // Original `/predict/dice`: real natal + `getDiceChart` relocation chart.
        .route("/api/v1/predict/dice", calculation_route(predict_dice))
        .route(
            "/api/v1/fengshui/three-original-native",
            calculation_route(fengshui_three_native),
        )
        .route(
            "/api/v1/predict/persianchart",
            calculation_route(predict_persianchart),
        )
        .route("/predict/persianchart", calculation_route(predict_persianchart))
        .route("/liureng/runyear", post(liureng_runyear_handler).layer(middleware::from_fn(reference_techniques::admit)))
        .route("/qizheng/moira", post(qizheng_moira_handler).layer(middleware::from_fn(reference_techniques::admit)))
        // SQLite-backed archive/profile API (M3). Reads and writes are local;
        // import bodies stream up to 50 MiB through the raw-body reader below.
        .route(
            "/api/v1/archives",
            get(storage_api::list_archives)
                .post(storage_api::create_archive)
                .layer(DefaultBodyLimit::max(MAX_ARCHIVE_BODY_BYTES)),
        )
        .route(
            "/api/v1/archives/trash",
            get(storage_api::trash_archives).delete(storage_api::empty_trash),
        )
        .route("/api/v1/archives/import", post(storage_api::import_archives))
        .route(
            "/api/v1/archives/{id}/calculate",
            post(archive_calculation::calculate).layer(middleware::from_fn(reference_techniques::admit)),
        )
        .route(
            "/api/v1/archives/{id}",
            get(storage_api::get_archive)
                .patch(storage_api::update_archive)
                .delete(storage_api::delete_archive)
                .layer(DefaultBodyLimit::max(MAX_ARCHIVE_BODY_BYTES)),
        )
        .route(
            "/api/v1/archives/{id}/restore",
            post(storage_api::restore_archive),
        )
        .route(
            "/api/v1/archives/{id}/versions",
            get(storage_api::archive_versions),
        )
        .route(
            "/api/v1/archives/{id}/versions/{version_id}/rollback",
            post(storage_api::rollback_archive),
        )
        .route("/api/v1/backups/export", get(storage_api::export_backup))
        .route("/api/v1/backups/import", post(storage_api::import_backup))
        .route(
            "/api/v1/profiles",
            get(storage_api::list_profiles).put(storage_api::replace_profiles),
        )
        .route(
            "/api/v1/profiles/compare-and-swap",
            post(storage_api::replace_profiles_if_unchanged),
        )
        .route("/api/v1/tags", get(storage_api::list_tags))
        .fallback(not_found)
        .with_state(state)
        .layer(Extension(reference_techniques::new_worker_pool()))
        .layer(DefaultBodyLimit::max(MAX_BODY_BYTES))
        .layer(cors_layer())
        .layer(middleware::from_fn(observability_middleware))
        .layer(middleware::from_fn(version_headers))
}

/// Prometheus 格式指标端点。
async fn metrics_handler() -> (StatusCode, [(header::HeaderName, &'static str); 1], String) {
    let r2 = METRICS.requests_total_2xx.load(Ordering::Relaxed);
    let r4 = METRICS.requests_total_4xx.load(Ordering::Relaxed);
    let r5 = METRICS.requests_total_5xx.load(Ordering::Relaxed);
    let active = METRICS.requests_active.load(Ordering::Relaxed);
    let duration = METRICS.duration_ms_total.load(Ordering::Relaxed);
    let body = format!(
        "# HELP xuanyu_requests_total Total number of HTTP requests processed\n\
# TYPE xuanyu_requests_total counter\n\
xuanyu_requests_total{{status=\"2xx\"}} {}\n\
xuanyu_requests_total{{status=\"4xx\"}} {}\n\
xuanyu_requests_total{{status=\"5xx\"}} {}\n\
# HELP xuanyu_requests_active Current active HTTP requests\n\
# TYPE xuanyu_requests_active gauge\n\
xuanyu_requests_active {}\n\
# HELP xuanyu_request_duration_ms_total Total duration of HTTP requests in milliseconds\n\
# TYPE xuanyu_request_duration_ms_total counter\n\
xuanyu_request_duration_ms_total {}\n",
        r2, r4, r5, active, duration
    );
    (StatusCode::OK, [(header::CONTENT_TYPE, "text/plain; version=0.0.4; charset=utf-8")], body)
}

struct ActiveRequest;

impl ActiveRequest {
    fn enter() -> Self {
        METRICS.requests_active.fetch_add(1, Ordering::Relaxed);
        Self
    }
}

impl Drop for ActiveRequest {
    fn drop(&mut self) {
        METRICS.requests_active.fetch_sub(1, Ordering::Relaxed);
    }
}

/// 全局可观测性中间件：追踪 ID、耗时计时与 Prometheus 计数。
async fn observability_middleware(req: Request, next: Next) -> Response {
    let start = std::time::Instant::now();
    let _active = ActiveRequest::enter();

    let req_id = req
        .headers()
        .get("x-request-id")
        .and_then(|h| h.to_str().ok())
        .map(ToString::to_string)
        .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());

    let mut response = next.run(req).await;

    let elapsed = start.elapsed().as_millis() as u64;
    METRICS.duration_ms_total.fetch_add(elapsed, Ordering::Relaxed);

    let status = response.status().as_u16();
    if (200..300).contains(&status) {
        METRICS.requests_total_2xx.fetch_add(1, Ordering::Relaxed);
    } else if (400..500).contains(&status) {
        METRICS.requests_total_4xx.fetch_add(1, Ordering::Relaxed);
    } else if status >= 500 {
        METRICS.requests_total_5xx.fetch_add(1, Ordering::Relaxed);
    }

    let headers = response.headers_mut();
    if let Ok(val) = HeaderValue::from_str(&req_id) {
        headers.insert(header::HeaderName::from_static("x-request-id"), val);
    }
    if let Ok(val) = HeaderValue::from_str(&elapsed.to_string()) {
        headers.insert(header::HeaderName::from_static("x-response-time-ms"), val);
    }

    response
}

/// Identity headers on every response (including errors). Bodies stay untouched,
/// so the legacy golden envelope keeps byte-for-byte parity.
async fn version_headers(req: Request, next: Next) -> Response {
    let mut response = next.run(req).await;
    let headers = response.headers_mut();
    headers.insert(
        version::HEADER_API_VERSION,
        HeaderValue::from_static(version::API_VERSION),
    );
    headers.insert(
        version::HEADER_CONTRACT_VERSION,
        HeaderValue::from_static(version::CONTRACT_VERSION_STR),
    );
    if let Ok(value) = HeaderValue::from_str(version::ENGINE_VERSION) {
        headers.insert(version::HEADER_ENGINE_VERSION, value);
    }
    response
}

fn cors_layer() -> CorsLayer {
    let raw = std::env::var("XUANYU_CORS_ORIGINS")
        .unwrap_or_else(|_| DEFAULT_ORIGINS.join(","));
    CorsLayer::new()
        .allow_origin(AllowOrigin::list(parse_origins(&raw)))
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([header::AUTHORIZATION, header::CONTENT_TYPE, header::HeaderName::from_static("x-xuanyu-model-transport")])
        .expose_headers([
            header::HeaderName::from_static(version::HEADER_API_VERSION),
            header::HeaderName::from_static(version::HEADER_CONTRACT_VERSION),
            header::HeaderName::from_static(version::HEADER_ENGINE_VERSION),
            header::HeaderName::from_static("x-request-id"),
            header::HeaderName::from_static("x-response-time-ms"),
            header::HeaderName::from_static("x-xuanyu-transport-not-sent"),
        ])
        .max_age(Duration::from_secs(600))
    // 不带 allow_credentials（镜像 CorsConfig.setAllowCredentials(false)）。
}

/// 与 CorsConfig 同源校验：显式 http/https 来源；永不允许 `*` 或 `null`。
/// 非法条目直接 panic（对齐 Spring 的 IllegalStateException 启动即失败语义）。
fn parse_origins(raw: &str) -> Vec<HeaderValue> {
    raw.split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .filter(|s| !s.contains('*') && *s != "null")
        .map(|origin| {
            let valid = parse_origin(origin);
            assert!(
                valid,
                "CORS origins must be explicit HTTP(S) origins: {origin}"
            );
            HeaderValue::from_str(origin).expect("origin must be a valid header value")
        })
        .collect()
}

fn parse_origin(origin: &str) -> bool {
    let uri = match origin.parse::<axum::http::Uri>() {
        Ok(u) => u,
        Err(_) => return false,
    };
    let scheme_ok = matches!(uri.scheme_str(), Some("http") | Some("https"));
    scheme_ok
        && uri.host().is_some()
        && uri.authority().is_some_and(|a| !a.as_str().contains('@'))
        && uri.query().is_none()
        && matches!(uri.path(), "" | "/")
}

async fn version() -> Json<Value> {
    Json(version::version_json())
}

async fn modules() -> impl IntoResponse {
    (
        [(header::CONTENT_TYPE, "application/json")],
        include_str!("../data/modules.json").trim(),
    )
}

async fn not_found() -> impl IntoResponse {
    (StatusCode::NOT_FOUND, Json(json!({"code":"NOT_FOUND"})))
}

/// Admit before buffering JSON. The normal extractor retains the 8 MiB limit
/// and the same error envelopes for malformed, unsupported and oversized input.
fn calculation_route(calculate: fn(&Value) -> (u16, Value)) -> MethodRouter<AppState> {
    post(move |request: Request| async move {
        let Ok(permit) = CALCULATION_SEMAPHORE.try_acquire() else {
            return (
                StatusCode::TOO_MANY_REQUESTS,
                Json(json!({"code":"ENGINE_BUSY","message":"计算繁忙，请稍后重试"})),
            ).into_response();
        };
        let read = Json::<Value>::from_request(request, &());
        let body = match tokio::time::timeout(Duration::from_secs(15), read).await {
            Ok(Ok(Json(body))) => body,
            Ok(Err(error)) => return json_rejection_response(error),
            Err(_) => return (
                StatusCode::REQUEST_TIMEOUT,
                Json(json!({"code":"REQUEST_TIMEOUT","message":"请求内容读取超时"})),
            ).into_response(),
        };
        run_calculation(permit, body, calculate).await
    })
}

async fn run_calculation(
    permit: tokio::sync::SemaphorePermit<'static>,
    body: Value,
    calculate: impl FnOnce(&Value) -> (u16, Value) + Send + 'static,
) -> Response {
    tokio::task::spawn_blocking(move || {
        // A disconnected request must not free the slot while native work is running.
        let _permit = permit;
        let (status, body) = calculate(&body);
        (
            StatusCode::from_u16(status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR),
            Json(body),
        ).into_response()
    })
    .await
    .unwrap_or_else(|_| (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({"code":"ENGINE_ERROR","message":"计算任务失败"})),
    ).into_response())
}

/// M2 新信封：`POST /api/v1/calculate`。
pub fn calculate_v1(body: &Value, today: (i64, i64, i64)) -> (u16, Value) {
    calculate_v1_with_clock(body, Some(today))
}

fn calculate_v1_with_clock(body: &Value, today: Option<(i64, i64, i64)>) -> (u16, Value) {
    xuanyu_contract::calculate_v1::calculate(body, today, xuanyu_contract::calculate_v1::Host {
        engine_version: version::ENGINE_VERSION,
        catalog_version: &catalog_version(),
        request_id: &|| uuid::Uuid::new_v4().to_string(),
        now: &now_rfc3339,
    })
}

async fn pc_operations_handler(
    Extension(workers): Extension<std::sync::Arc<xuanyu_ephe::ReferenceWorkerPool>>,
    body: Result<Json<Value>, JsonRejection>,
) -> Response {
    let Json(body) = match body {
        Ok(json) => json,
        Err(rejection) => return json_rejection_response(rejection),
    };
    let permit = match CALCULATION_SEMAPHORE.acquire().await {
        Ok(permit) => permit,
        Err(_) => return (StatusCode::SERVICE_UNAVAILABLE, Json(json!({"code":"ENGINE_BUSY"}))).into_response(),
    };
    run_calculation(permit, body, move |body| workers.controller(|| pc_operations(body))).await
}

fn pc_operations(request: &Value) -> (u16, Value) {
    xuanyu_contract::calculation_endpoints::pc_operations(request, &now_rfc3339())
}

async fn predict_native_handler(
    State(state): State<AppState>,
    Extension(permit): Extension<reference_techniques::Admission>,
    access: Option<Extension<reference_techniques::PatternAccess>>,
    headers: HeaderMap,
    body: Result<Json<Value>, JsonRejection>,
) -> Response {
    let Json(mut body) = match body {
        Ok(json) => json,
        Err(rejection) => return json_rejection_response(rejection),
    };
    let endpoint = body.get("endpoint").and_then(Value::as_str)
        .and_then(xuanyu_contract::reference_techniques::canonical);
    if let (Some(endpoint), Some(params)) = (endpoint, body.get_mut("params")) {
        reference_techniques::add_clock_from_headers(endpoint, params, &headers);
    }
    let pattern_storage = reference_techniques::pattern_chart_storage(&state, access.as_deref(), endpoint);
    let result = match permit.run_endpoint(endpoint, move || predict_native(&body)).await {
        Ok(result) => result,
        Err(_) => (500, json!({"code":"ENGINE_ERROR","message":"计算任务未能完成"})),
    };
    reference_techniques::calculation_response(result, pattern_storage).await
}

fn predict_native(request: &Value) -> (u16, Value) {
    xuanyu_contract::predictive_rpc::calculate(
        request,
        xuanyu_contract::local_today_pub,
        || chrono::Utc::now().naive_utc(),
    )
}

#[cfg(test)]
fn predict_native_method(method: &str, params: &Value) -> Result<Value, String> {
    xuanyu_contract::western_calculation_endpoints::predict_method(method, params, xuanyu_contract::local_today_pub)
}

fn fengshui_three_native(request: &Value) -> (u16, Value) {
    match xuanyu_western::fengshui_three_native::compute(request) {
        Ok(result) => (
            200,
            json!({
                "ResultCode": 0,
                "Result": result,
                "completeFengshuiModuleAvailable": false,
            }),
        ),
        Err(message) => (400, json!({"code":"INVALID_INPUT","message":message})),
    }
}

pub fn predict_pd(body: &Value) -> (u16, Value) {
    xuanyu_contract::calculation_endpoints::predict_pd(body)
}

async fn liureng_runyear_handler(Extension(permit): Extension<reference_techniques::Admission>, body: Result<Json<Value>, JsonRejection>) -> Response {
    let Json(body) = match body {
        Ok(json) => json,
        Err(rejection) => return json_rejection_response(rejection),
    };
    reference_techniques::compute("liureng/runyear".to_owned(), body, permit, None).await
}

async fn qizheng_moira_handler(Extension(permit): Extension<reference_techniques::Admission>, body: Result<Json<Value>, JsonRejection>) -> Response {
    let Json(body) = match body {
        Ok(json) => json,
        Err(rejection) => return json_rejection_response(rejection),
    };
    reference_techniques::compute("qizheng/moira".to_owned(), body, permit, None).await
}

pub(crate) fn json_rejection_response(rejection: JsonRejection) -> Response {
    let status = rejection.status();
    let body = match status.as_u16() {
        413 => json!({"code":"PAYLOAD_TOO_LARGE"}),
        415 => json!({"code":"UNSUPPORTED_MEDIA_TYPE","message":"请求格式不支持"}),
        _ => json!({"code":"INVALID_INPUT","message":"请求参数不正确"}),
    };
    (status, Json(body)).into_response()
}

/// `/modules` 静态目录内容哈希，取前 16 位十六进制。
pub fn catalog_version() -> String {
    use sha2::{Digest, Sha256};
    use std::sync::OnceLock;
    static VERSION: OnceLock<String> = OnceLock::new();
    VERSION
        .get_or_init(|| {
            let digest = Sha256::digest(include_bytes!("../data/modules.json"));
            digest.iter().take(8).map(|byte| format!("{byte:02x}")).collect()
        })
        .clone()
}

/// 外壳时间戳：RFC3339（与桌面壳 `web/src-tauri/src/lib.rs:521` 同口径）。
/// 不能返回空串 —— 前端 `web/src/archive/types.ts:128` `assertTimestamp` 用
/// `Date.parse()` 校验，空串会让整张盘在渲染前直接抛
/// `chart.calculatedAt must be a valid timestamp`。
fn now_rfc3339() -> String {
    chrono::Utc::now().to_rfc3339()
}

/// `/api/v1/charts/calculate` 的纯函数主体：Spring CoreAdapter 契约。
/// 校验 = ModuleInput（400 `INVALID_INPUT`）；`result` = xuanyu-engine 契约层载荷；
/// 外壳 = {kind,name,params（请求原样）,coreVersion,result,calculatedAt}。
pub fn calculate(body: &serde_json::Value) -> (u16, serde_json::Value) {
    calculate_with_clock(body, None)
}

/// 注入「今日」的入口（金标回放用 generatedAt +08:00 日期）。
pub fn calculate_at(body: &serde_json::Value, today: (i64, i64, i64)) -> (u16, serde_json::Value) {
    calculate_with_clock(body, Some(today))
}

fn calculate_with_clock(body: &serde_json::Value, today: Option<(i64, i64, i64)>) -> (u16, serde_json::Value) {
    use xuanyu_contract as contract;
    use xuanyu_contract::ContractError;
    let validated = match contract::validate(body) {
        Ok(v) => v,
        Err(ContractError::InvalidInput) => {
            return (400, json!({"code":"INVALID_INPUT","message":"请求参数不正确"}));
        }
        Err(ContractError::Engine(e)) => {
            return (500, json!({"code":"ENGINE_ERROR","message":e}));
        }
    };
    let kind = validated.module.kind;
    // 契约门：BFF 只放行「契约层已逐字段验收通过」的 kind（`has_legacy`）。
    // 曾经额外放行 `is_native_chart_kind`（Tauri 引擎路由），但那会让未迁移的 kind
    // （如 astrology/synastry/composite 在 chart_obj 未完成期）以**原生引擎形状**返回 200，
    // 与旧 BFF 契约不同形 —— 违反「未实现显式 501」。故这里只认契约层。
    if !xuanyu_contract::has_legacy(kind) {
        return (
            501,
            json!({"code":"NOT_MIGRATED","message":"技法迁移中：Rust 引擎尚未实现该模块（不回落 Java/Python）"}),
        );
    }
    let computed = match today { Some(today) => contract::calculate_legacy_at(&validated, today), None => contract::calculate_legacy(&validated) };
    match computed {
        Ok(result) => (
            200,
            json!({
                "kind": body.get("kind").cloned().unwrap_or(Value::Null),
                "name": body.get("name").cloned().unwrap_or(Value::Null),
                "params": validated.params,
                "coreVersion": "rust-engine",
                "result": result,
                "calculatedAt": now_rfc3339(),
            }),
        ),
        Err(ContractError::InvalidInput) => {
            (400, json!({"code":"INVALID_INPUT","message":"请求参数不正确"}))
        }
        Err(ContractError::Engine(e)) => (500, json!({"code":"ENGINE_ERROR","message":e})),
    }
}

#[cfg(test)]
mod directed_figures_v3132_routing_tests;
#[cfg(test)]
mod xianqin_v3132_routing_tests;

#[cfg(test)]
mod guolao_pc_v3132_tests;

#[cfg(test)]
mod tests {
    #[test]
    fn profection_solar_return_boundary_matches_v313_oracle() {
        // Installed v3.13, including times between the mean anniversary and
        // the actual return, plus non-default sidereal modes and retrograde nodes.
        let cases: serde_json::Value = serde_json::from_str(include_str!(
            "../test-data/profection-boundary-v313.json"
        )).unwrap();
        let mut failures = Vec::new();
        for case in cases.as_array().unwrap() {
            let (status, body) = super::predict_native(&serde_json::json!({
                "endpoint":"astro_predictive_native", "method":"profection",
                "params":case["params"],
            }));
            assert_eq!(status, 200, "{}: {body}", case["label"]);
            let objects = body["Result"]["chart"]["objects"].as_array().unwrap();
            for expected in case["objects"].as_array().unwrap() {
                let actual = objects.iter().find(|obj| obj["id"] == expected["id"]).unwrap();
                let actual_lon = actual["lon"].as_f64().unwrap();
                let expected_lon = expected["lon"].as_f64().unwrap();
                if (actual_lon - expected_lon).abs() > 1e-8 {
                    failures.push(format!("{} {}: expected {expected_lon}, got {actual_lon}",
                        case["label"], expected["id"]));
                }
            }
        }
        assert!(failures.is_empty(), "{}", failures.join("\n"));
    }

    #[test]
    fn pd_poles_routes_real_original_metadata_through_predict_native() {
        let (status,body)=super::predict_native(&serde_json::json!({
            "endpoint":"astro_predictive_native","method":"pd_poles",
            "params":{"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
                "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":0,
                "pdProjection":"regiomontanus","pdtype":1}
        }));
        assert_eq!(status,200,"{body}");
        assert_eq!(body["ResultCode"],0);
        assert_eq!(body["Result"]["projection"],"regiomontanus");
        assert_eq!(body["Result"]["poles"]["Sun"],0.6442);
        assert_eq!(body["Result"]["poles"]["Asc"],30.0);
    }
    #[test]
    fn solar_lunar_native_uses_independent_return_location() {
        let params=serde_json::json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
            "latitude":30,"longitude":120,"hsys":1,"zodiacal":0,"returnType":"solar",
            "targetDate":"2026/01/01","targetTime":"12:00:00","returnZone":"-05:00",
            "returnLat":"40n43","returnLon":"74w00"});
        let result=super::predict_native_method("solar_lunar_return",&params).unwrap();
        assert_eq!(result["pos"]["lat"],40.0+43.0/60.0);
        assert_eq!(result["pos"]["lon"],-74.0);
        assert_eq!(result["dirParams"]["zone"],"-05:00");
        assert!(result["dirChart"]["chart"]["objects"].as_array().is_some_and(|xs|!xs.is_empty()));
    }
    use super::*;
    use axum::body::Body;
    use axum::http::Request;
    use tower::ServiceExt;

    /// `/modules` 必须是前端可消费的完整目录（kind/label/group/optionFields）。
    #[test]
    fn module_directory_is_valid_and_nonempty() {
        let value: serde_json::Value =
            serde_json::from_str(include_str!("../data/modules.json")).expect("module catalog json");
        let modules = value.as_array().expect("module catalog array");
        assert!(modules.len() >= 3, "at least base modules");
        for module in modules {
            for key in ["kind", "label", "group"] {
                assert!(
                    module
                        .get(key)
                        .and_then(|v| v.as_str())
                        .is_some_and(|s| !s.is_empty()),
                    "module missing {key}: {module:?}"
                );
            }
            assert!(
                module.get("optionFields").is_some_and(|v| v.is_array()),
                "module optionFields must be an array: {module:?}"
            );
        }
    }

    fn calc_body(kind: &str) -> Value {
        json!({
            "kind": kind, "name": "t",
            "params": {"date":"1990-01-01","time":"12:00:00","zone":"+08:00",
                "latitude":30.0,"longitude":120.0,"gender":"male","hsys":0,"zodiacal":0}
        })
    }

    /// 未知 kind → 400 INVALID_INPUT（39 个契约 kind 已全部迁移）。
    #[test]
    fn unknown_kind_returns_400() {
        let (status, body) = calculate(&calc_body("not-a-kind"));
        assert_eq!(status, 400);
        assert_eq!(body["code"], "INVALID_INPUT");
    }

    #[test]
    fn taiyi_is_routed_and_computes() {
        let (status, body) = calculate(&calc_body("taiyi"));
        assert_eq!(status, 200, "{}", body);
        assert_eq!(body["kind"], "taiyi");
    }

    /// 回归：1990-05-18 癸未日不在鹤神表内；原版返回 鶴神=null，不得 500。
    #[test]
    fn qimen_guiwei_day_returns_200_null_crane() {
        let (status, body) = calculate(&json!({
            "kind":"qimen","name":"t",
            "params":{"date":"1990-05-18","time":"16:30:25","zone":"+08:00",
                "latitude":39.9,"longitude":116.4,"gender":"male","hsys":0,"zodiacal":0,
                "options":{"qimenMode":"hour","qijuMethod":"zhirun","school":"转盘"}}
        }));
        assert_eq!(status, 200, "{}", body);
        assert_eq!(
            body["result"]["allRaw"]["金函玉鏡(日家奇門)"]["鶴神"],
            Value::Null
        );
        assert_eq!(body["result"]["engine"], "kinqimen");
    }

    /// Spring 校验：params 缺字段/未知 kind/越界值 → 400 INVALID_INPUT（不再 501）。
    #[test]
    fn invalid_requests_return_400_invalid_input() {
        let bad_kind = json!({"kind":"bogus","name":"t","params":{"date":"1990-01-01",
            "time":"12:00:00","zone":"+08:00","latitude":1.0,"longitude":1.0,"gender":"male"}});
        let (s, b) = calculate(&bad_kind);
        assert_eq!(s, 400);
        assert_eq!(b["code"], "INVALID_INPUT");
        let missing = json!({"kind":"qimen","name":"t","params":{"date":"1990-01-01"}});
        let (s, _) = calculate(&missing);
        assert_eq!(s, 400);
    }

    async fn body_string(resp: Response) -> String {
        let bytes = axum::body::to_bytes(resp.into_body(), MAX_BODY_BYTES + 1024)
            .await
            .expect("read body");
        String::from_utf8(bytes.to_vec()).expect("utf8")
    }

    #[tokio::test]
    async fn unknown_path_returns_404_json() {
        let resp = app()
            .oneshot(
                Request::builder()
                    .uri("/nope")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::NOT_FOUND);
        assert!(body_string(resp).await.contains("NOT_FOUND"));
    }

    #[tokio::test]
    async fn invalid_json_returns_400() {
        let resp = app()
            .oneshot(
                Request::builder()
                    .method(Method::POST)
                    .uri("/api/v1/charts/calculate")
                    .header(header::CONTENT_TYPE, "application/json")
                    .body(Body::from("{not-json"))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
        assert!(body_string(resp).await.contains("INVALID_INPUT"));
    }

    #[tokio::test]
    async fn oversized_body_returns_413() {
        let resp = app()
            .oneshot(
                Request::builder()
                    .method(Method::POST)
                    .uri("/api/v1/charts/calculate")
                    .header(header::CONTENT_TYPE, "application/json")
                    .body(Body::from(vec![b' '; MAX_BODY_BYTES + 1]))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::PAYLOAD_TOO_LARGE);
    }

    #[tokio::test]
    async fn large_valid_body_within_limit_is_read_fully() {
        // 远大于旧版 64KB 单次读的合法 JSON 必须完整读取：成员间填充 256KB
        // JSON 空白 —— 若 body 被截断则语法错误（400），读全才进入业务计算。
        let padding = " ".repeat(256 * 1024);
        let body = format!(
            "{{\"kind\":\"qizhengkin\",{padding}\"name\":\"t\",\"params\":{{\"date\":\"1990-01-01\",\"time\":\"12:00:00\",\"zone\":\"+08:00\",\"latitude\":1.0,\"longitude\":1.0,\"gender\":\"male\"}}}}"
        );
        let resp = app()
            .oneshot(
                Request::builder()
                    .method(Method::POST)
                    .uri("/api/v1/charts/calculate")
                    .header(header::CONTENT_TYPE, "application/json")
                    .body(Body::from(body))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn cors_preflight_echoes_allowlisted_origin() {
        let resp = app()
            .oneshot(
                Request::builder()
                    .method(Method::OPTIONS)
                    .uri("/api/v1/charts/calculate")
                    .header(header::ORIGIN, "http://127.0.0.1:5173")
                    .header(header::ACCESS_CONTROL_REQUEST_METHOD, "POST")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(
            resp.headers().get(header::ACCESS_CONTROL_ALLOW_ORIGIN),
            Some(&HeaderValue::from_static("http://127.0.0.1:5173"))
        );
    }

    #[tokio::test]
    async fn cors_preflight_rejects_unknown_origin() {
        let resp = app()
            .oneshot(
                Request::builder()
                    .method(Method::OPTIONS)
                    .uri("/api/v1/charts/calculate")
                    .header(header::ORIGIN, "http://evil.example")
                    .header(header::ACCESS_CONTROL_REQUEST_METHOD, "POST")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert!(
            resp.headers()
                .get(header::ACCESS_CONTROL_ALLOW_ORIGIN)
                .is_none()
        );
    }

    #[tokio::test]
    async fn version_endpoint_reports_build_identity() {
        let resp = app()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/version")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let body = body_string(resp).await;
        let value: Value = serde_json::from_str(&body).expect("version json");
        assert_eq!(value["apiVersion"], "v1");
        assert_eq!(value["contractVersion"], 1);
        assert_eq!(value["coreVersion"], "rust-engine");
        assert!(value["assetsVersion"].is_null());
        assert!(value["engineVersion"]
            .as_str()
            .is_some_and(|v| v.starts_with("0.1.0+")));
    }

    #[tokio::test]
    async fn every_response_carries_version_headers() {
        for uri in ["/api/v1/health", "/api/v1/version", "/nope"] {
            let resp = app()
                .oneshot(Request::builder().uri(uri).body(Body::empty()).unwrap())
                .await
                .unwrap();
            assert_eq!(
                resp.headers().get(version::HEADER_API_VERSION).unwrap(),
                "v1",
                "{uri}"
            );
            assert_eq!(
                resp.headers()
                    .get(version::HEADER_CONTRACT_VERSION)
                    .unwrap(),
                "1",
                "{uri}"
            );
            assert!(resp
                .headers()
                .get(version::HEADER_ENGINE_VERSION)
                .unwrap()
                .to_str()
                .unwrap()
                .starts_with("0.1.0+"));
        }
    }

    fn calculate_v1_body(extra: Value) -> Value {
        let mut body = json!({
            "kind": "qimen",
            "name": "新信封",
            "params": {"date":"1990-01-01","time":"12:00:00","zone":"+08:00",
                "latitude":30.0,"longitude":120.0,"gender":"male","hsys":0,"zodiacal":0}
        });
        if let (Some(target), Some(source)) = (body.as_object_mut(), extra.as_object()) {
            for (key, value) in source {
                target.insert(key.clone(), value.clone());
            }
        }
        body
    }

    #[test]
    fn calculate_v1_sync_envelope_has_identity_and_result_meta() {
        let (status, body) = calculate_v1(&calculate_v1_body(json!({})), (2026, 10, 21));
        assert_eq!(status, 200, "{}", body);
        assert_eq!(body["kind"], "qimen");
        assert_eq!(body["contractVersion"], 1);
        assert_eq!(body["cached"], false);
        assert!(body["requestId"].as_str().is_some_and(|id| !id.is_empty()));
        assert!(body["engineVersion"].as_str().unwrap().starts_with("0.1.0+"));
        assert_eq!(body["catalogVersion"].as_str().unwrap().len(), 16);
        assert!(body["result"].is_object());
        assert_eq!(body["resultMeta"]["mode"], "full");
        assert!(body["resultMeta"]["totalBytes"].as_u64().unwrap() > 0);
        assert!(body["assetsVersion"].is_null());
    }

    #[test]
    fn live_india_entrypoints_use_the_clock_while_replay_is_explicit() {
        let mut input = calculate_v1_body(json!({}));
        input["kind"] = json!("india");
        let (status, live) = calculate(&input);
        assert_eq!(status, 200, "{live}");
        let (status, replay) = calculate_at(&input, (1990, 1, 1));
        assert_eq!(status, 200, "{replay}");
        let current = &live["result"]["jyotish"]["dasha"]["vimshottari"]["current"];
        let frozen = &replay["result"]["jyotish"]["dasha"]["vimshottari"]["current"];
        assert_ne!(current["startIso"], frozen["startIso"]);
        let (status, envelope) = calculate_v1_with_clock(&input, None);
        assert_eq!(status, 200, "{envelope}");
        assert_eq!(envelope["result"]["jyotish"]["dasha"]["vimshottari"]["current"]["startIso"], current["startIso"]);
    }

    #[test]
    fn calculate_v1_rejects_unknown_fields_modes_and_deferred_result_modes() {
        let (status, body) = calculate_v1(&calculate_v1_body(json!({"unknown": 1})), (2026, 10, 21));
        assert_eq!(status, 400);
        assert_eq!(body["code"], "INVALID_INPUT");

        let (status, body) = calculate_v1(&calculate_v1_body(json!({"mode":"async"})), (2026, 10, 21));
        assert_eq!(status, 501);
        assert_eq!(body["code"], "ASYNC_NOT_READY");

        let (status, body) = calculate_v1(&calculate_v1_body(json!({"resultMode":"paged"})), (2026, 10, 21));
        assert_eq!(status, 501);
        assert_eq!(body["code"], "RESULT_MODE_NOT_READY");

        let (status, body) = calculate_v1(&json!({
            "kind":"qizhengkin","name":"t",
            "params":{"date":"1990-01-01","time":"12:00:00","zone":"+08:00",
                "latitude":30.0,"longitude":120.0,"gender":"male"}
        }), (2026, 10, 21));
        assert_eq!(status, 200, "{}", body);
        assert!(body["result"]["qizheng"].is_object());
        assert!(body["result"]["qizheng"]["dasha"].is_object());
    }

    #[test]
    fn pc_chart_preserves_java_decimal_output_and_precise_input() {
        let mut params = json!({"date":"1990-05-18","time":"16:30:25","zone":"+08:00",
            "lat":"39n54","lon":"116e24","gender":false,"hsys":0,"zodiacal":0,"ad":1});
        let precise: Value = serde_json::from_str("12345678901234567890.123456789").unwrap();
        params["decimalEcho"] = precise.clone();
        let (status, body) = pc_operations(&json!({"version":1,"operation":"astro.chart","params":params}));
        assert_eq!(status, 200, "{body}");
        assert_eq!(body["input"]["decimalEcho"], precise);
        let objects = body["response"]["Result"]["chart"]["objects"].as_array().unwrap();
        let mc = objects.iter().find(|object| object["id"] == "MC").unwrap();
        assert_eq!(mc["azimuth"].to_string(), "5.6843418860808015e-14");
        assert_eq!(mc["azimuth"].as_f64().unwrap().to_bits(), 2_f64.powi(-44).to_bits());
        assert_eq!(mc["house"], "House10");
        assert_eq!(body["response"]["Result"]["params"]["hsys"].as_i64(), Some(0));
    }

    #[test]
    fn pc_operations_serves_chart_and_calendar_and_rejects_unknown() {
        let chart = pc_operations(&json!({
            "version": 1,
            "operation": "astro.chart",
            "params": {"date":"2000/01/01","time":"12:34:56","zone":"+08:00",
                "lat":"26n04","lon":"119e19","hsys":1}
        }));
        assert_eq!(chart.0, 200, "{}", chart.1);
        assert_eq!(chart.1["response"]["ResultCode"], 0);
        assert_eq!(chart.1["coreVersion"], "xuanyu-rust-pc-0.3");

        let params = json!({"jdn":2451545.0,"zone":"+00:00"});
        // PC 侧走 Java BFF 算术（见 endpoint 金标 controlled-J2000-UTC）。
        let expected = xuanyu_bazi::calendar_engine::compute_jdn_date_bff(&params).unwrap();
        assert_eq!(expected["date"], "2000-01-01 12:00:00");
        let calendar = pc_operations(&json!({
            "version": 1, "operation": "calendar.jdn-date", "params": params
        }));
        assert_eq!(calendar.0, 200);
        assert_eq!(calendar.1["response"]["Result"], expected);

        let unknown = pc_operations(&json!({"version":1,"operation":"unknown.method","params":{}}));
        assert_eq!(unknown.0, 400);
        assert_eq!(unknown.1["code"], "INVALID_INPUT");
        let bad_version = pc_operations(&json!({"version":2,"operation":"astro.chart","params":{}}));
        assert_eq!(bad_version.0, 400);
    }

    #[test]
    fn pc_operations_serves_composite_and_rejects_missing_partner() {
        let params = json!({
            "relative": 1, "hsys": 1, "zodiacal": 0,
            "inner": {"date":"1990/01/01", "time":"12:00:00", "zone":"+08:00", "lat":"26n04", "lon":"119e19"},
            "outer": {"date":"1987/03/15", "time":"12:00:00", "zone":"+08:00", "lat":"26n04", "lon":"119e19"}
        });
        let (status, body) = pc_operations(&json!({"version":1, "operation":"astro.relative", "params":params}));
        assert_eq!(status, 200, "{body}");
        assert!(body["response"]["Result"]["chart"]["objects"].as_array().is_some_and(|v| !v.is_empty()));
        assert_eq!(body["response"]["Result"]["chart"]["houses"].as_array().unwrap().len(), 12);
        let (status, _) = pc_operations(&json!({"version":1, "operation":"astro.relative", "params":{"relative":1}}));
        assert_eq!(status, 400);
        let malformed = json!({"relative":1,
            "inner":{"date":19900101,"time":"12:00","zone":"+08:00","lat":30,"lon":120},
            "outer":{"date":"1987/03/15","time":"12:00","zone":"+08:00","lat":30,"lon":120}});
        assert_eq!(pc_operations(&json!({"version":1, "operation":"astro.relative", "params":malformed})).0, 400);
    }

    #[test]
    fn pc_operations_serves_influence_and_rejects_missing_partner() {
        let params = json!({
            "relative": 2, "hsys": 9, "zodiacal": 0, "termsVariant": 1,
            "inner": {"date":"1990/01/01", "time":"12:00:00", "zone":"+08:00", "lat":"26n04", "lon":"119e19"},
            "outer": {"date":"1987/03/15", "time":"12:00:00", "zone":"+08:00", "lat":"26n04", "lon":"119e19"}
        });
        let (status, body) = pc_operations(&json!({"version":1, "operation":"astro.relative", "params":params}));
        assert_eq!(status, 200, "{body}");
        let result = &body["response"]["Result"];
        for side in ["inner", "outer"] {
            assert!(result[side]["chart"]["objects"].as_array().is_some_and(|v| !v.is_empty()));
            assert_eq!(result[side]["chart"]["houses"].as_array().unwrap().len(), 12);
        }
        let sun = result["outer"]["chart"]["objects"].as_array().unwrap().iter().find(|v| v["id"] == "Sun").unwrap();
        assert_eq!(sun["dignities"]["term"], "Mercury");
        let (status, _) = pc_operations(&json!({"version":1, "operation":"astro.relative", "params":{"relative":2}}));
        assert_eq!(status, 400);
    }

    #[test]
    fn pc_operations_serves_relationship_derived_chart() {
        let params = json!({"date":"1988-08-08", "time":"00:00", "zone":"+08:00",
            "lat":"26n04", "lon":"119e19", "hsys":1, "zodiacal":0});
        let (status, body) = pc_operations(&json!({"version":1, "operation":"astro.relative.chart", "params":params}));
        assert_eq!(status, 200, "{body}");
        assert!(body["response"]["Result"]["chart"]["objects"].as_array().is_some_and(|v| !v.is_empty()));
        assert!(body["response"]["Result"]["surround"].get("besiegement").is_none());
        let (status, _) = pc_operations(&json!({"version":1, "operation":"astro.relative.chart", "params":{}}));
        assert_eq!(status, 400);
    }

    #[test]
    fn pc_operations_serves_germany_coordinate_options() {
        let params = json!({"date":"1990/01/01", "time":"12:00:00", "zone":"+08:00",
            "lat":"30n00", "lon":"120e00", "hsys":13, "zodiacal":1,
            "siderealAyanamsa":"raman", "mpCoord":"decl"});
        let (status, body) = pc_operations(&json!({"version":1, "operation":"astro.germany", "params":params}));
        assert_eq!(status, 200, "{body}");
        assert_eq!(body["response"]["Result"]["coordMidpoints"]["coord"], "decl");
        assert!(body["response"]["Result"]["coordMidpoints"]["midpoints"].as_array().is_some_and(|v| !v.is_empty()));
        assert_eq!(pc_operations(&json!({"version":1, "operation":"astro.germany", "params":{}})).0, 400);
    }

    #[test]
    fn predict_native_serves_cetian_full_chart_and_fails_closed_without_lunar_input() {
        let params = json!({
            "lunar_year": 2000, "lunar_month": 1, "lunar_day": 16,
            "hour_branch": 6, "gender": "男", "method": "book",
            "star_order": "reverse", "shen_gong_mode": "yizheng",
            "daxian_mode": "yiyu", "brightness_school": "yiyu",
            "year": 2000, "month": 2, "day": 20, "hour": 12, "minute": 0,
            "timezone": 8.0, "latitude": 30.0, "longitude": 120.0,
            "location_name": "service-test", "solar_term": "立春"
        });
        let (status, body) = predict_native(&json!({
            "endpoint": "mingother/cetian/full-chart",
            "params": params
        }));
        assert_eq!(status, 200, "{}", body);
        assert_eq!(body["ResultCode"], 0);
        assert_eq!(body["completeCetianAvailable"], true);
        assert_eq!(body["Result"]["palaces"].as_array().unwrap().len(), 12);
        assert_eq!(body["Result"]["ming_gong_branch"], 9);
        assert_eq!(body["Result"]["shen_gong_branch"], 6);
        assert_eq!(body["Result"]["ziwei_branch"], 11);
        assert_eq!(body["Result"]["solar_term_influence"], "立春");

        let (status, body) = predict_native(&json!({
            "endpoint": "mingother/cetian/full-chart",
            "params": {"gender": "男", "method": "book"}
        }));
        assert_eq!(status, 200, "{}", body);
        assert_eq!(body["completeCetianAvailable"], false);
        assert_eq!(body["Result"]["coreChartAvailable"], false);
        assert!(body["Result"]["palaces"].as_array().unwrap().is_empty());
        assert!(body["Result"]["missing_sections"]
            .as_array()
            .unwrap()
            .iter()
            .any(|section| section["section"] == "lunar_date"));

        let (status, body) = predict_native(&json!({
            "endpoint": "mingother/cetian/full-chart",
            "params": {"lunar_year": 2000, "lunar_month": 13, "lunar_day": 1,
                "hour_branch": 0, "gender": "男"}
        }));
        assert_eq!(status, 400, "{}", body);
        assert_eq!(body["code"], "INVALID_INPUT");
    }

    #[test]
    fn solar_arc_native_uses_reference_birth_location() {
        let args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00","lat":"30n00","lon":"120e00","hsys":1,"zodiacal":0,"datetime":"2026-10-29 12:34","targetDate":"2026-10-29","targetTime":"12:34","dirZone":"+08:00","asporb":1});
        let result=predict_native_method("solar_arc",&args).unwrap();
        let sun=result["chart"]["objects"].as_array().unwrap().iter().find(|v|v["id"]=="Sun").unwrap();
        assert!((sun["lon"].as_f64().unwrap()-317.93756009200445).abs()<1e-8);
        assert_eq!(sun["house"],"House10");
    }

    #[test]
    fn fenzhi_season_uses_the_reference_year_row_and_full_chart_options() {
        let source: Value = serde_json::from_str(include_str!(
            "../../xuanyu-contract/test-data/calendar-selected-windows-55c75c5.json"
        )).unwrap();
        let observed = &source["fenzhi"];
        let params = json!({"year":2026,"term":"春分","zone":"+05:45","latitude":-33.86,
            "longitude":151.20,"hsys":10,"zodiacal":1,"siderealAyanamsa":"raman","include3d":false});
        assert_eq!(params, observed["params"]);
        let annual = predict_native(&json!({"endpoint":"jieqi/year","params":{
            "year":2026,"zone":"+05:45","lat":"-33.86","lon":"151.20","ad":1,"timeAlg":0}}));
        assert_eq!(annual.0, 200, "{}", annual.1);
        let row = annual.1["Result"]["jieqi24"].as_array().unwrap().iter()
            .find(|row| row["jieqi"] == "春分").unwrap();
        let (date, time) = row["time"].as_str().unwrap().split_once(' ').unwrap();
        let (status, body) = predict_native(&json!({"endpoint":"jieqi/season-real-swiss","params":params}));
        assert_eq!(status, 200, "{body}");
        let chart = &body["Result"];
        let decimal = pc_operations(&json!({"version":1,"operation":"astro.chart","params":{
            "date":date,"time":time,"zone":"+05:45","lat":"-33.86","lon":"151.20",
            "hsys":10,"zodiacal":1,"siderealAyanamsa":"raman","predictive":false}}));
        assert_eq!(decimal.0, 200, "{}", decimal.1);
        let coords = &observed["coordinates"][0];
        let radix = pc_operations(&json!({"version":1,"operation":"astro.chart","params":{
            "date":date,"time":time,"zone":"+05:45","lat":coords[2],"lon":coords[3],
            "gpsLat":coords[0],"gpsLon":coords[1],
            "hsys":10,"zodiacal":1,"siderealAyanamsa":"raman","predictive":false}}));
        assert_eq!(radix.0, 200, "{}", radix.1);
        // The original display coordinates omit seconds. Keep the raw decimal
        // scenario separately, since its house cusps differ from the workbench.
        for (kind, result) in [("decimal", &decimal.1["response"]["Result"]), ("selected", &chart["result"])] {
            let exact = &observed[kind];
            assert_eq!(row["time"], exact["time"]);
            assert_eq!(row["jdn"], exact["jdn"]);
            assert_eq!(result["chart"]["beidou"][0]["altitudeAppa"], exact["beidou0AltitudeAppa"]);
            assert_eq!(result["chart"]["houses"][0]["lon"], exact["house0Lon"]);
            assert_eq!(result["chart"]["objects"][0]["lon"], exact["object0Lon"]);
        }
        assert_eq!(chart["sourceJD"], row["jdn"]);
        assert_eq!(chart["params"]["date"], date);
        assert_eq!(chart["params"]["time"], time);
        for key in ["chart", "aspects", "lots", "receptions"] {
            assert!(chart["result"][key] == radix.1["response"]["Result"][key], "不同的分至盘字段 {key}");
        }
        assert!(chart["result"].get("orbits").is_none());

        // A signed historical year selects the same civil crossing as the annual endpoint.
        let historical = predict_native(&json!({"endpoint":"jieqi/season-real-swiss","params":{
            "year":-12,"term":"春分","zone":"+08:00","latitude":26.0,"longitude":119.0,"hsys":0,"include3d":false}}));
        assert_eq!(historical.0, 200, "{}", historical.1);
        assert_eq!(historical.1["Result"]["params"]["date"], "-12-03-23");

        let far_future = predict_native(&json!({"endpoint":"jieqi/year","params":{
            "year":10000,"zone":"+08:00","lat":"26n04","lon":"119e19","ad":1,"timeAlg":0}}));
        assert_eq!(far_future.0, 200, "{}", far_future.1);
        let spring = far_future.1["Result"]["jieqi24"].as_array().unwrap().iter()
            .find(|row| row["jieqi"] == "春分").unwrap();
        assert_eq!(spring["time"], "10000-03-17 05:22:23");
        assert_eq!(spring["bazi"]["fourColumns"]["day"]["ganzi"], "甲戌");
    }

    #[test]
    fn predict_native_whitelists_endpoints_and_serves_ephemeris() {
        let forbidden = predict_native(&json!({"endpoint":"calculate_chart","params":{}}));
        assert_eq!(forbidden.0, 403);
        assert_eq!(forbidden.1["code"], "FORBIDDEN");

        let ephemeris = predict_native(&json!({
            "endpoint":"astroextra/ephemeris",
            "params":{"date":"2000/01/01","time":"12:00:00","zone":"+00:00",
                "lat":"0n00","lon":"0e00"}
        }));
        assert_eq!(ephemeris.0, 200, "{}", ephemeris.1);
        assert_eq!(ephemeris.1["ResultCode"], 0);

        let analysis = predict_native(&json!({
            "endpoint":"astroextra/analysis",
            "params":{"date":"2000/01/01","time":"12:00:00","zone":"+00:00",
                "lat":"0n00","lon":"0e00"}
        }));
        assert_eq!(analysis.0, 200, "{}", analysis.1);
        assert_eq!(analysis.1["ResultCode"], 0);

        let jieqi = predict_native(&json!({
            "endpoint":"jieqi/24-real-swiss",
            "params":{"year":2000,"zone":"+08:00"}
        }));
        assert_eq!(jieqi.0, 200, "{}", jieqi.1);
        assert_eq!(jieqi.1["ResultCode"], 0);
        assert_eq!(jieqi.1["Result"]["fenzhi"]["terms"].as_array().unwrap().len(), 24);

        let missing_method = predict_native(&json!({"endpoint":"astro_predictive_native","params":{}}));
        assert_eq!(missing_method.0, 400);

        // 波斯向运：`astro_predictive_native` 的 `persianchart` 分支 = 参考端 `/predict/persianchart`
        // （`AstroPersianDirected.js:296`），两者同一实现。缺 datetime 必须显式报错而不是出空盘
        // （端点层对方法级错误统一 500 + ENGINE_ERROR，与 `transits` 同口径）。
        let profection = predict_native(&json!({
            "endpoint":"astro_predictive_native", "method":"profection",
            "params":{"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
                "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":0,
                "datetime":"2026-10-29 12:34","dirZone":"+08:00","asporb":1}
        }));
        assert_eq!(profection.0,200,"{}",profection.1);
        let objects=profection.1["Result"]["chart"]["objects"].as_array().unwrap();
        let sun=objects.iter().find(|o|o["id"]=="Sun").unwrap();
        assert!((sun["lon"].as_f64().unwrap()-305.22088459035695).abs()<1e-8,"{sun}");
        assert_eq!(sun["house"],"House10");
        let sidereal = predict_native(&json!({
            "endpoint":"astro_predictive_native", "method":"profection",
            "params":{"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
                "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":1,"siderealAyanamsa":"lahiri",
                "datetime":"2026-10-29 12:34","dirZone":"+08:00","asporb":1}
        }));
        assert_eq!(sidereal.0,200,"{}",sidereal.1);
        let sun=sidereal.1["Result"]["chart"]["objects"].as_array().unwrap().iter().find(|o|o["id"]=="Sun").unwrap();
        assert!((sun["lon"].as_f64().unwrap()-281.4587764289986).abs()<1e-8,"{sun}");

        let persian_missing = predict_native(&json!({
            "endpoint":"astro_predictive_native",
            "method":"persianchart",
            "params":{"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
                "lat":"30n00","lon":"120e00"}
        }));
        assert_ne!(persian_missing.0, 200, "{}", persian_missing.1);
        assert!(
            persian_missing.1.to_string().contains("datetime"),
            "{}", persian_missing.1
        );

        let persian = predict_native(&json!({
            "endpoint":"astro_predictive_native",
            "method":"persianchart",
            "params":{"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
                "lat":"30n00","lon":"120e00","datetime":"2016-01-01 12:00:00",
                "rateKey":"persian","direction":"direct","asporb":1.0,
                "nodeRetrograde":false}
        }));
        assert_eq!(persian.0, 200, "{}", persian.1);
        assert_eq!(persian.1["ResultCode"], 0);
        let body = &persian.1["Result"];
        assert!(body["chart"]["objects"].is_array(), "{}", body);
        assert!(body["natalChart"]["chart"]["objects"].is_array(), "{}", body);
        assert_eq!(body["rateKey"], "persian");
        assert_eq!(body["direction"], "direct");

        // 单端点 `/astroextra/ephemeris` 必须回全部五路事件（含食相），与参考端同一契约。
        let ephem_events = predict_native(&json!({
            "endpoint":"astroextra/ephemeris",
            "params":{"startDate":"2024-04-01","endDate":"2024-05-01",
                "zone":"+08:00","planets":["Sun","Moon"],"includeTransits":false}
        }));
        assert_eq!(ephem_events.0, 200, "{}", ephem_events.1);
        assert_eq!(ephem_events.1["ResultCode"], 0);
        let ev = &ephem_events.1["Result"];
        for key in ["ingresses", "stations", "lunarPhases", "eclipses"] {
            assert!(ev[key].is_array(), "ephemeris 缺 {key}: {}", ev);
        }
        assert!(ev["params"]["startDate"]["datetime"].is_string(), "{}", ev);

        // 回归轴聚合 = 参考 `/astroextra/returns`：一次调用回 `{rows:[{year,solarReturn,lunarReturn,solarAsc,lunarAsc}]}`。
        let returns = predict_native(&json!({
            "endpoint":"astro_predictive_native",
            "method":"returns",
            "params":{"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
                "lat":"30n00","lon":"120e00","startYear":2000,"count":2}
        }));
        assert_eq!(returns.0, 200, "{}", returns.1);
        assert_eq!(returns.1["ResultCode"], 0);
        let rows = returns.1["Result"]["rows"].as_array().expect("rows");
        assert_eq!(rows.len(), 2, "{}", returns.1);
        assert_eq!(rows[0]["year"], 2000);
        assert_eq!(rows[1]["year"], 2001);
        for row in rows {
            for key in ["solarReturn", "lunarReturn"] {
                let stamp = row[key]["datetime"].as_str().unwrap_or("");
                assert!(stamp.starts_with("200"), "{key} 非真实返照时刻: {}", row);
            }
            // 上升是返照盘里真实存在的 Asc 对象，不是合成值。
            for key in ["solarAsc", "lunarAsc"] {
                assert_eq!(row[key]["id"], "Asc", "{key} 缺失: {}", row);
                assert!(row[key]["lon"].is_number(), "{key} 无黄经: {}", row);
            }
        }

        let qizheng = predict_native(&json!({
            "endpoint":"qizheng/natal",
            "params":{"date":"1990-01-01","time":"12:00:00","zone":"+08:00",
                "latitude":30.0,"longitude":120.0,"gender":"male"}
        }));
        assert_eq!(qizheng.0, 200, "{}", qizheng.1);
        assert_eq!(qizheng.1["ResultCode"], 0);
        assert!(qizheng.1["Result"]["planets"].is_array());
        assert_eq!(qizheng.1["completeQizhengNatalAvailable"], false);

        let election = predict_native(&json!({
            "endpoint":"qizheng/election/explain-at",
            "params":{"jd":2447892.5,"gpsLat":39.9,"gpsLon":116.4,"zone":"+08:00",
                "su28Mode":2,"conditions":{"type":"body_in_gong","params":{"body":"月","values":["午"]}}}
        }));
        assert_eq!(election.0, 200, "{}", election.1);
        assert_eq!(election.1["ResultCode"], 0);
        assert_eq!(election.1["completeQizhengElectionScanAvailable"], false);
        assert!(election.1["Result"]["tree"].is_object());
    }

    #[test]
    fn comparison_endpoint_keeps_its_own_shared_options() {
        let params=json!({"hsys":3,"zodiacal":1,"siderealAyanamsa":"fagan_bradley","westNodeType":"true",
            "inner":{"date":"1990/01/01","time":"12:00:00","zone":"+08:00","lat":"26n04","lon":"119e19"},
            "outer":{"date":"1987/03/15","time":"12:00:00","zone":"+08:00","lat":"26n04","lon":"119e19"}});
        let (status,response)=predict_native(&json!({"endpoint":"astro_predictive_native","method":"relative_compare","params":params}));
        assert_eq!(status,200,"{response}");
        let body=&response["Result"];
        let sun=body["inner"]["chart"]["objects"].as_array().unwrap().iter().find(|o|o["id"]=="Sun").unwrap();
        assert!((sun["lon"].as_f64().unwrap()-255.87052221425412).abs()<0.0001);
        assert!(body["inToOutAsp"].is_array());
        assert!(body["inner"]["aspects"]["normalAsp"].is_object());
        assert!(body["outer"]["aspects"]["normalAsp"].is_object());
        assert!(body.get("score").is_none());
    }

    #[test]
    fn predict_native_serves_all_seven_web_tarot_endpoints() {
        let settings = json!({
            "reversals": true, "dignities": false, "variant": "A",
            "meaningSystem": "manual", "reversalMode": "stored",
            "sig": {"mode": "none"}, "birth": {}, "verdictMode": "majority",
            "showCorrespondences": false, "includeBlank": false,
            "suitElementSwap": false, "crossingUpright": true,
            "ookTable": "standard", "reversalGen": "shuffle",
            "showBottomCard": false, "showCutCard": false, "majorsOverlay": false,
        });
        let cases = [
            ("tarot/complete-core-reading", "rws", "three", false, true),
            ("tarot/bota-full-report", "bota", "three", true, true),
            ("tarot/etteilla-full-report", "etteilla", "three", false, true),
            ("tarot/oracle36-full-report", "lenormand", "lenormand_3", false, true),
            ("tarot/oracle52-full-report", "sibilla", "three", false, true),
            ("tarot/historical-full-report", "visconti", "three", true, true),
            ("tarot/historical-full-report", "minchiate", "three", true, true),
            ("tarot/historical-full-report", "wirth", "three", true, true),
            ("tarot/historical-full-report", "egyptian", "three", true, true),
            ("tarot/historical-reading", "visconti", "three", false, false),
            ("tarot/continental-reading", "wirth", "three", false, false),
        ];
        for (endpoint, deck_id, spread, bota_full, has_report) in cases {
            let seed = format!("tarot-service-{deck_id}");
            let (status, body) = predict_native(&json!({
                "endpoint": endpoint,
                "params": {
                    "deckId": deck_id,
                    "spreadType": spread,
                    "seed": seed,
                    "settings": settings,
                    "reportOptions": {"clarifier": false},
                },
            }));
            assert_eq!(status, 200, "{endpoint}: {body}");
            assert_eq!(body["ResultCode"], 0, "{endpoint}: {body}");
            assert_eq!(body["fullReadingAvailable"], bota_full, "{endpoint}");
            if has_report {
                assert_eq!(body["Result"]["reading"]["deckId"], deck_id, "{endpoint}");
                assert_eq!(body["Result"]["reading"]["seed"], seed, "{endpoint}");
                assert!(
                    body["Result"]["reportPreview"].as_str().is_some_and(|s| !s.is_empty()),
                    "{endpoint} 缺少真实完整报告"
                );
            } else {
                assert_eq!(body["Result"]["deckId"], deck_id, "{endpoint}");
                assert_eq!(body["Result"]["seed"], seed, "{endpoint}");
                assert!(body["Result"]["draws"].is_array(), "{endpoint}");
            }
        }

        // 引擎校验失败必须是真实 400，不能吞成 200。
        let (status, body) = predict_native(&json!({
            "endpoint": "tarot/oracle36-full-report",
            "params": {"deckId": "rws", "spreadType": "three", "seed": "bad"},
        }));
        assert_eq!(status, 400, "{body}");
        assert_eq!(body["code"], "INVALID_INPUT", "{body}");

        // 10 个 internal tarot 端点已按补充任务接入 /predict/native（真实引擎，
        // 与 Tauri 同信封），不再是 403。
        let (status, body) = predict_native(&json!({
            "endpoint": "tarot/timing",
            "params": {"seed": "x"},
        }));
        assert_eq!(status, 200, "{body}");
        assert_eq!(body["ResultCode"], 0, "{body}");
        assert_eq!(body["fullReadingAvailable"], false, "{body}");
        assert!(body["Result"]["lines"].is_array(), "{body}");
    }

    #[test]
    fn predict_native_serves_western_timing_and_vedic_prashna_endpoints() {
        let (status, body) = predict_native(&json!({
            "endpoint": "western/timing/compute",
            "params": {"method":"firdaria","jd":2451545.0,"zone":"+00:00","diurnal":true}
        }));
        assert_eq!(status, 200, "{body}");
        assert_eq!(body["ResultCode"], 0, "{body}");
        assert!(body["Result"].is_array(), "{body}");

        let (status, body) = predict_native(&json!({
            "endpoint": "india/prashna/segment",
            "params": {"number":3}
        }));
        assert_eq!(status, 200, "{body}");
        assert_eq!(body["Result"]["available"], true, "{body}");
        assert!(body["Result"]["segment"].is_object(), "{body}");

        let (status, body) = predict_native(&json!({
            "endpoint": "india/prashna/judge",
            "params": {"matter":"general","primaryCslHouses":[],"primaryHouse":1}
        }));
        assert_eq!(status, 200, "{body}");
        assert!(body["Result"].is_object(), "{body}");

        let (status, body) = predict_native(&json!({
            "endpoint": "india/rectification/rule",
            "params": {}
        }));
        assert_eq!(status, 400, "{body}");
        assert_eq!(body["code"], "INVALID_INPUT", "{body}");
    }

    #[test]
    fn fengshui_three_native_serves_real_bazhai_kernel() {
        let (status, body) = fengshui_three_native(&json!({
            "tech":"bazhai","method":"bazhai","args":[{"zuoGua":"坎"}]
        }));
        assert_eq!(status, 200, "{}", body);
        assert_eq!(body["ResultCode"], 0);
        assert_eq!(body["Result"]["zhaiGroup"], "东四宅");
        assert_eq!(body["Result"]["palaces"].as_array().unwrap().len(), 8);
        assert_eq!(body["completeFengshuiModuleAvailable"], false);
    }

    #[test]
    fn predict_pd_returns_result_pd_rows() {
        let (status, body) = predict_pd(&json!({
            "date":"2000-01-01","time":"12:00:00","zone":"+08:00",
            "latitude":30.0,"longitude":120.0,
            "pd":{"pdProjection":"ptolemy"}
        }));
        assert_eq!(status, 200, "{}", body);
        assert!(body["Result"]["pd"].as_array().is_some());
    }

    #[test]
    fn predict_native_serves_new_ported_divination_techniques() {
        // 1. 六爻排盘
        let (status, body) = predict_native(&json!({
            "endpoint": "liuyao/pan",
            "params": {"yaos": [1, 1, 1, 1, 1, 1], "dayGan": "甲"}
        }));
        assert_eq!(status, 200, "{body}");
        assert_eq!(body["ResultCode"], 0, "{body}");
        assert_eq!(body["Result"]["gua_name"], "乾为天", "{body}");

        // 2. 大六壬天地盘与四课三传
        let (status, body) = predict_native(&json!({
            "endpoint": "liuren/full",
            "params": {"dayGan": "甲", "dayZhi": "子", "yueJiang": "寅", "shiZhi": "申", "isDiurnal": true}
        }));
        assert_eq!(status, 200, "{body}");
        assert_eq!(body["ResultCode"], 0, "{body}");
        assert_eq!(body["Result"]["courses"].as_array().unwrap().len(), 4, "{body}");
        assert!(!body["Result"]["san_chuan"]["name"].as_str().unwrap().is_empty(), "{body}");

        // 3. 玄空飞星排盘
        let (status, body) = predict_native(&json!({
            "endpoint": "fengshui/xuankong",
            "params": {"yun": 8, "zuoShan": "丑", "xiangShan": "未"}
        }));
        assert_eq!(status, 200, "{body}");
        assert_eq!(body["ResultCode"], 0, "{body}");
        assert_eq!(body["Result"]["pattern"], "旺山旺向", "{body}");

        // 4. 阳宅名位合卦
        let (status, body) = predict_native(&json!({
            "endpoint": "fengshui/name-position",
            "params": {"benmingGua": "离", "roomGua": "乾"}
        }));
        assert_eq!(status, 200, "{body}");
        assert_eq!(body["ResultCode"], 0, "{body}");
        assert_eq!(body["Result"]["shift_dir"], "提前", "{body}");

        // 5. 三式合一复合排盘
        let (status, body) = predict_native(&json!({
            "endpoint": "sanshi/united",
            "params": {
                "dayGan": "甲",
                "dayZhi": "子",
                "yueJiang": "寅",
                "shiZhi": "申",
                "isDiurnal": true
            }
        }));
        assert_eq!(status, 200, "{body}");
        assert_eq!(body["ResultCode"], 0, "{body}");
        assert_eq!(body["Result"]["palaces"].as_array().unwrap().len(), 9, "{body}");
        assert_eq!(body["Result"]["shen_sha"]["ri_lu"], "寅", "{body}");

        let (status, body) = predict_native(&json!({"endpoint":"sanshi/united", "params":{
            "date":"1990-05-18", "time":"10:00:00", "zone":"+08:00", "latitude":30.0, "longitude":120.0
        }}));
        assert_eq!(status, 200, "{body}");
        assert_eq!(body["Result"]["pillars"], json!({"year":"庚午","month":"辛巳","day":"癸未","time":"丁巳"}));
        assert_eq!(body["Result"]["shen_sha"]["mu_gui"], "卯");
        let moving_plate = &body["Result"]["liuren_summary"];
        let hour_idx = moving_plate["down_zi"].as_array().unwrap().iter().position(|branch| branch == "巳").unwrap();
        assert_eq!(moving_plate["up_zi"][hour_idx], "酉");

        let (status, body) = predict_native(&json!({"endpoint":"sanshi/united", "params":{
            "date":"1990-05-18", "time":"22:00:00", "zone":"+08:00", "latitude":30.0, "longitude":120.0
        }}));
        assert_eq!(status, 200, "{body}");
        assert_eq!(body["Result"]["shen_sha"]["mu_gui"], "巳");

        let (status, body) = predict_native(&json!({"endpoint":"sanshi/united", "params":{"yueJiang":"?"}}));
        assert_eq!(status, 400, "{body}");
    }

    #[test]
    fn predict_dice_returns_real_natal_and_relocated_chart() {
        let (status, body) = predict_dice(&json!({
            "date":"1990-01-01","time":"12:00:00","zone":"+08:00",
            "lat":"31n14","lon":"121e28","hsys":0,"zodiacal":0,
            "planet":"Moon","sign":"Scorpio","house":2
        }));
        assert_eq!(status, 200, "{}", body);
        assert_eq!(body["planet"], "Moon");
        assert_eq!(body["sign"], "Scorpio");
        assert_eq!(body["house"], 2);
        let natal = body["chart"]["chart"]["objects"].as_array().unwrap();
        let dice = body["diceChart"]["chart"]["objects"].as_array().unwrap();
        assert!(natal.iter().any(|o| o["id"] == "Moon"));
        let moon = dice
            .iter()
            .find(|o| o["id"] == "Moon")
            .expect("diceChart 缺少掷出星");
        assert_eq!(moon["sign"], "Scorpio");
        // Real relocation, not the natal longitude.
        let natal_moon = natal.iter().find(|o| o["id"] == "Moon").unwrap();
        assert_ne!(moon["lon"], natal_moon["lon"]);
        assert_eq!(body["diceChart"]["chart"]["houses"].as_array().unwrap().len(), 12);
        assert!(body["diceChart"]["aspects"]["normalAsp"].is_object());
    }

    #[test]
    fn predict_dice_rejects_missing_or_invalid_inputs() {
        let (status, body) = predict_dice(&json!({
            "date":"1990-01-01","time":"12:00:00","zone":"+08:00",
            "planet":"Moon","sign":"Scorpio","house":2
        }));
        assert_eq!(status, 400, "{}", body);
        assert_eq!(body["code"], "INVALID_INPUT");

        let (status, _) = predict_dice(&json!({
            "date":"1990-01-01","time":"12:00:00","zone":"+08:00",
            "lat":"31n14","lon":"121e28","planet":"Ceres","sign":"Scorpio","house":2
        }));
        assert_eq!(status, 400);
    }

    #[tokio::test]
    async fn predict_dice_route_serves_real_relocated_chart() {
        let resp = app()
            .oneshot(
                Request::builder()
                    .method(Method::POST)
                    .uri("/api/v1/predict/dice")
                    .header(header::CONTENT_TYPE, "application/json")
                    .body(Body::from(
                        json!({
                            "date":"1990-01-01","time":"12:00:00","zone":"+08:00",
                            "lat":"31n14","lon":"121e28","planet":"Moon",
                            "sign":"Scorpio","house":2
                        })
                        .to_string(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let body = body_string(resp).await;
        assert!(body.contains("\"diceChart\""), "{body}");
        assert!(body.contains("\"planet\":\"Moon\""), "{body}");
        assert!(body.contains("\"sign\":\"Scorpio\""), "{body}");
    }

    #[test]
    fn cors_origins_never_allow_wildcard_or_null() {
        let origins = parse_origins("http://a.example,*,null, https://b.example");
        assert_eq!(
            origins,
            vec![
                HeaderValue::from_static("http://a.example"),
                HeaderValue::from_static("https://b.example")
            ]
        );
        assert!(!DEFAULT_ORIGINS
            .iter()
            .any(|o| o.contains('*') || *o == "null"));
    }

    #[tokio::test]
    async fn port_fallback_skips_occupied_port_without_killing_blocker() {
        let blocker = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let blocked_port = blocker.local_addr().unwrap().port();
        let addr = format!("127.0.0.1:{blocked_port}");

        assert!(bind_with_fallback(&addr, false, 5, true).await.is_err());

        let (listener, preferred, actual) = bind_with_fallback(&addr, true, 5, true)
            .await
            .expect("expected fallback port");
        assert_eq!(preferred, blocked_port);
        assert_ne!(actual, blocked_port);
        drop(listener);
        drop(blocker);
    }
}
