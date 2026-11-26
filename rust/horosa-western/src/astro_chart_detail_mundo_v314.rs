//! Spatial positions and aspects for all twelve 3.14 mundane systems.
use super::{distance, house_of, norm, Frame};
use horosa_ephe::stable_order::sort_number_then;
use horosa_ephe::EphemerisSession;
use serde_json::{json, Value};
use std::cmp::Ordering;

const POINTS: [&str; 15] = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Uranus", "Neptune", "Pluto", "North Node", "South Node", "Asc", "MC", "Pars Fortuna"];
const RADII: [f64; 15] = [7.5, 6.0, 3.5, 4.0, 3.5, 4.5, 4.5, 2.0, 2.0, 2.0, 2.5, 2.5, 2.5, 2.5, 2.5];
const SYSTEMS: [(&str, u8); 11] = [("placidus", b'P'), ("koch", b'K'), ("porphyry", b'O'),
    ("regiomontanus", b'R'), ("campanus", b'C'), ("alcabitius", b'B'), ("meridian", b'X'),
    ("horizontal", b'H'), ("topocentric", b'T'), ("morinus", b'M'), ("krusinski", b'U')];

pub(super) fn calculate(frame: &Frame, params: &Value, points: &Value, ep: &EphemerisSession) -> Result<Value, String> {
    let requested = params["mundoSystem"].as_str().unwrap_or("proportional");
    let code = SYSTEMS.iter().find(|(name, _)| *name == requested).map(|(_, code)| *code);
    let system = if requested == "proportional" || code.is_some() { requested } else { "proportional" };
    let points = points.as_array().ok_or("盘面细节缺少星点")?;
    let mut positions = Vec::with_capacity(POINTS.len());
    let mut rows = Vec::new();
    let mut missing = Vec::new();
    for (index, name) in POINTS.iter().enumerate() {
        let lon = points.iter().find(|row| row["point"] == *name).and_then(|row| row["lon"].as_f64())
            .ok_or_else(|| format!("盘面细节缺少星点 {name}"))?;
        let lat = if index < 10 { frame.point(name).lat } else { 0.0 };
        let pos = if system == "proportional" {
            if *name == "Asc" { Some(0.0) }
            else if *name == "MC" { Some(270.0) }
            else {
                let house = house_of(lon, &frame.cusps) - 1;
                let width = norm(frame.cusps[(house + 1) % 12] - frame.cusps[house]);
                Some(30.0 * (house as f64 + norm(lon - frame.cusps[house]) / if width == 0.0 { 30.0 } else { width }))
            }
        } else {
            let place = |latitude| ep.house_position(frame.armc, frame.phi, frame.eps_true, lon, latitude, code.unwrap())
                .ok().filter(|hp| *hp >= 1.0);
            place(lat).or_else(|| if lat != 0.0 { place(0.0) } else { None }).map(|hp| (hp - 1.0) * 30.0)
        };
        if let Some(pos) = pos {
            rows.push(json!({"point":name,"position":pos,"house":(pos / 30.0).floor() as usize % 12 + 1,"inHouse":pos.rem_euclid(30.0)}));
        } else { missing.push(*name); }
        positions.push(pos);
    }
    let mut aspects: Vec<(f64, Value)> = Vec::new();
    for i in 0..POINTS.len() {
        for j in (i + 1)..POINTS.len() {
            if (i == 10 && j == 11) || (i == 12 && j == 13) { continue; }
            let (Some(a), Some(b)) = (positions[i], positions[j]) else { continue };
            let separation = distance(a, b);
            for angle in [0.0_f64, 60.0, 90.0, 120.0, 180.0] {
                let orb = (separation - angle).abs();
                if orb <= RADII[i] + RADII[j] {
                    aspects.push((orb, json!({"a":POINTS[i],"b":POINTS[j],"distance":separation,"aspect":angle as i32,"orb":orb})));
                    break;
                }
            }
        }
    }
    let aspects = sort_number_then(aspects, |row| row.0, |_, _| Ordering::Equal);
    Ok(json!({"system":system,"positions":rows,"aspects":aspects.into_iter().map(|(_, row)| row).collect::<Vec<_>>(),"missing":missing}))
}
