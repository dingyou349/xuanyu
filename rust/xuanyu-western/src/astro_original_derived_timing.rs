//! `timerStar` / `sunRiseTime` / `sunSetTime`（`perchart.py:3512/3544/3573`）逐行移植。
//!
//! provenance：
//! - `getTimerStar@3573` **两条路径，由入参标记决定**（`perchart.py:3579`）：
//!   `if isinstance(self.data, dict) and ('doubingSu28' not in self.data) and ('guolaoLifeMode' not in self.data)
//!   and ('trueSolarTime' not in self.data)` → 走 `astroextra.compute_planetary_hours`；
//!   **否则**（七政/古法请求带 `doubingSu28`、`guolaoLifeMode` 或显式 `trueSolarTime`）走下方
//!   「太阳时 + 儒略日差」旧算法。两族金标口径不同，切勿合并：
//!   - kind 级 `astrology` 金标 25 例请求只有 `date/gender/hsys/latitude/longitude/time/zodiacal/zone`
//!     → 无三标记 → 行星时表（`astroextra.compute_planetary_hours`）；
//!   - `pc-operations` 的 28 例请求带 `doubingSu28:0` + `guolaoLifeMode:"asc"` → 太阳时旧算法。
//!     2026-10-23 用固定核心 Python 对 28/28 例逐例验证旧算法公式（`getTimerStar()` 与 pc 金标全等）。
//! - 旧算法（`perchart.py:3593-3684`）：
//!   `birth = '{year}-{month}-{day}'`（PerChart 的 year/month/day 是**字符串**）；
//!   `tmoffset = getOffsetByDate(birth, zone, self.lon, solarMode)`（均时差表，见 `realsuntime`）；
//!   `jdn = Datetime(date,time,zone).jd + tmoffset/3600/24`；
//!   `delta = floor((jdn - sunjdn) * 24)`，`sunjdn = getSunRiseTime().datetime.jd + offsetjdn`；
//!   `idx = (timerStar.index(dayerStar[date.dayofweek()]) + delta + 28) % 7`。
//!   `planetaryHourMethod` 另有 `equal24`（0 时起 24 等分）与 `unequal`（昼夜各 12 等分，
//!   界取 `swe_rise_trans`）两档；`unequal` 失败（极昼夜）回落 `sunrise`。
//! - `getSunRiseTime` / `getSunSetTime`：默认日心口径迭代（起 05:00 / 17:00，
//!   `dist = distance(sun.lon, Asc|Desc)/2`，`deltatm = dist / (1/(4/60/24))`，上限 50 次，
//!   3.13.2 半角距阈值 0.002°，超限回起算时刻）；`sunriseMode=apparent` 使用
//!   Swiss 日面上缘与折射的升降时刻，无解回落日心口径。`dt.toCNString()` =
//!   `flatlib/datetime.py::sweJdnDate` →
//!   `swe_jdut1_to_utc`（**不是**裸 `swe_revjul`，差整秒）+ `%02d` 秒级截断。
//!   迭代里的 `Chart(dt, pos, zodiacal, hsys)` 只需 Asc/Desc 与 Sun 黄经，用
//!   `EphemerisSession::{houses,planet}` 现算即可（Asc/Desc 与宫制无关）。
//! - 恒星盘：`Chart` 的 flags 追加 `FLG_SIDEREAL`，Asc/Sun 均为恒星黄道坐标
//!   （`flatlib/chart.py:78-80`）。
//!
//! ## 会话（`EphemerisSession` = 进程级不可重入锁）
//! 本模块每处需要会话的地方都是**现建现销**，且**不嵌套**：`timer_star` 会先做太阳时算术
//! （纯算术，无会话）→ 再取日出（一次会话）→ 再按需做不等时（又一次会话）。
//! 任何新增调用都不得在持有会话时再进本模块，否则自锁（2026-10-23 `pd_sky_geometry` 死锁复盘）。
use serde_json::{json, Value};

use xuanyu_ephe::{EphemerisSession, SPEED, SWIEPH};

use crate::realsuntime;

const DAYER_STAR: [&str; 7] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
const TIMER_STAR: [&str; 7] = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"];
const WEEKDAYS: [&str; 7] = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

struct Timing<'a> { params: &'a Value, chart: &'a Value }
impl<'a> Timing<'a> {
    fn new(params: &'a Value, chart: &'a Value) -> Result<Self, String> {
        let c = &chart["chart"];
        if c["date"]["jd"].as_f64().is_none() || c["date"]["date"]["jdn"].as_i64().is_none()
            || c["geo"]["lat"].as_f64().is_none() || c["geo"]["lon"].as_f64().is_none() {
            return Err("时间字段缺少真实日期或地点".into());
        }
        Ok(Self { params, chart })
    }
    fn params(&self) -> &Value { self.params }
    fn chart(&self) -> &Value { self.chart }
    fn position(&self) -> (f64, f64) {
        (self.chart["chart"]["geo"]["lat"].as_f64().unwrap(), self.chart["chart"]["geo"]["lon"].as_f64().unwrap())
    }
    fn jd(&self) -> f64 { self.chart["chart"]["date"]["jd"].as_f64().unwrap() }
}
fn datetime_from_jd(jd: f64, offset_hours: f64) -> f64 {
    let local_jd = jd + offset_hours / 24.0;
    let date_jdn = local_jd.round_ties_even();
    let time_value = (local_jd + 0.5 - date_jdn) * 24.0;
    date_jdn + time_value / 24.0 - offset_hours / 24.0 - 0.5
}
fn zone_hours(zone: Option<&str>) -> Result<f64, String> {
    let Some(text) = zone else { return Ok(0.0) };
    let text = text.trim();
    if text.is_empty() || text == "Z" || text.eq_ignore_ascii_case("UTC") { return Ok(0.0); }
    if let Ok(value) = text.parse::<f64>() { return Ok(value); }
    let (sign, body) = match text.chars().next() {
        Some('+') => (1.0, &text[1..]), Some('-') => (-1.0, &text[1..]), _ => (1.0, text),
    };
    let mut parts = body.split(':');
    let hours: f64 = parts.next().ok_or("zone: 缺小时段")?.parse().map_err(|_| "zone: 小时非法")?;
    let minutes: f64 = parts.next().map(|p| p.parse().map_err(|_| "zone: 分钟非法")).transpose()?.unwrap_or(0.0);
    Ok(sign * (hours + minutes / 60.0))
}

/// Use the offset actually parsed by PerChart, including numeric offsets.
fn chart_zone_hours(base: &Timing) -> Result<f64, String> {
    match base.chart()["chart"]["date"]["utcoffset"]["value"].as_f64() {
        Some(value) => Ok(value),
        None => zone_hours(base.params().get("zone").and_then(Value::as_str)),
    }
}
fn quantize_geo(v: &Value, is_lat: bool) -> Option<String> {
    if let Some(s) = v.as_str() { return Some(s.to_owned()); }
    let x = v.as_f64()?;
    let total = (x.abs() * 60.0 + 0.5).floor() as i64;
    let direction = if is_lat { if x >= 0.0 { 'n' } else { 's' } } else if x >= 0.0 { 'e' } else { 'w' };
    Some(format!("{}{direction}{}", total / 60, total % 60))
}


/// `SEFLG_SIDEREAL`（恒星盘 flags）。
const SIDEREAL: i32 = 65536;

/// `perchart.py::distance`：`(ang1 - ang2 + 180) % 360 - 180`。
fn distance(ang1: f64, ang2: f64) -> f64 {
    (ang1 - ang2 + 180.0).rem_euclid(360.0) - 180.0
}

fn text_param(base: &Timing, key: &str, default: &str) -> String {
    base.params()
        .get(key)
        .and_then(Value::as_str)
        .unwrap_or(default)
        .to_string()
}

fn param_of<'a>(base: &'a Timing, key: &str) -> Option<&'a Value> {
    base.params().get(key).filter(|value| !value.is_null())
}

/// 恒星盘 → `(session, 是否恒星)`；会话带 `swe_set_sid_mode` 的 ayanāṃśa 上下文。
fn session_for(base: &Timing) -> Result<(EphemerisSession, bool), String> {
    if xuanyu_ephe::chart_parameters::is_sidereal(base.params()) {
        let (_, mode) = xuanyu_ephe::chart_parameters::ayanamsa(base.params());
        Ok((EphemerisSession::new(Some(mode))?, true))
    } else {
        Ok((EphemerisSession::new(None)?, false))
    }
}

fn hsys_code(base: &Timing) -> u8 {
    base.params()
        .get("hsys")
        .and_then(|value| {
            value
                .as_i64()
                .or_else(|| value.as_str().and_then(|text| text.parse().ok()))
        })
        .unwrap_or(0) as u8
}

fn chart_jdn(base: &Timing) -> Result<f64, String> {
    base.chart()["chart"]["date"]["date"]["jdn"]
        .as_i64()
        .map(|jdn| jdn as f64)
        .ok_or_else(|| "rise_set: 本命盘缺 date.date.jdn".to_string())
}

// ─────────────────────────────────────────────────────────────────────────────
// 路径一：`compute_planetary_hours`（金标 kind 级 `astrology` 走的路径）
// ─────────────────────────────────────────────────────────────────────────────

/// `astroextra.compute_planetary_hours` 的 current ruler（逐字移植在
/// `xuanyu_western::planetary_hours`）；无解（极区）返回 `None` 由调用方回落太阳时算法。
fn source_date(base: &Timing) -> String {
    // PerChart prefixes its own date for `ad != 1` before handing the date
    // to the planetary-hours kernel. The original request may be positive.
    let date = text_param(base, "date", "1990/01/01");
    if base.chart()["params"]["ad"] == json!(-1) && !date.trim_start().starts_with('-') {
        format!("-{date}")
    } else {
        date
    }
}
fn planetary_hour_ruler(base: &Timing) -> Result<Option<String>, String> {
    let params = base.params();
    // The source hour table's zone_value parses hour/minute with Python int.
    // For fractional numeric zones it raises, and getTimerStar deliberately
    // falls back to its solar-time calculation. Integer numeric zones are
    // accepted and must be sent to the table instead of defaulting to UTC.
    let zone = match params.get("zone") {
        None | Some(Value::Null) | Some(Value::Bool(false)) => "+00:00".to_string(),
        Some(Value::String(text)) if text.is_empty() => "+00:00".to_string(),
        Some(Value::String(text)) => text.clone(),
        Some(Value::Number(number)) if number.as_f64() == Some(0.0) => "+00:00".to_string(),
        Some(Value::Number(number)) => number.to_string(),
        _ => return Ok(None),
    };
    let mut zone_parts = zone.trim_start_matches(['+', '-']).split(':');
    for part in zone_parts.by_ref().take(2) {
        if !part.is_empty() && part.trim().parse::<i64>().is_err() {
            return Ok(None);
        }
    }
    // 契约层可能只带十进制度（latitude/longitude）；参考 getTimerStar 总把
    // perchart 的方向串交给 compute_planetary_hours，缺省会退到 0n00/0e00。
    let lat = params
        .get("_sourcePerChartLat").or_else(|| params.get("lat"))
        .cloned()
        .or_else(|| params.get("latitude").and_then(|v| quantize_geo(v, true)).map(Value::String));
    let lon = params
        .get("_sourcePerChartLon").or_else(|| params.get("lon"))
        .cloned()
        .or_else(|| params.get("longitude").and_then(|v| quantize_geo(v, false)).map(Value::String));
    let request = json!({
        "date": source_date(base),
        "time": params.get("time").cloned().unwrap_or(json!("12:00:00")),
        "zone": zone,
        "lat": lat.unwrap_or(json!("0n00")),
        "lon": lon.unwrap_or(json!("0e00")),
        "planetaryHourMethod": params
            .get("planetaryHourMethod")
            .cloned()
            .unwrap_or(json!("sunrise")),
    });
    // This kernel calls Swiss directly; serialize it with other chart sessions.
    let session = EphemerisSession::new(None)?;
    let Some(result) = crate::planetary_hours::compute_planetary_hours_with_session(&session, &request)? else {
        return Ok(None);
    };
    let Some(hours) = result.get("hours").and_then(Value::as_array) else {
        return Ok(None);
    };
    Ok(hours
        .iter()
        .find(|hour| hour.get("current").and_then(Value::as_bool) == Some(true))
        .and_then(|hour| hour.get("ruler").and_then(Value::as_str))
        .map(str::to_string))
}

// ─────────────────────────────────────────────────────────────────────────────
// 路径二：太阳时旧算法（金标 `pc-operations` 走的路径）
// ─────────────────────────────────────────────────────────────────────────────

/// `flatlib/datetime.py:93-95 Date.dayofweek()`：**0=周日**基、`(jdn+1) % 7`。
fn sunday_base_weekday(jdn: i64) -> usize {
    (jdn.rem_euclid(7) + 1).rem_euclid(7) as usize
}

/// `timerStar.index(dayerStar[dow])`：`dayerStar` 的星名在 `timerStar` 表里的位置。
fn timer_index_for_day(weekday: usize) -> usize {
    let daystar = DAYER_STAR[weekday];
    TIMER_STAR
        .iter()
        .position(|name| *name == daystar)
        .unwrap_or(0)
}

/// `Datetime(self.date, self.time, self.zone).date.jdn`（`perchart.py:3612` 的 `self.dateTime`）。
fn birth_jdn(base: &Timing) -> Result<i64, String> {
    Ok(chart_jdn(base)? as i64)
}

/// `perchart.py:3603-3619`：校正后本地时刻的 `(日 jdn, 当日星期, 小时浮点)`。
///
/// `bdt = Datetime.fromJD(jdn, zone)`；`bdt.date.dayofweek()`；`h` 取自 `bdt.toCNString()`
/// 的 `HH:MM:SS`（秒级截断后再算，Python 就是先取串再 parse）。
fn corrected_local(jdn: f64, offset_hours: f64) -> (i64, usize, f64) {
    let local_jd = jdn + offset_hours / 24.0;
    // `Date(round(localJD))`：CPython `round` 是银行家舍入（ties-to-even）。
    let date_jdn = local_jd.round_ties_even() as i64;
    // `Datetime.toCNString()` → `getLocalGregoDate()` → `sweJdnDate(jd, utcoffset)` →
    // `swe_jdut1_to_utc(localJD, geoflag)`；geoflag 由 1582-10-15 切分。
    let gregorian = local_jd >= 2299160.5;
    let (_, _, _, hour, minute, second) = xuanyu_ephe::ut1_to_utc_no_session(local_jd, gregorian);
    let h = hour as f64 + minute as f64 / 60.0 + (second as i64) as f64 / 3600.0;
    (date_jdn, sunday_base_weekday(date_jdn), h)
}

/// `perchart.py:3593-3684` 的 `sunrise` 档（默认档）。
fn solar_time_timer_star_sunrise(
    base: &Timing,
    jd: f64,
    offsetjdn: f64,
    sun_rise_jd: f64,
) -> Result<String, String> {
    // `day = self.dateTime.date.dayofweek()`（校正**前**的日期）
    let day = sunday_base_weekday(birth_jdn(base)?);
    let timer_idx = timer_index_for_day(day);
    // `sunjdn = getSunRiseTime()['datetime'].jd + offsetjdn` —— 注意**再加一次** offsetjdn。
    let sunjdn = sun_rise_jd + offsetjdn;
    let jdn = jd + offsetjdn;
    // `delta = int(math.floor((jdn - sunjdn) * 24.0))`：跨子夜不回卷，负值=前一行星日尾段。
    let delta = ((jdn - sunjdn) * 24.0).floor() as i64;
    let index = (timer_idx as i64 + delta).rem_euclid(7) as usize;
    Ok(TIMER_STAR[index].to_string())
}

/// `perchart.py:3630-3633` 的 `equal24` 档：当日 0 时起 24 等分，星期随**校正后**日期。
fn solar_time_timer_star_equal24(jdn: f64, offset_hours: f64) -> Result<String, String> {
    let (_, weekday_after, hour) = corrected_local(jdn, offset_hours);
    let delta = (hour.floor() as i64).rem_euclid(24);
    let index = (timer_index_for_day(weekday_after) as i64 + delta).rem_euclid(7) as usize;
    Ok(TIMER_STAR[index].to_string())
}

/// `perchart.py:3634-3675` 的 `unequal` 档：真日出→真日没 12 等分为昼、日没→次日出 12 等分为夜。
///
/// 界取 `swe_rise_trans`（`atpress=attemp=0`，与 pyswisseph 默认值一致）。任何失败（极昼夜、
/// 星历异常）由调用方回落 `sunrise` 档（Python 是 `except: pass`）。
fn solar_time_timer_star_unequal(
    base: &Timing,
    jd0: f64,
    offsetjdn: f64,
    offset_hours: f64,
) -> Result<String, String> {
    let (lat, lon) = base.position();
    let geo = [lon, lat, 0.0];
    const CALC_RISE: i32 = 1;
    const CALC_SET: i32 = 2;
    let mut rises = Vec::new();
    let mut sets = Vec::new();
    {
        // 会话必须块内即建即销（`SESSION_LOCK` 不可重入）。
        let session = EphemerisSession::new(None)?;
        rises.push(session.rise_set_transit(jd0 - 1.5, 0, CALC_RISE, geo)?);
        sets.push(session.rise_set_transit(jd0 - 1.5, 0, CALC_SET, geo)?);
        for _ in 0..3 {
            let last_rise = *rises.last().unwrap();
            let last_set = *sets.last().unwrap();
            let next_rise = session.rise_set_transit(last_rise + 0.2, 0, CALC_RISE, geo)?;
            let next_set = session.rise_set_transit(last_set + 0.2, 0, CALC_SET, geo)?;
            rises.push(next_rise);
            sets.push(next_set);
        }
    }
    // `last_rise = max([x for x in rises if x <= jd0], default=None)` 等三句。
    let last_rise = rises
        .iter()
        .copied()
        .filter(|x| *x <= jd0)
        .fold(f64::NEG_INFINITY, f64::max);
    let last_set = sets
        .iter()
        .copied()
        .filter(|x| *x <= jd0)
        .fold(f64::NEG_INFINITY, f64::max);
    let has_rise = last_rise.is_finite();
    let has_set = last_set.is_finite();
    let (hour_idx, seg_day_jd) = if has_rise && (!has_set || last_rise > last_set) {
        let next_set = sets
            .iter()
            .copied()
            .filter(|x| *x > last_rise)
            .fold(f64::INFINITY, f64::min);
        if !next_set.is_finite() {
            return Err("timerStar(unequal): 找不到覆盖出生时刻的日没".into());
        }
        let seg_len = (next_set - last_rise) / 12.0;
        (((jd0 - last_rise) / seg_len) as i64, last_rise)
    } else {
        if !has_set {
            return Err("timerStar(unequal): 找不到覆盖出生时刻的日没".into());
        }
        let next_rise = rises
            .iter()
            .copied()
            .filter(|x| *x > last_set)
            .fold(f64::INFINITY, f64::min);
        if !next_rise.is_finite() {
            return Err("timerStar(unequal): 找不到覆盖出生时刻的次日日出".into());
        }
        let seg_len = (next_rise - last_set) / 12.0;
        (12 + ((jd0 - last_set) / seg_len) as i64, last_set - 0.25)
    };
    // `seg_dt = Datetime.fromJD(seg_day_jd + offsetjdn, zone)`；星期取该段归属的**行星日**。
    let seg_jd = seg_day_jd + offsetjdn;
    let seg_jdn = (seg_jd + offset_hours / 24.0).round_ties_even() as i64;
    let seg_weekday = sunday_base_weekday(seg_jdn);
    let index = (timer_index_for_day(seg_weekday) as i64 + hour_idx).rem_euclid(7) as usize;
    Ok(TIMER_STAR[index].to_string())
}

/// `getTimerStar@3573` 的太阳时旧算法主体（`perchart.py:3593-3684`）。
fn solar_time_timer_star(base: &Timing, cached_rise: Option<f64>) -> Result<String, String> {
    // `birth = '{0}-{1}-{2}'.format(self.year, self.month, self.day)`：PerChart 的 year/month/day
    // 是**字符串**（`perchart.py:882-884`），负年是 `-1` 形态，故把 `2000/01/01` 的斜杠换横杠。
    let birth = source_date(base).replace('/', "-");
    let zone = base.params().get("zone").cloned().unwrap_or(json!("+00:00"));
    let lon = base.params().get("_sourcePerChartLon")
        .or_else(|| base.params().get("lon")).cloned().unwrap_or(json!("0e00"));
    // `solarMode = data.get('trueSolarTime', 'true')`，非三档回落 `true`。
    let solar_mode = param_of(base, "trueSolarTime")
        .and_then(Value::as_str)
        .filter(|mode| matches!(*mode, "true" | "mean" | "off"))
        .unwrap_or("true");
    let tmoffset = realsuntime::offset_by_date(&birth, &zone, &lon, solar_mode)?;
    let offsetjdn = tmoffset as f64 / 3600.0 / 24.0;
    let offset_hours = chart_zone_hours(base)?;
    let jd = base.jd();

    let hour_mode = param_of(base, "planetaryHourMethod").and_then(Value::as_str);
    if hour_mode == Some("equal24") {
        return solar_time_timer_star_equal24(jd + offsetjdn, offset_hours);
    }
    if hour_mode == Some("unequal") {
        if let Ok(name) = solar_time_timer_star_unequal(base, jd, offsetjdn, offset_hours) {
            return Ok(name);
        }
        // Python `except: pass` → 回落 sunrise 档。
    }
    let sun_rise_jd = if let Some(jd) = cached_rise { jd } else { sun_event(base, 5.0, false)?.0 };
    solar_time_timer_star_sunrise(base, jd, offsetjdn, sun_rise_jd)
}

/// `getTimerStar@3573`：三标记（`doubingSu28`/`guolaoLifeMode`/`trueSolarTime`）决定路径。
///
/// - 无标记（西洋盘族）→ `compute_planetary_hours`，异常/无解**静默回落**太阳时旧算法
///   （Python `perchart.py:3580-3592` 是 `try/except: pass`）；
/// - 任一标记在场（七政/古法/显式报时星档）→ 直接太阳时旧算法。
fn calculate_timer_star(base: &Timing, cached_rise: Option<f64>) -> Result<String, String> {
    let marked = ["doubingSu28", "guolaoLifeMode", "trueSolarTime"]
        .iter()
        .any(|key| base.params().get(key).is_some());
    if !marked {
        if let Ok(Some(ruler)) = planetary_hour_ruler(base) {
            return Ok(ruler);
        }
    }
    solar_time_timer_star(base, cached_rise)
}

/// `getSunRiseTime` / `getSunSetTime` 的公共迭代体；`start_hours` = 5 或 17。
///
/// 返回 `(收敛后的 jd, 'HH:MM:SS' 串)`：`timerStar` 旧算法要 jd（**不是**串），
/// 而 `chart.sunRiseTime` 键要串；两者同一次迭代、同一会话，必须一起返回。
fn sun_event(base: &Timing, start_hours: f64, use_desc: bool) -> Result<(f64, String), String> {
    let (session, sidereal) = session_for(base)?;
    let (lat, lon) = base.position();
    let offset = chart_zone_hours(base)?;
    let jdn = chart_jdn(base)?;
    let planet_flags = SWIEPH | SPEED | if sidereal { SIDEREAL } else { 0 };
    let house_flags = if sidereal { SIDEREAL } else { 0 };
    let code = hsys_code(base);
    let seed = jdn + start_hours / 24.0 - offset / 24.0 - 0.5;
    if base.params().get("sunriseMode").and_then(Value::as_str) == Some("apparent") {
        let midnight = jdn - offset / 24.0 - 0.5;
        let geo = [lon, lat, 0.0];
        // The source finds the first sunrise after local midnight, then the
        // first sunset after that rise (or midnight when rise is unavailable).
        let rise = session.rise_set_transit(midnight, 0, 1, geo)
            .ok().filter(|jd| *jd > midnight);
        let apparent = if use_desc {
            let start = rise.unwrap_or(midnight);
            session.rise_set_transit(start, 0, 2, geo).ok().filter(|jd| *jd > start)
        } else { rise };
        if let Some(jd) = apparent {
            let dt = datetime_from_jd(jd, offset);
            let local_jd = dt + offset / 24.0;
            let (_, _, _, hour, minute, second) = session.ut1_to_utc(local_jd, local_jd >= 2299160.5);
            return Ok((dt, format!("{:02}:{:02}:{:02}", hour, minute, second as i64)));
        }
    }
    let mut dt = seed;
    let mut dist: f64 = 99.0;
    let speed = 1.0 / (4.0 / 60.0 / 24.0);
    let mut count = 1;
    while dist.abs() > 0.002 && count < 50 {
        let sun = session.planet(dt, 0, planet_flags)?;
        let houses = session.houses(dt, lat, lon, code, house_flags)?;
        let asc = houses.angles[0];
        let target = if use_desc { (asc + 180.0) % 360.0 } else { asc };
        dist = distance(sun[0], target) / 2.0;
        let delta_days = dist / speed;
        dt = datetime_from_jd(dt + delta_days, offset);
        count += 1;
    }
    if count >= 50 {
        dt = seed;
    }
    // `dt.toCNString()`：`sweJdnDate(self.jd, utcoffset)` → `swe_jdut1_to_utc` + `%02d` 截断秒。
    let local_jd = dt + offset / 24.0;
    let (_, _, _, hour, minute, second) = session.ut1_to_utc(local_jd, local_jd >= 2299160.5);
    Ok((dt, format!("{:02}:{:02}:{:02}", hour, minute, second as i64)))
}

/// `getSunRiseTime@3512`。
/// Return PerChart's source-compatible planetary-hour ruler.
pub fn timer_star(params: &Value, chart: &Value) -> Result<String, String> {
    calculate_timer_star(&Timing::new(params, chart)?, None)
}
/// Return PerChart's weekday ruler when a planetary day cannot be calculated.
pub(crate) fn dayer_star(params: &Value, chart: &Value) -> Result<&'static str, String> {
    let base = Timing::new(params, chart)?;
    Ok(DAYER_STAR[sunday_base_weekday(chart_jdn(&base)? as i64)])
}
/// Return the requested center or apparent sunrise string.
pub fn sun_rise_time(params: &Value, chart: &Value) -> Result<String, String> {
    Ok(sun_event(&Timing::new(params, chart)?, 5.0, false)?.1)
}
/// Return the requested center or apparent sunset string.
pub fn sun_set_time(params: &Value, chart: &Value) -> Result<String, String> {
    Ok(sun_event(&Timing::new(params, chart)?, 17.0, true)?.1)
}


/// Attach the PerChart fields to the chart using its actual source location.
pub(crate) fn update(chart: &mut Value, params: &Value) -> Result<(), String> {
    let (jdn, rise, set, timer) = {
        let base = Timing::new(params, chart)?;
        let (rise_jd, rise) = sun_event(&base, 5.0, false)?;
        let set = sun_event(&base, 17.0, true)?.1;
        (chart_jdn(&base)? as i64, rise, set, calculate_timer_star(&base, Some(rise_jd))?)
    };
    let day = sunday_base_weekday(jdn);
    let c = chart["chart"].as_object_mut().ok_or("派生盘缺星盘数据")?;
    c.insert("dayofweek".into(), json!(WEEKDAYS[day]));
    c.insert("dayerStar".into(), json!(DAYER_STAR[day]));
    c.insert("timerStar".into(), json!(timer));
    c.insert("sunRiseTime".into(), json!(rise));
    c.insert("sunSetTime".into(), json!(set));
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn weekday_bases_match_flatlib() {
        // 2000-01-01 是周六：flatlib 0=周日基 → 6。
        assert_eq!(sunday_base_weekday(2451545), 6);
        // 1990-01-01 是周一 → 1。
        assert_eq!(sunday_base_weekday(2447893), 1);
    }

    #[test]
    fn timer_index_matches_reference_tables() {
        // dayerStar[1]="Moon"（周一）→ timerStar 里 Moon 在末位 = 6。
        assert_eq!(timer_index_for_day(1), 6);
        // dayerStar[6]="Saturn"（周六）→ timerStar 首位 = 0。
        assert_eq!(timer_index_for_day(6), 0);
    }

    #[test]
    fn corrected_local_matches_python_probe() {
        // 参考实测（固定核心 Python：2000/01/01 12:34:56 +08:00 lat 26n04 lon 119e19）
        //   Datetime.jd                          = 2451544.690925926
        //   getOffsetByDate(birth, zone, lon, true) = -353 秒 → offsetjdn = -0.004085648148148148
        //   Datetime.fromJD(jd + offsetjdn).toCNString() = "2000-01-01 12:29:02"
        //   ⇒ date.jdn = 2451545（周六）、h = 12 + 29/60 + 2/3600 = 12.483888…
        let offsetjdn = -353.0 / 3600.0 / 24.0;
        let jd = 2451544.690_925_926_f64;
        let (date_jdn, weekday, hour) = corrected_local(jd + offsetjdn, 8.0);
        assert_eq!(date_jdn, 2451545);
        assert_eq!(weekday, 6, "2000-01-01 是周六（flatlib 0=周日基）");
        assert!(
            (hour - (12.0 + 29.0 / 60.0 + 2.0 / 3600.0)).abs() < 1e-12,
            "校正后应为 12:29:02（h=12.483888…），实际 {hour}"
        );
    }
}
