//! 天文星象地占模块（Astrological Geomancy）
//!
//! 包含十六图形（Via, Populus, Conjunctio, Carcer, Fortuna Major/Minor, Acquisitio, Amissio, 等）、
//! 盾牌方盘（四母亲、四女儿、四侄女、右见证人、左见证人、最高审判官、调和者）与十二宫飞入判词。

use crate::{ContractError, Validated};
use serde_json::Value;

/// 天文地占排盘与十六图形全景解算
pub fn calculate_geomancy(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::b_vendor_python::geomancy::legacy(v)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_geomancy_contract_structure() {
        let req = json!({
            "kind": "geomancy",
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
        let res = calculate_geomancy(&validated).expect("calculate geomancy");
        assert!(res.is_object());
    }
}
