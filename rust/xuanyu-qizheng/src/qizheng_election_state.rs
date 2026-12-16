//! Qizheng election wheel, global eclipses and azimuth searches.
//!
//! Reference: astropy/websrv/webqizhengelectionsrv.py. The original Python
//! uses Swiss Ephemeris directly and passes purple qi as an optional body.
//! Every operation holds one `EphemerisSession` for all Swiss calls.
use xuanyu_ephe::{chart_parameters, civil_calendar, EphemerisSession, SPEED, SWIEPH};
use serde_json::{json, Map, Value};
use std::ffi::CStr;
use std::os::raw::{c_char, c_double, c_int};

// These Swiss functions must run under the session's process-wide lock.
// `EphemerisSession::houses` intentionally applies a general polar fallback
// and MC correction, which differs from this endpoint's raw houses_ex result.
extern "C" {
    fn swe_houses_ex(
        jd: c_double,
        flags: c_int,
        lat: c_double,
        lon: c_double,
        system: c_int,
        cusps: *mut c_double,
        angles: *mut c_double,
    ) -> c_int;
    fn swe_time_equ(jd: c_double, equation: *mut c_double, error: *mut c_char) -> c_int;
}

const BODIES: [(&str, &str, i32); 7] = [
    ("Sun", "日", 0),
    ("Moon", "月", 1),
    ("Venus", "金", 3),
    ("Jupiter", "木", 5),
    ("Mercury", "水", 2),
    ("Mars", "火", 4),
    ("Saturn", "土", 6),
];
const HOUSES: [u8; 11] = *b"PKORCAVXHTB";
const SU28: [(&str, &str); 28] = [
    ("娄", "beAri"),
    ("胃", "ta-6Eri"),
    ("昴", "16Tau"),
    ("毕", "epTau"),
    ("觜", "laOri"),
    ("参", "zeOri"),
    ("井", "muGem"),
    ("鬼", "xiPup"),
    ("柳", "laDra"),
    ("星", "alPyx"),
    ("张", "chUMa"),
    ("翼", "gaCom"),
    ("轸", "gaCrv"),
    ("角", "alVir"),
    ("亢", "laCen"),
    ("氐", "xi-2Lib"),
    ("房", "piSco"),
    ("心", "siSco"),
    ("尾", "alHer"),
    ("箕", "ga-2Sgr"),
    ("斗", "muLyr"),
    ("牛", "beCap"),
    ("女", "epAqr"),
    ("虚", "gaEqu"),
    ("危", "alAqr"),
    ("室", "alPeg"),
    ("壁", "psPeg"),
    ("奎", "piAnd"),
];

fn truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(v) => *v,
        Value::Number(v) => v.as_f64().is_some_and(|n| n != 0.0),
        Value::String(v) => !v.is_empty(),
        Value::Array(v) => !v.is_empty(),
        Value::Object(v) => !v.is_empty(),
    }
}
fn number(value: &Value) -> Option<f64> {
    value
        .as_f64()
        .or_else(|| value.as_str().and_then(|s| s.trim().parse().ok()))
        .or_else(|| value.as_bool().map(|b| if b { 1.0 } else { 0.0 }))
        .filter(|v: &f64| v.is_finite())
}
fn required_number(data: &Value, name: &str) -> Result<f64, String> {
    data.get(name)
        .and_then(number)
        .ok_or_else(|| format!("invalid or missing {name}"))
}
fn optional_number(data: &Value, name: &str, default: f64) -> Result<f64, String> {
    match data.get(name) {
        None | Some(Value::Null) => Ok(default),
        Some(value) if !truthy(value) => Ok(default),
        Some(value) => number(value).ok_or_else(|| format!("invalid {name}")),
    }
}
fn text_or<'a>(data: &'a Value, name: &str, default: &'a str) -> &'a str {
    data.get(name)
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .unwrap_or(default)
}

/// Original `flatlib.datetime.Time` delegates to `angle.toFloat`: numbers
/// are already hours, strings are signed sexagesimal integers, and lists are
/// a sign followed by numeric base-60 components. There is deliberately no
/// 24-hour normalization; the source carries overflowing/negative hours into
/// the adjacent date. Invalid nonempty types must not turn into a default.
fn flatlib_time(value: &Value) -> Result<f64, String> {
    let numeric = |v: &Value| {
        v.as_f64()
            .or_else(|| v.as_bool().map(|b| if b { 1.0 } else { 0.0 }))
            .filter(|v| v.is_finite())
            .ok_or_else(|| "invalid time component".to_string())
    };
    let hour = match value {
        Value::Number(_) | Value::Bool(_) => numeric(value)?,
        Value::String(text) => {
            let mut components = Vec::new();
            // Parse every component like Python even though flatlib truncates
            // the signed list to three components before summation.
            for part in text.split(':') {
                let parsed = part
                    .trim()
                    .parse::<i64>()
                    .map_err(|_| "invalid time string".to_string())?;
                components.push(parsed.unsigned_abs() as f64);
            }
            let mut result = 0.0;
            let mut divisor = 1.0;
            for component in components.iter().take(3) {
                result += component / divisor;
                divisor *= 60.0;
            }
            if text.starts_with('-') {
                -result
            } else {
                result
            }
        }
        Value::Array(values) => {
            let first = values.first().ok_or("empty time list")?;
            let mut result = 0.0;
            let mut divisor = 1.0;
            for component in &values[1..] {
                result += numeric(component)? / divisor;
                divisor *= 60.0;
            }
            if first.as_str() == Some("-") {
                -result
            } else {
                result
            }
        }
        _ => return Err("invalid time type".into()),
    };
    if !hour.is_finite() {
        return Err("invalid time".into());
    }
    Ok(hour)
}

fn chart_time(
    data: &Value,
    date_key: &str,
    time_key: &str,
    default_time: &str,
) -> Result<chart_parameters::ChartTime, String> {
    let date = data
        .get(date_key)
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| format!("invalid or missing {date_key}"))?;
    let default = Value::String(default_time.to_string());
    let time = data.get(time_key).filter(|v| truthy(v)).unwrap_or(&default);
    let hour = flatlib_time(time)?;
    let zone = data
        .get("zone")
        .filter(|v| truthy(v))
        .cloned()
        .unwrap_or(json!("8:00"));
    // Reuse the project's civil-date and zone validation with midnight, then
    // retain flatlib's original evaluation order when applying the input time.
    let mut tm =
        chart_parameters::chart_time(&json!({"date":date, "time":"00:00:00", "zone":zone}))?;
    tm.hour_value = hour;
    tm.jd = tm.jdn as f64 + hour / 24.0 - tm.zone_offset / 24.0 - 0.5;
    if !tm.jd.is_finite() {
        return Err("invalid time".into());
    }
    Ok(tm)
}
fn location(data: &Value) -> Result<[f64; 3], String> {
    let lat = required_number(data, "gpsLat")?;
    let lon = required_number(data, "gpsLon")?;
    if lat.abs() > 90.0 || lon.abs() > 180.0 {
        return Err("geographic coordinates out of range".into());
    }
    Ok([lon, lat, 0.0])
}
fn norm(x: f64) -> f64 {
    x.rem_euclid(360.0)
}
fn fmt_hms(jd: Option<f64>, zone: f64) -> Option<String> {
    let local = jd? + zone / 24.0;
    let secs =
        (((local + 0.5).rem_euclid(1.0) * 86400.0).round_ties_even() as i64).rem_euclid(86400);
    Some(format!(
        "{:02}:{:02}:{:02}",
        secs / 3600,
        (secs % 3600) / 60,
        secs % 60
    ))
}
fn local_date(jd: f64, zone: f64) -> String {
    let (year, month, day, _) = civil_calendar::revjul(jd + zone / 24.0);
    civil_calendar::format_display_date(civil_calendar::display_year(year), month, day, '-')
}
fn raw_houses(
    _session: &EphemerisSession,
    jd: f64,
    geo: [f64; 3],
    code: u8,
) -> Option<([f64; 12], [f64; 10])> {
    let mut raw = [0.0; 37];
    let mut angles = [0.0; 10];
    // SAFETY: buffers are sized as required by Swiss, with session lock held.
    let status = unsafe {
        swe_houses_ex(
            jd,
            0,
            geo[1],
            geo[0],
            code as c_int,
            raw.as_mut_ptr(),
            angles.as_mut_ptr(),
        )
    };
    if status < 0 || raw.iter().chain(angles.iter()).any(|n| !n.is_finite()) {
        return None;
    }
    let mut cusps = [0.0; 12];
    cusps.copy_from_slice(&raw[1..13]);
    Some((cusps, angles))
}
fn houses(
    session: &EphemerisSession,
    jd: f64,
    geo: [f64; 3],
    ayan: f64,
) -> (Value, Option<f64>, Option<f64>) {
    let mut map = Map::new();
    let mut asc = None;
    let mut mc = None;
    for code in HOUSES {
        let key = char::from(code).to_string();
        match raw_houses(session, jd, geo, code) {
            Some((cusps, angles)) => {
                map.insert(key, json!(cusps.map(|c| norm(c + ayan))));
                if asc.is_none() {
                    asc = Some(norm(angles[0] + ayan));
                    mc = Some(norm(angles[1] + ayan));
                }
            }
            None => {
                map.insert(key, Value::Null);
            }
        }
    }
    (Value::Object(map), asc, mc)
}
fn eot(session: &EphemerisSession, jd: f64) -> Result<f64, String> {
    let _ = session; // Keep the Swiss configuration lock alive over the call.
    let mut result = 0.0;
    let mut err = [0 as c_char; 256];
    // SAFETY: session owns the Swiss configuration; result and error are valid.
    let status = unsafe { swe_time_equ(jd, &mut result, err.as_mut_ptr()) };
    if status < 0 || !result.is_finite() {
        let reason = unsafe { CStr::from_ptr(err.as_ptr()) }.to_string_lossy();
        return Err(format!("Swiss equation of time: {reason}"));
    }
    Ok(result)
}
fn rise(session: &EphemerisSession, jd: f64, id: i32, geo: [f64; 3], flag: i32) -> Option<f64> {
    session
        .rise_set_transit(jd, id, flag, geo)
        .ok()
        .filter(|v| *v != 0.0)
        .or_else(|| {
            session
                .rise_set_transit(jd, id, flag, [geo[0], 0.0, geo[2]])
                .ok()
                .filter(|v| *v != 0.0)
        })
}
fn horizontal(session: &EphemerisSession, jd: f64, geo: [f64; 3], lon: f64, lat: f64) -> [f64; 3] {
    let out = session.horizontal_qizheng_election(jd, geo[0], geo[1], geo[2], lon, lat);
    [norm(out[0] + 180.0), out[1], out[2]]
}
fn body(session: &EphemerisSession, jd: f64, id: i32) -> Result<(f64, f64, f64), String> {
    let p = session.planet(jd, id, SWIEPH | SPEED)?;
    Ok((norm(p[0]), p[1], p[3]))
}
fn planet_row(
    session: &EphemerisSession,
    jd: f64,
    geo: [f64; 3],
    ayan: f64,
    id: &str,
    label: &str,
    lon: f64,
    lat: f64,
    speed: f64,
) -> Value {
    let tropical = norm(lon + ayan);
    let h = horizontal(session, jd, geo, tropical, lat);
    json!({"id":id, "label":label, "lonTropical":tropical, "lat":lat,
        "speedLon":speed, "retrograde":speed < 0.0, "azimuth":h[0],
        "altitudeTrue":h[1], "altitudeAppa":h[2]})
}
fn original_text(value: Option<&Value>, fallback: &str) -> String {
    match value.filter(|v| truthy(v)) {
        None => fallback.to_string(),
        Some(Value::String(s)) => s.clone(),
        Some(Value::Bool(v)) => if *v { "True" } else { "False" }.to_string(),
        Some(v) => v.to_string(),
    }
}
fn extra_number(value: Option<&Value>, default: Option<f64>) -> Option<f64> {
    match value {
        None | Some(Value::Null) => default,
        Some(v) if !truthy(v) && default.is_some() => default,
        Some(v) => number(v),
    }
}
fn stellar_lon(session: &EphemerisSession, jd: f64, ayan: f64) -> Option<Value> {
    let mut stars = Vec::with_capacity(28);
    for (name, star) in SU28 {
        let position = session.fixed_star(jd, &format!(",{star}"), SWIEPH).ok()?;
        stars.push((name, norm(position[0] + ayan)));
    }
    stars.sort_by(|a, b| a.1.total_cmp(&b.1));
    Some(json!(stars
        .into_iter()
        .map(|(name, lon)| json!({"name":name,"lon":lon}))
        .collect::<Vec<_>>()))
}

/// Result payload of original `/qizhengelection/pan` (without HTTP envelope).
pub fn pan(data: &Value) -> Result<Value, String> {
    if data.get("ping").is_some_and(truthy) {
        return Ok(json!("ok"));
    }
    let tm = chart_time(data, "date", "time", "12:00:00")?;
    let mut geo = location(data)?;
    geo[2] = optional_number(data, "height", 0.0)?;
    let ayan = optional_number(data, "ayanamsaDeg", 0.0)?;
    let node = if text_or(data, "nodeType", "mean") == "true" {
        11
    } else {
        10
    };
    let north_rahu = data.get("nodeMode").and_then(Value::as_str) == Some("northRahuSouthKetu");
    let apog = if text_or(data, "lilithType", "mean") == "true" {
        13
    } else {
        12
    };
    let session = EphemerisSession::new(None)?;
    let jd = tm.jd;
    let mut planets = Vec::new();
    for (id, label, swe_id) in BODIES {
        let (lon, lat, speed) = body(&session, jd, swe_id)?;
        planets.push(planet_row(
            &session, jd, geo, ayan, id, label, lon, lat, speed,
        ));
    }
    let (node_lon, _, node_speed) = body(&session, jd, node)?;
    let (asc_lon, desc_lon) = (node_lon, norm(node_lon + 180.0));
    planets.push(planet_row(
        &session,
        jd,
        geo,
        ayan,
        "Rahu",
        "罗",
        if north_rahu { asc_lon } else { desc_lon },
        0.0,
        node_speed,
    ));
    planets.push(planet_row(
        &session,
        jd,
        geo,
        ayan,
        "Ketu",
        "计",
        if north_rahu { desc_lon } else { asc_lon },
        0.0,
        node_speed,
    ));
    let (apog_lon, apog_lat, apog_speed) = body(&session, jd, apog)?;
    planets.push(planet_row(
        &session, jd, geo, ayan, "Lilith", "孛", apog_lon, apog_lat, apog_speed,
    ));
    // The reference iterates object keys and text code points as entries.
    // Each of those entries fails the per-body lookup and contributes an index.
    let (extras, skipped_count): (&[Value], _) = match data.get("extraBodies").filter(|v| truthy(v))
    {
        None => (&[], 0),
        Some(Value::Array(rows)) => (rows, 0),
        Some(Value::Object(rows)) => (&[], rows.len()),
        Some(Value::String(rows)) => (&[], rows.chars().count()),
        Some(_) => return Err("extraBodies is not iterable".into()),
    };
    let mut skipped: Vec<_> = (0..skipped_count).collect();
    for (index, extra) in extras.iter().enumerate() {
        let parsed = extra.as_object().and_then(|o| {
            Some((
                extra_number(o.get("lon"), None)?,
                extra_number(o.get("lat"), Some(0.0))?,
                extra_number(o.get("speed"), Some(0.0))?,
            ))
        });
        if let Some((lon, lat, speed)) = parsed {
            planets.push(planet_row(
                &session,
                jd,
                geo,
                ayan,
                &original_text(extra.get("id"), "Extra"),
                &original_text(extra.get("label"), "炁"),
                lon,
                lat,
                speed,
            ));
        } else {
            skipped.push(index);
        }
    }
    let (house_map, asc, mc) = houses(&session, jd, geo, ayan);
    let midnight = (jd + tm.zone_offset / 24.0 + 0.5).floor() - 0.5 - tm.zone_offset / 24.0;
    let sun_rise = rise(&session, midnight, 0, geo, 1);
    let sun_set = rise(&session, midnight, 0, geo, 2);
    let moon_rise = rise(&session, midnight, 1, geo, 1);
    let moon_set = rise(&session, midnight, 1, geo, 2);
    let mode = text_or(data, "eleLifeMode", "sunrise");
    let life_jd = match mode {
        "sunrise" => sun_rise.unwrap_or(jd),
        "sunset" => sun_set.unwrap_or(jd),
        "noon" => midnight + 0.5,
        "custom" => chart_time(data, "date", "eleLifeCustomTime", "")
            .map(|v| v.jd)
            .unwrap_or(jd),
        _ => jd,
    };
    let life_deg = raw_houses(&session, life_jd, geo, b'O')
        .map(|(_, angles)| norm(angles[0] + ayan))
        .or(asc);
    let (sun_lon, sun_lat, _) = body(&session, jd, 0)?;
    let az1 = horizontal(&session, jd - 30.0 / 86400.0, geo, sun_lon, sun_lat)[0];
    let az2 = horizontal(&session, jd + 30.0 / 86400.0, geo, sun_lon, sun_lat)[0];
    let mut diff = az2 - az1;
    if diff > 180.0 {
        diff -= 360.0;
    }
    if diff < -180.0 {
        diff += 360.0;
    }
    let eot_minutes = eot(&session, jd)? * 1440.0;
    let lon_correction = 4.0 * (geo[0] - tm.zone_offset * 15.0);
    let true_solar = jd + (eot_minutes + lon_correction) / 1440.0;
    let static_time = data
        .get("staticDate")
        .filter(|v| truthy(v))
        .and_then(|_| chart_time(data, "staticDate", "staticTime", "12:00:00").ok());
    let static_data = static_time
        .as_ref()
        .map(|t| houses(&session, t.jd, geo, ayan));
    let stars_jd = static_time.as_ref().map_or(jd, |t| t.jd);
    let mut result = json!({"jdUt":jd, "planets":planets,
        "housesBySystem":house_map,
        "staticHousesBySystem":static_data.as_ref().map(|v| &v.0),
        "staticAsc":static_data.as_ref().and_then(|v| v.1),
        "stellarLon":stellar_lon(&session, stars_jd, ayan),
        "ascmc":{"asc":asc,"mc":mc},
        "rise":{"sunrise":fmt_hms(sun_rise,tm.zone_offset), "sunset":fmt_hms(sun_set,tm.zone_offset),
            "moonrise":fmt_hms(moon_rise,tm.zone_offset), "moonset":fmt_hms(moon_set,tm.zone_offset),
            "sunriseJd":sun_rise, "sunsetJd":sun_set},
        "lifeDeg":life_deg, "lifeJd":life_jd,
        "sunAzimuthSpeedDegPerMin":diff.abs(),
        "trueSolarTime":fmt_hms(Some(true_solar),tm.zone_offset), "equationOfTimeMin":eot_minutes});
    if !skipped.is_empty() {
        result["skippedExtraBodies"] = json!(skipped);
    }
    Ok(result)
}

fn count(data: &Value, key: &str, default: i64, max: i64) -> Result<i64, String> {
    let Some(value) = data.get(key).filter(|v| truthy(v)) else {
        return Ok(default);
    };
    let n = value
        .as_i64()
        .or_else(|| value.as_str().and_then(|s| s.trim().parse::<i64>().ok()))
        .or_else(|| {
            value
                .as_f64()
                .filter(|n| n.is_finite() && *n >= i64::MIN as f64 && *n < i64::MAX as f64)
                .map(|n| n as i64)
        })
        .or_else(|| value.as_bool().map(i64::from))
        .ok_or_else(|| format!("invalid {key}"))?;
    if n < 0 {
        return Err(format!("{key} must be non-negative"));
    }
    Ok(n.min(max))
}

/// Result payload of original `/qizhengelection/eclipses`.
pub fn eclipses(data: &Value) -> Result<Value, String> {
    // Reference always starts on the date at midnight, ignoring supplied time.
    let midnight = chart_time(
        &json!({"date":data["date"],"zone":data.get("zone").cloned().unwrap_or(Value::Null)}),
        "date",
        "time",
        "00:00:00",
    )?;
    let lunar = text_or(data, "kind", "solar") != "solar";
    let count = count(data, "count", 8, 24)?;
    let session = EphemerisSession::new(None)?;
    let mut jd = midnight.jd;
    let mut events = Vec::new();
    for _ in 0..count {
        let (flag, times) = session.eclipse_next(jd, lunar)?;
        let peak = times[0];
        if peak == 0.0 {
            break;
        }
        events.push(
            json!({"jd":peak, "date":local_date(peak, midnight.zone_offset),
            "time":fmt_hms(Some(peak), midnight.zone_offset), "kindFlag":flag}),
        );
        jd = peak + 1.0;
    }
    Ok(json!(events))
}

/// Result payload of original `/qizhengelection/azimuthsearch`.
pub fn azimuth_search(data: &Value) -> Result<Value, String> {
    let tm = chart_time(data, "date", "time", "00:00:00")?;
    // Search endpoint intentionally fixes height to zero in the source.
    let geo = location(data)?;
    let target = norm(required_number(data, "targetAz")?);
    let days = count(data, "days", 3, 30)?;
    let label = text_or(data, "body", "日");
    let id = BODIES
        .iter()
        .find(|(_, name, _)| *name == label)
        .map_or(0, |v| v.2);
    let session = EphemerisSession::new(None)?;
    let az_at = |jd: f64| -> Result<f64, String> {
        let (lon, lat, _) = body(&session, jd, id)?;
        Ok(horizontal(&session, jd, geo, lon, lat)[0])
    };
    let diff = |jd: f64| -> Result<f64, String> {
        let mut d = az_at(jd)? - target;
        while d > 180.0 {
            d -= 360.0;
        }
        while d < -180.0 {
            d += 360.0;
        }
        Ok(d)
    };
    let mut hits = Vec::new();
    let step = 5.0 / 1440.0;
    let mut prev_jd = tm.jd;
    let mut prev_d = diff(tm.jd)?;
    let mut jd = tm.jd + step;
    let end = tm.jd + days as f64;
    while jd <= end && hits.len() < 20 {
        let cur_d = diff(jd)?;
        if prev_d == 0.0 || (prev_d < 0.0 && cur_d > 0.0) || (cur_d < 0.0 && prev_d > 0.0) {
            let (mut lo, mut hi, mut dlo) = (prev_jd, jd, prev_d);
            for _ in 0..24 {
                let mid = (lo + hi) / 2.0;
                let dm = diff(mid)?;
                if (dlo < 0.0 && dm > 0.0) || (dm < 0.0 && dlo > 0.0) {
                    hi = mid;
                } else {
                    lo = mid;
                    dlo = dm;
                }
            }
            let hit = (lo + hi) / 2.0;
            hits.push(json!({"jd":hit, "date":local_date(hit, tm.zone_offset),
                "time":fmt_hms(Some(hit), tm.zone_offset), "azimuth":az_at(hit)?}));
        }
        prev_jd = jd;
        prev_d = cur_d;
        jd += step;
    }
    Ok(json!(hits))
}
