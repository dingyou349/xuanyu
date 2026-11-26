//! Backup envelope handling shared by `/archives/import` and `/backups/import`.

use super::validate::{self, legacy_identity, MAX_IMPORT_BYTES, MAX_IMPORT_RECORDS};
use super::StoreError;
use serde_json::{json, Value};

pub struct ParsedImport {
    pub records: Vec<Value>,
    pub source_format: String,
    pub warnings: Vec<Value>,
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

pub fn parse_envelope(body: &Value) -> Result<ParsedImport, StoreError> {
    if validate::json_bytes(body) > MAX_IMPORT_BYTES {
        return Err(StoreError::Invalid("backup exceeds 50 MiB".into()));
    }
    let Some(envelope) = body.as_object() else {
        return Err(StoreError::Invalid(
            "backup envelope must be an object".into(),
        ));
    };
    // `/archives/import` accepts a bare records object. `/backups/import` accepts
    // the full v2 envelope. Both end up in the same importer.
    if envelope.contains_key("records") {
        let format = envelope
            .get("format")
            .and_then(Value::as_str)
            .unwrap_or("horosa-archive")
            .to_string();
        if format != "horosa-archive" {
            return Err(StoreError::Invalid(format!(
                "unsupported backup format: {format}"
            )));
        }
        if let Some(version) = envelope.get("version") {
            if version.as_u64() != Some(1) && version.as_u64() != Some(2) {
                return Err(StoreError::Invalid(
                    "unsupported backup version; expected 1 or 2".into(),
                ));
            }
        }
        let Some(records) = envelope.get("records").and_then(Value::as_array) else {
            return Err(StoreError::Invalid("records must be an array".into()));
        };
        if records.len() > MAX_IMPORT_RECORDS {
            return Err(StoreError::Invalid("backup exceeds 1000 records".into()));
        }
        let mut normalized = Vec::with_capacity(records.len());
        for record in records {
            let record = validate::normalize_record(record.clone());
            validate::validate_record(&record)?;
            normalized.push(record);
        }
        let warnings = normalized.iter().flat_map(warnings_for).collect();
        return Ok(ParsedImport {
            records: normalized,
            source_format: format,
            warnings,
        });
    }
    let format = envelope.get("format").and_then(Value::as_str).unwrap_or("");
    if format == "horosa-local-charts" || format == "horosa-local-cases" {
        // Converting legacy PC rows requires the field-preservation map in
        // web/src/archive/backup.ts. Refuse rather than inventing a partial map.
        return Err(StoreError::Invalid(
            "PC 本地备份需由 web 客户端转换后导入（会保留未映射字段与警告）".into(),
        ));
    }
    Err(StoreError::Invalid(
        "backup envelope is missing records".into(),
    ))
}
