//! 印度吠陀占星模块（Vedic Astrology / Jyotish）
//!
//! 包含恒星黄道分度、Lahiri 岁差校正、分盘体系（D1 Rashi, D9 Navamsha 至 D60 Shashtiamsha）、
//! 二十七宿（Nakshatra）、主星运期（Vimshottari Dasha）与问事盘（Prashna）。

use crate::{ContractError, Validated};
use serde_json::Value;

/// 印度吠陀占星排盘与分盘计算
pub fn calculate_india(v: &Validated, today: (i64, i64, i64)) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::india::india_at(v, today)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_india_contract_structure() {
        let req = json!({
            "kind": "india",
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
        let res = calculate_india(&validated, (2026, 10, 23)).expect("calculate india");
        assert!(res.is_object());
    }

    #[test]
    fn india_annual_and_transit_options_reach_the_engine() {
        let req = json!({
            "kind": "india", "name": "annual-options",
            "params": {
                "date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
                "latitude": 26.0666667, "longitude": 119.3166667, "gender": "male",
                "options": { "tajakaYear": 2030, "annualChartType": "tithi", "transitDate": "2030-05-06" }
            }
        });
        let validated = crate::validate(&req).expect("annual and transit options validate");
        let res = calculate_india(&validated, (2026, 11, 12)).expect("calculate india");
        assert_eq!(res["jyotish"]["tajaka"]["tajakaYear"], 2030);
        assert_eq!(res["jyotish"]["tajaka"]["annualType"], "tithi");
        assert_eq!(res["jyotish"]["gochara"]["transitDate"], "2030-05-06");
    }
}
