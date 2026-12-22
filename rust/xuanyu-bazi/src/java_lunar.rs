//! Historical lunar metadata for Java `NongliHelper`, independent of the
//! lunar-javascript UI calendar's AD 1..9999 input domain.
//!
//! Source: v3.12 `astrostudy/jieqi/NongLi.py` and `NongliHelper.java`.
//! New moons and solar terms use the same Swiss root equations and flatlib
//! JD round trips; month numbering, intercalation and day lookup follow the
//! source month table. No recorded chart data is used by this implementation.
use xuanyu_ephe::{civil_calendar, EphemerisSession, SPEED, SWIEPH};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

const MONTHS: [&str; 12] = [
    "正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "冬月", "腊月",
];
const DAYS: [&str; 30] = [
    "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十", "十一", "十二",
    "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十", "廿一", "廿二", "廿三", "廿四",
    "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
];
use crate::bazi_lunar::{BRANCHES, STEMS};
// Source JieQiLon insertion order, seed dates, and jie flags.
const TERMS: [(&str, u32, u32, bool); 24] = [
    ("春分", 3, 20, false),
    ("清明", 4, 4, true),
    ("谷雨", 4, 19, false),
    ("立夏", 5, 5, true),
    ("小满", 5, 20, false),
    ("芒种", 6, 5, true),
    ("夏至", 6, 21, false),
    ("小暑", 7, 6, true),
    ("大暑", 7, 22, false),
    ("立秋", 8, 7, true),
    ("处暑", 8, 23, false),
    ("白露", 9, 7, true),
    ("秋分", 9, 22, false),
    ("寒露", 10, 8, true),
    ("霜降", 10, 23, false),
    ("立冬", 11, 7, true),
    ("小雪", 11, 22, false),
    ("大雪", 12, 6, true),
    ("冬至", 12, 21, false),
    ("小寒", 1, 5, true),
    ("大寒", 1, 20, false),
    ("立春", 2, 2, true),
    ("雨水", 2, 18, false),
    ("惊蛰", 3, 5, true),
];
const TABLE_ZONE: f64 = 8.0;

#[derive(Clone)]
struct Moment {
    jd: f64,
    zero_jd: f64,
    year: i32,
    month: u32,
    date: String,
    time: String,
}
#[derive(Clone)]
struct Month {
    moment: Moment,
    number: usize,
    leap: bool,
    year_ganzi: String,
}
#[derive(Clone)]
struct Term {
    moment: Moment,
    name: &'static str,
    jie: bool,
}
#[derive(Clone)]
struct YearTable {
    months: Vec<Month>,
    terms: Vec<Term>,
}

fn previous_year(year: i32) -> i32 {
    if year == 1 {
        -1
    } else {
        year - 1
    }
}
fn next_year(year: i32) -> i32 {
    if year == -1 {
        1
    } else {
        year + 1
    }
}
fn year_ganzi(year: i32) -> String {
    // jieqiconst.getYearGanZi treats a zero produced by its year-1 expression as AD 1.
    let year = if year == 0 { 1 } else { year };
    let cycle = (civil_calendar::astro_year(year) - 4).rem_euclid(60) as usize;
    format!("{}{}", STEMS[cycle % 10], BRANCHES[cycle % 12])
}
fn jd_roundtrip(jd: f64, zone: f64) -> f64 {
    let local = jd + zone / 24.0;
    let date = local.round_ties_even();
    let time = (local + 0.5 - date) * 24.0;
    date + time / 24.0 - zone / 24.0 - 0.5
}
fn midnight(year: i32, month: u32, day: u32, zone: f64) -> f64 {
    civil_calendar::julday_display(year, month, day, 0.0) + 0.0 / 24.0 - zone / 24.0
}
fn moment(session: &EphemerisSession, jd: f64, zone: f64) -> Moment {
    let local = jd + zone / 24.0;
    let reform = civil_calendar::julday_display(1582, 10, 15, 0.0) - zone / 24.0;
    let (year, month, day, hour, minute, second) = session.ut1_to_utc(local, jd >= reform);
    let year = civil_calendar::display_year(year);
    Moment {
        jd,
        zero_jd: local.round_ties_even() + 0.0 / 24.0 - zone / 24.0 - 0.5,
        year,
        month,
        date: format!("{year:02}-{month:02}-{day:02}"),
        time: format!("{hour:02}:{minute:02}:{:02}", second as i64),
    }
}
fn new_moon(session: &EphemerisSession, seed: f64, zone: f64) -> Result<Moment, String> {
    let mut jd = seed;
    for _ in 0..64 {
        let sun = session.planet(jd, 0, SWIEPH | SPEED)?;
        let moon = session.planet(jd, 1, SWIEPH | SPEED)?;
        let delta = (sun[0] - moon[0] + 180.0).rem_euclid(360.0) - 180.0 + 1.0 / 7200.0;
        if moon[3] <= 0.0 {
            return Err("Historical new moon has nonpositive speed".into());
        }
        jd = jd_roundtrip(jd + delta / moon[3], zone);
        if delta.abs() <= 0.0003 {
            return Ok(moment(session, jd, zone));
        }
    }
    Err("Historical new moon did not converge".into())
}
fn term(session: &EphemerisSession, year: i32, index: usize, zone: f64) -> Result<Term, String> {
    let (name, month, day, jie) = TERMS[index];
    let (solved, _) = approach_term(session, midnight(year, month, day, zone), index, zone)?;
    Ok(Term {
        moment: moment(session, solved.jd, zone),
        name,
        jie,
    })
}

/// A source-algorithm solar term for the BaZi birth-window reconstruction.
/// Indices follow `BirthJieQi.py`'s `JieQi` array (春分 = 0, 清明 = 1).
#[derive(Clone, Debug)]
pub struct BirthWindowTerm {
    pub index: usize,
    pub jd: f64,
    pub jie: bool,
    /// `jieqiconst.cnTimeRounded`: the display stamp uses a half-second
    /// adjustment and source calendar formatting; the raw JD is unchanged.
    pub time: String,
}

fn approach_term(
    session: &EphemerisSession,
    seed_jd: f64,
    index: usize,
    zone: f64,
) -> Result<(BirthWindowTerm, (i32, u32)), String> {
    let (_, _, _, jie) = TERMS
        .get(index)
        .copied()
        .ok_or("Invalid solar term index")?;
    let target = index as f64 * 15.0;
    let mut jd = seed_jd;
    for _ in 0..64 {
        let sun = session.planet(jd, 0, SWIEPH | SPEED)?;
        let delta = (target - sun[0] + 180.0).rem_euclid(360.0) - 180.0;
        if sun[3] <= 0.0 {
            return Err("Birth solar term has nonpositive speed".into());
        }
        jd = jd_roundtrip(jd + delta / sun[3], zone);
        if delta.abs() <= 0.0003 {
            let display = moment(session, jd_roundtrip(jd + 0.5 / 86400.0, zone), zone);
            let term = BirthWindowTerm {
                index,
                jd,
                jie,
                time: format!("{} {}", display.date, display.time),
            };
            return Ok((term, (display.year, display.month)));
        }
    }
    Err(format!(
        "Birth solar term {} did not converge",
        TERMS[index].0
    ))
}

/// Source `BirthJieQi.approach` for a single term seeded by its original
/// `jieqiconst.JieQiLon` date. Historical years use the no-year-zero scheme;
/// indices start at 春分 = 0. The returned JD is unadjusted UTC.
pub fn birth_source_term(year: i32, index: usize, zone: f64) -> Result<BirthWindowTerm, String> {
    if !zone.is_finite() {
        return Err("Invalid birth solar-term input".into());
    }
    let (_, month, day, _) = TERMS
        .get(index)
        .copied()
        .ok_or("Invalid solar term index")?;
    // The pre-existing historical lunar table uses Aug 23; the current
    // BirthJieQi/jieqiconst source seeds 处暑 from Aug 22. Preserve the former
    // table's behavior while using the actual source seed for this API.
    let day = if index == 10 { 22 } else { day };
    let session = EphemerisSession::new(None)?;
    let (term, _) = approach_term(&session, midnight(year, month, day, zone), index, zone)?;
    Ok(term)
}

/// Reproduce the original Python `BirthJieQi.compute` unadjusted eight-term
/// window and its extension until the supplied input time has four terms on
/// both sides. Java applies its latitude adjustment only after this step.
pub fn birth_term_window(
    year: i32,
    month: u32,
    zone: f64,
    birth_jd: f64,
) -> Result<Vec<BirthWindowTerm>, String> {
    if !(1..=12).contains(&month) || !zone.is_finite() || !birth_jd.is_finite() {
        return Err("Invalid birth solar-term window input".into());
    }
    let session = EphemerisSession::new(None)?;
    let month_term_index = (19 + 2 * (month as usize - 1)) % 24;
    let start = (month_term_index + 22) % 24;
    let mut window = Vec::with_capacity(9);
    let (mut seed_year, mut last_month) = (year, month);
    let mut crossed_year = false;
    for offset in 0..8 {
        let index = (start + offset) % 24;
        let (_, term_month, term_day, _) = TERMS[index];
        let term_day = if index == 10 { 22 } else { term_day };
        // BirthJieQi seeds the next term from the previous term's rounded
        // civil date until the December-to-January transition happens once.
        if !crossed_year && term_month == 1 && (month == 12 || last_month == 12) {
            seed_year = next_year(seed_year);
            crossed_year = true;
        }
        if month == 1 && term_month == 12 {
            seed_year = previous_year(year);
        }
        let (term, rounded_year_month) = approach_term(
            &session,
            midnight(seed_year, term_month, term_day, zone),
            index,
            zone,
        )?;
        if !crossed_year {
            (seed_year, last_month) = rounded_year_month;
        }
        window.push(term);
    }
    window.sort_by(|a, b| a.jd.total_cmp(&b.jd));
    let mut guard = 0;
    while window.iter().filter(|term| term.jd <= birth_jd).count() < 4 && guard < 30 {
        let first = window.first().ok_or("Empty birth solar-term window")?;
        let index = (first.index + 23) % 24;
        let seed = jd_roundtrip(first.jd - 15.2, zone);
        let (term, _) = approach_term(&session, seed, index, zone)?;
        window.insert(0, term);
        guard += 1;
    }
    while window.iter().filter(|term| term.jd > birth_jd).count() < 4 && guard < 30 {
        let last = window.last().ok_or("Empty birth solar-term window")?;
        let index = (last.index + 1) % 24;
        let seed = jd_roundtrip(last.jd + 15.2, zone);
        let (term, _) = approach_term(&session, seed, index, zone)?;
        window.push(term);
        guard += 1;
    }
    Ok(window)
}

fn lunar_new_moons(
    session: &EphemerisSession,
    previous: i32,
    previous_winter: &Term,
    zone: f64,
) -> Result<Vec<Moment>, String> {
    let first = moment(
        session,
        jd_roundtrip(midnight(previous, 12, 21, zone) - 30.0, zone),
        zone,
    );
    let date = civil_calendar::parse_date(&first.date, 1)?;
    let mut moons = vec![new_moon(
        session,
        midnight(civil_calendar::display_year(date.0), date.1, date.2, zone),
        zone,
    )?];
    for index in 0..15 {
        let seed = moment(
            session,
            jd_roundtrip(moons.last().unwrap().jd + 29.0, zone),
            zone,
        );
        let date = civil_calendar::parse_date(&seed.date, 1)?;
        let Ok(next) = new_moon(
            session,
            midnight(civil_calendar::display_year(date.0), date.1, date.2, zone),
            zone,
        ) else {
            // NongLi.compute keeps the moons already found at the ephemeris boundary.
            break;
        };
        if index == 0 && next.date == previous_winter.moment.date {
            moons.clear();
        }
        moons.push(next);
    }
    moons.sort_by(|a, b| a.jd.total_cmp(&b.jd));
    Ok(moons)
}

/// Unlabeled new moons used by `NongLi.compute`, before its month/qi logic.
/// This preserves the reference 16-step seed sequence and its conditional
/// first-entry removal, so consumers can implement north/south labeling.
pub fn source_new_moons(year: i32, zone: f64) -> Result<Vec<Value>, String> {
    if year == 0 || !(-13_000..=16_799).contains(&year) || !zone.is_finite() {
        return Err("Historical lunar year outside ephemeris domain".into());
    }
    let session = EphemerisSession::new(None)?;
    let previous = previous_year(year);
    let previous_winter = term(&session, previous, 18, zone)?;
    let moons = lunar_new_moons(&session, previous, &previous_winter, zone)?;
    Ok(moons
        .iter()
        .map(|m| {
            json!({"date":m.date, "time":m.time, "jd":m.jd,
        "zeroJd":m.zero_jd, "year":m.year, "ad":if m.year < 0 {-1} else {1}})
        })
        .collect())
}
fn has_qi(first: &Moment, next: &Moment, qi: &[Term], start: usize) -> (usize, bool) {
    for (index, term) in qi.iter().enumerate().skip(start) {
        if first.zero_jd <= term.moment.zero_jd && term.moment.zero_jd < next.zero_jd {
            return (index + 1, true);
        }
        if term.moment.zero_jd >= next.zero_jd {
            return if index == 0 {
                (0, true)
            } else {
                (index, false)
            };
        }
    }
    (0, true)
}
fn compute_year(year: i32, zone: f64) -> Result<YearTable, String> {
    if year == 0 || !(-13_000..=16_799).contains(&year) {
        return Err("Historical lunar year outside ephemeris domain".into());
    }
    let session = EphemerisSession::new(None)?;
    let previous = previous_year(year);
    let previous_winter = term(&session, previous, 18, zone)?;
    let mut terms = (0..24)
        .map(|index| term(&session, year, index, zone))
        .collect::<Result<Vec<_>, _>>()?;
    terms.sort_by(|a, b| a.moment.jd.total_cmp(&b.moment.jd));
    let winter = terms
        .iter()
        .find(|term| term.name == "冬至")
        .ok_or("Winter solstice missing")?;
    let mut qi = vec![previous_winter.clone()];
    qi.extend(terms.iter().filter(|term| !term.jie).cloned());
    let moons = lunar_new_moons(&session, previous, &previous_winter, zone)?;
    let start = moons
        .iter()
        .rposition(|moon| moon.zero_jd <= previous_winter.moment.zero_jd)
        .ok_or("Previous winter missing from lunar table")?;
    let end = moons
        .iter()
        .rposition(|moon| moon.zero_jd <= winter.moment.zero_jd)
        .ok_or("Winter missing from lunar table")?;
    // The final observed new moon can be the start of the winter-solstice month.
    if end <= start {
        return Err("Historical lunar table does not bracket winter solstices".into());
    }
    let mut months: Vec<Month> = moons
        .into_iter()
        .map(|moment| Month {
            moment,
            number: 0,
            leap: false,
            year_ganzi: String::new(),
        })
        .collect();
    months[end].number = 11;
    let no_leap = end - 1 - start != 12;
    let mut found_leap = false;
    let mut month_index = 10;
    let mut qi_index = 0;
    for index in start..end {
        if !no_leap {
            let (next_qi, present) = has_qi(
                &months[index].moment,
                &months[index + 1].moment,
                &qi,
                qi_index,
            );
            if !present && !found_leap {
                months[index].leap = true;
                month_index = (month_index + 11) % 12;
                found_leap = true;
            }
            qi_index = next_qi;
        }
        months[index].number = month_index + 1;
        month_index = (month_index + 1) % 12;
    }
    if start > 0 {
        months[start - 1].number = (months[start].number + 10) % 12 + 1;
    }
    // v3.16.1 NongLi.py:computeYearGanZi — lunar year changes at non-leap 正月
    // rather than hardcoded `index < 3 && (冬月 | 腊月)`, fixing far-BC drift
    // (< 3200 BC) and AD 1 Jan 腊月 (skipping year 0 -> 1 BC).
    let zheng: Vec<usize> = months
        .iter()
        .enumerate()
        .filter(|(_, m)| m.number == 1 && !m.leap)
        .map(|(i, _)| i)
        .collect();
    let civil_years: Vec<i32> = months.iter().map(|m| m.moment.year).collect();
    for (index, month) in months.iter_mut().enumerate() {
        let label_year = if let Some(&prior) = zheng.iter().rev().find(|&&k| k <= index) {
            civil_years[prior]
        } else if let Some(&first_idx) = zheng.first() {
            previous_year(civil_years[first_idx])
        } else {
            civil_years[index]
        };
        month.year_ganzi = year_ganzi(label_year);
    }
    let first = months
        .iter()
        .position(|month| month.number == 11)
        .ok_or("Lunar winter month missing")?;
    let last = (first..months.len())
        .find(|&index| index > 10 && months[index].number == 11)
        .ok_or("Next lunar winter month missing")?;
    Ok(YearTable {
        months: months[first..=last].to_vec(),
        terms,
    })
}
fn year_table(year: i32) -> Result<YearTable, String> {
    static CACHE: OnceLock<Mutex<HashMap<i32, YearTable>>> = OnceLock::new();
    let cache = CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    if let Some(table) = cache
        .lock()
        .map_err(|_| "Historical lunar cache lock poisoned")?
        .get(&year)
        .cloned()
    {
        return Ok(table);
    }
    let table = compute_year(year,TABLE_ZONE)?;
    let mut cached = cache
        .lock()
        .map_err(|_| "Historical lunar cache lock poisoned")?;
    if cached.len() >= 128 {
        cached.clear();
    }
    cached.insert(year, table.clone());
    Ok(table)
}

/// Source NongLi whole-year month table, including the solstices that bracket
/// it. Custom zones are calculated in that zone; Java's Beijing cache and
/// `for_date` semantics remain independent of this public view.
pub fn year_calendar(year:i32,zone:&str)->Result<Value,String>{
    let sign=if zone.starts_with('-'){-1.0}else{1.0};
    let fields=zone.trim_start_matches(['+','-']).split(':').collect::<Vec<_>>();
    let hour=fields.first().ok_or("Missing lunar zone")?.parse::<f64>().map_err(|_|"Invalid lunar zone")?;
    let minute=fields.get(1).unwrap_or(&"0").parse::<f64>().map_err(|_|"Invalid lunar zone")?;
    let offset=sign*(hour+minute/60.0);
    if !offset.is_finite()||hour>24.0||!(0.0..60.0).contains(&minute){return Err("Invalid lunar zone".into());}
    let table=if offset==TABLE_ZONE{year_table(year)?}else{compute_year(year,offset)?};
    let session=EphemerisSession::new(None)?;
    let previous=term(&session,previous_year(year),18,offset)?;
    let winter=table.terms.iter().find(|item|item.name=="冬至").ok_or("Winter solstice missing")?;
    let stamp=|value:&Moment|{let rounded=moment(&session,value.jd+0.5/86400.0,offset);json!({"date":value.date,"time":rounded.time,"jd":value.jd})};
    let months=table.months.iter().map(|item|json!({"date":item.moment.date,"time":item.moment.time,"jd":item.moment.jd,"name":MONTHS[item.number-1],"leap":item.leap})).collect::<Vec<_>>();
    Ok(json!({"months":months,"dongzi":stamp(&winter.moment),"prevDongzi":stamp(&previous.moment)}))
}

/// Complete computational data needed by the source `/jieqi/nongli` view.
/// Unlike `year_calendar`, includes each original month-year label and both
/// the exact and half-second-rounded winter-solstice display moments.
pub fn year_calendar_source(year: i32, zone: &str) -> Result<Value, String> {
    let sign = if zone.starts_with('-') { -1.0 } else { 1.0 };
    let fields = zone
        .trim_start_matches(['+', '-'])
        .split(':')
        .collect::<Vec<_>>();
    let hour = fields
        .first()
        .ok_or("Missing lunar zone")?
        .parse::<f64>()
        .map_err(|_| "Invalid lunar zone")?;
    let minute = fields
        .get(1)
        .unwrap_or(&"0")
        .parse::<f64>()
        .map_err(|_| "Invalid lunar zone")?;
    let offset = sign * (hour + minute / 60.0);
    if !offset.is_finite() || hour > 24.0 || !(0.0..60.0).contains(&minute) {
        return Err("Invalid lunar zone".into());
    }
    let table = if offset == TABLE_ZONE {
        year_table(year)?
    } else {
        compute_year(year, offset)?
    };
    let session = EphemerisSession::new(None)?;
    let previous = term(&session, previous_year(year), 18, offset)?;
    let winter = table
        .terms
        .iter()
        .find(|item| item.name == "冬至")
        .ok_or("Winter solstice missing")?;
    let stamp = |value: &Moment| {
        let rounded = moment(
            &session,
            jd_roundtrip(value.jd + 0.5 / 86400.0, offset),
            offset,
        );
        json!({"date": value.date, "time": value.time, "roundedDate": rounded.date,
            "roundedTime": rounded.time, "jd": value.jd, "year": value.year})
    };
    let months = table
        .months
        .iter()
        .map(|item| {
            json!({
                "date": item.moment.date, "time": item.moment.time, "jd": item.moment.jd,
                "name": MONTHS[item.number - 1], "leap": item.leap,
                "year": item.year_ganzi, "ad": if item.moment.year < 0 { -1 } else { 1 },
            })
        })
        .collect::<Vec<_>>();
    Ok(
        json!({"months": months, "dongzi": stamp(&winter.moment), "prevDongzi": stamp(&previous.moment)}),
    )
}

/// Java's lunar day is selected by the local civil date against the Beijing
/// month table. The source uses the instant only in its +08:00 boundary probe.
pub fn for_date(date: &str, zone: &str) -> Result<Value, String> {
    lookup_date(date, zone, false)
}

/// NongliHelper resolves the clock label's Julian day even for Java dates
/// in the Gregorian reform gap. Keep the raw label for day-specific matches.
pub fn for_java_clock_date(date: &str, zone: &str) -> Result<Value, String> {
    lookup_date(date, zone, true)
}

fn lookup_date(date: &str, zone: &str, allow_reform_gap: bool) -> Result<Value, String> {
    let (astro_year, month, day) = civil_calendar::parse_date(date, 1)?;
    let year = civil_calendar::display_year(astro_year);
    let reform_gap = allow_reform_gap && year == 1582 && month == 10 && (5..=14).contains(&day);
    if !reform_gap && !civil_calendar::ymd_valid(year, month, day) {
        return Err("Invalid historical lunar date".into());
    }
    let sign = if zone.starts_with('-') { -1.0 } else { 1.0 };
    let fields = zone
        .trim_start_matches(['+', '-'])
        .split(':')
        .collect::<Vec<_>>();
    let zone_hours = sign
        * (fields
            .first()
            .ok_or("Missing lunar zone")?
            .parse::<f64>()
            .map_err(|_| "Invalid lunar zone")?
            + fields
                .get(1)
                .unwrap_or(&"0")
                .parse::<f64>()
                .map_err(|_| "Invalid lunar zone")?
                / 60.0);
    let date_jd = midnight(year, month, day, zone_hours);
    let canonical = format!("{year:02}-{month:02}-{day:02}");
    let current = year_table(year)?;
    let next = year_table(next_year(year))?;
    let mut selected = None;
    for table in [&current, &next] {
        let mut candidate = None;
        for (index, entry) in table.months.iter().enumerate() {
            let (y, m, d) = civil_calendar::parse_date(&entry.moment.date, 1)?;
            let mut delta = date_jd - midnight(civil_calendar::display_year(y), m, d, zone_hours);
            candidate = Some((index, delta));
            if delta < 30.0 {
                if delta >= 28.0 && index + 1 < table.months.len() {
                    let following = &table.months[index + 1];
                    let next_jd = if zone_hours == TABLE_ZONE {
                        following.moment.jd
                    } else {
                        let (y, m, d) = civil_calendar::parse_date(&following.moment.date, 1)?;
                        midnight(civil_calendar::display_year(y), m, d, zone_hours)
                    };
                    delta = date_jd - next_jd;
                    if delta.abs() < 1.0 {
                        candidate = Some((index + 1, delta));
                    } else {
                        candidate = Some((index, delta));
                    }
                }
                break;
            }
        }
        if let Some((index, delta)) = candidate {
            if delta < 30.0 {
                selected = Some((&table.months[index], delta));
                break;
            }
        }
    }
    let (entry, mut delta) =
        selected.ok_or("Historical lunar date outside computed month tables")?;
    if delta < 0.0 {
        let (y, m, d) = civil_calendar::parse_date(&entry.moment.date, 1)?;
        delta = date_jd - midnight(civil_calendar::display_year(y), m, d, zone_hours);
    }
    let mut day_number = (delta + 0.5) as i64;
    let mut month_number = entry.number;
    if (0..30).contains(&day_number) {
        day_number += 1;
    } else if day_number < 0 {
        // Match Java NongliHelper.java:706-711 when far-BC dates precede the
        // year table's first 冬月 (e.g. -12000-01-15 before drifted March 冬至).
        let n = (entry.number + 10) % 12;
        month_number = n + 1;
    }
    if !(1..=12).contains(&month_number) || day_number > 30 {
        return Err("Historical lunar month/day lookup failed".into());
    }
    let day_value = if (1..=30).contains(&day_number) {
        json!(DAYS[day_number as usize - 1])
    } else {
        Value::Null
    };
    let on_new_moon = entry.moment.date == canonical;
    let clock = if zone_hours == TABLE_ZONE {
        entry.moment.time.clone()
    } else {
        format!("{}（北京时间）", entry.moment.time)
    };
    // v3.17.0 NongliHelper.getJieqiSpan: merge 3 adjacent years [prev, year, next]
    // (skipping year 0) sorted by jd so Julian-era late-Dec Xiaohan (AD 999..1581)
    // and remote-BC January Dongzhi (< ~1450 BC) are always found for both
    // `jieqi` (on-day term) and `jieqiAtDayStart`.
    // Load `prev_table` BEFORE acquiring `EphemerisSession` (global non-reentrant mutex).
    let prev_table = year_table(previous_year(year)).ok();
    let mut span_terms: Vec<&Term> = Vec::with_capacity(72);
    if let Some(ref prev) = prev_table {
        span_terms.extend(prev.terms.iter());
    }
    span_terms.extend(current.terms.iter());
    span_terms.extend(next.terms.iter());
    span_terms.sort_by(|a, b| a.moment.jd.total_cmp(&b.moment.jd));
    let day_start_term = span_terms
        .iter()
        .copied()
        .filter(|t| t.moment.jd < date_jd)
        .max_by(|a, b| a.moment.jd.total_cmp(&b.moment.jd));
    // Jieqi display follows the birth zone, while lunar month numbering stays Beijing based.
    let session = EphemerisSession::new(None)?;
    let on_term = span_terms.iter().copied().find(|term| {
        moment(&session, term.moment.jd + 0.5 / 86400.0, zone_hours).date == canonical
    });
    let (jieqi, jieqi_time, jieqi_jdn) = match on_term {
        Some(term) => {
            let stamp = moment(&session, term.moment.jd + 0.5 / 86400.0, zone_hours);
            (
                json!(term.name),
                json!(format!("{} {}", stamp.date, stamp.time)),
                json!(term.moment.jd),
            )
        }
        None => (Value::Null, Value::Null, json!(0.0)),
    };
    let (jieqi_at_day_start, jieqi_at_day_start_time) = match day_start_term {
        Some(term) => {
            let stamp = moment(
                &session,
                jd_roundtrip(term.moment.jd + 0.5 / 86400.0, zone_hours),
                zone_hours,
            );
            (
                json!(term.name),
                json!(format!("{} {}", stamp.date, stamp.time)),
            )
        }
        None => (Value::Null, Value::Null),
    };
    Ok(
        json!({"yearGZByLunar":entry.year_ganzi,"month":MONTHS[month_number-1],"monthNum":month_number,"day":day_value,"dayNum":day_number,"leap":entry.leap,
        "moonJdn":if on_new_moon { json!(entry.moment.jd) } else {json!(0.0)},"moonTime":if on_new_moon {json!(clock)} else {Value::Null},
        "jieqi":jieqi,"jieqiTime":jieqi_time,"jieqiJdn":jieqi_jdn,
        "jieqiAtDayStart":jieqi_at_day_start,"jieqiAtDayStartTime":jieqi_at_day_start_time}),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Upstream `test_bc_lichun_drift.py::test_lunar_year_label_starts_at_zhengyue`.
    #[test]
    fn test_lunar_year_label_starts_at_zhengyue() {
        let m8000 = year_calendar_source(-8000, "+08:00").unwrap();
        let row = m8000["months"]
            .as_array()
            .unwrap()
            .iter()
            .find(|m| m["date"] == "-8000-03-19")
            .expect("-8000-03-19 row");
        assert_eq!(row["name"], "腊月");
        assert_eq!(row["leap"], false);
        assert_eq!(row["year"], "庚子");

        let m1 = year_calendar_source(1, "+08:00").unwrap();
        let row1 = m1["months"]
            .as_array()
            .unwrap()
            .iter()
            .find(|m| m["date"] == "01-01-13")
            .expect("01-01-13 row");
        assert_eq!(row1["name"], "腊月");
        assert_eq!(row1["leap"], false);
        assert_eq!(row1["year"], "庚申");

        let m2026 = year_calendar_source(2026, "+08:00").unwrap();
        let months = m2026["months"].as_array().unwrap();
        assert!(months.iter().any(|m| m["name"] == "腊月" && m["year"] == "乙巳"));
        assert!(months.iter().any(|m| m["name"] == "正月" && m["year"] == "丙午"));
        for m in months {
            if m["name"] == "正月" {
                break;
            }
            assert_eq!(m["year"], "乙巳", "month before 正月 in 2026: {m}");
        }
    }

    /// Upstream `NongliJieqiAtDayStartTest.java` (historical `java_lunar` path).
    #[test]
    fn test_java_lunar_jieqi_at_day_start_bc() {
        let mid = for_date("-500-03-05", "+08:00").unwrap();
        assert_eq!(mid["jieqiAtDayStart"], "雨水");
        assert!(mid["jieqiAtDayStartTime"]
            .as_str()
            .unwrap()
            .starts_with("-500-02-24 "));

        let day = for_date("-500-02-24", "+08:00").unwrap();
        assert_eq!(day["jieqiAtDayStart"], "立春");
        assert_eq!(day["jieqi"], "雨水");
        assert!(day["jieqiTime"]
            .as_str()
            .unwrap()
            .starts_with("-500-02-24 09:59"));
    }
}
