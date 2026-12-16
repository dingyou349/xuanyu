//! `ziwei` 契约（A 类 · 旧 Java 原生）：旧 Spring `/ziwei/birth`（`astrostudycn` Java 口径）。
//!
//! 实现在 `rust/astrostudycn`（`ZiWeiChart`/`ZiWeiPattern`/`GodsHelper`/`GodRule` 逐字移植，
//! `ziwei` 12/12 逐字段一致）。本层只把 `Validated` 转成旧 Spring 传给核心的参数字典。
//!
//! 2026-10-23 从 `crate::bazi_ziwei` 原样搬移（只 move 不改语义）。

use crate::{calculate_engine_error as engine_err, engine_params, ContractError, Validated};
use serde_json::Value;

/// 本契约转发旧 Spring Java 口径（`astrostudycn`），支持时间算法及两个日界开关；
/// 不消费前端紫微传本参数（`lateZi` / `leapMonth` / `yearBoundary` / `tianmaBasis` / `chartType`）。
/// 这些参数只在原生路径 `calculate_chart(kind="ziwei")` → `xuanyu-core::ziwei_engine::compute_ziwei`
/// 生效；本层 `validate` 会直接 400 拒绝未知选项，不会静默忽略。
pub fn ziwei(v: &Validated) -> Result<Value, ContractError> {
    let table = v.options.get("sihua")
        .and_then(Value::as_str)
        .map(serde_json::from_str::<Value>)
        .transpose()
        .map_err(|_| ContractError::InvalidInput)?;
    if table.as_ref().is_some_and(|table| !astrostudycn::ziwei::valid_sihua_overrides(table)) {
        return Err(ContractError::InvalidInput);
    }
    let direct_time = v.options.get("timeAlg").and_then(Value::as_i64) == Some(1);
    if direct_time || table.is_some() {
        let mut params = crate::java_args(v);
        if let Some(table) = table {
            params.insert("sihua".into(), table);
        }
        return astrostudycn::ziwei::reference_birth(&Value::Object(params)).map_err(engine_err);
    }
    astrostudycn::legacy("ziwei", &engine_params(v)).map_err(engine_err)
}
