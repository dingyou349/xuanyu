//! 传统易卜杂数（皇极经世、五兆神卜、太玄筮法、荆诀、神易数、灵棋经、飞宫小六壬、鬼策神数等）
//!
//! 整合了传统易数起卦、纳音五行与掌诀推演。

use crate::{ContractError, Validated};
use serde_json::Value;

// =========================================================================
// 1. 既有六门易卜 Kind 兼容接口
// =========================================================================

pub fn wangji(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::b_vendor_python::wangji::wangji(v)
}

pub fn wuzhao(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::b_vendor_python::wuzhao::legacy(v)
}

pub fn taixuan(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::b_vendor_python::taixuan::taixuan(v)
}

pub fn jingjue(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::b_vendor_python::jingjue::jingjue(v)
}

pub fn shenyishu(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::b_vendor_python::shenyishu::shenyishu(v)
}

pub fn lingqijing(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::d_frontend_js::lingqijing::lingqijing(v)
}

// =========================================================================
// 2. 原生古法易数算法（飞宫小六壬、鬼策神数、小六壬掌诀）
// =========================================================================

/// 飞宫小六壬：大安/留连/速喜/赤口/小吉/空亡飞泊九宫
pub fn calculate_feigong(params: &Value) -> Result<Value, String> {
    if params.get("family").is_some() {
        horosa_cnyibu::feigong_original_native::compute(params)
    } else {
        let req = serde_json::json!({
            "family": "ju",
            "method": "buildJu",
            "args": [params]
        });
        horosa_cnyibu::feigong_original_native::compute(&req)
    }
}

/// 鬼策神数：八宫起卦与爻变策数
pub fn calculate_guice_full(params: &Value) -> Result<Value, String> {
    horosa_cnyibu::guice_full_remainder::calculate(params)
}

/// 小六壬掌诀推演
pub fn calculate_xiaoliuren(params: &Value) -> Result<Value, String> {
    if params.get("family").is_some() {
        horosa_cnyibu::guice_xiaoliuren_source::calculate(params)
    } else {
        let req = serde_json::json!({
            "family": "xiaoliuren",
            "method": "teLi",
            "args": [params]
        });
        horosa_cnyibu::guice_xiaoliuren_source::calculate(&req)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_feigong_calculation() {
        let req = json!({
            "zhi": "子",
            "dayGan": "甲",
            "dayZhi": "子"
        });
        let res = calculate_feigong(&req).unwrap();
        assert!(res.is_object());
        assert_eq!(res["qiZhi"], "子");
    }

    #[test]
    fn test_xiaoliuren_calculation() {
        let req = json!(["大安", "留连", "速喜"]);
        let res = calculate_xiaoliuren(&req).unwrap();
        assert!(res.is_object() || res.is_array() || !res.is_null());
    }
}
