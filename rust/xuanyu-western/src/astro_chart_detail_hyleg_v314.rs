//! The reference's eleven hyleg traditions and their alcocoden candidates.
use super::{dignity_at, distance, house_of, lord, norm, sign, Frame, SEVEN};
use serde_json::{json, Value};

const G5: &[usize] = &[1, 7, 9, 10, 11];
const G8: &[usize] = &[1, 2, 4, 5, 7, 8, 10, 11];
const WITNESS: &[(f64, f64)] = &[(0.0, 9.0), (60.0, 6.0), (90.0, 8.0), (120.0, 8.0), (180.0, 9.0)];
const DEFAULT: &[(f64, f64)] = &[(0.0, 10.0), (60.0, 5.5), (90.0, 7.0), (120.0, 8.0), (180.0, 10.0)];
const TRIPS: [&str; 3] = ["dayTrip", "nightTrip", "partTrip"];
const WITNESS_KEYS: [&str; 7] = ["ruler", "exalt", "term", "face", "dayTrip", "nightTrip", "partTrip"];
const CANDIDATE_KEYS: [&str; 7] = ["ruler", "exalt", "dayTrip", "nightTrip", "partTrip", "term", "face"];

fn hyleg_house(lon: f64, mc: f64) -> usize {
    ((norm(lon - mc + 5.0) / 30.0).floor() as usize + 9) % 12 + 1
}
fn above_mc(lon: f64, mc: f64) -> bool {
    let arc = norm(lon - mc);
    arc < 90.0 || arc >= 270.0
}
fn masculine_quadrant(lon: f64, mc: f64) -> bool {
    above_mc(lon, mc) == (norm(lon - mc + 5.0) < 180.0)
}
fn masculine(lon: f64) -> bool { sign(lon) % 2 == 0 }
fn within(gap: f64, orbs: &[(f64, f64)]) -> bool {
    orbs.iter().any(|(angle, orb)| (gap - angle).abs() <= *orb)
}

struct View<'a> {
    frame: &'a Frame,
    params: &'a Value,
    dignity: crate::astroextra_engine::DignitySet,
    day: bool,
    fortune: f64,
    node: f64,
    syzygy: f64,
    new_moon: bool,
    placidus: [f64; 12],
}
impl View<'_> {
    fn lon(&self, name: &str) -> f64 { self.frame.point(name).lon }
    fn mc(&self) -> f64 { self.lon("MC") }
    fn info(&self, lon: f64) -> serde_json::Map<String, Value> {
        dignity_at(&self.dignity, self.params, lon)
    }
    fn hhouse(&self, lon: f64) -> usize { hyleg_house(lon, self.mc()) }
    fn sun_free(&self) -> bool {
        let sun = self.lon("Sun");
        let hard = [(0.0, 9.0), (90.0, 8.0), (180.0, 9.0)];
        !["Mars", "Saturn"].iter().any(|name| within(distance(self.lon(name), sun), &hard))
            && distance(self.node, sun) < 171.0
    }
    fn sun_ruler_helps(&self) -> bool {
        let sun = self.lon("Sun");
        let ruler = lord(sun);
        if ruler == "Sun" || sign(sun) % 4 != 0 { return false; }
        let lon = self.lon(ruler);
        let gap = distance(lon, sun);
        let steps = (sign(lon) + 12 - sign(sun)) % 12;
        if !((gap - 60.0).abs() <= 6.0 && [2, 10].contains(&steps)) && (gap - 120.0).abs() > 8.0 { return false; }
        let info = self.info(lon);
        if self.frame.point(ruler).speed < 0.0 || !G8.contains(&self.hhouse(lon)) || info["exile"] == ruler || info["fall"] == ruler { return false; }
        if !WITNESS_KEYS.iter().any(|key| info[*key] == ruler) { return false; }
        let hard = [(0.0, 10.37), (90.0, 8.0), (180.0, 9.82)];
        !["Mars", "Saturn"].iter().any(|name| *name != ruler && within(distance(self.lon(name), lon), &hard))
    }
    fn zoroaster_exception(&self) -> bool {
        let sun = self.lon("Sun");
        let arc = norm(sun - self.mc());
        if !above_mc(sun, self.mc()) || !((300.0..330.0).contains(&arc) || (60.0..90.0).contains(&arc)) { return false; }
        let info = self.info(sun);
        ((info["ruler"] == "Sun" || info["exalt"] == "Sun") && self.sun_free()) || self.sun_ruler_helps()
    }
    fn geometric(&self, school: &str, classic: bool) -> &'static str {
        let strict = school == "ptolemy" && !classic;
        let (upper_plain, upper_cond, lower_plain, lower_cond, moon_houses): (&[usize], &[usize], &[usize], &[usize], &[usize]) = if strict {
            (G5, &[], G5, &[], G5)
        } else {
            match school {
                "ptolemy" => (&[1,7,9,10,11], &[], &[4,5,7], &[1], &[1,2,4,5,7,8,9,10,11]),
                "paulus" => (&[1,7,9,10,11], &[8], &[4,5,7], &[1,2], &[1,2,4,5,7,8,9,10,11]),
                "dorotheus" => (&[1,7,10,11], &[8], &[4,5,7], &[1,2], G8),
                "hermes" => (&[1,10,11], &[7,9], &[4,5,7], &[1,3], &[1,2,3,4,5,7,8,9,10,11]),
                "zoroaster" => (&[1,7,10,11], &[], &[4,5,7], &[1], &[1,2,4,5,7,8,9,10,11]),
                _ => unreachable!(),
            }
        };
        if school == "zoroaster" && self.zoroaster_exception() { return "Sun"; }
        let sun = self.lon("Sun");
        let moon = self.lon("Moon");
        let above = above_mc(sun, self.mc());
        let (plain, conditional) = if above { (upper_plain, upper_cond) } else { (lower_plain, lower_cond) };
        let sun_ok = plain.contains(&self.hhouse(sun)) || (conditional.contains(&self.hhouse(sun)) && (masculine(sun) || masculine_quadrant(sun, self.mc())));
        let moon_ok = moon_houses.contains(&self.hhouse(moon)) && (!masculine(moon) || !masculine_quadrant(moon, self.mc()));
        for light in if above { ["Sun", "Moon"] } else { ["Moon", "Sun"] } {
            if (light == "Sun" && sun_ok) || (light == "Moon" && moon_ok) { return light; }
        }
        let places = if strict { G5 } else { G8 };
        if places.contains(&self.hhouse(self.syzygy)) { "Syzygy" }
        else if places.contains(&self.hhouse(self.fortune)) { "Pars Fortuna" } else { "Asc" }
    }
    fn witnessed(&self, lon: f64, own: Option<&str>, orbs: &[(f64, f64)]) -> bool {
        let info = self.info(lon);
        WITNESS_KEYS.iter().filter_map(|key| info[*key].as_str()).filter(|star| SEVEN.contains(star))
            .any(|star| Some(star) == own || within(distance(self.lon(star), lon), orbs))
    }
    fn witness_hyleg(&self, school: &str) -> Option<&'static str> {
        for light in if self.day { ["Sun", "Moon"] } else { ["Moon", "Sun"] } {
            let lon = self.lon(light);
            if G8.contains(&self.hhouse(lon)) && self.witnessed(lon, Some(light), WITNESS) { return Some(light); }
        }
        if G8.contains(&self.hhouse(self.fortune)) && self.witnessed(self.fortune, None, WITNESS) { return Some("Pars Fortuna"); }
        if G8.contains(&self.hhouse(self.syzygy)) && self.witnessed(self.syzygy, None, WITNESS) { return Some("Syzygy"); }
        if school == "omar" && !self.witnessed(self.lon("Asc"), None, WITNESS) { None } else { Some("Asc") }
    }
    fn light_hyleg(&self, school: &str) -> &'static str {
        let houses = if school == "valens" { G8 } else { G5 };
        for light in if self.day { ["Sun", "Moon"] } else { ["Moon", "Sun"] } {
            if houses.contains(&self.hhouse(self.lon(light))) { return light; }
        }
        if school != "lilly" && G8.contains(&self.hhouse(self.fortune)) { "Pars Fortuna" } else { "Asc" }
    }
    fn bonatti(&self) -> &'static str {
        let sun = self.lon("Sun");
        let moon = self.lon("Moon");
        if self.day {
            let allowed: &[usize] = if masculine(sun) { &[1,7,8,9,10,11] } else { &[1,10,11] };
            if allowed.contains(&house_of(norm(sun + 5.0), &self.placidus)) && self.witnessed(sun, Some("Sun"), DEFAULT) { return "Sun"; }
        }
        if !masculine(moon) && G8.contains(&house_of(norm(moon + 5.0), &self.placidus)) { return "Moon"; }
        if self.new_moon && self.witnessed(self.lon("Asc"), None, DEFAULT) { return "Asc"; }
        if !self.new_moon && self.witnessed(self.fortune, None, DEFAULT) { return "Pars Fortuna"; }
        if [sun, moon, self.lon("Asc")].iter().any(|lon| distance(self.fortune, *lon) <= 10.0) { return "Pars Fortuna"; }
        "Syzygy"
    }
    fn alcocoden(&self, lon: f64) -> Result<&'static str, String> {
        let info = self.info(lon);
        let mut candidates: Vec<&'static str> = Vec::new();
        for key in CANDIDATE_KEYS {
            if let Some(name) = info[key].as_str().and_then(|name| SEVEN.into_iter().find(|star| *star == name)) {
                if !candidates.contains(&name) { candidates.push(name); }
            }
        }
        let score = |name: &str| {
            let at = self.info(self.lon(name));
            [at["ruler"] == name, at["exalt"] == name, TRIPS.iter().any(|key| at[*key] == name), at["term"] == name, at["face"] == name]
                .iter().filter(|hit| **hit).count() as i32 - i32::from(at["exile"] == name) - i32::from(at["fall"] == name)
        };
        let tie = |name: &str| {
            let gap = distance(self.lon(name), self.lon("Sun"));
            if name != "Sun" && gap > 17.0 / 60.0 && gap <= 8.5 { gap + 1000.0 } else { gap }
        };
        let mut best: Option<(&str, i32, f64)> = None;
        for candidate in candidates {
            let current = (candidate, score(candidate), tie(candidate));
            if best.map_or(true, |b| current.1 > b.1 || (current.1 == b.1 && current.2 < b.2)) { best = Some(current); }
        }
        best.map(|b| b.0).ok_or_else(|| "寿主星缺少有效候选".into())
    }
}

pub(super) fn calculate(frame: &Frame, params: &Value, natal: &Value, prenatal: Option<&Value>, ep: &xuanyu_ephe::EphemerisSession) -> Result<Value, String> {
    let day = natal["isDiurnal"].as_bool().ok_or("寿主缺少昼夜信息")?;
    let object_lon = |name: &str| natal["chart"]["objects"].as_array().and_then(|objects| objects.iter().find(|p| p["id"] == name)).and_then(|p| p["lon"].as_f64());
    let fortune = object_lon("Pars Fortuna").ok_or("寿主缺少福点")?;
    let classic = params["variant"] == "classic";
    let node = if classic { frame.point("North Node").lon } else { object_lon("North Node").ok_or("寿主缺少北交点")? };
    let moon = prenatal.and_then(|v| v["moonLon"].as_f64()).unwrap_or_else(|| frame.point("Moon").lon);
    let syzygy = if classic { moon } else { prenatal.and_then(|v| v["hylegDegree"].as_f64()).unwrap_or(moon) };
    let geo_lon = xuanyu_ephe::chart_parameters::coordinate(params.get("lon").or_else(|| params.get("longitude")), 0.0, 180.0)?;
    let placidus = match ep.houses(frame.jd, frame.phi, geo_lon, b'P', 0) {
        Ok(houses) if houses.fallback.is_none() => houses.cusps,
        _ => frame.cusps,
    };
    let view = View { frame, params, dignity: crate::astroextra_engine::DignitySet::new(params, day)?, day, fortune, node, syzygy,
        new_moon: prenatal.is_some_and(|v| v["type"] == "new"), placidus };
    let schools = [("ptolemy", "托勒密"), ("paulus", "保罗"), ("dorotheus", "多罗修斯"), ("hermes", "赫尔墨斯"), ("zoroaster", "琐罗亚斯德"),
        ("valens", "瓦伦斯"), ("ezra", "以斯拉"), ("lilly", "利利"), ("hay", "哈里"), ("omar", "奥马尔"), ("bonatti", "博纳提")];
    let mut rows = Vec::with_capacity(schools.len());
    for (school, label) in schools {
        let point = match school {
            "ptolemy" | "paulus" | "dorotheus" | "hermes" | "zoroaster" => Some(view.geometric(school, classic)),
            "hay" | "omar" => view.witness_hyleg(school),
            "bonatti" => Some(view.bonatti()),
            _ => Some(view.light_hyleg(school)),
        };
        let at = point.map(|name| match name { "Syzygy" => view.syzygy, "Pars Fortuna" => view.fortune, _ => view.lon(name) });
        let alcocoden = at.map(|lon| view.alcocoden(lon)).transpose()?;
        rows.push(json!({"school":school,"label":label,"hyleg":point,"at":at,"alcocoden":alcocoden}));
    }
    Ok(json!(rows))
}
