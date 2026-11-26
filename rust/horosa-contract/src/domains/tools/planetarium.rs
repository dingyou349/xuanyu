//! 天象馆三维天球与恒星升落计算
//!
//! 提供恒星升起（Rising）、中天（Culminating）、落下（Setting）与地平天球三维参数。

use serde_json::Value;

/// 计算天球天象馆状态（恒星、行星、天极赤道坐标系）
pub fn calculate_planetarium_state(params: &Value) -> Result<Value, String> {
    horosa_western::chart3d_state::compute(params)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_planetarium_state_compute() {
        let req = json!({
            "date": "2024-05-01",
            "time": "12:00:00",
            "zone": "+08:00",
            "latitude": 39.9,
            "longitude": 116.4,
            "options": {
                "center": "geo",
                "includeMoon": true
            }
        });
        let res = calculate_planetarium_state(&req).unwrap();
        assert!(res.is_object());
        assert!(res.get("bodies").is_some() || res.get("chart").is_some());
    }
}
