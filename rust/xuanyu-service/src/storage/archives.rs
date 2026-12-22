//! Archive CRUD, recycle bin, version history, tags and backup import.

use super::import::{
    case_verdict_memo_key, empty_backup, legacy_case_verdict_memo, projected_backup_size,
    ParsedImport,
};
use super::validate::{
    self, legacy_identity, normalize_record, validate_record, MAX_GROUP_LENGTH, MAX_NAME,
    MAX_NOTES, MAX_TAGS, MAX_TAG_LENGTH,
};
use super::{now, Storage, StoreError};
use chrono::{DateTime, NaiveDate, SecondsFormat, Utc};
use futures_util::TryStreamExt;
use serde_json::{json, Map, Value};
use sqlx::{Row, SqliteConnection};
use std::collections::{HashMap, HashSet};

pub const MAX_PAGE: i64 = 200;
pub const DEFAULT_PAGE: i64 = 50;
pub const MAX_VERSIONS: i64 = 20;
pub const MAX_TAG_FILTERS: usize = 20;
const MAX_ALL_RECORDS: usize = 10_000;
const MAX_ALL_RECORDS_BYTES: usize = 128 * 1024 * 1024;

#[derive(Debug, Default, Clone)]
pub struct ArchiveListQuery {
    pub search: String,
    pub record_type: Option<String>,
    pub kind: Option<String>,
    pub trash: bool,
    pub tags: Vec<String>,
    pub group: Option<String>,
    pub pinned: Option<bool>,
    pub limit: i64,
    pub offset: i64,
}

#[derive(Debug, Default)]
pub struct ImportOutcome {
    pub imported: usize,
    pub skipped: usize,
    pub conflicts: Vec<Value>,
    pub total: i64,
}

fn parse_record(text: &str) -> Result<Value, StoreError> {
    serde_json::from_str(text)
        .map(|record| normalize_record(record))
        .map_err(|error| StoreError::Invalid(format!("stored archive JSON is invalid: {error}")))
}

fn record_text<'a>(record: &'a Value, key: &str) -> &'a str {
    record.get(key).and_then(Value::as_str).unwrap_or("")
}

fn record_bool(record: &Value, key: &str) -> bool {
    record.get(key).and_then(Value::as_bool).unwrap_or(false)
}

fn unique_backup_id(record: &Value, seen: &mut HashSet<String>) -> bool {
    seen.insert(record_text(record, "id").to_ascii_lowercase())
}

fn record_revision(record: &Value) -> i64 {
    record.get("revision").and_then(Value::as_i64).unwrap_or(1)
}

fn record_tags(record: &Value) -> Vec<String> {
    record
        .get("tags")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default()
}

fn notes_preview(record: &Value) -> String {
    record_text(record, "notes").chars().take(200).collect()
}

/// Same fields as `summarize` in `web/src/archive/types.ts`: the result payload
/// is deliberately omitted from list rows.
pub fn summarize(record: &Value) -> Value {
    let mut summary = record.as_object().cloned().unwrap_or_default();
    let chart = summary.remove("chart");
    let legacy = summary.remove("legacy");
    summary.insert("notesPreview".into(), Value::String(notes_preview(record)));
    if let Some(chart) = chart {
        let mut chart = chart.as_object().cloned().unwrap_or_default();
        chart.remove("result");
        summary.insert("chart".into(), Value::Object(chart));
    }
    if let Some(legacy) = legacy {
        let legacy = legacy.as_object().cloned().unwrap_or_default();
        // Older direct imports kept verdict fields only inside the full PC row.
        let memo_key = case_verdict_memo_key();
        if record_text(record, "recordType") == "case"
            && legacy.get("format").and_then(Value::as_str) == Some("horosa-local-cases")
        {
            let mut memos = validate::memos(summary.get("memos")).unwrap_or_default();
            if !memos.contains_key(memo_key) && memos.len() < validate::MAX_MEMOS {
                if let Some(verdict) = legacy.get("raw").and_then(legacy_case_verdict_memo) {
                    if verdict.chars().take(validate::MAX_MEMO_LENGTH + 1).count()
                        <= validate::MAX_MEMO_LENGTH
                    {
                        memos.insert(memo_key.into(), Value::String(verdict));
                        summary.insert("memos".into(), Value::Object(memos));
                    }
                }
            }
        }
        let mut preview = Map::new();
        if let Some(format) = legacy.get("format") {
            preview.insert("format".into(), format.clone());
        }
        if let Some(fields) = legacy.get("unmappedFields") {
            preview.insert("unmappedFields".into(), fields.clone());
        }
        summary.insert("legacy".into(), Value::Object(preview));
        if !record.get("chart").is_some_and(|value| !value.is_null()) {
            summary.insert(
                "restoreLabel".into(),
                Value::String("待适配 PC 档案".into()),
            );
        }
    }
    if let Some(identity) = legacy_identity(record) {
        summary.insert("legacyIdentity".into(), Value::String(identity));
    }
    Value::Object(summary)
}

fn escape_like(value: &str) -> String {
    value
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_")
}

async fn fetch_record(
    connection: &mut SqliteConnection,
    id: &str,
    include_deleted: bool,
) -> Result<Option<Value>, StoreError> {
    let sql = if include_deleted {
        "SELECT record_json FROM archives WHERE id = ?"
    } else {
        "SELECT record_json FROM archives WHERE id = ? AND deleted_at IS NULL"
    };
    let row = sqlx::query(sql)
        .bind(id)
        .fetch_optional(&mut *connection)
        .await?;
    row.map(|row| {
        let text: String = row.try_get("record_json")?;
        parse_record(&text)
    })
    .transpose()
}

async fn sync_tags(
    connection: &mut SqliteConnection,
    archive_id: &str,
    tags: &[String],
) -> Result<(), StoreError> {
    sqlx::query("DELETE FROM archive_tags WHERE archive_id = ?")
        .bind(archive_id)
        .execute(&mut *connection)
        .await?;
    for tag in tags {
        let tag_id = uuid::Uuid::new_v4().to_string();
        sqlx::query(
            "INSERT INTO tags(id, name, created_at) VALUES(?, ?, ?)
             ON CONFLICT(name) DO NOTHING",
        )
        .bind(&tag_id)
        .bind(tag)
        .bind(now())
        .execute(&mut *connection)
        .await?;
        let row = sqlx::query("SELECT id FROM tags WHERE name = ? COLLATE NOCASE")
            .bind(tag)
            .fetch_one(&mut *connection)
            .await?;
        let tag_id: String = row.try_get("id")?;
        sqlx::query(
            "INSERT INTO archive_tags(archive_id, tag_id) VALUES(?, ?) ON CONFLICT DO NOTHING",
        )
        .bind(archive_id)
        .bind(tag_id)
        .execute(&mut *connection)
        .await?;
    }
    Ok(())
}

// Only the projections use UTC. Fixed-width fractions keep equal instants tied
// for the id ordering and retain sub-millisecond differences from old backups.
fn indexed_timestamp(value: &str) -> String {
    let instant = DateTime::parse_from_rfc3339(value)
        .map(|stamp| stamp.with_timezone(&Utc))
        .or_else(|_| {
            NaiveDate::parse_from_str(value, "%Y-%m-%d")
                .map(|day| day.and_time(chrono::NaiveTime::MIN).and_utc())
        });
    instant
        .map(|stamp| stamp.to_rfc3339_opts(SecondsFormat::Nanos, true))
        .unwrap_or_else(|_| value.to_owned())
}

fn indexed_fields(
    record: &Value,
) -> (
    String,
    String,
    String,
    String,
    String,
    String,
    bool,
    String,
    Option<String>,
    String,
    String,
    Option<String>,
) {
    (
        record_text(record, "id").to_string(),
        record_text(record, "recordType").to_string(),
        record_text(record, "name").to_string(),
        record_text(record, "kind").to_string(),
        record_text(record, "notes").to_string(),
        record_text(record, "group").to_string(),
        record_bool(record, "pinned"),
        indexed_timestamp(record_text(record, "createdAt")),
        record
            .get("deletedAt")
            .and_then(Value::as_str)
            .map(indexed_timestamp),
        legacy_identity(record).unwrap_or_default(),
        indexed_timestamp(record_text(record, "updatedAt")),
        None,
    )
}

async fn insert_record(
    connection: &mut SqliteConnection,
    record: &Value,
    device_id: &str,
    client_save_id: Option<&str>,
) -> Result<(), StoreError> {
    let (
        id,
        record_type,
        name,
        kind,
        notes,
        group,
        pinned,
        created_at,
        deleted_at,
        identity,
        updated_at,
        _,
    ) = indexed_fields(record);
    sqlx::query(
        "INSERT INTO archives(
            id, format_version, record_type, name, kind, notes, pinned, group_name,
            legacy_identity, revision, device_id, client_save_id, created_at, updated_at,
            deleted_at, record_json
         ) VALUES(?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&record_type)
    .bind(&name)
    .bind(&kind)
    .bind(&notes)
    .bind(pinned)
    .bind(&group)
    .bind(if identity.is_empty() {
        None
    } else {
        Some(identity)
    })
    .bind(record_revision(record))
    .bind(device_id)
    .bind(client_save_id)
    .bind(&created_at)
    .bind(&updated_at)
    .bind(deleted_at)
    .bind(serde_json::to_string(record).expect("record serializes"))
    .execute(&mut *connection)
    .await?;
    sync_tags(connection, &id, &record_tags(record)).await?;
    Ok(())
}

async fn update_record_json(
    connection: &mut SqliteConnection,
    record: &Value,
    client_save_id: Option<&str>,
) -> Result<(), StoreError> {
    let (
        id,
        record_type,
        name,
        kind,
        notes,
        group,
        pinned,
        _created_at,
        deleted_at,
        identity,
        updated_at,
        _,
    ) = indexed_fields(record);
    sqlx::query(
        "UPDATE archives SET record_type = ?, name = ?, kind = ?, notes = ?, pinned = ?,
            group_name = ?, legacy_identity = ?, revision = ?, updated_at = ?, deleted_at = ?,
            record_json = ?, client_save_id = COALESCE(?, client_save_id)
         WHERE id = ?",
    )
    .bind(&record_type)
    .bind(&name)
    .bind(&kind)
    .bind(&notes)
    .bind(pinned)
    .bind(&group)
    .bind(if identity.is_empty() {
        None
    } else {
        Some(identity)
    })
    .bind(record_revision(record))
    .bind(&updated_at)
    .bind(deleted_at)
    .bind(serde_json::to_string(record).expect("record serializes"))
    .bind(client_save_id)
    .bind(&id)
    .execute(&mut *connection)
    .await?;
    sync_tags(connection, &id, &record_tags(record)).await?;
    Ok(())
}

async fn push_version(connection: &mut SqliteConnection, record: &Value) -> Result<(), StoreError> {
    let id = record_text(record, "id");
    let row = sqlx::query(
        "SELECT COALESCE(MAX(seq), 0) AS seq FROM archive_versions WHERE record_id = ?",
    )
    .bind(id)
    .fetch_one(&mut *connection)
    .await?;
    let seq: i64 = row.try_get("seq")?;
    let seq = seq + 1;
    sqlx::query(
        "INSERT INTO archive_versions(version_id, record_id, seq, saved_at, record_json)
         VALUES(?, ?, ?, ?, ?)",
    )
    .bind(uuid::Uuid::new_v4().to_string())
    .bind(id)
    .bind(seq)
    .bind(now())
    .bind(serde_json::to_string(record).expect("record serializes"))
    .execute(&mut *connection)
    .await?;
    sqlx::query("DELETE FROM archive_versions WHERE record_id = ? AND seq <= ?")
        .bind(id)
        .bind(seq - MAX_VERSIONS)
        .execute(&mut *connection)
        .await?;
    Ok(())
}

const MAX_SAFE_INTEGER: i64 = 9_007_199_254_740_991;

// A directly imported PC number can retain a spelling that the browser has
// already normalized. Probe its browser key without changing any stored key.
fn pc_browser_identity(record: &Value, source_format: &str) -> Option<String> {
    let cid = record["legacy"]["raw"]["cid"].as_f64()?;
    if cid.fract() != 0.0 || cid.abs() > MAX_SAFE_INTEGER as f64 {
        return None;
    }
    Some(json!([source_format, (cid as i64).to_string()]).to_string())
}

// A browser may have converted a numeric 43.0 into 43 before reimporting it.
// Never fold a separately spelled text cid (e.g. "043" or "43.0") into it.
fn pc_decimal_identity(record: &Value, format: &str) -> Option<String> {
    let cid = &record["legacy"]["raw"]["cid"];
    let integer = cid.as_i64().or_else(|| {
        let text = cid.as_str()?;
        let n = text.parse::<i64>().ok()?;
        (n.to_string() == text).then_some(n)
    })?;
    if integer.unsigned_abs() > MAX_SAFE_INTEGER as u64 {
        return None;
    }
    let spelling = Value::from(integer as f64).to_string();
    Some(json!([format, spelling]).to_string())
}

async fn active_pc_owner(
    connection: &mut SqliteConnection,
    record: &Value,
    match_browser_ids: bool,
) -> Result<Option<Value>, StoreError> {
    let Some(identity) = legacy_identity(record) else {
        return Ok(None);
    };
    // Native backups may legitimately contain both numeric spellings. Only
    // probe aliases for PC imports and explicit recovery from the recycle bin.
    let format = match_browser_ids.then(|| record_text(&record["legacy"], "format"));
    let stored = sqlx::query_scalar::<_, String>(
        "SELECT record_json FROM archives WHERE deleted_at IS NULL
         AND legacy_identity IN (?1, ?2, ?3)
         AND (legacy_identity IN (?1, ?2) OR json_type(record_json, '$.legacy.raw.cid') = 'real')
         ORDER BY legacy_identity = ?1 DESC, id DESC LIMIT 1",
    )
    .bind(identity)
    .bind(format.and_then(|format| pc_browser_identity(record, format)))
    .bind(format.and_then(|format| pc_decimal_identity(record, format)))
    .fetch_optional(connection)
    .await?;
    stored.as_deref().map(parse_record).transpose()
}

fn comparable(record: &Value) -> Value {
    let mut object = record.as_object().cloned().unwrap_or_default();
    for key in ["id", "createdAt", "updatedAt", "revision", "clientSaveId"] {
        object.remove(key);
    }
    Value::Object(object)
}

fn same_json(left: &Value, right: &Value) -> bool {
    left == right
}

fn build_record(payload: &Value, id: String) -> Result<Value, StoreError> {
    let Some(payload) = payload.as_object() else {
        return Err(StoreError::Invalid("archive body must be an object".into()));
    };
    let chart = payload.get("chart").cloned();
    let legacy = payload.get("legacy").cloned();
    let kind = payload
        .get("kind")
        .and_then(Value::as_str)
        .or_else(|| chart.as_ref()?.get("kind").and_then(Value::as_str))
        .ok_or_else(|| StoreError::Invalid("kind is required".into()))?
        .to_string();
    if kind.chars().count() > 80 || kind.is_empty() {
        return Err(StoreError::Invalid(
            "kind must contain 1–80 Unicode codepoints".into(),
        ));
    }
    let name = match payload.get("name").and_then(Value::as_str) {
        Some(name) => name.to_string(),
        None => chart
            .as_ref()
            .and_then(|chart| chart.get("name"))
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string(),
    };
    if name.chars().count() > MAX_NAME {
        return Err(StoreError::Invalid(
            "name must contain at most 80 Unicode codepoints".into(),
        ));
    }
    let notes = payload
        .get("notes")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    if notes.chars().count() > MAX_NOTES {
        return Err(StoreError::Invalid(
            "notes must contain at most 20000 Unicode codepoints".into(),
        ));
    }
    let record_type = payload
        .get("recordType")
        .and_then(Value::as_str)
        .unwrap_or("chart");
    if record_type != "chart" && record_type != "case" {
        return Err(StoreError::Invalid(
            "recordType must be chart or case".into(),
        ));
    }
    let settings = payload
        .get("settings")
        .cloned()
        .unwrap_or_else(|| json!({}));
    if !settings.is_object() {
        return Err(StoreError::Invalid("settings must be a JSON object".into()));
    }
    if validate::json_bytes(&settings) > validate::MAX_SETTINGS_BYTES {
        return Err(StoreError::Invalid("settings exceeds 256 KiB".into()));
    }
    let tags = validate::tags(payload.get("tags"))?;
    if tags.len() > MAX_TAGS {
        return Err(StoreError::Invalid(format!(
            "tags exceeds {MAX_TAGS} entries"
        )));
    }
    let memos = validate::memos(payload.get("memos"))?;
    let group = match payload.get("group") {
        Some(Value::String(group)) => {
            if group.chars().count() > MAX_GROUP_LENGTH {
                return Err(StoreError::Invalid(
                    "group exceeds 60 Unicode codepoints".into(),
                ));
            }
            group.clone()
        }
        None | Some(Value::Null) => String::new(),
        _ => return Err(StoreError::Invalid("group must be a string".into())),
    };
    let pinned = match payload.get("pinned") {
        Some(Value::Bool(value)) => *value,
        None | Some(Value::Null) => false,
        _ => return Err(StoreError::Invalid("pinned must be a boolean".into())),
    };
    if chart.is_none() && legacy.is_none() {
        return Err(StoreError::Invalid(
            "archive must contain chart or legacy".into(),
        ));
    }
    let timestamp = now();
    let mut record = Map::new();
    record.insert("formatVersion".into(), json!(1));
    record.insert("id".into(), Value::String(id));
    record.insert("createdAt".into(), Value::String(timestamp.clone()));
    record.insert("updatedAt".into(), Value::String(timestamp));
    record.insert("recordType".into(), Value::String(record_type.to_string()));
    record.insert("name".into(), Value::String(name));
    record.insert("kind".into(), Value::String(kind));
    record.insert("notes".into(), Value::String(notes));
    record.insert("settings".into(), settings);
    record.insert(
        "tags".into(),
        Value::Array(tags.into_iter().map(Value::String).collect()),
    );
    record.insert("pinned".into(), Value::Bool(pinned));
    record.insert("group".into(), Value::String(group));
    record.insert("memos".into(), Value::Object(memos));
    record.insert("deletedAt".into(), Value::Null);
    record.insert("revision".into(), json!(1));
    if let Some(chart) = chart {
        record.insert("chart".into(), chart);
    }
    if let Some(legacy) = legacy {
        record.insert("legacy".into(), legacy);
    }
    let record = Value::Object(record);
    validate_record(&record)?;
    Ok(record)
}

impl Storage {
    pub(super) async fn migrate_archive_timestamps(&self) -> Result<(), StoreError> {
        // SQLite's strftime rounds to milliseconds. Use the same parser as all
        // new writes and consume the marker atomically so a crash can retry.
        let mut tx = self.pool.begin().await?;
        let pending = sqlx::query("DELETE FROM settings WHERE key = 'archive_utc_reindex_pending'")
            .execute(&mut *tx)
            .await?;
        if pending.rows_affected() > 0 {
            let rows = sqlx::query("SELECT id, created_at, updated_at, deleted_at FROM archives")
                .fetch_all(&mut *tx)
                .await?;
            for row in rows {
                let deleted: Option<&str> = row.try_get("deleted_at")?;
                sqlx::query(
                    "UPDATE archives SET created_at = ?, updated_at = ?, deleted_at = ? WHERE id = ?",
                )
                .bind(indexed_timestamp(row.try_get("created_at")?))
                .bind(indexed_timestamp(row.try_get("updated_at")?))
                .bind(deleted.map(indexed_timestamp))
                .bind(row.try_get::<&str, _>("id")?)
                .execute(&mut *tx)
                .await?;
            }
        }
        tx.commit().await?;
        Ok(())
    }

    pub async fn list_archives(
        &self,
        query: &ArchiveListQuery,
    ) -> Result<(Vec<Value>, i64), StoreError> {
        let mut where_sql = vec![if query.trash {
            "a.deleted_at IS NOT NULL".to_string()
        } else {
            "a.deleted_at IS NULL".to_string()
        }];
        enum Bind {
            Text(String),
            Int(i64),
            Bool(bool),
        }
        let mut binds: Vec<Bind> = Vec::new();
        let search = query.search.trim().to_lowercase();
        if !search.is_empty() {
            let pattern = format!("%{}%", escape_like(&search));
            where_sql.push(
                "(lower(a.name) LIKE ? ESCAPE '\\' OR lower(a.notes) LIKE ? ESCAPE '\\' OR lower(a.kind) LIKE ? ESCAPE '\\')".into(),
            );
            binds.push(Bind::Text(pattern.clone()));
            binds.push(Bind::Text(pattern.clone()));
            binds.push(Bind::Text(pattern));
        }
        if let Some(record_type) = &query.record_type {
            where_sql.push("a.record_type = ?".into());
            binds.push(Bind::Text(record_type.clone()));
        }
        if let Some(kind) = &query.kind {
            where_sql.push("a.kind = ?".into());
            binds.push(Bind::Text(kind.clone()));
        }
        if let Some(group) = &query.group {
            where_sql.push("a.group_name = ?".into());
            binds.push(Bind::Text(group.clone()));
        }
        if let Some(pinned) = query.pinned {
            where_sql.push("a.pinned = ?".into());
            binds.push(Bind::Bool(pinned));
        }
        let tags: Vec<String> = query.tags.iter().cloned().collect();
        if tags.len() > MAX_TAG_FILTERS {
            return Err(StoreError::Invalid("一次最多按 20 个标签筛选".into()));
        }
        if !tags.is_empty() {
            let placeholders = vec!["?"; tags.len()].join(",");
            where_sql.push(format!(
                "(SELECT COUNT(DISTINCT t.name) FROM archive_tags at JOIN tags t ON t.id = at.tag_id
                  WHERE at.archive_id = a.id AND t.name IN ({placeholders})) = ?"
            ));
            for tag in &tags {
                binds.push(Bind::Text(tag.clone()));
            }
            binds.push(Bind::Int(tags.len() as i64));
        }
        let where_clause = where_sql.join(" AND ");
        let limit = query.limit.clamp(1, MAX_PAGE);
        let offset = query.offset.max(0);

        let mut sql = format!(
            "SELECT record_json FROM archives a WHERE {where_clause}
             ORDER BY a.pinned DESC, a.updated_at DESC, a.id DESC LIMIT ? OFFSET ?"
        );
        // The dynamic clause contains only fixed SQL fragments and generated `?`
        // placeholders; every value from the request is bound below.
        let mut statement = sqlx::query(sqlx::AssertSqlSafe(sql));
        for bind in &binds {
            statement = match bind {
                Bind::Text(value) => statement.bind(value),
                Bind::Int(value) => statement.bind(*value),
                Bind::Bool(value) => statement.bind(*value),
            };
        }
        statement = statement.bind(limit).bind(offset);
        let rows = statement.fetch_all(&self.pool).await?;
        let items = rows
            .iter()
            .map(|row| {
                let text: String = row.try_get("record_json")?;
                let record: Value = parse_record(&text)?;
                Ok(summarize(&record))
            })
            .collect::<Result<Vec<_>, StoreError>>()?;

        sql = format!("SELECT COUNT(*) AS count FROM archives a WHERE {where_clause}");
        let mut count_statement = sqlx::query(sqlx::AssertSqlSafe(sql));
        for bind in &binds {
            count_statement = match bind {
                Bind::Text(value) => count_statement.bind(value),
                Bind::Int(value) => count_statement.bind(*value),
                Bind::Bool(value) => count_statement.bind(*value),
            };
        }
        let total: i64 = count_statement
            .fetch_one(&self.pool)
            .await?
            .try_get("count")?;
        Ok((items, total))
    }

    pub async fn get_archive(&self, id: &str) -> Result<Value, StoreError> {
        let mut connection = self.pool.acquire().await?;
        fetch_record(&mut connection, id, true)
            .await?
            .ok_or(StoreError::NotFound("archive"))
    }

    pub(crate) async fn get_active_archive(&self, id: &str) -> Result<Value, StoreError> {
        let mut connection = self.pool.acquire().await?;
        fetch_record(&mut connection, id, false)
            .await?
            .ok_or(StoreError::NotFound("archive"))
    }

    pub async fn create_archive(&self, payload: &Value) -> Result<Value, StoreError> {
        let device_id = self.device_id().await?;
        let client_save_id = payload
            .get("clientSaveId")
            .and_then(Value::as_str)
            .filter(|value| !value.is_empty());
        if let Some(client_save_id) = client_save_id {
            if validate::codepoints(client_save_id) > 160 {
                return Err(StoreError::Invalid("clientSaveId is too long".into()));
            }
        }
        let record = build_record(payload, uuid::Uuid::new_v4().to_string())?;
        let _gate = self.write_gate.lock().await;
        let mut tx = self.pool.begin().await?;
        if let Some(client_save_id) = client_save_id {
            let existing = sqlx::query(
                "SELECT record_json, deleted_at FROM archives WHERE device_id = ? AND client_save_id = ?",
            )
            .bind(&device_id)
            .bind(client_save_id)
            .fetch_optional(&mut *tx)
            .await?;
            if let Some(row) = existing {
                let deleted_at: Option<String> = row.try_get("deleted_at")?;
                if deleted_at.is_some() {
                    return Err(StoreError::SaveDeleted);
                }
                let text: String = row.try_get("record_json")?;
                let existing = parse_record(&text)?;
                if same_json(&comparable(&existing), &comparable(&record)) {
                    tx.commit().await?;
                    return Ok(existing);
                }
                return Err(StoreError::SaveConflict);
            }
        }
        insert_record(&mut tx, &record, &device_id, client_save_id).await?;
        tx.commit().await?;
        Ok(record)
    }

    pub async fn update_archive(
        &self,
        id: &str,
        patch: &Value,
        expected_revision: Option<i64>,
    ) -> Result<Value, StoreError> {
        let Some(patch) = patch.as_object() else {
            return Err(StoreError::Invalid(
                "archive update must be an object".into(),
            ));
        };
        let allowed = [
            "name",
            "notes",
            "tags",
            "pinned",
            "group",
            "memos",
            "expectedRevision",
        ];
        if let Some(unknown) = patch.keys().find(|key| !allowed.contains(&key.as_str())) {
            return Err(StoreError::Invalid(format!(
                "unknown update field: {unknown}"
            )));
        }
        let _gate = self.write_gate.lock().await;
        let mut tx = self.pool.begin().await?;
        let current = fetch_record(&mut tx, id, false)
            .await?
            .ok_or(StoreError::NotFound("archive"))?;
        if let Some(expected) = expected_revision {
            if record_revision(&current) != expected {
                return Err(StoreError::VersionConflict {
                    revision: record_revision(&current),
                });
            }
        }
        let mut next = current.as_object().cloned().unwrap_or_default();
        if let Some(name) = patch.get("name") {
            let name = validate::text(Some(name), "name", 0, MAX_NAME)?;
            next.insert("name".into(), Value::String(name));
        }
        if let Some(notes) = patch.get("notes") {
            let notes = validate::text(Some(notes), "notes", 0, MAX_NOTES)?;
            next.insert("notes".into(), Value::String(notes));
        }
        if let Some(tags) = patch.get("tags") {
            let tags = validate::tags(Some(tags))?;
            if tags.len() > MAX_TAGS || tags.iter().any(|tag| tag.chars().count() > MAX_TAG_LENGTH)
            {
                return Err(StoreError::Invalid("invalid tags".into()));
            }
            next.insert(
                "tags".into(),
                Value::Array(tags.into_iter().map(Value::String).collect()),
            );
        }
        if let Some(pinned) = patch.get("pinned") {
            let Some(pinned) = pinned.as_bool() else {
                return Err(StoreError::Invalid("pinned must be a boolean".into()));
            };
            next.insert("pinned".into(), Value::Bool(pinned));
        }
        if let Some(group) = patch.get("group") {
            let group = validate::optional_text(Some(group), "group", MAX_GROUP_LENGTH)?;
            next.insert("group".into(), Value::String(group));
        }
        if let Some(memos) = patch.get("memos") {
            let memos = validate::memos(Some(memos))?;
            next.insert("memos".into(), Value::Object(memos));
        }
        next.insert("updatedAt".into(), Value::String(now()));
        next.insert("revision".into(), json!(record_revision(&current) + 1));
        let next = Value::Object(next);
        validate_record(&next)?;
        push_version(&mut tx, &current).await?;
        update_record_json(&mut tx, &next, None).await?;
        tx.commit().await?;
        Ok(next)
    }

    pub async fn soft_delete_archive(&self, id: &str) -> Result<(), StoreError> {
        let _gate = self.write_gate.lock().await;
        let mut tx = self.pool.begin().await?;
        let current = fetch_record(&mut tx, id, false)
            .await?
            .ok_or(StoreError::NotFound("archive"))?;
        let deleted_at = now();
        let mut next = current.as_object().cloned().unwrap_or_default();
        next.insert("deletedAt".into(), Value::String(deleted_at));
        let next = Value::Object(next);
        update_record_json(&mut tx, &next, None).await?;
        tx.commit().await?;
        Ok(())
    }

    pub async fn restore_archive(&self, id: &str) -> Result<Value, StoreError> {
        let _gate = self.write_gate.lock().await;
        let mut tx = self.pool.begin().await?;
        let current = fetch_record(&mut tx, id, true)
            .await?
            .ok_or(StoreError::NotFound("archive"))?;
        if current.get("deletedAt").and_then(Value::as_str).is_none() {
            return Err(StoreError::Invalid(
                "archive is not in the recycle bin".into(),
            ));
        }
        let mut next = current.as_object().cloned().unwrap_or_default();
        if let Some(owner) = active_pc_owner(&mut tx, &current, true).await? {
            // Retain the recycled UUID so its tags and history stay attached.
            next.insert("recoveredFromId".into(), owner["id"].clone());
        }
        next.insert("deletedAt".into(), Value::Null);
        next.insert("updatedAt".into(), Value::String(now()));
        let next = Value::Object(next);
        validate_record(&next)?;
        update_record_json(&mut tx, &next, None).await?;
        tx.commit().await?;
        Ok(next)
    }

    pub async fn purge_archive(&self, id: &str) -> Result<(), StoreError> {
        let _gate = self.write_gate.lock().await;
        let mut tx = self.pool.begin().await?;
        let row = sqlx::query("SELECT deleted_at FROM archives WHERE id = ?")
            .bind(id)
            .fetch_optional(&mut *tx)
            .await?;
        let Some(row) = row else {
            return Ok(());
        };
        let deleted_at: Option<String> = row.try_get("deleted_at")?;
        if deleted_at.is_none() {
            return Err(StoreError::Invalid(
                "only recycle-bin archives can be purged".into(),
            ));
        }
        sqlx::query("DELETE FROM archive_tags WHERE archive_id = ?")
            .bind(id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM archive_versions WHERE record_id = ?")
            .bind(id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM archives WHERE id = ?")
            .bind(id)
            .execute(&mut *tx)
            .await?;
        tx.commit().await?;
        Ok(())
    }

    pub async fn empty_trash(&self) -> Result<i64, StoreError> {
        let _gate = self.write_gate.lock().await;
        let mut tx = self.pool.begin().await?;
        let row =
            sqlx::query("SELECT COUNT(*) AS count FROM archives WHERE deleted_at IS NOT NULL")
                .fetch_one(&mut *tx)
                .await?;
        let count: i64 = row.try_get("count")?;
        sqlx::query(
            "DELETE FROM archive_tags WHERE archive_id IN (SELECT id FROM archives WHERE deleted_at IS NOT NULL)",
        )
        .execute(&mut *tx)
        .await?;
        sqlx::query(
            "DELETE FROM archive_versions WHERE record_id IN (SELECT id FROM archives WHERE deleted_at IS NOT NULL)",
        )
        .execute(&mut *tx)
        .await?;
        sqlx::query("DELETE FROM archives WHERE deleted_at IS NOT NULL")
            .execute(&mut *tx)
            .await?;
        tx.commit().await?;
        Ok(count)
    }

    pub async fn all_records(&self) -> Result<Vec<Value>, StoreError> {
        self.read_records(None).await
    }

    pub(crate) async fn json_backup(&self) -> Result<Value, StoreError> {
        let mut envelope = empty_backup(&now());
        let records = self
            .read_records(Some(validate::json_bytes(&envelope)))
            .await?;
        envelope["records"] = Value::Array(records);
        Ok(envelope)
    }

    async fn read_records(&self, mut backup_bytes: Option<usize>) -> Result<Vec<Value>, StoreError> {
        let mut rows = sqlx::query_scalar::<_, String>(
            "SELECT record_json FROM archives ORDER BY pinned DESC, updated_at DESC, id DESC",
        )
        .fetch(&self.pool);
        let mut records = Vec::new();
        let mut seen_ids = HashSet::new();
        let mut raw_bytes = 0usize;
        while let Some(text) = rows.try_next().await? {
            if backup_bytes.is_some() && records.len() == validate::MAX_IMPORT_RECORDS {
                return Err(StoreError::ExportLimit);
            }
            if backup_bytes.is_none() {
                raw_bytes = raw_bytes.saturating_add(text.len());
                if records.len() >= MAX_ALL_RECORDS || raw_bytes > MAX_ALL_RECORDS_BYTES {
                    return Err(StoreError::ExportLimit);
                }
            }
            let record = parse_record(&text)?;
            if let Some(bytes) = &mut backup_bytes {
                *bytes = projected_backup_size(*bytes, &record, records.is_empty());
                if *bytes > validate::MAX_IMPORT_BYTES {
                    return Err(StoreError::ExportLimit);
                }
                validate_record(&record).map_err(|_| {
                    StoreError::BackupNotRestorable(format!(
                        "档案「{}」暂时无法备份。请先检查档案内容和回收站，或选择其他档案导出。",
                        record_text(&record, "name")
                    ))
                })?;
                if !unique_backup_id(&record, &mut seen_ids) {
                    return Err(StoreError::BackupNotRestorable(
                        "有多条档案使用同一编号，请选中这些档案分别导出。".into(),
                    ));
                }
            }
            records.push(record);
        }
        Ok(records)
    }

    pub async fn list_versions(&self, id: &str) -> Result<Vec<Value>, StoreError> {
        let exists = sqlx::query("SELECT 1 FROM archives WHERE id = ?")
            .bind(id)
            .fetch_optional(&self.pool)
            .await?;
        if exists.is_none() {
            return Err(StoreError::NotFound("archive"));
        }
        let rows = sqlx::query(
            "SELECT version_id, record_id, seq, saved_at, record_json
             FROM archive_versions WHERE record_id = ? ORDER BY seq DESC",
        )
        .bind(id)
        .fetch_all(&self.pool)
        .await?;
        rows.iter()
            .map(|row| {
                let text: String = row.try_get("record_json")?;
                let record = parse_record(&text)?;
                Ok(json!({
                    "versionId": row.try_get::<String, _>("version_id")?,
                    "recordId": row.try_get::<String, _>("record_id")?,
                    "seq": row.try_get::<i64, _>("seq")?,
                    "savedAt": row.try_get::<String, _>("saved_at")?,
                    "record": record,
                }))
            })
            .collect()
    }

    pub async fn rollback_archive(&self, id: &str, version_id: &str) -> Result<Value, StoreError> {
        let _gate = self.write_gate.lock().await;
        let mut tx = self.pool.begin().await?;
        let current = fetch_record(&mut tx, id, false)
            .await?
            .ok_or(StoreError::NotFound("archive"))?;
        let row = sqlx::query(
            "SELECT record_json FROM archive_versions WHERE version_id = ? AND record_id = ?",
        )
        .bind(version_id)
        .bind(id)
        .fetch_optional(&mut *tx)
        .await?
        .ok_or(StoreError::NotFound("archive version"))?;
        let text: String = row.try_get("record_json")?;
        let target = parse_record(&text)?;
        push_version(&mut tx, &current).await?;
        let mut next = target.as_object().cloned().unwrap_or_default();
        if let Some(source) = current.get("recoveredFromId") {
            next.insert("recoveredFromId".into(), source.clone());
        }
        next.insert("id".into(), Value::String(id.to_string()));
        next.insert("deletedAt".into(), Value::Null);
        next.insert("updatedAt".into(), Value::String(now()));
        next.insert("revision".into(), json!(record_revision(&current) + 1));
        let next = Value::Object(next);
        validate_record(&next)?;
        update_record_json(&mut tx, &next, None).await?;
        tx.commit().await?;
        Ok(next)
    }

    pub async fn import_archives(&self, records: &[Value]) -> Result<ImportOutcome, StoreError> {
        self.import_archive_rows(records, "xuanyu-archive").await
    }

    pub(crate) async fn import_parsed_backup(
        &self,
        parsed: &ParsedImport,
    ) -> Result<ImportOutcome, StoreError> {
        self.import_archive_rows(&parsed.records, &parsed.source_format)
            .await
    }

    async fn import_archive_rows(
        &self,
        records: &[Value],
        source_format: &str,
    ) -> Result<ImportOutcome, StoreError> {
        let mut normalized = Vec::with_capacity(records.len());
        let mut seen_ids = HashSet::new();
        for record in records {
            let record = normalize_record(record.clone());
            validate_record(&record)?;
            if !unique_backup_id(&record, &mut seen_ids) {
                return Err(StoreError::Invalid("备份中存在重复档案编号，请先恢复冲突记录为独立档案".into()));
            }
            normalized.push(record);
        }
        // Resolve the device identity before taking the write gate: device_id()
        // itself may insert the setting and therefore takes the same gate.
        let device_id = self.device_id().await?;
        let _gate = self.write_gate.lock().await;
        let mut tx = self.pool.begin().await?;
        let mut outcome = ImportOutcome::default();

        // Existing databases can contain casing variants. Keep exact-key
        // lookups for CRUD so both originals remain individually accessible.
        let ids: Vec<_> = normalized.iter().map(|r| record_text(r, "id")).collect();
        let aliases: Vec<String> = sqlx::query_scalar(
            "SELECT id FROM archives
             WHERE id COLLATE NOCASE IN (SELECT value FROM json_each(?1))
             AND id NOT IN (SELECT value FROM json_each(?1)) ORDER BY id",
        )
        .bind(serde_json::to_string(&ids).expect("archive IDs serialize"))
        .fetch_all(&mut *tx)
        .await?;
        let aliases: HashMap<_, _> = aliases
            .into_iter()
            .map(|id| (id.to_ascii_lowercase(), id))
            .collect();
        normalized.retain(|record| {
            let id = record_text(record, "id");
            if let Some(existing) = aliases.get(&id.to_ascii_lowercase()) {
                outcome.conflicts.push(json!({"id":id, "existingId":existing, "reason":"id"}));
                return false;
            }
            true
        });

        for record in normalized
            .iter()
            .filter(|record| record.get("deletedAt").map(Value::is_null).unwrap_or(true))
        {
            let id = record_text(record, "id").to_string();
            let match_browser_ids = matches!(source_format, "horosa-local-charts" | "horosa-local-cases");
            if let Some(existing) = fetch_record(&mut tx, &id, false).await? {
                let same = comparable(&existing) == comparable(record);
                if same
                    && !outcome
                        .conflicts
                        .iter()
                        .any(|conflict| conflict["id"] == id)
                {
                    outcome.skipped += 1;
                } else {
                    outcome.conflicts.push(json!({
                        "id": id, "existingId": id, "reason": "id"
                    }));
                }
                continue;
            }
            // A same-id recycled record is restored only when it is the exact
            // same content. A different backup must not overwrite the bin.
            if let Some(existing) = fetch_record(&mut tx, &id, true).await? {
                let deleted = existing
                    .get("deletedAt")
                    .map(|value| !value.is_null())
                    .unwrap_or(false);
                if deleted {
                    let mut restored = existing.clone();
                    if let Some(object) = restored.as_object_mut() {
                        object.insert("deletedAt".into(), Value::Null);
                    }
                    if restored == *record {
                        if let Some(owner) = active_pc_owner(&mut tx, record, match_browser_ids).await? {
                            outcome.conflicts.push(json!({
                                "id": id, "existingId": owner["id"], "reason": "legacy-identity"
                            }));
                            continue;
                        }
                        update_record_json(&mut tx, record, None).await?;
                        outcome.imported += 1;
                    } else {
                        outcome.conflicts.push(json!({
                            "id": id, "existingId": id, "reason": "id"
                        }));
                    }
                    continue;
                }
            }
            if let Some(existing) = active_pc_owner(&mut tx, record, match_browser_ids).await? {
                if existing["legacy"]["raw"] == record["legacy"]["raw"] {
                    outcome.skipped += 1;
                } else {
                    outcome.conflicts.push(json!({
                        "id": id, "existingId": existing["id"], "reason": "legacy-identity"
                    }));
                }
                continue;
            }
            insert_record(&mut tx, record, &device_id, None).await?;
            outcome.imported += 1;
        }

        for record in normalized.iter().filter(|record| {
            record
                .get("deletedAt")
                .map(|value| !value.is_null())
                .unwrap_or(false)
        }) {
            let id = record_text(record, "id").to_string();
            let active = sqlx::query("SELECT 1 FROM archives WHERE id = ? AND deleted_at IS NULL")
                .bind(&id)
                .fetch_optional(&mut *tx)
                .await?;
            if active.is_some() {
                outcome.conflicts.push(json!({
                    "id": id, "existingId": id, "reason": "id"
                }));
                continue;
            }
            if let Some(existing) = fetch_record(&mut tx, &id, true).await? {
                if comparable(&existing) == comparable(record) {
                    outcome.skipped += 1;
                } else {
                    outcome.conflicts.push(json!({
                        "id": id, "existingId": id, "reason": "id"
                    }));
                }
                continue;
            }
            insert_record(&mut tx, record, &device_id, None).await?;
            outcome.imported += 1;
        }

        let active: i64 =
            sqlx::query("SELECT COUNT(*) AS count FROM archives WHERE deleted_at IS NULL")
                .fetch_one(&mut *tx)
                .await?
                .try_get("count")?;
        let trashed: i64 =
            sqlx::query("SELECT COUNT(*) AS count FROM archives WHERE deleted_at IS NOT NULL")
                .fetch_one(&mut *tx)
                .await?
                .try_get("count")?;
        outcome.total = active + trashed;
        tx.commit().await?;
        Ok(outcome)
    }

    pub async fn tag_counts(&self) -> Result<Vec<Value>, StoreError> {
        let rows = sqlx::query(
            "SELECT t.id, t.name, t.color, COUNT(a.id) AS count
             FROM tags t JOIN archive_tags at ON at.tag_id = t.id
             JOIN archives a ON a.id = at.archive_id AND a.deleted_at IS NULL
             GROUP BY t.id, t.name, t.color ORDER BY t.name COLLATE NOCASE",
        )
        .fetch_all(&self.pool)
        .await?;
        rows.iter()
            .map(|row| {
                Ok(json!({
                    "id": row.try_get::<String, _>("id")?,
                    "name": row.try_get::<String, _>("name")?,
                    "color": row.try_get::<Option<String>, _>("color")?,
                    "count": row.try_get::<i64, _>("count")?,
                }))
            })
            .collect()
    }
}
