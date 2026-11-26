//! Source Python `/predict/{profection,solararc,planetaryarc}` adapter.
//!
//! These methods keep the Python handler's array and default-argument
//! semantics separate from the pre-existing Java-shaped native entrypoints.
use crate::astro_predictive::{
    arc_aspects_to_natal, aspects_to_natal, solar_return_jd, swiss_body, NatalChart,
    TROPICAL_YEAR,
};
use horosa_ephe::{chart_parameters, civil_calendar};
use serde_json::{json, Map, Value};

fn python_truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(value) => *value,
        Value::Number(value) => value.as_f64().is_some_and(|n| n != 0.0),
        Value::String(value) => !value.is_empty(),
        Value::Array(value) => !value.is_empty(),
        Value::Object(value) => !value.is_empty(),
    }
}

fn python_number(value: &Value) -> Option<f64> {
    match value {
        Value::Number(value) => value.as_f64(),
        Value::Bool(value) => Some(if *value { 1.0 } else { 0.0 }),
        Value::String(value) => value.trim().parse().ok(),
        _ => None,
    }
}

fn chart_input(params: &Value) -> Result<Map<String, Value>, String> {
    let mut normalized = params.clone();
    chart_parameters::normalize_perchart_ad(&mut normalized)?;
    chart_parameters::normalize_perchart_zodiacal(&mut normalized);
    let mut input = normalized.as_object().cloned().ok_or("request must be an object")?;
    // Source validate_geo performs optional GPS checks first. An unparseable
    // GPS value exits that optional check but does not reject the request.
    for (key, limit) in [("gpsLat", 90.0), ("gpsLon", 180.0)] {
        if let Some(value) = input.get(key).filter(|value| !value.is_null()) {
            match python_number(value) {
                Some(number) if number.is_finite() && number.abs() > limit => {
                    return Err(format!("invalid_coordinates: {key}"));
                }
                Some(_) => {}
                None => break,
            }
        }
    }
    for (key, limit) in [("lat", 90.0), ("lon", 180.0)] {
        let value = input.get(key).ok_or_else(|| format!("missing {key}"))?;
        chart_parameters::coordinate(Some(value), f64::NAN, limit)?;
    }
    for key in ["date", "time", "zone"] {
        let value = input.get(key).ok_or_else(|| format!("missing {key}"))?;
        if value.is_null() || value.as_str().is_some_and(str::is_empty) {
            return Err(format!("invalid {key}"));
        }
    }
    // PredictSrv works on flat data and unconditionally disables tradition.
    // Avoid the Java BFF alias/rounding and options overlay in the shared chart.
    input.remove("latitude");
    input.remove("longitude");
    input.remove("options");
    input.insert("tradition".into(), json!(false));
    input.entry("strongRecption").or_insert(json!(true));
    for key in ["lat", "lon"] {
        if let Some(Value::Number(number)) = input.get(key) {
            input.insert(key.into(), Value::String(number.to_string()));
        }
    }
    Ok(input)
}

fn orb(params: &Value, fallback: f64) -> Result<f64, String> {
    match params.get("asporb") {
        None => Ok(fallback),
        Some(Value::Bool(value)) => Ok(if *value { 1.0 } else { 0.0 }),
        Some(Value::Number(value)) => value.as_f64().filter(|n| n.is_finite())
            .ok_or_else(|| "invalid asporb".to_owned()),
        _ => Err("invalid asporb".into()),
    }
}

fn target_jd(date: &str, time: &str, zone: &Value) -> Result<f64, String> {
    Ok(chart_parameters::chart_time(&json!({"date":date, "time":time, "zone":zone}))?.jd)
}

fn birth_anniversaries(input: &Map<String, Value>) -> Result<Vec<(String, f64)>, String> {
    let date = input.get("date").and_then(Value::as_str).ok_or("invalid birth date")?;
    let time = input.get("time").and_then(Value::as_str).ok_or("invalid birth time")?;
    let zone = input.get("zone").ok_or("invalid birth zone")?;
    let ad = input.get("ad").and_then(|value| value.as_i64()
        .or_else(|| value.as_str().and_then(|text| text.parse().ok()))).unwrap_or(1);
    let (astro_year, month, day) = civil_calendar::parse_date(date, ad)?;
    let birth_jdn = civil_calendar::julday(astro_year, month, day, 12.0).floor();
    let mut dates = Vec::with_capacity(99);
    for years in 1..=99 {
        let anniversary = civil_calendar::solar_anniversary_jdn(birth_jdn, years, false);
        let (year, month, day, _) = civil_calendar::revjul(anniversary);
        let year = civil_calendar::display_year(year);
        let date = civil_calendar::format_display_date(year, month, day, '-');
        dates.push((date.clone(), target_jd(&date, time, zone)?));
    }
    Ok(dates)
}

fn dated_target(method: &str, params: &Value, input: &Map<String, Value>) -> Result<Option<(String, f64)>, String> {
    let datetime = match params.get("datetime") {
        None | Some(Value::Null) => return Ok(None),
        Some(Value::String(value)) if value.is_empty() => return Ok(None),
        Some(Value::String(value)) => value,
        _ => return Err("invalid datetime".into()),
    };
    // Python `str.split(' ')` keeps the requested date/time string in the
    // response. A date without a time is interpreted as midnight.
    let mut parts = datetime.split(' ');
    let date = parts.next().unwrap_or("");
    let time = parts.next().unwrap_or("00:00");
    // getProfectionByDate receives a supplied dirZone verbatim (even 0,
    // false, or empty); the arc handlers instead use `data.get(...) or None`.
    let selected_zone = if method == "profection" {
        params.get("dirZone")
    } else {
        params.get("dirZone").filter(|value| python_truthy(value))
    }.or_else(|| input.get("zone")).ok_or("missing zone")?;
    // In Python bool is an integer, so Flatlib treats false/true as 0/1 hour.
    let zone = match selected_zone {
        Value::Bool(value) => json!(i32::from(*value)),
        value => value.clone(),
    };
    Ok(Some((datetime.clone(), target_jd(date, time, &zone)?)))
}

/// Execute the original Python request semantics. `method` is one of
/// `profection`, `solararc` or `planetaryarc`; successful source results are
/// objects for a target date and 99-element arrays for annual requests.
pub fn calculate(method: &str, params: &Value) -> Result<Value, String> {
    if !matches!(method, "profection" | "solararc" | "planetaryarc") {
        return Err("unknown Python predictive method".into());
    }
    let input = chart_input(params)?;
    // Source solararc() without the datetime key calls getSolarArc() without
    // its required asporb argument; the handler returns param error.
    if method == "solararc" && params.get("datetime").is_none() {
        return Err("param error".into());
    }
    let dated = dated_target(method, params, &input)?;
    let targets = match dated {
        Some(target) => vec![target],
        None => birth_anniversaries(&input)?,
    };
    let annual = params.get("datetime").is_none_or(|value| value.is_null() || value.as_str() == Some(""));
    // The source profection branch omitting datetime calls getProfection()
    // without forwarding either parameter; null/empty do forward them.
    let ignore_options = method == "profection" && params.get("datetime").is_none();
    let node_retrograde = !ignore_options && params.get("nodeRetrograde").is_some_and(python_truthy);
    let asporb = if ignore_options { -1.0 } else { orb(params, if method == "profection" { -1.0 } else { 1.0 })? };
    let arc_source = if method == "planetaryarc" {
        match params.get("arcSource") {
            None => "Moon",
            Some(Value::String(value)) => value,
            _ => return Err("invalid arcSource".into()),
        }
    } else { "Sun" };

    // Full natal chart and the original rich objects are constructed once;
    // the 99-year branch rotates independent copies like the reference.
    let natal = NatalChart::load(&input).map_err(|error| format!("{error:?}"))?;
    let natal_chart = (!annual && method != "profection").then(|| {
        let mut result = natal.arc_natal_chart();
        // PerChart leaves the label empty when no ayanamsa was requested,
        // even though Swiss uses its own default for the actual calculation.
        let requested_ayanamsa = input.get("siderealAyanamsa").filter(|v| python_truthy(v))
            .or_else(|| input.get("ayanamsa").filter(|v| python_truthy(v)));
        if requested_ayanamsa.is_none() {
            result["chart"]["siderealAyanamsa"] = json!("");
        }
        result
    });
    let sidereal = chart_parameters::is_sidereal(&Value::Object(input.clone()));
    let flags = horosa_ephe::SWIEPH | horosa_ephe::SPEED |
        if sidereal { horosa_ephe::SIDEREAL } else { 0 };
    // Both the source's newly-created arc day chart and the profection return
    // search use the default sidereal mode after the natal chart is complete.
    let session = horosa_ephe::EphemerisSession::new(None)?;
    let sun_lon = if method == "profection" { Some(natal.object_lon("Sun").ok_or("missing natal Sun")?) } else { None };
    let (arc_number, natal_arc_lon) = if method != "profection" {
        (Some(swiss_body(arc_source).map_err(|error| format!("{error:?}"))?),
         Some(natal.object_lon(arc_source).ok_or("missing arc-source body")?))
    } else { (None, None) };
    let mut result = Vec::with_capacity(targets.len());
    for (date, jd) in targets {
        let rotation = if let Some(sun_lon) = sun_lon {
            let previous = solar_return_jd(&session, jd, sun_lon, false, flags)?;
            let next = solar_return_jd(&session, jd, sun_lon, true, flags)?;
            let span = next - previous;
            let within = if span > 1e-9 { 30.0 * (jd - previous) / span } else { 0.0 };
            let age = ((previous - natal.jd) / TROPICAL_YEAR).round_ties_even();
            30.0 * age + within
        } else {
            let jd_progressed = natal.jd + (jd - natal.jd) / TROPICAL_YEAR;
            session.planet(jd_progressed, arc_number.unwrap(), flags)?[0] - natal_arc_lon.unwrap()
        };
        let objects = natal.rotated_objects(rotation, node_retrograde);
        let progressed = natal.rotated_aspect_objects(rotation, node_retrograde);
        let aspects = if method == "profection" {
            aspects_to_natal(&progressed, &natal.aspect_objects, asporb)
        } else {
            arc_aspects_to_natal(&progressed, &natal.aspect_objects,
                if asporb < 0.0 { 1.0 } else { asporb })
        };
        let mut item = json!({"date":date, "chart":{"objects":objects, "aspects":aspects},
            "lots":natal.rotated_lots(rotation)});
        if !annual && method != "profection" {
            item["natalChart"] = natal_chart.clone().expect("dated arc natal chart");
            if method == "planetaryarc" { item["arcSource"] = json!(arc_source); }
        }
        result.push(item);
    }
    if annual { Ok(Value::Array(result)) } else { Ok(result.remove(0)) }
}

/// Execute the Java PredictiveController protocol for its predictive routes.
pub fn calculate_java(method: &str, params: &Value) -> Result<Value, String> {
    if !matches!(method, "profection" | "solararc") {
        return Err("unknown Java predictive method".into());
    }
    let forwarded = horosa_western::primary_direction_reference_api::java_params(params)?;
    // Java's AstroHelper decodes the Python engine response as Map. The
    // missing/null/empty datetime branches return a 99-item array and thus
    // fail at that boundary rather than becoming a successful Java result.
    if forwarded.get("datetime").is_none_or(|value| value.is_null() || value.as_str() == Some("")) {
        return Err("Java predictive annual result is not an object".into());
    }
    calculate(method, &forwarded)
}
