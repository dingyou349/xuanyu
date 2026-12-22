//! Final IndiaAstroSrv and IndiaChartController protocol boundaries.
use xuanyu_ephe::java_parameters;
use serde_json::{json, Map, Value};

pub(super) fn supported(endpoint: &str) -> bool {
    matches!(endpoint, "reference/python/india/chart" | "reference/python/india/rectify"
        | "reference/java/india/chart" | "reference/java/india/rectify")
}

fn text(value: &Value) -> String {
    value.as_str().map(str::to_owned).unwrap_or_else(|| value.to_string())
}

fn event_list(raw: &str) -> Result<Value, String> {
    // JsonUtility.decodeList(String, Map.class), before the Python call.
    let prefix = "com.fasterxml.jackson.databind.exc.MismatchedInputException: ";
    if raw.trim().is_empty() {
        return Err(super::java_final_error(9999, &format!(
            "{prefix}No content to map due to end-of-input\n at [Source: (String)\"{raw}\"; line: 1, column: 0]")));
    }
    let value: Value = serde_json::from_str(raw)
        .map_err(|_| super::java_final_error(9999, "invalid rectifyEvents JSON"))?;
    let kind = match &value {
        Value::Object(_) => Some(("Object value", "START_OBJECT")),
        Value::Number(n) if n.is_i64() || n.is_u64() => Some(("Integer value", "VALUE_NUMBER_INT")),
        Value::Number(_) => Some(("Floating-point value", "VALUE_NUMBER_FLOAT")),
        Value::Bool(true) => Some(("Boolean value", "VALUE_TRUE")),
        Value::Bool(false) => Some(("Boolean value", "VALUE_FALSE")),
        _ => None,
    };
    if let Some((kind, token)) = kind {
        return Err(super::java_final_error(9999, &format!(
            "{prefix}Cannot deserialize value of type `java.util.ArrayList<java.util.Map<java.lang.Object,java.lang.Object>>` from {kind} (token `JsonToken.{token}`)\n at [Source: (String)\"{raw}\"; line: 1, column: 1]")));
    }
    Ok(value)
}

fn java_params(params: &Value, rectify: bool) -> Result<Value, String> {
    if !params.is_object() && !params.is_null() && !params.is_array() {
        return Err(super::java_final_error(9999,
            "java.lang.IllegalArgumentException%3A+cypher.envelope"));
    }
    let get = |key| super::sky_protocol::java_value(params, key);
    let mut out = Map::new();
    for (index, key) in ["date", "time", "zone", "lat", "lon"].iter().enumerate() {
        out.insert((*key).into(), get(key).ok_or_else(||
            super::java_final_error(100001 + index as i64, &format!("miss.{key}")))?.clone());
    }
    if let Some(value) = get("ad") {
        let ad = java_parameters::integer(Some(value), 1);
        out.insert("ad".into(), json!(ad));
        let date = text(&out["date"]);
        if ad != 1 && !date.starts_with('-') { out.insert("date".into(), json!(format!("-{date}"))); }
    } else if text(&out["date"]).starts_with('-') { out.insert("ad".into(), json!(-1)); }
    out.insert("_wireRev".into(), json!(super::PD_SYNC_REV));
    out.insert("_indiaOptionsRev".into(), json!("india_kernel_yoga_v1"));
    if let Some(value) = get("_jyotishRev") { out.insert("_jyotishRev".into(), json!(text(value))); }
    let house = java_parameters::integer(get("indiaHsys"), java_parameters::integer(get("hsys"), 0));
    for key in ["hsys", "indiaHsys"] { out.insert(key.into(), json!(house)); }
    let ayan = get("indiaAyanamsa").or_else(|| get("ayanamsa")).or_else(|| get("siderealMode"))
        .map(text).unwrap_or_else(|| "lahiri".into());
    for key in ["indiaAyanamsa", "ayanamsa", "siderealMode"] { out.insert(key.into(), json!(ayan)); }
    let node = get("nodeType").or_else(|| get("indiaNodeType")).map(text).unwrap_or_else(|| "mean".into());
    out.insert("nodeType".into(), json!(node));
    for key in ["tradition", "strongRecption", "virtualPointReceiveAsp", "simpleAsp", "predictive",
                "includePrimaryDirection", "southchart"] {
        out.insert(key.into(), json!(java_parameters::boolean(get(key), false)));
    }
    out.insert("zodiacal".into(), json!(1));
    out.insert("chartnum".into(), json!(java_parameters::integer(get("chartnum"), 0)));
    for key in ["pdtype", "pdMethod", "pdTimeKey", "vargaSet", "transitDate", "dashaSystem", "dashaSeed",
                "sthiraStart", "dashaYearLength", "vargaVariant", "karakaScheme", "yuddhaCriterion",
                "dashaVariants", "varshaLat", "varshaLon", "annualChartType", "panelBasis"] {
        if let Some(value) = get(key) { out.insert(key.into(), value.clone()); }
    }
    if let Some(value) = get("tajakaYear") {
        out.insert("tajakaYear".into(), json!(java_parameters::integer(Some(value), 0)));
    }
    for key in ["tajakaApprox", "tripataki"] {
        if let Some(value) = get(key) { out.insert(key.into(), json!(java_parameters::boolean(Some(value), false))); }
    }
    if let Some(value) = get("prashnaTime") {
        out.insert("prashnaTime".into(), value.clone());
        for key in ["prashnaNumber", "prashnaPrimaryHouse"] {
            if let Some(value) = get(key) { out.insert(key.into(), json!(java_parameters::integer(Some(value), 0))); }
        }
        for key in ["prashnaMatter", "prashnaSchools", "prashnaCuspMode"] {
            if let Some(value) = get(key) { out.insert(key.into(), value.clone()); }
        }
    }
    if let Some(value) = get("gpsLat") {
        out.insert("gpsLat".into(), value.clone());
        out.insert("gpsLon".into(), get("gpsLon").cloned().unwrap_or(Value::Null));
    }
    if let Some(value) = get("pdaspects") {
        let value = if let Some(raw) = value.as_str() {
            serde_json::from_str(raw).map_err(|_| super::java_final_error(9999, "invalid pdaspects JSON"))?
        } else { value.clone() };
        out.insert("pdaspects".into(), value);
    }
    if rectify {
        for key in ["rectifyWindowMinutes", "rectifyStepSeconds", "rectifyRpSource", "rectifyCustomRp"] {
            if let Some(value) = get(key) { out.insert(key.into(), value.clone()); }
        }
        if let Some(value) = get("rectifyTopK") {
            out.insert("rectifyTopK".into(), json!(java_parameters::integer(Some(value), 3)));
        }
        if let Some(value) = get("rectifyEvents") {
            let value = if let Some(raw) = value.as_str() {
                event_list(raw)?
            } else { value.clone() };
            out.insert("rectifyEvents".into(), value);
        }
    }
    Ok(Value::Object(out))
}

pub(super) fn calculate(endpoint: &str, params: &Value) -> Result<Value, String> {
    let java = endpoint.starts_with("reference/java/");
    let rectify = endpoint.ends_with("/rectify");
    let mut forwarded = if java { java_params(params, rectify)? } else { params.clone() };
    // Direct Python reads root options. Workbench nesting remains supported by
    // its existing engine entry; it must not leak into this named source path.
    if let Some(map) = forwarded.as_object_mut() { map.remove("options"); }
    let result = if rectify { xuanyu_india::india_rectification_scan::rectify_scan(&forwarded) }
        else { xuanyu_india::india_engine::compute_india_chart(&forwarded) };
    match result {
        Ok(mut value) => {
            if java {
                xuanyu_ephe::java_json::chart_result(&mut value);
                if !rectify {
                    if let Some(map) = value.get_mut("params").and_then(Value::as_object_mut) {
                        for key in ["gpsLat", "gpsLon"] {
                            map.insert(key.into(), super::sky_protocol::java_value(params, key).cloned().unwrap_or(Value::Null));
                        }
                    }
                }
            }
            Ok(json!({"ResultCode":0,"Result":value}))
        }
        Err(_) if java => Err(super::java_final_error(200001, "param error")),
        Err(_) => Ok(json!({"ResultCode":0,"Result":{"err":"param error"}})),
    }
}
