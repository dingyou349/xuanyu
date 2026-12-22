//! Native IndiaChartKernel port; the reference Python is used only by test oracles.
use xuanyu_ephe::chart_parameters;
use xuanyu_ephe as ephemeris;
use xuanyu_ephe::{EphemerisSession, SiderealMode};
use serde_json::{json, Value};
use std::ffi::CStr;
use std::os::raw::{c_char, c_double, c_int};

extern "C" {
    fn swe_calc_ut(
        jd: c_double,
        body: c_int,
        flags: c_int,
        result: *mut c_double,
        error: *mut c_char,
    ) -> c_int;
    fn swe_cotrans(input: *const c_double, output: *mut c_double, epsilon: c_double);
    fn swe_rise_trans(
        jd: c_double,
        body: c_int,
        star: *mut c_char,
        flags: c_int,
        rsmi: c_int,
        geo: *mut c_double,
        pressure: c_double,
        temperature: c_double,
        result: *mut c_double,
        error: *mut c_char,
    ) -> c_int;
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

const OBJECT_ORDER: [&str; 23] = [
    "Sun",
    "Moon",
    "Mercury",
    "Venus",
    "Mars",
    "Jupiter",
    "Saturn",
    "Uranus",
    "Neptune",
    "Pluto",
    "Chiron",
    "North Node",
    "South Node",
    "Syzygy",
    "Pars Fortuna",
    "Dark Moon",
    "MoonSun",
    "SaturnMars",
    "JupiterVenus",
    "Asc",
    "Desc",
    "MC",
    "IC",
];
const LOT_ORDER: [&str; 33] = [
    "Pars Spirit",
    "Pars Faith",
    "Pars Substance",
    "Pars Wedding [Male]",
    "Pars Wedding [Female]",
    "Pars Sons",
    "Pars Father",
    "Pars Mother",
    "Pars Brothers",
    "Pars Diseases",
    "Pars Death",
    "Pars Travel",
    "Pars Friends",
    "Pars Enemies",
    "Pars Saturn",
    "Pars Jupiter",
    "Pars Mars",
    "Pars Venus",
    "Pars Mercury",
    "Pars Horsemanship",
    "Pars Life",
    "Pars Radix",
    "Pars Eros",
    "Pars Necessity",
    "Pars Courage",
    "Pars Victory",
    "Pars Nemesis",
    "Pars Basis",
    "Pars Exaltation",
    "Pars Sons Valens",
    "Pars Daughters",
    "Pars Praxis",
    "Pars Wedding Dorothean",
];

use crate::india_primitives::{norm, SIGNS};
fn distance(a: f64, b: f64) -> f64 {
    norm(b - a)
}
fn positive_distance(a: f64, b: f64) -> f64 {
    norm(b - a + 360.0)
}
fn closest(a: f64, b: f64) -> f64 {
    let d = distance(a, b);
    if d <= 180.0 {
        d
    } else {
        d - 360.0
    }
}
fn eq_coords(lon: f64, lat: f64, epsilon: f64) -> [f64; 3] {
    let input = [lon, lat, 1.0];
    let mut output = [0.0; 3];
    // Pure coordinate transform: these arguments do not read mutable Swiss state.
    unsafe { swe_cotrans(input.as_ptr(), output.as_mut_ptr(), epsilon) };
    output
}

/// Physical coordinates use the apparent tropical longitude and the date's
/// true obliquity. Sidereal longitudes remain unchanged for signs and houses.
#[derive(Clone, Copy)]
struct PhysicalFrame {
    offset: f64,
    obliquity: f64,
}

impl PhysicalFrame {
    fn for_date(session: &EphemerisSession, jd: f64) -> Result<Self, String> {
        let flags = ephemeris::SWIEPH | ephemeris::SPEED | ephemeris::SIDEREAL;
        Ok(Self {
            offset: session.apparent_ayanamsa(jd, flags)?,
            obliquity: calc(session, jd, -1, 0)?[0],
        })
    }

    fn equatorial(self, lon: f64, lat: f64) -> [f64; 3] {
        let mut result = eq_coords(norm(lon + self.offset), lat, -self.obliquity);
        result[0] = norm(result[0]);
        result
    }
}

fn frame_from_response(response: &Value) -> Result<PhysicalFrame, String> {
    let jd = response["chart"]["date"]["jd"].as_f64().ok_or("Missing India chart JD")?;
    let mode = normalize_ayanamsa(&response["params"]["ayanamsa"])["mode"]
        .as_i64().ok_or("Missing India sidereal mode")? as i32;
    let session = EphemerisSession::new(Some(SiderealMode { mode, t0: 0.0, ayan_t0: 0.0 }))?;
    PhysicalFrame::for_date(&session, jd)
}
fn relocate(point: &mut Value, longitude: f64) {
    let lon = norm(longitude);
    point["lon"] = json!(lon);
    point["signlon"] = json!(lon % 30.0);
    point["sign"] = json!(SIGNS[(lon / 30.0) as usize % 12]);
}
fn generic(id: &str, kind: &str, lon: f64) -> Value {
    let mut point = json!({"id":id,"type":kind,"lon":0.0,"lat":0.0,"ra":0.0,"decl":0.0,
        "sign":"Aries","signlon":0.0,"azimuth":0.0,"altitudeTrue":0.0,"altitudeAppa":0.0});
    relocate(&mut point, lon);
    point
}
fn number(value: &Value) -> Result<f64, String> {
    value
        .as_bool()
        .map(|flag| f64::from(u8::from(flag)))
        .or_else(|| value.as_f64())
        .filter(|n| n.is_finite())
        .ok_or_else(|| format!("Invalid numeric value: {value}"))
}
fn angle_value(value: &Value) -> Result<f64, String> {
    if let Some(text) = value.as_str() {
        let sign = if text.starts_with('-') { -1.0 } else { 1.0 };
        let mut result = 0.0;
        // Python parses every integer before _fixSlist truncates after seconds.
        // Parse the integer grammar without a machine-width abs: i64::MIN is
        // a valid Python integer, but its resulting JD must still be checked.
        for (index, part) in text.split(':').enumerate() {
            let integer =
                python_integer_text(part).ok_or_else(|| format!("Invalid time/angle: {text}"))?;
            if index < 3 {
                let n = integer
                    .parse::<f64>()
                    .ok()
                    .filter(|n| n.is_finite())
                    .ok_or("Time/angle outside native numeric range")?;
                result += n.abs() / 60_f64.powi(index as i32);
            }
        }
        return Ok(sign * result);
    }
    if let Some(parts) = value.as_array() {
        let first = parts.first().ok_or("An angle list cannot be empty")?;
        let signed = first.as_str();
        let mut result = 0.0;
        // flatlib angle.toFloat always consumes a list's first element as the
        // sign slot, even when it is numeric. Match the executed source rule.
        for (index, part) in parts.iter().skip(1).enumerate() {
            result += number(part)? / 60_f64.powi(index as i32);
        }
        return Ok(if signed == Some("-") { -result } else { result });
    }
    number(value)
}
pub(crate) fn coordinate(value: &Value) -> Result<f64, String> {
    if let Some(text) = value.as_str() {
        let trimmed = text.trim();
        if let Some(decimal) = plain_decimal(trimmed, true) {
            return decimal
                .parse::<f64>()
                .ok()
                .filter(|n| n.is_finite())
                .ok_or("Coordinate outside native numeric range".into());
        }
        if let Some(direction) = trimmed.chars().last().filter(|c| "NSEWnsew".contains(*c)) {
            let digits = &trimmed[..trimmed.len() - 1];
            if let Some(decimal) = plain_decimal(digits, false) {
                let coordinate = decimal
                    .parse::<f64>()
                    .ok()
                    .filter(|n| n.is_finite())
                    .ok_or("Coordinate outside native numeric range")?;
                return Ok(coordinate
                    * if "SWsw".contains(direction) {
                        -1.0
                    } else {
                        1.0
                    });
            }
        }
        let upper = text.to_uppercase();
        for direction in ['N', 'S', 'E', 'W'] {
            if upper.contains(direction) {
                let signed = format!(
                    "{}{}",
                    if direction == 'S' || direction == 'W' {
                        "-"
                    } else {
                        "+"
                    },
                    upper.replace(direction, ":")
                );
                return angle_value(&json!(signed));
            }
        }
    }
    angle_value(value)
}

fn plain_decimal(text: &str, signed: bool) -> Option<String> {
    let mut digits = ascii_decimal_digits(text);
    let unsigned = if signed {
        digits.strip_prefix(['+', '-']).unwrap_or(&digits)
    } else {
        &digits
    };
    let mut parts = unsigned.split('.');
    let integer = parts.next()?;
    if integer.is_empty() || !integer.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    if let Some(fraction) = parts.next() {
        if fraction.is_empty()
            || !fraction.bytes().all(|byte| byte.is_ascii_digit())
            || parts.next().is_some()
        {
            return None;
        }
    }
    // Keep the original explicit sign while mapping Python Unicode decimals.
    Some(std::mem::take(&mut digits))
}
fn flattened(params: &Value) -> Result<Value, String> {
    let direct = params
        .as_object()
        .ok_or("India chart parameters must be an object")?;
    let mut merged = direct
        .get("options")
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default();
    merged.extend(direct.clone());
    Ok(Value::Object(merged))
}
#[derive(Clone)]
struct SourceInput {
    data: Value,
    birth: String,
    is_bc: bool,
    jdn: i64,
    hour: f64,
    zone: f64,
    jd: f64,
    lat: f64,
    lon: f64,
}
fn date_jdn(year: i64, month: i64, day: i64) -> Result<i64, String> {
    // Every input is bounded by i64 parsing. Widen before arithmetic so even
    // extreme month/day normalization stays far below i128's range; checked
    // narrowing rejects a JDN that cannot be represented natively.
    let (year, month, day) = (i128::from(year), i128::from(month), i128::from(day));
    let a = (14 - month).div_euclid(12);
    let mut y = year + 4800 - a;
    if year < 0 {
        y += 1;
    }
    let m = month + 12 * a - 3;
    let base = day + (153 * m + 2).div_euclid(5) + 365 * y + y.div_euclid(4);
    let result = if (year, month, day) >= (1582, 10, 15) {
        base - y.div_euclid(100) + y.div_euclid(400) - 32045
    } else {
        base - 32083
    };
    i64::try_from(result).map_err(|_| "India date outside native integer range".into())
}

// Largest astronomical interval explicitly defined by the pinned C core
// (sweph.h JPL_DE431_START/END). This checks scalar safety before any C call;
// actual planet/data availability remains Swiss's own error/fallback decision.
const NATIVE_JD_RANGE: std::ops::RangeInclusive<f64> = -3_027_215.5..=7_930_192.5;
fn validate_jd(jd: f64) -> Result<(), String> {
    if !jd.is_finite() || !NATIVE_JD_RANGE.contains(&jd) {
        Err("India JD outside native ephemeris scalar range".into())
    } else {
        Ok(())
    }
}

fn validate_civil_jd(jd: f64) -> Result<(), String> {
    // Pure Julian-day calls with fixed, already-safe scalar arguments. Swiss's
    // civil formatter converts the year to int32 and, after 1972, stores
    // YYYYMMDD in int32. Calendar display can exceed astronomical epochs when
    // a large time and offset cancel; use those actual C bounds here.
    let minimum = ephemeris::julian_day(-2_000_000_000, 1, 1, 0.0, false);
    let maximum = ephemeris::julian_day(214_747, 12, 31, 23.999999, true);
    if !jd.is_finite() || !(minimum..=maximum).contains(&jd) {
        Err("India civil JD outside native scalar range".into())
    } else {
        Ok(())
    }
}
impl SourceInput {
    fn parse(params: &Value) -> Result<Self, String> {
        let data = flattened(params)?;
        let raw = data["date"]
            .as_str()
            .ok_or("India chart date is required")?;
        let mut parts: Vec<&str> = raw.split('/').collect();
        if parts.len() == 1 {
            parts = raw.split('-').collect();
        }
        let (mut year, month, day) = if parts.len() == 4 {
            (format!("-{}", parts[1]), parts[2], parts[3])
        } else if parts.len() == 3 {
            (parts[0].to_owned(), parts[1], parts[2])
        } else {
            return Err("Invalid India date".into());
        };
        let mut is_bc = data
            .get("ad")
            .map(|v| python_int(v).ok_or("Invalid ad parameter"))
            .transpose()?
            .map(|v| v != 1)
            .unwrap_or(false);
        if is_bc && !year.starts_with('-') {
            year = format!("-{year}");
        }
        if year.starts_with('-') {
            is_bc = true;
        }
        let y = python_integer_text(&year)
            .and_then(|text| text.parse::<i64>().ok())
            .ok_or("Invalid or unsupported year")?;
        let m = python_integer_text(month)
            .and_then(|text| text.parse::<i64>().ok())
            .ok_or("Invalid or unsupported month")?;
        let d = python_integer_text(day)
            .and_then(|text| text.parse::<i64>().ok())
            .ok_or("Invalid or unsupported day")?;
        let hour = angle_value(data.get("time").ok_or("time is required")?)?;
        let zone = angle_value(data.get("zone").ok_or("zone is required")?)?;
        let lat = coordinate(data.get("lat").ok_or("lat is required")?)?;
        let lon = coordinate(data.get("lon").ok_or("lon is required")?)?;
        let jdn = date_jdn(y, m, d)?;
        let jd = jdn as f64 + hour / 24.0 - zone / 24.0 - 0.5;
        validate_jd(jd)?;
        // Sunrise formatting later converts local JD to integer civil fields.
        // A huge offset/time pair must not bypass that guard by cancellation.
        validate_civil_jd(jdn as f64 + hour / 24.0 - 0.5)?;
        if lat.abs() > 90.0 {
            return Err("Latitude must be within -90..90".into());
        }
        let birth = format!("{year}-{month}-{day} {}", python_string(&data["time"]));
        Ok(Self {
            data,
            birth,
            is_bc,
            jdn,
            hour,
            zone,
            jd,
            lat,
            lon,
        })
    }
    fn datetime(&self) -> Value {
        let mut datetime = datetime_json(self.jdn, self.hour, self.zone);
        if self.data["time"].is_boolean() {
            datetime["time"]["value"] = self.data["time"].clone();
        }
        datetime["utcoffset"]["value"] = self.zone_value();
        datetime
    }
    fn zone_value(&self) -> Value {
        if self.data["zone"].is_boolean() {
            self.data["zone"].clone()
        } else {
            json!(self.zone)
        }
    }
}
fn datetime_json(jdn: i64, hour: f64, zone: f64) -> Value {
    json!({"date":{"jdn":jdn},"time":{"value":hour},"utcoffset":{"value":zone},
        "jd":jdn as f64+hour/24.0-zone/24.0-0.5})
}
fn round_even(value: f64) -> f64 {
    let floor = value.floor();
    let frac = value - floor;
    if frac < 0.5 {
        floor
    } else if frac > 0.5 || floor % 2.0 != 0.0 {
        floor + 1.0
    } else {
        floor
    }
}
fn datetime_from_jd(jd: f64, zone_value: &Value) -> Value {
    let zone = number(zone_value).unwrap();
    let local = jd + zone / 24.0;
    let jdn = round_even(local) as i64;
    let mut datetime = datetime_json(jdn, (local + 0.5 - jdn as f64) * 24.0, zone);
    datetime["utcoffset"]["value"] = zone_value.clone();
    datetime
}
fn datetime_time_string(datetime: &Value) -> Result<String, String> {
    let jd = datetime["jd"].as_f64().unwrap();
    let zone = number(&datetime["utcoffset"]["value"]).unwrap();
    validate_civil_jd(jd + zone / 24.0)?;
    let gregorian = i32::from(jd >= 2_299_161.0 - zone / 24.0 - 0.5);
    let (mut y, mut m, mut d, mut h, mut minute, mut second) = (0, 0, 0, 0, 0, 0.0);
    // Swiss writes the six supplied output values. The routine reads leap-second
    // tables; callers keep their EphemerisSession alive throughout formatting.
    unsafe {
        swe_jdut1_to_utc(
            jd + zone / 24.0,
            gregorian,
            &mut y,
            &mut m,
            &mut d,
            &mut h,
            &mut minute,
            &mut second,
        )
    };
    Ok(format!("{h:02}:{minute:02}:{:02}", second as i64))
}
fn calc(session: &EphemerisSession, jd: f64, body: i32, flags: i32) -> Result<[f64; 6], String> {
    match session.planet(jd, body, flags) {
        Ok(result) => Ok(result),
        Err(error) if error.contains("fallback rejected") => {
            // Source calc_ut accepts a genuine Moshier result when Swiss data is
            // outside the packaged range. Keep the same session guard here.
            let mut result = [0.0; 6];
            let mut message = [0 as c_char; 256];
            let code =
                unsafe { swe_calc_ut(jd, body, flags, result.as_mut_ptr(), message.as_mut_ptr()) };
            if code < 0 || result.iter().any(|v| !v.is_finite()) {
                Err(unsafe { CStr::from_ptr(message.as_ptr()) }
                    .to_string_lossy()
                    .into_owned())
            } else {
                Ok(result)
            }
        }
        Err(error) => Err(error),
    }
}
fn horizontal(session: &EphemerisSession, input: &SourceInput, point: &mut Value, frame: PhysicalFrame) {
    let coords = session.horizontal(
        input.jd,
        input.lon,
        input.lat,
        150.0,
        norm(point["lon"].as_f64().unwrap() + frame.offset),
        point["lat"].as_f64().unwrap(),
    );
    point["azimuth"] = json!(coords[0]);
    point["altitudeTrue"] = json!(coords[1]);
    point["altitudeAppa"] = json!(coords[2]);
}
fn planet(
    session: &EphemerisSession,
    input: &SourceInput,
    id: &str,
    jd: f64,
    body: i32,
    frame: PhysicalFrame,
) -> Result<Value, String> {
    let flags = ephemeris::SWIEPH | ephemeris::SPEED | ephemeris::SIDEREAL;
    let eclip = calc(session, jd, body, flags)?;
    let eq = calc(session, jd, body, (flags & !ephemeris::SIDEREAL) | ephemeris::EQUATORIAL)?;
    let mut point = generic(id, "Planet", eclip[0]);
    point["lat"] = json!(eclip[1]);
    point["lonspeed"] = json!(eclip[3]);
    point["latspeed"] = json!(eclip[4]);
    point["ra"] = json!(norm(eq[0]));
    point["decl"] = json!(eq[1]);
    point["raspeed"] = json!(eq[3]);
    point["declspeed"] = json!(eq[4]);
    horizontal(session, input, &mut point, frame);
    Ok(point)
}
pub(crate) fn diurnal(session: &EphemerisSession, jd: f64, sun: &Value, mc: f64, lat: f64) -> Result<bool, String> {
    Ok(diurnal_in_frame(sun, mc, lat, PhysicalFrame::for_date(session, jd)?))
}
fn diurnal_in_frame(sun: &Value, mc: f64, lat: f64, frame: PhysicalFrame) -> bool {
    let eq = frame.equatorial(sun["lon"].as_f64().unwrap(), sun["lat"].as_f64().unwrap());
    let mc_ra = frame.equatorial(mc, 0.0)[0];
    let x = eq[1].to_radians().tan() * lat.to_radians().tan();
    let ad = if x >= 1.0 {
        90.0
    } else if x <= -1.0 {
        -90.0
    } else {
        x.asin().to_degrees()
    };
    closest(mc_ra, eq[0]).abs() <= (180.0 + 2.0 * ad) / 2.0 + 0.0003
}
fn find<'a>(points: &'a [Value], id: &str) -> Result<&'a Value, String> {
    points
        .iter()
        .find(|point| point["id"].as_str() == Some(id))
        .ok_or_else(|| format!("Missing India object {id}"))
}
fn syzygy_jd(session: &EphemerisSession, mut jd: f64) -> Result<f64, String> {
    let flags = ephemeris::SWIEPH | ephemeris::SPEED;
    let mut dist = distance(
        calc(session, jd, 0, flags)?[0],
        calc(session, jd, 1, flags)?[0],
    );
    let offset = if dist >= 180.0 { 180.0 } else { 0.0 };
    for _ in 0..256 {
        if dist.abs() <= 0.0003 {
            return Ok(jd);
        }
        jd -= dist / 13.1833;
        dist = closest(
            calc(session, jd, 0, flags)?[0] - offset,
            calc(session, jd, 1, flags)?[0],
        );
    }
    Err("Syzygy iteration did not converge".into())
}
/// Exact source `flatlib.ephem.eph._lastEvent` (used by `lastSunrise` / `lastSunset`):
/// the latest rise/set event at or before `jd`, checking `jd - 2.0` if `jd - 1.0`
/// lands after `jd` and checking `first + 1/1440` when two events fall in `(jd-1, jd]`.
pub fn last_sun_event_with_session(
    _session: &EphemerisSession,
    jd: f64,
    lat: f64,
    lon: f64,
    rise: bool,
) -> Result<f64, String> {
    let next_fn = |start_jd: f64| -> Result<f64, String> {
        let mut geo = [lon, lat, 0.0];
        let mut event = [0.0; 10];
        let mut error = [0 as c_char; 256];
        let status = unsafe {
            swe_rise_trans(
                start_jd,
                0,
                std::ptr::null_mut(),
                ephemeris::SWIEPH,
                if rise { 1 } else { 2 },
                geo.as_mut_ptr(),
                0.0,
                0.0,
                event.as_mut_ptr(),
                error.as_mut_ptr(),
            )
        };
        // Source pyswisseph returns status -2 with JD=0 for polar night.
        // Its caller treats that as a real numeric result.
        // Only status -1 raises.
        if status == -1 || status < -2 || !event[0].is_finite() {
            return Err(format!(
                "KP sunrise calculation unavailable (Swiss status {status}): {}",
                unsafe { CStr::from_ptr(error.as_ptr()) }.to_string_lossy()
            ));
        }
        Ok(event[0])
    };
    let mut first = next_fn(jd - 1.0)?;
    if first > jd {
        match next_fn(jd - 2.0) {
            Ok(earlier) if earlier <= jd => first = earlier,
            _ => return Ok(first),
        }
    }
    if let Ok(later) = next_fn(first + 1.0 / 1440.0) {
        if first <= later && later <= jd {
            return Ok(later);
        }
    }
    Ok(first)
}

/// Exact source `flatlib.ephem.eph.lastSunrise(jd, lat, lon)`.
pub fn last_sunrise_jd(jd:f64, lat:f64, lon:f64)->Result<f64,String> {
    use std::collections::HashMap;
    use std::sync::{Mutex,OnceLock};
    // Bounded memoization, keyed by ALL three physical Swiss inputs:
    // 249 different KP question numbers commonly share one actual question time.
    // Unlike a weekday lookup table, every value originates in Swiss ephemeris.
    type SunriseCache=Mutex<HashMap<(u64,u64,u64),Result<f64,String>>>;
    static CACHE:OnceLock<SunriseCache>=OnceLock::new();
    let cache=CACHE.get_or_init(||Mutex::new(HashMap::new()));
    let key=(jd.to_bits(),lat.to_bits(),lon.to_bits());
    if let Ok(map)=cache.lock() {
        if let Some(found)=map.get(&key) {return found.clone();}
    }
    let result=(||{
        let session=EphemerisSession::new(None)?;
        last_sun_event_with_session(&session,jd,lat,lon,true)
    })();
    if let Ok(mut map)=cache.lock(){
        if map.len()>=128 {map.clear();}
        map.insert(key,result.clone());
    }
    result
}

fn next_transit(
    _session: &EphemerisSession,
    jd: f64,
    input: &SourceInput,
    rise: bool,
) -> Result<f64, String> {
    let mut geo = [input.lon, input.lat, 0.0];
    let mut event = [0.0; 10];
    let mut error = [0 as c_char; 256];
    let status = unsafe {
        swe_rise_trans(
            jd,
            0,
            std::ptr::null_mut(),
            ephemeris::SWIEPH,
            if rise { 1 } else { 2 },
            geo.as_mut_ptr(),
            0.0,
            0.0,
            event.as_mut_ptr(),
            error.as_mut_ptr(),
        )
    };
    // pyswisseph returns status -2 and a zero time for a circumpolar object.
    if status == -1 {
        return Err(unsafe { CStr::from_ptr(error.as_ptr()) }
            .to_string_lossy()
            .into_owned());
    }
    Ok(event[0])
}
fn civil_day_sunrise(session: &EphemerisSession, input: &SourceInput) -> Result<f64, String> {
    // Source IndiaChartKernel._civilDaySunrise: nextSunrise from local 00:00:00 of birth civil date.
    let midnight_jd = input.jdn as f64 - input.zone / 24.0 - 0.5;
    next_transit(session, midnight_jd, input, true)
}
fn rise_set(session: &EphemerisSession, input: &SourceInput) -> Value {
    let times = (|| -> Result<(String, String), String> {
        let sunrise = civil_day_sunrise(session, input)?;
        let sunset = next_transit(session, sunrise, input, false)?;
        Ok((
            datetime_time_string(&datetime_from_jd(sunrise, &input.zone_value()))?,
            datetime_time_string(&datetime_from_jd(sunset, &input.zone_value()))?,
        ))
    })();
    let (sunrise, sunset) = times.unwrap_or_default();
    json!({"sunrise":sunrise,"sunset":sunset,"moonrise":"","moonset":"","source":"swisseph.rise_trans"})
}
pub fn india_sunrise_info(params: &Value) -> Result<Value, String> {
    let input = SourceInput::parse(params)?;
    let session = EphemerisSession::new(None)?;
    let sunrise = civil_day_sunrise(&session, &input).and_then(|jd| {
        let datetime = datetime_from_jd(jd, &input.zone_value());
        let time = datetime_time_string(&datetime)?;
        Ok((datetime, time))
    });
    let (datetime, time) = sunrise.unwrap_or_else(|_| (input.datetime(), String::new()));
    Ok(json!({"datetime":datetime,"timeStr":time}))
}

fn part_lon(
    id: &str,
    objects: &[Value],
    angles: &[Value],
    houses: &[Value],
    is_day: bool,
) -> Result<f64, String> {
    let asc = find(angles, "Asc")?["lon"].as_f64().unwrap();
    if id == "Pars Basis" {
        let f = norm(part_lon("Pars Fortuna", objects, angles, houses, is_day)?);
        let s = norm(part_lon("Pars Spirit", objects, angles, houses, is_day)?);
        let arc = distance(f, s);
        return Ok(asc + arc.min(360.0 - arc));
    }
    if id == "Pars Exaltation" {
        return Ok(asc
            + if is_day {
                19.0 - obj_lon("Sun", objects, angles, houses, is_day)?
            } else {
                33.0 - obj_lon("Moon", objects, angles, houses, is_day)?
            });
    }
    let (a, b, c, reverse) = match id {
        "Pars Fortuna" => ("Sun", "Moon", "Asc", true),
        "Pars Spirit" => ("Moon", "Sun", "Asc", true),
        "Pars Faith" => ("Moon", "Mercury", "Asc", true),
        "Pars Substance" => ("$RHouse2", "House2", "Asc", false),
        "Pars Wedding [Male]" => ("Saturn", "Venus", "Asc", false),
        "Pars Wedding [Female]" => ("Venus", "Saturn", "Asc", false),
        "Pars Sons" => ("Jupiter", "Saturn", "Asc", true),
        "Pars Father" => ("Sun", "Saturn", "Asc", true),
        "Pars Mother" => ("Venus", "Moon", "Asc", true),
        "Pars Brothers" => ("Saturn", "Jupiter", "Asc", false),
        "Pars Diseases" => ("Saturn", "Mars", "Asc", true),
        "Pars Death" => ("Moon", "House8", "Saturn", false),
        "Pars Travel" => ("$RHouse9", "House9", "Asc", false),
        "Pars Friends" => ("Moon", "Mercury", "Asc", false),
        "Pars Enemies" => ("$RHouse12", "House12", "Asc", false),
        "Pars Saturn" | "Pars Nemesis" => ("Saturn", "Pars Fortuna", "Asc", true),
        "Pars Jupiter" | "Pars Victory" => ("Pars Spirit", "Jupiter", "Asc", true),
        "Pars Mars" | "Pars Courage" => ("Mars", "Pars Fortuna", "Asc", true),
        "Pars Venus" => ("Pars Spirit", "Venus", "Asc", true),
        "Pars Mercury" | "Pars Necessity" => ("Mercury", "Pars Fortuna", "Asc", true),
        "Pars Horsemanship" => ("Saturn", "Moon", "Asc", true),
        "Pars Life" => ("Syzygy", "Moon", "Asc", false),
        "Pars Radix" => ("Moon", "Syzygy", "Asc", false),
        // Paulus' Eros uses the same day/night formula as Pars Venus.
        "Pars Eros" => ("Pars Spirit", "Venus", "Asc", true),
        "Pars Sons Valens" => ("Jupiter", "Mercury", "Asc", true),
        "Pars Daughters" => ("Jupiter", "Venus", "Asc", true),
        "Pars Praxis" => ("Mercury", "Mars", "Asc", true),
        "Pars Wedding Dorothean" => ("Sun", "Venus", "Asc", true),
        _ => return Err(format!("Unknown part {id}")),
    };
    let (a, b) = if !is_day && reverse { (b, a) } else { (a, b) };
    let alon = obj_lon(a, objects, angles, houses, is_day)?;
    let blon = obj_lon(b, objects, angles, houses, is_day)?;
    let clon = obj_lon(c, objects, angles, houses, is_day)?;
    Ok(clon + blon - alon)
}
fn obj_lon(
    id: &str,
    objects: &[Value],
    angles: &[Value],
    houses: &[Value],
    is_day: bool,
) -> Result<f64, String> {
    if let Some(id) = id.strip_prefix("$R") {
        let house = find(houses, id)?;
        let sign = (house["lon"].as_f64().unwrap() / 30.0) as usize % 12;
        return obj_lon(RULERS[sign], objects, angles, houses, is_day);
    }
    if id.starts_with("Pars") {
        return part_lon(id, objects, angles, houses, is_day);
    }
    Ok(objects
        .iter()
        .chain(angles)
        .chain(houses)
        .find(|point| point["id"].as_str() == Some(id))
        .and_then(|point| point["lon"].as_f64())
        .ok_or_else(|| format!("Missing part operand {id}"))?)
}
fn source_order(points: &mut [Value], order: &[&str]) {
    points.sort_by_key(|point| {
        order
            .iter()
            .position(|id| point["id"].as_str() == Some(id))
            .unwrap_or(order.len())
    });
}
fn sort_longitudes(points: &mut [Value]) {
    points.sort_by(|a, b| {
        a["lon"]
            .as_f64()
            .unwrap()
            .total_cmp(&b["lon"].as_f64().unwrap())
    });
}

pub fn compute_india_kernel(params: &Value) -> Result<Value, String> {
    let input = SourceInput::parse(params)?;
    let data = &input.data;
    let ayanamsa = normalize_ayanamsa(
        data.get("indiaAyanamsa")
            .or_else(|| data.get("ayanamsa"))
            .or_else(|| data.get("siderealMode"))
            .unwrap_or(&Value::Null),
    );
    let (house_code, house_system) = normalize_house_system(
        data.get("indiaHsys")
            .or_else(|| data.get("hsys"))
            .unwrap_or(&Value::Null),
    );
    let session = EphemerisSession::new(Some(SiderealMode {
        mode: ayanamsa["mode"].as_i64().unwrap() as i32,
        t0: 0.0,
        ayan_t0: 0.0,
    }))?;
    let frame = PhysicalFrame::for_date(&session, input.jd)?;
    let definition = HOUSE_DEFINITIONS
        .iter()
        .find(|definition| definition.0 == house_code)
        .unwrap();
    let basecode = if house_code == 0 || house_code == 5 {
        b'P'
    } else {
        definition.4
    };
    let basehouses = session.houses(
        input.jd,
        input.lat,
        input.lon,
        basecode,
        ephemeris::SIDEREAL,
    )?;
    let mut houses: Vec<Value> = basehouses
        .cusps
        .iter()
        .enumerate()
        .map(|(index, lon)| {
            let mut house = generic(&format!("House{}", index + 1), "House", *lon);
            let eq = frame.equatorial(*lon, 0.0);
            house["ra"] = json!(eq[0]);
            house["decl"] = json!(eq[1]);
            house["size"] = json!(distance(*lon, basehouses.cusps[(index + 1) % 12]));
            house["hsys"] = house_system["flatlib"].clone();
            house["planets"] = json!([]);
            house["exalt"] = Value::Null;
            house["ruler"] = Value::Null;
            if let Some(fallback) = basehouses.fallback {
                house["hsysFallback"] = json!(fallback);
            }
            house
        })
        .collect();
    let asc = basehouses.angles[0];
    let mc = basehouses.angles[1];
    let mut angles: Vec<Value> = [
        ("Asc", asc),
        ("Desc", norm(asc + 180.0)),
        ("MC", mc),
        ("IC", norm(mc + 180.0)),
    ]
    .iter()
    .map(|(id, lon)| {
        let mut angle = generic(id, "Generic", *lon);
        let eq = frame.equatorial(*lon, 0.0);
        angle["ra"] = json!(eq[0]);
        angle["decl"] = json!(eq[1]);
        if *id == "Asc" {
            angle["eastPointLon"] = json!(basehouses.angles[4]);
        }
        horizontal(&session, &input, &mut angle, frame);
        angle
    })
    .collect();
    let mut objects = Vec::new();
    for (id, body) in [
        ("Sun", 0),
        ("Moon", 1),
        ("Mercury", 2),
        ("Venus", 3),
        ("Mars", 4),
        ("Jupiter", 5),
        ("Saturn", 6),
        ("Uranus", 7),
        ("Neptune", 8),
        ("Pluto", 9),
        ("Chiron", 15),
        ("North Node", 10),
    ] {
        match planet(&session, &input, id, input.jd, body, frame) {
            Ok(point) => objects.push(point),
            Err(error) => {
                if matches!(
                    id,
                    "Sun" | "Moon" | "Mercury" | "Venus" | "Mars" | "Jupiter" | "Saturn"
                ) {
                    return Err(error);
                }
            }
        }
    }
    if let Ok(north) = find(&objects, "North Node") {
        let mut south = north.clone();
        south["id"] = json!("South Node");
        relocate(&mut south, north["lon"].as_f64().unwrap() + 180.0);
        south["ra"] = json!(norm(north["ra"].as_f64().unwrap() + 180.0));
        for key in ["lat", "latspeed", "decl", "declspeed"] {
            south[key] = json!(-north[key].as_f64().unwrap());
        }
        horizontal(&session, &input, &mut south, frame);
        objects.push(south);
    }
    if let Ok(szjd) = syzygy_jd(&session, input.jd) {
        if let Ok(syzygy) = planet(&session, &input, "Syzygy", szjd, 1, frame) {
            objects.push(syzygy);
        }
    }
    let defaults = session.houses(input.jd, input.lat, input.lon, b'W', ephemeris::SIDEREAL)?;
    let sun = find(&objects, "Sun")?;
    let moon = find(&objects, "Moon")?;
    // Flatlib's Pars Fortuna helper uses true solar altitude at ground level;
    // the chart's day/night calculation below uses its own semiarc method.
    let fortune_day = session.horizontal(input.jd, input.lon, input.lat, 0.0,
        norm(sun["lon"].as_f64().unwrap() + frame.offset), sun["lat"].as_f64().unwrap())[1] > 0.0;
    let pf = if fortune_day {
        norm(defaults.angles[0] + moon["lon"].as_f64().unwrap() - sun["lon"].as_f64().unwrap())
    } else {
        norm(defaults.angles[0] + sun["lon"].as_f64().unwrap() - moon["lon"].as_f64().unwrap())
    };
    let mut fortune = generic("Pars Fortuna", "Planet", pf);
    let eq = frame.equatorial(pf, 0.0);
    fortune["ra"] = json!(eq[0]);
    fortune["decl"] = json!(eq[1]);
    for key in ["lonspeed", "latspeed", "raspeed", "declspeed"] {
        fortune[key] = json!(0.0);
    }
    horizontal(&session, &input, &mut fortune, frame);
    objects.push(fortune);
    if let Ok(dark) = planet(&session, &input, "Dark Moon", input.jd, 12, frame) {
        objects.push(dark);
    }
    for (first, second, id) in [
        ("Moon", "Sun", "MoonSun"),
        ("Saturn", "Mars", "SaturnMars"),
        ("Jupiter", "Venus", "JupiterVenus"),
    ] {
        let first = find(&objects, first)?;
        let second = find(&objects, second)?;
        let mut lon = (first["lon"].as_f64().unwrap() + second["lon"].as_f64().unwrap()) / 2.0;
        if (lon - first["lon"].as_f64().unwrap()).abs() > 90.0 {
            lon = norm(lon + 180.0);
        }
        let lat = (first["lat"].as_f64().unwrap() + second["lat"].as_f64().unwrap()) / 2.0;
        let mut middle = generic(id, "Middle", lon);
        middle["lat"] = json!(lat);
        middle["lonspeed"] = json!(0.0);
        middle["latspeed"] = json!(0.0);
        let eq = frame.equatorial(lon, lat);
        middle["ra"] = json!(eq[0]);
        middle["decl"] = json!(eq[1]);
        horizontal(&session, &input, &mut middle, frame);
        objects.push(middle);
    }
    let is_day = diurnal_in_frame(find(&objects, "Sun")?, mc, input.lat, frame);
    let mut lots = Vec::new();
    for id in LOT_ORDER {
        lots.push(generic(
            id,
            "Arabic Part",
            part_lon(id, &objects, &angles, &houses, is_day)?,
        ));
    }
    // Lots and midpoint values precede this India-specific cusp and node stage.
    if house_code == 0 || house_code == 5 {
        let start = if house_code == 0 {
            (asc / 30.0).floor() * 30.0
        } else {
            asc
        };
        for (index, house) in houses.iter_mut().enumerate() {
            let lon = norm(start + index as f64 * 30.0);
            relocate(house, lon);
            let eq = frame.equatorial(lon, 0.0);
            house["ra"] = json!(eq[0]);
            house["decl"] = json!(eq[1]);
            house["size"] = json!(30.0);
        }
    }
    let node = python_string(
        data.get("nodeType")
            .or_else(|| data.get("indiaNodeType"))
            .unwrap_or(&json!("mean")),
    )
    .trim()
    .to_lowercase();
    let node = if node == "true" { "true" } else { "mean" };
    if node == "true" {
        let flags = ephemeris::SWIEPH | ephemeris::SPEED | ephemeris::SIDEREAL;
        if let (Ok(eclip), Ok(eq)) = (
            calc(&session, input.jd, 11, flags),
            calc(&session, input.jd, 11, (flags & !ephemeris::SIDEREAL) | ephemeris::EQUATORIAL),
        ) {
            for point in &mut objects {
                if matches!(point["id"].as_str(), Some("North Node" | "South Node")) {
                    let south = point["id"] == json!("South Node");
                    relocate(point, eclip[0] + if south { 180.0 } else { 0.0 });
                    point["lat"] = json!(eclip[1] * if south { -1.0 } else { 1.0 });
                    point["lonspeed"] = json!(eclip[3]);
                    point["latspeed"] = json!(eclip[4] * if south { -1.0 } else { 1.0 });
                    point["ra"] = json!(norm(eq[0] + if south { 180.0 } else { 0.0 }));
                    point["decl"] = json!(eq[1] * if south { -1.0 } else { 1.0 });
                }
            }
        }
    }
    objects.append(&mut angles);
    let rise = rise_set(&session, &input);
    let mut response = json!({"params":{"birth":input.birth,"ad":if input.is_bc{-1}else{1},"lat":data["lat"],"lon":data["lon"],
        "chartnum":1,"varga":{"chartnum":1,"key":"d1","name":"Rashi","label":"D1 Rashi"},
        "hsys":house_code,"hsysLabel":house_system["label"],"ayanamsa":ayanamsa["key"],"ayanamsaLabel":ayanamsa["label"],
        "ayanamsaValue":session.ayanamsa(input.jd),"zone":data["zone"],"tradition":false,"zodiacal":"Sidereal","doubingSu28":0,
        "showPdBounds":data.get("showPdBounds").unwrap_or(&json!(1)),"pdtype":data.get("pdtype").unwrap_or(&json!(0)),
        "pdMethod":data.get("pdMethod").unwrap_or(&json!("india_kernel")),"pdTimeKey":data.get("pdTimeKey").unwrap_or(&json!("Birth")),
        "pdSyncRev":crate::india_varga::VARGA_ENGINE_VERSION,"engine":"IndiaChartKernel","nodeType":node},
        "chart":{"zodiacal":"Sidereal","date":input.datetime(),"geo":{"lat":input.lat,"lon":input.lon},"hsys":house_system["label"],
            "houses":houses,"objects":objects,"isDiurnal":is_day,"antiscias":{},"stars":[],"orientOccident":{},"fixedStarSu28":[],
            "fixedStars":[],"signsRA":[],"signsRaDoubingSu28":[],"su28Adjust":{},"su28Virtual":[],"beidou":[],"beiji":[],
            "timerStar":"","dayerStar":"","dayofweek":"","sunRiseTime":rise["sunrise"],"sunSetTime":rise["sunset"],
            "moonRiseTime":"","moonSetTime":"","riseSet":rise,"sunrise":rise["sunrise"],"sunset":rise["sunset"],"moonrise":"","moonset":""},
        "receptions":{"normal":[],"abnormal":[]},"mutuals":{},"declParallel":{"parallel":[],"contraParallel":{}},
        "aspects":{"normalAsp":[],"immediateAsp":[],"signAsp":[]},"lots":lots,
        "surround":{"planets":{},"attacks":{},"houses":{}},"guoStarSect":{"houses":[]}});
    if let Some(name) = data.get("name") {
        response["params"]["name"] = name.clone();
    }
    reinit_india_chart_in_frame(&mut response, frame)?;
    Ok(response)
}

pub fn reinit_india_chart(response: &mut Value) -> Result<(), String> {
    let frame = frame_from_response(response)?;
    reinit_india_chart_in_frame(response, frame)
}

fn reinit_india_chart_in_frame(response: &mut Value, frame: PhysicalFrame) -> Result<(), String> {
    let chart = response["chart"].as_object().ok_or("Missing India chart")?;
    let mut objects = chart["objects"]
        .as_array()
        .ok_or("Missing India objects")?
        .clone();
    let mut houses = chart["houses"]
        .as_array()
        .ok_or("Missing India houses")?
        .clone();
    let mut lots = response["lots"]
        .as_array()
        .ok_or("Missing India lots")?
        .clone();
    if houses.len() != 12 {
        return Err("India chart requires twelve houses".into());
    }
    source_order(&mut objects, &OBJECT_ORDER);
    source_order(&mut lots, &LOT_ORDER);
    houses.sort_by_key(|point| {
        point["id"]
            .as_str()
            .and_then(|id| id.strip_prefix("House"))
            .and_then(|n| n.parse::<usize>().ok())
            .unwrap_or(0)
    });
    let asc = find(&objects, "Asc")?["lon"]
        .as_f64()
        .ok_or("Missing Asc longitude")?;
    let mc = find(&objects, "MC")?["lon"]
        .as_f64()
        .ok_or("Missing MC longitude")?;
    let is_day = diurnal_in_frame(
        find(&objects, "Sun")?,
        mc,
        chart["geo"]["lat"].as_f64().ok_or("Missing latitude")?,
        frame,
    );
    for index in 0..12 {
        let sign = ((asc / 30.0) as usize + index) % 12;
        houses[index]["planets"] = json!([]);
        houses[index]["ruler"] = json!(RULERS[sign]);
        houses[index]["exalt"] = json!(EXALTS[sign]);
        let size = positive_distance(
            houses[index]["lon"].as_f64().unwrap(),
            houses[(index + 1) % 12]["lon"].as_f64().unwrap(),
        );
        houses[index]["size"] = json!(if size > 0.0 { size } else { 30.0 });
    }
    for point in objects.iter_mut().chain(&mut lots) {
        let lon = point["lon"].as_f64().ok_or("Missing object longitude")?;
        let index = houses
            .iter()
            .position(|house| {
                positive_distance(house["lon"].as_f64().unwrap(), lon)
                    < house["size"].as_f64().unwrap()
            })
            .unwrap_or(0);
        point["house"] = houses[index]["id"].clone();
        point["movedir"] = match point.get("lonspeed").and_then(Value::as_f64) {
            Some(speed) => json!(if speed.abs() < 0.0003 {
                "Stationary"
            } else if speed > 0.0 {
                "Direct"
            } else {
                "Retrograde"
            }),
            None => Value::Null,
        };
        point["dignities"] = essential_dignities(
            point["sign"].as_str().ok_or("Missing object sign")?,
            point["signlon"].as_f64().unwrap(),
        );
        point["selfDignity"] = json!([]);
        if !matches!(point["id"].as_str(), Some("Asc" | "Desc" | "MC" | "IC"))
            && point["type"] != json!("Arabic Part")
        {
            houses[index]["planets"]
                .as_array_mut()
                .unwrap()
                .push(point["id"].clone());
        }
    }
    sort_longitudes(&mut objects);
    sort_longitudes(&mut houses);
    sort_longitudes(&mut lots);
    response["chart"]["objects"] = json!(objects);
    response["chart"]["houses"] = json!(houses);
    response["chart"]["isDiurnal"] = json!(is_day);
    response["lots"] = json!(lots);
    Ok(())
}
pub fn apply_india_varga(
    response: &mut Value,
    chartnum: i64,
    variant: Option<&str>,
) -> Result<(), String> {
    let frame = frame_from_response(response)?;
    apply_india_varga_in_frame(response, chartnum, variant, frame)
}

fn apply_india_varga_in_frame(
    response: &mut Value,
    chartnum: i64,
    variant: Option<&str>,
    frame: PhysicalFrame,
) -> Result<(), String> {
    let d1_diurnal = response["chart"]["isDiurnal"].clone();
    let objects = response["chart"]["objects"]
        .as_array()
        .ok_or("Missing India objects")?;
    let (angles, planets): (Vec<Value>, Vec<Value>) = objects
        .iter()
        .cloned()
        .partition(|point| matches!(point["id"].as_str(), Some("Asc" | "Desc" | "MC" | "IC")));
    let (house_code, system) = normalize_house_system(&response["params"]["hsys"]);
    let mut perchart = json!({"houseCode":house_code,"house":system["flatlib"],"chart":{"angles":angles,
        "objects":planets,"houses":response["chart"]["houses"],"pars":response["lots"]}});
    crate::india_varga::apply_varga_chart(&mut perchart, chartnum, variant)?;
    // The pure varga helper has no chart date and intentionally retains its
    // historical 23.44-degree fallback. A real perchart has a physical frame.
    if perchart["vargaChart"]["chartnum"] != 1 {
        for house in perchart["chart"]["houses"].as_array_mut().ok_or("Missing India houses")? {
            let lon = house["lon"].as_f64().ok_or("Missing India house longitude")?;
            let eq = frame.equatorial(lon, 0.0);
            house["ra"] = json!(eq[0]);
            house["decl"] = json!(eq[1]);
        }
    }
    let mut combined = perchart["chart"]["objects"].as_array().unwrap().clone();
    combined.extend(perchart["chart"]["angles"].as_array().unwrap().clone());
    response["chart"]["objects"] = json!(combined);
    response["chart"]["houses"] = perchart["chart"]["houses"].clone();
    response["lots"] = perchart["chart"]["pars"].clone();
    response["params"]["chartnum"] = perchart["vargaChart"]["chartnum"].clone();
    response["params"]["varga"] = perchart["vargaChart"].clone();
    response["params"]["pdSyncRev"] = perchart["vargaEngineVersion"].clone();
    reinit_india_chart_in_frame(response, frame)?;
    if chartnum != 1 && !d1_diurnal.is_null() {
        response["chart"]["isDiurnal"] = d1_diurnal;
    }
    Ok(())
}
const AYANAMSA_LABELS: [&str; 47] = [
    "Fagan/Bradley",
    "Lahiri / Chitrapaksha",
    "De Luce",
    "Raman",
    "Usha/Shashi",
    "Krishnamurti / KP",
    "Djwhal Khul",
    "Yukteshwar",
    "J.N. Bhasin",
    "Babylonian/Kugler 1",
    "Babylonian/Kugler 2",
    "Babylonian/Kugler 3",
    "Babylonian/Huber",
    "Babylonian/Eta Piscium",
    "Aldebaran 15°Tau",
    "Hipparchos",
    "Sassanian",
    "Galactic Center 0°Sag",
    "J2000",
    "J1900",
    "B1950",
    "Surya Siddhanta",
    "Surya Siddhanta (mean Sun)",
    "Aryabhata",
    "Aryabhata (mean Sun)",
    "SS Revati",
    "SS Citra",
    "True Citra",
    "True Revati",
    "True Pushya",
    "Galactic Center (Gil Brand)",
    "Galactic Equator (IAU1958)",
    "Galactic Equator (true)",
    "Galactic Equator (mid-Mula)",
    "Skydram (Mardyks)",
    "True Mula (Chandra Hari)",
    "Galactic Center/Mula (Wilhelm)",
    "Aryabhata 522",
    "Babylonian/Britton",
    "Vedic / Sheoran",
    "Galactic Center (Cochrane)",
    "Galactic Equator (Fiorenza)",
    "Vettius Valens",
    "Lahiri 1940",
    "Lahiri VP285",
    "Krishnamurti VP291",
    "Lahiri ICRC (官定2022)",
];

// India menu indices are deliberately different from Western indices.
const HOUSE_DEFINITIONS: [(i64, &str, &str, &str, u8); 24] = [
    (0, "whole_sign", "Whole Sign / Rashi", "Whole Sign", b'W'),
    (2, "regiomontanus", "Regiomontanus", "Regiomontanus", b'R'),
    (3, "kp_placidus", "KP / Placidus", "Placidus", b'P'),
    (4, "koch", "Koch", "Koch", b'K'),
    (5, "equal_lagna", "Equal / Lagna Bhava", "Equal", b'A'),
    (
        6,
        "vehlow_equal",
        "Vehlow 等宫·命居宫中",
        "Vehlow Equal",
        b'V',
    ),
    (7, "sripati", "Sripati", "Sripati", b'S'),
    (8, "alcabitus", "Alcabitus", "Alcabitus", b'B'),
    (9, "porphyry", "Porphyry 波菲", "Porphyrius", b'O'),
    (10, "campanus", "Campanus", "Campanus", b'C'),
    (11, "morinus", "Morinus", "Morinus", b'M'),
    (12, "meridian", "Meridian / Axial", "Meridian", b'X'),
    (
        13,
        "polich_page",
        "Polich-Page / Topocentric",
        "Polich Page",
        b'T',
    ),
    (14, "equal_mc", "Equal MC", "Equal MC", b'D'),
    (15, "azimuthal", "Azimuthal / Horizon", "Azimuthal", b'H'),
    (
        16,
        "carter",
        "Carter Poli-Equatorial",
        "Carter Poli-Equatorial",
        b'F',
    ),
    (17, "sunshine", "Sunshine", "Sunshine", b'I'),
    (
        18,
        "sunshine_alt",
        "Sunshine Alt",
        "Sunshine Alternate",
        b'i',
    ),
    (19, "krusinski", "Krusinski", "Krusinski-Pisa-Goelzer", b'U'),
    (20, "pullen_sd", "Pullen SD", "Pullen SD", b'L'),
    (21, "pullen_sr", "Pullen SR", "Pullen SR", b'Q'),
    (22, "apc", "APC Houses", "APC Houses", b'Y'),
    (23, "savard_a", "Savard-A", "Savard-A", b'J'),
    (24, "equal_2", "Equal 2", "Equal 2", b'E'),
];

fn python_string(value: &Value) -> String {
    match value {
        Value::String(s) => s.clone(),
        Value::Null => "None".into(),
        Value::Bool(true) => "True".into(),
        Value::Bool(false) => "False".into(),
        Value::Array(values) => format!(
            "[{}]",
            values
                .iter()
                .map(python_repr)
                .collect::<Vec<_>>()
                .join(", ")
        ),
        Value::Object(values) => format!(
            "{{{}}}",
            values
                .iter()
                .map(|(key, value)| format!("{}: {}", python_repr(&json!(key)), python_repr(value)))
                .collect::<Vec<_>>()
                .join(", ")
        ),
        other => other.to_string(),
    }
}

fn python_repr(value: &Value) -> String {
    if let Some(string) = value.as_str() {
        let quote = if string.contains('\'') && !string.contains('"') {
            '"'
        } else {
            '\''
        };
        let mut escaped = String::new();
        for character in string.chars() {
            match character {
                '\\' => escaped.push_str("\\\\"),
                '\n' => escaped.push_str("\\n"),
                '\r' => escaped.push_str("\\r"),
                '\t' => escaped.push_str("\\t"),
                character if character == quote => {
                    escaped.push('\\');
                    escaped.push(character);
                }
                character if character.is_control() => {
                    escaped.push_str(&format!("\\x{:02x}", character as u32))
                }
                character => escaped.push(character),
            }
        }
        format!("{quote}{escaped}{quote}")
    } else {
        python_string(value)
    }
}

fn python_int(value: &Value) -> Option<i64> {
    match value {
        Value::Bool(v) => Some(i64::from(*v)),
        Value::Number(v) => v.as_i64().or_else(|| {
            v.as_f64()
                .filter(|v| v.is_finite() && v.abs() < i64::MAX as f64)
                .map(|v| v.trunc() as i64)
        }),
        Value::String(s) => python_integer_text(s)?.parse().ok(),
        _ => None,
    }
}

fn ascii_decimal_digits(text: &str) -> String {
    const ZEROS: [u32; 66] = [
        0x30, 0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66,
        0xde6, 0xe50, 0xed0, 0xf20, 0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
        0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50, 0xabf0,
        0xff10, 0x104a0, 0x10d30, 0x11066, 0x110f0, 0x11136, 0x111d0, 0x112f0, 0x11450, 0x114d0,
        0x11650, 0x116c0, 0x11730, 0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x16a60, 0x16ac0,
        0x16b50, 0x1d7ce, 0x1d7d8, 0x1d7e2, 0x1d7ec, 0x1d7f6, 0x1e140, 0x1e2f0, 0x1e950, 0x1fbf0,
    ];
    text.chars()
        .map(|ch| {
            let cp = ch as u32;
            ZEROS
                .iter()
                .find(|z| cp >= **z && cp < **z + 10)
                .map(|z| char::from(b'0' + (cp - *z) as u8))
                .unwrap_or(ch)
        })
        .collect()
}

fn python_integer_text(text: &str) -> Option<String> {
    let input = ascii_decimal_digits(text.trim());
    let bytes = input.as_bytes();
    if bytes.iter().enumerate().any(|(i, b)| {
        *b == b'_'
            && (i == 0
                || i + 1 == bytes.len()
                || !bytes[i - 1].is_ascii_digit()
                || !bytes[i + 1].is_ascii_digit())
    }) {
        return None;
    }
    let number = input.replace('_', "");
    let digits = number.strip_prefix(['+', '-']).unwrap_or(&number);
    if digits.is_empty() || !digits.bytes().all(|byte| byte.is_ascii_digit()) {
        None
    } else {
        Some(number)
    }
}

pub fn normalize_ayanamsa(value: &Value) -> Value {
    let key = python_string(value).trim().to_lowercase();
    let key = match key.as_str() {
        "chitrapaksha" => "lahiri",
        "kp" => "krishnamurti",
        "krishnamurti-vp291" | "senthilathiban" => "krishnamurti_vp291",
        "truecitra" | "true-citra" => "true_citra",
        "truerevati" | "true-revati" => "true_revati",
        "fagan" | "fagan-bradley" => "fagan_bradley",
        "icrc" | "lahiri-icrc" => "lahiri_icrc",
        "pushya" | "pushya_paksha" => "true_pushya",
        "chandrahari" | "chandra_hari" => "true_mula",
        "sheoran" => "true_sheoran",
        "bhasin" => "jn_bhasin",
        "wilhelm" | "galactic" => "galcent_mula_wilhelm",
        "galactic_center" => "galcent_0sag",
        other => other,
    };
    let index = chart_parameters::AYANAMSA_KEYS
        .iter()
        .position(|candidate| *candidate == key)
        .unwrap_or(1);
    json!({"key":chart_parameters::AYANAMSA_KEYS[index],"label":AYANAMSA_LABELS[index],"mode":index})
}

pub fn normalize_house_system(value: &Value) -> (i64, Value) {
    let key = value.as_str().unwrap_or("").trim().to_lowercase();
    let code = match key.as_str() {
        "whole" | "whole_sign" | "rashi" => 0,
        "bhava_chalit" | "sripati" => 7,
        "equal" | "equal_lagna" | "lagna_equal" => 5,
        "placidus" | "kp" | "kp_placidus" => 3,
        "vehlow" | "vehlow_equal" => 6,
        "porphyry" | "porphyrius" => 9,
        "koch" => 4,
        "campanus" => 10,
        "regiomontanus" | "regio" => 2,
        "alcabitus" | "alcabitius" => 8,
        "morinus" => 11,
        "meridian" | "axial" => 12,
        "polich_page" | "topocentric" => 13,
        "equal_mc" => 14,
        "azimuthal" | "horizon" => 15,
        "carter" => 16,
        "sunshine" => 17,
        "sunshine_alt" => 18,
        "krusinski" => 19,
        "pullen_sd" => 20,
        "pullen_sr" => 21,
        "apc" => 22,
        "savard" | "savard_a" => 23,
        "equal_2" => 24,
        _ => python_int(value).unwrap_or(0),
    };
    let definition = HOUSE_DEFINITIONS
        .iter()
        .find(|def| def.0 == code)
        .unwrap_or(&HOUSE_DEFINITIONS[0]);
    (
        definition.0,
        json!({"key":definition.1,"label":definition.2,"flatlib":definition.3,
        "base":if definition.0==0||definition.0==5 {"Placidus"}else{definition.3}}),
    )
}

const RULERS: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Saturn", "Jupiter",
];
const EXALTS: [Option<&str>; 12] = [
    Some("Sun"),
    Some("Moon"),
    None,
    Some("Jupiter"),
    None,
    Some("Mercury"),
    Some("Saturn"),
    None,
    None,
    Some("Mars"),
    None,
    Some("Venus"),
];
const FALLS: [Option<&str>; 12] = [
    Some("Saturn"),
    None,
    None,
    Some("Mars"),
    None,
    Some("Venus"),
    Some("Sun"),
    Some("Moon"),
    None,
    Some("Jupiter"),
    None,
    Some("Mercury"),
];
const FACES: [[&str; 3]; 12] = [
    ["Mars", "Sun", "Venus"],
    ["Mercury", "Moon", "Saturn"],
    ["Jupiter", "Mars", "Sun"],
    ["Venus", "Mercury", "Moon"],
    ["Saturn", "Jupiter", "Mars"],
    ["Sun", "Venus", "Mercury"],
    ["Moon", "Saturn", "Jupiter"],
    ["Mars", "Sun", "Venus"],
    ["Mercury", "Moon", "Saturn"],
    ["Jupiter", "Mars", "Sun"],
    ["Venus", "Mercury", "Moon"],
    ["Saturn", "Jupiter", "Mars"],
];
const TERMS: [[(&str, f64); 5]; 12] = [
    [
        ("Jupiter", 6.0),
        ("Venus", 12.0),
        ("Mercury", 20.0),
        ("Mars", 25.0),
        ("Saturn", 30.0),
    ],
    [
        ("Venus", 8.0),
        ("Mercury", 14.0),
        ("Jupiter", 22.0),
        ("Saturn", 27.0),
        ("Mars", 30.0),
    ],
    [
        ("Mercury", 6.0),
        ("Jupiter", 12.0),
        ("Venus", 17.0),
        ("Mars", 24.0),
        ("Saturn", 30.0),
    ],
    [
        ("Mars", 7.0),
        ("Venus", 13.0),
        ("Mercury", 19.0),
        ("Jupiter", 26.0),
        ("Saturn", 30.0),
    ],
    [
        ("Jupiter", 6.0),
        ("Venus", 11.0),
        ("Saturn", 18.0),
        ("Mercury", 24.0),
        ("Mars", 30.0),
    ],
    [
        ("Mercury", 7.0),
        ("Venus", 17.0),
        ("Jupiter", 21.0),
        ("Mars", 28.0),
        ("Saturn", 30.0),
    ],
    [
        ("Saturn", 6.0),
        ("Mercury", 14.0),
        ("Jupiter", 21.0),
        ("Venus", 28.0),
        ("Mars", 30.0),
    ],
    [
        ("Mars", 7.0),
        ("Venus", 11.0),
        ("Mercury", 19.0),
        ("Jupiter", 24.0),
        ("Saturn", 30.0),
    ],
    [
        ("Jupiter", 12.0),
        ("Venus", 17.0),
        ("Mercury", 21.0),
        ("Saturn", 26.0),
        ("Mars", 30.0),
    ],
    [
        ("Mercury", 7.0),
        ("Jupiter", 14.0),
        ("Venus", 22.0),
        ("Saturn", 26.0),
        ("Mars", 30.0),
    ],
    [
        ("Mercury", 7.0),
        ("Venus", 13.0),
        ("Jupiter", 20.0),
        ("Mars", 25.0),
        ("Saturn", 30.0),
    ],
    [
        ("Venus", 12.0),
        ("Jupiter", 16.0),
        ("Mercury", 19.0),
        ("Mars", 28.0),
        ("Saturn", 30.0),
    ],
];

pub fn essential_dignities(sign: &str, degree: f64) -> Value {
    let index = match SIGNS.iter().position(|candidate| *candidate == sign) {
        Some(index) => index,
        None => return json!({}),
    };
    let trip = [
        ["Sun", "Jupiter", "Saturn"],
        ["Venus", "Moon", "Mars"],
        ["Saturn", "Mercury", "Jupiter"],
        ["Venus", "Mars", "Moon"],
    ][index % 4];
    let term = if degree >= 0.0 {
        TERMS[index]
            .iter()
            .find(|(_, end)| degree < *end)
            .map(|(name, _)| *name)
    } else {
        None
    };
    let face = FACES[index][if degree < 10.0 {
        0
    } else if degree < 20.0 {
        1
    } else {
        2
    }];
    json!({"ruler":RULERS[index],"exalt":EXALTS[index],"dayTrip":trip[0],"nightTrip":trip[1],"partTrip":trip[2],
        "term":term,"face":face,"exile":RULERS[(index+6)%12],"fall":FALLS[index]})
}

#[cfg(test)]
mod tests {
    use super::*;
    fn native_setup() {
        static INITIALIZED: std::sync::Once = std::sync::Once::new();
        INITIALIZED.call_once(|| {
            let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
            let path = if root.join("resources/ephe").is_dir() {
                root.join("resources/ephe")
            } else {
                root.join("../../web/src-tauri/resources/ephe")
            };
            let _ = xuanyu_ephe::set_data_path(std::fs::canonicalize(path).unwrap());
        });
    }
    fn oracle() -> Value {
        serde_json::from_str(include_str!("../test-data/india-kernel-oracle.json")).unwrap()
    }
    fn compare(actual: &Value, expected: &Value, path: &str) {
        match (actual, expected) {
            (Value::Number(a), Value::Number(b)) => {
                let av = a.as_f64().unwrap();
                let bv = b.as_f64().unwrap();
                assert!(
                    (av - bv).abs() < 1e-8,
                    "{path}: actual={av:.17}, expected={bv:.17}, delta={:.17}",
                    (av - bv).abs()
                );
            }
            (Value::Object(a), Value::Object(b)) => {
                let mut akeys: Vec<_> = a.keys().collect();
                let mut bkeys: Vec<_> = b.keys().collect();
                akeys.sort();
                bkeys.sort();
                assert_eq!(akeys, bkeys, "{path}: output fields differ");
                for (key, want) in b {
                    compare(&a[key], want, &format!("{path}.{key}"));
                }
            }
            (Value::Array(a), Value::Array(b)) => {
                assert_eq!(a.len(), b.len(), "{path}: array lengths differ");
                for (index, (got, want)) in a.iter().zip(b).enumerate() {
                    compare(got, want, &format!("{path}[{index}]"));
                }
            }
            _ => assert_eq!(actual, expected, "{path}"),
        }
    }
    #[test]
    fn source_india_enum_normalization_aliases_and_priority() {
        let data = oracle();
        for row in data["normalizations"]["ayanamsa"].as_array().unwrap() {
            assert_eq!(normalize_ayanamsa(&row[0]), row[1], "ayanamsa={}", row[0]);
        }
        for row in data["normalizations"]["house"].as_array().unwrap() {
            let (code, system) = normalize_house_system(&row[0]);
            assert_eq!(json!([code, system]), row[1], "house={}", row[0]);
        }
    }
    #[test]
    fn source_india_essential_dignities_all_term_face_boundaries() {
        for row in oracle()["dignity"].as_array().unwrap() {
            assert_eq!(
                essential_dignities(row[0].as_str().unwrap(), row[1].as_f64().unwrap()),
                row[2],
                "sign={},degree={}",
                row[0],
                row[1]
            );
        }
    }
    #[test]
    fn reference_india_eros_matches_venus_for_day_and_night() {
        native_setup();
        let oracle: Value =
            serde_json::from_str(include_str!("../test-data/india-eros-live-v3132.json")).unwrap();
        for case in oracle["cases"].as_array().unwrap() {
            let id = case["id"].as_str().unwrap();
            let actual =
                compute_india_kernel(&case["params"]).unwrap_or_else(|err| panic!("{id}: {err}"));
            assert_eq!(
                actual["chart"]["isDiurnal"], case["isDiurnal"],
                "{id}: day/night"
            );
            for reference in case["lots"].as_array().unwrap() {
                let lot = actual["lots"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .find(|lot| lot["id"] == reference["id"])
                    .expect("missing reference lot");
                for field in ["lon", "sign", "signlon", "house"] {
                    compare(
                        &lot[field],
                        &reference[field],
                        &format!("{id}.{}.{field}", reference["id"]),
                    );
                }
            }
        }
    }
    #[test]
    fn source_india_kernel_all_fields_ayanamsas_houses_nodes_and_dates() {
        native_setup();
        for (index, case) in oracle()["cases"].as_array().unwrap().iter().enumerate() {
            let id = case["id"].as_str().unwrap();
            let mut actual =
                compute_india_kernel(&case["params"]).unwrap_or_else(|err| panic!("{id}: {err}"));
            if case["chartnum"] != json!(1) || !case["variant"].is_null() {
                apply_india_varga(
                    &mut actual,
                    case["chartnum"].as_i64().unwrap(),
                    case["variant"].as_str(),
                )
                .unwrap();
            }
            let expected = crate::india_current_source_tests::kernel_expected(index, case);
            compare(&actual, &expected, id);
        }
    }
    #[test]
    fn source_india_sunrise_datetimes_and_polar_fallback() {
        native_setup();
        for case in oracle()["cases"].as_array().unwrap() {
            let actual = india_sunrise_info(&case["params"]).unwrap();
            compare(&actual, &case["sunriseInfo"], case["id"].as_str().unwrap());
        }
    }

    #[test]
    fn source_rejected_inputs_return_errors_without_native_panics() {
        native_setup();
        for case in oracle()["rejected"].as_array().unwrap() {
            let id = case["id"].as_str().unwrap();
            let actual = std::panic::catch_unwind(|| compute_india_kernel(&case["params"]));
            assert!(
                actual.is_ok(),
                "{id}: native kernel panicked; source returned {}",
                case["exception"]
            );
            assert!(
                actual.unwrap().is_err(),
                "{id}: native kernel accepted an input rejected by source {}",
                case["exception"]
            );
            let sunrise = std::panic::catch_unwind(|| india_sunrise_info(&case["params"]));
            assert!(sunrise.is_ok(), "{id}: native sunrise entrypoint panicked");
            assert!(
                sunrise.unwrap().is_err(),
                "{id}: native sunrise accepted an invalid input"
            );
        }
    }
}
