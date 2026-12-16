//! Parameter identities are taken from reference perchart.hsys and
//! india_chart_kernel. India uses a distinct house index mapping.
use crate::SiderealMode;
use serde_json::Value;

pub const HOUSE_SYSTEMS: [(&str, u8); 25] = [
    ("Whole Sign", b'W'),
    ("Alcabitus", b'B'),
    ("Regiomontanus", b'R'),
    ("Placidus", b'P'),
    ("Koch", b'K'),
    ("Vehlow Equal", b'V'),
    ("Polich Page", b'T'),
    ("Sripati", b'S'),
    ("Equal_MC_Middle", b'B'),
    ("Porphyrius", b'O'),
    ("Campanus", b'C'),
    ("Equal", b'A'),
    ("Equal MC", b'D'),
    ("Meridian", b'X'),
    ("Azimuthal", b'H'),
    ("Morinus", b'M'),
    ("Carter Poli-Equatorial", b'F'),
    ("Sunshine", b'I'),
    ("Sunshine Alternate", b'i'),
    ("Krusinski-Pisa-Goelzer", b'U'),
    ("Pullen SD", b'L'),
    ("Pullen SR", b'Q'),
    ("APC Houses", b'Y'),
    ("Savard-A", b'J'),
    ("Fortuna_Whole", b'W'),
];

// Indexed by Swiss SIDM number, not by menu order.
pub const AYANAMSA_KEYS: [&str; 47] = [
    "fagan_bradley",
    "lahiri",
    "deluce",
    "raman",
    "ushashashi",
    "krishnamurti",
    "djwhal_khul",
    "yukteshwar",
    "jn_bhasin",
    "babyl_kugler1",
    "babyl_kugler2",
    "babyl_kugler3",
    "babyl_huber",
    "babyl_etpsc",
    "aldebaran_15tau",
    "hipparchos",
    "sassanian",
    "galcent_0sag",
    "j2000",
    "j1900",
    "b1950",
    "suryasiddhanta",
    "suryasiddhanta_msun",
    "aryabhata",
    "aryabhata_msun",
    "ss_revati",
    "ss_citra",
    "true_citra",
    "true_revati",
    "true_pushya",
    "galcent_rgilbrand",
    "galequ_iau1958",
    "galequ_true",
    "galequ_mula",
    "galalign_mardyks",
    "true_mula",
    "galcent_mula_wilhelm",
    "aryabhata_522",
    "babyl_britton",
    "true_sheoran",
    "galcent_cochrane",
    "galequ_fiorenza",
    "valens_moon",
    "lahiri_1940",
    "lahiri_vp285",
    "krishnamurti_vp291",
    "lahiri_icrc",
];

pub fn house_system(value: Option<&Value>) -> usize {
    let value = match value {
        Some(value) => value,
        None => return 0,
    };
    if let Some(index) = value
        .as_i64()
        .or_else(|| value.as_str().and_then(|s| s.parse().ok()))
    {
        return if (0..25).contains(&index) {
            index as usize
        } else {
            0
        };
    }
    let name = value.as_str().unwrap_or("").trim();
    if name == "E" {
        return 11;
    }
    if let Some(index) = HOUSE_SYSTEMS.iter().position(|(label, code)| {
        label.eq_ignore_ascii_case(name) || (name.len() == 1 && name.as_bytes()[0] == *code)
    }) {
        return index;
    }
    match name.to_lowercase().as_str() {
        "whole_sign" | "whole sign / rashi" => 0,
        "alcabitius" => 1,
        "porphyry" | "porphyrius" => 9,
        "equal_lagna" | "equal 2" => 11,
        _ => 0,
    }
}

pub fn ayanamsa(params: &Value) -> (String, SiderealMode) {
    let key = params
        .get("siderealAyanamsa")
        .filter(|v| v.as_str() != Some(""))
        .or_else(|| params.get("ayanamsa"))
        .and_then(Value::as_str)
        .unwrap_or("lahiri")
        .trim()
        .to_lowercase();
    let key = match key.as_str() {
        "chitrapaksha" => "lahiri",
        "kp" => "krishnamurti",
        "krishnamurti-vp291" | "senthilathiban" => "krishnamurti_vp291",
        "truecitra" | "true-citra" | "true_chitra" => "true_citra",
        "truerevati" | "true-revati" => "true_revati",
        "fagan" | "fagan-bradley" => "fagan_bradley",
        "icrc" | "lahiri-icrc" => "lahiri_icrc",
        "pushya" | "pushya_paksha" => "true_pushya",
        "chandrahari" | "chandra_hari" => "true_mula",
        "sheoran" => "true_sheoran",
        "bhasin" => "jn_bhasin",
        "wilhelm" | "galactic" => "galcent_mula_wilhelm",
        "galactic_center" => "galcent_0sag",
        other => other,
    };
    if key == "user" {
        if let (Some(t0), Some(degrees)) = (
            number(params.get("userAyanT0")),
            number(params.get("userAyanDeg")),
        ) {
            return (
                "user".to_string(),
                SiderealMode {
                    mode: 255,
                    t0,
                    ayan_t0: degrees,
                },
            );
        }
    }
    let mode = AYANAMSA_KEYS
        .iter()
        .position(|item| *item == key)
        .unwrap_or(1);
    (
        AYANAMSA_KEYS[mode].to_string(),
        SiderealMode {
            mode: mode as i32,
            t0: 0.0,
            ayan_t0: 0.0,
        },
    )
}

pub fn is_sidereal(params: &Value) -> bool {
    matches!(params.get("zodiacal"), Some(Value::Number(n)) if n.as_i64() == Some(1))
        || params
            .get("zodiacal")
            .and_then(Value::as_str)
            .is_some_and(|s| s.eq_ignore_ascii_case("sidereal") || s == "1")
}

/// Normalize the *flat Python PerChart* `ad` argument before using a native
/// chart builder. The workbench's more permissive `chart_time` is unchanged.
/// Python calls `int(ad)` whenever the key exists, and only compares it to 1.
pub fn normalize_perchart_ad(params: &mut Value) -> Result<(), String> {
    let object = params.as_object_mut().ok_or("Chart params must be an object")?;
    let Some(value) = object.get("ad") else { return Ok(()); };
    let is_one = match value {
        Value::Bool(value) => *value,
        Value::Number(value) => value.as_f64()
            .map(|n| n.is_finite() && n.trunc() == 1.0).unwrap_or(false),
        Value::String(value) => {
            let raw = value.trim();
            let (negative, digits) = match raw.as_bytes().first() {
                Some(b'-') => (true, &raw[1..]),
                Some(b'+') => (false, &raw[1..]),
                _ => (false, raw),
            };
            let bytes = digits.as_bytes();
            let valid = !bytes.is_empty() && bytes.iter().enumerate().all(|(index, byte)| {
                byte.is_ascii_digit() || (*byte == b'_' && index > 0 && index + 1 < bytes.len()
                    && bytes[index - 1].is_ascii_digit() && bytes[index + 1].is_ascii_digit())
            });
            if !valid {
                let repr = value.replace('\\', "\\\\").replace('\'', "\\'")
                    .replace('\n', "\\n").replace('\r', "\\r").replace('\t', "\\t");
                return Err(format!("invalid literal for int() with base 10: '{repr}'"));
            }
            let integer: String = digits.chars().filter(|c| *c != '_').collect();
            !negative && integer.trim_start_matches('0') == "1"
        }
        Value::Null => return Err("int() argument must be a string, a bytes-like object or a real number, not 'NoneType'".into()),
        Value::Array(_) => return Err("int() argument must be a string, a bytes-like object or a real number, not 'list'".into()),
        Value::Object(_) => return Err("int() argument must be a string, a bytes-like object or a real number, not 'dict'".into()),
    };
    object.insert("ad".into(), Value::from(if is_one { 1 } else { 0 }));
    Ok(())
}

/// PerChart accepts only numeric 1 (including Python true and 1.0) or the
/// exact string "Sidereal". Translate to native numeric modes without
/// changing aliases accepted by existing workbench calls.
pub fn normalize_perchart_zodiacal(params: &mut Value) {
    let Some(object) = params.as_object_mut() else { return; };
    let Some(value) = object.get("zodiacal") else { return; };
    let sidereal = match value {
        Value::Bool(value) => *value,
        Value::Number(value) => value.as_f64() == Some(1.0),
        Value::String(value) => value == "Sidereal",
        _ => false,
    };
    object.insert("zodiacal".into(), Value::from(if sidereal { 1 } else { 0 }));
}

pub fn number(value: Option<&Value>) -> Option<f64> {
    value
        .and_then(|v| {
            v.as_f64()
                .or_else(|| v.as_str().and_then(|s| s.parse().ok()))
        })
        .filter(|value| value.is_finite())
}

pub fn enabled(value: Option<&Value>) -> bool {
    value.is_some_and(|v| {
        v.as_bool() == Some(true) || v.as_i64() == Some(1) || v.as_str() == Some("1")
    })
}

/// Forms put technique settings inside options. Direct/native requests can
/// supply the same keys at the top level; explicit canonical values win.
pub fn flatten_options(params: &Value) -> Result<Value, String> {
    let object = params.as_object().ok_or("Chart params must be an object")?;
    let mut normalized = object
        .get("options")
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default();
    for (key, value) in object {
        normalized.insert(key.clone(), value.clone());
    }
    let parsed=Value::Object(normalized);
    validate_custom_ayanamsa(&parsed)?;
    Ok(parsed)
}


fn validate_custom_ayanamsa(params: &Value) -> Result<(), String> {
    if !is_sidereal(params) {
        return Ok(());
    }
    let key = params.get("siderealAyanamsa").or_else(|| params.get("ayanamsa"))
        .and_then(Value::as_str).unwrap_or("").trim();
    if !key.eq_ignore_ascii_case("user") {
        return Ok(());
    }
    let jd = number(params.get("userAyanT0"))
        .ok_or("自定义岁差 SIDM_USER 需要有限参考历元 JD，不允许回落 Lahiri")?;
    let angle = number(params.get("userAyanDeg"))
        .ok_or("自定义岁差 SIDM_USER 需要有限基准岁差角，不允许回落 Lahiri")?;
    if jd <= 0.0 || !angle.is_finite() {
        return Err("自定义岁差参考历元 JD 必须为正数且基准角度必须有效".into());
    }
    Ok(())
}

#[cfg(test)]
mod custom_ayanamsa_source_parity_tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn sidm_user_requires_explicit_reference_jd_and_angle_in_all_native_calls() {
        let base = json!({"zodiacal":1,"siderealAyanamsa":"user"});
        assert!(flatten_options(&base).unwrap_err().contains("参考历元"));
        assert!(flatten_options(&json!({
          "zodiacal":1,"siderealAyanamsa":"user",
          "options":{"userAyanT0":2451545.0}
        })).unwrap_err().contains("基准岁差角"));
        let input = json!({"zodiacal":1,"options":{
          "siderealAyanamsa":"user","userAyanT0":"2451545.0","userAyanDeg":"24.5"
        }});
        let normalized = flatten_options(&input).unwrap();
        let (key,mode) = ayanamsa(&normalized);
        assert_eq!(key, "user");
        assert_eq!(mode.mode,255);
        assert!((mode.t0-2451545.0).abs()<1e-9);
        assert!((mode.ayan_t0-24.5).abs()<1e-9);
        assert!(flatten_options(&json!({"zodiacal":0,
          "siderealAyanamsa":"user"})).is_ok());
        assert!(flatten_options(&json!({"zodiacal":1,
          "siderealAyanamsa":"lahiri"})).is_ok());
        assert!(flatten_options(&json!({"zodiacal":1,
          "siderealAyanamsa":"user","userAyanT0":0,"userAyanDeg":0})).is_err());
    }
}
pub fn coordinate(value: Option<&Value>, default: f64, maximum: f64) -> Result<f64, String> {
    let value = match value {
        Some(value) => value,
        None => return Ok(default),
    };
    let cardinal_string = value
        .as_str()
        .is_some_and(|s| s.to_lowercase().contains(['n', 's', 'e', 'w']));
    if !cardinal_string {
        if let Some(number) = number(Some(value)) {
            return if number.abs() <= maximum {
                Ok(number)
            } else {
                Err("Coordinate out of range".into())
            };
        }
    }
    let text = value
        .as_str()
        .ok_or("Coordinate must be a number or DMS string")?
        .trim()
        .to_lowercase();
    let marker = text
        .find(['n', 's', 'e', 'w'])
        .ok_or("Invalid coordinate")?;
    let direction = text.as_bytes()[marker];
    let degrees: f64 = text[..marker]
        .parse()
        .map_err(|_| "Invalid coordinate degrees")?;
    let rest: Vec<_> = text[marker + 1..].split(':').collect();
    if rest.len() > 2 {
        return Err("Invalid coordinate components".into());
    }
    let minutes: f64 = rest[0].parse().map_err(|_| "Invalid coordinate minutes")?;
    let seconds: f64 = rest
        .get(1)
        .map_or(Ok(0.0), |s| s.parse())
        .map_err(|_| "Invalid coordinate seconds")?;
    if !degrees.is_finite()
        || degrees < 0.0
        || !minutes.is_finite()
        || !(0.0..60.0).contains(&minutes)
        || !seconds.is_finite()
        || !(0.0..60.0).contains(&seconds)
    {
        return Err("Invalid DMS coordinate".into());
    }
    let sign = if direction == b's' || direction == b'w' {
        -1.0
    } else {
        1.0
    };
    let result = sign * (degrees + minutes / 60.0 + seconds / 3600.0);
    if result.abs() > maximum {
        return Err("Coordinate out of range".into());
    }
    Ok(result)
}

pub fn zone(value: Option<&Value>) -> Result<(f64, String), String> {
    let value = match value {
        Some(value) => value,
        None => return Ok((8.0, "+08:00".into())),
    };
    if let Some(offset) = number(Some(value)) {
        if offset.abs() >= 24.0 {
            return Err("UTC offset out of range".into());
        }
        let absolute_minutes = (offset.abs() * 60.0).round() as u32;
        return Ok((
            offset,
            format!(
                "{}{:02}:{:02}",
                if offset < 0.0 { '-' } else { '+' },
                absolute_minutes / 60,
                absolute_minutes % 60
            ),
        ));
    }
    let text = value.as_str().ok_or("Invalid UTC offset")?.trim();
    let sign = if text.starts_with('-') { -1.0 } else { 1.0 };
    let parts: Vec<_> = text.trim_start_matches(['+', '-']).split(':').collect();
    if parts.len() != 2 {
        return Err("Invalid UTC offset".into());
    }
    let hours: u32 = parts[0].parse().map_err(|_| "Invalid UTC offset hours")?;
    let minutes: u32 = parts[1].parse().map_err(|_| "Invalid UTC offset minutes")?;
    if hours >= 24 || minutes >= 60 {
        return Err("UTC offset out of range".into());
    }
    Ok((
        sign * (hours as f64 + minutes as f64 / 60.0),
        text.to_string(),
    ))
}

pub struct ChartTime {
    pub year: i32,
    pub jd: f64,
    pub jdn: i64,
    pub hour_value: f64,
    pub zone_offset: f64,
    pub zone_text: String,
    pub date_text: String,
    pub time_text: String,
}

pub fn chart_time(params: &Value) -> Result<ChartTime, String> {
    let source_calendar = params.get("_sourcePerChartCalendar").and_then(Value::as_bool) == Some(true);
    let date = params
        .get("date")
        .and_then(Value::as_str)
        .unwrap_or("2000/01/01");
    let time = params
        .get("time")
        .and_then(Value::as_str)
        .unwrap_or("12:00:00");
    let normalized_date = date.trim().replace('-', "/");
    let negative = date.trim().starts_with('-');
    let parts: Vec<_> = normalized_date.trim_start_matches('/').split('/').collect();
    if parts.len() != 3 {
        return Err("Invalid date; expected YYYY/MM/DD".into());
    }
    let mut year: i32 = parts[0].parse().map_err(|_| "Invalid year")?;
    let month: u32 = parts[1].parse().map_err(|_| "Invalid month")?;
    let day: u32 = parts[2].parse().map_err(|_| "Invalid day")?;
    let ad = params.get("ad").and_then(|v| {
        v.as_i64()
            .or_else(|| v.as_str().and_then(|s| s.parse().ok()))
    });
    if negative || ad.is_some_and(|ad| ad != 1) {
        year = -year.abs();
    }
    if !source_calendar && !crate::civil_calendar::ymd_valid(year, month, day) {
        return Err("Invalid civil calendar date (no year zero or 1582-10-05..14)".into());
    }
    // Reference flatlib accepts historical BCE numbering: -1 is 1 BCE,
    // mapped to astronomical year 0 only for the Swiss julday call.
    let astronomical_year = if year < 0 { year + 1 } else { year };
    let gregorian = (year, month, day) >= (1582, 10, 15);
    let leap = astronomical_year.rem_euclid(4) == 0
        && (!gregorian
            || astronomical_year.rem_euclid(100) != 0
            || astronomical_year.rem_euclid(400) == 0);
    let days = match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            if leap {
                29
            } else {
                28
            }
        }
        _ => return Err("Invalid month".into()),
    };
    if day == 0 || day > days {
        return Err("Invalid calendar date".into());
    }
    let clock: Vec<_> = time.split(':').collect();
    if !(2..=3).contains(&clock.len()) {
        return Err("Invalid time".into());
    }
    let hour: u32 = clock[0].parse().map_err(|_| "Invalid hour")?;
    let minute: u32 = clock[1].parse().map_err(|_| "Invalid minute")?;
    let second: f64 = clock
        .get(2)
        .map_or(Ok(0.0), |s| s.parse())
        .map_err(|_| "Invalid second")?;
    if hour >= 24 || minute >= 60 || !second.is_finite() || !(0.0..60.0).contains(&second) {
        return Err("Invalid clock time".into());
    }
    let (zone_offset, zone_text) = zone(params.get("zone"))?;
    let hour_value = hour as f64 + minute as f64 / 60.0 + second / 3600.0;
    let jdn =
        crate::julian_day(astronomical_year, month, day, 12.0, gregorian).round() as i64;
    // Preserve reference Datetime's evaluation order: reassociation changes
    // a JD by one binary ULP and produces visible horizon-coordinate drift.
    let jd = jdn as f64 + hour_value / 24.0 - zone_offset / 24.0 - 0.5;
    let date_text = format!(
        "{}{:04}/{:02}/{:02}",
        if year < 0 { "-" } else { "" },
        year.abs(),
        month,
        day
    );
    Ok(ChartTime {
        year,
        jd,
        jdn,
        hour_value,
        zone_offset,
        zone_text,
        date_text,
        time_text: time.to_string(),
    })
}
