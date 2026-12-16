use axum::{
    body::to_bytes,
    extract::{Extension, Query, Request},
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use xuanyu_core::dianji::figures::{self, BAD, MAX_BYTES};
use serde::Deserialize;
use serde_json::{json, Value};
use std::path::PathBuf;

const FORBIDDEN: &str = "dianji.figure.forbidden";

#[derive(Clone, Copy)]
pub(crate) struct LocalWrites(pub bool);

#[derive(Deserialize)]
pub(crate) struct FigureKey {
    #[serde(default)]
    book: String,
    #[serde(default)]
    img: String,
}

fn root() -> PathBuf {
    crate::storage::default_data_dir().join("dianji_figures")
}

fn local_origin(headers: &HeaderMap) -> bool {
    let Some(origin) = headers.get(header::ORIGIN) else {
        return true;
    };
    let Ok(origin) = origin.to_str() else {
        return false;
    };
    let origin = origin.trim();
    if origin.is_empty() {
        return true;
    }
    let Ok(url) = reqwest::Url::parse(origin) else {
        return false;
    };
    url.scheme() == "tauri"
        || (matches!(url.scheme(), "http" | "https")
            && matches!(
                url.host_str(),
                Some("localhost" | "127.0.0.1" | "[::1]" | "tauri.localhost")
            ))
}

fn error(code: impl Into<String>) -> Response {
    Json(json!({"err": code.into()})).into_response()
}

async fn blocking<T: IntoResponse + Send + 'static>(
    task: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Response {
    match tokio::task::spawn_blocking(task).await {
        Ok(Ok(value)) => value.into_response(),
        Ok(Err(code)) => error(code),
        Err(_) => error(BAD),
    }
}

pub(crate) async fn status() -> Response {
    blocking(|| figures::status(&root()).map(Json)).await
}

pub(crate) async fn get(
    query: Query<std::collections::HashMap<String, String>>,
    body: Json<Value>,
) -> Response {
    let field = |name| {
        match body.get(name) {
            Some(value) => value.as_str().unwrap_or_default(),
            None => query.get(name).map(String::as_str).unwrap_or_default(),
        }
        .to_owned()
    };
    let key = FigureKey {
        book: field("book"),
        img: field("img"),
    };
    blocking(move || {
        let (data, mime) = figures::get(&root(), &key.book, &key.img)?;
        Ok((
            StatusCode::OK,
            [
                (header::CONTENT_TYPE, mime),
                (header::CACHE_CONTROL, "max-age=31536000, immutable"),
            ],
            data,
        ))
    })
    .await
}

pub(crate) async fn put(
    access: Option<Extension<LocalWrites>>,
    Query(key): Query<FigureKey>,
    request: Request,
) -> Response {
    if !access.is_some_and(|Extension(policy)| policy.0) || !local_origin(request.headers()) {
        return error(FORBIDDEN);
    }
    let Ok(Ok(bytes)) = tokio::time::timeout(
        std::time::Duration::from_secs(15),
        to_bytes(request.into_body(), MAX_BYTES),
    )
    .await
    else {
        return error(BAD);
    };
    blocking(move || figures::put(&root(), &key.book, &key.img, &bytes).map(Json)).await
}

pub(crate) async fn remove(access: Option<Extension<LocalWrites>>, headers: HeaderMap) -> Response {
    if !access.is_some_and(|Extension(policy)| policy.0) || !local_origin(&headers) {
        return error(FORBIDDEN);
    }
    blocking(|| figures::remove(&root()).map(Json)).await
}
