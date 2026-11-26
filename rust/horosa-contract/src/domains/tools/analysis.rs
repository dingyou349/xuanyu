//! 综合研判与事实提取模块（Comprehensive Analysis & AI Facts Extraction）
//!
//! 包含占星与术数全局事实特征提取、主导元素分布、行星尊贵打分、相位格局分类，
//! 为 AI 解释层与全局研判提供高结构化事实矩阵。

use crate::{ContractError, Validated};
use serde_json::Value;

/// 综合研判与全图特征事实提取
pub fn calculate_analysis(v: &Validated) -> Result<Value, ContractError> {
    crate::kinds::c_python_core::analysis::legacy(v)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_analysis_contract_structure() {
        let req = json!({
            "kind": "analysis",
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
        let res = calculate_analysis(&validated).expect("calculate analysis");
        assert!(res.is_object());
    }
}
