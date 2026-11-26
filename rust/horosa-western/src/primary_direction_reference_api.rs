//! Flat Python PD and Java PredictiveController request adapters.
//!
//! The workbench's historical PD endpoint keeps its separate nested-options
//! contract; these adapters follow the current source request boundaries.
use horosa_ephe::{chart_parameters, java_parameters};
use serde_json::{json, Map, Value};

fn lookup<'a>(params: &'a Value, key: &str) -> Option<&'a Value> {
    let map = params.as_object()?;
    map.get(key).filter(|value| !value.is_null()).or_else(||
        map.iter().find(|(name, value)| name.eq_ignore_ascii_case(key) && !value.is_null()).map(|(_, value)| value))
}

fn java_double(value: Option<&Value>, default: f64) -> f64 {
    match value {
        Some(Value::Number(number)) => number.as_f64(),
        Some(Value::String(value)) => value.parse::<f64>().ok(),
        _ => None,
    }.filter(|value| value.is_finite()).unwrap_or(default)
}

/// Source `PredictiveController.getParams()`, shared with Java predictive
/// adapters. Null values are absent for `containsParam`; recognized keys
/// are case insensitive, and omitted/unregistered keys are not forwarded.
pub fn java_params(params: &Value) -> Result<Value, String> {
    if !params.is_object() { return Err("request must be an object".into()); }
    let mut out = Map::new();
    for key in ["date", "time", "zone", "lat", "lon"] {
        out.insert(key.into(), lookup(params, key).ok_or_else(|| format!("miss.{key}"))?.clone());
    }
    if let Some(ad) = lookup(params, "ad") {
        let ad = java_parameters::integer(Some(ad), 1);
        out.insert("ad".into(), json!(ad));
        if ad != 1 {
            let dt = out["date"].as_str().map(str::to_owned).unwrap_or_else(|| out["date"].to_string());
            if !dt.starts_with('-') { out.insert("date".into(), json!(format!("-{dt}"))); }
        }
    } else if out["date"].as_str().is_some_and(|date| date.starts_with('-')) {
        out.insert("ad".into(), json!(-1));
    }
    out.insert("hsys".into(), json!(java_parameters::integer(lookup(params, "hsys"), 0)));
    for key in ["tradition", "predictive", "southchart", "nodeRetrograde"] {
        out.insert(key.into(), json!(java_parameters::boolean(lookup(params, key), false)));
    }
    out.insert("asporb".into(), json!(java_double(lookup(params, "asporb"), 1.0)));
    out.insert("datetime".into(), lookup(params, "datetime").cloned().unwrap_or(Value::Null));
    out.insert("_wireRev".into(), json!("pd_method_sync_v28"));
    out.insert("_runtimeVer".into(), json!("3.14.0-runtime1"));
    const FORWARDED: &[&str] = &[
        "pdtype", "pdMethod", "pdTimeKey", "pdDirect", "pdConverse", "pdAntiscia", "pdTerms", "pdYears",
        "pdProjection", "pdFrame", "pdParallel", "pdRaptParallel", "pdFramework", "pdTimeKeyCustom",
        "pdSignificators", "pdPromissorTypes", "distReleaser", "distMethod", "distYear", "distYears",
        "apMethod", "apEvents", "apYear", "apMaxAge", "pdGeometry", "pdAspectSide", "pdTradConverse",
        "pdIgnoreSigLat", "pdIgnorePromLat", "pdLunarParallax", "pdTruePosition", "pdSolarArcRegressive",
        "pdYearDays", "pdPromAspectLat", "termsVariant", "geminiBoundEmended", "leoBoundFirst", "triplicity",
        "lotReversal", "westNodeType", "sectBuffer", "sunriseMode", "houseCuspAdvance", "cazimiOrb",
        "combustOrb", "underBeamsOrb", "vocMode", "vocIncludeOuter", "starOrb", "starOrbMode",
        "antisciaOrb", "viaCombustaVariant", "lotsDocReverse", "nodeExaltation", "orbs", "orbScale",
        "combustOwnChariotExempt", "westLilithType", "topocentricMoon", "stationMarking", "hermeticLotsReversal",
        "erosConstruction", "lotFortuneVariant", "lotFatherCombustAlt", "lotProjection", "dignityDebilities",
        "almutenTripMode", "planetaryHourMethod", "orbSystem", "luminaryOrbBonus", "aspectIncludeCusps",
        "aspectIncludeLots", "aspectIncludeMidpoints", "solarReturnVariant", "returnLatitudeMode",
        "customTermsDay", "customTermsNight", "userAyanT0", "userAyanDeg", "vulcanCalc", "startSign",
        "stopLevelIdx", "dirLat", "dirLon", "dirZone", "zodiacal", "siderealAyanamsa",
        "virtualPointReceiveAsp", "arcSource", "rateKey", "direction", "persianYear",
    ];
    for key in FORWARDED {
        if let Some(value) = lookup(params, key) { out.insert((*key).into(), value.clone()); }
    }
    if let Some(value) = lookup(params, "pdaspects") {
        let value = if let Some(text) = value.as_str() {
            match serde_json::from_str::<Value>(text).map_err(|_| "invalid pdaspects JSON")? {
                Value::Null => Value::Null,
                Value::Array(values) => Value::Array(values.into_iter().map(|value| match value {
                    Value::String(_) | Value::Null => Ok(value),
                    Value::Number(_) | Value::Bool(_) => Ok(Value::String(value.to_string())),
                    _ => Err("pdaspects JSON element cannot be a list or object"),
                }).collect::<Result<Vec<_>, _>>()?),
                _ => return Err("pdaspects JSON must be a list".into()),
            }
        } else { value.clone() };
        out.insert("pdaspects".into(), value);
    }
    Ok(Value::Object(out))
}

fn validate(params: &Value) -> Result<(), String> {
    if !params.is_object() { return Err("PD request must be an object".into()); }
    for (key, limit) in [("gpsLat", 90.0), ("gpsLon", 180.0)] {
        if let Some(value) = params.get(key).filter(|v| !v.is_null()) {
            let number = match value {
                Value::Bool(value) => Some(if *value { 1.0 } else { 0.0 }),
                Value::Number(value) => value.as_f64(),
                Value::String(value) => value.trim().parse::<f64>().ok(),
                _ => None,
            };
            match number {
                Some(value) if !value.is_finite() || value.abs() > limit => return Err(format!("invalid_coordinates: {key}")),
                Some(_) => {},
                None => break,
            }
        }
    }
    for key in ["date", "time", "zone", "lat", "lon"] {
        let value = params.get(key).ok_or_else(|| format!("missing {key}"))?;
        if value.is_null() || value.as_str().is_some_and(str::is_empty) { return Err(format!("invalid {key}")); }
    }
    if params["date"].as_str().is_none() { return Err("PD date must be a date string".into()); }
    chart_parameters::coordinate(params.get("lat"), 0.0, 90.0)?;
    chart_parameters::coordinate(params.get("lon"), 0.0, 180.0)?;
    Ok(())
}

/// Execute the flat source Python PredictSrv.pd contract.
pub fn calculate_python(params: &Value) -> Result<Value, String> {
    validate(params)?;
    let mut q = params.clone();
    chart_parameters::normalize_perchart_ad(&mut q)?;
    chart_parameters::normalize_perchart_zodiacal(&mut q);
    let object = q.as_object_mut().expect("validated object");
    object.remove("options");
    object.remove("pd");
    object.remove("latitude");
    object.remove("longitude");
    let result = crate::astro_primary_direction_original::compute(&q)?;
    Ok(json!({"pd": result.get("pdlist").cloned().ok_or("PD calculation did not produce a list")?}))
}

/// Apply the Java projection before the source Python PD handler.
pub fn calculate_java(params: &Value) -> Result<Value, String> {
    calculate_python(&java_params(params)?)
}
