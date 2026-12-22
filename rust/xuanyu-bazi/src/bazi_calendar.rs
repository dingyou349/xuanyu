//! Calendar foundation ported from reference BaZi/BaZiHelper/BaZiDirect.
//! Solar terms use native Swiss 2.10.03, while apparent solar time deliberately
//! uses the reference Java NOAA series and Java's integer-second rounding.
//! No interpretation, deity, strength, or favorable-element claims are made.
use xuanyu_ephe as ephemeris;
use xuanyu_ephe::{EphemerisSession, SPEED, SWIEPH};
use serde_json::{json, Value};

use crate::bazi_lunar::{BRANCHES, STEMS};
// Names, seed month/day, and ord are from reference jieqiconst.JieQiLon.
const TERMS: [(&str, u32, u32); 12] = [
    ("立春", 2, 3),
    ("惊蛰", 3, 5),
    ("清明", 4, 4),
    ("立夏", 5, 5),
    ("芒种", 6, 5),
    ("小暑", 7, 6),
    ("立秋", 8, 7),
    ("白露", 9, 7),
    ("寒露", 10, 8),
    ("立冬", 11, 7),
    ("大雪", 12, 6),
    ("小寒", 1, 5),
];
const REFORM_JD: f64 = 2299160.5;

#[derive(Clone, Copy, Debug)]
struct CivilTime {
    // Historical display years: BC 1 = -1, and there is no year zero.
    year: i32,
    month: u32,
    day: u32,
    hour: u32,
    minute: u32,
    second: u32,
}

impl CivilTime {
    fn astronomical_year(self) -> i32 {
        if self.year < 0 {
            self.year + 1
        } else {
            self.year
        }
    }
    fn gregorian(self) -> bool {
        (self.year, self.month, self.day) >= (1582, 10, 15)
    }
    fn jd(self, zone: f64) -> f64 {
        let hours = self.hour as f64 + self.minute as f64 / 60.0 + self.second as f64 / 3600.0;
        // Keep the addition order used by reference flatlib Datetime.
        ephemeris::julian_day(
            self.astronomical_year(),
            self.month,
            self.day,
            0.0,
            self.gregorian(),
        ) + hours / 24.0
            - zone / 24.0
    }
    fn date_jdn(self) -> i64 {
        (ephemeris::julian_day(
            self.astronomical_year(),
            self.month,
            self.day,
            0.0,
            self.gregorian(),
        ) + 0.5)
            .floor() as i64
    }
    fn text(self) -> String {
        format!(
            "{:02}-{:02}-{:02} {:02}:{:02}:{:02}",
            self.year, self.month, self.day, self.hour, self.minute, self.second
        )
    }
}

fn number(value: &Value) -> Option<f64> {
    value
        .as_f64()
        .or_else(|| value.as_str().and_then(|s| s.trim().parse().ok()))
        .filter(|n| n.is_finite())
}

fn integer(value: Option<&Value>, default: i64, name: &str) -> Result<i64, String> {
    match value.filter(|v| !v.is_null()) {
        None => Ok(default),
        Some(v) => {
            let n = number(v).ok_or_else(|| format!("Invalid {name}"))?;
            if n.fract() != 0.0 || n.abs() > i32::MAX as f64 {
                return Err(format!("Invalid {name}"));
            }
            Ok(n as i64)
        }
    }
}

fn switch(value: Option<&Value>, default: bool, name: &str) -> Result<bool, String> {
    match value.filter(|v| !v.is_null()) {
        None => Ok(default),
        Some(Value::Bool(b)) => Ok(*b),
        Some(v) => match v.as_str().map(|s| s.trim().to_ascii_lowercase()).as_deref() {
            Some("true" | "yes" | "on") => Ok(true),
            Some("false" | "no" | "off") => Ok(false),
            _ => match number(v) {
                Some(0.0) => Ok(false),
                Some(1.0) => Ok(true),
                _ => Err(format!("Invalid {name}")),
            },
        },
    }
}

fn parse_zone(value: Option<&Value>) -> Result<f64, String> {
    let zone = match value.filter(|v| !v.is_null()) {
        None => return Err("Bazi calendar requires zone".into()),
        Some(Value::Number(n)) => n.as_f64().ok_or("Invalid zone")?,
        Some(Value::String(s)) => {
            if s.trim().is_empty() {
                return Err("Invalid zone".into());
            }
            let upper = s.trim().to_ascii_uppercase();
            let raw = upper
                .strip_prefix("UTC")
                .or_else(|| upper.strip_prefix("GMT"))
                .unwrap_or(&upper)
                .trim();
            if raw.is_empty() || raw == "Z" {
                0.0
            } else if let Some((h, m)) = raw.split_once(':') {
                let hour: f64 = h.parse().map_err(|_| "Invalid zone")?;
                let minute: f64 = m.parse().map_err(|_| "Invalid zone")?;
                if minute < 0.0 || minute >= 60.0 || hour.fract() != 0.0 || minute.fract() != 0.0 {
                    return Err("Invalid zone".into());
                }
                let sign = if raw.starts_with('-') { -1.0 } else { 1.0 };
                sign * (hour.abs() + minute / 60.0)
            } else {
                raw.parse().map_err(|_| "Invalid zone")?
            }
        }
        _ => return Err("Invalid zone".into()),
    };
    // 时区上限：旧链路（Python `flatlib/datetime.py:151-160` 的 `Time(utcoffset)` +
    // `Datetime.jd = time/24 - utcoffset/24`）对偏移没有任何范围限制，`+19:59` 这类
    // 「超过 14 小时」的请求在金标 `pc-operations/zone:+19:59`、`metadata:0|1|2` 里
    // 都是正常 200。原先这里卡 14 小时会让 4 例 pc 用例 400。改为只拒绝非有限值与
    // 超过一整天（±24h）的荒谬值，实际时区与旧链路能算的区间全部放行。
    if !zone.is_finite() || zone.abs() > 24.0 {
        return Err("Invalid zone: expected UTC offset within 24 hours".into());
    }
    Ok(zone)
}

fn coordinate(value: Option<&Value>, limit: f64, name: &str) -> Result<f64, String> {
    let value = match value.filter(|v| !v.is_null()) {
        Some(v) => v,
        None => return Err(format!("Bazi calendar requires {name} or GPS {name}")),
    };
    let result = if let Some(n) = value.as_f64() {
        n
    } else if let Some(s) = value.as_str() {
        let lower = s.trim().to_ascii_lowercase();
        // Java PositionUtility parses the direction suffix as one numeric
        // minute field. A seconds suffix such as "23:45" fails Double.parseDouble
        // and becomes zero; the Python chart parser has a separate DMS policy.
        if let Some((index, direction)) = lower.char_indices().find(|(_, c)| matches!(c, 'e' | 'w' | 'n' | 's')) {
            let degrees = lower[..index].parse::<f64>().unwrap_or(0.0);
            let minutes = lower[index + 1..].parse::<f64>().unwrap_or(0.0);
            let parsed = (degrees + minutes / 60.0) * if matches!(direction, 'w' | 's') { -1.0 } else { 1.0 };
            if !parsed.is_finite() || parsed.abs() > limit {
                return Err(format!("Invalid {name}: coordinate outside ±{limit} degrees"));
            }
            return Ok(parsed);
        }
        let dms = lower
            .chars()
            .any(|c| matches!(c, 'e' | 'w' | 'n' | 's' | '°' | '\'' | '"' | '′' | '″'));
        if dms {
            let negative = lower.starts_with('-') || lower.contains('w') || lower.contains('s');
            let cleaned: String = lower
                .chars()
                .map(|c| {
                    if matches!(
                        c,
                        'e' | 'w' | 'n' | 's' | '°' | 'd' | '\'' | '"' | '′' | '″' | ':'
                    ) {
                        ' '
                    } else {
                        c
                    }
                })
                .collect();
            let values: Result<Vec<f64>, _> = cleaned.split_whitespace().map(str::parse).collect();
            let values = values.map_err(|_| format!("Invalid {name}"))?;
            if values.is_empty() || values.len() > 3 || values.iter().any(|v| !v.is_finite()) {
                return Err(format!("Invalid {name}"));
            }
            let degrees = values[0].abs();
            let minutes = values.get(1).copied().unwrap_or(0.0);
            let seconds = values.get(2).copied().unwrap_or(0.0);
            if !(0.0..60.0).contains(&minutes) || !(0.0..60.0).contains(&seconds) {
                return Err(format!("Invalid {name}"));
            }
            (degrees + minutes / 60.0 + seconds / 3600.0) * if negative { -1.0 } else { 1.0 }
        } else {
            lower.parse().map_err(|_| format!("Invalid {name}"))?
        }
    } else {
        return Err(format!("Invalid {name}"));
    };
    if !result.is_finite() || result.abs() > limit {
        return Err(format!(
            "Invalid {name}: coordinate outside ±{limit} degrees"
        ));
    }
    Ok(result)
}

fn parse_birth(params: &Value) -> Result<CivilTime, String> {
    let date = params
        .get("date")
        .and_then(Value::as_str)
        .ok_or("Bazi calendar requires date")?
        .trim();
    let signed = date.starts_with('-');
    let date = date.trim_start_matches(['+', '-']);
    let parts: Vec<&str> = date.split(['-', '/']).collect();
    if parts.len() != 3 {
        return Err("Invalid date: expected year-month-day".into());
    }
    let positive_year: i32 = parts[0].parse().map_err(|_| "Invalid date year")?;
    let source_calendar = params["_sourcePerChartCalendar"] == true;
    if positive_year < 0 || positive_year == 0 && !source_calendar {
        return Err("Invalid date year: historical dates have no year zero".into());
    }
    let ad = integer(params.get("ad"), 1, "ad")?;
    // Reference controllers encode every explicitly non-1 era as BC,
    // including the older ad=0 selector, before invoking the model.
    let year = if signed || ad != 1 {
        -positive_year
    } else {
        positive_year
    };
    let month: u32 = parts[1].parse().map_err(|_| "Invalid date month")?;
    let day: u32 = parts[2].parse().map_err(|_| "Invalid date day")?;
    let time = params
        .get("time")
        .and_then(Value::as_str)
        .ok_or("Bazi calendar requires time")?;
    let times: Result<Vec<u32>, _> = time.split(':').map(str::parse).collect();
    let times = times.map_err(|_| "Invalid time")?;
    if !(2..=3).contains(&times.len()) {
        return Err("Invalid time: expected HH:MM[:SS]".into());
    }
    let birth = CivilTime {
        year,
        month,
        day,
        hour: times[0],
        minute: times[1],
        second: times.get(2).copied().unwrap_or(0),
    };
    let ay = birth.astronomical_year();
    let leap = if birth.gregorian() {
        ay.rem_euclid(4) == 0 && (ay.rem_euclid(100) != 0 || ay.rem_euclid(400) == 0)
    } else {
        ay.rem_euclid(4) == 0
    };
    let maximum = match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            if leap {
                29
            } else {
                28
            }
        }
        _ => 0,
    };
    if day == 0 || day > maximum {
        return Err("Invalid date: day does not exist in the selected historical calendar".into());
    }
    if !source_calendar && (year, month, day) >= (1582, 10, 5) && (year, month, day) <= (1582, 10, 14) {
        return Err(
            "Invalid date: skipped Gregorian reform dates 1582-10-05 through 1582-10-14".into(),
        );
    }
    if birth.hour > 23 || birth.minute > 59 || birth.second > 59 {
        return Err("Invalid time: hours 0–23, minutes and seconds 0–59 required".into());
    }
    Ok(birth)
}

fn civil_from_jd(jd: f64, zone: f64, source_zone: &Value) -> Result<CivilTime, String> {
    let local = jd + zone / 24.0;
    let gregorian = local >= REFORM_JD;
    if jd < crate::calendar_engine::JAVA_CALENDAR_CUTOVER || !gregorian {
        // Java JdnHelper sends historical dates through the Swiss/flatlib
        // conversion, whose seconds truncate rather than round. Reuse that
        // existing path instead of the modern UI's arithmetic display.
        let params = json!({"jdn": jd, "zone": source_zone});
        let converted = crate::calendar_engine::jdn_date_at_zone(&params, jd, zone)?;
        let stamp = converted["date"].as_str().ok_or("Historical calendar display missing")?;
        let (date, time) = stamp.split_once(' ').ok_or("Invalid historical calendar display")?;
        return parse_birth(&json!({"date":date,"time":time}));
    }
    let (mut y, mut m, mut d, hour) = ephemeris::reverse_julian_day(local, gregorian);
    let mut seconds = (hour * 3600.0 + 0.5).floor() as u32;
    if seconds >= 86400 {
        let next = ephemeris::reverse_julian_day((local + 0.5).floor() + 0.5, gregorian);
        (y, m, d) = (next.0, next.1, next.2);
        seconds = 0;
    }
    Ok(CivilTime {
        year: if y <= 0 { y - 1 } else { y },
        month: m,
        day: d,
        hour: seconds / 3600,
        minute: seconds % 3600 / 60,
        second: seconds % 60,
    })
}

/// Reference RealSunTimeOffset.equationOfTimeMinutes (view minus mean).
use crate::solar_time::equation_of_time_minutes;

fn java_round(value: f64) -> i64 {
    (value + 0.5).floor() as i64
}

#[derive(Clone, Copy)]
struct SolarTerm {
    index: usize,
    jd: f64,
}

/// `flatlib.Datetime.fromJD(jd, utcoffset)` 的 jd 量化往返：
/// `localJD = jd + tz/24` → `date = Date(round(localJD))` → `time = (localJD + 0.5 - date)*24`
/// → `jd = date + time/24 - tz/24 - 0.5`。legacy `BirthJieQi.approach` 每步迭代都做一次，
/// 少这一步与 legacy 差 0.06–0.38 秒，正好落在 `0.0003°`（≈26 秒）判据带里，
/// 足以把整秒推到另一侧（见 docs/parity/2026-10-23-jieqi-exact-port-spec.md §2）。
pub(crate) fn from_jd_roundtrip(jd: f64, zone: f64) -> f64 {
    let local = jd + zone / 24.0;
    let date = local.round();
    let hours = (local + 0.5 - date) * 24.0;
    date + hours / 24.0 - zone / 24.0 - 0.5
}

/// `jieqiconst.cnTimeRounded` = `Datetime.fromJD(jd + 0.5/86400, tz).toCNString()`：
/// 0.5 秒只加在**时刻串**上（不回写 jd），秒取 Swiss `swe_jdut1_to_utc` 的 double 后按 `%02d` 截断。
pub(crate) fn cn_time_rounded(session: &EphemerisSession, jd: f64, zone: f64) -> String {
    let quantized = from_jd_roundtrip(jd + 0.5 / 86400.0, zone);
    let local = quantized + zone / 24.0;
    // `flatlib.sweJdnDate`：`geoflag = 1 if jdn >= Datetime('1582/10/15','00:00',tz).jd else 0`。
    let reform = ephemeris::julian_day(1582, 10, 15, 0.0, true) - zone / 24.0;
    let (mut year, month, day, hour, minute, second) =
        session.ut1_to_utc(local, quantized >= reform);
    if year <= 0 {
        year -= 1;
    }
    format!(
        "{:04}-{:02}-{:02} {:02}:{:02}:{:02}",
        year, month, day, hour, minute, second as i64
    )
}

/// 旧核心 `/calendar/month`（以及 `NongliHelper.getNongli` 的 `moonJdn/moonTime`）：
/// 仅当「当地日期」正好是该农历月的**朔日**（`firstDt.equals(date)`）时返回
/// （合朔瞬时 jd, `flatlib.Datetime.toCNString` 口径的「+08:00」时刻串）。
///
/// 月表 `firstJd` 只有「天」精度，瞬时取 `compute_lunar_year` 里由寿星天文历回填的
/// `firstInstant`（`bazi_lunar_shouxing::new_moon_series`）；两者都缺就不算命中。
/// 时刻串与节气不同：**不**做 `+0.5/86400` 半秒平移，秒按 `%02d` 截断（金标 b17 `01:23:09`）。
pub fn moon_of_date(local_date: &str) -> Option<(f64, String)> {
    let year: i32 = local_date.get(0..4)?.parse().ok()?;
    for candidate in [year - 1, year, year + 1] {
        let Ok(api) = crate::bazi_lunar::compute_lunar_year(candidate) else {
            continue;
        };
        let Some(months) = api.get("months").and_then(Value::as_array) else {
            continue;
        };
        for month in months {
            let first_jd = month.get("firstJd").and_then(Value::as_f64).unwrap_or(0.0);
            let instant = month.get("firstInstant").and_then(Value::as_f64).unwrap_or(0.0);
            if first_jd <= 0.0 || instant <= 0.0 {
                continue;
            }
            if jdn_civil_date(first_jd.round() as i64) == local_date {
                return Some((instant, legacy_clock_string(instant)));
            }
        }
    }
    None
}

/// 儒略日数 → `YYYY-MM-DD`（与 `DateTimeUtility.getOnlyDateNum` 的逆一致）。
fn jdn_civil_date(jdn: i64) -> String {
    let a = jdn + 32044;
    let b = (4 * a + 3) / 146097;
    let c = a - 146097 * b / 4;
    let d = (4 * c + 3) / 1461;
    let e = c - 1461 * d / 4;
    let m = (5 * e + 2) / 153;
    let day = e - (153 * m + 2) / 5 + 1;
    let month = m + 3 - 12 * (m / 10);
    let year = 100 * b + d - 4800 + m / 10;
    format!("{year:04}-{month:02}-{day:02}")
}

/// `flatlib.Datetime.toCNString(jd)`（东八区）：走 Swiss `swe_jdut1_to_utc`，秒按 `%02d` 截断。
fn legacy_clock_string(jd: f64) -> String {
    let zone = 8.0;
    let local = jd + zone / 24.0;
    let gregorian = local >= 2299160.5_f64;
    if let Ok(session) = EphemerisSession::new(None) {
        let (mut year, month, day, hour, minute, second) = session.ut1_to_utc(local, gregorian);
        if year <= 0 {
            year -= 1;
        }
        return format!(
            "{:04}-{:02}-{:02} {:02}:{:02}:{:02}",
            year, month, day, hour, minute, second as i64
        );
    }
    let (year, month, day, hour) = ephemeris::reverse_julian_day(local, gregorian);
    let seconds = (hour * 3600.0).floor() as i64;
    format!(
        "{:04}-{:02}-{:02} {:02}:{:02}:{:02}",
        year,
        month,
        day,
        seconds / 3600,
        (seconds / 60) % 60,
        seconds % 60
    )
}

fn solve_term(
    session: &EphemerisSession,
    historical_year: i32,
    index: usize,
    zone: f64,
) -> Result<f64, String> {
    let (_, month, day) = TERMS[index];
    let seed = CivilTime {
        year: historical_year,
        month,
        day,
        hour: 0,
        minute: 0,
        second: 0,
    };
    let mut jd = seed.jd(zone);
    let target = (315.0 + index as f64 * 30.0) % 360.0;
    // 逐字复刻 `BirthJieQi.approach`（project/astropy/astrostudy/jieqi/BirthJieQi.py:77-90）：
    // residual → 按太阳速度走一步 → `Datetime.fromJD` 量化往返 → 用**刚算出的** residual 判退。
    for _ in 0..64 {
        let sun = session.planet(jd, 0, SWIEPH | SPEED)?;
        let delta = (target - sun[0] + 180.0).rem_euclid(360.0) - 180.0;
        if sun[3] <= 0.0 {
            return Err("Solar-term solver received a nonpositive solar speed".into());
        }
        jd = from_jd_roundtrip(jd + delta / sun[3], zone);
        if delta.abs() <= 0.0003 {
            return Ok(jd);
        }
    }
    Err(format!(
        "Solar-term solver did not converge for {} in {historical_year}",
        TERMS[index].0
    ))
}

fn term_value(session: &EphemerisSession, term: SolarTerm, zone: f64, south: bool) -> Value {
    let display_index = if south {
        (term.index + 6) % 12
    } else {
        term.index
    };
    json!({"name": TERMS[display_index].0, "ord": term.index * 2, "jd": term.jd, "time": cn_time_rounded(session, term.jd, zone), "jie": true})
}

fn pillar(stem: usize, branch: usize) -> Value {
    let cycle = (0..60)
        .find(|i| i % 10 == stem && i % 12 == branch)
        .expect("legal sexagenary pillar");
    json!({"ganzi": format!("{}{}", STEMS[stem], BRANCHES[branch]), "stem": STEMS[stem], "branch": BRANCHES[branch], "stemIndex": stem, "branchIndex": branch, "cycleIndex": cycle})
}

fn cycle_pillar(index: i64) -> Value {
    let i = index.rem_euclid(60) as usize;
    pillar(i % 10, i % 12)
}

fn male_gender(value: Option<&Value>) -> Result<bool, String> {
    match value.filter(|v| !v.is_null()) {
        None => Ok(true),
        Some(Value::Bool(b)) => Ok(*b),
        Some(v) => match v.as_str().map(|s| s.trim().to_ascii_lowercase()).as_deref() {
            Some("male" | "m" | "男") => Ok(true),
            Some("female" | "f" | "女") => Ok(false),
            _ => match number(v) {
                Some(1.0) => Ok(true),
                Some(0.0 | 2.0) => Ok(false),
                _ => Err("Invalid gender".into()),
            },
        },
    }
}

/// Inputs follow reference date/time/ad/zone/longitude/latitude and Bazi switches.
/// `lon`/`lat` also accept numeric, DMS, and `gpsLon`/`gpsLat` fallback values.
/// Returns calendar fields plus the nine source BaZiDirect major directions.
/// Lunar-date conversion and all interpretive Bazi calculations are outside
/// this foundation and must be supplied by separately verified algorithms.
pub fn compute_calendar(params: &Value) -> Result<Value, String> {
    compute_calendar_with_terms(params, |_| Ok(None))
}

/// Java's NongLi day records need the calendar and pillars without BaZiDirect.
pub fn compute_nongli_day_calendar(params: &Value) -> Result<Value, String> {
    compute_nongli_calendar_with_terms(params, |_| Ok(None))
}

/// Resolve the scalar lunar calendar with the caller's solar-term tables.
pub fn compute_nongli_calendar_with_terms(
    params: &Value,
    load_terms: impl FnOnce(&CalendarTermBasis<'_>) -> Result<Option<Vec<(usize, f64)>>, String>,
) -> Result<Value, String> {
    compute_calendar_inner(params, false, load_terms)
}

pub struct CalendarTermBasis<'a> {
    pub solar_birth: &'a str,
    pub solar_jd: f64,
    pub clock_jd: f64,
    pub birth_jd: f64,
    pub term_adjustment: f64,
    resolve_birth: &'a dyn Fn() -> Result<String, String>,
}

impl CalendarTermBasis<'_> {
    pub fn shifted_birth(&self) -> Result<String, String> {
        (self.resolve_birth)()
    }
}

/// Java's chart controller supplies its year table and the birth-time solar terms
/// after it has converted the birth time to apparent solar time.
pub fn compute_calendar_with_terms(
    params: &Value,
    load_terms: impl FnOnce(&CalendarTermBasis<'_>) -> Result<Option<Vec<(usize, f64)>>, String>,
) -> Result<Value, String> {
    compute_calendar_inner(params, true, load_terms)
}

fn compute_calendar_inner(
    params: &Value,
    include_directions: bool,
    load_terms: impl FnOnce(&CalendarTermBasis<'_>) -> Result<Option<Vec<(usize, f64)>>, String>,
) -> Result<Value, String> {
    let clock = parse_birth(params)?;
    // Java's controller forwards the original date/time text to BaZi, whose
    // oldBirth is exposed as clockTime after '/' is replaced by '-'. Keep the
    // input's year padding and time precision instead of formatting CivilTime.
    let mut clock_date = params["date"].as_str().unwrap().trim().replace('/', "-");
    if clock.year < 0 && !clock_date.starts_with('-') {
        clock_date.insert(0, '-');
    }
    let clock_text = format!("{} {}", clock_date, params["time"].as_str().unwrap());
    let zone = parse_zone(params.get("zone"))?;
    let longitude = params
        .get("lon")
        .filter(|v| !v.is_null())
        .or_else(|| params.get("gpsLon"));
    let latitude = params
        .get("lat")
        .filter(|v| !v.is_null())
        .or_else(|| params.get("gpsLat"));
    let lon = coordinate(longitude, 180.0, "lon")?;
    let lat = coordinate(latitude, 90.0, "lat")?;
    let time_alg = integer(params.get("timeAlg"), 0, "timeAlg")?;
    if !(0..=3).contains(&time_alg) {
        return Err("Invalid timeAlg: expected 0, 1, 2, or 3".into());
    }
    let after23 = switch(params.get("after23NewDay"), true, "after23NewDay")?;
    let late_zi = switch(
        params.get("lateZiHourUseNextDay"),
        true,
        "lateZiHourUseNextDay",
    )?;
    let adjust_jieqi = switch(params.get("adjustJieqi"), false, "adjustJieqi")?;
    let jieqi_by_clock = match params
        .get("jieqiFrame")
        .and_then(Value::as_str)
        .unwrap_or("apparent")
    {
        "absolute" => true,
        "apparent" | "" => false,
        _ => return Err("Invalid jieqiFrame: expected apparent or absolute".into()),
    };
    let male = male_gender(params.get("gender"))?;
    let south_flip = match params
        .get("southMonth")
        .and_then(Value::as_str)
        .unwrap_or("none")
    {
        "chong" => lat < 0.0,
        "none" | "" => false,
        _ => return Err("Invalid southMonth: expected none or chong".into()),
    };
    let historical = clock.year < 0;
    let jd = if historical {
        let time = (clock.hour as f64 + clock.minute as f64 / 60.0 + clock.second as f64 / 3600.0) / 24.0;
        clock.date_jdn() as f64 + (time - zone / 24.0) - 0.5
    } else { clock.jd(zone) };
    let mean_offset = java_round((lon - zone * 15.0) * 240.0);
    let real_offset = java_round((lon - zone * 15.0) * 240.0 + equation_of_time_minutes(jd) * 60.0);
    let offset = match time_alg {
        0 => real_offset,
        3 => mean_offset,
        _ => 0,
    };
    let basis_jd = if historical { jd + offset as f64 / 3600.0 / 24.0 } else { jd + offset as f64 / 86400.0 };
    let civil_at = |jd| civil_from_jd(jd, zone, &params["zone"]);
    let solar_jd = if historical { jd + real_offset as f64 / 3600.0 / 24.0 } else { jd + real_offset as f64 / 86400.0 };
    let solar = civil_at(solar_jd)?;
    let adjustment = if adjust_jieqi && (23.5..=66.5).contains(&lat.abs()) {
        if lat < 0.0 {
            (lat + 35.0) * 2.0
        } else {
            (lat - 35.0) * 2.0
        }
    } else {
        0.0
    };
    let resolve_birth = || {
        let args = json!({"jdn": basis_jd, "zone": params["zone"]});
        let converted = crate::calendar_engine::jdn_date_at_zone(&args, basis_jd, zone)?;
        converted["date"].as_str().map(str::to_owned).ok_or_else(|| "Calendar birth date missing".into())
    };
    let source_terms = load_terms(&CalendarTermBasis {
        solar_birth: &solar.text(),
        solar_jd,
        clock_jd: jd,
        birth_jd: basis_jd,
        term_adjustment: adjustment,
        resolve_birth: &resolve_birth,
    })?;
    let basis = if solar_jd.to_bits() == basis_jd.to_bits() { solar } else { civil_at(basis_jd)? };
    // v3.17.0 交节比较口径：缺省 apparent 拿换算后的出生时刻 (basis_jd / basis) 比交节；
    // absolute 才拿当地钟表时刻 (jd / clock) 比交节。直接时间档两者相同。
    let ref_jd = if jieqi_by_clock { jd } else { basis_jd };
    let ref_civil = if jieqi_by_clock { clock } else { basis };

    let session = EphemerisSession::new(None)?;
    let mut terms = Vec::with_capacity(36);
    if let Some(source_terms) = source_terms {
        terms.extend(source_terms.into_iter().map(|(index, jd)| SolarTerm { index, jd: jd + adjustment }));
    }
    terms.sort_by(|a, b| a.jd.total_cmp(&b.jd));
    let source_brackets_ref = terms.iter().any(|t| t.jd <= ref_jd) && terms.iter().any(|t| t.jd > ref_jd);
    if !source_brackets_ref {
        terms.clear();
        let ay = ref_civil.astronomical_year();
        for year in [ay.checked_sub(1), Some(ay), ay.checked_add(1)] {
            let year = year.ok_or("Bazi year exceeds native calendar range")?;
            let historical = if year <= 0 {
                year.checked_sub(1).ok_or("Bazi year exceeds native calendar range")?
            } else {
                year
            };
            for index in 0..12 {
                terms.push(SolarTerm {
                    index,
                    jd: solve_term(&session, historical, index, zone)? + adjustment,
                });
            }
        }
        terms.sort_by(|a, b| a.jd.total_cmp(&b.jd));
    }
    let previous = *terms
        .iter()
        .rfind(|t| t.jd <= ref_jd)
        .ok_or("Solar-term window does not contain birth")?;
    let next = *terms
        .iter()
        .find(|t| t.jd > ref_jd)
        .ok_or("Solar-term window does not contain birth")?;
    let lichun = *terms
        .iter()
        .filter(|t| t.index == 0)
        .min_by(|a, b| (a.jd - ref_jd).abs().total_cmp(&(b.jd - ref_jd).abs()))
        .ok_or("Lichun missing from solar-term window")?;
    let sun_longitude = session.planet(basis_jd, 0, SWIEPH | SPEED)?[0];
    // 节气时刻串必须在 session 释放前算好（cnTimeRounded 走 Swiss swe_jdut1_to_utc）。
    let prev_jie_json = term_value(&session, previous, zone, lat < 0.0);
    let next_jie_json = term_value(&session, next, zone, lat < 0.0);
    let lichun_json = term_value(&session, lichun, zone, lat < 0.0);
    drop(session);

    // BaZiHelper retains the original era for day pillars even when
    // solar-time correction crosses into a positive display year.
    // v3.16.1 BaZiHelper.java: compare clock JD directly against the nearest
    // Lichun using `yearStart + 260` (`prevflag` / `nextflag`) so far-BC
    // Julian drift (Lichun in Mar-May) and latitude-adjusted Lichun (±63d)
    // both resolve the year pillar accurately without assuming Jan/Feb.
    let pillar_basis = if historical && basis.year > 0 {
        CivilTime { year: -basis.year, ..basis }
    } else {
        basis
    };
    const CUMULATIVE_MONTH_DAYS: [i32; 12] = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    let month_idx = (ref_civil.month.saturating_sub(1) as usize).min(11);
    let year_start = ref_jd - f64::from(CUMULATIVE_MONTH_DAYS[month_idx] + ref_civil.day as i32 - 1);
    let (prev_flag, next_flag) = if lichun.jd < year_start + 260.0 {
        (ref_jd < lichun.jd, false)
    } else {
        (false, ref_jd >= lichun.jd)
    };
    let year_number = ref_civil.astronomical_year() - i32::from(prev_flag) + i32::from(next_flag);
    let year = cycle_pillar(year_number as i64 - 4);
    let yi = year["stemIndex"].as_u64().unwrap() as usize;
    let solar_month_index = previous.index;
    let month_index = (solar_month_index + if south_flip { 6 } else { 0 }) % 12;
    let month = pillar(
        ((yi % 5) * 2 + 2 + month_index) % 10,
        (month_index + 2) % 12,
    );
    // getDayGanziStr's counting direction also stays bound to orgad. For an AD
    // birth shifted into BC, daysFromYuanYear counts the absolute year as AD.
    let day_basis = if !historical && pillar_basis.year < 0 {
        CivilTime { year: -pillar_basis.year, ..pillar_basis }
    } else {
        pillar_basis
    };
    let jdn = day_basis.date_jdn();
    let day = cycle_pillar(jdn + 49 + i64::from(basis.hour == 23 && after23));
    let hour_branch = ((basis.hour + 1) / 2 % 12) as usize;
    // The clock-day stem used to start late Zi is independent of the day
    // pillar switch, matching the reference four-combination matrix.
    let hour_day = (jdn + 49 + i64::from(basis.hour == 23 && late_zi)).rem_euclid(10) as usize;
    let hour = pillar((hour_day % 5 * 2 + hour_branch) % 10, hour_branch);

    let forward = male == (yi % 2 == 0);
    let gap = if forward {
        next.jd - ref_jd
    } else {
        ref_jd - previous.jd
    };
    let jie_seconds = java_round(gap * 86400.0);
    let factor = 365.25 / 3.0;
    let direct_age = jie_seconds as f64 * factor / (365.25 * 24.0 * 3600.0);
    // Reference ConvertUtility.getValueAsInt truncates the scaled seconds.
    let scaled_seconds = (jie_seconds as f64 * factor).trunc() as i64;
    let direct_jd = ref_jd + scaled_seconds as f64 / 3600.0 / 24.0;
    let luck = if include_directions {
        let direct = civil_at(direct_jd)?;
        let start_age = direct.astronomical_year() - ref_civil.astronomical_year();
        let month_cycle = month["cycleIndex"].as_i64().unwrap();
        let step_direction = if forward { 1 } else { -1 };
        let mut directions = Vec::with_capacity(9);
        let mut step_jd = direct_jd;
        let mut start = direct;
        for step in 0..9 {
            let main = cycle_pillar(month_cycle + (step + 1) * step_direction);
            let sub_direct: Vec<Value> = (0..10).map(|n| {
                // FateDirect.java iterates startYear+i literally; getYearGanzi(0)
                // aliases AD 1. Preserve that source sequence across the era boundary.
                let historical = start.year + n;
                let source_year = if historical == 0 { 1 } else { historical };
                let astro = if source_year < 0 { source_year + 1 } else { source_year };
                json!({"year": historical, "age": start_age + step as i32 * 10 + n, "pillar": cycle_pillar(astro as i64 - 4)})
            }).collect();
            directions.push(json!({"ganzi": main["ganzi"], "pillar": main, "age": start_age + step as i32 * 10, "startYear": start.year, "startJd": step_jd, "subDirect": sub_direct}));
            // Reference BaZiDirect advances JD by 10 tropical years each step.
            step_jd += 10.0 * 365.2425;
            start = civil_at(step_jd)?;
        }
        json!({"forward": forward, "jieSeconds": jie_seconds, "directAge": direct_age,
            "directTimeJd": direct_jd, "directTime": direct.text(), "startAge": start_age,
            "direction": directions})
    } else {
        Value::Null
    };
    // ---- [contract 迁移 2026-10-19，lead 批准] 只新增下列 6 个键，不改任何已有键的取值 ----
    // 依据旧 Java：`BaZi.setup()` 里 `this.timezi` / `this.nongliMonth` / `this.ad` / `this.adjustJieqi`
    // 与 `FourColumns` 之后由 `SeasonHelper`/`TiaoHouHelper` 产出的 `season`/`tiaohou`。
    // 数据源与原引擎同一份资源文件（`resources/bazi/{season,tiaohou}.json`），非另造常量表。
    static SEASON_TABLE: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    static TIAOHOU_TABLE: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    let season_table = SEASON_TABLE.get_or_init(|| {
        serde_json::from_str(include_str!("../resources/bazi/season.json"))
            .expect("bundled bazi season.json")
    });
    let tiaohou_table = TIAOHOU_TABLE.get_or_init(|| {
        serde_json::from_str(include_str!("../resources/bazi/tiaohou.json"))
            .expect("bundled bazi tiaohou.json")
    });
    let month_branch = month["branch"].as_str().unwrap_or_default();
    let day_stem = day["stem"].as_str().unwrap_or_default();
    let mut season = serde_json::Map::new();
    // 旧核心输出顺序固定为 土金水木火（见 `compute_column_auxiliary` 的同名顺序）。
    for element in ["土", "金", "水", "木", "火"] {
        let key = format!("{element}_{month_branch}");
        season.insert(
            element.to_string(),
            season_table.get(&key).cloned().unwrap_or(Value::Null),
        );
    }
    let tiaohou = tiaohou_table
        .get(day_stem)
        .and_then(|by_branch| by_branch.get(month_branch))
        .cloned()
        .unwrap_or(Value::Null);
    // 节气月序号（寅=1）：与同函数已有的 `monthNumber` 同值，但独立成键供旧契约消费。
    // 南半球对冲只换四柱月柱；此序号仍按未对冲的节气月（Java `this.nongliMonth` 不变）。
    let nongli_month = solar_month_index + 1;
    // 时辰地支序（子=0）：取时柱地支索引。
    let timezi = hour["branchIndex"].as_u64().unwrap_or(0) as i64;
    let ad = if historical { -1 } else { params.get("ad").and_then(Value::as_i64).unwrap_or(1) };
    Ok(json!({
        "year": year, "month": month, "day": day, "hour": hour,
        "jd": jd, "basisJd": basis_jd, "dayJdn": jdn,
        "clockTime": clock_text, "basisTime": basis.text(),
        "solarTime": solar.text(),
        // 旧 Java 表达式：`this.timeOffsetJDN = this.timeOffset / 3600.0 / 24.0;`
        // （秒→时→日两步除法；写成 `/86400.0` 会差 1 ULP，金标 timeOffsetJDN 只有这条路径能对上）
        "timeOffset": offset, "timeOffsetJDN": offset as f64 / 3600.0 / 24.0,
        "realSolarOffset": real_offset, "meanSolarOffset": mean_offset,
        "zoneHours": zone, "longitude": lon, "latitude": lat,
        "timeAlg": time_alg, "calculationTimeAlg": if time_alg == 2 { 1 } else { time_alg },
        "after23NewDay": after23, "lateZiHourUseNextDay": late_zi,
        "yearNumber": if year_number <= 0 { year_number - 1 } else { year_number },
        "monthNumber": solar_month_index + 1, "solarLongitude": sun_longitude,
        "adjustJieqiDays": adjustment, "southMonth": if south_flip { "chong" } else { "none" },
        "jieqiFrame": if jieqi_by_clock { "absolute" } else { "apparent" },
        "prevJie": prev_jie_json,
        "nextJie": next_jie_json,
        "lichun": lichun_json,
        // ---- contract 迁移新增 6 键（只增不改）----
        "nongliMonth": nongli_month, "timezi": timezi, "ad": ad, "adjustJieqi": adjust_jieqi,
        "season": season, "tiaohou": tiaohou,
        "luck": luck
    }))
}
