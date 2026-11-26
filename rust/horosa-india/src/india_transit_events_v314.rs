//! v3.14 transit_events.py. One Swiss session owns the entire sidereal scan.
use super::india_extra_tables_v314::{chart, number, segment_index, LORDS, SEVEN};
use crate::{india_kernel, india_primitives as p};
use horosa_ephe::{
    chart_parameters, civil_calendar, EphemerisSession, SiderealMode, SIDEREAL, SPEED, SWIEPH,
};
use serde_json::{json, Value};

const TOLERANCE: f64 = 1. / 86400.;
const STEPS: [f64; 7] = [0.5, 0.1, 0.25, 0.5, 0.5, 1., 1.];
const KAKSHYA_LORDS: [&str; 8] = [
    "Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon", "Asc",
];

fn dimensions(kind: &str) -> Result<(f64, i64), String> {
    match kind {
        "sign" => Ok((30., 12)),
        "nakshatra" => Ok((360. / 27., 27)),
        "pada" => Ok((10. / 3., 108)),
        "kakshya" => Ok((3.75, 96)),
        _ => Err(format!("Invalid India transit kind: {kind}")),
    }
}
pub(crate) fn segment(lon: f64, kind: &str) -> Result<i64, String> {
    if !lon.is_finite() {
        return Err("Invalid India transit longitude".into());
    }
    let (span, count) = dimensions(kind)?;
    Ok(segment_index(lon, span, count))
}

fn days(value: &Value) -> i64 {
    let parsed = match value {
        Value::Number(n) => n.as_f64().map(f64::trunc),
        Value::Bool(true) => Some(1.),
        Value::String(s) => crate::india_varga::normalize_python_numeric_string(s).and_then(|s| {
            let text = s.trim();
            let digits = text.trim_start_matches(['+', '-']);
            if digits.is_empty()
                || digits.len() > 4300
                || !digits.bytes().all(|c| c.is_ascii_digit())
            {
                return None;
            }
            let significant = digits.trim_start_matches('0');
            if significant.len() > 3 {
                Some(if text.starts_with('-') { -1. } else { 367. })
            } else {
                text.parse::<f64>().ok()
            }
        }),
        _ => None,
    }
    .unwrap_or(30.);
    // In Python a literal zero is false before int(), but the string "0" is not.
    let parsed = if value == 0 || value == false || value.is_null() || value == "" {
        30.
    } else {
        parsed
    };
    parsed.clamp(1., 366.) as i64
}

fn event_row(
    session: &EphemerisSession,
    jd: f64,
    body: usize,
    kind: &str,
    zone: f64,
) -> Result<Value, String> {
    let point = session.planet(jd + TOLERANCE, body as i32, SWIEPH | SIDEREAL | SPEED)?;
    let lon = p::norm(point[0]);
    let index = segment(lon, kind)?;
    let number = match kind {
        "pada" => index % 4 + 1,
        "kakshya" => index % 8 + 1,
        _ => index + 1,
    };
    let sign = segment(lon, "sign")?;
    let moment = civil_calendar::local_datetime(jd, zone);
    let id = SEVEN[body];
    let lord = LORDS[sign as usize];
    let mut row = json!({"jd":jd,"planet":id,"kind":kind,"number":number,"lon":lon,"sign":sign,
        "retrograde":point[3]<0.,"date":moment["date"],"time":moment["time"],
        "relation":if id == lord { "own" } else { p::natural_relation(id, lord) }});
    if kind == "sign" {
        row["lord"] = json!(lord);
    } else if kind == "kakshya" {
        row["lord"] = json!(KAKSHYA_LORDS[(number - 1) as usize]);
    }
    Ok(row)
}

fn crossing(
    session: &EphemerisSession,
    mut low: f64,
    mut high: f64,
    body: usize,
    kind: &str,
) -> Result<f64, String> {
    let at = |jd| {
        session
            .planet(jd, body as i32, SWIEPH | SIDEREAL | SPEED)
            .and_then(|point| segment(point[0], kind))
    };
    let start = at(low)?;
    while high - low > TOLERANCE {
        let middle = (low + high) / 2.;
        if at(middle)? == start {
            low = middle;
        } else {
            high = middle;
        }
    }
    Ok(high)
}

pub fn compute_transit_events(params: &Value) -> Result<Value, String> {
    let mut data = chart_parameters::flatten_options(params)?;
    let mode = data
        .get("siderealAyanamsa")
        .filter(|v| !v.is_null() && **v != "")
        .or_else(|| data.get("indiaAyanamsa"))
        .or_else(|| data.get("siderealMode"))
        .cloned()
        .unwrap_or(json!("lahiri"));
    let ayanamsa = india_kernel::normalize_ayanamsa(&mode);
    // Canonicalize service aliases before the existing kernel parser validates
    // the birth date, timezone, location and ephemeris range.
    let object = data.as_object_mut().unwrap();
    for (field, alias) in [("lat", "latitude"), ("lon", "longitude")] {
        if !object.contains_key(field) {
            if let Some(value) = object.get(alias).cloned() {
                object.insert(field.into(), value);
            }
        }
    }
    object.remove("indiaAyanamsa");
    object.remove("ayanamsa");
    object.insert("siderealMode".into(), ayanamsa["key"].clone());
    object.insert("tradition".into(), json!(false));
    object.insert("predictive".into(), json!(false));
    object.insert("zodiacal".into(), json!(1));
    let kernel = india_kernel::compute_india_kernel(&data)?;
    let zone = number(
        &chart(&kernel)["date"]["utcoffset"]["value"],
        "transit zone",
    )?;
    let start = match data
        .get("transitStart")
        .filter(|v| !v.is_null() && **v != "")
    {
        Some(value) => {
            let (year, month, day) = civil_calendar::parse_date(
                value.as_str().ok_or("Invalid India transit start date")?,
                1,
            )?;
            // parse_date already returns the astronomical year, including BCE.
            civil_calendar::julday(year, month, day, 0.) - zone / 24.
        }
        None => number(&chart(&kernel)["date"]["jd"], "transit birth JD")?,
    };
    let days = days(&data["transitDays"]);
    let end = start + days as f64;
    if !start.is_finite()
        || !(-3_027_215.5..=7_930_192.5).contains(&start)
        || !(-3_027_215.5..=7_930_192.5).contains(&end)
    {
        return Err("India transit window outside native ephemeris scalar range".into());
    }
    let planet = data["transitPlanet"].as_str().unwrap_or("all");
    let bodies: Vec<_> = match SEVEN.iter().position(|id| *id == planet) {
        Some(index) => vec![index],
        None => (0..7).collect(),
    };
    let raw_kinds: Vec<_> = match data["transitKind"].as_array() {
        Some(items) => items.iter().filter_map(Value::as_str).collect(),
        None => vec![data["transitKind"].as_str().unwrap_or("sign")],
    };
    let mut kinds: Vec<_> = raw_kinds
        .into_iter()
        .filter(|kind| dimensions(kind).is_ok())
        .collect();
    if kinds.is_empty() {
        kinds.push("sign");
    }
    let session = EphemerisSession::new(Some(SiderealMode {
        mode: ayanamsa["mode"].as_i64().unwrap() as i32,
        t0: 0.,
        ayan_t0: 0.,
    }))?;
    let mut rows = Vec::new();
    for body in bodies {
        for kind in &kinds {
            let mut jd = start;
            let mut previous = segment(
                session.planet(jd, body as i32, SWIEPH | SIDEREAL | SPEED)?[0],
                kind,
            )?;
            while jd < end {
                let following = (jd + STEPS[body]).min(end);
                let current = segment(
                    session.planet(following, body as i32, SWIEPH | SIDEREAL | SPEED)?[0],
                    kind,
                )?;
                if current != previous {
                    rows.push(event_row(
                        &session,
                        crossing(&session, jd, following, body, kind)?,
                        body,
                        kind,
                        zone,
                    )?);
                }
                previous = current;
                jd = following;
            }
        }
    }
    // Stable sorting preserves reference body/kind order on simultaneous rows.
    rows.sort_by(|a, b| {
        a["jd"]
            .as_f64()
            .unwrap()
            .total_cmp(&b["jd"].as_f64().unwrap())
    });
    let total = rows.len();
    rows.truncate(600);
    Ok(json!({"rows":rows,"total":total,"truncated":total>600,"days":days}))
}
