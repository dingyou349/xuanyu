//! 三维星盘天球状态模块（3D Celestial Sphere & Orbits）
//!
//! 包含基于 Babylon.js / WebGL 的三维天球几何投射参数、行星在日心/地心三维空间坐标、
//! 行星轨道交点（Nodes）、北斗七星与主要恒星空间向量。

use crate::{ContractError, Validated};
use serde_json::Value;

/// 三维星盘天球状态运算
pub fn calculate_chart3d(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::chart3d::legacy(v)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_chart3d_contract_structure() {
        let req = json!({
            "kind": "chart3d",
            "name": "test",
            "params": {
                "date": "2026-10-23",
                "time": "12:00:00",
                "zone": "+08:00",
                "latitude": 39.9042,
                "longitude": 116.4074,
                "gender": "male"
            }
        });
        let validated = crate::validate(&req).expect("validate");
        let res = calculate_chart3d(&validated).expect("calculate chart3d");
        assert!(res.is_object());
    }
}
