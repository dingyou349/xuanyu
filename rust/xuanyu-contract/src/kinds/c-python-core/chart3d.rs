//! `/chart3d/state`（python astrostudy/chart3d.py `state()`）契约。
//! 载荷由 `xuanyu_western::chart3d_legacy::compute` 逐字实现。
//!
//! 2026-10-23 从 `crate::chart3d` 原样搬移（只 move 不改语义）。

use crate::{calculate_engine_error as engine_err, engine_params, ContractError, Validated};
use serde_json::Value;

pub fn legacy(v: &Validated) -> Result<Value, ContractError> {
    xuanyu_western::chart3d_legacy::compute(&engine_params(v)).map_err(engine_err)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    #[test]
    fn default_orbit_sampling_matches_windows() {
        let mut req = json!({"kind": "chart3d", "name": "Windows default", "params": {
            "date": "1990-01-01", "time": "12:00:00", "zone": "+08:00", "latitude": 30.25,
            "longitude": 120.166_666_666_666_67, "gender": "male"
        }});
        let sample_count = |req: &serde_json::Value| {
            let chart = crate::calculate_legacy_at(&crate::validate(req).unwrap(), (2026, 12, 3)).unwrap();
            chart["orbits"]["Sun"]["samples"].as_array().unwrap().len()
        };
        assert_eq!(sample_count(&req), 128);
        req["params"]["options"] = json!({"orbitSamples": 96});
        assert_eq!(sample_count(&req), 96);
    }
}
