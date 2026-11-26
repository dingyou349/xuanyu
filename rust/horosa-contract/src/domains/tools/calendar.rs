//! 黄历通书与节气模块（Calendar & Solar Terms）
//!
//! 包含中国传统农历、真太阳时折算、二十四节气精确到秒级解算、
//! 建除十二神、黄道黑道日、通书宜忌及择日择吉基础。

use crate::{ContractError, Validated};
use serde_json::Value;

/// 农历全景信息（月相、生肖、纳音、节气、干支）
pub fn calculate_nongli(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::a_java_native::nongli::nongli(v)
}

/// 黄历与通书月历（十二建除神、二十八宿、吉凶神煞）
pub fn calculate_calendar(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::a_java_native::calendar::calendar(v)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_calendar_contract_structure() {
        let req = json!({
            "kind": "nongli",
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
        let res = calculate_nongli(&validated).expect("calculate nongli");
        assert!(res.is_object());
    }
}
