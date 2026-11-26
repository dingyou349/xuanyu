//! planetaryarc — /predict/planetaryarc（`solararc.py` 行星弧，比太阳弧多 `arcSource`）的 Rust 端口。
//!
//! 自 `crate::astro_predictive` 提出；`arc_snapshot` 仍留在原文件共享。

use crate::astro_predictive::arc_snapshot;
use crate::{ContractError, Validated};
use serde_json::Value;
/// `planetaryarc`（行星弧 / 月亮弧）：弧源来自 `arcSource` 选项，缺省 `Moon`
/// （`webpredictsrv.py planetaryarc`：`data[`arcSource`] if ... else const.MOON`）。
pub fn planetaryarc(v: &Validated) -> Result<Value, ContractError> {
    let arc_source = v
        .options
        .get("arcSource")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Moon");
    // 原版只支持七政作弧源（`ARC_SOURCES = [MOON, MERCURY, VENUS, MARS, JUPITER, SATURN, SUN]`）。
    if !["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"].contains(&arc_source) {
        return Err(ContractError::InvalidInput);
    }
    arc_snapshot(v, arc_source, true)
}

#[cfg(test)]
mod tests {
    #[test]
    fn planetaryarc_golden() {
        crate::goldens::assert_kind("planetaryarc");
    }
}
