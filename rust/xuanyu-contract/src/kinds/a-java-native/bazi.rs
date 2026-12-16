//! `bazi` 契约（A 类 · 旧 Java 原生）：旧 Spring `/bazi/direct`（`astrostudycn` Java 口径）。
//!
//! 实现在 `rust/astrostudycn`（`BaZi`/`BaZiDirect`/`FateDirect`/`SmallFateDirect` 逐字移植，
//! `bazi` 8/8 逐字段一致）。本层只把 `Validated`（params + effective options）转成旧 Spring
//! 传给核心的参数字典。
//!
//! 2026-10-23 从 `crate::bazi_ziwei` 原样搬移（只 move 不改语义）；旧路径仍可经
//! `crate::bazi_ziwei::bazi` re-export 访问。

use crate::{calculate_engine_error as engine_err, java_args, ContractError, Validated};
use serde_json::Value;

pub fn bazi(v: &Validated) -> Result<Value, ContractError> {
    let mut args = java_args(v);
    if let Some(by_longitude) = args.remove("useZodicalLon") {
        args.insert("byLon".into(), by_longitude);
    }
    astrostudycn::bazi::reference_direct(&Value::Object(args)).map_err(engine_err)
}
