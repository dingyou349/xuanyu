//! `nongli` 契约（A 类 · 旧 Java 原生）：旧 Spring `/nongli/time`，单条 NongLi（28 标量键 + `bazi` + `direct`）。
//!
//! 2026-10-23 从 `nongli_calendar.rs` 原样搬移（只 move 不改语义）：历法引擎
//! （`chef_table` / `nongli_record` / 节气缓存）仍留在该模块，这里只保留 kind 载荷装配。

use crate::nongli_calendar::{chef_table, nongli_record};
use crate::{java_args, ContractError, Validated};
use serde_json::{json, Value};

/// `/nongli/time`：单条 NongLi（28 标量键 + `bazi` + `direct`）。
pub fn nongli(v: &Validated) -> Result<Value, ContractError> {
    let mut args = Value::Object(java_args(v));
    // 旧 `NongliController.checkParams`：lat 固定 `0n00`；after23NewDay/lateZiHourUseNextDay 默认 1；
    // timeAlg 仅 0/1（其它值回落 0）。
    if let Some(obj) = args.as_object_mut() {
        obj.insert("lat".into(), json!("0n00"));
        obj.insert("after23NewDay".into(), json!(true));
        obj.insert("lateZiHourUseNextDay".into(), json!(true));
        obj.insert("timeAlg".into(), json!(0));
        obj.insert("gender".into(), json!(true));
    }
    let ad = args.get("ad").and_then(Value::as_i64).unwrap_or(1);
    let table = chef_table();
    nongli_record(&args, ad, &table, true, true, false)
}

#[cfg(test)]
mod tests {
    #[test]
    fn nongli_golden() {
        crate::goldens::assert_kind("nongli");
    }
}
