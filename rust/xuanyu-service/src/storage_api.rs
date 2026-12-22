//! HTTP surface for the SQLite archive/profile store.

use crate::storage::archives::{ArchiveListQuery, DEFAULT_PAGE, MAX_PAGE, MAX_TAG_FILTERS};
use crate::storage::backup_xlsx;
use crate::storage::import::parse_envelope;
use crate::storage::validate::{is_uuid, MAX_IMPORT_BYTES};
use crate::storage::StoreError;
use crate::AppState;
use axum::{
    extract::{Path, Query, Request, State},
    http::{header, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::time::Duration;
use tokio::sync::Semaphore;

// A timed-out probe may still be waiting for the native lock. Allow only one
// such worker at a time so repeated health checks cannot accumulate threads.
static EPHEMERIS_HEALTH_PROBE: Semaphore = Semaphore::const_new(1);
const MAX_TAG_LEN: usize = 64;

#[cfg(test)]
#[path = "engine_readiness_tests.rs"]
mod engine_readiness_tests;

#[derive(Debug, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ArchiveQueryParams {
    search: Option<String>,
    record_type: Option<String>,
    kind: Option<String>,
    trash: Option<bool>,
    tags: Option<String>,
    group: Option<String>,
    pinned: Option<bool>,
    limit: Option<i64>,
    offset: Option<i64>,
    #[allow(dead_code)]
    cursor: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ProfilesBody {
    profiles: Vec<Value>,
}

#[derive(Debug, Deserialize)]
pub struct ConditionalProfilesBody {
    expected: Vec<Value>,
    profiles: Vec<Value>,
}

fn error_body(code: &str, message: &str) -> Response {
    (
        StatusCode::BAD_REQUEST,
        Json(json!({"code": code, "message": message})),
    )
        .into_response()
}

pub fn storage_error(error: StoreError) -> Response {
    match error {
        StoreError::Invalid(message) => error_body("INVALID_INPUT", &message),
        StoreError::ExportLimit => (
            StatusCode::PAYLOAD_TOO_LARGE,
            Json(json!({"code":"EXPORT_LIMIT_EXCEEDED","message":error.to_string()})),
        )
            .into_response(),
        StoreError::BackupNotRestorable(message) => (
            StatusCode::CONFLICT,
            Json(json!({"code":"BACKUP_NOT_RESTORABLE","message":message})),
        )
            .into_response(),
        StoreError::NotFound(what) => (
            StatusCode::NOT_FOUND,
            Json(json!({"code": "NOT_FOUND", "message": format!("{what} not found")})),
        )
            .into_response(),
        StoreError::SaveConflict => (
            StatusCode::CONFLICT,
            Json(json!({"code": "SAVE_CONFLICT", "message": error.to_string()})),
        )
            .into_response(),
        StoreError::SaveDeleted => (
            StatusCode::CONFLICT,
            Json(json!({"code": "SAVE_DELETED", "message": error.to_string()})),
        )
            .into_response(),
        StoreError::Conflict(message) => (
            StatusCode::CONFLICT,
            Json(json!({"code": "IMPORT_CONFLICT", "message": message})),
        )
            .into_response(),
        StoreError::VersionConflict { revision } => (
            StatusCode::CONFLICT,
            Json(json!({"code": "VERSION_CONFLICT", "message": error.to_string(), "revision": revision})),
        )
            .into_response(),
        StoreError::StorageNotReady => (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({"code": "STORAGE_NOT_READY", "message": "SQLite storage is not available"})),
        )
            .into_response(),
        StoreError::Db(error) => {
            let raw = error.to_string();
            eprintln!("xuanyu-service storage db error: {raw}");
            if raw.contains("database is locked") || raw.contains("database is busy") {
                (
                    StatusCode::SERVICE_UNAVAILABLE,
                    Json(json!({"code": "DB_BUSY", "message": "本地存储正忙，请稍后重试"})),
                )
                    .into_response()
            } else {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({"code": "DB_ERROR", "message": "本地存储操作失败，请稍后重试"})),
                )
                    .into_response()
            }
        }
    }
}

pub(crate) fn storage(state: &AppState) -> Result<&crate::storage::Storage, Response> {
    state
        .storage
        .as_ref()
        .ok_or_else(|| storage_error(StoreError::StorageNotReady))
}

fn has_json_content_type(headers: &axum::http::HeaderMap) -> bool {
    let Some(raw) = headers.get(header::CONTENT_TYPE).and_then(|v| v.to_str().ok()) else {
        return false;
    };
    let essence = raw.split(';').next().unwrap_or("").trim();
    essence.eq_ignore_ascii_case("application/json")
        || essence.to_ascii_lowercase().ends_with("+json")
}

async fn read_json(request: Request, limit: usize) -> Result<Value, Response> {
    if !has_json_content_type(request.headers()) {
        return Err((
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            Json(json!({"code": "UNSUPPORTED_MEDIA_TYPE", "message": "Content-Type must be application/json"})),
        )
            .into_response());
    }
    let bytes = tokio::time::timeout(
        Duration::from_secs(30),
        axum::body::to_bytes(request.into_body(), limit),
    )
    .await
    .map_err(|_| {
        (
            StatusCode::REQUEST_TIMEOUT,
            Json(json!({"code": "REQUEST_TIMEOUT", "message": "request body read timed out"})),
        )
            .into_response()
    })?
    .map_err(|_| {
        (
            StatusCode::PAYLOAD_TOO_LARGE,
            Json(json!({"code": "IMPORT_LIMIT_EXCEEDED", "message": "backup exceeds 50 MiB"})),
        )
            .into_response()
    })?;
    serde_json::from_slice(&bytes).map_err(|error| {
        (
            StatusCode::BAD_REQUEST,
            Json(json!({"code": "BACKUP_INVALID", "message": format!("backup contains malformed JSON: {error}")})),
        )
            .into_response()
    })
}

pub async fn health(State(state): State<AppState>) -> Json<Value> {
    let storage = match &state.storage {
        Some(storage) => json!({
            "engine": "sqlite",
            "ready": true,
            "path": storage.path().map(|path| path.display().to_string()),
            "id": storage.device_id().await.ok(),
        }),
        None => json!({"engine": "none", "ready": false}),
    };
    Json(json!({
        "status": "UP",
        "apiVersion": "v1",
        "coreVersion": "rust-engine",
        "coreConfigured": true,
        "storage": storage,
        "features": if state.storage.is_some() {
            json!(["archives", "profiles", "backup-import", "archive-versions"])
        } else {
            json!([])
        },
    }))
}

pub async fn live() -> Json<Value> {
    Json(json!({
        "status": "UP",
        "liveness": true,
        "apiVersion": "v1",
    }))
}

pub(crate) async fn ephemeris_status() -> &'static str {
    // A Julian day needs no ephemeris files, so it cannot establish that the
    // calculation engine is usable after startup or an update. Probe the same
    // packaged data and reject Swiss's analytical fallback, as chart calls do.
    // The session owns a blocking native lock; keep it off Tokio workers.
    let deadline = tokio::time::Instant::now() + Duration::from_secs(1);
    match tokio::time::timeout_at(deadline, EPHEMERIS_HEALTH_PROBE.acquire()).await {
        Ok(Ok(permit)) => {
            let probe = tokio::task::spawn_blocking(move || {
                let _permit = permit;
                let Ok(session) = xuanyu_ephe::EphemerisSession::new(None) else {
                    return false;
                };
                let jd = xuanyu_ephe::julian_day(2000, 1, 1, 12.0, true);
                session.planet(jd, 0, xuanyu_ephe::SWIEPH).is_ok()
                    && session.planet(jd, 1, xuanyu_ephe::SWIEPH).is_ok()
                    && session.planet(jd, 15, xuanyu_ephe::SWIEPH).is_ok() // Chiron uses the separate asteroid file.
                    && session.fixed_star(jd, "Sirius", xuanyu_ephe::SWIEPH).is_ok()
                    && session.fixed_star(jd, ",41Ari", xuanyu_ephe::SWIEPH).is_ok() // The full chart needs the modern star catalogue.
            });
            match tokio::time::timeout_at(deadline, probe).await {
                Ok(Ok(true)) => "ready",
                Ok(Ok(false)) | Ok(Err(_)) => "error",
                Err(_) => "busy",
            }
        }
        _ => "busy",
    }
}

pub async fn ready(State(state): State<AppState>) -> Response {
    let mut is_ready = true;
    let mut storage_status = "none";
    if let Some(storage) = &state.storage {
        if storage.integrity_ok().await {
            storage_status = "ready";
        } else {
            storage_status = "degraded";
            is_ready = false;
        }
    }
    let ephe_status = ephemeris_status().await;
    if ephe_status != "ready" {
        is_ready = false;
    }
    let status = if is_ready {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    };
    (
        status,
        Json(json!({
            "status": if is_ready { "UP" } else { "DOWN" },
            "readiness": is_ready,
            "storage": storage_status,
            "ephemeris": ephe_status,
        })),
    )
        .into_response()
}

pub async fn list_archives(
    State(state): State<AppState>,
    Query(query): Query<ArchiveQueryParams>,
) -> Response {
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    let mut tags: Vec<String> = Vec::new();
    if let Some(raw) = query.tags.as_deref() {
        for tag in raw.split(',').map(str::trim).filter(|tag| !tag.is_empty()) {
            if tag.chars().count() > MAX_TAG_LEN {
                return error_body("INVALID_INPUT", "单个标签长度超出限制");
            }
            if !tags.iter().any(|seen| seen == tag) {
                if tags.len() >= MAX_TAG_FILTERS {
                    return error_body("INVALID_INPUT", "一次最多按 20 个标签筛选");
                }
                tags.push(tag.to_string());
            }
        }
    }
    let list = ArchiveListQuery {
        search: query.search.unwrap_or_default(),
        record_type: query.record_type,
        kind: query.kind,
        trash: query.trash.unwrap_or(false),
        tags,
        group: query.group,
        pinned: query.pinned,
        limit: query.limit.unwrap_or(DEFAULT_PAGE).clamp(1, MAX_PAGE),
        offset: query.offset.unwrap_or(0).max(0),
    };
    match storage.list_archives(&list).await {
        Ok((items, total)) => Json(json!({
            "items": items,
            "nextCursor": Value::Null,
            "total": total,
        }))
        .into_response(),
        Err(error) => storage_error(error),
    }
}

pub async fn trash_archives(
    State(state): State<AppState>,
    Query(mut query): Query<ArchiveQueryParams>,
) -> Response {
    query.trash = Some(true);
    list_archives(State(state), Query(query)).await
}

pub async fn get_archive(State(state): State<AppState>, Path(id): Path<String>) -> Response {
    if !is_uuid(&id) {
        return error_body("INVALID_INPUT", "id must be a UUID");
    }
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    match storage.get_archive(&id).await {
        Ok(record) => Json(record).into_response(),
        Err(error) => storage_error(error),
    }
}

pub async fn create_archive(
    State(state): State<AppState>,
    body: Result<Json<Value>, axum::extract::rejection::JsonRejection>,
) -> Response {
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    let body = match body {
        Ok(Json(value)) => value,
        Err(rejection) => {
            return crate::json_rejection_response(rejection);
        }
    };
    match storage.create_archive(&body).await {
        Ok(record) => Json(record).into_response(),
        Err(error) => storage_error(error),
    }
}

pub async fn update_archive(
    State(state): State<AppState>,
    Path(id): Path<String>,
    body: Result<Json<Value>, axum::extract::rejection::JsonRejection>,
) -> Response {
    if !is_uuid(&id) {
        return error_body("INVALID_INPUT", "id must be a UUID");
    }
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    let body = match body {
        Ok(Json(value)) => value,
        Err(rejection) => {
            return crate::json_rejection_response(rejection);
        }
    };
    let expected = body.get("expectedRevision").and_then(Value::as_i64);
    match storage.update_archive(&id, &body, expected).await {
        Ok(record) => Json(record).into_response(),
        Err(error) => storage_error(error),
    }
}

#[derive(Debug, Deserialize, Default)]
pub struct PurgeQuery {
    purge: Option<bool>,
}

pub async fn delete_archive(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Query(query): Query<PurgeQuery>,
) -> Response {
    if !is_uuid(&id) {
        return error_body("INVALID_INPUT", "id must be a UUID");
    }
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    let result = if query.purge.unwrap_or(false) {
        storage.purge_archive(&id).await
    } else {
        storage.soft_delete_archive(&id).await
    };
    match result {
        Ok(()) => StatusCode::NO_CONTENT.into_response(),
        Err(error) => storage_error(error),
    }
}

pub async fn restore_archive(State(state): State<AppState>, Path(id): Path<String>) -> Response {
    if !is_uuid(&id) {
        return error_body("INVALID_INPUT", "id must be a UUID");
    }
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    match storage.restore_archive(&id).await {
        Ok(record) => Json(record).into_response(),
        Err(error) => storage_error(error),
    }
}

pub async fn empty_trash(State(state): State<AppState>) -> Response {
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    match storage.empty_trash().await {
        Ok(purged) => Json(json!({"purged": purged})).into_response(),
        Err(error) => storage_error(error),
    }
}

pub async fn archive_versions(State(state): State<AppState>, Path(id): Path<String>) -> Response {
    if !is_uuid(&id) {
        return error_body("INVALID_INPUT", "id must be a UUID");
    }
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    match storage.list_versions(&id).await {
        Ok(versions) => Json(versions).into_response(),
        Err(error) => storage_error(error),
    }
}

pub async fn rollback_archive(
    State(state): State<AppState>,
    Path((id, version_id)): Path<(String, String)>,
) -> Response {
    if !is_uuid(&id) || !is_uuid(&version_id) {
        return error_body("INVALID_INPUT", "id and versionId must be UUIDs");
    }
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    match storage.rollback_archive(&id, &version_id).await {
        Ok(record) => Json(record).into_response(),
        Err(error) => storage_error(error),
    }
}

pub async fn import_archives(State(state): State<AppState>, request: Request) -> Response {
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    let Ok(_permit) = storage.bulk_io_gate.try_acquire() else {
        return (
            StatusCode::TOO_MANY_REQUESTS,
            Json(json!({"code": "STORAGE_IO_BUSY", "message": "正在执行导入或导出，请稍后重试"})),
        )
            .into_response();
    };
    let body = match read_json(request, MAX_IMPORT_BYTES).await {
        Ok(body) => body,
        Err(response) => return response,
    };
    let parsed = match parse_envelope(&body) {
        Ok(parsed) => parsed,
        Err(error) => {
            return match error {
                StoreError::Invalid(message) => (
                    StatusCode::BAD_REQUEST,
                    Json(json!({"code": "BACKUP_INVALID", "message": message})),
                )
                    .into_response(),
                other => storage_error(other),
            };
        }
    };
    import_records(storage, parsed).await
}

async fn import_records(
    storage: &crate::storage::Storage,
    parsed: crate::storage::import::ParsedImport,
) -> Response {
    let legacy_only = parsed
        .records
        .iter()
        .filter(|record| record.get("chart").is_none())
        .count();
    let trashed = parsed
        .records
        .iter()
        .filter(|record| {
            record
                .get("deletedAt")
                .map(|value| !value.is_null())
                .unwrap_or(false)
        })
        .count();
    match storage.import_parsed_backup(&parsed).await {
        Ok(outcome) => Json(json!({
            "imported": outcome.imported,
            "skipped": outcome.skipped,
            "conflicts": outcome.conflicts,
            "total": outcome.total,
            "sourceFormat": parsed.source_format,
            "warnings": parsed.warnings,
            "legacyOnly": legacy_only,
            "trashed": trashed,
        }))
        .into_response(),
        Err(error) => storage_error(error),
    }
}

pub async fn import_backup(State(state): State<AppState>, request: Request) -> Response {
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    let Ok(_permit) = storage.bulk_io_gate.try_acquire() else {
        return (
            StatusCode::TOO_MANY_REQUESTS,
            Json(json!({"code": "STORAGE_IO_BUSY", "message": "正在执行导入或导出，请稍后重试"})),
        )
            .into_response();
    };
    let body = match read_json(request, MAX_IMPORT_BYTES).await {
        Ok(body) => body,
        Err(response) => return response,
    };
    let parsed = match parse_envelope(&body) {
        Ok(parsed) => parsed,
        Err(error) => {
            return match error {
                StoreError::Invalid(message) => (
                    StatusCode::BAD_REQUEST,
                    Json(json!({"code": "BACKUP_INVALID", "message": message})),
                )
                    .into_response(),
                other => storage_error(other),
            };
        }
    };
    import_records(storage, parsed).await
}

#[derive(Deserialize)]
pub struct ExportBackupQuery {
    format: Option<String>,
}

pub async fn export_backup(State(state): State<AppState>, Query(query): Query<ExportBackupQuery>) -> Response {
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    let Ok(_permit) = storage.bulk_io_gate.try_acquire() else {
        return (
            StatusCode::TOO_MANY_REQUESTS,
            Json(json!({"code": "STORAGE_IO_BUSY", "message": "正在执行导入或导出，请稍后重试"})),
        )
            .into_response();
    };
    if query.format.as_deref() == Some("xlsx") {
        let rows = match storage.archive_workbook_rows().await {
            Ok(rows) => rows,
            Err(error) => return storage_error(error),
        };
        return match tokio::task::spawn_blocking(move || backup_xlsx::encode(&rows)).await {
            Ok(Ok(bytes)) => ([
                (header::CONTENT_TYPE, backup_xlsx::MIME),
                (header::CONTENT_DISPOSITION, "attachment; filename=\"xuanyu-archives.xlsx\""),
                (header::CACHE_CONTROL, "no-store"),
                (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
            ], bytes).into_response(),
            _ => (StatusCode::INTERNAL_SERVER_ERROR,
                  Json(json!({"code":"BACKUP_EXPORT_FAILED","message":"无法生成档案 XLSX"}))).into_response(),
        };
    }
    if query.format.as_deref() == Some("records") {
        // Repository reads include trash and can exceed one portable backup.
        // Leave out backup metadata so this response cannot masquerade as a file.
        return match storage.all_records().await {
            Ok(records) => Json(std::collections::BTreeMap::from([("records", records)])).into_response(),
            Err(error) => storage_error(error),
        };
    }
    match storage.json_backup().await {
        Ok(backup) => Json(backup).into_response(),
        Err(error) => storage_error(error),
    }
}

pub async fn list_tags(State(state): State<AppState>) -> Response {
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    match storage.tag_counts().await {
        Ok(tags) => Json(tags).into_response(),
        Err(error) => storage_error(error),
    }
}

pub async fn list_profiles(State(state): State<AppState>) -> Response {
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    match storage.list_profiles().await {
        Ok(profiles) => Json(profiles).into_response(),
        Err(error) => storage_error(error),
    }
}

pub async fn replace_profiles_if_unchanged(
    State(state): State<AppState>,
    body: Result<Json<ConditionalProfilesBody>, axum::extract::rejection::JsonRejection>,
) -> Response {
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    let body = match body {
        Ok(Json(body)) => body,
        Err(rejection) => return crate::json_rejection_response(rejection),
    };
    match storage.replace_profiles_if_unchanged(&body.expected, &body.profiles).await {
        Ok(profiles) => Json(profiles).into_response(),
        Err(error) => storage_error(error),
    }
}

pub async fn replace_profiles(
    State(state): State<AppState>,
    body: Result<Json<ProfilesBody>, axum::extract::rejection::JsonRejection>,
) -> Response {
    let storage = match storage(&state) {
        Ok(storage) => storage,
        Err(response) => return response,
    };
    let body = match body {
        Ok(Json(body)) => body,
        Err(rejection) => {
            return crate::json_rejection_response(rejection);
        }
    };
    match storage.replace_profiles(&body.profiles).await {
        Ok(profiles) => Json(profiles).into_response(),
        Err(error) => storage_error(error),
    }
}
