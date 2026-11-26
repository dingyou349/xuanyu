//! Flat Java `/liureng/gods` request adapter.
//!
//! The calculation stays in the existing `liureng-gods` implementation;
//! this layer translates the reference controller's argument conventions.

use crate::{find_module, kinds::a_java_native::liureng_gods, ContractError, Validated};
use serde_json::{json, Map, Value};

fn as_java_string(value: &Value) -> Option<String> {
    match value {
        Value::Null => None,
        Value::String(value) => Some(value.clone()),
        other => Some(other.to_string()),
    }
}

fn required(input: &Map<String, Value>, key: &str) -> Result<String, String> {
    input.get(key).and_then(as_java_string).ok_or_else(|| format!("miss.{key}"))
}

// ConvertUtility.getValueAsInt: unrecognized values take the field's default.
fn java_int(value: Option<&Value>, default: i32) -> i32 {
    match value {
        None | Some(Value::Null) => default,
        Some(Value::Bool(value)) => i32::from(*value),
        Some(Value::Number(value)) => value.as_i64().map(|v| v as i32)
            .or_else(|| value.as_u64().map(|v| v as i32))
            .or_else(|| value.as_f64().filter(|v| v.is_finite()).map(|v| (v.trunc() as i64) as i32))
            .unwrap_or(default),
        Some(Value::String(value)) => {
            if let Some(hex) = value.strip_prefix("0x").or_else(|| value.strip_prefix("0X")) {
                return u32::from_str_radix(hex, 16).map(|v| v as i32).unwrap_or(default);
            }
            if value.trim() != value { return default; }
            value.parse::<i64>().map(|v| v as i32)
                .or_else(|_| value.parse::<f64>().map(|v| (v.trunc() as i64) as i32))
                .unwrap_or(default)
        }
        _ => default,
    }
}

fn java_bool(value: &Value, default: bool) -> bool {
    let value = match as_java_string(value) {
        Some(value) => value.to_uppercase(),
        None => return default,
    };
    match value.as_str() {
        "N" | "FALSE" | "否" | "关" | "NO" | "0" | "0.0" | "OFF" | "INACTIVE" | "DISABLE" => false,
        "Y" | "TRUE" | "是" | "开" | "YES" | "1" | "1.0" | "ON" | "ACTIVE" | "ENABLE" => true,
        _ => default,
    }
}

/// Return the reference `Result` body; malformed requests return an error.
pub fn calculate(params: &Value) -> Result<Value, String> {
    let input = params.as_object().ok_or("miss.date")?;
    let mut date = required(input, "date")?;
    let time = required(input, "time")?;
    let zone = required(input, "zone")?;
    let lat = required(input, "lat")?;
    let lon = required(input, "lon")?;
    let ad = java_int(input.get("ad"), 1);
    if ad != 1 && !date.starts_with('-') { date.insert(0, '-'); }

    let mut options = Map::new();
    // to_legacy_args normally rounds typed numeric coordinates to minutes.
    // Placing source strings in options preserves the flat Java input exactly.
    options.insert("lat".into(), json!(lat));
    options.insert("lon".into(), json!(lon));
    options.insert("ad".into(), json!(ad));
    let time_alg = java_int(input.get("timeAlg"), 0);
    options.insert("timeAlg".into(), json!(match time_alg { 1 | 2 => 1, 3 => 3, _ => 0 }));
    for key in ["after23NewDay", "lateZiHourUseNextDay"] {
        options.insert(key.into(), json!(java_int(input.get(key), 1) == 1));
    }
    if let Some(yue) = input.get("yue").and_then(as_java_string) {
        options.insert("yue".into(), json!(yue));
    }
    if let Some(value) = input.get("isDiurnal").filter(|value| !value.is_null()) {
        options.insert("isDiurnal".into(), json!(java_bool(value, true)));
    }

    let request = Validated {
        module: find_module("liureng-gods").expect("registered liureng-gods kind"),
        params: json!({"date":date, "time":time, "zone":zone,
            "latitude":0.0, "longitude":0.0, "gender":"male"}),
        options,
    };
    let mut result = liureng_gods::legacy(&request).map_err(|error| match error {
        ContractError::InvalidInput => "Invalid liureng/gods input".to_owned(),
        ContractError::Engine(message) => message,
    })?;

    if matches!(request.options.get("timeAlg").and_then(Value::as_i64), Some(1 | 3)) {
        // BaZi.alignNongliWithTimeAlg recomputes the whole lunar result at
        // clock or mean-solar time, but keeps the true-solar display strings.
        // Use the same Java-ordered date conversion as the birth adapter so
        // historical dates and UTC offsets follow the reference arithmetic.
        let args = astrostudycn::to_legacy_args(&crate::engine_params(&request));
        let mut calendar = horosa_bazi::bazi_calendar::compute_calendar(&args)?;
        let date = args["date"].as_str().ok_or("Invalid birth date")?;
        let time = args["time"].as_str().ok_or("Invalid birth time")?;
        let zone = args["zone"].as_str().ok_or("Invalid birth zone")?;
        let negative = date.starts_with('-') || args["ad"].as_i64().unwrap_or(1) != 1;
        let date = format!("{}{}", if negative && !date.starts_with('-') { "-" } else { "" }, date.replace('/', "-"));
        let clock_jd = astrostudycn::shared_bazi::date_num(&format!("{date} {time}"), zone);
        let offset = calendar["timeOffsetJDN"].as_f64().ok_or("Missing solar offset")?;
        let basis = horosa_bazi::calendar_engine::compute_jdn_date_bff(
            &json!({"jdn": clock_jd + offset, "zone": zone}),
        )?;
        calendar["solarTime"] = basis["date"].clone();
        let mut lunar = astrostudycn::shared_bazi::java_nongli(&args, &json!({"calendar": calendar}))?;
        let original = result.pointer_mut("/liureng/nongli").ok_or("Missing lunar result")?;
        lunar["birth"] = original["birth"].clone();
        lunar["solarTime"] = original["solarTime"].clone();
        *original = lunar;
    }
    Ok(result)
}
