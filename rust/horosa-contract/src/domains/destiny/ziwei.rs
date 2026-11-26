//! 紫微斗数模块（Zi Wei Dou Shu）
//!
//! 包含紫微十四主星、十二宫位、三方四正格局、四化飞星（禄权科忌）、大限、小限与流年流月流日。

use crate::{ContractError, Validated};
use serde_json::Value;

/// 紫微斗数完整星盘与四化运限解算
pub fn calculate_ziwei(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::a_java_native::ziwei::ziwei(v)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_ziwei_contract_structure() {
        let req = json!({
            "kind": "ziwei",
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
        let res = calculate_ziwei(&validated).expect("calculate ziwei");
        assert!(res.is_object());
    }
}
