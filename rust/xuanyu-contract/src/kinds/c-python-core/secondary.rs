//! `secondary`（次限推运）契约：旧 Spring → 固定核心 `/astroextra/progressions`。
//!
//! 旧 Spring 对外只回 `{target, ageDays, methods[3]}`，且做三处形状归一：
//! - 时刻对象只留 `{jd, datetime, date, time}`（`time` 为整秒 `HH:MM:SS`，不含引擎内部 `timeFull`）；
//! - 方法体去掉引擎内部 `jd`；
//! - 星位去掉引擎内部 `speed` / `retrograde`（旧核心只给 `lonspeed`）。
//!
//! 数值内核 = `astro_direction_swiss_original::progression`（与本仓 chart3d 同一 Swiss 会话口径；
//! 实测 12 个星位 lon/lat/signlon/lonspeed 与金标逐位相同）。
//!
//! 2026-10-23 从 `crate::secondary` 原样搬移（只 move 不改语义）。

use crate::{calculate_engine_error as engine_err, java_args, ContractError, Validated};
use serde_json::{json, Map, Value};

/// `{jd, datetime, date, time, timeFull}` → 旧 Spring 的 `{jd, datetime, date, time}`（整秒）。
fn stamp(v: &Value) -> Value {
    let full = v
        .get("timeFull")
        .and_then(Value::as_str)
        .or_else(|| v.get("time").and_then(Value::as_str))
        .unwrap_or("");
    let mut out = Map::new();
    for key in ["jd", "datetime", "date"] {
        out.insert(key.to_string(), v.get(key).cloned().unwrap_or(Value::Null));
    }
    out.insert("time".into(), json!(full));
    Value::Object(out)
}

/// 星位：只留旧核心暴露的 6 个键。
fn position(v: &Value) -> Value {
    let mut out = Map::new();
    for key in ["id", "lon", "lat", "sign", "signlon", "lonspeed"] {
        out.insert(key.to_string(), v.get(key).cloned().unwrap_or(Value::Null));
    }
    Value::Object(out)
}

fn method_entry(v: &Value) -> Value {
    let positions = v
        .get("positions")
        .and_then(Value::as_array)
        .map(|rows| rows.iter().map(position).collect::<Vec<_>>())
        .unwrap_or_default();
    json!({
        "method": v.get("method").cloned().unwrap_or(Value::Null),
        "label": v.get("label").cloned().unwrap_or(Value::Null),
        "progressedDate": v.get("progressedDate").map(stamp).unwrap_or(Value::Null),
        "positions": positions,
        "aspectsToNatal": v.get("aspectsToNatal").cloned().unwrap_or_else(|| json!([])),
    })
}

pub fn legacy(v: &Validated) -> Result<Value, ContractError> {
    if v.options.contains_key("minorVariant") || v.options.contains_key("orb") {
        return crate::astroextra_reference_api::calculate_java("progressions", &crate::map_arguments(v)).map_err(engine_err);
    }
    let mut args = java_args(v);
    // 旧核心允许「目标早于出生」（负 ageDays），引擎默认拒绝；契约层显式放行。
    args.insert("allowBackward".into(), json!(true));
    let raw =
        xuanyu_western::astro_direction_swiss_original::progression(&Value::Object(args)).map_err(engine_err)?;
    let methods = raw
        .get("methods")
        .and_then(Value::as_array)
        .map(|rows| rows.iter().map(method_entry).collect::<Vec<_>>())
        .unwrap_or_default();
    Ok(json!({
        "target": raw.get("target").map(stamp).unwrap_or(Value::Null),
        "ageDays": raw.get("ageDays").cloned().unwrap_or(Value::Null),
        "methods": methods,
    }))
}
