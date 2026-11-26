//! 星运推运体系模块（Astrological Predictive Techniques）
//!
//! 包含太阳返照盘（Solar Return）、月亮返照盘（Lunar Return）、小限法（Profection）、
//! 太阳弧推运（Solar Arc）、行星弧推运（Planetary Arc）、希腊黄道星释（Zodiacal Release）
//! 以及次限推运（Secondary Progressions）与主限法（Primary Directions）。

use crate::{ContractError, Validated};
use serde_json::Value;

/// 太阳返照盘
pub fn solar_return(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::solarreturn::solarreturn(v)
}

/// 月亮返照盘
pub fn lunar_return(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::lunarreturn::lunarreturn(v)
}

/// 小限推运法
pub fn profection(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::profection::profection(v)
}

/// 太阳弧推运
pub fn solar_arc(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::solararc::solararc(v)
}

/// 行星弧推运
pub fn planetary_arc(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::planetaryarc::planetaryarc(v)
}

/// 希腊占星黄道星释 (Zodiacal Release)
pub fn zodiacal_release(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::zodiacalrelease::zodiacalrelease(v)
}

/// 次限推运与主限内核
pub fn secondary_progressions(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::secondary::legacy(v)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_predictive_contract_structure() {
        let req = json!({
            "kind": "solarreturn",
            "name": "test",
            "params": {
                "date": "2026-10-23",
                "time": "12:00:00",
                "zone": "+08:00",
                "latitude": 39.9042,
                "longitude": 116.4074,
                "gender": "male",
                "options": {
                    "targetDate": "2027-10-23",
                    "targetTime": "12:00:00"
                }
            }
        });
        let validated = crate::validate(&req).expect("validate");
        let res = solar_return(&validated).expect("solar return");
        assert!(res.is_object());
    }
}
