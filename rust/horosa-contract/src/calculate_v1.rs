//! Versioned calculation envelope shared by the native and browser transports.
use crate::ContractError;
use horosa_ephe::runtime_clock::MonotonicInstant;
use serde_json::{json, Value};

pub const CONTRACT_VERSION: u32 = 1;

pub struct Host<'a> {
    pub engine_version: &'a str,
    pub catalog_version: &'a str,
    pub request_id: &'a dyn Fn() -> String,
    pub now: &'a dyn Fn() -> String,
}

const CALCULATE_V1_FIELDS: &[&str] = &[
    "kind",
    "name",
    "params",
    "clientRequestId",
    "mode",
    "resultMode",
    "resultPath",
    "resultOffset",
    "resultLimit",
    "timeoutMs",
    "priority",
    "includeWarnings",
];

pub fn calculate(body: &Value, today: Option<(i64, i64, i64)>, host: Host<'_>) -> (u16, Value) {

    let Some(obj) = body.as_object() else {
        return (400, json!({"code":"INVALID_INPUT","message":"请求必须是 JSON 对象"}));
    };
    if let Some(unknown) = obj.keys().find(|key| !CALCULATE_V1_FIELDS.contains(&key.as_str())) {
        return (
            400,
            json!({"code":"INVALID_INPUT","message":format!("未知字段 {unknown}")}),
        );
    }

    let mode = obj.get("mode").and_then(Value::as_str).unwrap_or("auto");
    if !matches!(mode, "auto" | "sync" | "async") {
        return (400, json!({"code":"INVALID_INPUT","message":"mode 只能是 auto/sync/async"}));
    }
    if mode == "async" {
        return (
            501,
            json!({"code":"ASYNC_NOT_READY","message":"异步 Job 队列将在 M4 提供；请使用 sync/auto"}),
        );
    }
    let result_mode = obj.get("resultMode").and_then(Value::as_str).unwrap_or("full");
    if result_mode != "full" {
        return (
            501,
            json!({"code":"RESULT_MODE_NOT_READY","message":format!("resultMode={result_mode} 将在 M4 提供")}),
        );
    }

    let request_id = obj
        .get("clientRequestId")
        .and_then(Value::as_str)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| (host.request_id)());

    let started = MonotonicInstant::now().ok();
    // Transport fields have already been checked above. The chart contract
    // accepts only kind, name and params.
    let chart = json!({"kind":body["kind"],"name":body["name"],"params":body["params"]});
    let validated = match crate::validate(&chart) {
        Ok(value) => value,
        Err(ContractError::InvalidInput) => {
            return (400, json!({"code":"INVALID_INPUT","requestId":request_id,"message":"请求参数不正确"}));
        }
        Err(ContractError::Engine(error)) => {
            return (500, json!({"code":"ENGINE_ERROR","requestId":request_id,"message":error}));
        }
    };
    let kind = validated.module.kind;
    if !crate::has_legacy(kind) {
        return (
            501,
            json!({
                "code":"NOT_MIGRATED",
                "requestId":request_id,
                "message":"技法迁移中：Rust 引擎尚未实现该模块（不回落 Java/Python）"
            }),
        );
    }
    let computed = match today { Some(today) => crate::calculate_legacy_at(&validated, today), None => crate::calculate_legacy(&validated) };
    let result = match computed {
        Ok(value) => value,
        Err(ContractError::InvalidInput) => {
            return (400, json!({"code":"INVALID_INPUT","requestId":request_id,"message":"请求参数不正确"}));
        }
        Err(ContractError::Engine(error)) => {
            return (500, json!({"code":"ENGINE_ERROR","requestId":request_id,"message":error}));
        }
    };
    let total_bytes = serde_json::to_vec(&result).map(|bytes| bytes.len()).unwrap_or(0);
    (
        200,
        json!({
            "requestId": request_id,
            "kind": body.get("kind").cloned().unwrap_or(Value::Null),
            "name": body.get("name").cloned().unwrap_or(Value::Null),
            "params": body.get("params").cloned().unwrap_or(Value::Null),
            "result": result,
            "resultMeta": {
                "mode": "full",
                "totalBytes": total_bytes,
                "returnedBytes": total_bytes,
                "truncated": false,
                "nextCursor": Value::Null,
                "path": Value::Null,
            },
            "engineVersion": host.engine_version,
            "contractVersion": CONTRACT_VERSION,
            "catalogVersion": host.catalog_version,
            "assetsVersion": Value::Null,
            "calculatedAt": (host.now)(),
            "elapsedMs": started.and_then(|time| time.elapsed().ok()).unwrap_or_default().as_millis() as u64,
            "cached": false,
            "cacheAgeMs": Value::Null,
            "seed": Value::Null,
            "warnings": [],
        }),
    )
}
