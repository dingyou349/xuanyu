//! HTTP admission and transport for the shared reference-technique controller.
use axum::{
    extract::{
        rejection::{JsonRejection, QueryRejection},
        DefaultBodyLimit, Extension, Query, Request,
    },
    http::{StatusCode, Uri},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde_json::{json, Map, Value};
use std::{
    collections::HashMap,
    sync::{Arc, OnceLock},
};
use tokio::sync::{OwnedSemaphorePermit, Semaphore};

use crate::AppState;

pub use horosa_contract::reference_techniques::{dispatch, envelope};
use horosa_contract::reference_techniques::{accepts_non_object, is_scan, merge_query, INVALID_OBJECT};

// Do not queue bodies or perform Swiss/reference work on an async worker.
// Keeping the permit in the blocking closure also covers client cancellation.
const MAX_CALCULATIONS: usize = 4;

fn capacity() -> &'static Arc<Semaphore> {
    static CAPACITY: OnceLock<Arc<Semaphore>> = OnceLock::new();
    CAPACITY.get_or_init(|| Arc::new(Semaphore::new(MAX_CALCULATIONS)))
}
pub(crate) type Admission = Arc<OwnedSemaphorePermit>;

#[cfg(test)]
#[derive(Clone)]
struct TestCapacity(Arc<Semaphore>);

#[cfg(test)]
pub(crate) fn with_isolated_admission(app: Router) -> Router {
    app.layer(Extension(TestCapacity(Arc::new(Semaphore::new(MAX_CALCULATIONS)))))
}

pub(crate) async fn admit(mut request: Request, next: Next) -> Response {
    let limit = capacity();
    #[cfg(test)]
    let limit = request.extensions().get::<TestCapacity>().map_or(limit, |local| &local.0);
    let permit = match limit.clone().try_acquire_owned() {
        Ok(permit) => Arc::new(permit),
        Err(_) => {
            return (
                StatusCode::TOO_MANY_REQUESTS,
                Json(json!({"code":"ENGINE_BUSY","message":"计算繁忙，请稍后重试"})),
            )
                .into_response()
        }
    };
    request.extensions_mut().insert(permit.clone());
    let limit = if request.uri().path() == "/api/v1/predict/native" { 8 * 1024 * 1024 } else { 1024 * 1024 };
    let response = match crate::request_body::read(request, limit).await {
        Ok(request) => next.run(request).await,
        Err(response) => response,
    };
    drop(permit);
    response
}

pub(crate) async fn compute(endpoint: String, params: Value, permit: Admission) -> Response {
    let joined = tokio::task::spawn_blocking(move || {
        let _permit = permit;
        dispatch(&endpoint, &params).map(|result| envelope(&endpoint, result))
    })
    .await;
    let (status, body) = match joined {
        Ok(Some(result)) => result,
        Ok(None) => (404, json!({"code":"NOT_FOUND"})),
        Err(_) => (
            500,
            json!({"code":"ENGINE_ERROR","message":"计算任务未能完成"}),
        ),
    };
    (
        StatusCode::from_u16(status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR),
        Json(body),
    )
        .into_response()
}

fn endpoint(uri: &Uri) -> &str {
    uri.path().strip_prefix("/api/v1/").unwrap_or("")
}

async fn post_route(
    uri: Uri,
    query: Result<Query<HashMap<String, String>>, QueryRejection>,
    Extension(permit): Extension<Admission>,
    body: Result<Json<Value>, JsonRejection>,
) -> Response {
    let Json(payload) = match body {
        Ok(body) => body,
        Err(error) => return crate::json_rejection_response(error),
    };
    let endpoint = endpoint(&uri).to_owned();
    let payload = if !payload.is_object() && is_scan(&endpoint) {
        json!({})
    } else {
        payload
    };
    if !payload.is_object() && accepts_non_object(&endpoint) {
        return compute(endpoint, payload, permit).await;
    }
    let Some(body) = payload.as_object() else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"code":"INVALID_INPUT","message":INVALID_OBJECT})),
        )
            .into_response();
    };
    let Query(query) = match query {
        Ok(query) => query,
        Err(error) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({"code":"INVALID_INPUT","message":error.body_text()})),
            )
                .into_response()
        }
    };
    let params = merge_query(&endpoint, body.clone(), query);
    compute(endpoint, params, permit).await
}

async fn get_route(
    uri: Uri,
    query: Result<Query<HashMap<String, String>>, QueryRejection>,
    Extension(permit): Extension<Admission>,
) -> Response {
    let Query(query) = match query {
        Ok(query) => query,
        Err(error) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({"code":"INVALID_INPUT","message":error.body_text()})),
            )
                .into_response()
        }
    };
    let endpoint = endpoint(&uri).to_owned();
    let params = merge_query(&endpoint, Map::new(), query);
    compute(endpoint, params, permit).await
}

/// Explicit versioned routes; no wildcard can accidentally expose another
/// native capability. The three read-only directories also support GET.
pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/v1/reference/python/india/chart", post(post_route))
        .route("/api/v1/reference/python/india/rectify", post(post_route))
        .route("/api/v1/reference/java/india/chart", post(post_route))
        .route("/api/v1/reference/java/india/rectify", post(post_route))
        .route("/api/v1/reference/python/electionscan/scan", post(post_route))
        .route("/api/v1/reference/python/electionscan/explain", post(post_route))
        .route("/api/v1/reference/python/electionscan/conditiontypes", get(get_route).post(post_route))
        .route("/api/v1/reference/python/indiaelectionscan/scan", post(post_route))
        .route("/api/v1/reference/python/indiaelectionscan/explain", post(post_route))
        .route("/api/v1/reference/python/indiaelectionscan/conditiontypes", get(get_route).post(post_route))
        .route("/api/v1/reference/python/qizhengelectionscan/scan", post(post_route))
        .route("/api/v1/reference/python/qizhengelectionscan/explain", post(post_route))
        .route("/api/v1/reference/python/qizhengelectionscan/conditiontypes", get(get_route).post(post_route))
        .route("/api/v1/reference/python/beiji/pan", post(post_route))
        .route("/api/v1/reference/python/chunzi/pan", post(post_route))
        .route("/api/v1/reference/python/fendjing/pan", post(post_route))
        .route("/api/v1/reference/python/geomancy/reading", post(post_route))
        .route("/api/v1/reference/python/jingjue/pan", post(post_route))
        .route("/api/v1/reference/python/jinkou/pan", post(post_route))
        .route("/api/v1/reference/python/nanji/pan", post(post_route))
        .route("/api/v1/reference/python/shaozi/pan", post(post_route))
        .route("/api/v1/reference/python/shenyishu/pan", post(post_route))
        .route("/api/v1/reference/python/taixuan/pan", post(post_route))
        .route("/api/v1/reference/python/taiyi/pan", post(post_route))
        .route("/api/v1/reference/python/tieban/pan", post(post_route))
        .route("/api/v1/reference/python/wangji/pan", post(post_route))
        .route("/api/v1/reference/python/wuzhao/pan", post(post_route))
        .route("/api/v1/reference/python/xianqin/pan", post(post_route))
        .route("/api/v1/reference/python/qizhengkin/pan", post(post_route))
        .route("/api/v1/reference/python/qimen/pan", post(post_route))
        .route("/api/v1/reference/python/cetian/pan", post(post_route))
        .route("/api/v1/reference/python/qizhengelection/pan", post(post_route))
        .route("/api/v1/reference/python/qizhengelection/eclipses", post(post_route))
        .route("/api/v1/reference/python/qizhengelection/azimuthsearch", post(post_route))
        .route("/api/v1/reference/python/cetian/texts", post(post_route))
        .route("/api/v1/reference/java/common/inversebazi", post(post_route))
        .route("/api/v1/reference/java/bazi/birth", post(post_route))
        .route("/api/v1/reference/java/bazi/direct", post(post_route))
        .route("/api/v1/reference/java/ziwei/luck", post(post_route))
        .route("/api/v1/reference/java/liureng/gods", post(post_route))
        .route("/api/v1/reference/java/liureng/runyear", post(post_route))
        .route("/api/v1/reference/java/qizheng/moira", post(post_route))
        .route("/api/v1/reference/java/common/gong12", post(post_route))
        .route("/api/v1/reference/java/common/gong12gods", post(post_route))
        .route("/api/v1/reference/java/ziwei/rules", post(post_route))
        .route("/api/v1/reference/java/ziwei/birth", post(post_route))
        .route("/api/v1/reference/python/jdn/date", post(post_route))
        .route("/api/v1/reference/python/jdn/num", post(post_route))
        .route("/api/v1/reference/python/germany/midpoint", post(post_route))
        .route("/api/v1/reference/python/modern/relative", post(post_route))
        .route("/api/v1/reference/python/chart3d/state", post(post_route))
        .route("/api/v1/reference/python/planetarium/state", post(post_route))
        .route("/api/v1/reference/java/jdn/date", post(post_route))
        .route("/api/v1/reference/java/jdn/num", post(post_route))
        .route("/api/v1/reference/java/germany/midpoint", post(post_route))
        .route("/api/v1/reference/java/modern/relative", post(post_route))
        .route("/api/v1/reference/java/chart3d/state", post(post_route))
        .route("/api/v1/reference/java/planetarium/state", post(post_route))
        .route("/api/v1/jdn/date", post(post_route))
        .route("/api/v1/jdn/python/date", post(post_route))
        .route("/api/v1/jdn/num", post(post_route))
        .route("/api/v1/predict/profection", post(post_route))
        .route("/api/v1/predict/solararc", post(post_route))
        .route("/api/v1/predict/java/pd", post(post_route))
        .route("/api/v1/predict/python/pd", post(post_route))
        .route("/api/v1/predict/python/zr", post(post_route))
        .route("/api/v1/modern/python/relative", post(post_route))
        .route("/api/v1/calc/python/azimuth", post(post_route))
        .route("/api/v1/calc/python/cotrans", post(post_route))
        .route("/api/v1/planetarium/python/state", post(post_route))
        .route("/api/v1/germany/midpoint", post(post_route))
        .route("/api/v1/germany/python/midpoint", post(post_route))
        .route("/api/v1/cetian/pan", post(post_route))
        .route("/api/v1/predict/python/profection", post(post_route))
        .route("/api/v1/predict/python/solararc", post(post_route))
        .route("/api/v1/predict/python/planetaryarc", post(post_route))
        .route("/api/v1/modern/relative", post(post_route))
        .route("/api/v1/liureng/gods", post(post_route))
        .route("/api/v1/predict/zr", post(post_route))
        .route("/api/v1/predict/pd", post(post_route))
        .route("/api/v1/qimen/pan", post(post_route))
        .route("/api/v1/liureng/runyear", post(post_route))
        .route("/api/v1/qizheng/moira", post(post_route))
        .route("/api/v1/chart3d/state", post(post_route))
        .route("/api/v1/chart3d/python/state", post(post_route))
        .route("/api/v1/calc/azimuth", post(post_route))
        .route("/api/v1/calc/cotrans", post(post_route))
        .route("/api/v1/ziwei/luck", post(post_route))
        .route("/api/v1/ziwei/rules", get(get_route).post(post_route))
        .route("/api/v1/bazi/birth", post(post_route))
        .route("/api/v1/common/inversebazi", post(post_route))
        .route("/api/v1/common/pithy", get(get_route).post(post_route))
        .route("/api/v1/common/naying", get(get_route).post(post_route))
        .route("/api/v1/gua/desc", post(post_route))
        .route("/api/v1/gua/meiyi", post(post_route))
        .route("/api/v1/wangji/classic", post(post_route))
        .route("/api/v1/wangji/xinyi", post(post_route))
        .route("/api/v1/geomancy/catalog", post(post_route))
        .route("/api/v1/jieqi/year", post(post_route))
        .route("/api/v1/jieqi/python/year", post(post_route))
        .route("/api/v1/jieqi/birth", post(post_route))
        .route("/api/v1/jieqi/python/birth", post(post_route))
        .route("/api/v1/jieqi/nongli", post(post_route))
        .route("/api/v1/jieqi/python/nongli", post(post_route))
        .route("/api/v1/nongli/time", post(post_route))
        .route("/api/v1/calendar/month", post(post_route))
        .route("/api/v1/astroextra/ashtakoota", post(post_route))
        .route("/api/v1/astroextra/java/analysis", post(post_route))
        .route("/api/v1/astroextra/java/ashtakoota", post(post_route))
        .route("/api/v1/astroextra/java/babylontables", post(post_route))
        .route("/api/v1/astroextra/java/barbault", post(post_route))
        .route("/api/v1/astroextra/java/bezzafigure", post(post_route))
        .route("/api/v1/astroextra/java/chartdetails", post(post_route))
        .route("/api/v1/astroextra/java/draconic", post(post_route))
        .route("/api/v1/astroextra/java/eclipsedetail", post(post_route))
        .route("/api/v1/astroextra/java/ephemeris", post(post_route))
        .route("/api/v1/astroextra/java/greatconj", post(post_route))
        .route("/api/v1/astroextra/java/harmonic", post(post_route))
        .route("/api/v1/astroextra/java/jaynesprog", post(post_route))
        .route("/api/v1/astroextra/java/jayprofection", post(post_route))
        .route("/api/v1/astroextra/java/michon", post(post_route))
        .route("/api/v1/astroextra/java/mundanecycles", post(post_route))
        .route("/api/v1/astroextra/java/neroman", post(post_route))
        .route("/api/v1/astroextra/java/planetcycles", post(post_route))
        .route("/api/v1/astroextra/java/planetreturn", post(post_route))
        .route("/api/v1/astroextra/java/prenatal_syzygy", post(post_route))
        .route("/api/v1/astroextra/java/progressions", post(post_route))
        .route("/api/v1/astroextra/java/relative", post(post_route))
        .route("/api/v1/astroextra/java/relocation", post(post_route))
        .route("/api/v1/astroextra/java/returns", post(post_route))
        .route("/api/v1/astroextra/java/timelords", post(post_route))
        .route("/api/v1/astroextra/java/transformchart", post(post_route))
        .route("/api/v1/astroextra/java/transitevents", post(post_route))
        .route("/api/v1/astroextra/java/zhufang", post(post_route))
        .route("/api/v1/astroextra/java/zodiacsystems", post(post_route))
        .route("/api/v1/astroextra/python/analysis", post(post_route))
        .route("/api/v1/astroextra/python/ashtakoota", post(post_route))
        .route("/api/v1/astroextra/python/babylontables", post(post_route))
        .route("/api/v1/astroextra/python/barbault", post(post_route))
        .route("/api/v1/astroextra/python/bezzafigure", post(post_route))
        .route("/api/v1/astroextra/python/chartdetails", post(post_route))
        .route("/api/v1/astroextra/python/draconic", post(post_route))
        .route("/api/v1/astroextra/python/eclipsedetail", post(post_route))
        .route("/api/v1/astroextra/python/ephemeris", post(post_route))
        .route("/api/v1/astroextra/python/greatconj", post(post_route))
        .route("/api/v1/astroextra/python/harmonic", post(post_route))
        .route("/api/v1/astroextra/python/jaynesprog", post(post_route))
        .route("/api/v1/astroextra/python/jayprofection", post(post_route))
        .route("/api/v1/astroextra/python/michon", post(post_route))
        .route("/api/v1/astroextra/python/mundanecycles", post(post_route))
        .route("/api/v1/astroextra/python/neroman", post(post_route))
        .route("/api/v1/astroextra/python/planetcycles", post(post_route))
        .route("/api/v1/astroextra/python/planetreturn", post(post_route))
        .route("/api/v1/astroextra/python/prenatal_syzygy", post(post_route))
        .route("/api/v1/astroextra/python/progressions", post(post_route))
        .route("/api/v1/astroextra/python/relative", post(post_route))
        .route("/api/v1/astroextra/python/relocation", post(post_route))
        .route("/api/v1/astroextra/python/returns", post(post_route))
        .route("/api/v1/astroextra/python/timelords", post(post_route))
        .route("/api/v1/astroextra/python/transformchart", post(post_route))
        .route("/api/v1/astroextra/python/transitevents", post(post_route))
        .route("/api/v1/astroextra/python/zhufang", post(post_route))
        .route("/api/v1/astroextra/python/zodiacsystems", post(post_route))
        .route("/api/v1/predict/td", post(post_route))
        .route("/api/v1/planetarium/state", post(post_route))
        .route("/api/v1/cetian/texts", get(get_route).post(post_route))
        .route("/api/v1/qizhengelection/pan", post(post_route))
        .route("/api/v1/qizhengelection/eclipses", post(post_route))
        .route("/api/v1/qizhengelection/azimuthsearch", post(post_route))
        .route("/api/v1/qizhengelectionscan/scan", post(post_route))
        .route("/api/v1/qizhengelectionscan/explain", post(post_route))
        .route(
            "/api/v1/qizhengelectionscan/conditiontypes",
            get(get_route).post(post_route),
        )
        .route("/api/v1/qizheng/election/pan", post(post_route))
        .route("/api/v1/qizheng/election/eclipses", post(post_route))
        .route("/api/v1/qizheng/election/azimuth-search", post(post_route))
        .route("/api/v1/qizheng/election/scan", post(post_route))
        .route("/api/v1/qizheng/election/explain", post(post_route))
        .route(
            "/api/v1/qizheng/election/conditiontypes",
            get(get_route).post(post_route),
        )
        .layer(DefaultBodyLimit::max(1024 * 1024))
        .layer(middleware::from_fn(admit))
}
