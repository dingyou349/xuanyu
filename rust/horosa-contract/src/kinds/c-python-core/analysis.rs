//! `analysis`（占星综合分析）契约：旧 Spring → 固定核心 `/astroextra/analysis`。
//!
//! 引擎侧 `astroextra_engine::analyze_chart` 已是 Python `astrostudy/astroextra.py` 的逐字移植
//! （`astroextra_goldens` 对 `astroextra-original-source-oracle.json` 60 例逐字段验收）。
//! 本模块只负责「旧 Spring `ModuleArguments` 参数 → 引擎入参」这一层，不做任何数值加工。
//!
//! 2026-10-23 从 `crate::analysis` 原样搬移（只 move 不改语义），专属金标测试随实现一起搬。

use crate::{calculate_engine_error as engine_err, java_args, ContractError, Validated};
use serde_json::Value;

pub fn legacy(v: &Validated) -> Result<Value, ContractError> {
    let args = Value::Object(java_args(v));
    horosa_western::astroextra_engine::analyze_chart(&args).map_err(engine_err)
}

#[cfg(test)]
mod tests {
    /// 专属金标：`rust/server-rs/tests/goldens/analysis.json.gz`（DoD G5 缺口补齐）。
    #[test]
    fn analysis_golden() {
        crate::goldens::assert_kind("analysis");
    }
}
