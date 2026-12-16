//! Server-side mirror of the archive limits in `web/src/archive/types.ts`.
//! Full PC-result provenance is still validated by the web client; here we
//! enforce every limit the database and backup contract depend on, so invalid
//! records never enter SQLite.

use serde_json::{Map, Value};
use std::collections::HashSet;

pub const MAX_IMPORT_RECORDS: usize = 1000;
pub const MAX_IMPORT_BYTES: usize = 50 * 1024 * 1024;
pub const MAX_RESULT_BYTES: usize = 8 * 1024 * 1024;
pub const MAX_SETTINGS_BYTES: usize = 256 * 1024;
pub const MAX_TAGS: usize = 20;
pub const MAX_TAG_LENGTH: usize = 40;
pub const MAX_GROUP_LENGTH: usize = 60;
pub const MAX_MEMOS: usize = 40;
pub const MAX_MEMO_LENGTH: usize = 20000;
pub const MAX_NAME: usize = 80;
pub const MAX_KIND: usize = 80;
pub const MAX_NOTES: usize = 20000;

pub fn is_object(value: &Value) -> bool {
    value.is_object()
}

pub fn codepoints(value: &str) -> usize {
    value.chars().count()
}

pub fn json_bytes(value: &Value) -> usize {
    serde_json::to_vec(value)
        .map(|bytes| bytes.len())
        .unwrap_or(usize::MAX)
}

pub fn is_uuid(value: &str) -> bool {
    let bytes = value.as_bytes();
    if bytes.len() != 36 {
        return false;
    }
    for (index, byte) in bytes.iter().enumerate() {
        match index {
            8 | 13 | 18 | 23 => {
                if *byte != b'-' {
                    return false;
                }
            }
            _ => {
                if !byte.is_ascii_hexdigit() {
                    return false;
                }
            }
        }
    }
    true
}

pub fn is_timestamp(value: &str) -> bool {
    value.len() <= 80
        && (chrono::DateTime::parse_from_rfc3339(value).is_ok()
            || chrono::NaiveDate::parse_from_str(value, "%Y-%m-%d").is_ok())
}

pub fn text(value: Option<&Value>, field: &str, min: usize, max: usize) -> Result<String, String> {
    let Some(Value::String(text)) = value else {
        return Err(format!("{field} must be a string"));
    };
    let length = codepoints(text);
    if length < min || length > max {
        return Err(format!(
            "{field} must contain {min}–{max} Unicode codepoints"
        ));
    }
    Ok(text.clone())
}

pub fn optional_text(value: Option<&Value>, field: &str, max: usize) -> Result<String, String> {
    match value {
        None | Some(Value::Null) => Ok(String::new()),
        Some(Value::String(text)) => {
            if codepoints(text) > max {
                return Err(format!(
                    "{field} must contain at most {max} Unicode codepoints"
                ));
            }
            Ok(text.clone())
        }
        _ => Err(format!("{field} must be a string")),
    }
}

pub fn tags(value: Option<&Value>) -> Result<Vec<String>, String> {
    let Some(value) = value else {
        return Ok(Vec::new());
    };
    if value.is_null() {
        return Ok(Vec::new());
    }
    let Some(items) = value.as_array() else {
        return Err("tags must be a string array".into());
    };
    if items.len() > MAX_TAGS {
        return Err(format!("tags exceeds {MAX_TAGS} entries"));
    }
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for item in items {
        let tag = text(Some(item), "tags[]", 1, MAX_TAG_LENGTH)?;
        if seen.insert(tag.clone()) {
            out.push(tag);
        }
    }
    Ok(out)
}

pub fn memos(value: Option<&Value>) -> Result<Map<String, Value>, String> {
    let Some(value) = value else {
        return Ok(Map::new());
    };
    if value.is_null() {
        return Ok(Map::new());
    }
    let Some(object) = value.as_object() else {
        return Err("memos must be a string map".into());
    };
    if object.len() > MAX_MEMOS {
        return Err(format!("memos exceeds {MAX_MEMOS} entries"));
    }
    for (key, value) in object {
        if codepoints(key) > 80 {
            return Err("memos keys must contain at most 80 Unicode codepoints".into());
        }
        match value {
            Value::String(text) if codepoints(text) <= MAX_MEMO_LENGTH => {}
            _ => return Err("memos values must be strings of at most 20000 codepoints".into()),
        }
    }
    Ok(object.clone())
}

pub(super) fn validate_chart(chart: &Value, kind: &str) -> Result<(), String> {
    let Some(chart) = chart.as_object() else {
        return Err("chart must be an object".into());
    };
    let name = text(chart.get("name"), "chart.name", 0, MAX_NAME)?;
    let _ = name;
    let chart_kind = text(chart.get("kind"), "chart.kind", 1, MAX_KIND)?;
    if chart_kind != kind {
        return Err("archive kind must match chart.kind".into());
    }
    text(chart.get("coreVersion"), "chart.coreVersion", 1, 160)?;
    let calculated_at = text(chart.get("calculatedAt"), "chart.calculatedAt", 1, 80)?;
    if !is_timestamp(&calculated_at) {
        return Err("chart.calculatedAt must be a valid timestamp".into());
    }
    if !chart.get("params").is_some_and(Value::is_object) {
        return Err("chart.params must be a JSON object".into());
    }
    let Some(result) = chart.get("result") else {
        return Err("chart.result is required".into());
    };
    if json_bytes(result) > MAX_RESULT_BYTES {
        return Err("chart.result exceeds 8 MiB".into());
    }
    if let Some(format) = chart.get("calculationFormat") {
        if format != "pc-v1" {
            return Err("chart.calculationFormat must be pc-v1".into());
        }
    }
    Ok(())
}

fn validate_legacy(legacy: &Value) -> Result<(), String> {
    let Some(legacy) = legacy.as_object() else {
        return Err("legacy must be an object".into());
    };
    text(legacy.get("format"), "legacy.format", 1, 160)?;
    if !legacy.contains_key("raw") {
        return Err("legacy.raw is required".into());
    }
    let Some(fields) = legacy.get("unmappedFields").and_then(Value::as_array) else {
        return Err("legacy.unmappedFields must be a string array".into());
    };
    if fields.iter().any(|field| !field.is_string()) {
        return Err("legacy.unmappedFields must be a string array".into());
    }
    Ok(())
}

/// Validate one backup-v2 record. `normalize_record` must run first so absent
/// lifecycle fields are compared and stored consistently.
pub fn validate_record(record: &Value) -> Result<(), String> {
    let Some(object) = record.as_object() else {
        return Err("archive record must be an object".into());
    };
    if object.get("formatVersion").and_then(Value::as_u64) != Some(1) {
        return Err("archive formatVersion must be 1".into());
    }
    let id = text(object.get("id"), "id", 1, 160)?;
    if !is_uuid(&id) {
        return Err("id must be a UUID".into());
    }
    if let Some(source) = object.get("recoveredFromId") {
        let source = text(Some(source), "recoveredFromId", 1, 160)?;
        if !is_uuid(&source) || source.eq_ignore_ascii_case(&id) {
            return Err("recoveredFromId must be a different UUID".into());
        }
    }
    for field in ["createdAt", "updatedAt"] {
        let stamp = text(object.get(field), field, 1, 80)?;
        if !is_timestamp(&stamp) {
            return Err(format!("{field} must be a valid timestamp"));
        }
    }
    let record_type = text(object.get("recordType"), "recordType", 1, 16)?;
    if record_type != "chart" && record_type != "case" {
        return Err("recordType must be chart or case".into());
    }
    let name = text(object.get("name"), "name", 0, MAX_NAME)?;
    let _ = name;
    let kind = text(object.get("kind"), "kind", 1, MAX_KIND)?;
    let notes = optional_text(object.get("notes"), "notes", MAX_NOTES)?;
    let _ = notes;
    let settings = object
        .get("settings")
        .ok_or_else(|| "settings must be a JSON object".to_string())?;
    if !settings.is_object() {
        return Err("settings must be a JSON object".into());
    }
    if json_bytes(settings) > MAX_SETTINGS_BYTES {
        return Err("settings exceeds 256 KiB".into());
    }
    tags(object.get("tags"))?;
    memos(object.get("memos"))?;
    if !object
        .get("pinned")
        .map(|value| value.as_bool().is_some())
        .unwrap_or(true)
    {
        return Err("pinned must be a boolean".into());
    }
    optional_text(object.get("group"), "group", MAX_GROUP_LENGTH)?;
    if let Some(deleted_at) = object.get("deletedAt") {
        if !deleted_at.is_null() {
            let stamp = text(Some(deleted_at), "deletedAt", 1, 80)?;
            if !is_timestamp(&stamp) {
                return Err("deletedAt must be a valid timestamp".into());
            }
        }
    }
    match (object.get("chart"), object.get("legacy")) {
        (None, None) => return Err("archive must contain chart or legacy".into()),
        (Some(chart), _) => validate_chart(chart, &kind)?,
        _ => {}
    }
    if let Some(legacy) = object.get("legacy") {
        validate_legacy(legacy)?;
    }
    if let Some(source) = object.get("cloudSource") {
        let Some(source) = source.as_object() else {
            return Err("invalid cloudSource".into());
        };
        text(source.get("userId"), "cloudSource.userId", 1, 160)?;
        text(source.get("id"), "cloudSource.id", 1, 160)?;
        let revision = source.get("revision").and_then(Value::as_i64);
        if revision.map_or(true, |revision| revision < 0) {
            return Err("invalid cloudSource".into());
        }
    }
    if json_bytes(record) > MAX_RESULT_BYTES + MAX_SETTINGS_BYTES + 1024 * 1024 {
        return Err("archive record is too large".into());
    }
    Ok(())
}

/// Fill the same defaults as `normalizeArchiveRecord` in the web archive layer.
pub fn normalize_record(mut record: Value) -> Value {
    let Some(object) = record.as_object_mut() else {
        return record;
    };
    object.entry("deletedAt").or_insert(Value::Null);
    object
        .entry("tags")
        .or_insert_with(|| Value::Array(Vec::new()));
    object.entry("pinned").or_insert(Value::Bool(false));
    object
        .entry("group")
        .or_insert_with(|| Value::String(String::new()));
    object
        .entry("memos")
        .or_insert_with(|| Value::Object(Map::new()));
    record
}

pub fn legacy_identity(record: &Value) -> Option<String> {
    // A conflict recovery intentionally preserves an independent copy of the
    // old PC row, even though its original cid is identical.
    if record.get("recoveredFromId").is_some() {
        return None;
    }
    let legacy = record.get("legacy")?.as_object()?;
    let format = legacy.get("format")?.as_str()?;
    if format != "horosa-local-charts" && format != "horosa-local-cases" {
        return None;
    }
    let cid = legacy.get("raw")?.get("cid")?;
    let cid = match cid {
        Value::String(value) if !value.is_empty() => value.clone(),
        Value::Number(value) => value.to_string(),
        _ => return None,
    };
    Some(
        serde_json::to_string(&Value::Array(vec![
            Value::String(format.to_string()),
            Value::String(cid),
        ]))
        .expect("identity serializes"),
    )
}
