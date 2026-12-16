//! Lunar-day boundaries from the 3.14 reference, using Swiss ephemeris.
use super::Frame;
use xuanyu_ephe::{chart_parameters, EphemerisSession, SPEED, SWIEPH};
use serde_json::{json, Value};

const SYNODIC_MONTH: f64 = 29.530589;

fn elongation(ep: &EphemerisSession, jd: f64) -> Result<(f64, f64), String> {
    let moon = ep.planet(jd, 1, SWIEPH | SPEED)?;
    let sun = ep.planet(jd, 0, SWIEPH | SPEED)?;
    Ok(((moon[0] - sun[0]).rem_euclid(360.0), moon[3] - sun[3]))
}

fn near(ep: &EphemerisSession, target: f64, mut jd: f64) -> Result<f64, String> {
    for _ in 0..30 {
        let (pos, rate) = elongation(ep, jd)?;
        if !rate.is_finite() || rate.abs() < 1e-10 { return Err("月亮日角距速度无效".into()); }
        let step = ((pos - target + 180.0).rem_euclid(360.0) - 180.0) / rate;
        jd -= step;
        if step.abs() < 1e-8 { return Ok(jd); }
    }
    Err("月亮日角距计算未收敛".into())
}

fn last(ep: &EphemerisSession, target: f64, jd: f64) -> Result<f64, String> {
    let guess = jd - (elongation(ep, jd)?.0 - target).rem_euclid(360.0) / 12.19;
    let result = near(ep, target, guess)?;
    if result > jd + 1e-9 { near(ep, target, result - SYNODIC_MONTH) } else { Ok(result) }
}

fn next(ep: &EphemerisSession, target: f64, jd: f64) -> Result<f64, String> {
    let guess = jd + (target - elongation(ep, jd)?.0).rem_euclid(360.0) / 12.19;
    let result = near(ep, target, guess)?;
    if result <= jd { near(ep, target, result + SYNODIC_MONTH) } else { Ok(result) }
}

fn between(ep: &EphemerisSession, targets: &[f64], start: f64) -> Result<Vec<f64>, String> {
    let mut out = Vec::with_capacity(targets.len());
    let mut jd = start;
    for &target in targets {
        jd = next(ep, target, jd + 1e-6)?;
        out.push(jd);
    }
    Ok(out)
}

fn centered(ep: &EphemerisSession, jd: f64) -> Result<Vec<f64>, String> {
    let start = last(ep, 354.0, jd)?;
    let targets: Vec<_> = (0..29).map(|k| 6.0 + 12.0 * k as f64).chain([354.0]).collect();
    let mut bounds = vec![start];
    bounds.extend(between(ep, &targets, start)?);
    Ok(bounds)
}

fn bounds(ep: &EphemerisSession, method: &str, start: f64, end: f64, geo: [f64; 3]) -> Result<Option<Vec<f64>>, String> {
    let middle = match method {
        "traditional" => {
            let mut rises = Vec::new();
            let mut jd = start;
            while jd < end {
                let rise = match ep.rise_set_transit_with_atmosphere(jd, 1, 1, geo, 1013.25, 15.0) {
                    Ok(rise) if rise > jd => rise,
                    _ => return Ok(None),
                };
                if rise >= end { break; }
                rises.push(rise);
                if rises.len() > 40 { return Err("月亮日月出次数异常".into()); }
                jd = rise + 0.01;
            }
            rises
        }
        "tithi" => between(ep, &(1..30).map(|k| 12.0*k as f64).collect::<Vec<_>>(), start)?,
        "equal" => (1..30).map(|k| start + (end-start)/29.5*k as f64).collect(),
        "angle" => {
            let angle = |k: i32| (1.0 - 2.0*k as f64/15.0).acos().to_degrees();
            let targets: Vec<_> = (1..15).map(angle).chain([180.0])
                .chain((1..15).map(|k| 360.0 - angle(15-k))).collect();
            between(ep, &targets, start)?
        }
        _ => return Err("月亮日算法无效".into()),
    };
    let mut result = vec![start];
    result.extend(middle);
    result.push(end);
    Ok(Some(result))
}

pub(super) fn calculate(frame: &Frame, params: &Value, ep: &EphemerisSession) -> Result<Value, String> {
    let method = params["lunarMethod"].as_str().filter(|m|
        ["traditional", "tithi", "equal", "angle", "centered"].contains(m)).unwrap_or("traditional");
    let lon = chart_parameters::coordinate(params.get("lon").or_else(|| params.get("longitude")), 0.0, 180.0)?;
    let geo = [lon, frame.phi, 0.0];
    let mut prev = None;
    let mut times = if method == "centered" {
        centered(ep, frame.jd)?
    } else {
        let start = last(ep, 0.0, frame.jd)?;
        let end = next(ep, 0.0, start + 1.0)?;
        prev = Some(start);
        match bounds(ep, method, start, end, geo)? {
            Some(times) => times,
            None => return Ok(json!({"method":method,"rows":[],"note":"polar"})),
        }
    };
    if times.last().is_some_and(|end| *end <= frame.jd) {
        let start = *times.last().unwrap();
        prev = Some(start);
        times = if method == "centered" { centered(ep, frame.jd + 1e-6)? } else {
            let end = next(ep, 0.0, start + 1.0)?;
            bounds(ep, method, start, end, geo)?.unwrap_or(times)
        };
    }
    let rows: Vec<_> = times.windows(2).enumerate().map(|(i, pair)| {
        let mut row = json!({"day":i+1,"start":frame.date_of(pair[0]),"end":frame.date_of(pair[1]),
            "hours":(pair[1]-pair[0])*24.0,"current":pair[0]<=frame.jd&&frame.jd<pair[1]});
        if method == "centered" {
            row["phase"] = json!(if i == 0 { "朔" } else if i < 15 { "盈" } else if i == 15 { "望" } else { "亏" });
        }
        row
    }).collect();
    Ok(json!({"method":method,"rows":rows,"newMoon":prev.map(|jd| frame.date_of(jd))}))
}
