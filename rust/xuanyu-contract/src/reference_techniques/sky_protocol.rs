//! Final source protocols for the calendar, relationship and sky services.
//! Explicit aliases keep the workbench's native error contract independent
//! from Java controller exceptions and Python's HTTP-200 error values.
use serde_json::{json, Value};

pub(super) fn supported(endpoint: &str) -> bool {
    matches!(endpoint,
        "reference/python/jdn/date" | "reference/python/jdn/num"
        | "reference/python/germany/midpoint" | "reference/python/modern/relative"
        | "reference/python/chart3d/state" | "reference/python/planetarium/state"
        | "reference/java/jdn/date" | "reference/java/jdn/num"
        | "reference/java/germany/midpoint" | "reference/java/modern/relative"
        | "reference/java/chart3d/state" | "reference/java/planetarium/state")
}

pub(super) fn java_value<'a>(params: &'a Value, key: &str) -> Option<&'a Value> {
    params.as_object()?.get(key).filter(|value| !value.is_null())
        .or_else(|| params.as_object()?.iter()
            .find(|(candidate, value)| candidate.eq_ignore_ascii_case(key) && !value.is_null())
            .map(|(_, value)| value))
}

fn required(params: &Value, fields: &[(&str, i64)]) -> Result<(), String> {
    for (key, code) in fields {
        if java_value(params, key).is_none() {
            return Err(super::java_final_error(*code, &format!("miss.{key}")));
        }
    }
    Ok(())
}

pub(super) fn java_class(value: &Value) -> &'static str {
    match value {
        Value::Array(_) => "java.util.ArrayList",
        Value::String(_) => "java.lang.String",
        Value::Bool(_) => "java.lang.Boolean",
        Value::Number(value) if value.is_i64() || value.is_u64() => {
            if value.as_i64().is_some_and(|value| i32::try_from(value).is_ok()) {
                "java.lang.Integer"
            } else { "java.lang.Long" }
        }
        Value::Number(_) => "java.lang.Double",
        Value::Object(_) => "java.util.LinkedHashMap",
        Value::Null => "null",
    }
}

fn modern_required(params: &Value) -> Result<(), String> {
    for (key, code) in [("inner", 300001), ("outer", 300002)] {
        if java_value(params, key).is_none() {
            return Err(super::java_final_error(code, &format!("miss.{key}data")));
        }
    }
    // Both casts precede the nested containsKey checks in the controller.
    for key in ["inner", "outer"] {
        let value = java_value(params, key).unwrap();
        if !value.is_object() {
            let class = java_class(value);
            return Err(super::java_final_error(9999, &format!(
                "class {class} cannot be cast to class java.util.Map ({class} and java.util.Map are in module java.base of loader 'bootstrap')")));
        }
    }
    for (side, base) in [("inner", 310000), ("outer", 320000)] {
        let person = java_value(params, side).unwrap().as_object().unwrap();
        for (index, key) in ["date", "time", "zone", "lat", "lon"].iter().enumerate() {
            // Unlike TransData.containsParam, Map.containsKey accepts null.
            if !person.contains_key(*key) {
                let code = if *key == "lon" { 320005 } else { base + index as i64 + 1 };
                return Err(super::java_final_error(code, &format!("miss.{side}.{key}")));
            }
        }
    }
    Ok(())
}

fn chart3d_java_decoder_error(params: &Value) -> Option<String> {
    let raw = java_value(params, "aspects")?.as_str()?;
    let decoded: Value = serde_json::from_str(raw).ok()?;
    let (kind, token) = match &decoded {
        Value::Number(value) if value.is_i64() || value.is_u64() => ("Integer value", "VALUE_NUMBER_INT"),
        Value::Number(_) => ("Floating-point value", "VALUE_NUMBER_FLOAT"),
        Value::Bool(true) => ("Boolean value", "VALUE_TRUE"),
        Value::Bool(false) => ("Boolean value", "VALUE_FALSE"),
        Value::Object(_) => ("Object value", "START_OBJECT"),
        _ => return None,
    };
    Some(super::java_final_error(9999, &format!(
        "com.fasterxml.jackson.databind.exc.MismatchedInputException: Cannot deserialize value of type `java.util.ArrayList<java.lang.String>` from {kind} (token `JsonToken.{token}`)\n at [Source: (String)\"{raw}\"; line: 1, column: 1]")))
}

pub(super) fn calculate(endpoint: &str, params: &Value) -> Result<Value, String> {
    let source = endpoint.strip_prefix("reference/").unwrap();
    let (language, action) = source.split_once('/').unwrap();
    // Keep the same explicit expansion limit as the existing native routes.
    let bounded = match (language, action) {
        ("python", "chart3d/state") => "chart3d/python/state",
        ("java", "chart3d/state") => "chart3d/state",
        _ => "",
    };
    super::bound_expansion(bounded, params)?;
    if language == "python" {
        let result = match action {
            // flatlib.datetime calls swisseph.jdut1_to_utc directly. Retain
            // this worker's existing files without initializing a flatlib chart.
            "jdn/date" => xuanyu_ephe::with_reference_ephemeris_request(
                xuanyu_ephe::ReferenceEphemerisPolicy::RawWorker,
                || xuanyu_bazi::calendar_engine::compute_jdn_date(params),
            ),
            "jdn/num" => xuanyu_bazi::calendar_engine::compute_jdn_num(params),
            "germany/midpoint" => crate::kinds::c_python_core::germany::germany_python_flat(params)
                .map_err(super::contract_message),
            "modern/relative" => crate::modern_relative_api::calculate(params),
            "chart3d/state" => xuanyu_western::chart3d_legacy::compute_python(params),
            "planetarium/state" => xuanyu_western::planetarium_state::compute(params),
            _ => unreachable!("only explicitly named source protocols are supported"),
        };
        return Ok(result.unwrap_or_else(|_| json!({"err": if action == "planetarium/state" {
            "planetarium param error"
        } else { "param error" }})));
    }
    match action {
        "jdn/date" | "jdn/num" => {
            let fields: &[(&str, i64)] = if action == "jdn/date" {
                &[("jdn", 110001), ("zone", 110002)]
            } else { &[("date", 120001), ("zone", 120002)] };
            required(params, fields)?;
            let result = if action == "jdn/date" {
                xuanyu_bazi::calendar_engine::compute_jdn_date_java(params)
            } else { xuanyu_bazi::calendar_engine::compute_jdn_num_java(params) };
            result.map_err(|error| {
                use xuanyu_bazi::calendar_engine::JavaJdnError;
                let (JavaJdnError::Invalid(message) | JavaJdnError::SourceException(message)) = error;
                super::java_final_error(9999, &message)
            })
        }
        "germany/midpoint" => {
            required(params, &[("date",300001),("time",300002),("zone",300003),("lat",300004),("lon",300005)])?;
            crate::kinds::c_python_core::germany::germany_java_flat(params)
                .map_err(|error| super::java_final_error(200001, &super::contract_message(error)))
        }
        "modern/relative" => {
            modern_required(params)?;
            crate::modern_relative_api::java_chart_response(params)
                .map_err(|_| super::java_final_error(200001, "param error"))
        }
        "chart3d/state" | "planetarium/state" => {
            required(params, &[("date",100001),("time",100002),("zone",100003),("lat",100004),("lon",100005)])?;
            if action == "chart3d/state" {
                if let Some(error) = chart3d_java_decoder_error(params) { return Err(error); }
                xuanyu_western::chart3d_legacy::compute_java(params)
                    .map_err(|_| super::java_final_error(200001, "param error"))
            } else {
                xuanyu_western::planetarium_state::compute_java(params)
                    .map_err(|_| super::java_final_error(200001, "planetarium param error"))
            }
        }
        _ => unreachable!("only explicitly named source protocols are supported"),
    }
}
