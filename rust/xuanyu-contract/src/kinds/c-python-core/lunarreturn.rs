//! lunarreturn — /predict/lunarreturn（月亮返照盘）的 Rust 端口。
//!
//! 自 `crate::astro_predictive` 提出；返照建盘主流程 `return_chart` 仍留在原文件共享。

use crate::astro_predictive::current_return_chart_entry;
use crate::{ContractError, Validated};
use serde_json::Value;
pub fn lunarreturn(v: &Validated) -> Result<Value, ContractError> {
    current_return_chart_entry(v)
}

#[cfg(test)]
mod tests {
    #[test]
    fn lunarreturn_golden() {
        crate::goldens::assert_kind("lunarreturn");
    }
}
