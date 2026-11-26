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
/// 这些参数只在原生路径 `calculate_chart(kind="ziwei")` → `horosa-core::ziwei_engine::compute_ziwei`
/// 生效；本层 `validate` 会直接 400 拒绝未知选项，不会静默忽略。
pub fn ziwei(v: &Validated) -> Result<Value, ContractError> {
    let mut params = engine_params(v);
    if let Some(text) = v.options.get("sihua").and_then(Value::as_str) {
        let table: Value = serde_json::from_str(text).map_err(|_| ContractError::InvalidInput)?;
        if !astrostudycn::ziwei::valid_sihua(&table) { return Err(ContractError::InvalidInput); }
        params["options"]["sihua"] = table;
    }
    astrostudycn::legacy("ziwei", &params).map_err(engine_err)
}
