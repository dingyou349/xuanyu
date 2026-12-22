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
    args.insert(
        "guaScheme".into(),
        json!(
            if input.get("guaScheme").and_then(Value::as_str) == Some("fangwei") {
                "fangwei"
            } else {
                "najia"
            }
        ),
    );
    args.insert(
        "jieqiFrame".into(),
        json!(
            if input.get("jieqiFrame").and_then(Value::as_str) == Some("absolute") {
                "absolute"
            } else {
                "apparent"
            }
        ),
    );
    Ok(Value::Object(args))
}

/// v3.16.1 `BaZi.java` + `BaZi.locateBirthJie`: when `adjustJieqi` shifts solar
/// terms by `adjustment` days (up to ±63d), re-center the unadjusted solar-term
/// window at `clock_jd - adjustment` before applying `+ adjustment`, so the
/// shifted window always brackets `clock_jd`.
pub(crate) fn validate_jieqi_window(calendar: &Value) -> Result<(), String> {
    let adjustment = calendar["adjustJieqiDays"].as_f64().unwrap_or(0.0);
    if adjustment == 0.0 {
        return Ok(());
    }
    let zone = calendar["zoneHours"].as_f64().ok_or("Missing birth zone")?;
    let jieqi_by_clock = calendar.get("jieqiFrame").and_then(Value::as_str) == Some("absolute");
    let ref_jd = if jieqi_by_clock {
        calendar["jd"].as_f64()
    } else {
        calendar["basisJd"].as_f64().or_else(|| calendar["jd"].as_f64())
    }
    .ok_or("Missing birth Julian date")?;
    let clock = calendar["clockTime"].as_str().ok_or("Missing clock time")?;

    let window_jd = ref_jd - adjustment;
    let shifted = xuanyu_bazi::calendar_engine::compute_jdn_date_bff(
        &json!({"jdn": window_jd, "zone": zone}),
    )?;
    let shifted_stamp = shifted["date"].as_str().ok_or("Missing shifted birth date")?;
    let date = shifted_stamp
        .split_whitespace()
        .next()
        .ok_or("Missing shifted birth date")?;
    let mut parts = date.trim_start_matches('-').split('-');
    let mut year: i32 = parts
        .next()
        .ok_or("Missing shifted birth year")?
        .parse()
        .map_err(|_| "Invalid shifted birth year")?;
    let month: u32 = parts
        .next()
        .ok_or("Missing shifted birth month")?
        .parse()
        .map_err(|_| "Invalid shifted birth month")?;
    if date.starts_with('-') {
        year = -year;
    }
    let mut window = xuanyu_bazi::java_lunar::birth_term_window(year, month, zone, window_jd)?;
    for term in &mut window {
        term.jd += adjustment;
    }

    if window.len() < 5 {
        return Err(format!(
            "jieqi window too short: {} for {clock}",
            window.len()
        ));
    }
    let mut index = 0;
    let mut birth_month = &window[2];
    for (i, term) in window.iter().enumerate() {
        if term.jd <= ref_jd {
            birth_month = term;
            index = i;
        } else {
            break;
        }
    }
    if !birth_month.jie {
        if index == 0 {
            return Err(format!("jieqi window misaligned before birth: {clock}"));
        }
        index -= 1;
    }
    if index < 2 || index + 2 >= window.len() {
        return Err(format!(
            "jieqi window too narrow around birth: {clock} (idx={index}, window={}, birthJdn={ref_jd:.5}, j0={:.5}, j1={:.5}, j2={:.5})",
            window.len(), window[0].jd, window[1].jd, window[2].jd,
        ));
    }
    Ok(())
}

/// Return the Java `Result` body (`bazi` and top-level `gender`).
pub fn legacy(params: &Value) -> Result<Value, String> {
    let mut args = normalized(params)?;
    let calendar = xuanyu_bazi::bazi_calendar::compute_calendar(&args)?;
    validate_jieqi_window(&calendar)?;
    let ref_jd = if args.get("jieqiFrame").and_then(Value::as_str) == Some("absolute") {
        calendar["jd"].as_f64()
    } else {
        calendar["basisJd"].as_f64().or_else(|| calendar["jd"].as_f64())
    }
    .ok_or("Missing Bazi reference Julian date")?;
    let previous = calendar["prevJie"]["jd"]
        .as_f64()
        .ok_or("Missing previous Jie Julian date")?;
    args["daysAfterJie"] = json!(ref_jd - previous);

    let columns = xuanyu_bazi::bazi_columns::compute_four_columns(&calendar, &args)?;
    let enriched = xuanyu_bazi::bazi_analysis::enrich_four_columns(&columns, &args)?;
    let auxiliary = xuanyu_bazi::bazi_analysis::compute_column_auxiliary(&enriched)?;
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
    let mut nongli_calendar = xuanyu_bazi::bazi_calendar::compute_calendar(&nongli_args)?;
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
        let basis = xuanyu_bazi::calendar_engine::compute_jdn_date_bff(
            &json!({"jdn": clock_jd + offset, "zone": zone}),
        )?;
        nongli_calendar["solarTime"] = basis["date"].clone();
    }
    let mut nongli = java_nongli(&nongli_args, &json!({"calendar": nongli_calendar}))?;
    nongli["birth"] = display_solar.clone();
    nongli["solarTime"] = display_solar;
    let shift = calendar["adjustJieqiDays"].as_f64().unwrap_or(0.0);
    if shift != 0.0 {
        align_nongli_jieqi_with_shift(&mut nongli, args, calendar, shift)?;
    }
    Ok(nongli)
}

/// v3.17.0 `BaZi.alignNongliJieqiWithShift`: 节气按纬度调整时，同步按平移后的节气重取农历节气字段
/// （yearJieqi / monthGanZi / jieqiYearNaying* / chef / jiedelta / jieord / 当日交气 / 当日 0 点当令）。
fn align_nongli_jieqi_with_shift(
    nongli: &mut Value,
    args: &Value,
    calendar: &Value,
    shift: f64,
) -> Result<(), String> {
    let zone = args["zone"].as_str().ok_or("Invalid birth zone")?;
    let jieqi_by_clock = args.get("jieqiFrame").and_then(Value::as_str) == Some("absolute");
    let ref_jdn = if jieqi_by_clock {
        calendar["jd"].as_f64()
    } else {
        calendar["basisJd"].as_f64().or_else(|| calendar["jd"].as_f64())
    }
    .ok_or("Missing Bazi reference Julian date")?;
    let format_jdn = |jdn: f64| -> Result<String, String> {
        let converted = xuanyu_bazi::calendar_engine::compute_jdn_date_bff(
            &json!({"jdn": jdn, "zone": zone}),
        )?;
        converted["date"]
            .as_str()
            .map(str::to_owned)
            .ok_or_else(|| "Missing shifted date".into())
    };
    let nongli_at = |jdn: f64| -> Result<Value, String> {
        let stamp = format_jdn(jdn)?;
        let (d, t) = stamp.split_once(' ').ok_or("Invalid shifted timestamp")?;
        let mut probe = args.clone();
        probe["date"] = json!(d);
        probe["time"] = json!(t);
        probe["ad"] = json!(if d.starts_with('-') { -1 } else { 1 });
        probe["timeAlg"] = json!(1);
        probe["adjustJieqi"] = json!(false);
        probe["southMonth"] = json!("none");
        probe["jieqiFrame"] = json!("apparent");
        let probe_cal = xuanyu_bazi::bazi_calendar::compute_calendar(&probe)?;
        java_nongli(&probe, &json!({"calendar": probe_cal}))
    };
    let m = nongli_at(ref_jdn - shift)?;
    for k in [
        "yearJieqi",
        "monthGanZi",
        "jieqiYearNaying",
        "jieqiYearNayingElement",
        "chef",
        "jiedelta",
        "jieord",
    ] {
        nongli[k] = m[k].clone();
    }
    let ref_stamp = format_jdn(ref_jdn)?;
    let ref_date = ref_stamp.split(' ').next().unwrap_or_default();
    let day_start = crate::shared_bazi::date_num(&format!("{ref_date} 00:00:00"), zone);
    let win_start = day_start - shift;
    let win_end = win_start + 1.0;
    let first = nongli_at(win_start)?;
    let second = nongli_at(win_start + 1.0)?;
    nongli["jieqi"] = Value::Null;
    nongli["jieqiTime"] = Value::Null;
    nongli["jieqiJdn"] = Value::Null;
    for day in [&first, &second] {
        let jdn = day["jieqiJdn"].as_f64().unwrap_or(0.0);
        if !day["jieqi"].is_null() && jdn != 0.0 && jdn >= win_start && jdn < win_end {
            nongli["jieqi"] = day["jieqi"].clone();
            nongli["jieqiJdn"] = json!(jdn + shift);
            nongli["jieqiTime"] = json!(format_jdn(jdn + shift)?);
            break;
        }
    }
    let first_jdn = first["jieqiJdn"].as_f64().unwrap_or(0.0);
    if !first["jieqi"].is_null() && first_jdn != 0.0 && first_jdn <= win_start {
        nongli["jieqiAtDayStart"] = first["jieqi"].clone();
        nongli["jieqiAtDayStartTime"] = json!(format_jdn(first_jdn + shift)?);
    } else {
        nongli["jieqiAtDayStart"] = first["jieqiAtDayStart"].clone();
        nongli["jieqiAtDayStartTime"] = match first["jieqiAtDayStartTime"].as_str() {
            Some(t) if !t.is_empty() => {
                let t_jdn = crate::shared_bazi::date_num(t, zone);
                json!(format_jdn(t_jdn + shift)?)
            }
            _ => Value::Null,
        };
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn adjusted(date: &str, time: &str, zone: &str, lon: &str, lat: &str) -> Value {
        legacy(&json!({
            "ad": 1,
            "date": date,
            "time": time,
            "zone": zone,
            "lon": lon,
            "lat": lat,
            "timeAlg": 1,
            "adjustJieqi": true,
            "after23NewDay": 1,
            "lateZiHourUseNextDay": 1,
            "gender": 1,
        }))
        .unwrap_or_else(|e| panic!("adjusted failed for {date} {time} {lat}: {e}"))
    }

    /// Upstream `BaZiLichunWindowTest.java::latitudeAdjustedLichunYear`.
    #[test]
    fn test_bazi_lichun_window_latitude_adjusted_year() {
        assert_eq!(
            adjusted("2026-03-01", "12:00:00", "+01:00", "10e00", "50n00")["bazi"]["fourColumns"]["year"]["ganzi"],
            "乙巳"
        );
        assert_eq!(
            adjusted("2026-03-15", "12:00:00", "+01:00", "10e00", "50n00")["bazi"]["fourColumns"]["year"]["ganzi"],
            "丙午"
        );
        assert_eq!(
            adjusted("2026-11-20", "12:00:00", "-03:00", "50w00", "66s00")["bazi"]["fourColumns"]["year"]["ganzi"],
            "丙午"
        );
        assert_eq!(
            adjusted("2026-12-25", "12:00:00", "-03:00", "50w00", "66s00")["bazi"]["fourColumns"]["year"]["ganzi"],
            "丁未"
        );
        assert_eq!(
            adjusted("2026-01-10", "12:00:00", "-03:00", "50w00", "66s00")["bazi"]["fourColumns"]["year"]["ganzi"],
            "丙午"
        );
        assert_eq!(
            adjusted("1100-11-10", "12:00:00", "-03:00", "50w00", "66s00")["bazi"]["fourColumns"]["year"]["ganzi"],
            "庚辰"
        );
        assert_eq!(
            adjusted("1100-12-10", "12:00:00", "-03:00", "50w00", "66s00")["bazi"]["fourColumns"]["year"]["ganzi"],
            "辛巳"
        );
        for mo in 1..=12 {
            let d = format!("2026-{mo:02}-15");
            assert!(
                adjusted(&d, "12:00:00", "+01:00", "10e00", "60n00")["bazi"]["fourColumns"]["month"]["ganzi"]
                    .as_str()
                    .is_some_and(|s| s.chars().count() == 2),
                "60n00 {d}"
            );
            assert!(
                adjusted(&d, "12:00:00", "-03:00", "50w00", "60s00")["bazi"]["fourColumns"]["month"]["ganzi"]
                    .as_str()
                    .is_some_and(|s| s.chars().count() == 2),
                "60s00 {d}"
            );
        }
    }

    /// Upstream `BaZiLichunWindowTest.java::farBcLichunDriftsPastFebruary`.
    #[test]
    fn test_bazi_lichun_window_far_bc_drifts_past_february() {
        let cases = [
            ("-5000-03-05", "庚子己丑"),
            ("-5000-03-20", "辛丑庚寅"),
            ("-5000-01-10", "庚子丁亥"),
            ("-8000-03-25", "庚子己丑"),
            ("-8000-06-10", "辛丑壬辰"),
            ("-12000-04-20", "庚申己丑"),
            ("-12000-05-20", "辛酉庚寅"),
            ("-12000-01-15", "庚申丙戌"),
        ];
        for (date, expected) in cases {
            let res = legacy(&json!({
                "ad": -1,
                "date": date,
                "time": "12:00:00",
                "zone": "+08:00",
                "lon": "116e24",
                "lat": "39n54",
                "timeAlg": 1,
                "after23NewDay": 1,
                "lateZiHourUseNextDay": 1,
                "gender": 1,
            }))
            .unwrap_or_else(|e| panic!("far BC failed for {date}: {e}"));
            let fc = &res["bazi"]["fourColumns"];
            let ym = format!(
                "{}{}",
                fc["year"]["ganzi"].as_str().unwrap(),
                fc["month"]["ganzi"].as_str().unwrap()
            );
            assert_eq!(ym, expected, "BaZi {date}");
            let nl = &res["bazi"]["nongli"];
            let nl_ym = format!(
                "{}{}",
                nl["yearJieqi"].as_str().unwrap(),
                nl["monthGanZi"].as_str().unwrap()
            );
            assert_eq!(nl_ym, expected, "NongLi {date}");
        }
    }
}
