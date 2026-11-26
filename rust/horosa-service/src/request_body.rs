//! Read admitted bodies within a deadline; calculation time is independent.
use axum::{body::{to_bytes, Body}, extract::Request, http::StatusCode, response::{IntoResponse, Response}, Json};
use serde_json::json;
use std::time::Duration;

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
