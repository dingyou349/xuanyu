//! AcgController filtering and the direct AcgSrv result are separate protocols.
use xuanyu_ephe::java_parameters;
use serde_json::{json, Map, Value};

pub(super) fn supported(endpoint: &str) -> bool {
    matches!(
        endpoint,
        "reference/python/location/acg"
            | "reference/python/location/acgpoint"
            | "reference/python/location/acgevent"
            | "reference/java/location/acg"
            | "reference/java/location/acgpoint"
            | "reference/java/location/acgevent"
    )
}

fn java_params(params: &Value, action: &str) -> Result<Value, String> {
    if !params.is_object() && !params.is_null() && !params.is_array() {
        return Err(super::java_final_error(
            9999,
            "java.lang.IllegalArgumentException%3A+cypher.envelope",
        ));
    }
    let get = |key| super::sky_protocol::java_value(params, key);
    let mut out = Map::new();
    if action == "acgevent" {
        // The controller intentionally does not forward zone or ad.
        for key in ["kind", "direction", "fromDate"] {
            if let Some(value) = get(key) {
                out.insert(key.into(), value.clone());
            }
        }
        return Ok(Value::Object(out));
    }
    for (index, key) in ["date", "time", "zone", "lat", "lon"].iter().enumerate() {
        out.insert(
            (*key).into(),
            get(key)
                .ok_or_else(|| {
                    super::java_final_error(120001 + index as i64, &format!("miss.{key}"))
                })?
                .clone(),
        );
    }
    if let Some(value) = get("ad") {
        let ad = java_parameters::integer(Some(value), 1);
        out.insert("ad".into(), json!(ad));
        if ad != 1 {
            let date = out["date"]
                .as_str()
                .map(str::to_owned)
                .unwrap_or_else(|| out["date"].to_string());
            if !date.starts_with('-') {
                out.insert("date".into(), json!(format!("-{date}")));
            }
        }
    } else if out["date"]
        .as_str()
        .is_some_and(|date| date.starts_with('-'))
    {
        out.insert("ad".into(), json!(-1));
    }
    for key in [
        "mode",
        "lsMode",
        "geodetic",
        "geodeticVar",
        "cuspLines",
        "hsys",
        "coord",
        "asteroids",
        "nodeType",
        "lilithType",
        "posType",
        "horizon",
        "draconic",
        "harmonic",
        "vibration",
        "lotsCustom",
        "midpointMode",
        "geodeticZero",
        "ayanamsa",
        "stars",
        "ccgDate",
        "ccgTime",
        "ccgMix",
        "eclipse",
        "eclipseFilter",
        "relMode",
        "relDate",
        "relTime",
        "relZone",
        "relLat",
        "relLon",
    ] {
        if let Some(value) = get(key) {
            out.insert(key.into(), value.clone());
        }
    }
    if action == "acgpoint" {
        for (key, code) in [("clickLat", 120006), ("clickLon", 120007)] {
            out.insert(
                key.into(),
                get(key)
                    .ok_or_else(|| super::java_final_error(code, &format!("miss.{key}")))?
                    .clone(),
            );
        }
        if let Some(value) = get("orb") {
            out.insert("orb".into(), value.clone());
        }
    }
    Ok(Value::Object(out))
}

pub(super) fn calculate(endpoint: &str, params: &Value) -> Result<Value, String> {
    let java = endpoint.starts_with("reference/java/");
    let action = endpoint.rsplit('/').next().unwrap();
    let forwarded = if java {
        java_params(params, action)?
    } else {
        params.clone()
    };
    let result = xuanyu_western::acg_engine::source_request(action, &forwarded)
        .unwrap_or_else(|_| json!({"err":"param error"}));
    if java {
        if let Some(error) = result
            .get("err")
            .and_then(Value::as_str)
            .filter(|error| !error.is_empty())
        {
            return Err(super::java_final_error(200001, error));
        }
    }
    Ok(json!({"ResultCode":0,"Result":result}))
}
