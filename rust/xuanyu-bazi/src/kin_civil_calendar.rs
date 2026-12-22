//! v3.12 kin_year_domain historical civil calendar and kin calendar adapter.
//! UI lunar-javascript remains unchanged; kin engines use this explicit adapter.
use xuanyu_ephe::{civil_calendar as civil, EphemerisSession, SPEED, SWIEPH};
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
    let before_lichun = (civil_date.as_str(), (hour * 60 + minute) * 60)
        < (lichun.date.as_str(), lichun.second_of_day());
    let jie = crate::sxtwl_jieqi::current_jie(&civil_date, time)?;
    let month_branch = ((jie.index / 2 + 1) % 12) as i64;
    Ok(Some(year_month_pillars(
        i64::from(year) - i64::from(before_lichun),
        month_branch,
    )))
}
fn source_lunar() -> &'static [u8] {
    xuanyu_ephe::pack_bytes!(
        "bazi-history",
        "sxtwl-historical-lunar.bin",
        "../data/sxtwl-historical-lunar.bin"
    )
}
fn pyephem_terms() -> &'static [u8] {
    xuanyu_ephe::pack_bytes!(
        "bazi-history",
        "kin-pyephem-historical-terms.bin",
        "../data/kin-pyephem-historical-terms.bin"
    )
}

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
        let start_secs =
            ((civil::julday(ay, tm, td, 0.) + 0.5).floor() as i64) * 86400 + i64::from(t.second_of_day());
        let now_secs = now * 60;
        return Ok((now_secs - start_secs).max(0) / 86400);
    }
    let name = solar_term_name(params)?;
    let index = crate::sxtwl_jieqi::TERM_NAMES
        .iter()
        .position(|s| *s == name)
        .ok_or("Unknown source term")?;
    let pyephem_terms = pyephem_terms();
    let count = u32::from_le_bytes(pyephem_terms[6..10].try_into().unwrap()) as usize;
    let stamp = |i: usize| {
        let at = 10 + i * 7;
        i32::from_le_bytes(pyephem_terms[at..at + 4].try_into().unwrap()) as i64 * 1440
            + u16::from_le_bytes(pyephem_terms[at + 4..at + 6].try_into().unwrap()) as i64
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
        if pyephem_terms[10 + i * 7 + 6] as usize == index {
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
    let source_lunar = source_lunar();
    let target = (civil::julday(year, month, day, 0.) + 0.5).floor() as i32;
    let version = u16::from_le_bytes(source_lunar[4..6].try_into().unwrap());
    let stride = if version == 2 { 15 } else { 11 };
    let count = u32::from_le_bytes(source_lunar[6..10].try_into().unwrap()) as usize;
    let key = |i: usize| {
        i32::from_le_bytes(
            source_lunar[10 + i * stride..14 + i * stride]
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
    if version == 2 && target > i32::from_le_bytes(source_lunar[at + 4..at + 8].try_into().unwrap())
    {
        return Err("sxtwl source lunar getter failed in this ancient lunar month".into());
    }
    let day_number = source_lunar[fields + 6] as i32 + delta;
    if !(1..=30).contains(&day_number) {
        return Err("sxtwl source lunar checkpoint does not bound date".into());
    }
    Ok(
        json!({"year":i32::from_le_bytes(source_lunar[fields..fields+4].try_into().unwrap()),"month":source_lunar[fields+4],"leap":source_lunar[fields+5]!=0,"day":day_number}),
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

/// v3.16.1 `kin_year_domain.next_civil_day`: advance by one day in the historical
/// civil calendar (Julian before 1582-10-15, Gregorian from 1582-10-15), rejecting
/// nonexistent dates such as 2001-02-29 or 1582-10-10.
pub fn next_civil_day(year: i32, month: u32, day: u32) -> Result<(i32, u32, u32), String> {
    if !civil::ymd_valid(year, month, day) {
        return Err(format!("day is out of range for month: {year}-{month}-{day}"));
    }
    let next_jd = civil::julday_display(year, month, day, 0.0) + 1.0;
    let (ay, m, d, _) = civil::revjul(next_jd);
    Ok((civil::display_year(ay), m, d))
}

fn before_lichun_with_session(
    session: &EphemerisSession,
    ay: i32,
    month: u32,
    slon: f64,
    zone_hours: f64,
) -> Result<bool, String> {
    if month > 6 {
        return Ok(false);
    }
    let jdn0 = (civil::julday(ay, 1, 1, 0.0) + 0.5).floor() as i64;
    let jd0 = jdn0 as f64 - 0.5 - zone_hours / 24.0;
    let slon0 = session.planet(jd0, 0, SWIEPH | SPEED)?[0];
    Ok((slon - slon0).rem_euclid(360.0) < (315.0 - slon0).rem_euclid(360.0))
}

/// v3.16.1 `kin_year_domain._before_lichun`: determine whether the solar longitude
/// `slon` in astronomical year `ay` and month `month` is still before this civil
/// year's Lichun (apparent solar longitude 315 deg), handling far-BC Julian drift.
pub fn before_lichun(ay: i32, month: u32, slon: f64, zone_hours: f64) -> Result<bool, String> {
    if month > 6 {
        return Ok(false);
    }
    let session = EphemerisSession::new(None)?;
    before_lichun_with_session(&session, ay, month, slon, zone_hours)
}

/// v3.16.1 `kin_year_domain.sun_year_month`: year and month pillars from apparent
/// solar longitude (315 deg Lichun boundary, 30 deg solar-term months), used for
/// pre-1900 dates where sxtwl day-level month pillars drift from solar-term days.
pub fn sun_year_month(date: &str, time: &str, zone_hours: f64) -> Result<(String, String), String> {
    let (year, m, d, h, minute, _) = date_time_parts(&json!({"date": date, "time": time}))?;
    let ay = civil::astro_year(year);
    let jdn = (civil::julday(ay, m, d, 0.0) + 0.5).floor() as i64;
    let jd = jdn as f64 - 0.5 + (h as f64 + minute as f64 / 60.0) / 24.0 - zone_hours / 24.0;
    let session = EphemerisSession::new(None)?;
    let sun = session.planet(jd, 0, SWIEPH | SPEED)?[0];
    let mz = (((sun - 315.0).rem_euclid(360.0) / 30.0).floor() as i64 + 2) % 12;
    let year_number = ay - i32::from(before_lichun_with_session(&session, ay, m, sun, zone_hours)?);
    Ok(year_month_pillars(i64::from(year_number), mz))
}

/// Direct source kin_year_domain.extreme_pillars, valid for every historical
/// year. Returned year/month/day/hour/zi are plain two-character strings.
pub fn extreme_pillars(params: &Value) -> Result<Value, String> {
    let (year, m, d, h, minute, _) = date_time_parts(params)?;
    let ay = civil::astro_year(year);
    let zone_hours = zone(params)?;
    let jdn = (civil::julday(ay, m, d, 0.) + 0.5).floor() as i64;
    let jd = jdn as f64 - 0.5 + (h as f64 + minute as f64 / 60.) / 24. - zone_hours / 24.;
    let session = EphemerisSession::new(None)?;
    let sun = session.planet(jd, 0, SWIEPH | SPEED)?[0];
    let mz = (((sun - 315.).rem_euclid(360.) / 30.).floor() as i64 + 2) % 12;
    let year_number = ay - i32::from(before_lichun_with_session(&session, ay, m, sun, zone_hours)?);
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
/// years preserve the existing UI engine, with v3.16.1's pre-1900 `sun_year_month`
/// solar-longitude rule; BCE/year>9999 use the source's explicit Swiss fallback.
pub fn compute_calendar(params: &Value) -> Result<Value, String> {
    let (year, m, d, h, minute, second) = date_time_parts(params)?;
    if (1..=9999).contains(&year) {
        let mut result = crate::bazi_lunar::compute_ui_calendar(params)?;
        if year < 1900 {
            let (year_gz, month_gz) = sun_year_month(
                params["date"].as_str().unwrap(),
                params["time"].as_str().unwrap_or("00:00:00"),
                8.0,
            )?;
            result["pillars"]["year"] = json!(year_gz);
            result["pillars"]["month"] = json!(month_gz);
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

#[cfg(test)]
mod tests {
    use super::*;

    /// Upstream `test_bc_lichun_drift.py::test_far_bc_year_pillar_follows_lichun`.
    #[test]
    fn test_bc_lichun_drift_far_bc_year_pillar_follows_lichun() {
        let cases = [
            ("-5000-03-05", "庚子", "己丑"),
            ("-5000-03-20", "辛丑", "庚寅"),
            ("-5000-01-10", "庚子", "丁亥"),
            ("-8000-03-25", "庚子", "己丑"),
            ("-8000-06-10", "辛丑", "壬辰"),
            ("-12000-04-20", "庚申", "己丑"),
            ("-12000-05-20", "辛酉", "庚寅"),
            ("-12000-01-15", "庚申", "丙戌"),
        ];
        for (date, want_y, want_m) in cases {
            let ext = extreme_pillars(&json!({"date": date, "time": "12:00:00"})).unwrap();
            assert_eq!(
                (ext["year"].as_str().unwrap(), ext["month"].as_str().unwrap()),
                (want_y, want_m),
                "extreme_pillars {date}"
            );
            assert_eq!(
                sun_year_month(date, "12:00:00", 8.0).unwrap(),
                (want_y.to_string(), want_m.to_string()),
                "sun_year_month {date}"
            );
        }
    }

    /// Upstream `test_bc_lichun_drift.py::test_same_as_before_where_lichun_stays_in_february`.
    #[test]
    fn test_bc_lichun_drift_matches_old_rule_in_modern_era() {
        let session = EphemerisSession::new(None).unwrap();
        let month_end = [0u32, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        let mut seed: u64 = 20261209;
        let mut next_u64 = || {
            seed = seed.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
            seed
        };
        for _ in 0..800 {
            let raw_y = -2500 + (next_u64() % 12500) as i32;
            let y = if raw_y == 0 { 1 } else { raw_y };
            let m = 1 + (next_u64() % 12) as u32;
            let h = (next_u64() % 24) as u32;
            let mi = (next_u64() % 60) as u32;
            let d = match next_u64() % 3 {
                0 => 1,
                1 => month_end[m as usize],
                _ => 1 + (next_u64() % u64::from(month_end[m as usize])) as u32,
            };
            if y == 1582 && m == 10 && (5..=14).contains(&d) {
                continue;
            }
            let ay = civil::astro_year(y);
            let jdn = (civil::julday(ay, m, d, 0.0) + 0.5).floor() as i64;
            let jd = jdn as f64 - 0.5 + (f64::from(h) + f64::from(mi) / 60.0) / 24.0 - 8.0 / 24.0;
            let slon = session.planet(jd, 0, SWIEPH | SPEED).unwrap()[0];
            let mz = (((slon - 315.0).rem_euclid(360.0) / 30.0).floor() as i64 + 2) % 12;
            let old = ay - i32::from(m <= 2 && matches!(mz, 0 | 1));
            let new = ay - i32::from(before_lichun_with_session(&session, ay, m, slon, 8.0).unwrap());
            assert_eq!(new, old, "drift check failed at {y}-{m:02}-{d:02} {h:02}:{mi:02}");
        }
    }

    /// Upstream `test_bc_lichun_drift.py::test_leap_year_december_31_stays_in_year`.
    #[test]
    fn test_bc_lichun_drift_leap_year_december_31_stays_in_year() {
        for (year, expect) in [(2024, "甲辰"), (1896, "丙申"), (1600, "庚子"), (-501, "庚子")] {
            for h in [0, 6, 12, 23] {
                let date = civil::format_display_date(year, 12, 31, '-');
                let time = format!("{h:02}:00:00");
                let ext = extreme_pillars(&json!({"date": date, "time": time})).unwrap();
                assert_eq!(ext["year"], expect, "year={year} h={h}");
            }
        }
    }

    /// Upstream `test_kin_next_civil_day.py`.
    #[test]
    fn test_kin_next_civil_day() {
        let valid = [
            ((1500, 2, 28), (1500, 2, 29)),
            ((1500, 2, 29), (1500, 3, 1)),
            ((1582, 10, 4), (1582, 10, 15)),
            ((1600, 2, 28), (1600, 2, 29)),
            ((1900, 2, 28), (1900, 3, 1)),
            ((2026, 12, 31), (2027, 1, 1)),
            ((1, 1, 1), (1, 1, 2)),
        ];
        for ((y, m, d), expected) in valid {
            assert_eq!(next_civil_day(y, m, d).unwrap(), expected);
        }
        for (y, m, d) in [(2001, 2, 29), (1582, 10, 10), (2026, 4, 31)] {
            assert!(next_civil_day(y, m, d).is_err(), "expected invalid date {y}-{m}-{d}");
        }
    }

    /// Upstream `vendor/test_month_pillar_boundary.py` (all 27 v3.16.1 boundary cases).
    #[test]
    fn test_month_pillar_boundary_all_v3161_cases() {
        let cases: &[(i32, u32, u32, u32, u32, &str, Option<&str>)] = &[
            (2005, 5, 5, 16, 30, "庚辰", None),
            (2005, 5, 5, 18, 0, "辛巳", None),
            (2005, 4, 20, 10, 0, "庚辰", None),
            (2005, 2, 4, 0, 0, "丁丑", Some("甲申")),
            (2005, 2, 4, 23, 0, "戊寅", Some("乙酉")),
            (2027, 2, 4, 3, 15, "辛丑", Some("丙午")),
            (2027, 2, 4, 10, 0, "壬寅", Some("丁未")),
            (2027, 2, 3, 23, 40, "辛丑", Some("丙午")),
            (2026, 2, 4, 4, 1, "己丑", Some("乙巳")),
            (2026, 2, 4, 4, 2, "庚寅", Some("丙午")),
            (2026, 2, 4, 4, 0, "己丑", Some("乙巳")),
            (2005, 5, 5, 17, 52, "庚辰", None),
            (2005, 5, 5, 17, 53, "辛巳", None),
            (2025, 12, 7, 5, 4, "丁亥", None),
            (2025, 12, 7, 5, 5, "戊子", None),
            (1850, 2, 8, 12, 0, "戊寅", Some("庚戌")),
            (1682, 9, 4, 12, 0, "戊申", Some("壬戌")),
            (1785, 6, 10, 12, 0, "壬午", Some("乙巳")),
            (1600, 8, 7, 12, 0, "癸未", Some("庚子")),
            (1917, 12, 7, 12, 0, "辛亥", Some("丁巳")),
            (1917, 12, 8, 0, 0, "辛亥", Some("丁巳")),
            (1917, 12, 8, 0, 2, "壬子", Some("丁巳")),
            (1927, 9, 8, 12, 0, "戊申", Some("丁卯")),
            (1927, 9, 8, 23, 30, "戊申", Some("丁卯")),
            (1927, 9, 9, 0, 6, "己酉", Some("丁卯")),
            (1917, 12, 6, 23, 30, "辛亥", Some("丁巳")),
            (1927, 9, 7, 23, 30, "戊申", Some("丁卯")),
        ];
        for &(y, mo, d, h, mi, want_m, want_y) in cases {
            let date = format!("{y:04}-{mo:02}-{d:02}");
            let time = format!("{h:02}:{mi:02}:00");
            let (got_y, got_m) = if y < 1900 {
                sun_year_month(&date, &time, 8.0).unwrap()
            } else {
                exact_jie_year_month(&date, &time).unwrap().unwrap()
            };
            assert_eq!(got_m, want_m, "{date} {time} month");
            if let Some(wy) = want_y {
                assert_eq!(got_y, wy, "{date} {time} year");
            }
        }
    }

    /// Upstream `test_vendor_hour_pillar_ephem_rounding.py`: odd whole hours in years
    /// `< 1720` and `> 2079` must stay on the exact clock hour branch.
    #[test]
    fn test_vendor_hour_pillar_ephem_rounding() {
        for year in [1, 800, 1500, 1700, 2083, 2099, 5000] {
            for hour in (1u32..23).step_by(2) {
                let date = format!("{year:04}-07-22");
                let time = format!("{hour:02}:30:00");
                let want_branch = ZHI[((hour + 1) / 2 % 12) as usize];
                let cal = compute_calendar(&json!({
                    "date": date, "time": time, "zone": "+08:00", "timeAlg": 1
                }))
                .unwrap();
                let hour_pillar = cal["pillars"]["hour"].as_str().unwrap();
                assert!(
                    hour_pillar.ends_with(want_branch),
                    "compute_calendar {date} {time}: got {hour_pillar}, want branch {want_branch}"
                );
                let ext = extreme_pillars(&json!({"date": date, "time": time})).unwrap();
                let ext_hour = ext["hour"].as_str().unwrap();
                assert!(
                    ext_hour.ends_with(want_branch),
                    "extreme_pillars {date} {time}: got {ext_hour}, want branch {want_branch}"
                );
            }
        }
    }
}
