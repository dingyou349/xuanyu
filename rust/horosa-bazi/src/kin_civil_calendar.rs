//! v3.12 kin_year_domain historical civil calendar and kin calendar adapter.
//! UI lunar-javascript remains unchanged; kin engines use this explicit adapter.
use horosa_ephe::{civil_calendar as civil, EphemerisSession, SPEED, SWIEPH};
use serde_json::{json, Value};

const GAN: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const ZHI: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];
fn gz(index: i64) -> String {
    format!(
        "{}{}",
        GAN[index.rem_euclid(10) as usize],
        ZHI[index.rem_euclid(12) as usize]
    )
}
fn index(text: &str) -> i64 {
    (0..60).find(|i| gz(*i) == text).unwrap_or(0)
}

fn year_month_pillars(year_number: i64, month_branch: i64) -> (String, String) {
    let year_index = (year_number - 4).rem_euclid(60);
    let first_month_gan = (year_index % 10 % 5) * 2 + 2;
    let month_gan = (first_month_gan + (month_branch - 2).rem_euclid(12)) % 10;
    (
        gz(year_index),
        format!("{}{}", GAN[month_gan as usize], ZHI[month_branch as usize]),
    )
}

/// The kin v3.15 year and month pillars use the entered wall clock and the
/// sxtwl transition minute. The late-Zi switches only affect day and hour.
/// Older dates retain the caller's original year and month calculation.
pub fn exact_jie_year_month(date: &str, time: &str) -> Result<Option<(String, String)>, String> {
    let (year, month, day, hour, minute, _) = date_time_parts(&json!({"date":date,"time":time}))?;
    if !(1900..=9999).contains(&year) {
        return Ok(None);
    }
    let civil_date = civil::format_display_date(year, month, day, '-');
    let lichun = crate::sxtwl_jieqi::term(year, 2)?;
    let before_lichun = (civil_date.as_str(), hour * 60 + minute)
        < (lichun.date.as_str(), u32::from(lichun.minute));
    let jie = crate::sxtwl_jieqi::current_jie(&civil_date, time)?;
    let month_branch = ((jie.index / 2 + 1) % 12) as i64;
    Ok(Some(year_month_pillars(
        i64::from(year) - i64::from(before_lichun),
        month_branch,
    )))
}
const SOURCE_LUNAR: &[u8] = include_bytes!("../data/sxtwl-historical-lunar.bin");
const PYEPHEM_TERMS: &[u8] = include_bytes!("../data/kin-pyephem-historical-terms.bin");

/// Exact source distancejq fallback: PyEphem's own term roots, formatted at
/// Beijing civil minutes by find_jq_date. Its seed is (now-30)-30 days; retain
/// that source selection and Python int's truncation, including negative gaps.
pub fn distance_jieqi(params: &Value) -> Result<i64, String> {
    let (year, m, d, h, minute, _) = date_time_parts(params)?;
    let jdn = (civil::julday_display(year, m, d, 0.) + 0.5).floor() as i64;
    let now = jdn * 1440 + h as i64 * 60 + minute as i64;
    if (1..=9999).contains(&year) {
        let t = crate::sxtwl_jieqi::current_term(
            params["date"].as_str().unwrap(),
            params["time"].as_str().unwrap_or("00:00:00"),
        )?;
        let (ay, tm, td) = civil::parse_date(&t.date, 1)?;
        let start = ((civil::julday(ay, tm, td, 0.) + 0.5).floor() as i64) * 1440 + t.minute as i64;
        return Ok((now - start).max(0) / 1440);
    }
    let name = solar_term_name(params)?;
    let index = crate::sxtwl_jieqi::TERM_NAMES
        .iter()
        .position(|s| *s == name)
        .ok_or("Unknown source term")?;
    let count = u32::from_le_bytes(PYEPHEM_TERMS[6..10].try_into().unwrap()) as usize;
    let stamp = |i: usize| {
        let at = 10 + i * 7;
        i32::from_le_bytes(PYEPHEM_TERMS[at..at + 4].try_into().unwrap()) as i64 * 1440
            + u16::from_le_bytes(PYEPHEM_TERMS[at + 4..at + 6].try_into().unwrap()) as i64
    };
    let seed = now - 60 * 1440 + 8 * 60;
    let mut low = 0;
    let mut high = count;
    while low < high {
        let mid = (low + high) / 2;
        if stamp(mid) <= seed {
            low = mid + 1
        } else {
            high = mid
        }
    }
    for i in low..(low + 25).min(count) {
        if PYEPHEM_TERMS[10 + i * 7 + 6] as usize == index {
            return Ok((now - stamp(i)) / 1440);
        }
    }
    Err("Source PyEphem historical term window missing".into())
}

/// The source kinqimen/kintaiyi calls sxtwl.fromSolar with the literal signed
/// year, even in its fallback domain. This is intentionally distinct from
/// Java NongLi's historical-year calendar. Month checkpoints contain source
/// lunar year/month/day, not chart answers, and preserve ancient calendar rules.
pub fn source_sxtwl_lunar_date(year: i32, month: u32, day: u32) -> Result<Value, String> {
    if (1..=9999).contains(&year) {
        let cal = crate::bazi_lunar::compute_ui_calendar(
            &json!({"date":civil::format_display_date(year,month,day,'-'),"time":"12:00:00","zone":"+08:00","timeAlg":1}),
        )?;
        return Ok(
            json!({"year":cal["lunar"]["year"],"month":cal["nongli"]["monthNum"],"day":cal["nongli"]["dayNum"],"leap":cal["nongli"]["leap"]}),
        );
    }
    if !(-13200..=17191).contains(&year) || year == 0 {
        return Err("sxtwl source lunar date outside supported ephemeris domain".into());
    }
    source_sxtwl_lunar_checkpoint(year, month, day)
}

/// Lookup a date whose year is the astronomical year accepted by sxtwl,
/// including year zero. This separate API preserves the existing kin adapter's
/// signed-year and positive-year behavior. The four-day transition is a source
/// getter boundary inside a recorded lunar month (not a new-moon boundary).
pub fn source_sxtwl_astronomical_bce_date(year: i32, month: u32, day: u32) -> Result<Value, String> {
    if !(-13200..=0).contains(&year)
        || !civil::ymd_valid(civil::display_year(year), month, day)
    {
        return Err("Invalid astronomical BCE date for sxtwl source lookup".into());
    }
    if year == -722 && month == 12 && (28..=31).contains(&day) {
        // Direct sxtwl 2.0.7 fromSolar getters independently replayed in fresh
        // Python processes: -722-12-28..31 -> lunar -721/1/12..15.
        // The older kin checkpoint extended the preceding -722/11 through it.
        return Ok(json!({"year":-721,"month":1,"day":day - 16,"leap":false}));
    }
    source_sxtwl_lunar_checkpoint(year, month, day)
}

fn source_sxtwl_lunar_checkpoint(year: i32, month: u32, day: u32) -> Result<Value, String> {
    let target = (civil::julday(year, month, day, 0.) + 0.5).floor() as i32;
    let version = u16::from_le_bytes(SOURCE_LUNAR[4..6].try_into().unwrap());
    let stride = if version == 2 { 15 } else { 11 };
    let count = u32::from_le_bytes(SOURCE_LUNAR[6..10].try_into().unwrap()) as usize;
    let key = |i: usize| {
        i32::from_le_bytes(
            SOURCE_LUNAR[10 + i * stride..14 + i * stride]
                .try_into()
                .unwrap(),
        )
    };
    let mut low = 0;
    let mut high = count;
    while low < high {
        let mid = (low + high) / 2;
        if key(mid) <= target {
            low = mid + 1
        } else {
            high = mid
        }
    }
    if low == 0 {
        return Err("sxtwl source lunar checkpoint missing".into());
    }
    let at = 10 + (low - 1) * stride;
    let fields = at + if version == 2 { 8 } else { 4 };
    let delta = target - key(low - 1);
    if version == 2 && target > i32::from_le_bytes(SOURCE_LUNAR[at + 4..at + 8].try_into().unwrap())
    {
        return Err("sxtwl source lunar getter failed in this ancient lunar month".into());
    }
    let day_number = SOURCE_LUNAR[fields + 6] as i32 + delta;
    if !(1..=30).contains(&day_number) {
        return Err("sxtwl source lunar checkpoint does not bound date".into());
    }
    Ok(
        json!({"year":i32::from_le_bytes(SOURCE_LUNAR[fields..fields+4].try_into().unwrap()),"month":SOURCE_LUNAR[fields+4],"leap":SOURCE_LUNAR[fields+5]!=0,"day":day_number}),
    )
}
fn switch(value: &Value, default: bool) -> bool {
    match value {
        Value::Null => default,
        Value::Bool(v) => *v,
        Value::Number(v) => v.as_i64() != Some(0),
        Value::String(v) => !matches!(v.as_str(), "0" | "false" | ""),
        _ => default,
    }
}
pub fn date_time_parts(params: &Value) -> Result<(i32, u32, u32, u32, u32, u32), String> {
    let (ay, m, d) = civil::parse_date(params["date"].as_str().unwrap_or(""), 1)?;
    let y = civil::display_year(ay);
    if !civil::ymd_valid(y, m, d) {
        return Err("Invalid historical civil date".into());
    }
    let time = params["time"].as_str().unwrap_or("00:00:00");
    let parts = time
        .split(':')
        .map(str::parse::<u32>)
        .collect::<Result<Vec<_>, _>>()
        .map_err(|_| "Invalid civil time")?;
    if parts.len() < 2 || parts[0] > 23 || parts[1] > 59 || parts.get(2).is_some_and(|s| *s > 59) {
        return Err("Invalid civil time".into());
    }
    Ok((y, m, d, parts[0], parts[1], *parts.get(2).unwrap_or(&0)))
}
fn zone(params: &Value) -> Result<f64, String> {
    let Some(value) = params.get("zone") else {
        return Ok(8.);
    };
    if let Some(n) = value.as_f64() {
        return Ok(n);
    }
    let text = value.as_str().ok_or("Invalid kin zone")?;
    let sign = if text.starts_with('-') { -1. } else { 1. };
    let text = text.trim_start_matches(['+', '-']);
    let p = text.split(':').collect::<Vec<_>>();
    let h = p[0].parse::<f64>().map_err(|_| "Invalid kin zone")?;
    let m = p
        .get(1)
        .unwrap_or(&"0")
        .parse::<f64>()
        .map_err(|_| "Invalid kin zone")?;
    Ok(sign * (h + m / 60.))
}

/// Direct source kin_year_domain.extreme_pillars, valid for every historical
/// year. Returned year/month/day/hour/zi are plain two-character strings.
pub fn extreme_pillars(params: &Value) -> Result<Value, String> {
    let (year, m, d, h, minute, _) = date_time_parts(params)?;
    let ay = civil::astro_year(year);
    let jdn = (civil::julday(ay, m, d, 0.) + 0.5).floor() as i64;
    let jd = jdn as f64 - 0.5 + (h as f64 + minute as f64 / 60.) / 24. - zone(params)? / 24.;
    let sun = EphemerisSession::new(None)?.planet(jd, 0, SWIEPH | SPEED)?[0];
    let mz = (((sun - 315.).rem_euclid(360.) / 30.).floor() as i64 + 2) % 12;
    let year_number = ay - i32::from(m <= 2 && matches!(mz, 0 | 1));
    let (year_pillar, month_pillar) = year_month_pillars(i64::from(year_number), mz);
    let after23 = switch(&params["after23NewDay"], true);
    let next_hour = switch(&params["lateZiHourUseNextDay"], true);
    let di = (jdn + 49 + i64::from(h == 23 && after23)).rem_euclid(60);
    let hz = ((h + 1) / 2 % 12) as i64;
    let day_gan = if h == 23 {
        (jdn + 49 + i64::from(next_hour)).rem_euclid(10)
    } else {
        di % 10
    };
    Ok(
        json!({"year":year_pillar,"month":month_pillar,
        "day":gz(di),"hour":format!("{}{}",GAN[(day_gan%5*2+hz).rem_euclid(10) as usize],ZHI[hz as usize]),
        "zi":format!("{}子",GAN[(di%10%5*2) as usize]),"jd":jd,"solarLongitude":sun}),
    )
}

pub fn solar_term_name(params: &Value) -> Result<String, String> {
    let (y, _, _, _, _, _) = date_time_parts(params)?;
    if (1..=9999).contains(&y) {
        let t = crate::sxtwl_jieqi::current_term(
            params["date"].as_str().unwrap(),
            params["time"].as_str().unwrap_or("00:00:00"),
        )?;
        return Ok(crate::sxtwl_jieqi::TERM_NAMES[t.index].into());
    }
    let extreme = extreme_pillars(params)?;
    let sun = extreme["solarLongitude"].as_f64().unwrap();
    Ok(
        crate::sxtwl_jieqi::TERM_NAMES[((sun - 285.).rem_euclid(360.) / 15.).floor() as usize]
            .into(),
    )
}

/// Compatible with compute_ui_calendar where kin callers consume it. Positive
/// years preserve the existing UI engine, with the source's pre-1900 lunar-month
/// Five Tigers rule; BCE/year>9999 use the source's explicit Swiss fallback.
pub fn compute_calendar(params: &Value) -> Result<Value, String> {
    let (year, m, d, h, minute, second) = date_time_parts(params)?;
    if (1..=9999).contains(&year) {
        let mut result = crate::bazi_lunar::compute_ui_calendar(params)?;
        if year < 1900 {
            let mut year_number = year;
            if m <= 2 {
                let terms = crate::sxtwl_jieqi::terms_for_year(year)?;
                if let Some(start) = terms.iter().find(|t| t.index == 2) {
                    if params["date"].as_str().unwrap() < start.date.as_str() {
                        year_number -= 1;
                    }
                }
            }
            let year_gz = gz(year_number as i64 - 4);
            let month = result["nongli"]["monthNum"].as_i64().unwrap_or(1);
            let first = (index(&year_gz) % 10 % 5) * 12 + 2;
            result["pillars"]["year"] = json!(year_gz);
            result["pillars"]["month"] = json!(gz(first + month - 1));
        }
        return Ok(result);
    }
    let pillars = extreme_pillars(params)?;
    let mut nongli = crate::java_lunar::for_date(params["date"].as_str().unwrap(), "+08:00")?;
    let lunar_month = nongli["monthNum"].as_i64().unwrap_or(1);
    let lunar_day = nongli["dayNum"].as_i64().unwrap_or(1);
    let lunar_year = if m <= 2 && lunar_month >= 11 {
        civil::display_year(civil::astro_year(year) - 1)
    } else {
        year
    };
    let jq = solar_term_name(params)?;
    nongli["jieqi"] = json!(jq);
    let local_jd = civil::julday_display(
        year,
        m,
        d,
        h as f64 + minute as f64 / 60. + second as f64 / 3600.,
    );
    Ok(
        json!({"pillars":pillars,"lunar":{"year":lunar_year,"month":lunar_month,"day":lunar_day},
        "nongli":nongli,"jd":local_jd,"apparentParts":{"year":year,"month":m,"day":d,"hour":h,"minute":minute,"second":second},
        "dayPillarShift":switch(&params["after23NewDay"],true),"lateZiHourUseNextDay":if switch(&params["lateZiHourUseNextDay"],true){1}else{0}}),
    )
}
