//! Reference 3.14 temperament votes and weighted heat/moisture scores.
use super::{distance, lord, norm, sign, SEVEN};
use serde_json::{json, Value};

type Quality = (i32, i32);
const ELEMENTS: [Quality; 4] = [(1, -1), (-1, -1), (1, 1), (-1, 1)];
const PHASES: [Quality; 4] = [(1, 1), (1, -1), (-1, -1), (-1, 1)];
const ANGLES: [f64; 5] = [0.0, 60.0, 90.0, 120.0, 180.0];

fn element(lon: f64) -> Quality { ELEMENTS[sign(lon) % 4] }
fn aspected(a: f64, b: f64) -> bool {
    let gap = distance(a, b);
    ANGLES.iter().any(|angle| (gap - angle).abs() <= 4.5)
}

pub(super) fn calculate(asc: f64, cusps: &[f64; 12], lons: &[f64; 7], geniture: &str, classic: bool) -> Result<Value, String> {
    let geniture = SEVEN.iter().position(|name| *name == geniture).ok_or("盘面细节命主星无效")?;
    let asc_lord = SEVEN.iter().position(|name| *name == lord(asc)).ok_or("盘面细节上升主无效")?;
    let moon = PHASES[(norm(lons[1] - lons[0]) / 90.0).floor() as usize];
    let season = PHASES[(norm(lons[0]) / 90.0).floor() as usize];
    let own = |i: usize| -> Quality {
        match i {
            0 => season,
            1 => moon,
            _ => {
                let oriental = norm(lons[i] - lons[0]) > 180.0;
                match (i, oriental) {
                    (2, true) => (1, 0), (2, false) => (0, -1),
                    (3, true) | (5, true) => (1, 1),
                    (3, false) | (5, false) => (0, 1),
                    (4, true) => (1, -1), (4, false) => (0, -1),
                    (6, true) => (-1, 1), (6, false) => (0, -1),
                    _ => unreachable!(),
                }
            }
        }
    };
    let vote = |i: usize| -> Quality {
        let (heat, moisture) = own(i);
        let (sign_heat, sign_moisture) = element(lons[i]);
        (if heat == 0 { sign_heat } else { heat }, if moisture == 0 { sign_moisture } else { moisture })
    };
    let vector = |i: usize| -> Quality {
        let a = own(i); let b = element(lons[i]);
        (a.0 + b.0, a.1 + b.1)
    };
    let votes = [element(asc), moon, season, vote(asc_lord), vote(geniture)];
    let warm_votes = votes.iter().filter(|v| v.0 > 0).count();
    let wet_votes = votes.iter().filter(|v| v.1 > 0).count();
    let cold_votes = 5 - warm_votes;
    let dry_votes = 5 - wet_votes;
    let kind = if warm_votes > cold_votes {
        if if classic { warm_votes >= dry_votes } else { wet_votes > dry_votes } { 1 } else { 2 }
    } else if if classic { wet_votes >= cold_votes } else { wet_votes > dry_votes } { 3 } else { 4 };

    let (mut warm, mut moist) = element(asc);
    for subject in [asc_lord, geniture, 0, 1] {
        let (x, y) = vector(subject); warm += x; moist += y;
        for other in 0..7 {
            if other != subject && aspected(lons[subject], lons[other]) {
                let (x, y) = vector(other); warm += x; moist += y;
            }
        }
    }
    for i in 0..7 {
        let lon = lons[i];
        let mut weight = i32::from(aspected(lon, asc));
        if [2, 4, 6, 8, 9, 10].iter().any(|index| distance(lon, cusps[*index]) <= 4.5) { weight = 5; }
        if distance(lon + asc, 180.0) <= 1.5 { weight += 5; }
        let ahead = norm(lon - asc);
        if ahead > 0.0 && ahead <= 5.5 && sign(lon) == sign(asc) { weight += 1; }
        let (x, y) = vector(i); warm += weight * x; moist += weight * y;
    }
    let name = ["多血", "胆汁", "粘液", "忧郁"][kind - 1];
    let votes: Vec<_> = votes.into_iter().map(|(heat, moisture)| [heat, moisture]).collect();
    Ok(json!({"type":kind,"name":name,"votes":votes,"warm":warm,"moist":moist}))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn temperament_boundaries_match_reference() {
        let fixture: Value = serde_json::from_str(include_str!("../test-data/chart-details-v314.json")).unwrap();
        for case in fixture["temperamentFixtures"].as_array().unwrap() {
            let mut cusps = [0.0; 12];
            for (i, value) in case["cusps"].as_array().unwrap().iter().enumerate() { cusps[i] = value.as_f64().unwrap(); }
            let lons = SEVEN.map(|name| case["lons"][name].as_f64().unwrap());
            let actual = calculate(case["asc"].as_f64().unwrap(), &cusps, &lons,
                case["geniture"].as_str().unwrap(), case["classic"].as_bool().unwrap()).unwrap();
            assert_eq!(actual, case["expected"], "input: {case}");
        }
        assert!(calculate(0.0, &[0.0; 12], &[0.0; 7], "Asc", false).is_err());
    }
}
