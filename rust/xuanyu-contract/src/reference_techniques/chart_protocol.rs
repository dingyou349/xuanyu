//! Final ChartController and WebChartSrv boundaries, including source errors.
use xuanyu_ephe::java_parameters;
use serde_json::{json, Map, Value};

pub(super) fn supported(endpoint: &str) -> bool {
    matches!(
        endpoint,
        "reference/python/chart"
            | "reference/python/chart13"
            | "reference/python/chart12"
            | "reference/java/chart"
            | "reference/java/chart13"
            | "reference/java/chart12"
    )
}

pub(super) fn java_aspects(value: &Value) -> Result<Value, String> {
    let Some(raw) = value.as_str() else {
        return Ok(value.clone());
    };
    let parsed = serde_json::from_str::<Value>(raw).map_err(|_| {
        let token: String = raw.chars().take_while(|c| c.is_alphanumeric() || *c == '_').collect();
        super::java_final_error(9999, &format!(
            "com.fasterxml.jackson.core.JsonParseException: Unrecognized token '{token}': was expecting (JSON String, Number, Array, Object or token 'null', 'true' or 'false')\n at [Source: (String)\"{raw}\"; line: 1, column: {}]", token.len() + 1))
    })?;
    match parsed {
        Value::Null => Ok(Value::Null),
        Value::Array(items) => items
            .into_iter()
            .map(|value| match value {
                Value::String(_) | Value::Null => Ok(value),
                Value::Number(_) | Value::Bool(_) => Ok(json!(value.to_string())),
                _ => Err(super::java_final_error(
                    9999,
                    "pdaspects JSON element cannot be a list or object",
                )),
            })
            .collect::<Result<Vec<_>, _>>()
            .map(Value::Array),
        value => {
            let (kind, token) = match value {
                Value::Object(_) => ("Object value", "START_OBJECT"),
                Value::String(_) => ("String value", "VALUE_STRING"),
                Value::Number(ref n) if n.is_f64() => {
                    ("Floating-point value", "VALUE_NUMBER_FLOAT")
                }
                Value::Number(_) => ("Integer value", "VALUE_NUMBER_INT"),
                Value::Bool(true) => ("Boolean value", "VALUE_TRUE"),
                Value::Bool(false) => ("Boolean value", "VALUE_FALSE"),
                _ => unreachable!(),
            };
            Err(super::java_final_error(9999, &format!(
                "com.fasterxml.jackson.databind.exc.MismatchedInputException: Cannot deserialize value of type `java.util.ArrayList<java.lang.String>` from {kind} (token `JsonToken.{token}`)\n at [Source: (String)\"{raw}\"; line: 1, column: 1]")))
        }
    }
}

fn java_params(params: &Value) -> Result<Value, String> {
    if !params.is_object() && !params.is_null() && !params.is_array() {
        return Err(super::java_final_error(
            9999,
            "java.lang.IllegalArgumentException%3A+cypher.envelope",
        ));
    }
    let get = |key| super::sky_protocol::java_value(params, key);
    let mut out = Map::new();
    for (index, key) in ["date", "time", "zone", "lat", "lon"].iter().enumerate() {
        out.insert(
            (*key).into(),
            get(key)
                .ok_or_else(|| {
                    super::java_final_error(100001 + index as i64, &format!("miss.{key}"))
                })?
                .clone(),
        );
    }
    if let Some(value) = get("ad") {
        let ad = java_parameters::integer(Some(value), 1);
        out.insert("ad".into(), json!(ad));
        let date = out["date"]
            .as_str()
            .map(str::to_owned)
            .unwrap_or_else(|| out["date"].to_string());
        if ad != 1 && !date.starts_with('-') {
            out.insert("date".into(), json!(format!("-{date}")));
        }
    } else if out["date"]
        .as_str()
        .is_some_and(|value| value.starts_with('-'))
    {
        out.insert("ad".into(), json!(-1));
    }
    out.insert(
        "hsys".into(),
        json!(java_parameters::integer(get("hsys"), 0)),
    );
    for key in [
        "tradition",
        "strongRecption",
        "virtualPointReceiveAsp",
        "simpleAsp",
        "includePrimaryDirection",
        "southchart",
    ] {
        out.insert(key.into(), json!(java_parameters::boolean(get(key), false)));
    }
    out.insert(
        "predictive".into(),
        json!(java_parameters::boolean(get("predictive"), true)),
    );
    let su = get("doubingSu28")
        .map(
            |value| match value.as_str().map(str::to_ascii_lowercase).as_deref() {
                Some("true") => 1,
                Some("false") => 0,
                _ => {
                    if let Some(value) = value.as_bool() {
                        i64::from(value)
                    } else {
                        java_parameters::integer(Some(value), 0)
                    }
                }
            },
        )
        .unwrap_or(0);
    out.insert("doubingSu28".into(), json!(su));
    out.insert(
        "zodiacal".into(),
        get("zodiacal").cloned().unwrap_or(json!(0)),
    );
    for key in [
        "_su28Rev",
        "termsVariant",
        "guolaoLifeMode",
        "orbs",
        "orbScale",
        "pdtype",
        "pdMethod",
        "pdTimeKey",
        "pdProjection",
        "pdFrame",
        "pdParallel",
        "pdRaptParallel",
        "pdFramework",
        "pdTimeKeyCustom",
        "pdSignificators",
        "pdPromissorTypes",
        "pdGeometry",
        "pdAspectSide",
        "pdTradConverse",
        "pdIgnoreSigLat",
        "pdIgnorePromLat",
        "pdLunarParallax",
        "pdTruePosition",
        "pdSolarArcRegressive",
        "pdYearDays",
        "pdPromAspectLat",
        "pdYears",
        "pdDirect",
        "pdConverse",
        "pdAntiscia",
        "pdTerms",
        "siderealAyanamsa",
        "trueSolarTime",
        "guolaoNodeType",
        "guolaoLilithType",
        "guolaoZiqiMode",
        "guolaoTuibianMethod",
        "guolaoGufaPrecess",
        "guolaoEqTropicalAnchor",
        "westNodeType",
        "sectBuffer",
        "sunriseMode",
        "leoBoundFirst",
        "triplicity",
        "lotReversal",
        "after23NewDay",
        "lateZiHourUseNextDay",
        "nongliTimeAlg",
    ] {
        if let Some(value) = get(key) {
            out.insert(key.into(), value.clone());
        }
    }
    for key in crate::chart_reference_api::CLASSICAL_ECHO {
        if let Some(value) = get(key) {
            out.insert((*key).into(), value.clone());
        }
    }
    if let Some(value) = get("pdaspects") {
        out.insert("pdaspects".into(), java_aspects(value)?);
    }
    if let Some(value) = get("gpsLat") {
        out.insert("gpsLat".into(), value.clone());
        out.insert(
            "gpsLon".into(),
            get("gpsLon").cloned().unwrap_or(Value::Null),
        );
    }
    Ok(Value::Object(out))
}

pub(super) fn calculate(endpoint: &str, params: &Value) -> Result<Value, String> {
    let java = endpoint.starts_with("reference/java/");
    let action = endpoint.rsplit('/').next().unwrap();
    if !java {
        return Ok(
            json!({"ResultCode":0,"Result":crate::chart_reference_api::calculate_python(action, params)}),
        );
    }
    let mut forwarded = java_params(params)?;
    if action == "chart"
        && ["lat", "lon"]
            .iter()
            .any(|key| forwarded[*key].is_array() || forwarded[*key].is_object())
    {
        return Err(super::java_final_error(200001, "param error"));
    }
    // GPS is an echo-only cache exclusion in ChartController, not passed to Python.
    for key in ["gpsLat", "gpsLon"] {
        forwarded.as_object_mut().unwrap().remove(key);
    }
    if let Some(error) = crate::chart_reference_api::guard_error(action, &forwarded) {
        return Err(super::java_final_error(
            200001,
            error["err"].as_str().unwrap(),
        ));
    }
    if action == "chart"
        && crate::calendar_reference_api::missing_java_year_zero_month_jie(&forwarded)
            .unwrap_or(false)
    {
        return Err(super::java_final_error(9999,
            "Cannot invoke \"java.util.Map.get(Object)\" because \"monthjie\" is null"));
    }
    let mut result =
        crate::chart_reference_api::calculate_java(action, &forwarded).map_err(|error| {
            if std::env::var_os("XUANYU_CHART_PREDICT_DIAGNOSTICS").is_some() {
                eprintln!("ChartController {action}: {error}");
            }
            super::java_final_error(200001, "param error")
        })?;
    // NongliHelper.fillNongli performs these casts after the Python chart
    // succeeds and outside its lunar-calendar error handler.
    if action != "chart" {
        for key in ["lon", "zone", "date", "time"] {
            let value = &forwarded[key];
            if !value.is_string() && !value.is_null() {
                let class = super::sky_protocol::java_class(value);
                return Err(super::java_final_error(9999, &format!(
                    "class {class} cannot be cast to class java.lang.String ({class} and java.lang.String are in module java.base of loader 'bootstrap')")));
            }
        }
    }
    for key in ["gpsLat", "gpsLon"] {
        result["params"][key] = super::sky_protocol::java_value(params, key)
            .cloned()
            .unwrap_or(Value::Null);
    }
    Ok(json!({"ResultCode":0,"Result":result}))
}
