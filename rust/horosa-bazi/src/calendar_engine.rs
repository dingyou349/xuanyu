//! Historical calendar conversion characterized from reference WebJdnSrv.
//! The source treats the input as UT1 for display and truncates Swiss UTC
//! seconds. Date inputs retain its historical BCE and 1582 cutover rules.
use horosa_ephe::EphemerisSession;
use serde_json::{json, Value};
use std::os::raw::{c_double, c_int};

extern "C" {
    fn swe_jdut1_to_utc(
        jd: c_double,
        gregorian: c_int,
        year: *mut c_int,
        month: *mut c_int,
        day: *mut c_int,
        hour: *mut c_int,
        minute: *mut c_int,
        second: *mut c_double,
    );
}

fn required<'a>(params: &'a Value, key: &str) -> Result<&'a Value, String> {
    params
        .get(key)
        .ok_or_else(|| format!("Missing calendar parameter: {key}"))
}

/// Source Time converts signed colon separated integers into decimal hours.
/// Numeric hours are also accepted by the reference class. Do not round
/// here: the reference num endpoint uses the full decimal hour value.
fn hours(value: &Value, name: &str) -> Result<f64, String> {
    if let Some(value) = value.as_f64() {
        return if value.is_finite() {
            Ok(value)
        } else {
            Err(format!("Invalid {name}"))
        };
    }
    let text = value.as_str().ok_or_else(|| format!("Invalid {name}"))?;
    if text.is_empty() {
        return Err(format!("Invalid {name}"));
    }
    let sign = if text.starts_with('-') { -1.0 } else { 1.0 };
    let mut result = 0.0;
    // flatlib.angle._fixSlist truncates components after seconds, but parses
    // every component before doing so; retain that exact behavior.
    for (index, part) in text.split(':').enumerate() {
        let component: i64 = part.parse().map_err(|_| format!("Invalid {name}"))?;
        if index < 3 {
            result += (component as f64).abs() / 60_f64.powi(index as i32);
        }
    }
    Ok(sign * result)
}

/// Source dateJDN uses integer floor division and normalizes typed dates;
/// e.g. it accepts 1900/02/29 and maps it to the following civil day.
fn date_jdn(text: &str) -> Result<i64, String> {
    let negative = text.starts_with('-');
    let unsigned = if negative { &text[1..] } else { text };
    let separator = if unsigned.contains('/') { '/' } else { '-' };
    let parts: Vec<_> = unsigned.split(separator).collect();
    if parts.len() != 3 {
        return Err("Invalid calendar date".into());
    }
    let mut year: i64 = parts[0].parse().map_err(|_| "Invalid calendar year")?;
    if negative {
        year = -year;
    }
    let month: i64 = parts[1].parse().map_err(|_| "Invalid calendar month")?;
    let day: i64 = parts[2].parse().map_err(|_| "Invalid calendar day")?;
    // The source's calendar fields are unrestricted Python integers. Keep
    // ordinary typed overflow dates but reject values unsafe for native JD.
    if !(-2_000_000_000..=2_000_000_000).contains(&year)
        || !(-1_000_000..=1_000_000).contains(&month)
        || !(-1_000_000..=1_000_000).contains(&day)
    {
        return Err("Calendar date outside native range".into());
    }
    let a = (14 - month).div_euclid(12);
    let y = year + 4800 - a + i64::from(year < 0);
    let m = month + 12 * a - 3;
    let base = day + (153 * m + 2).div_euclid(5) + 365 * y + y.div_euclid(4);
    if (year, month, day) >= (1582, 10, 15) {
        Ok(base - y.div_euclid(100) + y.div_euclid(400) - 32045)
    } else {
        Ok(base - 32083)
    }
}

/// /jdn/num returns a fractional JD despite the historical field name jdn.
pub fn compute_jdn_num(params: &Value) -> Result<Value, String> {
    let date = required(params, "date")?
        .as_str()
        .ok_or("Invalid calendar date")?;
    let time = hours(required(params, "time")?, "calendar time")?;
    let offset = hours(required(params, "zone")?, "calendar zone")?;
    let jd = date_jdn(date)? as f64 + time / 24.0 - offset / 24.0 - 0.5;
    if !jd.is_finite() {
        return Err("Calendar JD outside native range".into());
    }
    Ok(json!({"jdn": jd}))
}

/// Java JDN controller exceptions need their original HTTP envelope; local
/// validation/engine errors retain the project's existing error convention.
#[derive(Debug)]
pub enum JavaJdnError {
    Invalid(String),
    SourceException(String),
}

fn java_jdn_field<'a>(params: &'a Value, key: &str) -> Result<&'a Value, JavaJdnError> {
    let object = params.as_object().ok_or_else(|| JavaJdnError::Invalid("Calendar parameters must be an object".into()))?;
    object.get(key).or_else(|| object.iter()
        .find(|(candidate, _)| candidate.eq_ignore_ascii_case(key))
        .map(|(_, value)| value))
        .ok_or_else(|| JavaJdnError::Invalid(format!("Missing calendar parameter: {key}")))
}

fn java_jdn_string<'a>(params: &'a Value, key: &str) -> Result<&'a str, JavaJdnError> {
    java_jdn_field(params, key)?.as_str()
        .ok_or_else(|| JavaJdnError::Invalid(format!("Invalid calendar {key}")))
}

// StringUtility.splitString trims and discards empty tokens.
fn java_jdn_split(text: &str, separator: char) -> Vec<&str> {
    text.split(separator).map(str::trim).filter(|part| !part.is_empty()).collect()
}

fn java_jdn_part<'a>(parts: &[&'a str], index: usize) -> Result<&'a str, JavaJdnError> {
    parts.get(index).copied().ok_or_else(|| JavaJdnError::SourceException(
        format!("Index {index} out of bounds for length {}", parts.len())
    ))
}

fn java_jdn_integer(text: &str) -> Result<i32, JavaJdnError> {
    text.parse::<i32>().map_err(|_| JavaJdnError::SourceException(format!("For input string: \"{text}\"")))
}

// ConvertUtility returns zero when conversion fails. These inputs are string
// components from the Java controller, not the strict PC schema.
fn java_jdn_number(text: &str) -> f64 {
    text.parse::<f64>().ok().filter(|value| value.is_finite()).unwrap_or(0.0)
}

fn java_jdn_zone_hours(zone: &str) -> Result<f64, JavaJdnError> {
    let parts = java_jdn_split(zone, ':');
    let head = java_jdn_part(&parts, 0)?;
    let (sign, head) = if let Some(head) = head.strip_prefix('-') {
        (-1.0, head)
    } else if let Some(head) = head.strip_prefix('+') {
        (1.0, head)
    } else {
        (1.0, head)
    };
    let hour = java_jdn_number(head).trunc();
    let minute = java_jdn_number(java_jdn_part(&parts, 1)?).trunc();
    // DateTimeUtility.getZoneJdn reads only hour and minute, even if the
    // controller receives additional components.
    Ok(sign * (hour + minute / 60.0))
}

fn java_jdn_date_number(date: &str) -> Result<i64, JavaJdnError> {
    let parts = java_jdn_split(date, '-');
    let (year_index, month_index, day_index) = if parts.len() == 4 { (1, 2, 3) } else { (0, 1, 2) };
    let mut year = i64::from(java_jdn_integer(java_jdn_part(&parts, year_index)?)?);
    let month = java_jdn_integer(java_jdn_part(&parts, month_index)?)?;
    let day = java_jdn_integer(java_jdn_part(&parts, day_index)?)?;
    if parts.len() == 4 || (date.starts_with('-') && year > 0) {
        year = -year;
    }
    date_jdn(&format!("{year}-{month}-{day}")).map_err(JavaJdnError::Invalid)
}

fn java_jdn_time_fraction(time: &str) -> Result<f64, JavaJdnError> {
    let parts = java_jdn_split(time, ':');
    let hour = java_jdn_number(java_jdn_part(&parts, 0)?);
    let minute = java_jdn_number(java_jdn_part(&parts, 1)?);
    let mut value = hour + minute / 60.0;
    if parts.len() == 3 {
        value += java_jdn_number(parts[2]) / 3600.0;
    }
    Ok(value / 24.0)
}

/// Direct Java /jdn/num: controller date/time precedence, minute-only zone,
/// and source arithmetic order are deliberately separate from Python/PC num.
pub fn compute_jdn_num_java(params: &Value) -> Result<Value, JavaJdnError> {
    let date = java_jdn_string(params, "date")?;
    let zone = java_jdn_string(params, "zone")?;
    let time = java_jdn_field(params, "time").ok().map(|value| match value {
        Value::Null => String::new(),
        Value::String(text) => text.clone(),
        other => other.to_string(),
    }).unwrap_or_default();
    // The source checks the literal "tm" for emptiness, so an absent time is
    // appended as an empty string and getDateNum uses midnight.
    let joined = if java_jdn_split(date, ' ').len() == 1 {
        format!("{date} {time}")
    } else {
        date.to_owned()
    };
    let parts = java_jdn_split(&joined, ' ');
    let day = java_jdn_date_number(java_jdn_part(&parts, 0)?)? as f64;
    let zone_jdn = java_jdn_zone_hours(zone)? / 24.0;
    let time_jdn = if parts.len() > 1 {
        java_jdn_time_fraction(parts[1])? - zone_jdn
    } else {
        -zone_jdn
    };
    // Match `date + (getTimeNum(time) - getZoneJdn(zone)) - 0.5` without
    // reassociating terms: BCE values can differ by one representable float.
    let jd = day + time_jdn - 0.5;
    if !jd.is_finite() {
        return Err(JavaJdnError::Invalid("Calendar JD outside native range".into()));
    }
    Ok(json!({"jdn":jd}))
}

/// Direct Java /jdn/date accepts numeric text and case-insensitive request
/// keys; the original Python and strict PC entry points remain separate.
pub fn compute_jdn_date_java(params: &Value) -> Result<Value, JavaJdnError> {
    let value = java_jdn_field(params, "jdn")?;
    let jdn = value.as_f64().or_else(|| value.as_str().map(java_jdn_number)).unwrap_or(0.0);
    let zone = java_jdn_string(params, "zone")?;
    let normalized_zone = if jdn < 2_299_160.166_666_666_5 {
        // Before the Java cutover the source delegates to Python with the
        // original zone, rather than running getZoneJdn.
        json!(zone)
    } else {
        json!(java_jdn_zone_hours(zone)?)
    };
    compute_jdn_date_bff(&json!({"jdn":jdn,"zone":normalized_zone})).map_err(JavaJdnError::Invalid)
}

/// PC calendar.jdn-date uses its own explicitly strict operations.v1 schema.
pub fn compute_jdn_date_pc(params: &Value) -> Result<Value, String> {
    let object = params.as_object().ok_or("PC calendar parameters must be an object")?;
    if object.len() != 2 || !object.contains_key("jdn") || !object.contains_key("zone") {
        return Err("PC calendar.jdn-date requires only jdn and zone".into());
    }
    object["jdn"].as_f64().filter(|n| n.is_finite()).ok_or("Calendar jdn must be a finite number")?;
    let zone = object["zone"].as_str().ok_or("PC calendar zone must be signed HH:MM")?;
    let bytes = zone.as_bytes();
    if bytes.len() != 6 || !matches!(bytes[0], b'+' | b'-') || bytes[3] != b':'
        || ![bytes[1], bytes[2], bytes[4], bytes[5]].iter().all(u8::is_ascii_digit)
        || (bytes[4] - b'0') * 10 + (bytes[5] - b'0') > 59
    {
        return Err("PC calendar zone must be signed HH:MM with valid minutes".into());
    }
    compute_jdn_date_bff(params)
}

fn round_even(value: f64) -> f64 {
    let lower = value.floor();
    let fraction = value - lower;
    if fraction > 0.5 || (fraction == 0.5 && lower.rem_euclid(2.0) != 0.0) {
        lower + 1.0
    } else {
        lower
    }
}

pub fn compute_jdn_date(params: &Value) -> Result<Value, String> {
    let input_jd = required(params, "jdn")?
        .as_f64()
        .filter(|n| n.is_finite())
        .ok_or("Calendar jdn must be a finite number")?;
    let offset = hours(required(params, "zone")?, "calendar zone")?;
    // Preserve Datetime.fromJD's reconstruction order, including Python's
    // ties-to-even round: otherwise second truncation changes at midnight.
    let local = input_jd + offset / 24.0;
    let day_number = round_even(local);
    let time = (local + 0.5 - day_number) * 24.0;
    let jd = day_number + time / 24.0 - offset / 24.0 - 0.5;
    let local_jd = jd + offset / 24.0;
    // The Gregorian flag is chosen from the reconstructed ORIGINAL UT JD,
    // against the local cutover at midnight; do not compare local_jd here.
    let cutover = 2299161.0 - offset / 24.0 - 0.5;
    let gregorian = jd >= cutover;
    // Check finite scalar bounds before any C double-to-int conversion.
    let minimum_jd = horosa_ephe::julian_day(-2_000_000_000, 1, 1, 0.0, false);
    let maximum_jd = horosa_ephe::julian_day(214_747, 12, 31, 23.999999, true);
    if !local_jd.is_finite() || !(minimum_jd..=maximum_jd).contains(&local_jd) {
        return Err("Calendar jdn outside native range".into());
    }
    let (estimated_year, _, _, _) = horosa_ephe::reverse_julian_day(local_jd, gregorian);
    // Swiss stores YYYYMMDD in a signed 32-bit integer after 1972.
    // Guard that multiplication, and the reverse-Julian year conversion.
    if !local_jd.is_finite() || !(-2_000_000_000..=214_747).contains(&estimated_year) {
        return Err("Calendar jdn outside native range".into());
    }
    let _session = EphemerisSession::new(None)?;
    let (mut year, mut month, mut day, mut hour, mut minute, mut second) = (0, 0, 0, 0, 0, 0.0);
    // SAFETY: scalar output pointers are valid, integer date range is checked,
    // and the session guard owns Swiss delta-T/leap-second configuration.
    unsafe {
        swe_jdut1_to_utc(
            local_jd,
            i32::from(gregorian),
            &mut year,
            &mut month,
            &mut day,
            &mut hour,
            &mut minute,
            &mut second,
        )
    };
    if !second.is_finite() {
        return Err("Swiss calendar conversion failed".into());
    }
    if year <= 0 {
        year -= 1;
    }
    let date = format!(
        "{year:02}-{month:02}-{day:02} {hour:02}:{minute:02}:{:02}",
        second.trunc() as i32
    );
    Ok(json!({"date": date}))
}

/// `boundless.utility.DateTimeUtility.getDateFromJdn(jdn, zone, fn)`（Java BFF 语义）。
///
/// `spacex.astrostudy.helper.JdnHelper.getDateFromJdn` 原样转调该方法（第三参是
/// `JdnHelper.lambda$getDateFromJdn$0` → `AstroHelper.getJdnDate(map)`，即 Python 核心），
/// 因此 PC `calendar.jdn-date` 与 kind 级 calendar 的金标不是同一套算术：
/// - 切点常量写在 `boundless.utility.DateTimeUtility.getDateFromJdn` 方法体开头，反编译字节码为
///   `0: dload_0 / 1: ldc2_w 2299160.1666666665d / 4: dcmpg / 5: ifge 29`：
///   `jdn < 2299160.1666666665`（≈1582-10-04 16:00 UT，儒略历最后一天附近）时交 Python 核心，
///   等价于 flatlib 的 `Datetime.fromJD` 语义，这里直接转交 `compute_jdn_date`；
/// - 其余走纯算术：`local = jdn + zone/24 + 0.5`，整数部分是儒略日数、余数按
///   时/分/秒逐级截断（秒尾 >= 0.5 进位）得到时刻，再用儒略日→公历公式反算日期，
///   最后按 `%d-%02d-%02d %02d:%02d:%02d` 输出（年份不补零）。
///
/// 与 `compute_jdn_date` 的关键差别：没有 ΔT/UTC 折算，所以 J2000 是 12:00:00
/// 而不是 11:59:59（端点金标 controlled-J2000-UTC 即此口径）。
pub fn compute_jdn_date_bff(params: &Value) -> Result<Value, String> {
    let input_jd = required(params, "jdn")?
        .as_f64()
        .filter(|n| n.is_finite())
        .ok_or("Calendar jdn must be a finite number")?;
    let offset = hours(required(params, "zone")?, "calendar zone")?;
    // Java 在 1582 年切点前转给 Python 核心，保持 flatlib/swe 那套语义。
    if input_jd < 2_299_160.166_666_666_5 {
        return compute_jdn_date(params);
    }
    let zone_jdn = offset / 24.0;
    let local = input_jd + zone_jdn + 0.5;
    if !local.is_finite() || local.abs() > 1.0e9 {
        return Err("Calendar jdn outside native range".into());
    }
    let frac = local.abs() - local.abs().floor();
    let (hour, minute, second, day_carry) = bff_time_parts(frac);
    let adjusted = if day_carry { local + 1.0 } else { local };
    let (mut year, month, day) = bff_civil_from_jd(adjusted);
    if year <= 0 {
        year -= 1;
    }
    let time = format!("{hour:02}:{minute:02}:{second:02}");
    let mut date = format!("{year}-{month:02}-{day:02} {time}");
    // 原版自校正：重建出的日期时刻回算 jdn 后若差超过 0.5 秒，用差值重算日号
    // （时刻串沿用第一次的结果，见 getDateFromJdn 的 delta 分支）。
    let delta = input_jd - bff_date_num(&date, zone_jdn).unwrap_or(input_jd);
    if delta.abs() > 5.797_037_037_037_037e-6 {
        let (mut year, month, day) = bff_civil_from_jd(local + delta);
        if year <= 0 {
            year -= 1;
        }
        date = format!("{year}-{month:02}-{day:02} {time}");
    }
    Ok(json!({ "date": date }))
}

/// `getTimePartsFromJdnTime`：日余数（0..1）→ (时, 分, 秒, 是否跨日)。
fn bff_time_parts(frac: f64) -> (i32, i32, i32, bool) {
    let mut value = frac * 24.0;
    let mut hour = value.trunc() as i32;
    value = (value - hour as f64) * 60.0;
    let mut minute = value.trunc() as i32;
    value = (value - minute as f64) * 60.0;
    let mut second = value.trunc() as i32;
    if value - second as f64 >= 0.5 {
        second += 1;
    }
    let mut carry = false;
    if second >= 60 {
        second -= 60;
        minute += 1;
        if minute >= 60 {
            minute -= 60;
            hour += 1;
            if hour >= 24 {
                hour -= 24;
                carry = true;
            }
        }
    }
    (hour, minute, second, carry)
}

/// `calDateFromJdn`：儒略日（含 0.5 偏移）→ (年, 月, 日)，逐式复刻 Java 的 long 截断。
fn bff_civil_from_jd(jd: f64) -> (i64, i64, i64) {
    let a = (jd + 32044.0) as i64;
    let b = (4 * a + 3) / 146097;
    let c = a - 146097 * b / 4;
    let d = (4 * c + 3) / 1461;
    let e = c - 1461 * d / 4;
    let m = (5 * e + 2) / 153;
    let day = e + 1 - (153 * m + 2) / 5;
    let month = m + 3 - 12 * (m / 10);
    let year = 100 * b + d - 4800 + m / 10;
    (year, month, day)
}

/// `DateTimeUtility.getDateNum(date + " " + time, zone)`，仅用于上面那一步自校正。
fn bff_date_num(text: &str, zone_jdn: f64) -> Option<f64> {
    let (date, time) = text.split_once(' ')?;
    let jdn = date_jdn(date).ok()? as f64;
    let parts: Vec<&str> = time.split(':').collect();
    if parts.len() != 3 {
        return None;
    }
    let hour: f64 = parts[0].parse().ok()?;
    let minute: f64 = parts[1].parse().ok()?;
    let second: f64 = parts[2].parse().ok()?;
    let time_num = (hour + minute / 60.0 + second / 3600.0) / 24.0;
    Some(jdn + (time_num - zone_jdn) - 0.5)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn oracle() -> Value {
        serde_json::from_str(include_str!("../test-data/calendar-oracle.json")).unwrap()
    }

    #[test]
    fn calendar_num_matches_actual_source_outputs() {
        for case in oracle()["numCases"].as_array().unwrap() {
            let actual = compute_jdn_num(&case["params"]).unwrap();
            let delta = actual["jdn"].as_f64().unwrap() - case["expected"]["jdn"].as_f64().unwrap();
            assert!(
                delta.abs() <= 1e-9,
                "{}: {actual} != {}",
                case["id"],
                case["expected"]
            );
            assert_eq!(actual.as_object().unwrap().len(), 1);
        }
    }

    /// 端点金标 `pc-operations` 的两条 `calendar.jdn-date`（Java BFF 语义）：
    /// 1582 切点后用纯算术（J2000 = 12:00:00，不是 flatlib 的 11:59:59），
    /// 切点前仍交给 flatlib 语义（1582-10-04 是儒略历最后一天）。
    #[test]
    fn calendar_jdn_date_matches_bff_java_arithmetic() {
        for (params, expected) in [
            (json!({"jdn": 2451545.0, "zone": "+00:00"}), "2000-01-01 12:00:00"),
            (json!({"jdn": 2451545.0, "zone": "+08:00"}), "2000-01-01 20:00:00"),
            (json!({"jdn": 2299160.0, "zone": "+00:00"}), "1582-10-04 12:00:00"),
            // 切点以上走 Java 算术；注意原版的自校正：重建出 1582-10-14（格里历外推）后，
            // 用「混合历」getDateNum 回算会差 10 天，于是又被拉回儒略历末日 10-04。
            (json!({"jdn": 2299160.2, "zone": "+00:00"}), "1582-10-04 16:48:00"),
            (json!({"jdn": 2299160.17, "zone": "+00:00"}), "1582-10-04 16:04:48"),
            (json!({"jdn": 2299160.5, "zone": "+00:00"}), "1582-10-15 00:00:00"),
            (json!({"jdn": 2299161.0, "zone": "+00:00"}), "1582-10-15 12:00:00"),
        ] {
            let actual = compute_jdn_date_bff(&params).unwrap();
            assert_eq!(actual["date"], expected, "{params}");
        }
        // 切点两侧必须是两个不同实现：0.16 以下整段等于 flatlib 口径，0.17 起不再相等。
        let below = json!({"jdn": 2299160.16, "zone": "+00:00"});
        assert_eq!(compute_jdn_date_bff(&below).unwrap(), compute_jdn_date(&below).unwrap());
        let above = json!({"jdn": 2299160.17, "zone": "+00:00"});
        assert_ne!(compute_jdn_date_bff(&above).unwrap(), compute_jdn_date(&above).unwrap());
        for params in [
            json!({}),
            json!({"zone": "+00:00"}),
            json!({"jdn": 2451545.0}),
            json!({"jdn": 2451545.0, "zone": "garbage"}),
            json!({"jdn": 2451545.0, "zone": "+08:xx"}),
        ] {
            assert!(compute_jdn_date_bff(&params).is_err(), "{params}");
        }
    }

    #[test]
    fn calendar_date_matches_actual_source_outputs() {
        for case in oracle()["dateCases"].as_array().unwrap() {
            let actual = compute_jdn_date(&case["params"]).unwrap();
            assert_eq!(
                actual, case["expected"],
                "{}: params {}",
                case["id"], case["params"]
            );
        }
    }

    #[test]
    fn calendar_requires_parameters_and_rejects_malformed_values() {
        for params in [
            json!({}),
            json!({"jdn":2451545}),
            json!({"zone":"+00:00"}),
            json!({"jdn":"2451545", "zone":"+00:00"}),
            json!({"jdn":1e300, "zone":"+00:00"}),
            json!({"jdn":-1e300, "zone":"+00:00"}),
            json!({"jdn":2451545,"zone":"garbage"}),
            json!({"jdn":2451545,"zone":"+08:xx"}),
        ] {
            assert!(compute_jdn_date(&params).is_err(), "{params}");
        }
        for params in [
            json!({}),
            json!({"date":"2000/01/01", "zone":"+00:00"}),
            json!({"date":"garbage","time":"12:00:00","zone":"+00:00"}),
            json!({"date":"2000/01/01","time":"12:34:xx","zone":"+00:00"}),
        ] {
            assert!(compute_jdn_num(&params).is_err(), "{params}");
        }
    }
}
