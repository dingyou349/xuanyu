//! Original Windows astroextra.py:2283–2437 Swiss Ephemeris prediction methods.
//! Planet returns preserve every retrograde pass; prenatal syzygy searches
//! the last true Sun/Moon conjunction or opposition with 0.5-day brackets.
//! Native precise computation: never substitute fixed orbital averages for roots.
use xuanyu_ephe as ephemeris;
use xuanyu_ephe::chart_parameters;
use serde_json::{json, Value};

const EPHE_FLAGS: i32 = ephemeris::SWIEPH | ephemeris::SPEED;
use crate::western_primitives::{norm180, norm360};
fn round(x: f64, digits: i32) -> f64 {
    let scale = 10_f64.powi(digits);
    (x * scale).round() / scale
}
pub fn local_datetime(jd: f64, zone: f64) -> Value {
    ephemeris::civil_calendar::local_datetime(jd, zone)
}
// StarQue 3.13 cycles.py: mean geocentric period and scan step in days.
// An unknown name uses Saturn's ephemeris while preserving the echoed name.
fn body_for(name: &str, true_node: bool) -> (i32, f64, f64) {
    match name {
        "Sun" => (0, 365.2422, 2.0),
        "Moon" => (1, 27.3216, 0.25),
        "Mercury" => (2, 365.2422, 0.5),
        "Venus" => (3, 365.2422, 1.0),
        "Mars" => (4, 686.98, 1.0),
        "Jupiter" => (5, 4332.59, 3.0),
        "Uranus" => (7, 30688.5, 5.0),
        "Neptune" => (8, 60182.0, 5.0),
        "Pluto" => (9, 90560.0, 5.0),
        "Node" if true_node => (11, 6798.38, 0.25),
        "Node" => (10, 6798.38, 5.0),
        _ => (6, 10759.22, 4.0),
    }
}
fn planet(sess: &ephemeris::EphemerisSession, jd: f64, id: i32) -> Result<[f64; 6], String> {
    sess.planet(jd, id, EPHE_FLAGS)
}
fn root_bisect<F: FnMut(f64) -> Result<f64, String>>(
    mut function: F,
    mut lo: f64,
    mut hi: f64,
    iterations: u32,
) -> Result<f64, String> {
    let first = function(lo)?;
    if first == 0.0 {
        return Ok(lo);
    }
    if function(hi)? == 0.0 {
        return Ok(hi);
    }
    let base_negative = first <= 0.0;
    for _ in 0..iterations {
        let mid = (lo + hi) / 2.0;
        let value = function(mid)?;
        if (value <= 0.0) == base_negative {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    Ok((lo + hi) / 2.0)
}
fn require_birth(params: &Value) -> Result<(f64, f64), String> {
    if params
        .get("date")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .is_empty()
    {
        return Err("真实出生日期必填，不能使用默认日期模拟占星星历".into());
    }
    let parsed = chart_parameters::chart_time(params)?;
    Ok((parsed.jd, parsed.zone_offset))
}
pub fn planet_returns(params: &Value) -> Result<Value, String> {
    let (birth_jd, zone) = require_birth(params)?;
    let body_name = params
        .get("body")
        .and_then(Value::as_str)
        .unwrap_or("Saturn");
    let true_node = ["westNodeType", "guolaoNodeType"].iter()
        .any(|key| params.get(*key).and_then(Value::as_str) == Some("true"));
    let (body_id, period, step) = body_for(body_name, true_node);
    let count = params
        .get("count")
        .and_then(|v| v.as_i64().or_else(|| v.as_str().and_then(|s| s.parse::<i64>().ok()))
            .or_else(|| v.as_f64().map(|n| n as i64)))
        .unwrap_or(3)
        .clamp(1, 12) as usize;
    let sidereal = chart_parameters::is_sidereal(params);
    let (_, mode) = chart_parameters::ayanamsa(params);
    let session = ephemeris::EphemerisSession::new(if sidereal {Some(mode)} else {None})?;
    let flags = EPHE_FLAGS | if sidereal {ephemeris::SIDEREAL} else {0};
    let calc = |jd: f64| -> Result<(f64, f64), String> {
        let point = session.planet(jd, body_id, flags)?;
        Ok((norm360(point[0]), point[3]))
    };
    let (natal_lon, _) = calc(birth_jd)?;
    let end = birth_jd + (count as f64 + 0.6) * period;
    let mut samples = Vec::<(f64, f64, f64)>::new();
    let mut jd = birth_jd;
    let mut previous_lon = natal_lon;
    let mut unwrapped = natal_lon;
    loop {
        let (lon, speed) = match calc(jd) {
            Ok(value) => value,
            Err(_) => break, // The unscanned revolutions are explicitly not found.
        };
        if !samples.is_empty() { unwrapped += norm180(lon - previous_lon); }
        samples.push((jd, unwrapped, speed));
        previous_lon = lon;
        if jd >= end { break; }
        jd = (jd + step).min(end);
    }
    let unwrap_at = |time: f64, reference: f64| -> Result<f64, String> {
        Ok(reference + norm180(calc(time)?.0 - norm360(reference)))
    };
    // Insert precise stations between samples so both sides of a turn are
    // monotonic; all crossings of the same revolution remain together.
    let mut knots = vec![samples[0]];
    for pair in samples.windows(2) {
        let (j0, u0, s0) = pair[0];
        let (j1, _, s1) = pair[1];
        if (s0 < 0.0) != (s1 < 0.0) {
            let (mut lo, mut hi) = (j0, j1);
            for _ in 0..60 {
                let mid = (lo + hi) / 2.0;
                if (calc(mid)?.1 < 0.0) == (s0 < 0.0) { lo = mid; } else { hi = mid; }
            }
            let station = (lo + hi) / 2.0;
            knots.push((station, unwrap_at(station, u0)?, 0.0));
        }
        knots.push(pair[1]);
    }
    let direction = if body_id == 10 || body_id == 11 {-1} else {1};
    let mut passages = vec![Vec::<f64>::new(); count + 1];
    for pair in knots.windows(2) {
        let (j0, u0, _) = pair[0];
        let (j1, u1, _) = pair[1];
        let (lo_u, hi_u) = (u0.min(u1), u0.max(u1));
        let start = ((lo_u - natal_lon) / 360.0).floor() as i32;
        for k in start..start+3 {
            let target = natal_lon + 360.0 * k as f64;
            let which = k * direction;
            if !(lo_u < target && target <= hi_u) || which < 1 || which > count as i32 { continue; }
            let (mut a, mut b) = (j0, j1);
            for _ in 0..60 {
                let mid = (a + b) / 2.0;
                if (unwrap_at(mid, u0)? < target) == (u0 < target) { a = mid; } else { b = mid; }
            }
            passages[which as usize].push((a + b) / 2.0);
        }
    }
    let mut returns = Vec::new();
    for (which, crossings) in passages.iter_mut().enumerate().skip(1) {
        crossings.sort_by(f64::total_cmp);
        if crossings.is_empty() {
            returns.push(json!({"which":which,"found":false}));
            continue;
        }
        let first = crossings[0];
        let mut entry = local_datetime(first, zone);
        entry["which"] = json!(which);
        entry["jd"] = json!(round(first, 4));
        entry["found"] = json!(true);
        let mut passes = Vec::new();
        for (idx, jd) in crossings.iter().enumerate() {
            let mut passed = local_datetime(*jd, zone);
            passed["jd"] = json!(round(*jd, 4));
            passed["pass"] = json!(idx + 1);
            passed["retrograde"] = json!(calc(*jd)?.1 < 0.0);
            passes.push(passed);
        }
        entry["passes"] = json!(passes);
        returns.push(entry);
    }
    Ok(json!({"returns":returns,"natalLon":round(natal_lon,3),"body":body_name}))
}
fn elongation(sess: &ephemeris::EphemerisSession, jd: f64) -> Result<f64, String> {
    let moon = planet(sess, jd, 1)?[0];
    let sun = planet(sess, jd, 0)?[0];
    Ok(norm360(moon - sun))
}
fn find_backward(
    sess: &ephemeris::EphemerisSession,
    birth: f64,
    target: f64,
) -> Result<Option<f64>, String> {
    let mut jd = birth;
    let mut prev = norm180(elongation(sess, jd)? - target);
    for _ in 0..=70 {
        let next = jd - 0.5;
        let cur = norm180(elongation(sess, next)? - target);
        if ((prev <= 0.0 && cur >= 0.0) || (prev >= 0.0 && cur <= 0.0))
            && (cur - prev).abs() < 180.0
        {
            return Ok(Some(root_bisect(
                |x| Ok(norm180(elongation(sess, x)? - target)),
                next,
                jd,
                24,
            )?));
        }
        prev = cur;
        jd = next;
    }
    Ok(None)
}
fn sign_by_longitude(lon: f64) -> (&'static str, f64) {
    const SIGNS: [&str; 12] = [
        "Aries",
        "Taurus",
        "Gemini",
        "Cancer",
        "Leo",
        "Virgo",
        "Libra",
        "Scorpio",
        "Sagittarius",
        "Capricorn",
        "Aquarius",
        "Pisces",
    ];
    let x = norm360(lon);
    (SIGNS[(x / 30.0).floor() as usize], x % 30.0)
}
fn above_horizon(
    sess: &ephemeris::EphemerisSession,
    ecliptic_lon: f64,
    lat: f64,
    mc_ra: f64,
) -> bool {
    // flatlib.utils.eqCoords and isAboveHorizon: fixed obliquity,
    // diurnal semi-arc, and one arc-second of angular tolerance.
    let equatorial = sess.transform_coordinates(ecliptic_lon, 0.0, -23.44);
    let x = equatorial[1].to_radians().tan() * lat.to_radians().tan();
    let asc_diff = x.clamp(-1.0, 1.0).asin().to_degrees();
    norm180(mc_ra - equatorial[0]).abs() <= 90.0 + asc_diff + 0.0003
}
pub fn prenatal_syzygy(params: &Value) -> Result<Value, String> {
    let (birth_jd, zone) = require_birth(params)?;
    let session = ephemeris::EphemerisSession::new(None)?;
    let new = find_backward(&session, birth_jd, 0.0)?;
    let full = find_backward(&session, birth_jd, 180.0)?;
    let (jd, phase) = match (new, full) {
        (None, None) => return Ok(json!({"type":null})),
        (Some(jd), None) => (jd, "new"),
        (None, Some(jd)) => (jd, "full"),
        (Some(a), Some(b)) => {
            if a >= b {
                (a, "new")
            } else {
                (b, "full")
            }
        }
    };
    let sun = norm360(planet(&session, jd, 0)?[0]);
    let moon = norm360(planet(&session, jd, 1)?[0]);
    let lat = chart_parameters::coordinate(
        params.get("lat").or_else(|| params.get("latitude")),
        0.0,
        90.0,
    )?;
    let lon = chart_parameters::coordinate(
        params.get("lon").or_else(|| params.get("longitude")),
        0.0,
        180.0,
    )?;
    let (hyleg_body, hyleg_deg) = if phase == "new" {
        ("Sun", sun)
    } else {
        // Python uses Placidus solely to obtain MC, then falls back to the
        // Moon when Swiss houses raises (including high-latitude failures).
        // The shared Rust wrapper silently falls back to Porphyry, so treat
        // its fallback marker as the same failure here.
        let mc_ra = session.houses(jd, lat, lon, b'P', 0).ok()
            .filter(|houses| houses.fallback.is_none())
            .map(|houses| session.transform_coordinates(houses.angles[1], 0.0, -23.44)[0]);
        if let Some(mc_ra) = mc_ra {
            let sun_above = above_horizon(&session, sun, lat, mc_ra);
            let moon_above = above_horizon(&session, moon, lat, mc_ra);
            if sun_above && !moon_above {
                ("Sun", sun)
            } else if moon_above && !sun_above {
                ("Moon", moon)
            } else if sun_above {
                ("Sun", sun)
            } else {
                ("Moon", moon)
            }
        } else {
            ("Moon", moon)
        }
    };
    // 地平上下判断用的是回归黄经(赤道坐标按本日真春分点);判完再换成本命盘的黄道制
    let sidereal_offset = if chart_parameters::is_sidereal(params) {
        let (_, mode) = chart_parameters::ayanamsa(params);
        session.ayanamsa_in_sidereal_mode(jd, mode)
    } else {
        0.0
    };
    let (sun, moon, hyleg_deg) = if sidereal_offset != 0.0 {
        (
            norm360(sun - sidereal_offset),
            norm360(moon - sidereal_offset),
            norm360(hyleg_deg - sidereal_offset),
        )
    } else {
        (sun, moon, hyleg_deg)
    };
    let (sign, signlon) = sign_by_longitude(hyleg_deg);
    let dt = local_datetime(jd, zone);
    Ok(json!({
        "type":phase,"jd":round(jd,5),
        "datetime":dt["datetime"],"date":dt["date"],"time":dt["time"],
        "sunLon":round(sun,4),"moonLon":round(moon,4),
        "daysBeforeBirth":round(birth_jd-jd,3),
        "hylegBody":hyleg_body,"hylegDegree":round(hyleg_deg,4),
        "hylegSign":sign,"hylegSignlon":round(signlon,4)
    }))
}
pub fn calculate(method: &str, params: &Value) -> Result<Value, String> {
    let normalized = chart_parameters::flatten_options(params)?;
    match method {
        "prenatal_syzygy" => prenatal_syzygy(&normalized),
        "planetreturn" => planet_returns(&normalized),
        _ => Err(format!("Unsupported original astroextra method: {method}")),
    }
}
#[cfg(test)]
#[path="astro_planet_return_original_goldens.rs"]
mod original_return_timelines;
#[cfg(test)]
#[path="astro_extrareturns_v313_goldens.rs"]
mod extrareturns_v313_goldens;
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn wrap_rejects_false_180_degree_crossing() {
        assert_eq!(norm180(360.0), 0.0);
        assert_eq!(norm180(180.0), -180.0);
        assert!((norm180(359.0) - norm180(1.0)).abs() < 3.0);
    }
    #[test]
    fn root_matches_source_binary_refinement() {
        let root = root_bisect(|x| Ok(x - 2.3456789), 0.0, 4.0, 50).unwrap();
        assert!((root - 2.3456789).abs() < 1e-12);
    }

    #[test]
    fn 真实瑞士星历产前朔望_2024年4月8日新月与3月25日满月() {
        let new = prenatal_syzygy(&json!({"date":"2024/04/09","time":"12:00:00","zone":"+00:00","lat":"39n54","lon":"116e24"})).unwrap();
        assert_eq!(new["type"], "new");
        assert_eq!(new["date"], "2024-04-08");
        assert!(new["daysBeforeBirth"].as_f64().unwrap() < 2.0);
        assert_eq!(new["hylegBody"], "Sun");
        let full = prenatal_syzygy(&json!({"date":"2024/03/27","time":"12:00:00","zone":"+00:00","lat":"39n54","lon":"116e24"})).unwrap();
        assert_eq!(full["type"], "full");
        assert_eq!(full["date"], "2024-03-25");
        assert!(full["daysBeforeBirth"].as_f64().unwrap() < 4.0);
    }
    #[test]
    fn prenatal_full_moon_uses_reference_fallback_when_placidus_fails_at_pole() {
        // Captured from v3.12 /astroextra/prenatal_syzygy: Swiss Placidus
        // fails at 89°N, and the source falls back to the Moon.
        let result = prenatal_syzygy(&json!({"date":"2024/03/27","time":"12:00:00",
            "zone":"+00:00","lat":"89n00","lon":"000e00","hsys":1,"zodiacal":0})).unwrap();
        assert_eq!(result, json!({"type":"full","jd":2460394.7919,
            "datetime":"2024-03-25 07:00:20","date":"2024-03-25","time":"07:00:20",
            "sunLon":5.1207,"moonLon":185.1207,"daysBeforeBirth":2.208,
            "hylegBody":"Moon","hylegDegree":185.1207,"hylegSign":"Libra","hylegSignlon":5.1207}));
    }
    #[test]
    fn 真实瑞士星历木星返照_每一次过境都回到本命黄经() {
        let result = planet_returns(&json!({"date":"2000/01/01","time":"12:00:00","zone":"+08:00","body":"Jupiter","count":2})).unwrap();
        let natal = result["natalLon"].as_f64().unwrap();
        assert_eq!(result["returns"].as_array().unwrap().len(), 2);
        let session = ephemeris::EphemerisSession::new(None).unwrap();
        for item in result["returns"].as_array().unwrap() {
            assert!(item["jd"].as_f64().unwrap() > 2451545.0);
            for passed in item["passes"].as_array().unwrap() {
                let jd = passed["jd"].as_f64().unwrap();
                assert!(norm180(planet(&session, jd, 5).unwrap()[0] - natal).abs() < 0.05);
            }
        }
    }

    #[test]
    fn rounded_civil_return_clock_normalizes_day_month_and_new_year() {
        let near_midnight = xuanyu_ephe::julian_day(
            2026, 12, 31, 23.0 + 59.0/60.0 + 59.999/3600.0, true);
        let stamp = local_datetime(near_midnight, 0.0);
        assert_eq!(stamp["date"], "2027-01-01");
        assert_eq!(stamp["time"], "00:00:00");
        let local = local_datetime(
            xuanyu_ephe::julian_day(2026, 10, 14, 22.5, true), 5.5);
        assert_eq!(local["date"], "2026-10-15");
        assert_eq!(local["time"], "04:00:00");
    }
    #[test]
    fn source_uses_mean_or_true_node_by_chart_setting() {
        assert_eq!(body_for("Node", false).0, 10);
        assert_eq!(body_for("Node", true).0, 11);
        assert_eq!(body_for("Jupiter", false).0, 5);
        assert_eq!(body_for("Saturn", false).0, 6);
    }
}
