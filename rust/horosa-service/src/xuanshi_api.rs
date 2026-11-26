//! Read-only XuanShi queries shared with the native command.
use axum::{extract::{rejection::{JsonRejection, QueryRejection}, Extension, Path, Query, Request}, http::StatusCode,
    middleware::Next, response::{IntoResponse, Response}, Json};
use serde_json::{json, Value};
use std::{collections::HashMap, sync::{Arc, OnceLock}};
use tokio::sync::{OwnedSemaphorePermit, Semaphore};

// Each query may scan the reference text bundles. Keep blocking work off the
// async runtime and bound simultaneous full-text scans.
const MAX_QUERIES: usize = 4;

fn queries() -> &'static Arc<Semaphore> {
    static QUERIES: OnceLock<Arc<Semaphore>> = OnceLock::new();
    QUERIES.get_or_init(|| Arc::new(Semaphore::new(MAX_QUERIES)))
}
type Admission = Arc<OwnedSemaphorePermit>;

#[cfg(test)]
#[derive(Clone)]
struct TestCapacity(Arc<Semaphore>);

#[cfg(test)]
pub(crate) fn with_isolated_admission(app: axum::Router) -> axum::Router {
    app.layer(Extension(TestCapacity(Arc::new(Semaphore::new(MAX_QUERIES)))))
}

/// Admit before reading JSON. A cancelled request cannot release a permit still
/// held by its running blocking query, and excess bodies never enter a queue.
pub(crate) async fn admit(mut request: Request, next: Next) -> Response {
    let limit = queries();
    #[cfg(test)]
    let limit = request.extensions().get::<TestCapacity>().map_or(limit, |local| &local.0);
    let permit = match limit.clone().try_acquire_owned() {
        Ok(permit) => Arc::new(permit),
        Err(_) => return (StatusCode::TOO_MANY_REQUESTS, Json(json!({"code":"XUANSHI_BUSY","message":"玄学史查询繁忙，请稍后重试"}))).into_response(),
    };
    request.extensions_mut().insert(permit.clone());
    let limit = 64 * 1024;
    let response = match crate::request_body::read(request, limit).await {
        Ok(request) => next.run(request).await,
        Err(response) => response,
    };
    drop(permit);
    response
}

pub(crate) async fn query(Path(action): Path<String>,
    query: Result<Query<HashMap<String, String>>, QueryRejection>,
    Extension(permit): Extension<Admission>,
    body: Result<Json<Value>, JsonRejection>) -> Response {
    let Json(payload) = match body {
        Ok(value) => value,
        Err(error) => return super::json_rejection_response(error),
    };
    if !payload.is_object() {
        return (StatusCode::BAD_REQUEST, Json(json!({"code":"INVALID_INPUT","message":"玄学史请求必须是 JSON 对象"}))).into_response();
    }
    let Query(query) = match query {
        Ok(query) => query,
        Err(error) => return (StatusCode::BAD_REQUEST, Json(json!({"code":"INVALID_INPUT","message":error.body_text()}))).into_response(),
    };
    let mut combined: serde_json::Map<String, Value> = query.into_iter().map(|(key, value)| (key, Value::String(value))).collect();
    combined.extend(payload.as_object().unwrap().clone());
    let result = tokio::task::spawn_blocking(move || {
        let _permit = permit;
        horosa_core::xuanshi::handle_xuanshi_rpc(&action, &Value::Object(combined))
    }).await;
    match result {
        Ok(Ok(value)) => (StatusCode::OK, Json(value)).into_response(),
        Ok(Err(message)) if message.contains("未知 action") || message.contains("检索参数") || message.contains("必须是 JSON 对象") =>
            (StatusCode::BAD_REQUEST, Json(json!({"code":"INVALID_INPUT","message":message}))).into_response(),
        Ok(Err(message)) => (StatusCode::SERVICE_UNAVAILABLE, Json(json!({"code":"XUANSHI_UNAVAILABLE","message":message}))).into_response(),
        Err(_) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"code":"ENGINE_ERROR","message":"玄学史查询未能完成"}))).into_response(),
    }
}
