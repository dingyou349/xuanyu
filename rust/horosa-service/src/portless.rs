//! Restricted in-process access to the same SQLite handlers used by the HTTP service.

use axum::{body::{to_bytes, Body}, http::{header, Method, Request}};
use serde::Serialize;
use serde_json::{json, Value};
use tower::ServiceExt;

use crate::{app_with_storage, storage::Storage};

const MAX_BRIDGE_BYTES: usize = 64 * 1024 * 1024;

#[derive(Debug, Serialize)]
pub struct LocalResponse {
    pub status: u16,
    pub data: Value,
}

#[derive(Clone)]
pub struct PortlessLocalApi {
    router: axum::Router,
}

impl PortlessLocalApi {
    pub fn new(storage: Storage) -> Self {
        Self { router: app_with_storage(storage) }
    }

    pub async fn request(&self, method: &str, path: &str, body: Option<Value>) -> Result<LocalResponse, String> {
        let route = path.split_once('?').map_or(path, |(route, _)| route);
        let permitted = matches!(route, "/health" | "/archives" | "/profiles" | "/tags")
            || route.starts_with("/archives/")
            || route.starts_with("/profiles/")
            || route.starts_with("/backups/");
        if !permitted || route.contains('%') || route.contains('\\') || path.contains('#')
            || route.split('/').any(|part| part == "." || part == "..") {
            return Err("仅允许访问本机档案与资料接口".into());
        }
        let method = match method {
            "GET" => Method::GET,
            "POST" => Method::POST,
            "PUT" => Method::PUT,
            "PATCH" => Method::PATCH,
            "DELETE" => Method::DELETE,
            _ => return Err("不支持的本机请求方法".into()),
        };
        let mut builder = Request::builder().method(method).uri(format!("/api/v1{path}"));
        let bytes = if let Some(body) = body {
            let bytes = serde_json::to_vec(&body).map_err(|error| format!("请求数据无效: {error}"))?;
            if bytes.len() > MAX_BRIDGE_BYTES { return Err("本机请求数据过大".into()); }
            builder = builder.header(header::CONTENT_TYPE, "application/json");
            bytes
        } else {
            Vec::new()
        };
        let request = builder.body(Body::from(bytes)).map_err(|_| "本机请求路径无效")?;
        let response = self.router.clone().oneshot(request).await.expect("axum Router is infallible");
        let status = response.status().as_u16();
        let bytes = to_bytes(response.into_body(), MAX_BRIDGE_BYTES).await.map_err(|_| "本机响应数据过大")?;
        let data = if bytes.is_empty() {
            Value::Null
        } else {
            serde_json::from_slice(&bytes).unwrap_or_else(|_| json!({"message": format!("本机接口返回错误 ({status})")}))
        };
        Ok(LocalResponse { status, data })
    }
}
