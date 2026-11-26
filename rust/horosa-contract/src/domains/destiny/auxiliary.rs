//! 占星辅盘体系模块（Auxiliary Astrological Systems）
//!
//! 包含汉堡学派量化中点树（Hamburg School 90° Dial）、调波盘（Harmonic Charts）、
//! 龙首盘（Draconic Chart）与重定位盘（Relocation Chart）。

use crate::{ContractError, Validated};
use serde_json::Value;

/// 汉堡学派 90 度盘与敏感中点树 (Hamburg School)
pub fn germany(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::germany::germany(v)
}

/// 调波盘 (Harmonic Chart)
pub fn harmonic(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::harmonic::harmonic(v)
}

/// 龙首盘 (Draconic Chart)
pub fn draconic(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::draconic::draconic(v)
}

/// 重定位盘 (Relocation Chart)
pub fn relocation(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::relocation::relocation(v)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_auxiliary_contract_structure() {
        let req = json!({
            "kind": "germany",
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
        let res = germany(&validated).expect("germany");
        assert!(res.is_object());
    }
}
