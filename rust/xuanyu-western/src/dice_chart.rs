//! Original `/predict/dice` relocation chart.
//!
//! Source: `astropy/websrv/webpredictsrv.py::dice` +
//! `astropy/astrostudy/perpredict.py::PerChart.getDiceChart`.
//!
//! The source algorithm is:
//! 1. build the natal chart from the request (`PerChart(data)`);
//! 2. `newlon = sign * 30 + planet.signlon`; find the natal house containing
//!    `newlon` (the source compares `(newlon - house.lon) % 360 <= house.size`);
//! 3. collect `{planet} ∪ aspect partners(planet)` from the natal
//!    `getAspects()` buckets, dropping Arabic parts and angles;
//! 4. `clone(objlist, HOUSES_WHOLE_SIGN, needpars=False)` rebuilds the chart
//!    with the request's `hsys` (clone writes `hid`, which PerChart does not
//!    read). Sun/Moon are available internally but hidden when not selected;
//! 5. `delta = (hidx - house) * 30 + 360`, relocate Asc/MC/Desc/IC and every
//!    house cusp by `delta`, relocate the rolled planet to `newlon` (not by
//!    `delta`), then `reinit()` recomputes `sign/signlon/house` and house
//!    planets/rulers.
//!
//! This module reproduces that pipeline on real Swiss Ephemeris output. It
//! never substitutes a sample/approximate chart: invalid or missing input is
//! returned as an error.

use serde_json::{json, Map, Value};

use crate::astro_engine::{
    calc_antiscia, compute_western_chart, get_arabic_mansion, get_chinese_su, normalize_deg,
};
use crate::western_objects::relocate;

/// Original `DiceMain.ALL_PLANETS` order.
pub const DICE_BODIES: [&str; 14] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune",
    "Pluto", "North Node", "South Node", "Dark Moon", "Purple Clouds",
];

use crate::western_primitives::SIGNS;

/// flatlib `LIST_ALL_POINTS_EXCLUDE_VIRTUALPNT` — the source `getAspects()`
/// only lets these ten bodies be the far end of an aspect.
const ASPECT_TARGETS: [&str; 10] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune",
    "Pluto",
];
const ALL_ASPECT_TARGETS: [&str; 28] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
    "Chiron", "North Node", "South Node", "Syzygy", "Pars Fortuna", "Dark Moon", "Purple Clouds",
    "Pholus", "Ceres", "Pallas", "Juno", "Vesta", "Intp_Apog", "Intp_Perg", "MC", "IC", "Asc", "Desc",
];

/// flatlib `props.object.orb` for the dice bodies.
const ANGLES: [&str; 4] = ["Asc", "MC", "Desc", "IC"];
const HOUSE_IDS: [&str; 12] = [
    "House1", "House2", "House3", "House4", "House5", "House6",
    "House7", "House8", "House9", "House10", "House11", "House12",
];
const MIDDLE_POINTS: [&str; 3] = ["MoonSun", "SaturnMars", "JupiterVenus"];
/// flatlib `LIST_VIRTUAL_POINTS` (the parts list is only relevant to itemA and
/// the clone has `needpars=False`, so no parts exist in `chart.pars`).
const VIRTUAL_POINTS: [&str; 10] = [
    "Dark Moon", "Purple Clouds", "North Node", "South Node", "Pars Fortuna", "Syzygy",
    "MC", "IC", "Asc", "Desc",
];
/// The bodies whose aspects the source `getAspects()` skips as itemA when
/// `virtualPointReceiveAsp` is false (nodes/virtual points are receive-only).
const VIRTUAL_ITEM_A: [&str; 4] = ["Dark Moon", "Purple Clouds", "North Node", "South Node"];
/// `setupPlanets` house-planet roster (`LIST_SEVEN_PLANETS` + outers).
const ROSTER: [&str; 10] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune",
    "Pluto",
];
const MAJOR_ASPECTS: [f64; 5] = [0.0, 60.0, 90.0, 120.0, 180.0];
const ASPECT_LIST: [f64; 6] = [0.0, 60.0, 90.0, 120.0, 180.0, 45.0];
const MAX_EXACT_ORB: f64 = 0.3;
const MAX_MINOR_ASP_ORB: f64 = 3.0;

const ALLOWED_KEYS: [&str; 64] = [
    "date", "time", "ad", "zone", "lon", "lat", "latitude", "longitude", "gpsLon", "gpsLat",
    "hsys", "zodiacal", "siderealAyanamsa", "tradition", "sign", "house", "planet",
    "virtualPointReceiveAsp", "sectBuffer", "houseCuspAdvance", "westNodeType", "westLilithType",
    "topocentricMoon", "orbSystem", "luminaryOrbBonus", "sunriseMode",
    "termsVariant", "geminiBoundEmended", "leoBoundFirst", "triplicity", "dignityDebilities",
    "almutenTripMode", "planetaryHourMethod", "nodeExaltation", "cazimiOrb", "combustOrb",
    "combustOwnChariotExempt", "underBeamsOrb", "vocMode", "vocIncludeOuter", "viaCombustaVariant",
    "lotReversal", "lotsDocReverse", "hermeticLotsReversal", "erosConstruction", "lotFortuneVariant",
    "lotFatherCombustAlt", "lotProjection", "aspectIncludeCusps", "aspectIncludeLots",
    "aspectIncludeMidpoints", "antisciaOrb", "starOrbMode", "starOrb", "stationMarking",
    "solarReturnVariant", "returnLatitudeMode", "vulcanCalc", "customTermsDay", "customTermsNight",
    "strongRecption", "userAyanT0", "userAyanDeg", "doubingSu28",
];

#[derive(Clone)]
struct Obj {
    id: String,
    lon: f64,
    speed: f64,
    is_planet: bool,
    typ: String,
}

impl Obj {
    fn from_value(value: &Value) -> Option<Obj> {
        Some(Obj {
            id: value["id"].as_str()?.to_string(),
            lon: value["lon"].as_f64()?,
            speed: value["lonspeed"].as_f64().unwrap_or(0.0),
            is_planet: value["type"].as_str() == Some("Planet"),
            typ: value["type"].as_str().unwrap_or("").to_string(),
        })
    }
}

fn body_orb(id: &str) -> f64 {
    match id {
        "Sun" => 15.0,
        "Moon" => 12.0,
        "Mercury" => 7.0,
        "Venus" | "Mars" => 8.0,
        "Jupiter" | "Saturn" => 9.0,
        "Uranus" | "Neptune" | "Pluto" | "Chiron" => 5.0,
        "North Node" | "South Node" => 12.0,
        "Pholus" | "Ceres" | "Pallas" | "Juno" | "Vesta" => 3.0,
        _ => 0.0,
    }
}

/// flatlib `angle.closestdistance` → signed arc in `(-180, 180]`.
fn closest_distance(from: f64, to: f64) -> f64 {
    let value = (to - from).rem_euclid(360.0);
    if value > 180.0 { value - 360.0 } else { value }
}

fn is_major(asp: f64) -> bool {
    MAJOR_ASPECTS.iter().any(|value| (*value - asp).abs() < 1e-9)
}

fn conjunction_only(id: &str) -> bool {
    matches!(
        id,
        "Pars Fortuna" | "Purple Clouds" | "Dark Moon" | "North Node" | "South Node"
            | "MoonSun" | "SaturnMars" | "JupiterVenus"
    )
}

struct OrbPolicy {
    mode: String,
    luminary_bonus: f64,
}

impl OrbPolicy {
    fn from_params(params: &Value) -> Self {
        let bonus = params.get("luminaryOrbBonus")
            .and_then(|v| v.as_f64().or_else(|| v.as_str()?.parse().ok()))
            .filter(|v| v.is_finite() && (0.0..=100.0).contains(v)).unwrap_or(0.0);
        Self { mode: params["orbSystem"].as_str().unwrap_or("perObject").to_owned(), luminary_bonus: bonus / 100.0 }
    }

    fn orb(&self, object: &Obj) -> f64 {
        let bonus = if ["Sun", "Moon", "Asc", "MC"].contains(&object.id.as_str()) { self.luminary_bonus } else { 0.0 };
        body_orb(&object.id) * (1.0 + bonus)
    }
}

/// `aspects._aspectDictCompute` with the request-level orb policy
/// + `aspects.getAspect` role selection. Returns `(asp, orb, sep, active_is_a)`.
fn aspect_between(a: &Obj, b: &Obj, policy: &OrbPolicy) -> Option<(f64, f64, f64, bool)> {
    let a_speed = if a.is_planet { a.speed.abs() } else { -1.0 };
    let b_speed = if b.is_planet { b.speed.abs() } else { -1.0 };
    let (active, passive, active_is_a) = if a_speed > b_speed { (a, b, true) } else { (b, a, false) };
    if active.id == passive.id || active.id == "Syzygy" {
        return None;
    }
    let sep = closest_distance(active.lon, passive.lon);
    let abs_sep = sep.abs();
    for asp in ASPECT_LIST {
        let orb = (abs_sep - asp).abs();
        if is_major(asp) {
            let aorb = policy.orb(active);
            let borb = policy.orb(passive);
            let left = sign_index(active.lon) as i32;
            let right = sign_index(passive.lon) as i32;
            let distance = (left - right).abs();
            let sign_match = distance.min(12 - distance) * 30 == asp as i32;
            let within = match policy.mode.as_str() {
                "byAspect" => orb <= if asp == 60.0 { 4.0 } else { 8.0 },
                "wholeSign" => sign_match,
                "wholeSignMoiety" => sign_match && orb <= (aorb + borb) / 2.0,
                _ => orb <= aorb || orb <= borb,
            };
            if !within { continue; }
        } else if orb > MAX_MINOR_ASP_ORB {
            continue;
        }
        if conjunction_only(&active.id) && asp != 0.0 {
            continue;
        }
        return Some((asp, orb, sep, active_is_a));
    }
    None
}

/// `Aspect.getRole(id).movement` (bucketed) for `item`.
fn aspect_bucket(item: &Obj, other: &Obj, asp_list: &[f64], policy: &OrbPolicy) -> Option<(String, Value)> {
    // `aspect_between` evaluates the fixed source list; callers that need the
    // immediate table's major-only list filter the 45° result out explicitly.
    let (asp, orb, sep, active_is_a) = aspect_between(item, other, policy)?;
    if !asp_list.iter().any(|value| (*value - asp).abs() < 1e-9) {
        return None;
    }
    if orb > policy.orb(item) {
        return None;
    }
    let (active, passive) = if active_is_a { (item, other) } else { (other, item) };
    let orb_dir = if sep >= 0.0 { sep - asp } else { sep + asp };
    let movement = if orb_dir.abs() < MAX_EXACT_ORB {
        "Exact"
    } else {
        let active_movement = if active.is_planet {
            if (orb_dir > 0.0 && active.speed > 0.0 && active.speed.abs() >= 0.0003)
                || (orb_dir < 0.0 && active.speed < 0.0 && active.speed.abs() >= 0.0003)
            {
                "Applicative"
            } else if active.speed.abs() < 0.0003 {
                "None"
            } else {
                "Separative"
            }
        } else {
            "None"
        };
        if active_is_a {
            active_movement
        } else if active.is_planet && active.speed * passive.speed < 0.0 {
            active_movement
        } else {
            "None"
        }
    };
    Some((
        movement.to_string(),
        json!({"id": other.id, "asp": asp, "orb": orb}),
    ))
}

fn empty_buckets() -> Map<String, Value> {
    let mut buckets = Map::new();
    buckets.insert("Applicative".into(), json!([]));
    buckets.insert("Separative".into(), json!([]));
    buckets.insert("Exact".into(), json!([]));
    buckets.insert("None".into(), json!([]));
    buckets
}

fn fill_buckets(item: &Obj, targets: &[Obj], asp_list: &[f64], policy: &OrbPolicy, buckets: &mut Map<String, Value>) {
    for other in targets {
        if other.id == item.id {
            continue;
        }
        let Some((bucket, row)) = aspect_bucket(item, other, asp_list, policy) else { continue };
        if let Some(list) = buckets.get_mut(&bucket).and_then(Value::as_array_mut) {
            list.push(row);
        }
    }
}

fn obvious_of(buckets: &Map<String, Value>) -> Vec<Value> {
    let mut out: Vec<Value> = buckets
        .get("Exact")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    for bucket in ["Applicative", "None", "Separative"] {
        for row in buckets.get(bucket).and_then(Value::as_array).cloned().unwrap_or_default() {
            if row["orb"].as_f64().unwrap_or(f64::INFINITY) <= MAX_MINOR_ASP_ORB {
                out.push(row);
            }
        }
    }
    out
}

fn sorted_by_orb(mut rows: Vec<Value>) -> Vec<Value> {
    rows.sort_by(|a, b| {
        a["orb"].as_f64().unwrap_or(f64::INFINITY)
            .total_cmp(&b["orb"].as_f64().unwrap_or(f64::INFINITY))
    });
    rows
}

fn sign_aspects(objects: &[Obj]) -> Value {
    let mut out = Map::new();
    for id in ASPECT_TARGETS {
        let Some(a) = objects.iter().find(|object| object.id == id) else { continue };
        let idx_a = sign_index(a.lon);
        let mut rows = Vec::new();
        for other in ASPECT_TARGETS {
            if other == id {
                continue;
            }
            let Some(b) = objects.iter().find(|object| object.id == other) else { continue };
            let mut delta = idx_a as i64 - sign_index(b.lon) as i64;
            if delta < 0 { delta += 12; }
            let asp = match delta {
                0 => 0,
                2 => 60,
                3 => 90,
                4 => 120,
                6 => 180,
                _ => continue,
            };
            rows.push(json!({"asp": asp, "id": other}));
        }
        out.insert(id.to_string(), Value::Array(rows));
    }
    Value::Object(out)
}

fn sign_index(lon: f64) -> usize {
    (lon.rem_euclid(360.0) / 30.0).floor() as usize % 12
}

/// Python `PerChart.getAspects()` / `getImmediateAspects()` / `getSignAspects()`.
fn grouped_aspects(objects: &[Value], lots: &[Value], virtual_points: bool, params: &Value) -> Value {
    let policy = OrbPolicy::from_params(params);
    let objs: Vec<Obj> = objects.iter().filter_map(Obj::from_value).collect();
    let lot_objs: Vec<Obj> = lots.iter().filter_map(Obj::from_value).collect();
    let target_ids: &[&str] = if virtual_points { &ALL_ASPECT_TARGETS } else { &ASPECT_TARGETS };
    let mut targets: Vec<Obj> = target_ids
        .iter()
        .filter_map(|id| objs.iter().find(|object| object.id == *id).cloned())
        .collect();
    if virtual_points {
        for id in crate::western_lots::LOT_IDS {
            if let Some(lot) = lot_objs.iter().find(|object| object.id == id) { targets.push(lot.clone()); }
        }
    }

    // normalAsp itemA = objlists + angles + pars + middle points, minus virtual
    // points and Arabic-part types. In our chart objects, pars are absent.
    let normal_candidates: Vec<Obj> = objs
        .iter()
        .filter(|object| (virtual_points || !VIRTUAL_POINTS.contains(&object.id.as_str())) && object.typ != "Arabic Part")
        .cloned()
        .collect();
    // immediateAsp itemA = objlists only (angles/pars/middle points appended to
    // `planets` are not part of this getter).
    let immediate_candidates: Vec<Obj> = normal_candidates
        .iter()
        .filter(|object| !MIDDLE_POINTS.contains(&object.id.as_str()) && !ANGLES.contains(&object.id.as_str()))
        .cloned()
        .collect();

    let mut normal = Map::new();
    let mut immediate = Map::new();
    for item in &normal_candidates {
        let mut buckets = empty_buckets();
        fill_buckets(item, &targets, &ASPECT_LIST, &policy, &mut buckets);
        let obvious = obvious_of(&buckets);
        buckets.insert("Obvious".into(), Value::Array(obvious));
        normal.insert(item.id.clone(), Value::Object(buckets));
    }
    for item in &immediate_candidates {
        let mut buckets = empty_buckets();
        fill_buckets(item, &targets, &MAJOR_ASPECTS, &policy, &mut buckets);
        let separations = sorted_by_orb(
            buckets.get("Separative").and_then(Value::as_array).cloned().unwrap_or_default(),
        );
        let mut applications =
            buckets.get("Applicative").and_then(Value::as_array).cloned().unwrap_or_default();
        applications.extend(
            buckets.get("Exact").and_then(Value::as_array).cloned().unwrap_or_default(),
        );
        let applications = sorted_by_orb(applications);
        // `getImmediateAspects` only emits a body when both ends exist.
        if let (Some(separation), Some(application)) = (separations.first(), applications.first()) {
            immediate.insert(
                item.id.clone(),
                json!([separation.clone(), application.clone()]),
            );
        }
    }

    json!({
        "normalAsp": Value::Object(normal),
        "immediateAsp": Value::Object(immediate),
        "signAsp": sign_aspects(&objs),
    })
}

fn house_array(chart: &Value) -> Result<&Vec<Value>, String> {
    chart["chart"]["houses"]
        .as_array()
        .ok_or_else(|| "dice: chart.houses 缺失".to_string())
}

/// The source `for hobj in self.perchart.chart.houses` loop, but iterated by
/// `House1..House12` id (the Python chart keeps that insertion order; our
/// engine output is sorted by longitude, and a cusp boundary must still pick
/// the same house).
fn house_index_of(houses: &[Value], lon: f64) -> Result<usize, String> {
    for (index, id) in HOUSE_IDS.iter().enumerate() {
        let Some(house) = houses.iter().find(|house| house["id"].as_str() == Some(id)) else {
            continue;
        };
        let (Some(cusp), Some(size)) = (house["lon"].as_f64(), house["size"].as_f64()) else {
            continue;
        };
        if (lon - cusp).rem_euclid(360.0) <= size {
            return Ok(index);
        }
    }
    Err(format!("dice: 没有宫位包含黄经 {lon}"))
}

/// flatlib `House.inHouse` for the clone's whole-sign houses.
fn house_contains(house: &Value, lon: f64, params: &Value) -> bool {
    let (Some(cusp), Some(size)) = (house["lon"].as_f64(), house["size"].as_f64()) else {
        return false;
    };
    let advance = params.get("houseCuspAdvance").and_then(|v| v.as_f64().or_else(|| v.as_str()?.parse().ok()))
        .filter(|v| [0.0, 1.0, 3.0, 5.0].contains(v)).unwrap_or(5.0);
    let offset = if house["hsys"] == "Whole Sign" { 0.0 } else { advance };
    (lon - (cusp - offset)).rem_euclid(360.0) < size
}

fn house_id_of(houses: &[Value], lon: f64, params: &Value) -> Option<String> {
    for id in HOUSE_IDS {
        let house = houses.iter().find(|house| house["id"].as_str() == Some(id))?;
        if house_contains(house, lon, params) {
            return Some(id.to_string());
        }
    }
    None
}

fn ascdiff(decl: f64, lat: f64) -> f64 {
    let delta = decl.to_radians();
    let phi = lat.to_radians();
    let x = delta.tan() * phi.tan();
    if x >= 1.0 {
        return 90.0;
    }
    if x <= -1.0 {
        return -90.0;
    }
    x.asin().to_degrees()
}

fn above_horizon(ra: f64, decl: f64, mc_ra: f64, lat: f64) -> bool {
    let d_arc = 180.0 + 2.0 * ascdiff(decl, lat);
    let dist = closest_distance(mc_ra, ra).abs();
    dist <= d_arc / 2.0 + 0.0003
}

fn recompute_diurnal(
    objects: &[Value],
    lat: f64,
    sect_buffer: Option<&str>,
) -> Result<bool, String> {
    let sun = objects
        .iter()
        .find(|object| object["id"].as_str() == Some("Sun"))
        .ok_or_else(|| "dice: 子盘缺少 Sun".to_string())?;
    let mc = objects
        .iter()
        .find(|object| object["id"].as_str() == Some("MC"))
        .ok_or_else(|| "dice: 子盘缺少 MC".to_string())?;
    let session = xuanyu_ephe::EphemerisSession::new(None)?;
    let sun_eq = session.transform_coordinates(
        sun["lon"].as_f64().unwrap_or(0.0),
        sun["lat"].as_f64().unwrap_or(0.0),
        -23.44,
    );
    let mc_ra = session.transform_coordinates(mc["lon"].as_f64().unwrap_or(0.0), 0.0, -23.44)[0];
    let geometric = above_horizon(sun_eq[0], sun_eq[1], mc_ra, lat);
    match sect_buffer {
        Some("ptolemy5") if !geometric => {
            let asc = objects
                .iter()
                .find(|object| object["id"].as_str() == Some("Asc"))
                .and_then(|object| object["lon"].as_f64())
                .ok_or_else(|| "dice: 子盘缺少 Asc".to_string())?;
            let sun_lon = sun["lon"].as_f64().unwrap_or(0.0);
            Ok(closest_distance(asc, sun_lon).abs() <= 5.0)
        }
        _ => Ok(geometric),
    }
}

fn validate_request(params: &Value) -> Result<(), String> {
    let obj = params
        .as_object()
        .ok_or_else(|| "dice: 请求必须是 JSON 对象".to_string())?;
    if let Some(key) = obj.keys().find(|key| !ALLOWED_KEYS.contains(&key.as_str())) {
        return Err(format!(
            "dice: 未支持的参数 {key}（原版该键会改变盘面，本端点不静默忽略）"
        ));
    }
    for key in ["date", "time", "zone"] {
        match params.get(key).and_then(Value::as_str) {
            Some(value) if !value.trim().is_empty() => {}
            _ => return Err(format!("dice: 缺少 {key}")),
        }
    }
    if params.get("lat").or_else(|| params.get("latitude")).is_none()
        || params.get("lon").or_else(|| params.get("longitude")).is_none()
    {
        return Err("dice: 缺少经纬度（lat/lon 或 latitude/longitude）".into());
    }
    // Validate date/time/zone/ad before touching the ephemeris, so malformed
    // input is a 400 rather than an engine 500.
    xuanyu_ephe::chart_parameters::chart_time(params)
        .map_err(|error| format!("dice: 起盘时间非法：{error}"))?;
    xuanyu_ephe::chart_parameters::coordinate(
        params.get("lat").or_else(|| params.get("latitude")),
        0.0,
        90.0,
    )
    .map_err(|error| format!("dice: 纬度非法：{error}"))?;
    xuanyu_ephe::chart_parameters::coordinate(
        params.get("lon").or_else(|| params.get("longitude")),
        0.0,
        180.0,
    )
    .map_err(|error| format!("dice: 经度非法：{error}"))?;
    let planet = params
        .get("planet")
        .and_then(Value::as_str)
        .ok_or_else(|| "dice: 缺少 planet".to_string())?;
    if !DICE_BODIES.contains(&planet) {
        return Err(format!("dice: 未知 planet {planet}"));
    }
    let sign = params
        .get("sign")
        .and_then(Value::as_str)
        .ok_or_else(|| "dice: 缺少 sign".to_string())?;
    if !SIGNS.contains(&sign) {
        return Err(format!("dice: 未知 sign {sign}"));
    }
    let house = params
        .get("house")
        .and_then(Value::as_i64)
        .ok_or_else(|| "dice: house 必须是 0..11 的整数".to_string())?;
    if !(0..=11).contains(&house) {
        return Err("dice: house 必须是 0..11 的整数".into());
    }
    if let Some(hsys) = params.get("hsys") {
        let value = hsys.as_i64().ok_or_else(|| "dice: hsys 必须是 0..24 的整数".to_string())?;
        if !(0..=24).contains(&value) {
            return Err("dice: hsys 必须是 0..24 的整数".into());
        }
    }
    Ok(())
}

/// Compute the original `/predict/dice` response:
/// `{chart, diceChart, planet, sign, house}`.
pub fn compute(params: &Value) -> Result<Value, String> {
    validate_request(params)?;
    let planet = params["planet"].as_str().unwrap().to_string();
    let sign = params["sign"].as_str().unwrap().to_string();
    let house = params["house"].as_i64().unwrap() as i64;
    let virtual_points = crate::western_objects::source_truthy(params.get("virtualPointReceiveAsp"));

    // The source PerChart does not read the dice UI's `tradition` key
    // (`self.tradition` stays False). Force it off so the background chart is
    // the complete object set, exactly like the source backend.
    let mut natal_params = params.clone();
    if let Some(obj) = natal_params.as_object_mut() {
        obj.remove("planet");
        obj.remove("sign");
        obj.remove("house");
        obj.remove("tradition");
        obj.remove("gpsLon");
        obj.remove("gpsLat");
    }
    let natal = compute_western_chart(&natal_params)?;
    let natal_chart = &natal["chart"];
    let natal_objects = natal_chart["objects"]
        .as_array()
        .ok_or_else(|| "dice: 本命盘缺少 objects".to_string())?;
    let planet_obj = natal_objects
        .iter()
        .find(|object| object["id"].as_str() == Some(planet.as_str()))
        .ok_or_else(|| format!("dice: 本命盘不包含 {planet}"))?;
    let signlon = planet_obj["signlon"]
        .as_f64()
        .ok_or_else(|| format!("dice: {planet} 缺少 signlon"))?;
    let sign_idx = SIGNS.iter().position(|value| *value == sign).unwrap();
    let newlon = sign_idx as f64 * 30.0 + signlon;

    let natal_houses = house_array(&natal)?;
    let hidx = house_index_of(natal_houses, newlon)? as i64;
    let delta = (hidx - house) as f64 * 30.0 + 360.0;

    // Aspect partners come from the *natal* getAspects() buckets. Virtual
    // points (nodes, Dark Moon, Purple Clouds) are receive-only in the source,
    // so they have no bucket and therefore no partners.
    let natal_lots = natal["lots"].as_array().cloned().unwrap_or_default();
    let natal_aspects = grouped_aspects(natal_objects, &natal_lots, virtual_points, params);
    let mut keep: Vec<String> = vec![planet.clone()];
    if virtual_points || !VIRTUAL_ITEM_A.contains(&planet.as_str()) {
        if let Some(buckets) = natal_aspects["normalAsp"].get(&planet).and_then(Value::as_object) {
            for bucket in ["Applicative", "Exact", "None", "Obvious", "Separative"] {
                if let Some(rows) = buckets.get(bucket).and_then(Value::as_array) {
                    for row in rows {
                        if let Some(id) = row["id"].as_str() {
                            if !ANGLES.contains(&id) && !crate::western_lots::LOT_IDS.contains(&id)
                                && !keep.iter().any(|value| value == id) {
                                keep.push(id.to_string());
                            }
                        }
                    }
                }
            }
        }
    }
    // clone() writes a `hid` key but PerChart reads `hsys`; the original
    // request's house system therefore remains in effect.
    let mut clone_params = natal_params.clone();
    clone_params["objlists"] = json!(keep);
    // PerChart.clone(..., needpars=False): the presence of this key makes the
    // lots section return [] (western_lots.rs mirrors the Python presence test).
    clone_params["needpars"] = json!(false);
    let mut dice = compute_western_chart(&clone_params)?;
    let topocentric_moon = if crate::western_objects::source_truthy(params.get("topocentricMoon")) {
        dice["chart"]["objects"].as_array().and_then(|objects| objects.iter().find(|object| object["id"] == "Moon")).cloned()
    } else { None };

    // Chart creates the midpoints from whichever component pairs exist even
    // if those derived points are not included in the original objlist.
    let keep_ids: Vec<String> = keep.clone();
    if let Some(objects) = dice["chart"]["objects"].as_array_mut() {
        objects.retain(|object| {
            object["id"]
                .as_str()
                .map(|id| keep_ids.iter().any(|value| value == id) || ANGLES.contains(&id) || MIDDLE_POINTS.contains(&id))
                .unwrap_or(false)
        });
    }

    // Relocate angles and cusps by delta, then the rolled planet to newlon
    // (NOT by delta — the source calls relocate(newlon)).
    if let Some(objects) = dice["chart"]["objects"].as_array_mut() {
        for object in objects.iter_mut() {
            let id = object["id"].as_str().unwrap_or("").to_string();
            if ANGLES.contains(&id.as_str()) {
                if let Some(lon) = object["lon"].as_f64() {
                    relocate(object, lon + delta);
                }
            }
        }
        if let Some(object) = objects
            .iter_mut()
            .find(|object| object["id"].as_str() == Some(planet.as_str()))
        {
            relocate(object, newlon);
        }
        // Source reinit calls _applyTopoMoon after relocating the rolled body.
        if let (Some(moon), Some(original)) = (objects.iter_mut().find(|object| object["id"] == "Moon"), topocentric_moon) {
            *moon = original;
        }
    }
    if let Some(houses) = dice["chart"]["houses"].as_array_mut() {
        for house in houses.iter_mut() {
            if let Some(lon) = house["lon"].as_f64() {
                relocate(house, lon + delta);
            }
        }
    }

    // reinit(): recompute sign/signlon/house/antiscia/su/mansion, then house
    // planets and rulers exactly like `setupPlanets`.
    let mut objects = dice["chart"]["objects"].as_array().cloned().unwrap_or_default();
    let mut houses_vec = dice["chart"]["houses"].as_array().cloned().unwrap_or_default();
    for object in objects.iter_mut() {
        let Some(lon) = object["lon"].as_f64() else { continue };
        relocate(object, lon);
        let (anti, canti) = calc_antiscia(normalize_deg(lon));
        object["antisciaPoint"] = anti;
        object["cantisciaPoint"] = canti;
        let id = object["id"].as_str().unwrap_or("");
        let initialized_middle = ["Saturn", "Mars", "Jupiter", "Venus"].iter().all(|id| keep_ids.iter().any(|value| value == id));
        if MIDDLE_POINTS.contains(&id) && !initialized_middle {
            if let Some(obj) = object.as_object_mut() { obj.remove("house"); }
        } else if let Some(house_id) = house_id_of(&houses_vec, lon, params) { object["house"] = json!(house_id); }
        object["su"] = json!(get_chinese_su(lon));
        object["mansion"] = get_arabic_mansion(lon);
        if object["type"].as_str() == Some("Planet") {
            let speed = object["lonspeed"].as_f64().unwrap_or(0.0);
            object["movedir"] = json!(if speed >= 0.0 { "Direct" } else { "Retrograde" });
        }
    }

    // setupPlanets: sidx = Asc sign index; House1 is the sign of Asc.
    let asc_lon = objects
        .iter()
        .find(|object| object["id"].as_str() == Some("Asc"))
        .and_then(|object| object["lon"].as_f64())
        .ok_or_else(|| "dice: 子盘缺少 Asc".to_string())?;
    let sidx = sign_index(asc_lon);
    let ruler_table = [
        ("Aries", "Mars", Some("Sun")),
        ("Taurus", "Venus", Some("Moon")),
        ("Gemini", "Mercury", None),
        ("Cancer", "Moon", Some("Jupiter")),
        ("Leo", "Sun", None),
        ("Virgo", "Mercury", Some("Mercury")),
        ("Libra", "Venus", Some("Saturn")),
        ("Scorpio", "Mars", None),
        ("Sagittarius", "Jupiter", None),
        ("Capricorn", "Saturn", Some("Mars")),
        ("Aquarius", "Saturn", None),
        ("Pisces", "Jupiter", Some("Venus")),
    ];
    let object_house: Vec<(String, String)> = objects
        .iter()
        .filter_map(|object| {
            Some((
                object["id"].as_str()?.to_string(),
                object["house"].as_str()?.to_string(),
            ))
        })
        .collect();
    for house in houses_vec.iter_mut() {
        house["planets"] = json!([]);
        house["exalt"] = Value::Null;
        // Whole-sign House(i+1) is the sign at Asc+i; the ruler is recomputed
        // from the *relocated* cusp sign (setupPlanets cycles from sidx).
        if let Some(index) = house["id"]
            .as_str()
            .and_then(|id| HOUSE_IDS.iter().position(|value| *value == id))
        {
            let sign = SIGNS[(sidx + index) % 12];
            let (_, ruler, _) = *ruler_table
                .iter()
                .find(|(name, _, _)| *name == sign)
                .unwrap();
            house["ruler"] = json!(ruler);
        }
    }
    for planet_id in ROSTER {
        let Some(object) = objects
            .iter_mut()
            .find(|object| object["id"].as_str() == Some(planet_id))
        else {
            continue;
        };
        object["ruleHouses"] = json!([]);
        if object.get("exaltHouse").is_some() {
            object.as_object_mut().unwrap().remove("exaltHouse");
        }
        let planet_house = object_house
            .iter()
            .find(|(id, _)| id == planet_id)
            .map(|(_, house)| house.clone());
        let mut ruled: Vec<String> = Vec::new();
        for i in 0..12 {
            let sign = SIGNS[(sidx + i) % 12];
            let house_id = HOUSE_IDS[i];
            let (_, ruler, exalt) = *ruler_table
                .iter()
                .find(|(name, _, _)| *name == sign)
                .unwrap();
            if let Some(house) =
                houses_vec.iter_mut().find(|house| house["id"].as_str() == Some(house_id))
            {
                if exalt == Some(planet_id) {
                    house["exalt"] = json!(planet_id);
                    object["exaltHouse"] = json!(house_id);
                }
                if ruler == planet_id {
                    ruled.push(house_id.to_string());
                    house["ruler"] = json!(planet_id);
                }
                if planet_house.as_deref() == Some(house_id) {
                    if let Some(list) = house["planets"].as_array_mut() {
                        list.push(json!(planet_id));
                    }
                }
            }
        }
        object["ruleHouses"] = json!(ruled);
    }

    // getChartObj() sorts both lists by longitude.
    objects.sort_by(|a, b| {
        a["lon"].as_f64().unwrap_or(f64::INFINITY)
            .total_cmp(&b["lon"].as_f64().unwrap_or(f64::INFINITY))
    });
    houses_vec.sort_by(|a, b| {
        a["lon"].as_f64().unwrap_or(f64::INFINITY)
            .total_cmp(&b["lon"].as_f64().unwrap_or(f64::INFINITY))
    });
    dice["chart"]["objects"] = Value::Array(objects);
    dice["chart"]["houses"] = Value::Array(houses_vec);

    // Recompute the clone's aspects (the source getChartObj calls getAspects on
    // the relocated perchart, not the natal table).
    let dice_objects = dice["chart"]["objects"]
        .as_array()
        .cloned()
        .unwrap_or_default();
    let mut internal_objects = dice_objects.clone();
    // PerChart injects Sun/Moon for calculations, then hides the injected
    // objects only when serializing the chart.
    for id in ["Sun", "Moon"] {
        if !internal_objects.iter().any(|object| object["id"] == id) {
            if let Some(object) = natal_objects.iter().find(|object| object["id"] == id) { internal_objects.push(object.clone()); }
        }
    }
    dice["aspects"] = grouped_aspects(&internal_objects, &[], virtual_points, params);
    // clone(needpars=False) → chart.pars is empty → getPars() returns [].
    dice["lots"] = json!([]);
    // PerChart's tradition is always False; the request key only selects the
    // dice roll pool on the UI side.
    if let Some(obj) = dice.get_mut("params").and_then(Value::as_object_mut) {
        obj.insert("tradition".into(), json!(false));
        obj.insert("hsys".into(), params.get("hsys").cloned().unwrap_or(json!(0)));
        // helper.getChartObj echoes the raw request geo/zone strings.
        if let Some(value) = params.get("lat").or_else(|| params.get("latitude")) {
            obj.insert("lat".into(), value.clone());
        }
        if let Some(value) = params.get("lon").or_else(|| params.get("longitude")) {
            obj.insert("lon".into(), value.clone());
        }
        if let Some(value) = params.get("zone") {
            obj.insert("zone".into(), value.clone());
        }
    }
    let sect_buffer = params.get("sectBuffer").and_then(Value::as_str);
    let lat = dice["chart"]["geo"]["lat"].as_f64().unwrap_or(0.0);
    // Apparent sect uses rise/set at the unchanged date and location even
    // after the dice chart's longitudes are relocated.
    let diurnal = if sect_buffer == Some("apparent") {
        natal["isDiurnal"].as_bool().ok_or("dice: 本命盘缺少昼夜判定")?
    } else { recompute_diurnal(&internal_objects, lat, sect_buffer)? };
    dice["isDiurnal"] = json!(diurnal);
    dice["chart"]["isDiurnal"] = json!(diurnal);
    // Recompute receptions/mutuals after relocating the rolled planet and
    // resolving the relocated chart's sect, matching PerChart.reinit() + getChartObj().
    let (dice_receptions, dice_mutuals) =
        crate::astro_engine::receptions_mutuals_with_sect(&internal_objects, &natal_params, diurnal);
    dice["receptions"] = dice_receptions;
    dice["mutuals"] = dice_mutuals;

    // The natal chart's `getAspects()` is grouped too, so the response chart
    // has the same shape as `/api/v1/calculate` (normalAsp is a body map).
    let mut chart = natal;
    // The reference supplies the same sect on the nested sky chart, where
    // the wheel reads it to select day/night rulers and bounds.
    chart["chart"]["isDiurnal"] = chart["isDiurnal"].clone();
    chart["aspects"] = natal_aspects;
    if let Some(obj) = chart.get_mut("params").and_then(Value::as_object_mut) {
        obj.insert("tradition".into(), json!(false));
        if let Some(value) = params.get("hsys") {
            obj.insert("hsys".into(), value.clone());
        }
        if let Some(value) = params.get("lat").or_else(|| params.get("latitude")) {
            obj.insert("lat".into(), value.clone());
        }
        if let Some(value) = params.get("lon").or_else(|| params.get("longitude")) {
            obj.insert("lon".into(), value.clone());
        }
        if let Some(value) = params.get("zone") {
            obj.insert("zone".into(), value.clone());
        }
    }

    Ok(json!({
        "chart": chart,
        "diceChart": dice,
        "planet": planet,
        "sign": sign,
        "house": house,
    }))
}

#[cfg(test)]
mod dice_tests {
    use super::*;

    fn base() -> Value {
        json!({
            "date": "1990-01-01",
            "time": "12:00:00",
            "zone": "+08:00",
            "lat": "31n14",
            "lon": "121e28",
            "hsys": 0,
            "zodiacal": 0,
            "planet": "Sun",
            "sign": "Gemini",
            "house": 4,
        })
    }

    fn obj<'a>(chart: &'a Value, id: &str) -> &'a Value {
        chart["chart"]["objects"]
            .as_array()
            .unwrap()
            .iter()
            .find(|object| object["id"].as_str() == Some(id))
            .unwrap_or_else(|| panic!("missing {id}"))
    }

    #[test]
    fn dice_rolls_planet_into_requested_sign_and_preserves_signlon() {
        let response = compute(&base()).unwrap();
        let natal_sun = obj(&response["chart"], "Sun");
        let dice_sun = obj(&response["diceChart"], "Sun");
        let signlon = natal_sun["signlon"].as_f64().unwrap();
        assert_eq!(dice_sun["sign"], json!("Gemini"));
        assert!((dice_sun["signlon"].as_f64().unwrap() - signlon).abs() < 1e-9);
        assert!((dice_sun["lon"].as_f64().unwrap() - (60.0 + signlon)).abs() < 1e-9);
        assert_eq!(response["planet"], json!("Sun"));
        assert_eq!(response["sign"], json!("Gemini"));
        assert_eq!(response["house"], json!(4));
    }

    #[test]
    fn dice_delta_is_whole_sign_and_moves_axes_and_all_cusps() {
        let response = compute(&base()).unwrap();
        let natal = &response["chart"];
        let dice = &response["diceChart"];
        let natal_house1 = natal["chart"]["houses"]
            .as_array()
            .unwrap()
            .iter()
            .find(|house| house["id"] == json!("House1"))
            .unwrap();
        let dice_house1 = dice["chart"]["houses"]
            .as_array()
            .unwrap()
            .iter()
            .find(|house| house["id"] == json!("House1"))
            .unwrap();
        let delta = (dice_house1["lon"].as_f64().unwrap()
            - natal_house1["lon"].as_f64().unwrap())
        .rem_euclid(360.0);
        assert!((delta % 30.0).abs() < 1e-9, "delta={delta} 必须是整宫倍数");
        for id in ANGLES {
            let before = obj(natal, id)["lon"].as_f64().unwrap();
            let after = obj(dice, id)["lon"].as_f64().unwrap();
            assert!(((after - before).rem_euclid(360.0) - delta).abs() < 1e-9, "{id}");
        }
        for (index, id) in HOUSE_IDS.iter().enumerate() {
            let before = natal["chart"]["houses"].as_array().unwrap()
                .iter().find(|house| house["id"] == json!(id)).unwrap()["lon"].as_f64().unwrap();
            let after = dice["chart"]["houses"].as_array().unwrap()
                .iter().find(|house| house["id"] == json!(id)).unwrap()["lon"].as_f64().unwrap();
            assert!(
                ((after - before).rem_euclid(360.0) - delta).abs() < 1e-9,
                "House{}",
                index + 1
            );
        }
    }

    fn source_aspect_within(planet: &str, a: f64, other: &str, b: f64) -> bool {
        let a_obj = Obj { id: planet.into(), lon: a, speed: 1.0, is_planet: true, typ: "Planet".into() };
        let b_obj = Obj { id: other.into(), lon: b, speed: 1.0, is_planet: true, typ: "Planet".into() };
        aspect_between(&a_obj, &b_obj, &OrbPolicy::from_params(&json!({})))
            .map(|(_, orb, _, _)| orb <= body_orb(planet))
            .unwrap_or(false)
    }

    #[test]
    fn dice_partner_subset_comes_from_natal_aspects_only() {
        let mut params = base();
        params["planet"] = json!("Moon");
        params["sign"] = json!("Scorpio");
        params["house"] = json!(2);
        let response = compute(&params).unwrap();
        let natal = &response["chart"];
        let dice = &response["diceChart"];
        let moon_lon = obj(natal, "Moon")["lon"].as_f64().unwrap();
        let ids: Vec<String> = dice["chart"]["objects"]
            .as_array()
            .unwrap()
            .iter()
            .filter_map(|object| object["id"].as_str().map(str::to_string))
            .collect();
        assert!(ids.contains(&"Moon".to_string()));
        assert!(ids.contains(&"Sun".to_string()), "本例 Sun 是 Moon 的相位伙伴");
        // Partner ids are a subset of the ten source targets; no angles/pars.
        for id in &ids {
            if id == "Moon" || id == "Sun" || ANGLES.contains(&id.as_str()) || MIDDLE_POINTS.contains(&id.as_str()) {
                continue;
            }
            assert!(ASPECT_TARGETS.contains(&id.as_str()), "unexpected partner {id}");
            let other_lon = obj(natal, id)["lon"].as_f64().unwrap();
            assert!(
                source_aspect_within("Moon", moon_lon, id, other_lon),
                "{id} 不是 Moon 的本命相位对象"
            );
        }
    }

    #[test]
    fn dice_node_roll_hides_injected_sun_and_moon_but_preserves_midpoint() {
        let mut params = base();
        params["planet"] = json!("North Node");
        params["sign"] = json!("Libra");
        params["house"] = json!(9);
        let response = compute(&params).unwrap();
        let dice = &response["diceChart"];
        let ids: Vec<String> = dice["chart"]["objects"]
            .as_array()
            .unwrap()
            .iter()
            .filter_map(|object| object["id"].as_str().map(str::to_string))
            .collect();
        let allowed = ["North Node", "MoonSun", "Asc", "MC", "Desc", "IC"];
        for id in &ids {
            assert!(allowed.contains(&id.as_str()), "虚点掷星不应纳入伙伴 {id}");
        }
        for id in allowed {
            assert!(ids.contains(&id.to_string()), "缺少 {id}");
        }
    }

    #[test]
    fn dice_rejects_missing_and_invalid_inputs() {
        for (key, value) in [
            ("date", Value::Null),
            ("time", Value::Null),
            ("zone", Value::Null),
            ("lat", Value::Null),
            ("lon", Value::Null),
            ("planet", json!("Ceres")),
            ("sign", json!("Ophiuchus")),
            ("house", json!(12)),
            ("house", json!(-1)),
        ] {
            let mut params = base();
            if value.is_null() {
                params.as_object_mut().unwrap().remove(key);
            } else {
                params[key] = value;
            }
            assert!(compute(&params).is_err(), "{key} 非法时必须拒绝");
        }
        let mut params = base();
        params["orbScale"] = json!(2);
        assert!(compute(&params).is_err(), "未知选项必须拒绝而非静默忽略");
    }

    #[test]
    fn dice_chart_has_twelve_houses_and_finite_longitudes() {
        let response = compute(&base()).unwrap();
        let dice = &response["diceChart"];
        let houses = dice["chart"]["houses"].as_array().unwrap();
        assert_eq!(houses.len(), 12);
        assert_eq!(dice["aspects"]["normalAsp"].as_object().unwrap().len() > 0, true);
        for object in dice["chart"]["objects"].as_array().unwrap() {
            assert!(object["lon"].as_f64().unwrap().is_finite());
            if object["type"] == json!("Planet") {
                assert!(object["house"].as_str().unwrap().starts_with("House"));
                assert!(!object["sign"].as_str().unwrap().is_empty());
            }
        }
    }
}
