//! `/calc/azimuth` and `/calc/cotrans` from the reference CalcController and
//! `astropy/websrv/webcalc.py`. The coordinate and atmosphere arguments are
//! passed to Swiss unchanged, including zero pressure's altitude-based estimate.

use horosa_ephe::EphemerisSession;
use serde_json::{json, Value};
use std::os::raw::{c_double, c_int};

extern "C" {
    fn swe_azalt(
        jd: c_double,
        conversion: c_int,
        geo: *const c_double,
        pressure: c_double,
        temperature: c_double,
        input: *const c_double,
        output: *mut c_double,
    );
    fn swe_cotrans(input: *const c_double, output: *mut c_double, obliquity: c_double);
}

// Java's CalcController accepts numbers or decimal strings, and rejects a
// missing or non-numeric required argument rather than silently substituting 0.
fn required_number(params: &Value, field: &str) -> Result<f64, String> {
    let number = match params.get(field) {
        Some(Value::Number(value)) => value.as_f64(),
        Some(Value::String(value)) => value.parse::<f64>().ok(),
        _ => None,
    };
    number.filter(|value| value.is_finite())
        .ok_or_else(|| format!("params.error: {field}"))
}

// ConvertUtility.getValueAsInt uses BigDecimal.intValue: fractional digits are
// truncated and large values retain their low 32 bits. Parsing decimal digits
// directly avoids rounding a large string through f64 before that conversion.
fn decimal_integer(text: &str) -> Option<i32> {
    let (negative, text) = match text.as_bytes().first() {
        Some(b'-') => (true, &text[1..]),
        Some(b'+') => (false, &text[1..]),
        _ => (false, text),
    };
    let mut parts = text.split(|ch| ch == 'e' || ch == 'E');
    let mantissa = parts.next()?;
    let exponent = match parts.next() {
        Some(value) => value.parse::<i32>().ok()?,
        None => 0,
    };
    if parts.next().is_some() {
        return None;
    }

    let mut digits = 0_i64;
    let mut whole_digits = 0_i64;
    let mut seen_dot = false;
    for ch in mantissa.bytes() {
        match ch {
            b'0'..=b'9' => {
                digits += 1;
                if !seen_dot {
                    whole_digits += 1;
                }
            }
            b'.' if !seen_dot => seen_dot = true,
            _ => return None,
        }
    }
    if digits == 0 {
        return None;
    }
    // BigDecimal rejects an exponent that makes its scale exceed i32.
    let scale = digits - whole_digits - i64::from(exponent);
    i32::try_from(scale).ok()?;
    let integer_digits = whole_digits + i64::from(exponent);
    if integer_digits <= 0 {
        return Some(0);
    }

    let mut value = 0_u32;
    for (index, ch) in mantissa.bytes().filter(u8::is_ascii_digit).enumerate() {
        if index as i64 >= integer_digits {
            break;
        }
        value = value.wrapping_mul(10).wrapping_add(u32::from(ch - b'0'));
    }
    let zeroes = (integer_digits - digits).max(0);
    if zeroes >= 32 {
        value = 0; // 10^32 is divisible by 2^32.
    } else {
        for _ in 0..zeroes {
            value = value.wrapping_mul(10);
        }
    }
    if negative {
        value = value.wrapping_neg();
    }
    Some(value as i32)
}

fn integer_text(text: &str) -> Option<i32> {
    if let Some(hex) = text.strip_prefix("0x").or_else(|| text.strip_prefix("0X")) {
        let mut result = 0_u32;
        for ch in hex.chars() {
            result = result.wrapping_shl(4) | ch.to_digit(16)?;
        }
        Some(result as i32)
    } else {
        decimal_integer(text)
    }
}

// Optional flags follow the reference Java defaults, including malformed
// values, booleans and decimal strings. Any nonzero azimuth flag reaches
// Swiss as an equatorial conversion; cotrans treats only -1 as ecliptic input.
fn optional_integer(params: &Value, field: &str, default: i32) -> i32 {
    let result = match params.get(field) {
        Some(Value::Bool(value)) => Some(i32::from(*value)),
        Some(Value::String(value)) => integer_text(value),
        Some(Value::Number(value)) => {
            if let Some(value) = value.as_i64() {
                Some(value as i32)
            } else if let Some(value) = value.as_u64() {
                Some(value as i32)
            } else {
                let text = value.to_string();
                if text.contains('.') || text.contains('e') || text.contains('E') {
                    value.as_f64().filter(|value| value.is_finite()).map(|value| {
                        (value.trunc() % 4_294_967_296.0) as i64 as i32
                    })
                } else {
                    decimal_integer(&text)
                }
            }
        }
        _ => None,
    };
    result.unwrap_or(default)
}

fn finite_result(values: &[f64]) -> Result<(), String> {
    if values.iter().all(|value| value.is_finite()) {
        Ok(())
    } else {
        Err("Swiss coordinate calculation returned a non-finite result".into())
    }
}

/// Reference `/calc/azimuth` request and response, in degrees.
/// Azimuth is measured from south toward west, as in Swiss Ephemeris.
pub fn azimuth(params: &Value) -> Result<Value, String> {
    let jd = required_number(params, "jdn")?;
    let geo = [
        required_number(params, "lon")?,
        required_number(params, "lat")?,
        required_number(params, "height")?,
    ];
    let pressure = required_number(params, "press")?;
    let temperature = required_number(params, "temp")?;
    let input = [
        required_number(params, "coordLon")?,
        required_number(params, "coordLat")?,
        0.0,
    ];
    let conversion = optional_integer(params, "coordType", 0);
    // swe_azalt also calls Swiss sidereal-time and nutation routines. Keep the
    // repository-wide Swiss session lock and configured resource path alive.
    let _session = EphemerisSession::new(None)?;
    let mut result = [0.0; 3];
    unsafe {
        swe_azalt(jd, conversion, geo.as_ptr(), pressure, temperature,
                  input.as_ptr(), result.as_mut_ptr());
    }
    finite_result(&result)?;
    Ok(json!({"azimuth": result[0], "altitudeTrue": result[1], "altitudeAppa": result[2]}))
}

/// Reference `/calc/cotrans`: fixed ±23.44° rotation, independent of date.
pub fn cotrans(params: &Value) -> Result<Value, String> {
    let input = [required_number(params, "lon")?, required_number(params, "lat")?, 1.0];
    let obliquity = if optional_integer(params, "type", -1) == -1 { -23.44 } else { 23.44 };
    let mut result = [0.0; 3];
    // swe_cotrans and its three coordinate helpers use only local buffers and
    // constants; unlike swe_azalt, they need neither Swiss state nor ephemeris files.
    unsafe { swe_cotrans(input.as_ptr(), result.as_mut_ptr(), obliquity) };
    finite_result(&result)?;
    Ok(json!({"lon": result[0], "lat": result[1]}))
}

// PySwiss accepts JSON numeric values and Python bools as doubles, but does
// not coerce decimal strings or other JSON types when handed directly to C.
fn python_coordinates(params: &Value, fields: &[&str]) -> Option<Value> {
    let mut values = serde_json::Map::new();
    for field in fields {
        let value = match params.get(*field)? {
            Value::Number(value) => value.as_f64()?,
            Value::Bool(value) => f64::from(u8::from(*value)),
            _ => return None,
        };
        values.insert((*field).to_owned(), Value::Number(serde_json::Number::from_f64(value)?));
    }
    Some(Value::Object(values))
}

fn python_azimuth_type(params: &Value) -> Option<i32> {
    match params.get("coordType")? {
        Value::Bool(value) => Some(i32::from(*value)),
        // PySwiss parses this as a C integer; a JSON float, even 0.0, is not
        // an integer, and an integer outside i32 is rejected, not wrapped.
        Value::Number(value) => i32::try_from(value.as_i64()?).ok(),
        _ => None,
    }
}

/// Raw Python WebCalcSrv azimuth protocol, before Java normalization.
/// Source parameter exceptions are returned as the source's error body.
pub fn azimuth_python(params: &Value) -> Result<Value, String> {
    let Some(conversion) = python_azimuth_type(params) else {
        return Ok(json!({"err": "param error"}));
    };
    let Some(mut normalized) = python_coordinates(params, &[
        "jdn", "lat", "lon", "height", "temp", "press", "coordLat", "coordLon",
    ]) else {
        return Ok(json!({"err": "param error"}));
    };
    normalized["coordType"] = json!(conversion);
    azimuth(&normalized)
}

/// Raw Python WebCalcSrv coordinate conversion, before Java normalization.
pub fn cotrans_python(params: &Value) -> Result<Value, String> {
    // Python compares the supplied value directly with -1 without parsing it.
    // All other present JSON types, including strings and null, choose +23.44°.
    let Some(conversion) = params.get("type") else {
        return Ok(json!({"err": "param error"}));
    };
    let is_ecliptic = conversion.as_f64() == Some(-1.0);
    let Some(mut normalized) = python_coordinates(params, &["lon", "lat"]) else {
        return Ok(json!({"err": "param error"}));
    };
    normalized["type"] = json!(if is_ecliptic { -1 } else { 1 });
    cotrans(&normalized)
}
