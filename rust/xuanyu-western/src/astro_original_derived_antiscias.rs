//! Original PerChart.getAntiscia() for transformed chart data.
use serde_json::{json, Value};
use std::collections::HashSet;

const ANGLES: [&str; 4] = ["Asc", "MC", "Desc", "IC"];
const MIDDLE: [&str; 3] = ["MoonSun", "SaturnMars", "JupiterVenus"];

pub fn calculate(objects: &[Value], params: &Value) -> Value {
    let orb = params.get("antisciaOrb").and_then(|value| match value {
        Value::Bool(flag) => Some(if *flag { 1.0 } else { 0.0 }),
        Value::String(text) => text.trim().parse().ok(),
        _ => value.as_f64(),
    }).unwrap_or(1.0);
    let mut roster = params.get("objlists").and_then(Value::as_array)
        .map(|items| items.iter().filter_map(Value::as_str).collect::<Vec<_>>())
        .unwrap_or_else(|| crate::western_objects::DEFAULT_OBJECTS.to_vec());
    for id in ["Moon", "Sun"] {
        if !roster.contains(&id) {
            roster.push(id);
        }
    }
    if ["Saturn", "Mars", "Jupiter", "Venus"].iter().all(|id| roster.contains(id)) {
        roster.extend(MIDDLE);
    }

    let longitude = |id: &str| objects.iter().find(|point| point["id"] == id)
        .and_then(|point| point["lon"].as_f64());
    let planets: Vec<_> = roster.into_iter().filter_map(|id| Some((id, longitude(id)?))).collect();
    let angles = ANGLES.into_iter().filter_map(|id| Some((id, longitude(id)?))).collect::<Vec<_>>();
    let targets = planets.iter().chain(&angles);
    let contacts = |mirror: fn(f64) -> f64| {
        let mut rows = Vec::new();
        let mut seen = HashSet::new();
        for &(id, lon) in &planets {
            let reflected = mirror(lon).rem_euclid(360.0);
            for &(target, target_lon) in targets.clone() {
                if target == id {
                    continue;
                }
                let delta = (target_lon - reflected).abs().rem_euclid(360.0);
                let distance = delta.min(360.0 - delta);
                // Only deduplicate the individual symmetric pair. A planet can
                // contact several other planets and angles in the same table.
                if distance <= orb && seen.insert((id.min(target), id.max(target))) {
                    rows.push(json!([id, target, distance]));
                }
            }
        }
        rows
    };
    json!({
        "antiscia": contacts(|lon| 360.0 - lon + 180.0),
        "cantiscia": contacts(|lon| 360.0 - lon),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn contacts_cross_sign_boundaries_and_keep_each_symmetric_pair_once() {
        let objects = json!([
            {"id": "Sun", "lon": 151.0},
            {"id": "Moon", "lon": 30.0},
            {"id": "Mercury", "lon": 29.5},
            {"id": "Asc", "lon": 29.5},
            {"id": "Desc", "lon": 209.5}
        ]);
        let params = json!({"objlists": ["Sun", "Moon", "Mercury"], "antisciaOrb": "1"});
        assert_eq!(calculate(objects.as_array().unwrap(), &params), json!({
            "antiscia": [["Sun", "Moon", 1.0], ["Sun", "Mercury", 0.5], ["Sun", "Asc", 0.5]],
            "cantiscia": [["Sun", "Desc", 0.5]],
        }));
    }
}
