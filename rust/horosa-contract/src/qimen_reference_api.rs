//! Flat Python `/qimen/pan` request adapter. Return the inner `Result`; the
//! transport wraps failures with the source's `ResultCode: -1` envelope.
use serde_json::{json, Value};
use crate::kin_python::integer_or as int_or;

const SOURCE_ERROR: &str = "qimen calculation failed";

fn clean_string<'a>(value: Option<&'a Value>, default: &'a str) -> &'a str {
    match value
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        Some(text) => text,
        None => default,
    }
}

/// Adapt the *flat* webqimensrv request independently of desktop chart inputs.
/// Only year/month/day/hour/minute and the documented source controls affect
/// the calculation; `date`, `time`, location and nested options are not used.
pub fn calculate(params: &Value) -> Result<Value, String> {
    let error = || SOURCE_ERROR.to_owned();
    let year = int_or(params.get("year"), 0);
    let month = int_or(params.get("month"), 1);
    let day = int_or(params.get("day"), 1);
    let hour = int_or(params.get("hour"), 0);
    let minute = int_or(params.get("minute"), 0);
    let y = i32::try_from(year).map_err(|_| error())?;
    let m = u32::try_from(month).map_err(|_| error())?;
    let d = u32::try_from(day).map_err(|_| error())?;
    if !horosa_ephe::civil_calendar::ymd_valid(y, m, d)
        || !(0..=23).contains(&hour)
        || !(0..=59).contains(&minute)
    {
        return Err(error());
    }

    let method = clean_string(params.get("qijuMethod"), "");
    let option = match method {
        "chaibu" => 1,
        "zhirun" => 2,
        "maoshan" => 3,
        "wurun" => 4,
        _ => int_or(params.get("option"), 2),
    };
    // `config._select_ju` has no default: unknown option makes the entire
    // source request fail, even when year/golden is the selected mode.
    let method = match option {
        1 => "chaibu",
        2 => "zhirun",
        3 => "maoshan",
        4 => "wurun",
        _ => return Err(error()),
    };
    let mode = match clean_string(params.get("qimenMode"), "hour") {
        "year" => "year",
        "minute" => "minute",
        "golden" => "golden",
        "overall" => "overall",
        _ => "hour",
    };
    let school = match clean_string(params.get("school"), "") {
        "飞盘" | "飛盤" => "飞盘",
        _ => "转盘",
    };
    let after23 = int_or(params.get("after23NewDay"), 1) != 0;
    let late_zi = int_or(params.get("lateZiHourUseNextDay"), 1) != 0;
    let date = format!(
        "{}{:04}-{m:02}-{d:02}",
        if y < 0 { "-" } else { "" },
        y.unsigned_abs()
    );
    let time = format!("{hour:02}:{minute:02}:00");
    let input = json!({
        "date": date,
        "time": time,
        // The Python engine calculates on the supplied wall clock, not a
        // true-solar conversion and not on a user's timezone or coordinates.
        "zone": "+08:00",
        "timeAlg": 1,
        // An inner calendar requires coordinates even for direct wall-clock
        // mode. These neutral values affect neither clock nor output; caller
        // location is intentionally ignored by the source endpoint.
        "lon": 120,
        "lat": 0,
        "qimenMode": mode,
        "qijuMethod": method,
        "school": school,
        "after23NewDay": if after23 { 1 } else { 0 },
        "lateZiHourUseNextDay": if late_zi { 1 } else { 0 },
    });
    let mut result = horosa_qimen::qimen_core_contract::calculate(&input).map_err(|_| error())?;
    let object = result.as_object_mut().ok_or_else(error)?;
    object.insert("engine".into(), json!("kinqimen"));
    for (input, output) in [
        ("date", "dateStr"),
        ("time", "timeStr"),
        ("realSunTime", "realSunTime"),
        ("jiedelta", "jiedelta"),
    ] {
        object.insert(
            output.into(),
            params.get(input).cloned().unwrap_or_else(|| json!("")),
        );
    }
    Ok(result)
}
