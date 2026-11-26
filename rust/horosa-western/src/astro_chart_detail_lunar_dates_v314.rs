//! Lunar dates used by the 3.14 chart-detail tables.
use super::Frame;
use horosa_ephe::{EphemerisSession, SPEED, SWIEPH};
use serde_json::{json, Value};

fn moon_lon(ep: &EphemerisSession, jd: f64) -> Result<f64, String> {
    Ok(ep.planet(jd, 1, SWIEPH | SPEED)?[0])
}

fn elongation(ep: &EphemerisSession, jd: f64) -> Result<f64, String> {
    Ok((moon_lon(ep, jd)? - ep.planet(jd, 0, SWIEPH | SPEED)?[0]).rem_euclid(360.0))
}

fn refine<F>(position: F, target: f64, mut jd: f64, rate: f64) -> Result<f64, String>
where F: Fn(f64) -> Result<f64, String> {
    for _ in 0..30 {
        let diff = (position(jd)? - target + 540.0).rem_euclid(360.0) - 180.0;
        if diff.abs() < 1e-7 {
            return Ok(jd);
        }
        jd -= diff / rate;
    }
    Err("月亮日期计算未能收敛".into())
}

pub(super) fn crisis(frame: &Frame, ep: &EphemerisSession) -> Result<Value, String> {
    let moon = moon_lon(ep, frame.jd)?;
    let mut rows = Vec::with_capacity(8);
    for step in 1..=8 {
        let arc = 45 * step;
        let target = (moon + arc as f64).rem_euclid(360.0);
        let jd = refine(|jd| moon_lon(ep, jd), target, frame.jd + arc as f64 / 13.176, 13.176)?;
        rows.push(json!({"step":step,"arc":arc,"jd":jd,"moonLon":target,
            "critical":step % 2 == 0,"days":jd - frame.jd,"datetime":frame.date_of(jd)}));
    }
    Ok(json!({"moon":moon,"rows":rows}))
}

pub(super) fn fertility(frame: &Frame, ep: &EphemerisSession) -> Result<Value, String> {
    const SYNODIC: f64 = 29.530588853;
    let target = elongation(ep, frame.jd)?;
    let from = frame.target_jd;
    let first = from + (target - elongation(ep, from)?).rem_euclid(360.0) / 12.19;
    let mut jd = refine(|jd| elongation(ep, jd), target, first, 12.19)?;
    if jd < from {
        jd = refine(|jd| elongation(ep, jd), target, jd + SYNODIC, 12.19)?;
    }
    let mut rows = Vec::new();
    while jd < from + 365.0 {
        let moon = moon_lon(ep, jd)?;
        let sign = (moon / 30.0).floor() as usize;
        rows.push(json!({"jd":jd,"moonLon":moon,"moonSign":sign,"male":sign % 2 == 0,
            "datetime":frame.date_of(jd)}));
        // A year cannot contain more than 14 synodic returns; stop on numerical failure.
        if rows.len() > 14 { return Err("日月角距回归次数异常".into()); }
        let next = refine(|jd| elongation(ep, jd), target, jd + SYNODIC, 12.19)?;
        if next <= jd { return Err("日月角距回归未递增".into()); }
        jd = next;
    }
    Ok(json!({"elongation":target,"rows":rows}))
}
