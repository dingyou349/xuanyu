//! 奇门遁甲模块（Qi Men Dun Jia）
//!
//! 包含转盘奇门与飞盘奇门、置闰法与拆补法、时家奇门与日家奇门、
//! 八门（休生伤杜景死惊开）、九星（蓬任冲辅英芮柱心禽）、八神（符蛇阴合虎武地天）与三奇六仪。

use crate::{ContractError, Validated};
use serde_json::Value;

/// 奇门遁甲完整排盘与分析
pub fn calculate_qimen(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::b_vendor_python::qimen::legacy(v)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_qimen_contract_structure() {
        let req = json!({
            "kind": "qimen",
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
        let res = calculate_qimen(&validated).expect("calculate qimen");
        assert!(res.is_object());
    }
}
