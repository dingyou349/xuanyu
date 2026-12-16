//! Local compatibility probes for the reference Python chart and Java services.
use axum::{
    extract::{Extension, Query, Request},
    http::{header, Uri},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use xuanyu_contract::reference_techniques::PD_SYNC_REV;
use serde::Deserialize;
use serde_json::json;

use crate::{storage_api, AppState};

#[derive(Clone)]
pub(crate) struct LaunchProbe {
    nonce: String,
    force_deep_failure: bool,
}

impl LaunchProbe {
    fn new(nonce: &str, force_deep_failure: bool) -> Self {
        Self {
            nonce: nonce
                .chars()
                .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-'))
                .collect(),
            force_deep_failure,
        }
    }

    pub(crate) fn from_environment() -> Self {
        Self::new(
            &std::env::var("XUANYU_LAUNCH_NONCE").unwrap_or_default(),
            std::env::var("XUANYU_IDENTITY_DEEP_FAIL").as_deref() == Ok("1"),
        )
    }

    fn deep_ok(&self, java: bool) -> bool {
        if self.force_deep_failure {
            return false;
        }
        let jd = xuanyu_ephe::julian_day(2000, 1, 1, 12.0, true);
        if (jd - 2_451_545.0).abs() >= 1e-6 || !jd.is_finite() {
            return false;
        }
        if !java {
            return true;
        }
        // Java's probe also checks that the runtime can allocate a small buffer.
        let mut allocation: Vec<u8> = Vec::new();
        if allocation.try_reserve_exact(64 * 1024).is_err() {
            return false;
        }
        allocation.resize(64 * 1024, 0);
        allocation[0] = (jd as u64 & 0xff) as u8;
        allocation[0] == (2_451_545_u64 & 0xff) as u8
    }
}

#[derive(Deserialize)]
struct IdentityQuery {
    deep: Option<String>,
}

async fn identity(
    Extension(probe): Extension<LaunchProbe>,
    uri: Uri,
    Query(query): Query<IdentityQuery>,
) -> impl IntoResponse {
    let java = uri.path() == "/api/v1/reference/java/horosaIdentity";
    let mut response = json!({
        "app": if java { "horosa-backend" } else { "horosa-chart" },
        "proto": 2,
        "nonce": probe.nonce,
    });
    if query.deep.is_some_and(|deep| !deep.is_empty()) {
        response["deep"] = json!(if probe.deep_ok(java) { "ok" } else { "fail" });
    }
    ([(header::CACHE_CONTROL, "no-store")], Json(response))
}

async fn python_chart() -> impl IntoResponse {
    Json(json!({"ok": true, "service": "chart", "pdSyncRev": PD_SYNC_REV}))
}

async fn python_health() -> impl IntoResponse {
    let warm = storage_api::ephemeris_status().await == "ready";
    (
        [(header::CACHE_CONTROL, "no-store")],
        Json(json!({
            "ok": true, "service": "chart", "warm": warm, "pdSyncRev": PD_SYNC_REV,
        })),
    )
}

async fn loopback_only(request: Request, next: Next) -> Response {
    if request.extensions().get::<LaunchProbe>().is_none() {
        return crate::not_found().await.into_response();
    }
    next.run(request).await
}

pub(super) fn router() -> Router<AppState> {
    Router::new()
        .merge(crate::reference_system_clock::router())
        .route("/common/ver", get(crate::reference_maven_version::lookup).post(crate::reference_maven_version::lookup))
        .route("/api/v1/reference/python/chart", get(python_chart))
        .route(
            "/api/v1/reference/python/healthz",
            get(python_health).post(python_health),
        )
        .route(
            "/api/v1/reference/python/horosaIdentity",
            get(identity).post(identity),
        )
        .route("/api/v1/reference/java/horosaIdentity", get(identity))
        .route("/aianalysis/materials/extract", axum::routing::post(crate::ai_material::extract)
            .layer(axum::extract::DefaultBodyLimit::max(crate::ai_material::REQUEST_LIMIT))
            .route_layer(middleware::from_fn(crate::ai_material::admit)))
        .layer(middleware::from_fn(loopback_only))
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::{to_bytes, Body},
        http::{Method, Request, StatusCode},
    };
    use serde_json::Value;
    use tower::ServiceExt;

    async fn call(
        app: &Router,
        method: Method,
        path: &str,
        body: &'static str,
    ) -> (StatusCode, Value) {
        let response = app
            .clone()
            .oneshot(
                Request::builder()
                    .method(method)
                    .uri(path)
                    .header(header::CONTENT_TYPE, "application/json")
                    .body(Body::from(body))
                    .unwrap(),
            )
            .await
            .unwrap();
        let status = response.status();
        let bytes = to_bytes(response.into_body(), 16384).await.unwrap();
        (status, serde_json::from_slice(&bytes).unwrap())
    }

    #[tokio::test]
    async fn runtime_probes_require_a_local_launch() {
        let app = crate::app();
        for path in [
            "/api/v1/reference/python/chart",
            "/api/v1/reference/python/healthz",
            "/api/v1/reference/python/horosaIdentity?deep=1",
            "/api/v1/reference/java/horosaIdentity?deep=1",
        ] {
            assert_eq!(
                call(&app, Method::GET, path, "").await.0,
                StatusCode::NOT_FOUND,
                "{path}"
            );
        }

        let (status, body) = call(
            &app,
            Method::POST,
            "/api/v1/reference/python/chart",
            r#"{"date":"NaN"}"#,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(
            body,
            json!({"ResultCode":0,"Result":{"err":"invalid_date"}})
        );
    }

    #[tokio::test]
    async fn runtime_probes_cover_the_upstream_identity_cases() {
        for (nonce, sanitized, force_fail) in [
            ("abc123-XY_z", "abc123-XY_z", false),
            (r#"ab"c\1<2>3&空 白"#, "abc123", false),
            ("", "", false),
            ("", "", true),
        ] {
            let app = crate::app().layer(Extension(LaunchProbe::new(nonce, force_fail)));
            for (kind, marker) in [("python", "horosa-chart"), ("java", "horosa-backend")] {
                let path = format!("/api/v1/reference/{kind}/horosaIdentity");
                let shallow = json!({"app":marker,"proto":2,"nonce":sanitized});
                assert_eq!(
                    call(&app, Method::GET, &path, "").await,
                    (StatusCode::OK, shallow.clone())
                );
                assert_eq!(
                    call(&app, Method::GET, &format!("{path}?deep="), "").await,
                    (StatusCode::OK, shallow)
                );
                let deep = call(&app, Method::GET, &format!("{path}?deep=1"), "").await;
                assert_eq!(deep.0, StatusCode::OK);
                assert_eq!(deep.1["deep"], if force_fail { "fail" } else { "ok" });
            }
        }
    }
}
