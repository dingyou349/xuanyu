//! The standard chart route uses the same calculation as /astroextra/analysis.

use crate::{calculate_engine_error as engine_err, java_args, ContractError, Validated};
use serde_json::Value;

pub fn legacy(v: &Validated) -> Result<Value, ContractError> {
    let args = Value::Object(java_args(v));
    crate::astroextra_reference_api::calculate_java("analysis", &args).map_err(engine_err)
}

#[cfg(test)]
mod tests {
    /// 专属金标：`rust/server-rs/tests/goldens/analysis.json.gz`（DoD G5 缺口补齐）。
    #[test]
    fn analysis_golden() {
        crate::goldens::assert_kind("analysis");
    }

    #[test]
    fn public_analysis_passes_the_reference_sidereal_and_terms_selection() {
        use serde_json::json;
        // Original /astroextra/analysis, v3.15.0 analysis/nondefault.
        let request = json!({
            "kind": "analysis", "name": "Non-default analysis",
            "params": {"date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
                "latitude": 30.25, "longitude": 120.16666666666667, "gender": "male",
                "hsys": 3, "zodiacal": 1, "options": {"siderealAyanamsa": 1, "termsVariant": 3}}
        });
        let validated = crate::validate(&request).unwrap();
        let result = crate::calculate_legacy(&validated).unwrap();
        assert_eq!(result["almutem"]["rows"][0]["scores"]["Venus"], 0);
        assert_eq!(result["almutem"]["rows"][0]["scores"]["Saturn"], 5);
    }
}
