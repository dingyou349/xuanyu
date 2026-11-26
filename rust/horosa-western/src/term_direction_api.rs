//! Reference `/predict/td` adapter. Direction, aspects and response shape are
//! independent of the ordinary primary-direction framework and time key.

use crate::astro_primary_direction_original::{term_direction_source, terms_source};
use crate::western_objects::source_truthy;
use horosa_ephe::chart_parameters;
use serde_json::{json, Value};

fn python_float_label(value: f64) -> String {
    let absolute = value.abs();
    if absolute != 0.0 && (absolute < 1e-4 || absolute >= 1e16) {
        // Python float repr uses a signed exponent padded to at least two digits.
        let scientific = format!("{value:e}");
        if let Some((mantissa, exponent)) = scientific.split_once('e') {
            if let Ok(exponent) = exponent.parse::<i32>() {
                return format!("{mantissa}e{}{:02}",
                    if exponent < 0 { '-' } else { '+' }, exponent.unsigned_abs());
            }
        }
    }
    format!("{value:?}")
}

fn aspects(params: &Value) -> Result<Vec<(f64, String)>, String> {
    let defaults = vec![json!(0), json!(60), json!(90), json!(120), json!(180)];
    let selected = params.get("pdaspects").and_then(Value::as_array)
        .filter(|values| !values.is_empty()).unwrap_or(&defaults);
    selected.iter().map(|value| {
        match value {
            Value::Bool(value) => Ok((if *value { 1.0 } else { 0.0 },
                                       if *value { "True" } else { "False" }.to_string())),
            Value::Number(number) => {
                let angle = number.as_f64().filter(|value| value.is_finite())
                    .ok_or("TD aspect must be finite")?;
                let encoded = number.to_string();
                let label = if encoded.contains(['.', 'e', 'E']) {
                    python_float_label(angle)
                } else {
                    encoded
                };
                Ok((angle, label))
            }
            _ => Err("TD aspect must be numeric".to_string()),
        }
    }).collect()
}

fn normalized_variant(value: Option<&Value>) -> i64 {
    let parsed = match value {
        Some(Value::Bool(value)) => Some(i64::from(*value)),
        Some(Value::Number(value)) => value.as_i64().or_else(|| {
            value.as_f64().filter(|n| n.is_finite()).map(|n| n.trunc() as i64)
        }),
        Some(Value::String(value)) => value.trim().parse::<i64>().ok(),
        _ => None,
    }.unwrap_or(0);
    if (0..=4).contains(&parsed) { parsed } else { 0 }
}

fn gps_number(value: &Value) -> Option<f64> {
    match value {
        Value::Bool(value) => Some(if *value { 1.0 } else { 0.0 }),
        Value::Number(value) => value.as_f64(),
        Value::String(value) => value.trim().parse().ok(),
        _ => None,
    }
}

fn validate_input(params: &Value) -> Result<(), String> {
    if !params.is_object() { return Err("TD params must be an object".into()); }
    // Reference validate_geo checks the numeric GPS fields first. It stops
    // that optional check if either value cannot be converted to float.
    for (field, maximum) in [("gpsLat", 90.0), ("gpsLon", 180.0)] {
        if let Some(value) = params.get(field).filter(|value| !value.is_null()) {
            match gps_number(value) {
                Some(value) if !value.is_finite() || value.abs() > maximum =>
                    return Err(format!("invalid_coordinates: {field}")),
                Some(_) => {},
                None => break,
            }
        }
    }
    for field in ["date", "time", "zone", "lat", "lon"] {
        let value = params.get(field).ok_or_else(|| format!("missing {field}"))?;
        if value.is_null() || value.as_str().is_some_and(str::is_empty) {
            return Err(format!("invalid {field}"));
        }
    }
    if params["date"].as_str().is_none() {
        return Err("TD date must be a date string".into());
    }
    chart_parameters::coordinate(params.get("lat"), 0.0, 90.0)?;
    chart_parameters::coordinate(params.get("lon"), 0.0, 180.0)?;
    Ok(())
}

/// Calculate the source term-direction list, returned as `{ "td": [...] }`.
/// Errors never fabricate a chart or an event list.
pub fn calculate(params: &Value) -> Result<Value, String> {
    validate_input(params)?;
    crate::astro_primary_direction_original::validate_aspect_count(params)?;
    let aspects = aspects(params)?;
    let mut q = params.clone();
    chart_parameters::normalize_perchart_ad(&mut q)?;
    chart_parameters::normalize_perchart_zodiacal(&mut q);
    let object = q.as_object_mut().expect("validated object");
    object.remove("options");
    object.remove("latitude");
    object.remove("longitude");
    // The shared natal builder accepts Java BFF numeric coordinates; the
    // source Python handler passes the full precision directly to PerChart.
    for key in ["lat", "lon"] {
        if let Some(Value::Number(number)) = object.get(key) {
            object.insert(key.into(), Value::String(number.to_string()));
        }
    }
    let clockwise = if params.get("clockwise").is_none() { true }
                    else { source_truthy(params.get("clockwise")) };
    q["pdtype"] = json!(if clockwise { 2 } else { 3 });

    // PerChart's source converts invalid variants to Egyptian. Its custom
    // table loader likewise chooses Egyptian for a bad day table and the day
    // table for a bad optional night table; normalize before chart creation.
    let mut variant = normalized_variant(q.get("termsVariant"));
    if variant == 4 {
        if terms_source::request_term_boundaries(4, &q, true).is_err() {
            variant = 0;
        } else if !q["customTermsNight"].is_null() {
            let night = json!({"customTermsDay": q["customTermsNight"]});
            if terms_source::request_term_boundaries(4, &night, true).is_err() {
                q["customTermsNight"] = Value::Null;
            }
        }
    }
    q["termsVariant"] = json!(variant);
    let result = term_direction_source::compute_terms_with_aspects(&q, &aspects)?;
    let rows = result.get("pdlist").and_then(Value::as_array)
        .ok_or("TD calculation did not produce an event list")?;
    Ok(json!({"td": rows}))
}
