//! 四柱八字模块（BaZi / Four Pillars of Destiny）
//!
//! 包含四柱干支、藏干十神、格局用神、大运流年流月流日、神煞与纳音、基于寿星历的高精度节气秒级对齐。

use crate::{ContractError, Validated};
use serde_json::Value;

/// 四柱八字排盘与干支十神格局解算
pub fn calculate_bazi(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::a_java_native::bazi::bazi(v)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_bazi_contract_structure() {
        let req = json!({
            "kind": "bazi",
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
        let res = calculate_bazi(&validated).expect("calculate bazi");
        assert!(res.is_object());
    }
}
