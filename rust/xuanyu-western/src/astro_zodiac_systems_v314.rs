//! v3.14 unequal zodiacs, IAU constellations, galactic zodiac and crossings.
//! All divisions consume physical tropical longitude; the natal zodiac only
//! determines the offset that is removed before classification.
use super::*;
use xuanyu_ephe::{EphemerisSession, EQUATORIAL, SPEED, SWIEPH};
use serde::Deserialize;
use std::collections::BTreeMap;
use std::sync::OnceLock;

const J2000: f64 = 2451545.;
const B1875: f64 = 2405889.25855;
const EQ_J2000: i32 = SWIEPH | EQUATORIAL | 32 | 64 | 1024;
const TOLERANCE: f64 = 1. / 1440.;
const YEAR: f64 = 365.25;
const ZODIAC_IAU: [&str; 13] = [
    "Ari", "Tau", "Gem", "Cnc", "Leo", "Vir", "Lib", "Sco", "Oph", "Sgr", "Cap", "Aqr", "Psc",
];

#[derive(Deserialize)]
pub(super) struct Version {
    pub key: String,
    pub label: String,
    pub group: String,
    pub start: f64,
    pub moves: bool,
    pub lengths: Vec<f64>,
}
#[derive(Deserialize)]
pub(super) struct Catalog {
    pub versions: Vec<Version>,
    #[serde(rename = "iauBlocks")]
    iau_blocks: Vec<(f64, f64, f64, String)>,
    #[serde(rename = "iauNames")]
    iau_names: BTreeMap<String, String>,
    groups: BTreeMap<String, Vec<String>>,
}
pub(super) fn catalog() -> &'static Catalog {
    static CATALOG: OnceLock<Catalog> = OnceLock::new();
    CATALOG.get_or_init(|| {
        serde_json::from_str(include_str!("zodiac-data-v314.json"))
            .expect("validated v3.14 zodiac catalog")
    })
}

fn precession(jd: f64) -> f64 {
    let t = (jd - J2000) / 36525.;
    (5028.796195 * t + 1.1054348 * t * t) / 3600.
}
fn start(version: &Version, jd: f64) -> f64 {
    if version.moves {
        norm(version.start + precession(jd))
    } else {
        version.start
    }
}
pub(super) fn locate(version: &Version, lon: f64, jd: f64) -> (usize, f64, f64) {
    let mut remain = norm(lon - start(version, jd));
    for (index, &length) in version.lengths.iter().enumerate() {
        if remain < length {
            return (
                index,
                remain,
                remain * (360. / version.lengths.len() as f64) / length,
            );
        }
        remain -= length;
    }
    let last = version.lengths.len() - 1;
    (
        last,
        version.lengths[last],
        360. / version.lengths.len() as f64,
    )
}
fn version_row(version: &Version, lon: f64, jd: f64) -> Value {
    let (index, degree, equal) = locate(version, lon, jd);
    json!({"version":version.key,"sign":catalog().groups[&version.group][index],
        "signIndex":index,"deg":degree,"equalDeg":equal})
}
fn wheel(version: &Version, jd: f64) -> Value {
    let mut lon = start(version, jd);
    json!(version.lengths.iter().enumerate().map(|(index, length)| {
        let row = json!({"sign":catalog().groups[&version.group][index],"start":norm(lon),"length":length});
        lon += length; row
    }).collect::<Vec<_>>())
}
fn precession_angles(t: f64) -> (f64, f64, f64) {
    (
        (2306.2181 + (0.30188 + 0.017998 * t) * t) * t / 3600.,
        (2306.2181 + (1.09468 + 0.018203 * t) * t) * t / 3600.,
        (2004.3109 - (0.42665 + 0.041833 * t) * t) * t / 3600.,
    )
}
pub(super) fn j2000_to_b1875(ra: f64, dec: f64) -> (f64, f64) {
    let (zeta, zed, theta) = precession_angles((B1875 - J2000) / 36525.);
    let a = (ra + zeta).to_radians();
    let d = dec.to_radians();
    let th = theta.to_radians();
    let x = d.cos() * a.cos() * th.cos() - d.sin() * th.sin();
    let y = d.cos() * a.sin();
    let z = d.cos() * a.cos() * th.sin() + d.sin() * th.cos();
    (
        norm(y.atan2(x).to_degrees() + zed),
        z.clamp(-1., 1.).asin().to_degrees(),
    )
}
pub(super) fn constellation(ra: f64, dec: f64) -> &'static str {
    let (ra, dec) = j2000_to_b1875(ra, dec);
    let hours = ra / 15.;
    for (low, high, floor, name) in &catalog().iau_blocks {
        if *low <= hours && hours < *high && dec >= *floor {
            return name;
        }
    }
    "Oct"
}
fn con_name(con: &str) -> &str {
    catalog()
        .iau_names
        .get(con)
        .map(String::as_str)
        .unwrap_or(con)
}
pub(super) fn point_equatorial(
    s: &EphemerisSession,
    jd: f64,
    lon: f64,
    lat: f64,
    eps: f64,
) -> (f64, f64) {
    let eq = s.transform_coordinates(lon, lat, -eps);
    let (zeta, zed, theta) = precession_angles((jd - J2000) / 36525.);
    let a = (eq[0] - zed).to_radians();
    let d = eq[1].to_radians();
    let th = theta.to_radians();
    let x = d.cos() * a.cos() * th.cos() + d.sin() * th.sin();
    let y = d.cos() * a.sin();
    let z = -d.cos() * a.cos() * th.sin() + d.sin() * th.cos();
    (
        norm(y.atan2(x).to_degrees() - zeta),
        z.clamp(-1., 1.).asin().to_degrees(),
    )
}
pub(super) fn galactic_center(s: &EphemerisSession, jd: f64) -> f64 {
    norm(s.transform_coordinates(266.405, -28.936, 23.4392911)[0] + precession(jd))
}
fn galactic_row(lon: f64, center: f64) -> Value {
    let value = norm(lon - center);
    json!({"lon":value,"sign":catalog().groups["twelve"][(value / 30.) as usize],"deg":value % 30.})
}
pub(super) fn thirteen_cusps(asc: f64) -> Vec<f64> {
    let lengths = &catalog()
        .versions
        .iter()
        .find(|v| v.key == "z13a")
        .unwrap()
        .lengths;
    let mut cusps = vec![norm(asc)];
    for &length in &lengths[..lengths.len() - 1] {
        cusps.push(norm(cusps[cusps.len() - 1] + length));
    }
    cusps
}
pub(super) fn thirteen_house(lon: f64, asc: f64) -> Value {
    let lengths = &catalog()
        .versions
        .iter()
        .find(|v| v.key == "z13a")
        .unwrap()
        .lengths;
    let mut degree = norm(lon - asc);
    for (index, &length) in lengths.iter().enumerate() {
        if degree < length || index == lengths.len() - 1 {
            return json!({"house":index+1,"deg":degree,"fraction":(degree/length).min(1.)});
        }
        degree -= length;
    }
    Value::Null
}

fn constellation_at(s: &EphemerisSession, jd: f64, body: i32) -> Result<&'static str, String> {
    let row = s.planet(jd, body, EQ_J2000)?;
    Ok(constellation(row[0], row[1]))
}
fn crossing(s: &EphemerisSession, body: i32, mut low: f64, mut high: f64) -> Result<f64, String> {
    let before = constellation_at(s, low, body)?;
    while high - low > TOLERANCE {
        let mid = (low + high) / 2.;
        if constellation_at(s, mid, body)? == before {
            low = mid;
        } else {
            high = mid;
        }
    }
    Ok(high)
}
fn scan(
    s: &EphemerisSession,
    body: i32,
    jd: f64,
    direction: f64,
    limit: f64,
) -> Result<Option<f64>, String> {
    let step = match body {
        0 => 1.,
        1 => 0.02,
        2 => 0.05,
        3 | 4 => 0.1,
        _ => 2.,
    } * direction;
    let here = constellation_at(s, jd, body)?;
    let mut done = 0.;
    while done < limit {
        let following = jd + (done + step.abs()) * direction;
        if constellation_at(s, following, body)? != here {
            let previous = jd + done * direction;
            let (low, high) = if direction > 0. {
                (previous, following)
            } else {
                (following, previous)
            };
            return Ok(Some(crossing(s, body, low, high)?));
        }
        done += step.abs();
    }
    Ok(None)
}
fn event(s: &EphemerisSession, body: i32, moment: f64, zone: f64) -> Result<Value, String> {
    let after = constellation_at(s, moment + TOLERANCE, body)?;
    let before = constellation_at(s, moment - TOLERANCE, body)?;
    let local = xuanyu_ephe::civil_calendar::local_datetime(moment, zone);
    Ok(
        json!({"id":HOUSE_PLANETS[body as usize],"from":before,"to":after,
        "fromName":con_name(before),"toName":con_name(after),"date":local["datetime"]}),
    )
}
fn around(s: &EphemerisSession, jd: f64, zone: f64) -> Result<Value, String> {
    let mut rows = Vec::new();
    for body in 0..10 {
        let last = scan(s, body, jd, -1., 120. * YEAR)?;
        let next = scan(s, body, jd, 1., 120. * YEAR)?;
        let here = constellation_at(s, jd, body)?;
        let speed = s.planet(jd, body, SWIEPH | SPEED)?[3];
        rows.push(json!({"id":HOUSE_PLANETS[body as usize],"con":here,"conName":con_name(here),"retro":speed < 0.,
            "last":last.map(|t|event(s,body,t,zone)).transpose()?,"lastDays":last.map(|t|jd-t),
            "next":next.map(|t|event(s,body,t,zone)).transpose()?,"nextDays":next.map(|t|t-jd)}));
    }
    Ok(json!(rows))
}
fn year(s: &EphemerisSession, jd: f64, zone: f64) -> Result<Value, String> {
    let mut events = Vec::new();
    for body in (0..10).filter(|&body| body != 1) {
        let mut cursor = jd;
        let end = jd + YEAR;
        while cursor < end {
            let Some(moment) = scan(s, body, cursor, 1., end - cursor)? else {
                break;
            };
            events.push((moment, event(s, body, moment, zone)?));
            cursor = moment + 2. * TOLERANCE;
        }
    }
    events.sort_by(|a, b| a.0.total_cmp(&b.0));
    Ok(json!(events
        .into_iter()
        .map(|(_, row)| row)
        .collect::<Vec<_>>()))
}

pub fn calculate(requested: &Value) -> Result<Value, String> {
    let q = source_auxiliary_options(requested)?;
    let chart = astro_engine::compute_western_chart(&q)?;
    let jd = chart["chart"]["date"]["jd"]
        .as_f64()
        .ok_or("黄道制缺少出生儒略日")?;
    let zone = xuanyu_ephe::chart_parameters::zone(q.get("zone"))?.0;
    let key = requested["zodiacVersion"]
        .as_str()
        .filter(|key| catalog().versions.iter().any(|v| v.key == *key))
        .unwrap_or("z13a");
    let version = catalog().versions.iter().find(|v| v.key == key).unwrap();
    let points = chart["chart"]["objects"]
        .as_array()
        .ok_or("黄道制缺少本命各点")?;
    let s = EphemerisSession::new(None)?;
    let sun = longitude(points, "Sun")?;
    let offset = norm(s.planet(jd, 0, SWIEPH)?[0] - sun);
    let eps = s.planet(jd, -1, 0)?[0];
    let center = galactic_center(&s, jd);
    let asc = norm(longitude(points, "Asc")? + offset);
    let mut rows = Vec::new();
    for id in SOURCE_POINT_IDS {
        let Some(point) = points.iter().find(|p| p["id"] == id) else {
            continue;
        };
        let lon = norm(point["lon"].as_f64().ok_or("黄道制各点缺少黄经")? + offset);
        let (ra, dec) = if let Some(body) = HOUSE_PLANETS.iter().position(|&name| name == id) {
            let eq = s.planet(jd, body as i32, EQ_J2000)?;
            (eq[0], eq[1])
        } else {
            point_equatorial(&s, jd, lon, point["lat"].as_f64().unwrap_or(0.), eps)
        };
        let con = constellation(ra, dec);
        let versions = catalog()
            .versions
            .iter()
            .map(|v| (v.key.clone(), version_row(v, lon, jd)))
            .collect::<serde_json::Map<String, Value>>();
        rows.push(json!({"id":id,"lon":lon,"ra":ra,"dec":dec,"con":con,"conName":con_name(con),
            "onZodiac":ZODIAC_IAU.contains(&con),"versions":versions,"galactic":galactic_row(lon,center),
            "houses13":thirteen_house(lon,asc)}));
    }
    let around = around(&s, jd, zone)?;
    let year = year(&s, jd, zone)?;
    Ok(
        json!({"version":key,"versions":catalog().versions.iter().map(|v|json!({"key":v.key,
        "label":v.label,"group":v.group,"moves":v.moves})).collect::<Vec<_>>(),
        "wheel":wheel(version,jd),"galacticCenter":center,"houses13Cusps":thirteen_cusps(asc),
        "rows":rows,"around":around,"year":year}),
    )
}
