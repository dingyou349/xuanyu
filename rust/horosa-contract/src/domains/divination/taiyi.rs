//! 太乙神数模块（Tai Yi Shen Shu）
//!
//! 包含太乙积年解算、十六神定位、主客算与发传、阴阳七十二局、太乙行度与分野灾祥。

use crate::{ContractError, Validated};
use serde_json::Value;

/// 太乙神数排盘与格局算式
pub fn calculate_taiyi(v: &Validated, today: (i64, i64, i64)) -> Result<Value, ContractError> {
    crate::kinds::b_vendor_python::taiyi::legacy(v, today)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_taiyi_contract_structure() {
        let req = json!({
            "kind": "taiyi",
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
        let res = calculate_taiyi(&validated, (2026, 10, 23)).expect("calculate taiyi");
        assert!(res.is_object());
    }
}
