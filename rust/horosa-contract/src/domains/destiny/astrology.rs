//! 西方占星本命盘模块（Western Natal Astrology）
//!
//! 包含瑞士星历高精度黄道经纬解算、主流分宫制（Placidus, Koch, Whole Sign, Equal, Campanus, Regiomontanus）、
//! 古典与现代行星相位、行星尊贵体系（庙旺陷落、三分主星、界、面）与格局研判。

use crate::{ContractError, Validated};
use serde_json::Value;

/// 西方占星本命盘排盘与星体宫位解算
pub fn calculate_astrology(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::astrology::astrology(v)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_astrology_contract_structure() {
        let req = json!({
            "kind": "astrology",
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
        let res = calculate_astrology(&validated).expect("calculate astrology");
        assert!(res.is_object());
    }
}
