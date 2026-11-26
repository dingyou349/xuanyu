//! Physical observations for the ten planets in the 3.14 detail table.
use super::Frame;
use horosa_ephe::{chart_parameters, EphemerisSession, EQUATORIAL, SPEED, SWIEPH};
use serde_json::{json, Value};

const PLANETS: [(&str, i32); 10] = [
    ("Sun", 0), ("Moon", 1), ("Mercury", 2), ("Venus", 3), ("Mars", 4),
    ("Jupiter", 5), ("Saturn", 6), ("Uranus", 7), ("Neptune", 8), ("Pluto", 9),
];
const MAX: [f64; 8] = [2.23, 1.266, 0.794, 0.244, 0.134, 0.067, 0.040, 0.041];
const MEAN: [f64; 8] = [1.40, 1.22, 0.72, 0.137, 0.084, 0.044, 0.0286, 0.0284];

pub(super) fn calculate(frame: &Frame, params: &Value, ep: &EphemerisSession) -> Result<Value, String> {
    let longitude = chart_parameters::coordinate(params.get("lon").or_else(|| params.get("longitude")), 0.0, 180.0)?;
    let mut rows = Vec::with_capacity(PLANETS.len());
    for (index, (name, body)) in PLANETS.iter().enumerate() {
        let pos = ep.planet(frame.jd, *body, SWIEPH | SPEED)?;
        let eq = ep.planet(frame.jd, *body, SWIEPH | EQUATORIAL)?;
        // The reference returns zeros for a Swiss phenomenon failure.
        let ph = ep.phase_phenomena(frame.jd, *body).unwrap_or([0.0; 5]);
        let horizontal = ep.horizontal_qizheng_election(frame.jd, longitude, frame.phi, 0.0, pos[0], pos[1]);
        let before = ep.planet(frame.jd - 0.5, *body, SWIEPH | SPEED)?[3].abs();
        let after = ep.planet(frame.jd + 0.5, *body, SWIEPH | SPEED)?[3].abs();
        let speed = pos[3];
        let (ratio, mean) = match index {
            0 => { let n = (speed.abs() - 0.946) / (1.025 - 0.946); (n, n) },
            1 => { let n = (speed.abs() - 11.75) / (15.41 - 11.75); (n, n) },
            _ => (speed.abs() / MAX[index - 2], speed.abs() / MEAN[index - 2]),
        };
        rows.push(json!({"planet":name,"lon":pos[0],"lat":pos[1],"speed":speed,
            "accelerating":after > before,"speedPct":ratio * 100.0,"speedMeanPct":mean * 100.0,
            "ra":eq[0],"decl":eq[1],"phaseAngle":ph[0],"phase":ph[1],"elongation":ph[2],
            "diameter":ph[3],"magnitude":ph[4],"azimuth":(horizontal[0] + 180.0).rem_euclid(360.0),
            "altitude":horizontal[1],"apparentAltitude":horizontal[2]}));
    }
    Ok(json!(rows))
}
