// Local synthetic browser preview: calculation only, no storage routes.
use axum::{http::StatusCode, routing::post, Json, Router};
use serde_json::{json, Value};

async fn calculate(Json(body): Json<Value>) -> (StatusCode, Json<Value>) {
    if body["kind"] != "geomancy" { return (StatusCode::FORBIDDEN, Json(json!({"code":"PREVIEW_ONLY"}))); }
    let (status, result) = horosa_service::calculate_v1(&body, (2026, 11, 6));
    (StatusCode::from_u16(status).unwrap(), Json(result))
}
async fn legacy(Json(body): Json<Value>) -> (StatusCode, Json<Value>) {
    if body["kind"] != "geomancy" { return (StatusCode::FORBIDDEN, Json(json!({"code":"PREVIEW_ONLY"}))); }
    let (status, result) = horosa_service::calculate(&body);
    (StatusCode::from_u16(status).unwrap(), Json(result))
}

#[tokio::main]
async fn main() {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:8101").await.expect("preview port");
    axum::serve(listener, Router::new().route("/api/v1/calculate", post(calculate))
        .route("/api/v1/charts/calculate", post(legacy))).await.expect("preview");
}
