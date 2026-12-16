//! `/common/inversebazi`: reference `CommController.inverseBazi` and
//! `BaZiHelper.getBirthes`. The lookup uses Beijing time and longitude 120 E,
//! with the original true-solar-time correction and unadvanced day pillar.
use xuanyu_ephe::{civil_calendar, runtime_clock};
use serde_json::{json, Value};

use crate::{bazi_calendar, calendar_engine, java_lunar};

const STEMS: [char; 10] = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const BRANCHES: [char; 12] = [
    '子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥',
];
const ZONE: &str = "+08:00";

#[derive(Clone, Copy)]
struct Pillar {
    stem: usize,
    branch: usize,
    cycle: usize,
}

// ConvertUtility.getValueAsString returns the empty string for null. The
// controller extracts all four first characters before its cycle checks.
fn input_text(value: Option<&Value>) -> String {
    match value {
        None | Some(Value::Null) => String::new(),
        Some(Value::String(text)) => text.clone(),
        Some(value) => value.to_string(),
    }
}

fn pillar(text: &str, error: &str) -> Result<Pillar, String> {
    let mut chars = text.chars();
    let stem = chars
        .next()
        .and_then(|ch| STEMS.iter().position(|s| *s == ch));
    let branch = chars
        .next()
        .and_then(|ch| BRANCHES.iter().position(|b| *b == ch));
    if chars.next().is_some() {
        return Err(error.into());
    }
    let (stem, branch) = match (stem, branch) {
        (Some(stem), Some(branch)) => (stem, branch),
        _ => return Err(error.into()),
    };
    let cycle = (0..60)
        .find(|index| index % 10 == stem && index % 12 == branch)
        .ok_or_else(|| error.to_string())?;
    Ok(Pillar {
        stem,
        branch,
        cycle,
    })
}

fn parse_pillars(text: [&str; 4]) -> Result<[Pillar; 4], String> {
    if text.contains(&"") {
        return Err("begin 0, end 1, length 0".into());
    }
    let columns = [
        pillar(text[0], "year.ganzi.error")?,
        pillar(text[1], "month.ganzi.error")?,
        pillar(text[2], "date.ganzi.error")?,
        pillar(text[3], "time.ganzi.error")?,
    ];
    let [year, month, day, time] = columns;
    let month_index = (month.branch + 10) % 12; // 寅=0, 子=10, 丑=11
    if month.stem != ((year.stem % 5) * 2 + 2 + month_index) % 10 {
        return Err("monthgan.error".into());
    }
    let start = (day.stem % 5) * 2;
    let valid_time = time.stem == (start + time.branch) % 10
        || (time.branch == 0 && time.stem == (start + 2) % 10);
    if !valid_time {
        return Err("timegan.error".into());
    }
    Ok(columns)
}

/// Validate the four GanZi with the same reference helper used by inverse BaZi.
pub fn validate_pillars(text: [&str; 4]) -> Result<(), String> {
    parse_pillars(text).map(|_| ())
}

fn validate(params: &Value) -> Result<([String; 4], [Pillar; 4]), String> {
    let text = ["Year", "Month", "Date", "Time"].map(|name| input_text(params.get(name)));
    let columns = parse_pillars(text.each_ref().map(String::as_str))?;
    Ok((text, columns))
}

// Java BigDecimal.intValue truncates decimals and keeps the low 32 bits for
// very large values. Invalid values use the controller's field default.
fn decimal_integer(text: &str) -> Option<i32> {
    let (negative, text) = match text.as_bytes().first() {
        Some(b'-') => (true, &text[1..]),
        Some(b'+') => (false, &text[1..]),
        _ => (false, text),
    };
    let mut parts = text.split(['e', 'E']);
    let mantissa = parts.next()?;
    let exponent = parts
        .next()
        .map(str::parse::<i32>)
        .transpose()
        .ok()?
        .unwrap_or(0);
    if parts.next().is_some() {
        return None;
    }
    let (mut digits, mut whole, mut dot) = (0_i64, 0_i64, false);
    for ch in mantissa.bytes() {
        match ch {
            b'0'..=b'9' => {
                digits += 1;
                if !dot {
                    whole += 1;
                }
            }
            b'.' if !dot => dot = true,
            _ => return None,
        }
    }
    if digits == 0 {
        return None;
    }
    i32::try_from(digits - whole - i64::from(exponent)).ok()?;
    let integer_digits = whole + i64::from(exponent);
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
    let zeros = (integer_digits - digits).max(0);
    if zeros >= 32 {
        value = 0;
    } else {
        for _ in 0..zeros {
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
        let mut value = 0_u32;
        for ch in hex.chars() {
            value = value.wrapping_shl(4) | ch.to_digit(16)?;
        }
        Some(value as i32)
    } else {
        decimal_integer(text)
    }
}

fn integer(value: Option<&Value>, default: i32) -> i32 {
    let parsed = match value {
        Some(Value::Bool(value)) => Some(i32::from(*value)),
        Some(Value::String(value)) => integer_text(value),
        Some(Value::Number(value)) => {
            if let Some(value) = value.as_i64() {
                Some(value as i32)
            } else if let Some(value) = value.as_u64() {
                Some(value as i32)
            } else {
                value
                    .as_f64()
                    .filter(|v| v.is_finite())
                    .map(|v| (v.trunc() % 4_294_967_296.0) as i64 as i32)
            }
        }
        _ => None,
    };
    parsed.unwrap_or(default)
}

fn descending(value: Option<&Value>) -> bool {
    match input_text(value).to_uppercase().as_str() {
        "N" | "FALSE" | "否" | "关" | "NO" | "0" | "0.0" | "OFF" | "INACTIVE" | "DISABLE" => {
            false
        }
        _ => true,
    }
}

fn matching_year(from: i32, desc: bool, cycle: usize) -> Result<i32, String> {
    let mut year = if from == 0 { -1 } else { from };
    for _ in 0..=120 {
        let astro_year = if year < 0 {
            i64::from(year) + 1
        } else {
            i64::from(year)
        };
        if (astro_year - 4).rem_euclid(60) == cycle as i64 {
            return Ok(year);
        }
        year = if desc {
            year.checked_sub(1)
        } else {
            year.checked_add(1)
        }
        .ok_or("Inverse bazi year exceeds native calendar range")?;
        if year == 0 {
            year = if desc { -1 } else { 1 };
        }
    }
    Err("Inverse bazi year lookup failed".into())
}

fn date_from_jd(jd: f64) -> Result<String, String> {
    let converted = calendar_engine::compute_jdn_date_bff(&json!({ "jdn": jd, "zone": ZONE }))?;
    let stamp = converted["date"]
        .as_str()
        .ok_or("Inverse bazi date conversion failed")?;
    Ok(stamp
        .split_whitespace()
        .next()
        .ok_or("Inverse bazi date conversion failed")?
        .to_owned())
}

fn day_cycle(date: &str) -> Result<usize, String> {
    let (year, month, day) = civil_calendar::parse_date(date, 1)?;
    let jdn = (civil_calendar::julday(year, month, day, 0.0) + 0.5).floor() as i64;
    Ok((jdn + 49).rem_euclid(60) as usize)
}

fn birth_time(day: Pillar, time: Pillar) -> String {
    if time.branch == 0 {
        if time.stem == (day.stem % 5) * 2 {
            "00:30".into()
        } else {
            "23:30".into()
        }
    } else {
        format!("{:02}:00", time.branch * 2)
    }
}

// NongliHelper starts from the lunar month and year, then applies the
// preceding solar term. In particular, a still-running winter lunar month
// remains 子 month after 小寒; a calendar based only on the term differs.
fn nongli_pillars(lunar: &Value, calendar: &Value) -> Result<(usize, String), String> {
    let lunar_year = lunar["yearGZByLunar"]
        .as_str()
        .ok_or("Inverse bazi lunar year missing")?;
    let mut year = pillar(lunar_year, "Inverse bazi lunar year invalid")?.cycle;
    let mut month = lunar["monthNum"]
        .as_i64()
        .filter(|v| (1..=12).contains(v))
        .ok_or("Inverse bazi lunar month missing")?;
    let jie_month = calendar["monthNumber"]
        .as_i64()
        .filter(|v| (1..=12).contains(v))
        .ok_or("Inverse bazi solar month missing")?;
    if jie_month != month {
        if month == 12 && jie_month == 1 {
            month = 1;
            year = (year + 1) % 60;
        } else if jie_month < month {
            month -= 1;
        }
        if jie_month == 12 {
            if month != 11 {
                month = 12;
                year = (year + 59) % 60;
            }
        } else if jie_month > lunar["monthNum"].as_i64().unwrap() {
            month = jie_month;
        }
    }
    let month_index = (month - 1) as usize;
    let stem = ((year % 10 % 5) * 2 + 2 + month_index) % 10;
    let branch = (month_index + 2) % 12;
    Ok((year, format!("{}{}", STEMS[stem], BRANCHES[branch])))
}

fn check_birth(date: &str, time: &str, text: &[String; 4]) -> Result<Option<String>, String> {
    let calendar = bazi_calendar::compute_calendar(&json!({
        "date": date, "time": time, "zone": ZONE, "lon": "120e00", "lat": "0n00",
        "timeAlg": 0, "after23NewDay": false, "lateZiHourUseNextDay": true
    }))?;
    if calendar["day"]["ganzi"].as_str() != Some(text[2].as_str()) {
        return Ok(None);
    }
    // NongliHelper formats its lunar date after true-solar-time adjustment.
    let basis = calendar["basisTime"]
        .as_str()
        .ok_or("Inverse bazi solar date missing")?;
    let solar_date = basis
        .split_whitespace()
        .next()
        .ok_or("Inverse bazi solar date missing")?;
    let lunar = java_lunar::for_date(solar_date, ZONE)?;
    let (year_cycle, month_ganzi) = nongli_pillars(&lunar, &calendar)?;
    let wanted_year = pillar(&text[0], "year.ganzi.error")?.cycle;
    if year_cycle != wanted_year || month_ganzi != text[1] {
        return Ok(None);
    }
    let year = lunar["yearGZByLunar"]
        .as_str()
        .ok_or("Inverse bazi lunar year missing")?;
    let month = lunar["month"]
        .as_str()
        .ok_or("Inverse bazi lunar month missing")?;
    let day = lunar["day"]
        .as_str()
        .ok_or("Inverse bazi lunar day missing")?;
    Ok(Some(format!("{date} {time}  农历：{year}年{month}{day}")))
}

fn find_one(
    from: i32,
    desc: bool,
    text: &[String; 4],
    pillars: &[Pillar; 4],
) -> Result<Option<String>, String> {
    let [year, month, day, time] = *pillars;
    let target_year = matching_year(from, desc, year.cycle)?;
    let seed_month = ((month.branch + 10) % 12 + 1) as u32;
    let start_jd =
        civil_calendar::julday_display(target_year, seed_month, 1, 12.0) - 8.0 / 24.0 + 30.0;
    let start_date = date_from_jd(start_jd)?;
    let start_index = day_cycle(&start_date)? as i32;
    let delta = day.cycle as i32 - start_index;
    let clock = birth_time(day, time);
    let date = date_from_jd(start_jd + f64::from(delta))?;
    if let Some(result) = check_birth(&date, &clock, text)? {
        return Ok(Some(result));
    }
    if delta < 0 {
        let date = date_from_jd(start_jd + f64::from(delta + 60))?;
        if let Some(result) = check_birth(&date, &clock, text)? {
            return Ok(Some(result));
        }
    }
    Ok(None)
}

/// Return the reference controller's decoded `{ "Dates": [...] }` result.
pub fn inverse_bazi(params: &Value) -> Result<Value, String> {
    let (text, pillars) = validate(params)?;
    let count = integer(params.get("Count"), 1).clamp(1, 3) as usize;
    let desc = descending(params.get("Desc"));
    let current_year = runtime_clock::local_year();
    let mut from = integer(params.get("FromYear"), current_year);
    if from == 0 {
        from = -1;
    }
    let mut dates = vec![Value::Null; count];
    let mut found = 0;
    // Source's `if (++windows > 200) break` runs a maximum of 201 windows.
    for _ in 0..201 {
        if let Some(date) = find_one(from, desc, &text, &pillars)? {
            dates[found] = Value::String(date);
            found += 1;
            if found == count {
                break;
            }
        }
        from = if desc {
            from.checked_sub(60)
        } else {
            from.checked_add(60)
        }
        .ok_or("Inverse bazi year exceeds native calendar range")?;
    }
    Ok(json!({ "Dates": dates }))
}
