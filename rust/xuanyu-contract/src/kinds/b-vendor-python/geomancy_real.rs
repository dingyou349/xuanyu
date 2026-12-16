//! Optional real ascendant and planetary houses for geomancy. The remaining
//! chart is independent of ephemeris and must not consume another random value.
use crate::Validated;
use xuanyu_ephe::{civil_calendar, chart_parameters, EphemerisSession, SPEED};
use serde_json::{json, Map, Value};

#[derive(Clone)]
pub(super) struct RealChart {
    pub asc: f64,
    pub mc: f64,
    pub cusps: [f64; 12],
    pub quadrant: bool,
}

pub(super) fn round4(x: f64) -> f64 { (x * 10_000.0).round_ties_even() / 10_000.0 }
use xuanyu_core::shared_primitives::norm360 as norm;

// ModuleArguments maps decimal coordinates to signed degree-minute strings;
// the reference parses those strings, so calculate from the same precision.
fn rounded_coordinate(value: f64) -> f64 { value.signum() * (value.abs() * 60.0).round() / 60.0 }

fn moment_and_place(v: &Validated) -> Option<(f64, f64, f64)> {
    let p = &v.params;
    let (year, month, day) = civil_calendar::parse_date(p.get("date")?.as_str()?, 1).ok()?;
    let (hour, minute, second) = crate::split_hms(p.get("time")?.as_str()?)?;
    let zone = chart_parameters::zone(p.get("zone")).ok()?.0;
    let lat = rounded_coordinate(p.get("latitude")?.as_f64()?);
    let lon = rounded_coordinate(p.get("longitude")?.as_f64()?);
    if !lat.is_finite() || !lon.is_finite() || lat.abs() > 90.0 || lon.abs() > 180.0 { return None; }
    let hours = hour as f64 + minute as f64 / 60.0 + second as f64 / 3600.0 - zone;
    let jd = civil_calendar::julday(year, month, day, hours);
    jd.is_finite().then_some((jd, lat, lon))
}

/// Python's real_erection uses Regiomontanus for the true angles even in
/// whole-sign mode. A failed house calculation is not silently changed to
/// Porphyry; the caller reports the same figure-based fallback as the source.
pub(super) fn calculate(v: &Validated, quadrant: bool, include_bodies: bool) -> (Option<RealChart>, Option<Value>) {
    let Some((jd, lat, lon)) = moment_and_place(v) else { return (None, None); };
    let Ok(ephe) = EphemerisSession::new(None) else { return (None, None); };
    let Ok(houses) = ephe.houses(jd, lat, lon, b'R', 0) else { return (None, None); };
    if houses.fallback.is_some() || !houses.angles[0].is_finite() || !houses.angles[1].is_finite()
        || houses.cusps.iter().any(|x| !x.is_finite()) { return (None, None); }
    let asc = norm(houses.angles[0]);
    // The shared house wrapper converts polar MC to the upper meridian for
    // western charts, whereas geomancy's Python real_erection reads the raw
    // Swiss Regiomontanus ascmc[1]. For R, Swiss' tenth cusp is exactly that
    // raw MC, including its polar 180-degree switch. Capture it before the
    // optional whole-sign rewrite; the wrapper preserves the raw cusps.
    let mc = norm(houses.cusps[9]);
    let mut cusps = houses.cusps.map(norm);
    if !quadrant {
        let base = (asc / 30.0).floor() * 30.0;
        for (index, cusp) in cusps.iter_mut().enumerate() { *cusp = norm(base + 30.0 * index as f64); }
    }
    let chart = RealChart { asc, mc, cusps, quadrant };
    let bodies = if include_bodies { place_bodies(&ephe, jd, &chart.cusps) } else { None };
    (Some(chart), bodies)
}

fn house_of(lon: f64, cusps: &[f64; 12]) -> u32 {
    for h in 0..12 {
        let mut span = norm(cusps[(h + 1) % 12] - cusps[h]);
        if span == 0.0 { span = 30.0; }
        if norm(lon - cusps[h]) < span { return h as u32 + 1; }
    }
    1
}

fn place_bodies(ephe: &EphemerisSession, jd: f64, cusps: &[f64; 12]) -> Option<Value> {
    // The reference calls calc_ut with its default Swiss-or-Moshier policy.
    // Omitting SWIEPH from the requested flags permits the same Swiss fallback
    // while still asking for the source's default SPEED calculation.
    let mut result = Map::new();
    let mut node = None;
    for (name, id) in [("Sun", 0), ("Moon", 1), ("Venus", 3), ("Mercury", 2),
        ("Saturn", 6), ("Jupiter", 5), ("Mars", 4), ("NorthNode", 11)] {
        let longitude = norm(ephe.planet(jd, id, SPEED).ok()?[0]);
        if name == "NorthNode" { node = Some(longitude); }
        result.insert(name.into(), json!(house_of(longitude, cusps)));
    }
    result.insert("SouthNode".into(), json!(house_of(norm(node? + 180.0), cusps)));
    Some(Value::Object(result))
}

impl RealChart {
    pub(super) fn response(&self) -> Value {
        json!({"asc_lon":self.asc,"mc_lon":self.mc,
            "cusps":self.cusps.map(round4),
            "quadrant_system":if self.quadrant { Some("regiomontanus") } else { None }})
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn house_intervals_are_half_open_and_wrap_at_zero() {
        let cusps = [350., 20., 50., 80., 110., 140., 170., 200., 230., 260., 290., 320.];
        assert_eq!(house_of(350., &cusps), 1);
        assert_eq!(house_of(0., &cusps), 1);
        assert_eq!(house_of(19.999, &cusps), 1);
        assert_eq!(house_of(20., &cusps), 2);
        assert_eq!(house_of(349.999, &cusps), 12);
    }
}
