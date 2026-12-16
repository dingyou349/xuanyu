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
pub(crate) async fn admit(request: Request, next: Next) -> Response {
    let limit = queries();
    #[cfg(test)]
    let local_limit = request.extensions().get::<TestCapacity>().map(|local| Arc::clone(&local.0));
    #[cfg(test)]
    let limit = local_limit.as_ref().unwrap_or(limit);
    crate::request_body::admit_with_limit(
        request,
        next,
        limit,
        "XUANSHI_BUSY",
        "玄学史查询繁忙，请稍后重试",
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
        "玄学史请求必须是 JSON 对象",
        "玄学史查询未能完成",
        move |payload| xuanyu_core::xuanshi::handle_xuanshi_rpc(&action, &payload),
    )
    .await
    {
        Ok(response) => response,
        Err(message) if message.contains("未知 action") || message.contains("检索参数") || message.contains("必须是 JSON 对象") =>
            (StatusCode::BAD_REQUEST, Json(json!({"code":"INVALID_INPUT","message":message}))).into_response(),
        Err(message) => (StatusCode::SERVICE_UNAVAILABLE, Json(json!({"code":"XUANSHI_UNAVAILABLE","message":message}))).into_response(),
    }
}
