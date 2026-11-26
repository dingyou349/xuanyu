//! Upcoming exact aspects for pairs already within their natal orbs.
//! The two angles are fixed at their natal positions, as in StarQue 3.14.
use super::{distance, Frame};
use horosa_ephe::{EphemerisSession, SWIEPH};
use serde_json::{json, Value};

const LIMIT_DAYS: f64 = 150.0 * 365.25;
const ASPECTS: [f64; 5] = [0.0, 60.0, 90.0, 120.0, 180.0];
const PLANETS: [(&str, i32, f64); 10] = [
    ("Sun", 0, 7.5), ("Moon", 1, 6.0), ("Mercury", 2, 3.5),
    ("Venus", 3, 4.0), ("Mars", 4, 3.5), ("Jupiter", 5, 4.5),
    ("Saturn", 6, 4.5), ("Uranus", 7, 2.0), ("Neptune", 8, 2.0),
    ("Pluto", 9, 2.0),
];

#[derive(Clone, Copy)]
struct Point { name: &'static str, body: Option<i32>, fixed: f64, radius: f64 }
fn fold(value: f64) -> f64 { (value + 180.0).rem_euclid(360.0) - 180.0 }
fn lon(ep: &EphemerisSession, point: Point, jd: f64) -> Result<f64, String> {
    match point.body { Some(body) => Ok(ep.planet(jd, body, SWIEPH)?[0]), None => Ok(point.fixed) }
}
fn gap(ep: &EphemerisSession, a: Point, b: Point, jd: f64, target: f64) -> Result<f64, String> {
    Ok(fold(lon(ep, a, jd)? - lon(ep, b, jd)? - target))
}
fn signed_root(ep: &EphemerisSession, a: Point, b: Point, jd0: f64, target: f64) -> Result<Option<f64>, String> {
    let floor = if a.name == "Moon" || b.name == "Moon" { 0.02 } else { 0.2 };
    let mut t = jd0;
    let mut g = gap(ep, a, b, t, target)?;
    while t - jd0 < LIMIT_DAYS {
        let rate = fold(gap(ep, a, b, t + 0.5, target)? - gap(ep, a, b, t - 0.5, target)?).abs();
        let step = if rate > 1e-6 { g.abs() / rate * 0.5 } else { 5.0 }.clamp(floor, 20.0);
        let next = t + step;
        let next_g = gap(ep, a, b, next, target)?;
        // Crossing the +/-180-degree wrap is not an exact aspect.
        if g * next_g < 0.0 && (g - next_g).abs() < 180.0 {
            let (mut lo, mut hi) = (t, next);
            for _ in 0..50 {
                let mid = (lo + hi) / 2.0;
                if gap(ep, a, b, mid, target)? * g > 0.0 { lo = mid; } else { hi = mid; }
            }
            return Ok(Some((lo + hi) / 2.0));
        }
        t = next;
        g = next_g;
    }
    Ok(None)
}
fn perfection(ep: &EphemerisSession, a: Point, b: Point, jd: f64, angle: f64) -> Result<Option<f64>, String> {
    let targets: &[f64] = if angle == 0.0 { &[0.0] } else if angle == 180.0 { &[180.0] } else { &[] };
    if !targets.is_empty() { return signed_root(ep, a, b, jd, targets[0]); }
    let positive = signed_root(ep, a, b, jd, angle)?;
    let negative = signed_root(ep, a, b, jd, -angle)?;
    Ok(match (positive, negative) { (Some(x), Some(y)) => Some(x.min(y)), (x, y) => x.or(y) })
}

pub(super) fn calculate(frame: &Frame, params: &Value, ep: &EphemerisSession) -> Result<Value, String> {
    let node = if params["variant"] == "classic" || params["westNodeType"] == "true" { 11 } else { 10 };
    let mut points: Vec<_> = PLANETS.into_iter().map(|(name, body, radius)| Point {
        name, body: Some(body), fixed: 0.0, radius,
    }).collect();
    points.push(Point { name: "North Node", body: Some(node), fixed: 0.0, radius: 2.5 });
    let angles = ["Asc", "MC"].map(|name| Point { name, body: None, fixed: frame.point(name).lon, radius: 2.5 });
    let mut pairs = Vec::new();
    for i in 0..points.len() { for j in i + 1..points.len() { pairs.push((points[i], points[j])); } }
    for a in &points { for b in angles { pairs.push((*a, b)); } }
    let mut rows: Vec<(f64, Value)> = Vec::new();
    for (a, b) in pairs {
        let separation = distance(lon(ep, a, frame.jd)?, lon(ep, b, frame.jd)?);
        let angle = ASPECTS.into_iter().min_by(|x, y| (separation - x).abs().total_cmp(&(separation - y).abs())).unwrap();
        let orb = (separation - angle).abs();
        if orb > a.radius + b.radius { continue; }
        let next_separation = distance(lon(ep, a, frame.jd + 1e-4)?, lon(ep, b, frame.jd + 1e-4)?);
        let applying = (next_separation - angle).abs() < orb;
        if let Some(jd) = perfection(ep, a, b, frame.jd, angle)? {
            rows.push((jd, json!({"a":a.name,"b":b.name,"aspect":angle as i32,"gap":orb,
                "applying":applying,"jd":jd,"datetime":frame.date_of(jd)})));
        }
    }
    rows.sort_by(|a, b| a.0.total_cmp(&b.0));
    Ok(json!({"perfections":rows.into_iter().map(|(_, row)| row).collect::<Vec<_>>()}))
}
