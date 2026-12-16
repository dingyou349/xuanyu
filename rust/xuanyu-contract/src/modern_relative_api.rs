//! Native implementation of the original Python `/modern/relative` handler.
//!
//! The time and location midpoints follow `astrostudy.helper` in the source;
//! composite and influence charts reuse the existing PerChart implementations.
use crate::astro_relative::{apply_via_combusta, relative_result, validate_relative_pair};
use crate::reference_techniques::PD_SYNC_REV;
use xuanyu_ephe::civil_calendar as civil;
use serde_json::{json, Map, Value};

// `webmodernsrv.relative` copies these request-level fields to both people.
// Other request-level classical fields belong to its request-scoped context,
// not automatically to each person's echoed data.
const FORWARDED: &[&str] = &[
    "westNodeType", "sectBuffer", "lotReversal", "houseCuspAdvance", "triplicity",
    "cazimiOrb", "combustOrb", "underBeamsOrb", "vocMode", "vocIncludeOuter",
    "starOrb", "starOrbMode", "antisciaOrb", "viaCombustaVariant",
    "combustOwnChariotExempt", "westLilithType", "topocentricMoon", "stationMarking",
    "planetaryHourMethod", "sunriseMode", "vulcanCalc", "hermeticLotsReversal",
    "erosConstruction", "lotFortuneVariant", "lotFatherCombustAlt", "lotProjection",
    "siderealAyanamsa", "userAyanT0", "userAyanDeg", "termsVariant", "leoBoundFirst",
    "geminiBoundEmended", "orbs", "orbScale",
];

// Python pushes these as request-wide calculation state. They can differ from
// the values retained in each person's data for helper.getChartObj's echo.
const CLASSICAL_SCOPE: &[&str] = &[
    "termsVariant", "leoBoundFirst", "geminiBoundEmended", "customTermsDay", "customTermsNight",
    "triplicity", "houseCuspAdvance", "lotsDocReverse", "nodeExaltation", "dignityDebilities",
    "orbSystem", "luminaryOrbBonus",
];

// `helper.getChartObj` conditionally echoes the keys present on the PerChart
// data. Keep this distinct from the top-level forwarding list above.
const CONDITIONAL_ECHO: &[&str] = &[
    "termsVariant", "leoBoundFirst", "geminiBoundEmended", "triplicity", "lotReversal",
    "westNodeType", "sectBuffer", "sunriseMode", "houseCuspAdvance", "cazimiOrb",
    "combustOrb", "underBeamsOrb", "vocMode", "vocIncludeOuter", "starOrb",
    "starOrbMode", "antisciaOrb", "viaCombustaVariant", "lotsDocReverse",
    "nodeExaltation", "combustOwnChariotExempt", "westLilithType", "topocentricMoon",
    "stationMarking", "hermeticLotsReversal", "erosConstruction", "lotFortuneVariant",
    "lotFatherCombustAlt", "lotProjection", "dignityDebilities", "almutenTripMode",
    "planetaryHourMethod", "orbSystem", "luminaryOrbBonus", "aspectIncludeCusps",
    "aspectIncludeLots", "aspectIncludeMidpoints", "solarReturnVariant", "returnLatitudeMode",
    "vulcanCalc", "customTermsDay", "customTermsNight", "siderealAyanamsa", "userAyanT0",
    "userAyanDeg", "orbs", "orbScale",
];

fn prepare_side(params: &Value, key: &str) -> Result<Value, String> {
    let mut side = params.get(key).and_then(Value::as_object).cloned()
        .ok_or_else(|| format!("modern/relative requires {key}"))?;
    side.insert("tradition".into(), json!(false));
    side.insert("predictive".into(), json!(false));
    side.insert("hsys".into(), params.get("hsys").cloned().unwrap_or(json!(0)));
    side.insert("zodiacal".into(), params.get("zodiacal").cloned().unwrap_or(json!(0)));
    side.insert("siderealAyanamsa".into(), params.get("siderealAyanamsa").cloned().unwrap_or(json!("")));
    for key in FORWARDED {
        if let Some(value) = params.get(*key) { side.insert((*key).into(), value.clone()); }
    }
    Ok(Value::Object(side))
}

/// The common PerChart constructor also serves the Java BFF, which quantizes
/// JSON-number coordinates to arcminutes and flattens `options`. Neither is
/// part of this Python endpoint. Strings retain numeric precision in PerChart;
/// `source_echo` restores the original JSON numbers in the response.
fn engine_side(source: &Value) -> Value {
    let mut data = source.clone();
    let object = data.as_object_mut().expect("prepared person is an object");
    object.remove("options");
    object.remove("latitude");
    object.remove("longitude");
    object.entry("strongRecption").or_insert(json!(true));
    for key in ["lat", "lon"] {
        if let Some(Value::Number(number)) = object.get(key) {
            // PerChart's Java adapter rounds numeric coordinates to minutes.
            // Use a direction string without rounding for negative values too:
            // the source planetary-hours parser uses the direction marker,
            // not a leading minus sign, when reading string coordinates.
            let value = number.as_f64().expect("JSON coordinate is finite");
            let text = if value.is_sign_negative() {
                let direction = if key == "lat" { 's' } else { 'w' };
                format!("{}{direction}0", value.abs())
            } else {
                value.to_string()
            };
            object.insert(key.into(), Value::String(text));
        }
    }
    data
}

fn apply_classical_scope(data: &mut Value, request: &Value) {
    let object = data.as_object_mut().expect("prepared person is an object");
    for key in CLASSICAL_SCOPE {
        match request.get(*key) {
            Some(value) => { object.insert((*key).into(), value.clone()); }
            None => { object.remove(*key); }
        }
    }
}

/// Restore the source helper's input echo and omit Java-only additions.
fn source_echo(result: &mut Value, source: &Value) -> Result<(), String> {
    let params = result.get_mut("params").and_then(Value::as_object_mut)
        .ok_or("relationship chart has no params")?;
    for key in ["gpsLat", "gpsLon", "pdDirect", "pdConverse", "pdAntiscia", "pdTerms",
        "pdProjection", "pdFrame", "pdParallel", "pdRaptParallel", "pdFramework",
        "pdTimeKeyCustom", "pdSignificators", "pdPromissorTypes", "guolaoLifeMode", "_guolaoLifeRev"] {
        params.remove(key);
    }
    for key in ["lat", "lon", "zone"] {
        if let Some(value) = source.get(key) { params.insert(key.into(), value.clone()); }
    }
    if let Some(name) = source.get("name") { params.insert("name".into(), name.clone()); }
    else { params.remove("name"); }
    params.insert("pdSyncRev".into(), json!(PD_SYNC_REV));
    for key in CONDITIONAL_ECHO {
        if *key == "siderealAyanamsa" { continue; }
        match source.get(*key) {
            Some(value) if !value.is_null() => { params.insert((*key).into(), value.clone()); }
            _ => { params.remove(*key); }
        }
    }
    Ok(())
}

pub(crate) fn full_chart(source: &Value, request: &Value) -> Result<Value, String> {
    let mut data = engine_side(source);
    apply_classical_scope(&mut data, request);
    let pc = kinperchart::PerChart::new(&data)?;
    let mut chart = pc.chart_obj()?;
    apply_via_combusta(&mut chart, pc.initial_lons(), &data);
    let fields = relative_result(&pc, &data, false, chart).map_err(|error| format!("{error:?}"))?;
    let mut result = Value::Object(fields);
    for key in ["params", "chart", "receptions", "mutuals", "declParallel", "aspects",
        "lots", "surround", "guoStarSect"] {
        if result.get(key).is_none() { return Err(format!("relationship chart is missing {key}")); }
    }
    source_echo(&mut result, source)?;
    Ok(result)
}

fn zone_hours(value: Option<&Value>) -> f64 {
    let text = match value {
        None | Some(Value::Null) => "+00:00".to_string(),
        Some(Value::String(value)) => value.trim().to_string(),
        Some(Value::Number(value)) => value.to_string(),
        _ => return 0.0,
    };
    let sign = if text.starts_with('-') { -1.0 } else { 1.0 };
    let mut parts = text.trim_start_matches(['+', '-']).split(':');
    let hours = parts.next().and_then(|s| s.parse::<f64>().ok());
    let minutes = parts.next().map_or(Some(0.0), |s| s.parse::<f64>().ok());
    match (hours, minutes) {
        (Some(hours), Some(minutes)) if hours.is_finite() && minutes.is_finite() => sign * (hours + minutes / 60.0),
        _ => 0.0,
    }
}

fn date_jd(side: &Value) -> Result<f64, String> {
    let date = side.get("date").and_then(Value::as_str).ok_or("missing date")?;
    // The source helper reads the sign in the date itself, not the `ad` field.
    let (year, month, day) = civil::parse_date(date, 1)?;
    let time = side.get("time").and_then(Value::as_str).ok_or("missing time")?;
    let mut fields = time.split(':');
    let hour = fields.next().ok_or("missing hour")?.parse::<i32>().map_err(|_| "invalid hour")?;
    let minute = fields.next().unwrap_or("0").parse::<i32>().map_err(|_| "invalid minute")?;
    Ok(civil::julday(year, month, day, hour as f64 + minute as f64 / 60.0 - zone_hours(side.get("zone"))))
}

fn middle_date(first: &Value, second: &Value) -> Result<(String, String), String> {
    let left = date_jd(first)?;
    let right = date_jd(second)?;
    let mid = (left + right) / 2.0 + zone_hours(first.get("zone")) / 24.0;
    let rounded = (mid * 1440.0).round_ties_even() / 1440.0;
    let (mut year, mut month, mut day, mut hour_float) = civil::revjul(rounded);
    let mut hour = (hour_float + 1e-6).trunc() as i32;
    let mut minute = ((hour_float - hour as f64) * 60.0).round_ties_even() as i32;
    if minute == 60 {
        (year, month, day, hour_float) = civil::revjul(rounded + 30.0 / 86400.0);
        hour = (hour_float + 1e-6).trunc() as i32;
        minute = 0;
    }
    Ok((civil::format_display_date(civil::display_year(year), month, day, '/'),
        format!("{hour:02}:{minute:02}")))
}

// Source `convertLatStrToDegree` / `convertLonStrToDegree` distinguishes
// numeric JSON values from direction-encoded strings and defaults malformed
// decimal strings to zero.
fn source_coordinate(value: &Value, latitude: bool) -> Result<f64, String> {
    if let Some(number) = value.as_f64() { return Ok(number); }
    if let Some(boolean) = value.as_bool() { return Ok(if boolean { 1.0 } else { 0.0 }); }
    let text = value.as_str().unwrap_or("").to_lowercase();
    let (positive, negative) = if latitude { ('n', 's') } else { ('e', 'w') };
    let (marker, sign) = if text.contains(positive) { (positive, 1.0) }
        else if text.contains(negative) { (negative, -1.0) }
        else { return Ok(text.parse::<f64>().unwrap_or(0.0)); };
    let mut parts = text.split(marker);
    let degrees = parts.next().unwrap_or("").trim().parse::<i32>().map_err(|_| "invalid direction degrees")?;
    let minutes = parts.next().unwrap_or("").trim().parse::<i32>().unwrap_or(0);
    Ok((degrees as f64 + minutes as f64 / 60.0) * sign)
}

fn format_coordinate(value: f64, latitude: bool) -> String {
    let mut degrees = value.trunc() as i64;
    let mut minutes = ((value - degrees as f64) * 60.0).round_ties_even() as i64;
    if minutes >= 60 { degrees += 1; minutes -= 60; }
    else if minutes <= -60 { degrees -= 1; minutes += 60; }
    // The reference chooses direction from the integral degree component.
    // Thus a negative fraction whose integral degree is zero is labeled n/e.
    let direction = if latitude { if degrees >= 0 { 'n' } else { 's' } }
        else if degrees >= 0 { 'e' } else { 'w' };
    format!("{}{direction}{:02}", degrees.abs(), minutes.abs())
}

fn middle_profile(first: &Value, second: &Value) -> Result<Value, String> {
    let (date, time) = middle_date(first, second)?;
    let left_lat = source_coordinate(first.get("lat").ok_or("missing latitude")?, true)?;
    let right_lat = source_coordinate(second.get("lat").ok_or("missing latitude")?, true)?;
    let left_lon = source_coordinate(first.get("lon").ok_or("missing longitude")?, false)?;
    let right_lon = source_coordinate(second.get("lon").ok_or("missing longitude")?, false)?;
    let lat = (left_lat + right_lat) / 2.0;
    let delta = (right_lon - left_lon + 540.0).rem_euclid(360.0) - 180.0;
    let lon = (left_lon + delta / 2.0 + 540.0).rem_euclid(360.0) - 180.0;
    let mut result = first.clone();
    let object = result.as_object_mut().ok_or("person is not an object")?;
    object.insert("date".into(), json!(date));
    object.insert("time".into(), json!(time));
    object.insert("lat".into(), json!(format_coordinate(lat, true)));
    object.insert("lon".into(), json!(format_coordinate(lon, false)));
    Ok(result)
}

fn mode(value: Option<&Value>) -> i32 {
    let number = match value {
        Some(Value::Number(n)) => n.as_f64(),
        Some(Value::Bool(value)) => Some(if *value { 1.0 } else { 0.0 }),
        _ => None,
    };
    match number { Some(1.0) => 1, Some(2.0) => 2, Some(3.0) => 3, Some(4.0) => 4, _ => 0 }
}

/// Return a real source-shaped result; malformed or unsupported requests fail
/// explicitly rather than being filled with a default or sample chart.
pub fn calculate(params: &Value) -> Result<Value, String> {
    // ModernAstroSrv retains the files used by its charts on the selected
    // Python worker. Intermediate PerChart calculations share that request.
    xuanyu_ephe::with_reference_ephemeris_request(
        xuanyu_ephe::ReferenceEphemerisPolicy::configured(),
        || calculate_in_request(params),
    )
}

fn calculate_in_request(params: &Value) -> Result<Value, String> {
    validate_relative_pair(params).map_err(|error| format!("{error:?}"))?;
    let inner = prepare_side(params, "inner")?;
    let outer = prepare_side(params, "outer")?;
    let mut request = params.clone();
    let root = request.as_object_mut().ok_or("modern/relative requires an object")?;
    // The Python handler forwards only FORWARDED to each person's data, and
    // its seven request-wide families are the only other root settings that
    // affect calculation. In particular, root aspectInclude* flags are not
    // per-person fields on this endpoint.
    root.retain(|key, _| ["inner", "outer", "relative", "hsys", "zodiacal"].contains(&key.as_str())
        || FORWARDED.contains(&key.as_str()) || CLASSICAL_SCOPE.contains(&key.as_str()));
    let mut inner_engine = engine_side(&inner);
    let mut outer_engine = engine_side(&outer);
    apply_classical_scope(&mut inner_engine, params);
    apply_classical_scope(&mut outer_engine, params);
    root.insert("inner".into(), inner_engine);
    root.insert("outer".into(), outer_engine);
    match mode(params.get("relative")) {
        1 => {
            let mut result = crate::kinds::c_python_core::composite::composite_flat(&request)
                .map_err(|error| format!("{error:?}"))?;
            source_echo(&mut result, &inner)?;
            Ok(result)
        }
        2 => {
            let mut result = crate::kinds::c_python_core::synastry::synastry_flat(&request)
                .map_err(|error| format!("{error:?}"))?;
            source_echo(&mut result["inner"], &inner)?;
            source_echo(&mut result["outer"], &outer)?;
            Ok(result)
        }
        3 => full_chart(&middle_profile(&inner, &outer)?, params),
        4 => {
            let middle = middle_profile(&inner, &outer)?;
            let left = middle_profile(&inner, &middle)?;
            let right = middle_profile(&outer, &middle)?;
            Ok(json!({"inner": full_chart(&left, params)?, "outer": full_chart(&right, params)?}))
        }
        _ => {
            let mut result = xuanyu_western::astro_direction_swiss_original::calculate("relative_compare", &request)?;
            let object: &mut Map<String, Value> = result.as_object_mut().ok_or("comparison result is not an object")?;
            object.insert("inner".into(), full_chart(&inner, params)?);
            object.insert("outer".into(), full_chart(&outer, params)?);
            Ok(result)
        }
    }
}

const JAVA_CLASSICAL_KEYS: &[&str] = &[
    "termsVariant", "geminiBoundEmended", "leoBoundFirst", "triplicity", "westNodeType", "sectBuffer",
    "sunriseMode", "lotReversal", "houseCuspAdvance", "cazimiOrb", "combustOrb", "underBeamsOrb",
    "vocMode", "vocIncludeOuter", "starOrb", "starOrbMode", "antisciaOrb", "viaCombustaVariant",
    "lotsDocReverse", "nodeExaltation", "combustOwnChariotExempt", "westLilithType", "topocentricMoon",
    "stationMarking", "hermeticLotsReversal", "erosConstruction", "lotFortuneVariant",
    "lotFatherCombustAlt", "lotProjection", "dignityDebilities", "almutenTripMode", "planetaryHourMethod",
    "orbSystem", "luminaryOrbBonus", "aspectIncludeCusps", "aspectIncludeLots", "aspectIncludeMidpoints",
    "solarReturnVariant", "returnLatitudeMode", "customTermsDay", "customTermsNight", "userAyanT0",
    "userAyanDeg", "vulcanCalc", "orbs", "orbScale",
];

// TransData stores lowercase aliases for top-level keys and treats null as
// absent. Nested person maps retain their original case.
fn java_top<'a>(params: &'a Map<String, Value>, key: &str) -> Option<&'a Value> {
    params.get(key).filter(|value| !value.is_null()).or_else(||
        params.iter().find(|(name, value)| name.eq_ignore_ascii_case(key) && !value.is_null()).map(|(_, value)| value))
}

// Share the Java ConvertUtility coercion used by the other native adapters.
fn java_int(value: Option<&Value>, default: i32) -> i32 {
    xuanyu_ephe::java_parameters::integer(value, i64::from(default)) as i32
}

/// Map the Java controller's request and response around the Python core.
pub fn calculate_java(params: &Value) -> Result<Value, String> {
    let root = params.as_object().ok_or("modern/relative requires an object")?;
    let mut forwarded = Map::new();
    for side in ["inner", "outer"] {
        let mut person = java_top(root, side).and_then(Value::as_object).cloned()
            .ok_or_else(|| format!("modern/relative requires {side}"))?;
        for key in ["date", "time", "zone", "lat", "lon"] {
            if !person.contains_key(key) { return Err(format!("modern/relative requires {side}.{key}")); }
        }
        let ad = java_int(person.get("ad"), 1);
        person.insert("ad".into(), json!(ad));
        if ad != 1 {
            let date = match person.get("date") {
                Some(Value::String(text)) => text.clone(),
                None | Some(Value::Null) => String::new(),
                Some(other) => other.to_string(),
            };
            if !date.starts_with('-') { person.insert("date".into(), json!(format!("-{date}"))); }
        }
        forwarded.insert(side.into(), Value::Object(person));
    }
    for key in ["hsys", "zodiacal", "relative"] {
        forwarded.insert(key.into(), json!(java_int(java_top(root, key), 0)));
    }
    if let Some(value) = java_top(root, "siderealAyanamsa") {
        forwarded.insert("siderealAyanamsa".into(), value.clone());
    }
    for key in JAVA_CLASSICAL_KEYS {
        if let Some(value) = java_top(root, key) { forwarded.insert((*key).into(), value.clone()); }
    }
    let mut result = xuanyu_ephe::on_reference_python_worker(|| calculate(&Value::Object(forwarded)))?;
    if let Some(output) = result.get_mut("params").and_then(Value::as_object_mut) {
        output.insert("gpsLat".into(), java_top(root, "gpsLat").cloned().unwrap_or(Value::Null));
        output.insert("gpsLon".into(), java_top(root, "gpsLon").cloned().unwrap_or(Value::Null));
    }
    Ok(result)
}

/// Complete chart as decoded by the original workbench after Java serializes its result.
pub(crate) fn java_chart_response(params: &Value) -> Result<Value, String> {
    let mut result = calculate_java(params)?;
    xuanyu_ephe::java_json::chart_result(&mut result);
    for side in ["inner", "outer"] {
        if let Some(chart) = result.get_mut(side) {
            xuanyu_ephe::java_json::chart_result(chart);
        }
    }
    Ok(result)
}
