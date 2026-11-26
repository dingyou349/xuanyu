//! solararc — /predict/solararc（`astropy/astrostudy/solararc.py:20 compute` 太阳弧）的 Rust 端口。
//!
//! 自 `crate::astro_predictive` 提出；`arc_snapshot` 仍留在原文件共享。

use crate::astro_predictive::arc_snapshot;
use crate::{ContractError, Validated};
use serde_json::Value;
/// `solararc`（太阳弧）：弧源固定 `Sun`（`solararc.py:20` 默认 `arcSource=const.SUN`）。
pub fn solararc(v: &Validated) -> Result<Value, ContractError> {
    arc_snapshot(v, "Sun", false)
}

#[cfg(test)]
mod tests {
    #[test]
    fn solararc_golden() {
        crate::goldens::assert_kind("solararc");
    }
}
