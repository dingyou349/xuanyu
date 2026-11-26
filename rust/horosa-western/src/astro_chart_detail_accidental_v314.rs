//! The reference's Lilly-style accidental dignity table and its classic variant.
use super::{dignity_at, distance, house_of, norm, sign, Frame, SEVEN};
use serde_json::{json, Value};

const MEAN_DAILY: [f64; 7] = [0.9845, 13.18, 0.985, 0.98, 0.6167, 0.0816, 0.0336];
const HOUSE_POINTS: [i32; 12] = [5, 3, 1, 4, 3, -2, 4, -2, 2, 5, 4, -5];
const BESIEGE_ORBS: [f64; 7] = [15.0, 12.0, 7.0, 8.0, 0.0, 9.0, 0.0];
const RETRO_ORBS: [f64; 7] = [0.0, 0.0, 7.0, 8.0, 7.0, 9.0, 9.0];
const ANGLES: [f64; 5] = [0.0, 60.0, 90.0, 120.0, 180.0];

fn partile(a: f64, b: f64, angle: usize) -> bool {
    let steps = sign(a).abs_diff(sign(b));
    steps.min(12 - steps) * 30 == angle
        && (norm(a) % 30.0).floor() == (norm(b) % 30.0).floor()
}

fn sun_points(gap: f64, classic: bool) -> i32 {
    if gap <= 17.0 / 60.0 { 5 }
    else if gap <= 8.5 { -5 }
    else if gap <= 17.0 { -4 }
    else if classic { 0 } else { 5 }
}

fn besieged(lons: &[f64; 7], index: usize) -> bool {
    let orb = BESIEGE_ORBS[index];
    if orb == 0.0 { return false; }
    let mars = norm(lons[4] - lons[index]);
    let saturn = norm(lons[6] - lons[index]);
    if (mars < 180.0) == (saturn < 180.0) { return false; }
    let forward = mars.min(saturn);
    let backward = 360.0 - mars.max(saturn);
    forward + backward < 180.0 && forward.min(backward) <= orb
}

fn direct_points(lons: &[f64; 7], speeds: &[f64; 7], index: usize, classic: bool) -> i32 {
    if !classic { return 4; }
    let approaching = |light: usize, angle: f64| {
        let signed = norm(lons[index] - lons[light] + 180.0) - 180.0;
        let rate = (speeds[index] - speeds[light]) * if signed >= 0.0 { 1.0 } else { -1.0 };
        (signed.abs() - angle) * rate < 0.0
    };
    for angle in ANGLES {
        if [0, 1].into_iter().any(|light| (distance(lons[index], lons[light]) - angle).abs() <= RETRO_ORBS[index]) {
            return if [0, 1].into_iter().any(|light| approaching(light, angle)) { 0 } else { 4 };
        }
    }
    4
}

pub(super) fn calculate(frame: &Frame, params: &Value, natal: &Value, ep: &horosa_ephe::EphemerisSession) -> Result<Value, String> {
    let day = natal["isDiurnal"].as_bool().ok_or("盘面细节缺少昼夜信息")?;
    let dignity = crate::astroextra_engine::DignitySet::new(params, day)?;
    let classic = params["variant"] == "classic";
    let node = if classic { frame.point("North Node").lon } else {
        natal["chart"]["objects"].as_array().and_then(|objects| objects.iter().find(|p| p["id"] == "North Node"))
            .and_then(|p| p["lon"].as_f64()).ok_or("盘面细节缺少北交点")?
    };
    let lons = SEVEN.map(|name| frame.point(name).lon);
    let speeds = SEVEN.map(|name| frame.point(name).speed);
    let hsys = horosa_ephe::chart_parameters::house_system(params.get("hsys"));
    let ahead = if hsys == 0 || hsys == 24 { 0.0 } else { 5.0 };
    let stars: Vec<_> = [("Regulus", 6), ("Spica", 5), ("Algol", -5)].into_iter()
        .map(|(name, score)| ep.fixed_star2(frame.jd, name, horosa_ephe::SWIEPH)
            .map(|position| (name, score, position[0]))
            .map_err(|err| format!("盘面细节恒星 {name} 计算失败: {err}")))
        .collect::<Result<_, _>>()?;
    let partiles = [(4,90,-3),(6,90,-3),(4,180,-4),(6,180,-4),
        (5,0,5),(3,0,5),(5,60,3),(3,60,3),(5,120,4),(3,120,4)];
    let mut rows = Vec::with_capacity(7);
    let mut winner = (i32::MIN, SEVEN[0]);
    for (i, name) in SEVEN.iter().enumerate() {
        let lon = lons[i];
        let house = HOUSE_POINTS[house_of(norm(lon + ahead), &frame.cusps) - 1];
        let speed = if speeds[i].abs() >= MEAN_DAILY[i] { 2 } else { -2 };
        let retro = if i < 2 { 0 } else if speeds[i] < 0.0 { -5 }
            else { direct_points(&lons, &speeds, i, classic) };
        let east = norm(lon - lons[0]) > 180.0;
        let orient = if i < 2 { 0 } else if i == 2 || i == 3 {
            if east { if classic { 0 } else { -2 } } else { 2 }
        } else if east { 2 } else { -2 };
        let sun = if i == 0 { 0 } else { sun_points(distance(lon, lons[0]), classic) };
        let besieged = if besieged(&lons, i) { -5 } else { 0 };
        let mut partile_score: i32 = partiles.into_iter()
            .filter(|(other, angle, _)| *other != i && partile(lon, lons[*other], *angle))
            .map(|(_, _, score)| score).sum();
        if !classic {
            for other in [4, 6] {
                if other != i && partile(lon, lons[other], 0) { partile_score -= 5; }
            }
        }
        if partile(lon, norm(node + 180.0), 0) { partile_score -= 4; }
        if partile(lon, node, 0) { partile_score += 4; }
        let star_score: i32 = stars.iter().filter(|(star, _, at)|
            if *star == "Algol" { distance(lon, *at) <= 5.0 } else { partile(lon, *at, 0) })
            .map(|(_, score, _)| *score).sum();
        let moonlight = if i == 1 { if norm(lon - lons[0]) < 180.0 { 2 } else { -2 } } else { 0 };
        let info = dignity_at(&dignity, params, lon);
        let trip = ["dayTrip", "nightTrip", "partTrip"].iter().any(|key| info[*key] == *name);
        let hits = [info["ruler"] == *name, info["exalt"] == *name, trip,
            info["term"] == *name, info["face"] == *name];
        let exile = info["exile"] == *name;
        let fall = info["fall"] == *name;
        let peregrine = !hits.iter().any(|hit| *hit) && !exile && !fall;
        let essential = hits.into_iter().filter(|hit| *hit).count() as i32
            - exile as i32 - fall as i32 - peregrine as i32;
        let sum = house + speed + retro + orient + sun + besieged + partile_score + star_score + moonlight + essential;
        if sum > winner.0 { winner = (sum, *name); }
        rows.push(json!({"planet":name,"house":house,"speed":speed,"retro":retro,"orient":orient,
            "sun":sun,"besieged":besieged,"partile":partile_score,"stars":star_score,
            "moonlight":moonlight,"peregrine":peregrine,"essential":essential,"sum":sum}));
    }
    Ok(json!({"rows":rows,"geniture":winner.1}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sun_and_partile_boundaries_match_reference() {
        let fixture: Value = serde_json::from_str(include_str!("../test-data/chart-details-v314.json")).unwrap();
        for case in fixture["sunScoreFixtures"].as_array().unwrap() {
            assert_eq!(sun_points(case["gap"].as_f64().unwrap(), case["classic"].as_bool().unwrap()), case["expected"].as_i64().unwrap() as i32, "{case}");
        }
        for case in fixture["partileFixtures"].as_array().unwrap() {
            assert_eq!(partile(case["a"].as_f64().unwrap(), case["b"].as_f64().unwrap(), case["angle"].as_u64().unwrap() as usize), case["expected"].as_bool().unwrap(), "{case}");
        }
    }
}
