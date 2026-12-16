//! v3.12 `astrostudy/civil_calendar.py`: user dates use historical years
//! (1 BCE = -1, astronomical 0) and the 1582-10-04 -> 10-15 reform.
use serde_json::{json, Value};

pub const GREG_START_JD: f64 = 2_299_160.5;

pub fn astro_year(year: i32) -> i32 { if year < 0 { year + 1 } else { year } }
pub fn display_year(year: i32) -> i32 { if year <= 0 { year - 1 } else { year } }

/// v3.12 parse_civil_date: signed historical input and an optional BCE era.
pub fn parse_date(text: &str, ad: i64) -> Result<(i32, u32, u32), String> {
    let normalized = text.split_whitespace().next().unwrap_or("").replace('/', "-");
    let negative = normalized.starts_with('-');
    let fields = normalized.trim_start_matches('-').split('-').collect::<Vec<_>>();
    if fields.len() != 3 { return Err(format!("日期格式无效: {text}")); }
    let mut year = fields[0].parse::<i32>().map_err(|_| format!("年份无效: {text}"))?;
    let month = fields[1].parse::<u32>().map_err(|_| format!("月份无效: {text}"))?;
    let day = fields[2].parse::<u32>().map_err(|_| format!("日期无效: {text}"))?;
    if year == 0 { return Err("历史纪年没有公元 0 年".into()); }
    if negative || ad < 0 { year = -year.abs(); }
    Ok((astro_year(year), month, day))
}

pub fn julday(year: i32, month: u32, day: u32, hour: f64) -> f64 {
    crate::julian_day(year, month, day, hour, (year, month, day) >= (1582, 10, 15))
}

pub fn julday_display(year: i32, month: u32, day: u32, hour: f64) -> f64 {
    julday(astro_year(year), month, day, hour)
}

pub fn revjul(local_jd: f64) -> (i32, u32, u32, f64) {
    crate::reverse_julian_day(local_jd, local_jd >= GREG_START_JD)
}

pub fn ymd_valid(year: i32, month: u32, day: u32) -> bool {
    if year == 0 || !(1..=12).contains(&month) || !(1..=31).contains(&day) { return false; }
    let (y, m, d, _) = revjul(julday_display(year, month, day, 0.0));
    (display_year(y), m, d) == (year, month, day)
}

pub fn format_display_date(year: i32, month: u32, day: u32, sep: char) -> String {
    format!("{}{:04}{sep}{month:02}{sep}{day:02}", if year < 0 { "-" } else { "" }, year.unsigned_abs())
}

/// Swiss revjul's floating seconds follow Python's ties-to-even rounding.
fn round_half_even(value: f64) -> i64 {
    let floor = value.floor();
    let fraction = value - floor;
    if fraction > 0.5 || (fraction == 0.5 && (floor as i64).rem_euclid(2) != 0) {
        floor as i64 + 1
    } else { floor as i64 }
}

pub fn parts_from_jd(local_jd: f64) -> Value {
    let (mut y, mut m, mut d, hour_float) = revjul(local_jd);
    let mut hour = hour_float as i64;
    let minute_float = (hour_float - hour as f64) * 60.0;
    let mut minute = minute_float as i64;
    let mut second = round_half_even((minute_float - minute as f64) * 60.0);
    if second >= 60 { second -= 60; minute += 1; }
    if minute >= 60 { minute -= 60; hour += 1; }
    if hour >= 24 {
        let carry = hour / 24;
        hour -= carry * 24;
        (y, m, d, _) = revjul((local_jd + 0.5).floor() + carry as f64);
    }
    let year = display_year(y);
    let date = format_display_date(year, m, d, '-');
    let time = format!("{hour:02}:{minute:02}:{second:02}");
    json!({"astroYear":y,"year":year,"month":m,"day":d,"hour":hour,
        "minute":minute,"second":second,"date":date,"time":time})
}

pub fn local_datetime(jd: f64, zone: f64) -> Value {
    let local = parts_from_jd(jd + zone / 24.0);
    json!({"jd":jd,"date":local["date"],"time":local["time"],
        "datetime":format!("{} {}",local["date"].as_str().unwrap(),local["time"].as_str().unwrap())})
}

/// Reset an inherited natal era after assigning a signed derived date.
/// Preserve request shape when the caller did not supply `ad`.
pub fn reset_ad_for_date(params: &mut Value) {
    if params.get("ad").is_some() {
        let negative = params["date"].as_str().unwrap_or("").trim().starts_with('-');
        params["ad"] = json!(if negative { -1 } else { 1 });
    }
}

/// Solar anniversaries use a continuous proleptic Gregorian axis across
/// the civil reform. `feb28` is the primary-direction rule; otherwise Mar 1.
pub fn solar_anniversary_jdn(birth_jdn: f64, years: i32, feb28: bool) -> f64 {
    let (year, mut month, mut day, _) = crate::reverse_julian_day(birth_jdn, true);
    let target = year + years;
    let leap = target.rem_euclid(4) == 0
        && (target.rem_euclid(100) != 0 || target.rem_euclid(400) == 0);
    if month == 2 && day == 29 && !leap {
        if feb28 { day = 28; } else { month = 3; day = 1; }
    }
    crate::julian_day(target, month, day, 12.0, true)
}

/// 3.13 SignAscTime: zero uses the actual interval to the next anniversary;
/// one uses its calendar-year 365/366 convention. Invalid values default to 0.
pub fn primary_year_days_option(value: Option<&Value>) -> i64 {
    let mode = match value {
        Some(Value::Bool(v)) => i64::from(*v),
        Some(Value::Number(v)) => v.as_i64().or_else(|| v.as_f64().map(|n| n as i64)).unwrap_or(0),
        Some(Value::String(v)) => v.trim().parse::<i64>().unwrap_or(0),
        _ => 0,
    };
    if mode == 1 { 1 } else { 0 }
}

fn primary_calendar_anniversary(birth_jd: f64, years: i32) -> f64 {
    let birth_ut_jdn = (birth_jd + 0.5).floor();
    birth_jd + solar_anniversary_jdn(birth_ut_jdn, years, true) - birth_ut_jdn
}

fn primary_calendar_year_days(anniversary: f64) -> f64 {
    let j = anniversary.floor() as i64;
    let (year, _, _, _) = crate::reverse_julian_day((j + 1) as f64, true);
    let n = j + year as i64;
    if n.rem_euclid(4) == 0 && (n.rem_euclid(100) != 0 || n.rem_euclid(400) == 0) { 366.0 } else { 365.0 }
}

/// Convert primary-direction age to JD with the same UTC/local anniversary
/// distinctions as the reference. This is shared by tables and date charts.
pub fn primary_direction_jd(birth_jd: f64, zone: f64, age: f64, mode: i64) -> f64 {
    let age = age.abs();
    if !age.is_finite() { return birth_jd + age * 365.2421904; }
    let whole = (age + 1e-12).floor() as i32;
    let fraction = age - whole as f64;
    if mode == 1 {
        let anniversary = primary_calendar_anniversary(birth_jd, whole);
        return anniversary + fraction * primary_calendar_year_days(anniversary);
    }
    let birth_day = (birth_jd + zone / 24.0 + 0.5).floor();
    let current = solar_anniversary_jdn(birth_day, whole, true);
    let next = solar_anniversary_jdn(birth_day, whole + 1, true);
    birth_jd + (current - birth_day) + fraction * (next - current)
}

/// Invert the date conversion. The 365/366 convention can create a short
/// interval near the next anniversary; the reference clamps that gap.
pub fn primary_direction_age(birth_jd: f64, zone: f64, target_jd: f64, mode: i64) -> f64 {
    if !target_jd.is_finite() || target_jd <= birth_jd { return 0.0; }
    if mode == 1 {
        let mut years = (((target_jd - birth_jd) / 365.2425).floor() as i32).max(0);
        while years > 0 && primary_calendar_anniversary(birth_jd, years) > target_jd { years -= 1; }
        while primary_calendar_anniversary(birth_jd, years + 1) <= target_jd { years += 1; }
        let anniversary = primary_calendar_anniversary(birth_jd, years);
        return years as f64 + ((target_jd - anniversary) / primary_calendar_year_days(anniversary)).min(1.0);
    }
    let mut low = 0.0;
    let mut high = 1.0_f64.max(((target_jd - birth_jd) / 365.0).ceil() + 2.0);
    for _ in 0..16 {
        if primary_direction_jd(birth_jd, zone, high, mode) >= target_jd { break; }
        high *= 2.0;
    }
    for _ in 0..64 {
        let mid = (low + high) / 2.0;
        if primary_direction_jd(birth_jd, zone, mid, mode) < target_jd { low = mid; } else { high = mid; }
    }
    (low + high) / 2.0
}

#[cfg(test)]
mod primary_year_days_v313_tests {
    use super::*;

    #[test]
    fn dates_and_inverse_match_installed_reference() {
        let fixture: Value = serde_json::from_str(include_str!("../test-data/primary-year-days-v313.json")).unwrap();
        for case in fixture["cases"].as_array().unwrap() {
            let name = case["name"].as_str().unwrap();
            let birth = case["birthJd"].as_f64().unwrap();
            let zone = crate::chart_parameters::zone(Some(&case["zone"])).unwrap().0;
            let mode = case["yearDays"].as_i64().unwrap();
            for item in case["forward"].as_array().unwrap() {
                let age = item["age"].as_f64().unwrap();
                let expected = item["jd"].as_f64().unwrap();
                let actual = primary_direction_jd(birth, zone, age, mode);
                assert!((actual - expected).abs() < 1e-8, "{name} mode={mode} age={age}: {actual} != {expected}");
            }
            for item in case["reverse"].as_array().unwrap() {
                let jd = item["jd"].as_f64().unwrap();
                let expected = item["age"].as_f64().unwrap();
                let actual = primary_direction_age(birth, zone, jd, mode);
                assert!((actual - expected).abs() < 1e-9, "{name} mode={mode} jd={jd}: {actual} != {expected}");
            }
        }
    }
}
