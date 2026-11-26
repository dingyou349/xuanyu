//! `/chart3d/state`（python astrostudy/chart3d.py `state()`）契约。
//! 载荷由 `horosa_western::chart3d_legacy::compute` 逐字实现。
//!
//! 2026-10-23 从 `crate::chart3d` 原样搬移（只 move 不改语义）。

use crate::{calculate_engine_error as engine_err, engine_params, ContractError, Validated};
use serde_json::Value;

pub fn legacy(v: &Validated) -> Result<Value, ContractError> {
    horosa_western::chart3d_legacy::compute(&engine_params(v)).map_err(engine_err)
}
