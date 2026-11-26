//! Native adapter for Java `BaZiBirthController.birth`.
//!
//! This constructs the natal BaZi directly from the calendar, columns and
//! analysis layers. `/bazi/direct` is a distinct endpoint with luck periods;
//! it is neither called nor used as the source of this response.
use crate::shared_bazi::{java_nongli, ordered_four_columns};
use serde_json::{json, Map, Value};

/// `ConvertUtility.getValueAsInt`: malformed input uses the supplied default,
/// decimal fractions truncate and Java integer conversion preserves low bits.
pub(crate) fn java_int(value: Option<&Value>, default: i32) -> i32 {
    match value {
        None | Some(Value::Null) => default,
        Some(Value::Bool(v)) => i32::from(*v),
        Some(Value::Number(n)) => n
            .as_i64()
            .map(|v| v as i32)
            .or_else(|| n.as_u64().map(|v| v as i32))
            .or_else(|| {
                n.as_f64()
                    .filter(|v| v.is_finite())
                    .map(|v| (v.trunc() as i64) as i32)
            })
            .unwrap_or(default),
        Some(Value::String(s)) => {
            if let Some(hex) = s.strip_prefix("0x").or_else(|| s.strip_prefix("0X")) {
                u32::from_str_radix(hex, 16)
                    .map(|n| n as i32)
                    .unwrap_or(default)
            } else {
                // BigDecimal does not accept surrounding spaces.
                if s.trim() != s {
                    return default;
                }
                s.parse::<i64>()
                    .map(|v| v as i32)
                    .or_else(|_| s.parse::<f64>().map(|v| (v.trunc() as i64) as i32))
                    .unwrap_or(default)
            }
        }
        _ => default,
    }
}

/// `ConvertUtility.getValueAsBool`; the controller chooses a default per field.
pub(crate) fn java_bool(value: Option<&Value>, default: bool) -> bool {
    let raw = match value {
        None | Some(Value::Null) => return default,
        Some(Value::Bool(v)) => return *v,
        Some(Value::String(v)) => v.to_uppercase(),
        Some(v) => v.to_string().to_uppercase(),
    };
    match raw.as_str() {
        "N" | "FALSE" | "否" | "关" | "NO" | "0" | "0.0" | "OFF" | "INACTIVE" | "DISABLE" => {
            false
        }
        "Y" | "TRUE" | "是" | "开" | "YES" | "1" | "1.0" | "ON" | "ACTIVE" | "ENABLE" => true,
        _ => default,
    }
}

pub(crate) fn normalized(params: &Value) -> Result<Value, String> {
    let input = params.as_object().ok_or("miss.date")?;
    for key in ["date", "time", "zone", "lat", "lon"] {
        if !input.contains_key(key) {
            return Err(format!("miss.{key}"));
        }
    }
    let mut args = Map::new();
    for key in [
        "date",
        "time",
        "zone",
        "lat",
        "lon",
        "godKeyPos",
        "minggongMethod",
    ] {
        if let Some(value) = input.get(key) {
            args.insert(key.to_owned(), value.clone());
        }
    }
    let time_alg = java_int(input.get("timeAlg"), 0);
    args.insert(
        "timeAlg".into(),
        json!(match time_alg {
            1 | 2 => 1,
            3 => 3,
            _ => 0,
        }),
    );
    args.insert(
        "phaseType".into(),
        json!(java_int(input.get("phaseType"), 0)),
    );
    args.insert("gender".into(), json!(java_bool(input.get("gender"), true)));
    args.insert(
        "adjustJieqi".into(),
        json!(java_bool(input.get("adjustJieqi"), false)),
    );
    args.insert(
        "after23NewDay".into(),
        json!(java_int(input.get("after23NewDay"), 1) == 1),
    );
    args.insert(
        "lateZiHourUseNextDay".into(),
        json!(java_int(input.get("lateZiHourUseNextDay"), 1) == 1),
    );
    args.insert("ad".into(), json!(java_int(input.get("ad"), 1)));
    args.insert(
        "southMonth".into(),
        json!(
            if input.get("southMonth").and_then(Value::as_str) == Some("chong") {
                "chong"
            } else {
                "none"
            }
        ),
    );
    Ok(Value::Object(args))
}

/// `BaZi.locateBirthJie` operates on a short window made for the *clock*
/// instant before adding the latitude correction. An out-of-window adjusted
/// instant is retried using a window made for the solar/mean instant, exactly
/// as in the Java source. Its error is part of the reference protocol.
pub(crate) fn validate_jieqi_window(calendar: &Value) -> Result<(), String> {
    let adjustment = calendar["adjustJieqiDays"].as_f64().unwrap_or(0.0);
    if adjustment == 0.0 {
        return Ok(());
    }
    let zone = calendar["zoneHours"].as_f64().ok_or("Missing birth zone")?;
    let clock_jd = calendar["jd"].as_f64().ok_or("Missing birth Julian date")?;
    let basis_jd = calendar["basisJd"]
        .as_f64()
        .ok_or("Missing Bazi basis Julian date")?;
    let clock = calendar["clockTime"].as_str().ok_or("Missing clock time")?;
    let basis = calendar["basisTime"].as_str().ok_or("Missing basis time")?;

    let locate = |anchor: &str, anchor_jd: f64| -> Result<(), String> {
        let date = anchor
            .split_whitespace()
            .next()
            .ok_or("Missing birth date")?;
        let mut parts = date.trim_start_matches('-').split('-');
        let mut year: i32 = parts
            .next()
            .ok_or("Missing birth year")?
            .parse()
            .map_err(|_| "Invalid birth year")?;
        let month: u32 = parts
            .next()
            .ok_or("Missing birth month")?
            .parse()
            .map_err(|_| "Invalid birth month")?;
        if date.starts_with('-') {
            year = -year;
        }
        let mut window = horosa_bazi::java_lunar::birth_term_window(year, month, zone, anchor_jd)?;
        for term in &mut window {
            term.jd += adjustment;
        }

        if window.len() < 5 {
            return Err(format!(
                "jieqi window too short: {} for {basis}",
                window.len()
            ));
        }
        let mut index = 0;
        let mut birth_month = &window[2];
        for (i, term) in window.iter().enumerate() {
            if term.jd <= basis_jd {
                birth_month = term;
                index = i;
            } else {
                break;
            }
        }
        if !birth_month.jie {
            if index == 0 {
                return Err(format!("jieqi window misaligned before birth: {basis}"));
            }
            index -= 1;
        }
        if index < 2 || index + 2 >= window.len() {
            return Err(format!(
                "jieqi window too narrow around birth: {basis} (idx={index}, window={}, birthJdn={basis_jd:.5}, j0={:.5}, j1={:.5}, j2={:.5})",
                window.len(), window[0].jd, window[1].jd, window[2].jd,
            ));
        }
        Ok(())
    };

    match locate(clock, clock_jd) {
        Ok(()) => Ok(()),
        Err(error) if basis_jd == clock_jd => Err(error),
        Err(_) => locate(basis, basis_jd),
    }
}

/// Return the Java `Result` body (`bazi` and top-level `gender`).
pub fn legacy(params: &Value) -> Result<Value, String> {
    let mut args = normalized(params)?;
    let calendar = horosa_bazi::bazi_calendar::compute_calendar(&args)?;
    validate_jieqi_window(&calendar)?;
    let basis = calendar["basisJd"]
        .as_f64()
        .ok_or("Missing Bazi basis Julian date")?;
    let previous = calendar["prevJie"]["jd"]
        .as_f64()
        .ok_or("Missing previous Jie Julian date")?;
    args["daysAfterJie"] = json!(basis - previous);

    let columns = horosa_bazi::bazi_columns::compute_four_columns(&calendar, &args)?;
    let enriched = horosa_bazi::bazi_analysis::enrich_four_columns(&columns, &args)?;
    let auxiliary = horosa_bazi::bazi_analysis::compute_column_auxiliary(&enriched)?;
    let four = ordered_four_columns(&json!({"fourColumns": enriched}));
    crate::bazi::validate_time_gan(&json!({"fourColumns": four}))?;
    let nongli = aligned_nongli(&args, &calendar)?;
    let gender = if args["gender"].as_bool().unwrap_or(true) {
        "Male"
    } else {
        "Female"
    };

    Ok(json!({
        "bazi": {
            "timeOffset": calendar["timeOffset"],
            "timeOffsetJDN": calendar["timeOffsetJDN"],
            "nongliMonth": calendar["nongliMonth"],
            "timezi": calendar["timezi"],
            "ad": calendar["ad"],
            "adjustJieqi": calendar["adjustJieqi"],
            "nongli": nongli,
            "season": auxiliary["season"],
            "fourColumns": four,
            "tiaohou": auxiliary["tiaohou"],
            "gong12God": auxiliary["gong12God"],
        },
        "gender": gender,
    }))
}

/// Shared Java BaZi lunar alignment for natal and luck-direction responses.
pub(crate) fn aligned_nongli(args: &Value, calendar: &Value) -> Result<Value, String> {
    // The Java BaZi constructor calculates NongLi from real solar time.
    // For clock/mean-solar algorithms `alignNongliWithTimeAlg` recomputes
    // the lunar fields at the selected basis while preserving the original
    // true-solar display. Latitude-adjusted JieQi and southern month reversal
    // affect BaZi columns only, never NongLi's unadjusted calendar.
    let mut nongli_args = args.clone();
    nongli_args["adjustJieqi"] = json!(false);
    nongli_args["southMonth"] = json!("none");
    let mut nongli_calendar = horosa_bazi::bazi_calendar::compute_calendar(&nongli_args)?;
    let display_solar = calendar["solarTime"].clone();
    if matches!(args["timeAlg"].as_i64(), Some(1 | 3)) {
        // Java computes birthJdn with DateTimeUtility's addition order, then
        // formats that exact JD via JdnHelper; pre-reform formatting may lose
        // a second. The calendar foundation uses a different JD order for
        // positive Julian dates, so derive this display from the original
        // clock plus the selected offset instead of its `basisTime` string.
        let date = args["date"].as_str().ok_or("Invalid birth date")?;
        let time = args["time"].as_str().ok_or("Invalid birth time")?;
        let zone = args["zone"].as_str().ok_or("Invalid birth zone")?;
        let negative = date.starts_with('-') || args["ad"].as_i64().unwrap_or(1) != 1;
        let date = format!(
            "{}{}",
            if negative && !date.starts_with('-') {
                "-"
            } else {
                ""
            },
            date.replace('/', "-")
        );
        let clock_jd = crate::shared_bazi::date_num(&format!("{date} {time}"), zone);
        let offset = calendar["timeOffsetJDN"]
            .as_f64()
            .ok_or("Missing solar offset")?;
        let basis = horosa_bazi::calendar_engine::compute_jdn_date_bff(
            &json!({"jdn": clock_jd + offset, "zone": zone}),
        )?;
        nongli_calendar["solarTime"] = basis["date"].clone();
    }
    let mut nongli = java_nongli(&nongli_args, &json!({"calendar": nongli_calendar}))?;
    nongli["birth"] = display_solar.clone();
    nongli["solarTime"] = display_solar;
    Ok(nongli)
}
