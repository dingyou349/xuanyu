//! Five planetary solar phases and upcoming stations from the 3.14 reference.
use super::Frame;
use xuanyu_ephe::{EphemerisSession, EQUATORIAL, SPEED, SWIEPH};
use serde_json::{json, Value};

const PLANETS: [(&str, i32, f64); 5] = [
    ("Mercury", 2, 0.9856), ("Venus", 3, 0.9856), ("Mars", 4, 0.5240),
    ("Jupiter", 5, 0.0831), ("Saturn", 6, 0.0335),
];
const INNER: [&str; 16] = ["日心·逆行", "东方逆行焦伤", "东方逆行光束", "东方逆行", "东方留(后留)", "东方顺行", "东方顺行光束", "东方顺行焦伤", "日心·顺行", "西方顺行焦伤", "西方顺行光束", "西方顺行", "西方留(初留)", "西方逆行", "西方逆行光束", "西方逆行焦伤"];
const OUTER: [&str; 16] = ["日心", "东方焦伤", "东方光束", "东方最强", "东方强", "东方转弱", "初留", "东方逆行", "冲", "西方逆行", "次留", "西方最强", "西方强", "西方弱", "西方光束", "西方焦伤"];
const HEART: f64 = 0.2667;
const STATION: f64 = 0.05;

fn fold(angle: f64) -> f64 { (angle + 180.0).rem_euclid(360.0) - 180.0 }
pub(super) fn grade(gap: f64) -> &'static str {
    if gap <= HEART { "heart" } else if gap <= 7.0 { "combust" }
    else if gap <= 15.0 { "beams" } else { "free" }
}
fn phase(inner: bool, elongation: f64, ratio: f64, hours: f64) -> usize {
    let gap = elongation.abs();
    let east = elongation < 0.0;
    let station = ratio.abs() <= STATION;
    let retro = ratio < 0.0 && !station;
    let g = grade(gap);
    if station && (g == "free" || g == "beams") {
        return if inner { if east { 5 } else { 13 } } else if east { 7 } else { 11 };
    }
    if !inner {
        if gap >= 180.0 - HEART { return 9; }
        return match g {
            "heart" => 1, "combust" => if east { 2 } else { 16 },
            "beams" => if east { 3 } else { 15 }, _ if retro => if east { 8 } else { 10 },
            _ => { let step = if hours < 4.0 { 0 } else if hours < 6.0 { 1 } else { 2 };
                   if east { 4 + step } else { 14 - step } }
        };
    }
    if g == "heart" { return if retro { 1 } else { 9 }; }
    match (retro, east, g) {
        (true, true, "combust") => 2, (true, true, "beams") => 3, (true, true, _) => 4,
        (true, false, "combust") => 16, (true, false, "beams") => 15, (true, false, _) => 14,
        (false, true, "combust") => 8, (false, true, "beams") => 7, (false, true, _) => 6,
        (false, false, "combust") => 10, (false, false, "beams") => 11, _ => 12,
    }
}
fn cardan(east: bool, ratio: f64) -> usize {
    if ratio < STATION { if east { 3 } else { 4 } }
    else if east { if ratio >= 1.0 { 1 } else { 2 } }
    else if ratio >= 1.0 { 6 } else { 5 }
}
pub(super) fn time_position(ra: f64, dec: f64, armc: f64, latitude: f64) -> f64 {
    let hour = fold(armc-ra);
    let semi = 90.0 + (latitude.to_radians().tan()*dec.to_radians().tan()).clamp(-1.0,1.0).asin().to_degrees();
    if hour.abs() < semi { 6.0 + 6.0*hour/semi }
    else if hour >= semi { 12.0 + 6.0*(hour-semi)/(180.0-semi) }
    else { 12.0 + 6.0*(hour+360.0-semi)/(180.0-semi) }
}
fn elongation(ep: &EphemerisSession, body: i32, jd: f64) -> Result<f64, String> {
    Ok(fold(ep.planet(jd, body, SWIEPH)?[0] - ep.planet(jd, 0, SWIEPH)?[0]))
}
pub(super) fn classify(inner: bool, elongation: f64, ratio: f64, hours: f64) -> (usize, &'static str) {
    let index=phase(inner,elongation,ratio,hours);
    (index,if inner {INNER[index-1]} else {OUTER[index-1]})
}
fn beams(ep: &EphemerisSession, body: i32, jd: f64) -> Result<Option<&'static str>, String> {
    let inside = elongation(ep, body, jd)?.abs() <= 15.0;
    for day in 1..=7 {
        if (elongation(ep, body, jd + day as f64)?.abs() <= 15.0) != inside {
            return Ok(Some(if inside { "emerges" } else { "enters" }));
        }
    }
    Ok(None)
}
fn next_station(ep: &EphemerisSession, body: i32, jd: f64) -> Result<Option<(f64, &'static str)>, String> {
    let speed = |t| -> Result<f64,String> { Ok(ep.planet(t, body, SWIEPH | SPEED)?[3]) };
    let mut low = jd;
    let start = speed(low)?;
    for day in 1..800 {
        let mut high = jd + day as f64;
        if (speed(high)? < 0.0) != (start < 0.0) {
            for _ in 0..40 {
                let mid = (low + high) / 2.0;
                if (speed(mid)? < 0.0) == (start < 0.0) { low=mid; } else { high=mid; }
            }
            return Ok(Some((high, if start >= 0.0 { "retrograde" } else { "direct" })));
        }
        low = high;
    }
    Ok(None)
}

pub(super) fn calculate(frame: &Frame, ep: &EphemerisSession) -> Result<Value, String> {
    let sun = ep.planet(frame.jd, 0, SWIEPH | EQUATORIAL)?;
    let sun_hours = time_position(sun[0], sun[1], frame.armc, frame.phi);
    let mut rows = Vec::with_capacity(5);
    for (name, body, mean_speed) in PLANETS {
        let e = fold(frame.point(name).lon - frame.point("Sun").lon);
        let ratio = frame.point(name).speed / mean_speed;
        let eq = ep.planet(frame.jd, body, SWIEPH | EQUATORIAL)?;
        let gap = (time_position(eq[0],eq[1],frame.armc,frame.phi)-sun_hours).abs() % 24.0;
        let hours = if gap > 12.0 { 24.0-gap } else { gap };
        if !hours.is_finite() { return Err("无法计算与日时位差".into()); }
        let inner = body == 2 || body == 3;
        let p = phase(inner,e,ratio,hours);
        let g = grade(e.abs());
        let east = e < 0.0;
        let station = next_station(ep,body,frame.jd)?;
        rows.push(json!({"planet":name,"phase":p,"phaseName":if inner { INNER[p-1] } else { OUTER[p-1] },
            "elongation":e,"hours":hours,"ratio":ratio,"grade":g,"east":east,
            "motion":if ratio.abs()<=STATION { "station" } else if ratio<0.0 { "retrograde" } else { "direct" },
            "sacred":if g=="free" { None } else { Some(if east { "sacred" } else { "profane" }) },
            "beams":beams(ep,body,frame.jd)?,"cardan":if inner { None } else { Some(cardan(east,ratio)) },
            "currens":if inner { None } else { Some(if east { "currens" } else { "recurrens" }) },
            "nextStation":station.map(|(jd,_)| frame.date_of(jd)),"nextTurn":station.map(|(_,turn)| turn)}));
    }
    Ok(json!(rows))
}

#[cfg(test)]
#[test]
fn phase_boundaries_match_reference() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/chart-details-v314.json")).unwrap();
    for case in fixture["sunPhaseFixtures"].as_array().unwrap() {
        let e=case["elongation"].as_f64().unwrap(); let ratio=case["ratio"].as_f64().unwrap();
        let hours=case["hours"].as_f64().unwrap();
        assert_eq!(phase(case["planet"]=="Mercury",e,ratio,hours),case["phase"].as_u64().unwrap() as usize,"{case}");
        assert_eq!(grade(e.abs()),case["grade"].as_str().unwrap(),"{case}");
        assert_eq!(cardan(e<0.0,ratio),case["cardan"].as_u64().unwrap() as usize,"{case}");
    }
}
