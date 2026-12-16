//! Read admitted bodies within a deadline; calculation time is independent.
use axum::{
    body::{to_bytes, Body},
    extract::{
        rejection::{JsonRejection, QueryRejection},
        Query, Request,
    },
    http::StatusCode,
    middleware::Next,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::{json, Value};
use std::{collections::HashMap, sync::Arc, time::Duration};
use tokio::sync::{OwnedSemaphorePermit, Semaphore};

pub(crate) async fn read(request: Request, limit: usize) -> Result<Request, Response> {
    let (parts, body) = request.into_parts();
    match tokio::time::timeout(Duration::from_secs(15), to_bytes(body, limit)).await {
        Ok(Ok(bytes)) => Ok(Request::from_parts(parts, Body::from(bytes))),
        Ok(Err(error)) => {
            use std::error::Error;
            let oversized = error.source().is_some_and(|source| source.is::<http_body_util::LengthLimitError>());
            let status = if oversized { StatusCode::PAYLOAD_TOO_LARGE } else { StatusCode::BAD_REQUEST };
            Err((status, Json(json!({"code":"INVALID_INPUT","message":error.to_string()}))).into_response())
        }
        Err(_) => Err((StatusCode::REQUEST_TIMEOUT, Json(json!({"code":"REQUEST_TIMEOUT","message":"请求内容读取超时"}))).into_response()),
    }
}

/// Acquire a concurrency permit before reading a bounded request body so blocked
/// handlers never queue unbounded payloads on the async runtime.
pub(crate) async fn admit_with_limit(
    mut request: Request,
    next: Next,
    limit: &Arc<Semaphore>,
    busy_code: &'static str,
    busy_message: &'static str,
) -> Response {
    let permit = match limit.clone().try_acquire_owned() {
        Ok(permit) => Arc::new(permit),
        Err(_) => {
            return (
                StatusCode::TOO_MANY_REQUESTS,
                Json(json!({"code": busy_code, "message": busy_message})),
            )
                .into_response()
        }
    };
    request.extensions_mut().insert(permit.clone());
    let response = match read(request, 64 * 1024).await {
        Ok(request) => next.run(request).await,
        Err(response) => response,
    };
    drop(permit);
    response
}

/// Merge query parameters with a JSON object body and run a blocking RPC handler
/// while holding the admission permit. Returns `Err(domain_error)` only for
/// handler-returned error strings so callers can apply route-specific codes.
pub(crate) async fn run_json_rpc<F>(
    query: Result<Query<HashMap<String, String>>, QueryRejection>,
    permit: Arc<OwnedSemaphorePermit>,
    body: Result<Json<Value>, JsonRejection>,
    non_object_message: &'static str,
    engine_error_message: &'static str,
    handler: F,
) -> Result<Response, String>
where
    F: FnOnce(Value) -> Result<Value, String> + Send + 'static,
{
    let Json(payload) = match body {
        Ok(value) => value,
        Err(error) => return Ok(crate::json_rejection_response(error)),
    };
    let Some(object) = payload.as_object() else {
        return Ok((
            StatusCode::BAD_REQUEST,
            Json(json!({"code":"INVALID_INPUT","message":non_object_message})),
        )
            .into_response());
    };
    let Query(query) = match query {
        Ok(query) => query,
        Err(error) => {
            return Ok((
                StatusCode::BAD_REQUEST,
                Json(json!({"code":"INVALID_INPUT","message":error.body_text()})),
            )
                .into_response())
        }
    };
    let mut combined: serde_json::Map<String, Value> =
        query.into_iter().map(|(key, value)| (key, Value::String(value))).collect();
    combined.extend(object.clone());
    let result = tokio::task::spawn_blocking(move || {
        let _permit = permit;
        handler(Value::Object(combined))
    })
    .await;
    match result {
        Ok(Ok(value)) => Ok((StatusCode::OK, Json(value)).into_response()),
        Ok(Err(message)) => Err(message),
        Err(_) => Ok((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"code":"ENGINE_ERROR","message":engine_error_message})),
        )
            .into_response()),
    }
}
