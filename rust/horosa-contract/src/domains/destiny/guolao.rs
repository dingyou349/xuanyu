//! 七政四余模块（Qi Zheng Si Yu / Guo Lao Xing Zong）
//!
//! 包含七政十一曜（日月五星加四余：罗睺、计都、月孛、紫气）、果老星宗天盘、
//! Moira 神煞体系、二十八宿度数与政余变曜格局。

use crate::{ContractError, Validated};
use serde_json::Value;

/// 七政四余天盘排盘与十一曜神煞解算
pub fn calculate_guolao(v: &Validated, today: (i64, i64, i64)) -> Result<Value, ContractError> {
    crate::kinds::b_vendor_python::qizhengkin::legacy(v, today)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_guolao_contract_structure() {
        let req = json!({
            "kind": "qizhengkin",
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
        let res = calculate_guolao(&validated, (2026, 10, 23)).expect("calculate guolao");
        assert!(res.is_object());
    }
}
