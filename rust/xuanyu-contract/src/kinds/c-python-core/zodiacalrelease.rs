//! Zodiacal releasing through the standard chart route.

use crate::{calculate_engine_error, java_args, ContractError, Validated};
use serde_json::Value;

pub fn zodiacalrelease(v: &Validated) -> Result<Value, ContractError> {
    let mut args = java_args(v);
    if args.remove("exactCoordinates").is_some_and(|flag| flag == true) {
        args.insert("lat".into(), v.params["latitude"].clone());
        args.insert("lon".into(), v.params["longitude"].clone());
    }
    if args.get("startSign").and_then(Value::as_str) == Some("Pars Fortuna") {
        args.remove("startSign");
    }
    crate::zodiacal_release_api::calculate_java(&Value::Object(args))
        .map_err(calculate_engine_error)
}

#[cfg(test)]
mod tests {
    #[test]
    fn zodiacalrelease_golden() {
        crate::goldens::assert_kind("zodiacalrelease");
    }
}
