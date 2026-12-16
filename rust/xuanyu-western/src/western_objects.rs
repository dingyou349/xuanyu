//! Original PerChart object selection and relocation, computed natively.
use xuanyu_ephe::EphemerisSession;
use xuanyu_ephe::{EQUATORIAL, SIDEREAL, SPEED, SWIEPH, TOPOCENTRIC};
use serde_json::{json, Value};
use std::os::raw::{c_char, c_double, c_int};

extern "C" {
    fn swe_rise_trans(jd: c_double, body: c_int, star: *mut c_char, flags: c_int,
        rsmi: c_int, geo: *mut c_double, pressure: c_double, temperature: c_double,
        result: *mut c_double, error: *mut c_char) -> c_int;
}

pub const DEFAULT_OBJECTS: [&str; 24] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus",
    "Neptune", "Pluto", "Chiron", "North Node", "South Node", "Syzygy", "Pars Fortuna",
    "Dark Moon", "Purple Clouds", "Pholus", "Ceres", "Pallas", "Juno", "Vesta",
    "Intp_Apog", "Intp_Perg",
];

use crate::western_primitives::norm360 as norm;
fn nearest(a: f64, b: f64) -> f64 {
    let distance = norm(b - a);
    if distance > 180.0 { distance - 360.0 } else { distance }
}
pub fn above_horizon(ra: f64, decl: f64, mc_ra: f64, latitude: f64) -> bool {
    let ad = (decl.to_radians().tan() * latitude.to_radians().tan()).clamp(-1.0, 1.0).asin().to_degrees();
    nearest(mc_ra, ra).abs() <= 90.0 + ad + 0.0003
}
fn physical_domain(id: &str, jd: f64) -> bool {
    let bounds = match id {
        "Chiron" => Some((1967602.5, 3419436.2)),
        "Pholus" => Some((640648.6, 4390615.4)),
        "Intp_Apog" | "Intp_Perg" => Some((625000.6, 2817999.5)),
        _ => None,
    };
    bounds.map(|(lo, hi)| (lo..=hi).contains(&jd)).unwrap_or(true)
}
fn body_code(id: &str) -> Option<i32> {
    Some(match id {
        "Sun" => 0, "Moon" => 1, "Mercury" => 2, "Venus" => 3, "Mars" => 4,
        "Jupiter" => 5, "Saturn" => 6, "Uranus" => 7, "Neptune" => 8, "Pluto" => 9,
        "North Node" | "South Node" => 10, "Dark Moon" => 12, "Chiron" => 15,
        "Pholus" => 16, "Ceres" => 17, "Pallas" => 18, "Juno" => 19, "Vesta" => 20,
        "Intp_Apog" => 21, "Intp_Perg" => 22, "Cupido" => 40, "Hades" => 41,
        "Zeus" => 42, "Kronos" => 43, "Apollon" => 44, "Admetos" => 45,
        "Vulcanus" => 46, "Poseidon" => 47, _ => return None,
    })
}
pub fn relocate(object: &mut Value, longitude: f64) {
    let longitude = norm(longitude);
    object["lon"] = json!(longitude);
    object["sign"] = json!(crate::astro_engine::get_sign_name(longitude).0);
    object["signlon"] = json!(longitude % 30.0);
}
fn basic_object(session: &EphemerisSession, id: &str, typ: &str, jd: f64,
    latitude: f64, longitude: f64, position: [f64; 6], equatorial: [f64; 6], tropical_offset: f64) -> Value {
    let horizontal = session.flatlib_chart_horizontal(jd, longitude, latitude, norm(position[0] + tropical_offset), position[1]);
    let mut result = json!({"id":id, "type":typ, "lat":position[1], "ra":equatorial[0],
        "decl":equatorial[1], "lonspeed":position[3], "latspeed":position[4],
        "azimuth":horizontal[0], "altitudeTrue":horizontal[1], "altitudeAppa":horizontal[2]});
    if typ != "Middle" {
        result["raspeed"] = json!(equatorial[3]);
        result["declspeed"] = json!(equatorial[4]);
    }
    relocate(&mut result, position[0]);
    result
}
fn stationary(session: &EphemerisSession, id: &str, jd: f64, lat: f64, lon: f64,
    value: f64, obliquity: f64, tropical_offset: f64) -> Value {
    let eq = session.transform_coordinates(norm(value + tropical_offset), 0.0, -obliquity);
    basic_object(session, id, "Planet", jd, lat, lon,
        [value, 0.0, 0.0, 0.0, 0.0, 0.0], [eq[0], eq[1], 0.0, 0.0, 0.0, 0.0], tropical_offset)
}
fn syzygy_jd(session: &EphemerisSession, mut jd: f64) -> Result<f64, String> {
    // The source finds the event with tropical default flags, even for a sidereal chart.
    let flags = SWIEPH | SPEED;
    let mut sun = session.planet_source(jd, 0, flags)?[0];
    let mut moon = session.planet_source(jd, 1, flags)?[0];
    let mut distance = norm(moon - sun);
    let offset = if distance >= 180.0 { 180.0 } else { 0.0 };
    for _ in 0..100 {
        if distance.abs() <= 0.0003 { return Ok(jd); }
        jd -= distance / 13.1833;
        sun = session.planet_source(jd, 0, flags)?[0];
        moon = session.planet_source(jd, 1, flags)?[0];
        distance = nearest(sun - offset, moon);
    }
    Err("Syzygy iteration did not converge".into())
}
fn next_solar_event(_session: &EphemerisSession, jd: f64, lat: f64, lon: f64, event: i32) -> Option<f64> {
    let mut geo = [lon, lat, 0.0];
    let mut output = [0.0; 10];
    let mut error = [0 as c_char; 256];
    // The caller owns the Swiss session guard. Source rise_trans defaults to SWIEPH.
    let status = unsafe { swe_rise_trans(jd, 0, std::ptr::null_mut(), SWIEPH,
        event, geo.as_mut_ptr(), 0.0, 0.0, output.as_mut_ptr(), error.as_mut_ptr()) };
    (status == 0 && output[0].is_finite()).then_some(output[0])
}
fn find<'a>(objects: &'a [Value], id: &str) -> &'a Value {
    objects.iter().find(|o| o["id"] == id).expect("validated object set")
}
pub struct ObjectSet {
    pub objects: Vec<Value>,
    pub is_diurnal: bool,
    pub initial_geometric_day: bool,
    pub current_geometric_day: bool,
    pub fortune_longitude: f64,
    pub initial_objects: Vec<Value>,
    pub pre_variant_objects: Vec<Value>,
    pub initial_fortune: f64,
    pub pre_variant_fortune: f64,
}
pub fn source_truthy(value: Option<&Value>) -> bool {
    match value {
        None | Some(Value::Null) => false,
        Some(Value::Bool(value)) => *value,
        Some(Value::Number(value)) => value.as_f64() != Some(0.0),
        Some(Value::String(value)) => !value.is_empty(),
        Some(Value::Array(value)) => !value.is_empty(),
        Some(Value::Object(value)) => !value.is_empty(),
    }
}
fn string_switch(value: Option<&Value>, on: bool) -> bool {
    match value {
        Some(Value::Bool(value)) => *value == on,
        Some(Value::Number(value)) if !value.is_f64() => value.as_i64() == Some(if on { 1 } else { 0 }),
        Some(Value::String(value)) => if on { ["1", "true", "True"].contains(&value.as_str()) } else { ["0", "false", "False"].contains(&value.as_str()) },
        _ => false,
    }
}
pub fn compute(session: &EphemerisSession, params: &Value, jd: f64, lat: f64, lon: f64,
    asc: f64, mc: f64, mc_ra: f64, flags: i32, obliquity: f64, tropical_offset: f64) -> Result<ObjectSet, String> {
    let mut ids: Vec<String> = if let Some(raw) = params.get("objlists") {
        raw.as_array().ok_or("objlists must be an array")?.iter()
            .map(|v| v.as_str().map(str::to_string).ok_or("objlists entries must be strings".to_string()))
            .collect::<Result<_, _>>()?
    } else {
        DEFAULT_OBJECTS.iter().filter(|id| physical_domain(id, jd))
            .map(|id| id.to_string()).collect()
    };
    let has_sun = ids.iter().any(|id| id == "Sun");
    let has_moon = ids.iter().any(|id| id == "Moon");
    if !has_moon { ids.push("Moon".into()); }
    if !has_sun { ids.push("Sun".into()); }
    let sun = session.planet_source(jd, 0, flags)?;
    let moon = session.planet_source(jd, 1, flags)?;
    let sun_eq = session.transform_coordinates(norm(sun[0] + tropical_offset), sun[1], -obliquity);
    let mc_eq = session.transform_coordinates(norm(mc + tropical_offset), 0.0, -obliquity);
    let geometric_day = above_horizon(sun_eq[0], sun_eq[1], mc_eq[0], lat);
    let mut initial_fortune = norm(if geometric_day { asc + moon[0] - sun[0] } else { asc + sun[0] - moon[0] });
    let mut objects = Vec::new();
    for id in &ids {
        if objects.iter().any(|o: &Value| o["id"] == id.as_str()) { continue; }
        let object = match id.as_str() {
            "Pars Fortuna" => {
                if session.reference_fast() {
                    // flatlib's pfLon reads the birth luminaries at the point
                    // Fortuna appears in the object list. In Fast mode earlier
                    // Syzygy calls can leave a neighbouring Swiss file open,
                    // so the values prefetched before the loop are not always
                    // the same as these source-ordered reads.
                    let fortune_sun = session.planet_source(jd, 0, flags)?;
                    let fortune_moon = session.planet_source(jd, 1, flags)?;
                    let fortune_asc = session.houses(jd, lat, lon, b'W', flags & SIDEREAL)?.angles[0];

                    // pfLon's isDiurnal obtains a fresh solar object (both
                    // coordinate systems) and tests its true horizon height.
                    let horizon_sun = session.planet_source(jd, 0, flags)?;
                    session.planet_source(jd, 0, (flags & !SIDEREAL) | EQUATORIAL)?;
                    let horizon_offset = if flags & SIDEREAL != 0 {
                        session.apparent_ayanamsa(jd, flags)?
                    } else { 0.0 };
                    let diurnal = session.horizontal(jd, lon, lat, 0.0,
                        norm(horizon_sun[0] + horizon_offset), horizon_sun[1])[1] > 0.0;
                    initial_fortune = norm(if diurnal {
                        fortune_asc + fortune_moon[0] - fortune_sun[0]
                    } else {
                        fortune_asc + fortune_sun[0] - fortune_moon[0]
                    });
                }
                stationary(session, id, jd, lat, lon, initial_fortune, obliquity, tropical_offset)
            },
            "Purple Clouds" => stationary(session, id, jd, lat, lon,
                norm(188.6849 + 360.0 * (jd - 2451543.5) / 10226.78132 - tropical_offset), obliquity, tropical_offset),
            _ => {
                let body = if id == "Syzygy" { 1 } else { body_code(id).ok_or_else(|| format!("Unknown Western object: {id}"))? };
                let body_jd = if id == "Syzygy" { syzygy_jd(session, jd)? } else { jd };
                let mut position = session.planet_source(body_jd, body, flags)?;
                let mut eq = session.planet_source(body_jd, body, (flags & !SIDEREAL) | EQUATORIAL)?;
                if id == "South Node" {
                    position[0] = norm(position[0] + 180.0); position[1] = -position[1]; position[4] = -position[4];
                    eq[0] = norm(eq[0] + 180.0); eq[1] = -eq[1]; eq[4] = -eq[4];
                }
                basic_object(session, id, "Planet", jd, lat, lon, position, eq, tropical_offset)
            }
        };
        objects.push(object);
    }
    // Midpoints precede true-node, true-apogee and topocentric Moon relocations.
    for (first, second, id) in [("Moon", "Sun", "MoonSun"), ("Saturn", "Mars", "SaturnMars"),
                              ("Jupiter", "Venus", "JupiterVenus")] {
        if !ids.iter().any(|v| v == first) || !ids.iter().any(|v| v == second) { continue; }
        let a = find(&objects, first);
        let b = find(&objects, second);
        let a_lon = a["lon"].as_f64().unwrap();
        let mut middle = (a_lon + b["lon"].as_f64().unwrap()) / 2.0;
        if (middle - a_lon).abs() > 90.0 { middle = (middle + 180.0) % 360.0; }
        let middle_lat = (a["lat"].as_f64().unwrap() + b["lat"].as_f64().unwrap()) / 2.0;
        let eq = session.transform_coordinates(norm(middle + tropical_offset), middle_lat, -obliquity);
        objects.push(basic_object(session, id, "Middle", jd, lat, lon,
            [middle, middle_lat, 0.0, 0.0, 0.0, 0.0], [eq[0], eq[1], 0.0, 0.0, 0.0, 0.0], tropical_offset));
    }
    let initial_objects = objects.clone();
    let true_node = params["westNodeType"] == "true" || params["guolaoNodeType"] == "true";
    let true_lilith = params["westLilithType"] == "true" || params["guolaoLilithType"] == "true";
    for object in &mut objects {
        let id = object["id"].as_str().unwrap().to_string();
        let body = if true_node && (id == "North Node" || id == "South Node") { Some(11) }
            else if true_lilith && id == "Dark Moon" { Some(13) } else { None };
        if let Some(body) = body {
            if let (Ok(mut pos), Ok(mut eq)) = (session.planet_source(jd, body, flags), session.planet_source(jd, body, (flags & !SIDEREAL) | EQUATORIAL)) {
                if id == "South Node" {
                    pos[0] = norm(pos[0] + 180.0); pos[1] = -pos[1]; pos[4] = -pos[4];
                    eq[0] = norm(eq[0] + 180.0); eq[1] = -eq[1]; eq[4] = -eq[4];
                }
                relocate(object, pos[0]);
                for (key, value) in [("lat", pos[1]), ("lonspeed", pos[3]), ("latspeed", pos[4]), ("ra", eq[0]), ("decl", eq[1])] { object[key] = json!(value); }
            }
        }
    }
    let south = source_truthy(params.get("southchart")) && lat < 0.0;
    let asc_current = norm(asc + if south { 180.0 } else { 0.0 });
    let mc_current = norm(mc + if south { 180.0 } else { 0.0 });
    if south {
        for object in &mut objects {
            let longitude = object["lon"].as_f64().unwrap();
            relocate(object, longitude + 180.0);
        }
    }
    let sun_current = find(&objects, "Sun");
    let sun_lon = sun_current["lon"].as_f64().unwrap();
    let turn = if south { 180.0 } else { 0.0 };
    let sun_eq = session.transform_coordinates(norm(sun_lon + turn + tropical_offset), sun_current["lat"].as_f64().unwrap(), -obliquity);
    let mc_eq = session.transform_coordinates(norm(mc_current + turn + tropical_offset), 0.0, -obliquity);
    let current_geometric_day = above_horizon(sun_eq[0], sun_eq[1], mc_eq[0], lat);
    let is_diurnal = match params["sectBuffer"].as_str() {
        Some("ptolemy5") if !current_geometric_day => nearest(asc_current, sun_lon).abs() <= 5.0,
        Some("apparent") => match (next_solar_event(session, jd, lat, lon, 1), next_solar_event(session, jd, lat, lon, 2)) {
            (Some(rise), Some(set)) => set < rise, _ => current_geometric_day,
        },
        _ => current_geometric_day,
    };
    let mut fortune = norm(initial_fortune + if south { 180.0 } else { 0.0 });
    if string_switch(params.get("topocentricMoon"), true) {
        session.set_topocentric(lon, lat, 0.0);
        let pos = session.planet_source(jd, 1, flags | TOPOCENTRIC)?;
        let eq = session.planet_source(jd, 1, ((flags | TOPOCENTRIC) & !SIDEREAL) | EQUATORIAL)?;
        let object = objects.iter_mut().find(|o| o["id"] == "Moon").unwrap();
        let display_moon_lon = norm(pos[0] + turn);
        relocate(object, display_moon_lon);
        for (key, value) in [("lat", pos[1]), ("lonspeed", pos[3]), ("latspeed", pos[4]), ("ra", eq[0]), ("decl", eq[1])] { object[key] = json!(value); }
        fortune = norm(if current_geometric_day { asc_current + display_moon_lon - sun_lon } else { asc_current + sun_lon - display_moon_lon });
    }
    if let Some(object) = objects.iter_mut().find(|o| o["id"] == "Pars Fortuna") { relocate(object, fortune); }
    let pre_variant_fortune = fortune;
    let pre_variant_objects = objects.clone();
    let moon = find(&objects, "Moon");
    let moon_lon = moon["lon"].as_f64().unwrap();
    let day_formula = norm(asc_current + moon_lon - sun_lon);
    let night_formula = norm(asc_current + sun_lon - moon_lon);
    let reversal_off = string_switch(params.get("lotReversal"), false);
    if reversal_off { fortune = day_formula; }
    else if params["lotFortuneVariant"] == "moonAboveNight"
        && above_horizon(moon["ra"].as_f64().unwrap(), moon["decl"].as_f64().unwrap(), mc_ra, lat) {
        fortune = night_formula;
    }
    if params["lotProjection"] == "sign" {
        let (a, b) = if nearest(day_formula, fortune).abs() < 1e-6 { (sun_lon, moon_lon) } else { (moon_lon, sun_lon) };
        fortune = (((asc_current / 30.0).floor() + (b / 30.0).floor() - (a / 30.0).floor()).rem_euclid(12.0)) * 30.0 + asc_current % 30.0;
    }
    if let Some(object) = objects.iter_mut().find(|o| o["id"] == "Pars Fortuna") { relocate(object, fortune); }
    objects.retain(|object| !((object["id"] == "Sun" && !has_sun) || (object["id"] == "Moon" && !has_moon)));
    Ok(ObjectSet { objects, is_diurnal,
        initial_geometric_day: geometric_day, current_geometric_day,
        fortune_longitude: fortune,
        initial_objects, pre_variant_objects, initial_fortune, pre_variant_fortune })
}

pub fn house_by_longitude(longitude: f64, cusps: &[f64], hsys: usize, params: &Value) -> Option<String> {
    let advance = params.get("houseCuspAdvance").and_then(|v| v.as_f64().or_else(|| v.as_str()?.parse().ok()))
        .filter(|v| [0.0, 1.0, 3.0, 5.0].contains(v)).unwrap_or(5.0);
    let offset = if hsys == 0 || hsys == 24 { 0.0 } else { advance };
    for i in 0..12 {
        if norm(longitude - (cusps[i] - offset)) < norm(cusps[(i + 1) % 12] - cusps[i]) {
            return Some(format!("House{}", i + 1));
        }
    }
    None
}
