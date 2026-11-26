//! 关系占星合盘体系模块（Synastry & Composite Astrology）
//!
//! 包含两人比较盘（Synastry）、组合中点盘（Composite Chart）、时空中点盘（Davison Time-Space Chart）与马克斯盘。

use crate::{ContractError, Validated};
use serde_json::Value;

/// 比较盘（Synastry Chart）
pub fn synastry(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::synastry::synastry(v)
}

/// 组合中点盘（Composite Chart）
pub fn composite(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::composite::composite(v)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_relative_contract_structure() {
        let req = json!({
            "kind": "synastry",
            "name": "test",
            "params": {
                "date": "2026-10-23",
                "time": "12:00:00",
                "zone": "+08:00",
                "latitude": 39.9042,
                "longitude": 116.4074,
                "gender": "male",
                "options": {
                    "secondDate": "2026-10-24",
                    "secondTime": "15:30:00",
                    "secondZone": "+08:00",
                    "secondLatitude": 31.2304,
                    "secondLongitude": 121.4737,
                    "secondGender": "female"
                }
            }
        });
        let validated = crate::validate(&req).expect("validate");
        let res = synastry(&validated).expect("synastry");
        assert!(res.is_object());
    }
}
