//! Flat reference `/predict/zr` request adapter.
//!
//! The original endpoint starts from the natal Lot of Fortune unless the
//! caller explicitly chooses a sign. Its defaults differ from the historical
//! BFF `zodiacalrelease` kind, which intentionally remains unchanged.
use horosa_ephe::chart_parameters;
use serde_json::{json, Value};

const SIGNS: [&str; 12] = [
    "Aries",
    "Taurus",
    "Gemini",
    "Cancer",
    "Leo",
    "Virgo",
    "Libra",
    "Scorpio",
    "Sagittarius",
    "Capricorn",
    "Aquarius",
    "Pisces",
];
const HUNDRED_TROPICAL_YEARS: f64 = 36524.21904;

fn coordinate_number(value: &Value) -> Option<f64> {
    match value {
        Value::Bool(value) => Some(if *value { 1.0 } else { 0.0 }),
        Value::Number(value) => value.as_f64(),
        Value::String(value) => value.trim().parse().ok(),
        _ => None,
    }
}

fn validate(params: &Value) -> Result<(), String> {
    if !params.is_object() {
        return Err("ZR request must be a JSON object".into());
    }
    // The source's shared guard checks optional numeric GPS coordinates first;
    // an unparseable GPS value stops only that optional GPS pass.
    for (field, limit) in [("gpsLat", 90.0), ("gpsLon", 180.0)] {
        if let Some(value) = params.get(field).filter(|value| !value.is_null()) {
            match coordinate_number(value) {
                Some(number) if !number.is_finite() || number.abs() > limit => {
                    return Err(format!("invalid_coordinates: {field}"));
                }
                Some(_) => {}
                None => break,
            }
        }
    }
    for field in ["date", "time", "zone", "lat", "lon"] {
        let value = params
            .get(field)
            .ok_or_else(|| format!("missing {field}"))?;
        if value.is_null() || value.as_str().is_some_and(str::is_empty) {
            return Err(format!("invalid {field}"));
        }
    }
    if params["date"].as_str().is_none() {
        return Err("ZR date must be a date string".into());
    }
    chart_parameters::coordinate(params.get("lat"), 0.0, 90.0)?;
    chart_parameters::coordinate(params.get("lon"), 0.0, 180.0)?;
    Ok(())
}

fn stop_level(params: &Value) -> Result<usize, String> {
    let Some(value) = params.get("stopLevelIdx") else {
        return Ok(3);
    };
    // Python bool is numeric here; a fractional stop allows every integer
    // level no greater than its value. Out-of-range values select level 3.
    let number = match value {
        Value::Bool(value) => {
            if *value {
                1.0
            } else {
                0.0
            }
        }
        Value::Number(number) => number.as_f64().ok_or("invalid stopLevelIdx")?,
        _ => return Err("stopLevelIdx must be numeric".into()),
    };
    if !number.is_finite() {
        return Err("stopLevelIdx must be finite".into());
    }
    Ok(if (0.0..4.0).contains(&number) {
        number.floor() as usize
    } else {
        3
    })
}


/// Compute the complete source release tree from a flat PerChart request.
pub fn calculate(params: &Value) -> Result<Value, String> {
    validate(params)?;
    let stop = stop_level(params)?;
    // PredictSrv.zr unconditionally disables predictive additions before
    // constructing its natal chart, even for a caller-supplied sign.
    let mut chart_params = params.clone();
    chart_parameters::normalize_perchart_ad(&mut chart_params)?;
    chart_parameters::normalize_perchart_zodiacal(&mut chart_params);
    let chart_object = chart_params.as_object_mut().expect("validated object");
    chart_object.insert("predictive".into(), json!(false));
    // PerChart's original endpoint reads only its flat request. The shared
    // Rust chart builder also understands workbench `options` and Java BFF
    // latitude/longitude aliases, neither of which may override this input.
    chart_object.remove("options");
    chart_object.remove("latitude");
    chart_object.remove("longitude");
    // kinperchart normally quantizes JSON numeric coordinates to Java BFF
    // arcminutes. Passing their round-trip decimal strings preserves the
    // original Python PerChart's exact numeric coordinates, including when a
    // tiny longitude difference changes the natal Fortune sign.
    for key in ["lat", "lon"] {
        if let Some(Value::Number(number)) = chart_object.get(key) {
            let exact = number.to_string();
            chart_object.insert(key.into(), Value::String(exact));
        }
    }
    let chart = kinperchart::PerChart::new(&chart_params)?;
    let jd = chart.jd();
    let start_sign = match params.get("startSign") {
        None | Some(Value::Null) => chart.chart()["chart"]["objects"]
            .as_array()
            .and_then(|objects| objects.iter().find(|object| object["id"] == "Pars Fortuna"))
            .and_then(|fortune| fortune["sign"].as_str())
            .ok_or("ZR natal chart has no Lot of Fortune")?,
        Some(Value::String(sign)) => sign.as_str(),
        _ => return Err("startSign must be a zodiac sign".into()),
    };
    let mut sign = SIGNS
        .iter()
        .position(|value| *value == start_sign)
        .ok_or("unknown startSign")?;
    // Keep fractional-hour UTC offsets exact; the period engine accepts
    // numbers as well as its original +/-HH:MM strings.
    let (zone, _) = chart_parameters::zone(params.get("zone"))?;
    let mut current_jd = jd;
    let mut elapsed = 0.0;
    let mut periods = Vec::new();
    while elapsed < HUNDRED_TROPICAL_YEARS {
        let period = horosa_western::western_time_lords::compute_western_time_lord(
            "zr-level",
            &json!({
                "jd":current_jd, "zone":zone, "sign":SIGNS[sign], "levelIdx":0, "stopLevelIdx":stop,
            }),
        )?;
        let days = period["days"]
            .as_f64()
            .filter(|days| days.is_finite() && *days > 0.0)
            .ok_or("ZR period has invalid duration")?;
        periods.push(period);
        elapsed += days;
        current_jd += days;
        sign = (sign + 1) % SIGNS.len();
    }
    Ok(json!({"zr":periods}))
}

/// Apply the current Java PredictiveController projection before the Python
/// ZR handler. Its null and whitelist behavior differs from the raw endpoint.
pub fn calculate_java(params: &Value) -> Result<Value, String> {
    calculate(&horosa_western::primary_direction_reference_api::java_params(params)?)
}
