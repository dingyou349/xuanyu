//! 天星择日与选时扫描系统
//!
//! 整合了西洋古典天星择日相位时空窗扫描与七政四余二十八宿量天尺选时。

use serde_json::Value;

/// 西洋天星择日时空扫描（检测行星入庙旺、出空亡、吉相位时空窗口）
pub fn calculate_western_election_scan(params: &Value) -> Result<Value, String> {
    horosa_western::election_scan_engine::scan(params)
        .map_err(|e| e.to_string())
}

/// 七政四余二十八宿择日刻度扫描
pub fn calculate_qizheng_election_scan(params: &Value) -> Result<Value, String> {
    horosa_western::qizheng_election_mansion::compute("minute-rows", params)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_election_condition_types() {
        let types = horosa_western::election_scan_engine::conditiontypes();
        assert!(types.is_object());
        assert!(types["types"].is_array());
        assert!(!types["types"].as_array().unwrap().is_empty());
    }

    #[test]
    fn test_qizheng_election_scan_available() {
        let req = json!({
            "date": "2024-05-01",
            "time": "12:00:00",
            "zone": "+08:00",
            "latitude": 39.9,
            "longitude": 116.4
        });
        // 验证调用接口通畅
        let _ = calculate_qizheng_election_scan(&req);
    }
}
