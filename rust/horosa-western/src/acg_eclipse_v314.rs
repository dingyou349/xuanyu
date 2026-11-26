//! v3.14 astrostudy/acg/eclipse_path.py: geographic eclipse tracks and ground envelopes.
//! Swiss calls share the enclosing EphemerisSession lock. Geometry cache is bounded
//! to 16 event spans, independent of natal coordinates, map projection and UI state.
use horosa_ephe::{civil_calendar, EphemerisSession};
use serde_json::{json, Value};
use std::collections::VecDeque;
use std::sync::{Mutex, OnceLock};

const SAMPLES: usize = 160;
pub(crate) const CENTRAL_KINDS: i32 = 4 | 8 | 32;
const EARTH_RADIUS_KM: f64 = 6371.0;
const EDGE_MAX_KM: f64 = 1500.0;
const EDGE_SCAN: usize = 12;

#[derive(Clone, Copy)]
struct Point {
    lat: f64,
    lon: f64,
}
#[derive(Clone, Copy)]
struct Sample {
    jd: f64,
    point: Point,
    width: f64,
}
type Limits = (Vec<Point>, Vec<Point>);
type Cache = VecDeque<((u64, u64), Limits)>;
static LIMITS: OnceLock<Mutex<Cache>> = OnceLock::new();

fn destination(p: Point, bearing: f64, distance: f64) -> Point {
    let d = distance / EARTH_RADIUS_KM;
    let (p1, l1, b) = (p.lat.to_radians(), p.lon.to_radians(), bearing.to_radians());
    let p2 = (p1.sin() * d.cos() + p1.cos() * d.sin() * b.cos()).asin();
    let l2 = l1 + (b.sin() * d.sin() * p1.cos()).atan2(d.cos() - p1.sin() * p2.sin());
    Point {
        lat: p2.to_degrees(),
        lon: (l2.to_degrees() + 540.).rem_euclid(360.) - 180.,
    }
}
fn bearing(a: Point, b: Point) -> f64 {
    let (p1, p2, dl) = (
        a.lat.to_radians(),
        b.lat.to_radians(),
        (b.lon - a.lon).to_radians(),
    );
    let y = dl.sin() * p2.cos();
    let x = p1.cos() * p2.sin() - p1.sin() * p2.cos() * dl.cos();
    (y.atan2(x).to_degrees() + 360.).rem_euclid(360.)
}
fn track(session: &EphemerisSession, start: f64, end: f64) -> Vec<Sample> {
    (0..=SAMPLES)
        .filter_map(|i| {
            let jd = start + (end - start) * i as f64 / SAMPLES as f64;
            let (flag, geo, attr) = session.solar_eclipse_where(jd).ok()?;
            (flag != 0).then_some(Sample {
                jd,
                point: Point {
                    lat: geo[1],
                    lon: geo[0],
                },
                width: attr[3].abs(),
            })
        })
        .collect()
}
fn centrality(session: &EphemerisSession, jd: f64, p: Point) -> Option<f64> {
    let (flag, attr) = session.solar_eclipse_how(jd, [p.lon, p.lat, 0.]).ok()?;
    (flag != 0).then_some(attr[0] - attr[1].min(1.))
}
fn inside(session: &EphemerisSession, jd: f64, p: Point) -> bool {
    let window = 18. / 1440.;
    let step = 2. * window / EDGE_SCAN as f64;
    let mut best: Option<(f64, f64)> = None;
    for i in 0..=EDGE_SCAN {
        let t = jd - window + i as f64 * step;
        if let Some(v) = centrality(session, t, p) {
            if best.is_none_or(|(_, b)| v > b) {
                best = Some((t, v));
            }
        }
    }
    let Some((t, v)) = best else {
        return false;
    };
    if v >= 0. {
        return true;
    }
    let (mut lo, mut hi) = (t - step, t + step);
    let ratio = (5f64.sqrt() - 1.) / 2.;
    for _ in 0..16 {
        let a = hi - ratio * (hi - lo);
        let b = lo + ratio * (hi - lo);
        let fa = centrality(session, a, p).unwrap_or(-1e9);
        let fb = centrality(session, b, p).unwrap_or(-1e9);
        if fa >= 0. || fb >= 0. {
            return true;
        }
        if fa > fb {
            hi = b;
        } else {
            lo = a;
        }
    }
    false
}
fn edge(session: &EphemerisSession, p: Sample, heading: f64) -> Option<Point> {
    if !inside(session, p.jd, p.point) {
        return None;
    }
    let (mut inner, mut outer) = (0., p.width.max(50.));
    while inside(session, p.jd, destination(p.point, heading, outer)) {
        inner = outer;
        outer *= 2.;
        if outer > EDGE_MAX_KM {
            return None;
        }
    }
    for _ in 0..14 {
        let middle = (inner + outer) / 2.;
        if inside(session, p.jd, destination(p.point, heading, middle)) {
            inner = middle;
        } else {
            outer = middle;
        }
    }
    Some(destination(p.point, heading, inner))
}
fn limits(session: &EphemerisSession, points: &[Sample]) -> Limits {
    if points.len() < 2 {
        return (vec![], vec![]);
    }
    let (mut left, mut right) = (vec![], vec![]);
    for (i, p) in points.iter().enumerate() {
        if i % 2 != 0 && i != points.len() - 1 {
            continue;
        }
        let heading = bearing(
            points[i.saturating_sub(1)].point,
            points[(i + 1).min(points.len() - 1)].point,
        );
        if let (Some(l), Some(r)) = (
            edge(session, *p, heading - 90.),
            edge(session, *p, heading + 90.),
        ) {
            left.push(l);
            right.push(r);
        }
    }
    // Compare the entire sides: swapping by latitude per point breaks polar tracks.
    let sum = |v: &Vec<Point>| v.iter().map(|p| p.lat).sum::<f64>();
    if sum(&left) >= sum(&right) {
        (left, right)
    } else {
        (right, left)
    }
}
fn cached_limits(session: &EphemerisSession, start: f64, end: f64, points: &[Sample]) -> Limits {
    let cache = LIMITS.get_or_init(|| Mutex::new(VecDeque::new()));
    let key = (start.to_bits(), end.to_bits());
    {
        let mut entries = cache.lock().unwrap_or_else(|p| p.into_inner());
        if let Some(i) = entries.iter().position(|e| e.0 == key) {
            let entry = entries.remove(i).unwrap();
            let result = entry.1.clone();
            entries.push_front(entry);
            return result;
        }
    }
    let result = limits(session, points);
    let mut entries = cache.lock().unwrap_or_else(|p| p.into_inner());
    entries.push_front((key, result.clone()));
    entries.truncate(16);
    result
}
fn points_json(points: &[Point]) -> Value {
    json!(points
        .iter()
        .map(|p| json!({"lat":p.lat,"lon":p.lon}))
        .collect::<Vec<_>>())
}
fn date(jd: f64) -> String {
    let p = civil_calendar::parts_from_jd(jd);
    let date = civil_calendar::format_display_date(
        p["year"].as_i64().unwrap() as i32,
        p["month"].as_u64().unwrap() as u32,
        p["day"].as_u64().unwrap() as u32,
        '/',
    );
    format!(
        "{date} {:02}:{:02}",
        p["hour"].as_i64().unwrap(),
        p["minute"].as_i64().unwrap()
    )
}

// ACGraph._eclipse has a stricter display-offset parser than the natal Time
// parser. In particular numeric 5.5 is a valid natal offset but has no matching
// HH[:MM] readout shift. Keep that reference distinction local to this feature.
fn local_offset(zone: &Value) -> f64 {
    let text = zone
        .as_str()
        .map(str::to_owned)
        .unwrap_or_else(|| zone.to_string());
    let text = text.trim();
    let sign = if text.starts_with('-') { -1. } else { 1. };
    let body = if text.starts_with(['+', '-']) {
        &text[1..]
    } else {
        text
    };
    let (hour, minute) = if let Some((h, m)) = body.split_once(':') {
        if !(1..=2).contains(&h.len()) || (!m.is_empty() && m.len() != 2) {
            return 0.;
        }
        (h, m)
    } else {
        if !(1..=4).contains(&body.len()) {
            return 0.;
        }
        if body.len() > 2 {
            body.split_at(body.len() - 2)
        } else {
            (body, "")
        }
    };
    if !hour
        .bytes()
        .chain(minute.bytes())
        .all(|b| b.is_ascii_digit())
    {
        return 0.;
    }
    sign * (hour.parse::<f64>().unwrap_or(0.) + minute.parse::<f64>().unwrap_or(0.) / 60.)
}

pub(crate) fn calculate(
    session: &EphemerisSession,
    jd: f64,
    which: &str,
    filter: &str,
    zone: &Value,
) -> Option<Value> {
    if !matches!(which, "prenatal" | "postnatal") || !jd.is_finite() {
        return None;
    }
    let filter = if filter == "central" {
        "central"
    } else {
        "any"
    };
    let mask = if filter == "central" {
        1 | CENTRAL_KINDS
    } else {
        0
    };
    let (flag, times) = session
        .solar_eclipse_search(jd, which == "prenatal", mask)
        .ok()?;
    let greatest = times[0];
    if greatest == 0. {
        return None;
    }
    let kind = if flag & 32 != 0 {
        "hybrid"
    } else if flag & 4 != 0 {
        "total"
    } else if flag & 8 != 0 {
        "annular"
    } else {
        "partial"
    };
    let span = if times[6] != 0. && times[7] != 0. {
        (times[6], times[7])
    } else {
        (times[4], times[5])
    };
    let central = flag & 1 != 0 && span.0 != 0. && span.1 != 0.;
    let (_, geo, attr) = session.solar_eclipse_where(greatest).ok()?;
    let samples = if central {
        track(session, span.0, span.1)
    } else {
        track(session, times[2], times[3])
    };
    let (north, south) = if central {
        cached_limits(session, span.0, span.1, &samples)
    } else {
        (vec![], vec![])
    };
    Some(
        json!({"which":which,"filter":filter,"jd":greatest,"daysFromBirth":greatest-jd,
        "type":kind,"central":central,"greatest":{"lat":geo[1],"lon":geo[0]},
        "magnitude":attr[8],"widthKm":if central {Some(attr[3].abs())} else {None},
        "track":points_json(&samples.iter().map(|s|s.point).collect::<Vec<_>>()),
        "north":points_json(&north),"south":points_json(&south),
        "utc":date(greatest),"local":date(greatest+local_offset(zone)/24.)}),
    )
}
