//! 传统数算古法体系（邵子神数、铁板神数、河洛理数、正传大定、策天命理等）
//!
//! 整合了古代高精度条文数算、天地数起卦、纳音身命与刻分考据算法。

use crate::{ContractError, Validated};
use serde_json::Value;

// =========================================================================
// 1. 既有七门数算 Kind 兼容接口
// =========================================================================

pub fn shaozi(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::b_vendor_python::shaozi::shaozi(v)
}

pub fn tieban(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::b_vendor_python::tieban::legacy(v)
}

pub fn fendjing(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::b_vendor_python::fendjing::fendjing(v)
}

pub fn beiji(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::b_vendor_python::beiji::beiji(v)
}

pub fn nanji(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::b_vendor_python::nanji::nanji(v)
}

pub fn chunzi(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::b_vendor_python::chunzi::pan(v)
}

pub fn xianqin(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::b_vendor_python::xianqin::xianqin(v)
}

// =========================================================================
// 2. 原生古法数算高精算法（河洛理数、邵子残瓶、正传大定、策天全书）
// =========================================================================

/// 河洛理数：天地数起先天卦、后天卦、大运与流年卦
pub fn calculate_heluo_from_birth(params: &Value) -> Result<Value, String> {
    horosa_shusuan::shusuan_heluo_birth::calculate(params)
}

/// 邵子残瓶数：考时定刻与流年断语
pub fn calculate_canping_series(params: &Value) -> Result<Value, String> {
    horosa_shusuan::shusuan_canping::calculate_series_chart(params)
}

/// 正传大定神数：千百十零策数定卦
pub fn calculate_zhengchuan_dading(params: &Value) -> Result<Value, String> {
    horosa_shusuan::shusuan_zhengchuan_dading::calculate(params)
}

/// 正传六亲考刻分算法
pub fn calculate_zhengchuan_liuqin(params: &Value) -> Result<Value, String> {
    horosa_shusuan::shusuan_zhengchuan_liuqin::calculate(params)
}

/// 策天全命书：纳音五行与易数大运
pub fn calculate_cetian_full_chart(params: &Value) -> Result<Value, String> {
    horosa_cnyibu::cetian_full_chart::compute(params)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_heluo_birth_calculation() {
        let req = json!({
            "date": "1990-05-18",
            "time": "23:30:00",
            "zone": "+08:00",
            "lon": "118e27",
            "lat": "31n38",
            "timeAlg": 0,
            "gender": 0,
            "period": { "segmentIndex": 0, "yearIndex": 0, "month": 1, "day": 1 }
        });
        let res = calculate_heluo_from_birth(&req).unwrap();
        assert!(res.get("reading").is_some());
        assert!(res.get("daYun").is_some());
    }

    #[test]
    fn test_canping_series_calculation() {
        let req = json!({
            "date": "1990-03-15",
            "time": "14:23:00",
            "zone": "+08:00",
            "latitude": 31.2,
            "longitude": 121.47,
            "gender": "female",
            "canpingMethod": "gu",
            "dayunRule": "baziStyle",
            "startAge": 3,
            "endAge": 7,
            "birthYear": 1990
        });
        let res = calculate_canping_series(&req).unwrap();
        assert!(res.get("rows").is_some());
    }
}
