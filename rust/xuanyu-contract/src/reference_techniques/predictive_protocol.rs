//! Final PredictiveController and raw PredictSrv boundaries.
use serde_json::{json, Value};

pub(super) fn supported(endpoint: &str) -> bool {
    let Some((prefix, action)) = endpoint.rsplit_once('/') else {
        return false;
    };
    matches!(
        prefix,
        "reference/python/predict" | "reference/java/predict"
    ) && matches!(
        action,
        "solarreturn"
            | "lunarreturn"
            | "givenyear"
            | "profection"
            | "solararc"
            | "planetaryarc"
            | "persianchart"
            | "pd"
            | "pdchart"
            | "pd3d"
            | "pdpoles"
            | "zr"
            | "dice"
            | "dist"
            | "agepoint"
            | "td"
    ) && !(prefix == "reference/java/predict" && action == "td")
}

fn java_params(action: &str, params: &Value) -> Result<Value, String> {
    if !params.is_object() && !params.is_null() && !params.is_array() {
        return Err(super::java_final_error(
            9999,
            "java.lang.IllegalArgumentException%3A+cypher.envelope",
        ));
    }
    let get = |key| super::sky_protocol::java_value(params, key);
    if action == "dice" {
        for (index, key) in ["planet", "sign", "house"].iter().enumerate() {
            if get(key).is_none() {
                return Err(super::java_final_error(
                    200006 + index as i64,
                    &format!("miss.{key}"),
                ));
            }
        }
    }
    for (index, key) in ["date", "time", "zone", "lat", "lon"].iter().enumerate() {
        if get(key).is_none() {
            return Err(super::java_final_error(
                200001 + index as i64,
                &format!("miss.{key}"),
            ));
        }
    }
    // Decode once with the Java boundary's error protocol. The shared projection
    // then accepts that array without trying to parse it a second time.
    let mut request = params.clone();
    let aspects = get("pdaspects")
        .map(super::chart_protocol::java_aspects)
        .transpose()?;
    if let Some(object) = request.as_object_mut() {
        object.retain(|key, _| !key.eq_ignore_ascii_case("pdaspects"));
        if let Some(value) = aspects {
            object.insert("pdaspects".into(), value);
        }
    }
    let mut forwarded = xuanyu_western::primary_direction_reference_api::java_params(&request)
        .map_err(|_| super::java_final_error(200001, "param error"))?;
    if action == "dice" {
        for key in ["planet", "sign", "house"] {
            forwarded[key] = get(key).unwrap().clone();
        }
    }
    Ok(forwarded)
}

pub(super) fn calculate(endpoint: &str, params: &Value) -> Result<Value, String> {
    let action = endpoint.rsplit('/').next().unwrap();
    if endpoint.starts_with("reference/python/") {
        return Ok(
            json!({"ResultCode":0,"Result":crate::predictive_reference_api::calculate_source(action, params)}),
        );
    }
    let forwarded = java_params(action, params)?;
    let mut result = crate::predictive_reference_api::calculate_source(action, &forwarded);
    if let Some(message) = result.get("err").and_then(Value::as_str) {
        return Err(super::java_final_error(200001, message));
    }
    // AstroHelper decodes into Map; an annual list fails at this boundary.
    if result.is_array() {
        return Err(super::java_final_error(9999,
            "com.fasterxml.jackson.databind.exc.MismatchedInputException: Cannot deserialize value of type `java.util.LinkedHashMap<java.lang.Object,java.lang.Object>` from Array value (token `JsonToken.START_ARRAY`)\n at [Source: (StringReader); line: 1, column: 1]"));
    }
    if !result.is_object() {
        return Err(super::java_final_error(200001, "param error"));
    }
    xuanyu_ephe::java_json::chart_result(&mut result);
    Ok(json!({"ResultCode":0,"Result":result}))
}
