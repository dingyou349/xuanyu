//! planetaryarc — /predict/planetaryarc（`solararc.py` 行星弧，比太阳弧多 `arcSource`）的 Rust 端口。
//!
//! 自 `crate::astro_predictive` 提出；`arc_snapshot` 仍留在原文件共享。

use crate::{ContractError, Validated};
use serde_json::Value;
/// `planetaryarc`（行星弧 / 月亮弧）：弧源来自 `arcSource` 选项，缺省 `Moon`
/// （`webpredictsrv.py planetaryarc`：`data[`arcSource`] if ... else const.MOON`）。
pub fn planetaryarc(v: &Validated) -> Result<Value, ContractError> {
    crate::predictive_reference_api::calculate_chart_entry(v)
}

#[cfg(test)]
mod tests {
    #[test]
    fn planetaryarc_golden() {
        crate::goldens::assert_kind("planetaryarc");
    }
}
