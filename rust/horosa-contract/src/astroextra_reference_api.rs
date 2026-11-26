//! Final AstroExtra HTTP protocols. The direct Python handlers catch errors
//! as values; the Java helper converts those values into error code 200001.
//! Existing workbench/PC aliases retain their independently mapped inputs.
use serde_json::{json, Value};

pub const JAVA_ERROR: &str = "java-astroextra-source-exception:";

fn source_error(code: i64, message: &str) -> String {
    format!("{JAVA_ERROR}{}", json!({"ResultCode":code,"Result":message}))
}

fn core(action: &str, params: &Value) -> Result<Value, String> {
    let mut input = params.as_object().cloned().ok_or("parameters must be an object")?;
    if matches!(action, "greatconj" | "planetcycles" | "barbault") {
        for (key, default) in [("startYear", 1900), ("endYear", if action == "barbault" {2050} else {2100})] {
            input.insert(key.into(), json!(python_integer(input.get(key), default)));
        }
    } else if !matches!(action, "relative" | "ashtakoota") {
        for (key, value) in [("time", json!("12:00:00")), ("zone", json!("+00:00")),
            ("lat", json!("0n00")), ("lon", json!("0e00")), ("hsys", json!(0)),
            ("zodiacal", json!(0)), ("tradition", json!(false)), ("predictive", json!(false))] {
            input.entry(key).or_insert(value);
        }
    }
    if matches!(action, "progressions" | "jaynesprog") {
        let target = ["targetDate", "datetime", "date"].into_iter()
            .find_map(|key| input.get(key).filter(|value| truthy(value))).cloned().unwrap_or(Value::Null);
        let target = target.as_str().ok_or("target date must be text")?;
        let (date, time) = target.split_once(' ').map(|(date, time)| (date.to_owned(), time.to_owned()))
            .unwrap_or_else(|| (target.to_owned(), input.get("targetTime").filter(|value| truthy(value))
                .and_then(Value::as_str).unwrap_or("12:00:00").to_owned()));
        input.insert("targetDate".into(), json!(date));
        input.insert("targetTime".into(), json!(time));
    }
    let params = &Value::Object(input);
    let mut result = match action {
        // This handler uses the same request-scoped fast ephemeris policy as
        // the existing PC analysis route and the running reference service.
        "analysis" => horosa_ephe::with_reference_ephemeris_request(
            horosa_ephe::ReferenceEphemerisPolicy::Fast,
            || horosa_western::astroextra_engine::analyze_chart(params),
        ),
        "ephemeris" => horosa_western::astroextra_engine::build_ephemeris(params),
        "prenatal_syzygy" => horosa_western::astro_predictive_original::prenatal_syzygy(params),
        "planetreturn" => horosa_western::astro_predictive_original::planet_returns(params),
        "returns" => crate::astro_predictive::return_timeline(params).map_err(|error| format!("{error:?}")),
        "ashtakoota" => horosa_india::ashtakoota::build_ashtakoota(params),
        "transitevents" => horosa_india::india_transit_events_v314::compute_transit_events(params),
        _ => {
            let method = match action {
                "greatconj" => "great_conjunctions",
                "planetcycles" => "planet_cycles",
                "eclipsedetail" => "eclipse_detail",
                "relative" => "relative_score_auto",
                method => method,
            };
            let result = horosa_western::astro_direction_swiss_original::calculate(method, params);
            match action {
                // These source builders catch their own calculation failures.
                "eclipsedetail" => result.or_else(|_| {
                    let kind = params.get("eclipseKind").and_then(Value::as_str).unwrap_or("solar");
                    Ok(json!({"kind":kind,"durationHours":0.0,"influence":0.0,
                        "influenceUnit":if kind == "solar" {"年"} else {"月"}}))
                }),
                "zhufang" => result.or_else(|_| Ok(json!({"humanDesign":null,"spiritNames":null}))),
                "relocation" => result.or_else(|_| {
                    Ok(json!({"chart":null,"relocLat":location(params,"relocLat","reloc_lat","lat"),
                        "relocLon":location(params,"relocLon","reloc_lon","lon"),
                        "natalLat":params["lat"],"natalLon":params["lon"]}))
                }),
                _ => result,
            }
        }
    }?;
    if matches!(action, "harmonic" | "draconic" | "relocation" | "bezzafigure" | "neroman" | "jayprofection" | "transformchart") {
        if let Some(chart) = result.get_mut("chart").filter(|value| value.is_object()) {
            project_auxiliary_chart(chart, action, params);
        }
        if matches!(action, "harmonic" | "draconic") {
            result.as_object_mut().unwrap().remove("parityLimit");
        }
    }
    if action == "relative" {
        for side in ["inner", "outer"] {
            let mut person = params.get(side).cloned().ok_or("missing relationship side")?;
            person["hsys"] = params.get("hsys").cloned().unwrap_or(json!(0));
            person["zodiacal"] = params.get("zodiacal").cloned().unwrap_or(json!(0));
            person["tradition"] = json!(false);
            person["predictive"] = json!(false);
            for key in ["orbs", "orbScale"] {
                if person.get(key).is_none() {
                    if let Some(value) = params.get(key) { person[key] = value.clone(); }
                }
            }
            result["raw"][side] = crate::modern_relative_api::full_chart(&person, &person)?;
        }
    }
    Ok(result)
}

fn truthy(value: &Value) -> bool {
    match value {
        Value::Null => false, Value::Bool(value) => *value,
        Value::Number(value) => value.as_f64() != Some(0.0),
        Value::String(value) => !value.is_empty(), Value::Array(value) => !value.is_empty(),
        Value::Object(value) => !value.is_empty(),
    }
}

fn python_integer(value: Option<&Value>, default: i64) -> i64 {
    value.and_then(|value| match value {
        Value::Number(value) => value.as_i64().or_else(|| value.as_f64().map(|value| value.trunc() as i64)),
        Value::Bool(value) => Some(i64::from(*value)),
        Value::String(value) => value.trim().parse().ok(),
        _ => None,
    }).unwrap_or(default)
}

fn location(params: &Value, primary: &str, alias: &str, natal: &str) -> Value {
    [primary, alias, natal].into_iter().find_map(|key| params.get(key).filter(|value| truthy(value)))
        .cloned().unwrap_or(Value::Null)
}

/// Explicit dictionaries in the source's auxiliary builders and getChartObj.
/// The workbench keeps its additional diagnostics outside this raw protocol.
fn project_auxiliary_chart(chart: &mut Value, action: &str, input: &Value) {
    const SECTIONS: &[&str] = &["params","chart","aspects","lots","receptions","mutuals","declParallel"];
    chart.as_object_mut().unwrap().retain(|key, _| SECTIONS.contains(&key.as_str()));
    if let Some(inner) = chart.get_mut("chart").and_then(Value::as_object_mut) {
        inner.retain(|key, _| kinperchart::CHART_OBJ_KEYS.contains(&key.as_str()));
        if let Some(objects) = inner.get_mut("objects").and_then(Value::as_array_mut) {
            for object in objects {
                if matches!(object["id"].as_str(), Some("Asc"|"Desc"|"MC"|"IC")) {
                    object.as_object_mut().unwrap().remove("lonspeed");
                }
            }
        }
        if let Some(houses) = inner.get_mut("houses").and_then(Value::as_array_mut) {
            for house in houses {
                for key in ["antisciaPoint","cantisciaPoint","mansion"] {
                    house.as_object_mut().unwrap().remove(key);
                }
            }
        }
    }
    if let Some(lots) = chart.get_mut("lots").and_then(Value::as_array_mut) {
        for lot in lots {
            for key in ["antisciaPoint","cantisciaPoint","mansion"] {
                lot.as_object_mut().unwrap().remove(key);
            }
        }
    }
    if let Some(params) = chart.get_mut("params").and_then(Value::as_object_mut) {
        params.retain(|key, _| matches!(key.as_str(), "birth"|"ad"|"lat"|"lon"|"hsys"|"zone"|"tradition"|"zodiacal"|"termsVariant")
            || (action == "harmonic" && key == "harmonic")
            || (action == "draconic" && key == "draconicHouses")
            || (action == "relocation" && matches!(key.as_str(), "relocation"|"natalLat"|"natalLon")));
        if let Some(Value::String(birth)) = params.get_mut("birth") { *birth = birth.replace('/', "-"); }
        for key in ["lat", "lon"] {
            if action != "relocation" { params.insert(key.into(), input[key].clone()); }
        }
        params.insert("termsVariant".into(), json!(crate::astro_derived::terms_variant_of(input.get("termsVariant"))));
    }
}

pub fn calculate_python(action: &str, params: &Value) -> Value {
    core(action, params).unwrap_or_else(|_| json!({"err":"param error"}))
}

pub fn calculate_java(action: &str, params: &Value) -> Result<Value, String> {
    let projected = horosa_western::astroextra_java::project_params(action, params)
        .map_err(|(code, message)| source_error(code, &message))?;
    let mut result = core(action, &projected).map_err(|_| source_error(200001, "param error"))?;
    if let Some(chart) = result.get_mut("chart") {
        horosa_ephe::java_json::chart_result(chart);
    }
    if action == "relative" {
        for side in ["inner", "outer"] {
            horosa_ephe::java_json::chart_result(&mut result["raw"][side]);
        }
    }
    Ok(result)
}
