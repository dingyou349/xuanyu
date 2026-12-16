//! Backup envelope handling shared by `/archives/import` and `/backups/import`.

use super::validate::{self, legacy_identity, MAX_IMPORT_BYTES, MAX_IMPORT_RECORDS};
use super::StoreError;
use serde_json::{json, Map, Value};
use std::collections::HashSet;

pub struct ParsedImport {
    pub records: Vec<Value>,
    pub source_format: String,
    pub warnings: Vec<Value>,
}

pub(super) fn empty_backup(stamp: &str) -> Value {
    json!({"format":"xuanyu-archive","version":2,"exportedAt":stamp,"records":[]})
}

pub(super) fn projected_backup_size(bytes: usize, record: &Value, first: bool) -> usize {
    bytes.saturating_add(validate::json_bytes(record)).saturating_add(usize::from(!first))
}

fn warnings_for(record: &Value) -> Vec<Value> {
    let Some(legacy) = record.get("legacy") else {
        return Vec::new();
    };
    let mut warnings = Vec::new();
    let unmapped = legacy
        .get("unmappedFields")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    if !unmapped.is_empty() {
        warnings.push(json!({
            "recordId": record.get("id").cloned().unwrap_or(Value::Null),
            "code": "unmapped-fields",
            "fields": unmapped,
            "message": "以下字段仅保留在原始档案中",
        }));
    }
    if record.get("chart").is_none() {
        warnings.push(json!({
            "recordId": record.get("id").cloned().unwrap_or(Value::Null),
            "code": "legacy-only",
            "message": "待适配 PC 档案：已保留原始内容，尚不能恢复为完整计算结果",
        }));
    }
    let format = legacy.get("format").and_then(Value::as_str).unwrap_or("");
    if record.get("recoveredFromId").is_none()
        && (format == "horosa-local-charts" || format == "horosa-local-cases")
        && legacy_identity(record).is_none()
    {
        warnings.push(json!({
            "recordId": record.get("id").cloned().unwrap_or(Value::Null),
            "code": "missing-cid",
            "message": "PC 档案缺少 cid，无法识别重复导入；再次导入会生成新记录",
        }));
    }
    warnings
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct PcArchiveFields {
    input_fields: Vec<String>,
    note_fields: Vec<String>,
    case_verdict_memo_key: String,
    case_verdict_fields: Vec<String>,
}

fn case_verdict_values<'a>(row: &'a Value) -> impl Iterator<Item = (&'static str, &'a Value)> {
    pc_archive_fields()
        .case_verdict_fields
        .iter()
        .filter_map(move |key| row.get(key).map(|value| (key.as_str(), value)))
}

pub(super) fn case_verdict_memo_key() -> &'static str {
    &pc_archive_fields().case_verdict_memo_key
}

pub(super) fn legacy_case_verdict_memo(row: &Value) -> Option<String> {
    let verdict: Map<String, Value> = case_verdict_values(row)
        .map(|(key, value)| (key.to_owned(), value.clone()))
        .collect();
    (!verdict.is_empty()).then(|| Value::Object(verdict).to_string())
}

fn pc_archive_fields() -> &'static PcArchiveFields {
    static FIELDS: std::sync::OnceLock<PcArchiveFields> = std::sync::OnceLock::new();
    FIELDS.get_or_init(|| {
        serde_json::from_str(include_str!(
            "../../../../shared/archives/legacy-fields.json"
        ))
        .expect("shared legacy archive fields")
    })
}

fn complete_native_snapshot(payload: Option<&Value>) -> Option<Value> {
    let mut value = match payload? {
        Value::String(text) => serde_json::from_str(text).ok()?,
        value @ Value::Object(_) => value.clone(),
        _ => return None,
    };
    let snapshot = value.as_object_mut()?;
    // Only promote snapshots that the native archive can validate. The PC
    // result bundle and other opaque payloads remain in the original record.
    if snapshot.contains_key("calculationFormat")
        || !snapshot
            .get("result")
            .and_then(Value::as_object)
            .is_some_and(|result| !result.is_empty())
    {
        return None;
    }
    let params = snapshot.get_mut("params")?.as_object_mut()?;
    if let Some(gender) = params.get_mut("gender") {
        let female = match gender {
            Value::Bool(male) => Some(!*male),
            Value::Number(value) => value.as_f64().map(|number| number == 0.0),
            _ => None,
        };
        if let Some(female) = female {
            *gender = json!(if female { "female" } else { "male" });
        }
    }
    if ["date", "time", "zone", "gender"]
        .iter()
        .any(|key| !params.get(*key).is_some_and(Value::is_string))
        || ["latitude", "longitude"].iter().any(|key| {
            !params
                .get(*key)
                .and_then(Value::as_f64)
                .is_some_and(f64::is_finite)
        })
    {
        return None;
    }
    if snapshot.contains_key("calculationId") {
        validate::text(snapshot.get("calculationId"), "chart.calculationId", 1, 160).ok()?;
    }
    snapshot.retain(|key, _| {
        matches!(
            key.as_str(),
            "kind"
                | "name"
                | "params"
                | "coreVersion"
                | "result"
                | "calculatedAt"
                | "calculationId"
        )
    });
    validate::validate_chart(&value, value.get("kind")?.as_str()?).ok()?;
    Some(value)
}

fn preserve_pc_row(
    row: &Value,
    format: &str,
    record_type: &str,
    timestamp: &str,
) -> Result<Value, StoreError> {
    let original = row
        .as_object()
        .ok_or_else(|| StoreError::Invalid("PC row must be an object".into()))?;
    let fields = pc_archive_fields();
    let mut mapped = HashSet::new();
    let mut inputs = Map::new();
    for key in &fields.input_fields {
        if let Some(value) = original.get(key) {
            mapped.insert(key.as_str());
            inputs.insert(key.clone(), value.clone());
        }
    }
    let mut notes = Vec::new();
    for key in &fields.note_fields {
        match original.get(key) {
            Some(Value::String(value)) => {
                mapped.insert(key.as_str());
                if !value.is_empty() {
                    notes.push(if matches!(key.as_str(), "memo" | "notes") {
                        value.clone()
                    } else {
                        format!("{key}: {value}")
                    });
                }
            }
            Some(Value::Null) => {
                mapped.insert(key.as_str());
            }
            _ => {}
        }
    }
    let chart = complete_native_snapshot(row.get("payload"));
    if chart.is_some() {
        mapped.insert("payload");
    }
    let name_key = if record_type == "case" && row["event"].is_string() {
        "event"
    } else {
        "name"
    };
    let name = if let Some(name) = original.get(name_key).and_then(Value::as_str) {
        mapped.insert(name_key);
        name
    } else {
        chart
            .as_ref()
            .and_then(|chart| chart["name"].as_str())
            .unwrap_or("待适配 PC 档案")
    };
    let kind = chart
        .as_ref()
        .and_then(|chart| chart["kind"].as_str())
        .or_else(|| {
            ["sourceModule", "chartType", "caseType"]
                .into_iter()
                .find_map(|key| {
                    original
                        .get(key)
                        .and_then(Value::as_str)
                        .filter(|value| !value.is_empty())
                })
        })
        .unwrap_or("pc-legacy");
    if row
        .get("cid")
        .is_some_and(|cid| cid.is_number() || cid.as_str().is_some_and(|value| !value.is_empty()))
    {
        mapped.insert("cid");
    }
    let mut settings = json!({"pcInput": inputs});
    if let Some(value) = row.get("settings").filter(|settings| settings.is_object()) {
        mapped.insert("settings");
        settings["pcSettings"] = value.clone();
    }
    let verdict = if record_type == "case" {
        mapped.extend(case_verdict_values(row).map(|(key, _)| key));
        legacy_case_verdict_memo(row)
    } else {
        None
    };
    let mut unmapped: Vec<_> = original
        .keys()
        .filter(|key| !mapped.contains(key.as_str()))
        .collect();
    unmapped.sort_by(|left, right| left.encode_utf16().cmp(right.encode_utf16()));
    let mut record = json!({
        "formatVersion": 1, "id": uuid::Uuid::new_v4().to_string(),
        "createdAt": timestamp, "updatedAt": timestamp, "name": name, "kind": kind,
        "recordType": record_type, "notes": notes.join("\n\n"), "settings": settings,
        "legacy": { "format": format, "raw": row, "unmappedFields": unmapped }
    });
    if let Some(chart) = chart {
        record["chart"] = chart;
    }
    if let Some(verdict) = verdict {
        record["memos"] = json!({(case_verdict_memo_key()): verdict});
    }
    Ok(record)
}

pub fn parse_envelope(body: &Value) -> Result<ParsedImport, StoreError> {
    if validate::json_bytes(body) > MAX_IMPORT_BYTES {
        return Err(StoreError::Invalid("backup exceeds 50 MiB".into()));
    }
    let Some(envelope) = body.as_object() else {
        return Err(StoreError::Invalid(
            "backup envelope must be an object".into(),
        ));
    };
    let (format, field, pc_type) = match envelope.get("format").and_then(Value::as_str) {
        Some("horosa-local-charts") => ("horosa-local-charts", "charts", Some("chart")),
        Some("horosa-local-cases") => ("horosa-local-cases", "cases", Some("case")),
        None if !envelope.contains_key("records")
            && envelope.get("format").is_none_or(Value::is_null) =>
        {
            match (
                envelope.contains_key("charts"),
                envelope.contains_key("cases"),
            ) {
                (true, false) => ("horosa-local-charts", "charts", Some("chart")),
                (false, true) => ("horosa-local-cases", "cases", Some("case")),
                _ => {
                    return Err(StoreError::Invalid(
                        "backup envelope is missing an unambiguous record list".into(),
                    ))
                }
            }
        }
        Some(format) if format != "xuanyu-archive" => {
            return Err(StoreError::Invalid(format!(
                "unsupported backup format: {format}"
            )));
        }
        _ => ("xuanyu-archive", "records", None),
    };
    if pc_type.is_some()
        && ["records", "charts", "cases"]
            .into_iter()
            .any(|other| other != field && envelope.contains_key(other))
    {
        return Err(StoreError::Invalid(
            "backup contains more than one record list".into(),
        ));
    }
    if let Some(version) = envelope.get("version") {
        let valid = if pc_type.is_some() {
            version.as_u64() == Some(1)
        } else {
            matches!(version.as_u64(), Some(1 | 2))
        };
        if !valid {
            return Err(StoreError::Invalid(if pc_type.is_some() {
                "unsupported backup version; expected 1".into()
            } else {
                "unsupported backup version; expected 1 or 2".into()
            }));
        }
    }
    let records = envelope
        .get(field)
        .and_then(Value::as_array)
        .ok_or_else(|| StoreError::Invalid(format!("{field} must be an array")))?;
    if records.len() > MAX_IMPORT_RECORDS {
        return Err(StoreError::Invalid("backup exceeds 1000 records".into()));
    }
    // The browser already converted PC rows and assigned their archive IDs.
    // Only its unversioned import request can opt in to PC number matching.
    let source_format = match envelope.get("sourceFormat") {
        Some(source) if !envelope.contains_key("format") && field == "records"
            && !envelope.contains_key("version") =>
        {
            let source = source.as_str().unwrap_or_default();
            let kind = match source {
                "horosa-local-charts" => "chart",
                "horosa-local-cases" => "case",
                _ => return Err(StoreError::Invalid("unsupported backup source".into())),
            };
            if records.iter().any(|row| {
                row["legacy"]["format"] != source || row["recordType"] != kind
            }) {
                return Err(StoreError::Invalid("backup source does not match records".into()));
            }
            source
        }
        _ => format,
    };
    let mut normalized = Vec::with_capacity(records.len());
    let stamp = super::now();
    let mut projected_bytes = (source_format != "xuanyu-archive")
        .then(|| validate::json_bytes(&empty_backup(&stamp)));
    for record in records {
        let record = if let Some(record_type) = pc_type {
            preserve_pc_row(record, format, record_type, &stamp)?
        } else {
            record.clone()
        };
        let record = validate::normalize_record(record);
        validate::validate_record(&record)?;
        if let Some(total) = &mut projected_bytes {
            *total = projected_backup_size(*total, &record, normalized.is_empty());
            if *total > MAX_IMPORT_BYTES {
                return Err(StoreError::Invalid(
                    "converted backup exceeds 50 MiB".into(),
                ));
            }
        }
        normalized.push(record);
    }
    let warnings = normalized.iter().flat_map(warnings_for).collect();
    Ok(ParsedImport {
        records: normalized,
        source_format: source_format.into(),
        warnings,
    })
}

#[cfg(test)]
#[path = "import_tests.rs"]
mod tests;
