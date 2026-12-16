//! Generalized planetary-hour positions and aspects from the 3.14 reference.
use super::Frame;
use xuanyu_ephe::{EphemerisSession, EQUATORIAL, SWIEPH};
use serde_json::{json, Value};

const BODIES: [(&str, i32); 10] = [("Sun", 0), ("Moon", 1), ("Mercury", 2),
    ("Venus", 3), ("Mars", 4), ("Jupiter", 5), ("Saturn", 6),
    ("Uranus", 7), ("Neptune", 8), ("Pluto", 9)];

fn wrap(value: f64) -> f64 { (value + 180.0).rem_euclid(360.0) - 180.0 }
fn clamped_asin(value: f64) -> f64 { value.clamp(-1.0, 1.0).asin().to_degrees() }
fn day_arc(lat: f64, dec: f64) -> f64 {
    90.0 + clamped_asin(lat.to_radians().tan() * dec.to_radians().tan())
}

fn improved(angle: f64, dec: f64, lat: f64) -> f64 {
    let day = day_arc(lat, dec);
    if angle.abs() < day {
        if day > 0.0 { (6.0 + 6.0 * angle / day).rem_euclid(24.0) } else { 6.0 }
    } else {
        let night = 180.0 - day;
        if night > 0.0 { (18.0 + 6.0 * wrap(angle - 180.0) / night).rem_euclid(24.0) } else { 18.0 }
    }
}

fn classic_root(reduced: f64, tan_reduced: f64, lat: f64) -> f64 {
    let phi = lat.to_radians();
    let residual = |value: f64| value - reduced + clamped_asin(tan_reduced * (phi * value / 90.0).tan());
    let arc = 90.0 + clamped_asin(tan_reduced * phi.tan());
    let guess = if arc > 0.0 { reduced * 90.0 / arc } else { 0.0 };
    let mut best: Option<f64> = None;
    let mut previous = residual(-90.0);
    for index in 1..=720 {
        let low = -90.0 + (index - 1) as f64 * 0.25;
        let high = -90.0 + index as f64 * 0.25;
        let current = residual(high);
        if previous * current <= 0.0 {
            let (mut left, mut right) = (low, high);
            for _ in 0..50 {
                let middle = (left + right) / 2.0;
                if residual(left) * residual(middle) <= 0.0 { right = middle; } else { left = middle; }
            }
            let root = (left + right) / 2.0;
            if best.is_none_or(|prior| (root - guess).abs() < (prior - guess).abs()) { best = Some(root); }
        }
        previous = current;
    }
    best.unwrap_or(guess)
}

fn classic(angle: f64, dec: f64, lat: f64) -> f64 {
    let tan_dec = dec.to_radians().tan();
    let (base, reduced, tangent) = if angle.abs() < day_arc(lat, dec) {
        (6.0, angle, tan_dec)
    } else { (18.0, wrap(angle - 180.0), -tan_dec) };
    (base + classic_root(reduced, tangent, lat) / 15.0).rem_euclid(24.0)
}

fn aspect(gap: f64) -> Option<(i32, f64)> {
    [(0.0_f64, 0), (4.0, 60), (6.0, 90), (8.0, 120), (12.0, 180)]
        .into_iter().find_map(|(hours, degrees)| {
            let orb = (gap - hours).abs();
            (orb < 1.0).then_some((degrees, orb))
        })
}

pub(super) fn calculate(frame: &Frame, params: &Value, ep: &EphemerisSession) -> Result<Value, String> {
    let is_classic = params["variant"] == "classic";
    let variant = if is_classic { "classic" } else { "improved" };
    let node = if is_classic || params["westNodeType"] == "true" { 11 } else { 10 };
    let mut bodies = Vec::with_capacity(11);
    let mut positions = Vec::with_capacity(11);
    for (name, body) in BODIES.into_iter().chain([("North Node", node)]) {
        let eq = ep.planet(frame.jd, body, SWIEPH | EQUATORIAL)?;
        let angle = wrap(frame.armc - eq[0]);
        let hour = if is_classic { classic(angle, eq[1], frame.phi) } else { improved(angle, eq[1], frame.phi) };
        bodies.push(json!({"id": name, "hourAngle": angle, "dec": eq[1], "hour": hour}));
        positions.push((name, hour));
    }
    let mut pairs = Vec::with_capacity(55);
    for (index, (a, first)) in positions.iter().enumerate() {
        for (b, second) in positions.iter().skip(index + 1) {
            let gap = ((first - second + 12.0).rem_euclid(24.0) - 12.0).abs();
            let hit = aspect(gap);
            pairs.push(json!({"a": a, "b": b, "gap": gap, "aspect": hit.map(|x| x.0), "orb": hit.map(|x| x.1)}));
        }
    }
    Ok(json!({"variant": variant, "bodies": bodies, "pairs": pairs}))
}

#[cfg(test)]
mod tests {
    use super::{aspect, classic, improved};
    use serde_json::Value;

    #[test]
    fn hour_and_aspect_boundaries_match_reference() {
        let fixture: Value = serde_json::from_str(include_str!("../test-data/chart-details-v314.json")).unwrap();
        for sample in fixture["hourFixtures"].as_array().unwrap() {
            let angle = sample["angle"].as_f64().unwrap();
            let dec = sample["dec"].as_f64().unwrap();
            let lat = sample["lat"].as_f64().unwrap();
            let got = if sample["variant"] == "classic" { classic(angle, dec, lat) } else { improved(angle, dec, lat) };
            let want = sample["expected"].as_f64().unwrap();
            assert!((got - want).abs() < 0.000_000_01, "{sample}: {got} vs {want}");
        }
        for sample in fixture["hourAspectFixtures"].as_array().unwrap() {
            let got = aspect(sample["gap"].as_f64().unwrap());
            let want = &sample["expected"];
            match got {
                None => assert!(want.is_null(), "{sample}"),
                Some((kind, orb)) => {
                    assert_eq!(kind as i64, want[0].as_i64().unwrap(), "{sample}");
                    assert!((orb - want[1].as_f64().unwrap()).abs() < 0.000_000_01, "{sample}");
                }
            }
        }
    }
}
