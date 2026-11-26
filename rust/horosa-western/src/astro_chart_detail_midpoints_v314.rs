//! The reference's thirteen-point midpoint table in six coordinate systems.
use super::{house_of, norm, Frame};
use horosa_ephe::{chart_parameters, EphemerisSession};
use serde_json::{json, Value};

const POINTS: [&str; 13] = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Uranus", "Neptune", "Pluto", "North Node", "Asc", "MC"];

fn midpoint(x: f64, y: f64, coord: &str) -> (f64, f64) {
    if matches!(coord, "ecliptic" | "mundane" | "ra" | "azimuth") {
        // The reference chooses -180 degrees for an exact opposition.
        let delta = norm(y - x + 180.0) - 180.0;
        let sum = if matches!(coord, "ecliptic" | "mundane") { norm(x + y) } else { x + y };
        (norm(x + delta / 2.0), sum)
    } else {
        ((x + y) / 2.0, x + y)
    }
}

pub(super) fn calculate(frame: &Frame, params: &Value, points: &Value, ep: &EphemerisSession) -> Result<Value, String> {
    let requested = params["midpointCoord"].as_str().unwrap_or("ecliptic");
    let coord = if ["ecliptic", "mundane", "ra", "azimuth", "declination", "latitude"].contains(&requested) {
        requested
    } else { "ecliptic" };
    let geolon = if coord == "azimuth" {
        chart_parameters::coordinate(params.get("lon").or_else(|| params.get("longitude")), 0.0, 180.0)?
    } else { 0.0 };
    let points = points.as_array().ok_or("盘面细节缺少星点")?;
    let mut values = Vec::with_capacity(POINTS.len());
    for name in POINTS {
        let lon = points.iter().find(|p| p["point"] == name).and_then(|p| p["lon"].as_f64())
            .ok_or_else(|| format!("盘面细节缺少星点 {name}"))?;
        let lat = if POINTS[..10].contains(&name) { frame.point(name).lat } else { 0.0 };
        let value = match coord {
            "ecliptic" => lon,
            "mundane" => match name {
                "Asc" => 0.0,
                "MC" => 270.0,
                _ => {
                    let i = house_of(lon, &frame.cusps) - 1;
                    let width = norm(frame.cusps[(i + 1) % 12] - frame.cusps[i]);
                    30.0 * (i as f64 + norm(lon - frame.cusps[i]) / if width == 0.0 { 30.0 } else { width })
                }
            },
            "ra" | "declination" => {
                let equatorial = ep.transform_coordinates(lon, lat, -frame.eps_true);
                if coord == "ra" { equatorial[0] } else { equatorial[1] }
            },
            "azimuth" => norm(ep.horizontal(frame.jd, geolon, frame.phi, 0.0, lon, lat)[0] + 180.0),
            _ => lat,
        };
        values.push(value);
    }
    let mut rows = Vec::with_capacity(78);
    for i in 0..POINTS.len() {
        for j in (i + 1)..POINTS.len() {
            let (mid, sum) = midpoint(values[i], values[j], coord);
            let mut row = json!({"a":POINTS[i], "b":POINTS[j], "midpoint":mid, "sum":sum});
            if coord == "mundane" { row["house"] = json!((mid / 30.0).floor() as usize + 1); }
            rows.push(row);
        }
    }
    Ok(json!({"coord":coord,"rows":rows}))
}

#[cfg(test)]
mod tests {
    use super::midpoint;
    #[test]
    fn short_arc_and_opposition_follow_reference() {
        assert_eq!(midpoint(350.0, 10.0, "ecliptic"), (0.0, 0.0));
        assert_eq!(midpoint(0.0, 180.0, "ecliptic"), (270.0, 180.0));
        assert_eq!(midpoint(350.0, 10.0, "ra"), (0.0, 360.0));
        assert_eq!(midpoint(-12.0, 4.0, "latitude"), (-4.0, -8.0));
    }
}
