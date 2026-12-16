//! germany — /germany/midpoint（`astropy/astrostudy/germany/midpoint.py:90-238` uranian=True 分支、
//! `houseframes.py:53-133`、`declination.py:66-152`）的 Rust 端口。
//!
//! 自 `crate::astro_derived` 提出；`SIGNS` 仍留在原文件共享。

use crate::astro_derived::SIGNS;
use crate::{map_arguments, ContractError, Validated};
use xuanyu_ephe::stable_order::{in_house_interval, near_midpoint, sort_number_then};
use serde_json::{json, Map, Value};
use std::cmp::Ordering;
/// `flatlib/const.py:LIST_URANIAN` = 8 颗汉堡学派虚星（Swiss body 40–47，同序）。
const LIST_URANIAN: [&str; 8] = [
    "Cupido", "Hades", "Zeus", "Kronos", "Apollon", "Admetos", "Vulcanus", "Poseidon",
];

/// `germany/midpoint.py:7-11 LIST_OBJ`（14 点，黑月/紫气在内）。
const MIDPOINT_OBJECTS: [&str; 14] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "North Node", "South Node", "Uranus", "Neptune", "Pluto",
    "Dark Moon", "Purple Clouds",
];

/// `germany/midpoint.py:32 BASIC_FIVE`（个人点容许度只用于这五个相位目标）。
const BASIC_FIVE: [&str; 5] = ["Asc", "MC", "Sun", "Moon", "North Node"];

/// `flatlib/const.py:LIST_MIDDLE_POINTS` —— 本身就是中点、不得再作为中点对来源。
const LIST_MIDDLE_POINTS: [&str; 3] = ["MoonSun", "SaturnMars", "JupiterVenus"];

use xuanyu_core::shared_primitives::{norm360 as norm, truthy_py as python_truthy};

fn python_float(value: &Value) -> Option<f64> {
    value.as_f64()
        .or_else(|| value.as_str().and_then(|s| s.trim().parse().ok()))
        .or_else(|| value.as_bool().map(|v| if v { 1.0 } else { 0.0 }))
}

/// Python `round(x, 4)`（银行家舍入；与 f64::round 的半数进位不同，此处按 half-to-even 实现）。
fn round4(x: f64) -> f64 {
    let scaled = x * 10_000.0;
    let rounded = if (scaled.fract().abs() - 0.5).abs() < 1e-9 {
        let floor = scaled.floor();
        if (floor as i64) % 2 == 0 {
            floor
        } else {
            floor + 1.0
        }
    } else {
        scaled.round()
    };
    rounded / 10_000.0
}

fn sign_of(lon: f64) -> (&'static str, f64) {
    let n = norm(lon);
    let idx = ((n / 30.0).floor() as usize).min(11);
    (SIGNS[idx], n % 30.0)
}

struct Point {
    id: String,
    lon: f64,
    lat: f64,
    ra: Option<f64>,
    decl: Option<f64>,
    lonspeed: Option<f64>,
}

fn points_of(chart: &Value) -> Vec<Point> {
    let mut out = Vec::new();
    if let Some(objects) = chart["chart"]["objects"].as_array() {
        for o in objects {
            let Some(id) = o["id"].as_str() else { continue };
            let Some(lon) = o["lon"].as_f64() else { continue };
            out.push(Point {
                id: id.to_string(),
                lon,
                lat: o["lat"].as_f64().unwrap_or(0.0),
                ra: o["ra"].as_f64(),
                decl: o["decl"].as_f64(),
                lonspeed: o["lonspeed"].as_f64(),
            });
        }
    }
    out
}

fn find<'a>(points: &'a [Point], id: &str) -> Option<&'a Point> {
    points.iter().find(|p| p.id == id)
}

fn tnp_points(session: &xuanyu_ephe::EphemerisSession, jd: f64, sidereal: bool) -> Vec<Point> {
    let base_flags = xuanyu_ephe::SWIEPH | xuanyu_ephe::SPEED;
    let flags = base_flags | if sidereal { xuanyu_ephe::SIDEREAL } else { 0 };
    let mut out = Vec::new();
    for (idx, name) in LIST_URANIAN.iter().enumerate() {
        let body = 40 + idx as i32; // Cupido=40 … Poseidon=47（Swiss 数值即原版 const 顺序）
        if let Ok(p) = session.planet(jd, body, flags) {
            // The source explicitly removes SIDEREAL for equatorial positions.
            let equatorial = session.planet(jd, body, base_flags | xuanyu_ephe::EQUATORIAL).ok();
            out.push(Point {
                id: (*name).to_string(),
                lon: p[0],
                lat: p[1],
                ra: equatorial.map(|position| position[0]),
                decl: equatorial.map(|position| position[1]),
                lonspeed: Some(p[3]),
            });
        }
    }
    out
}

struct DavisonPartner { jd: f64, lat: f64, lon: f64 }

// Resolve the other natal chart before holding the ephemeris session lock.
fn davison_partner(partner: &Value) -> Result<DavisonPartner, ContractError> {
    if !partner.is_object() || ["date", "time", "zone"].iter().any(|key|
        partner.get(*key).and_then(Value::as_str).map_or(true, |s| s.trim().is_empty()))
        || partner.get("lat").or_else(|| partner.get("latitude")).is_none()
        || partner.get("lon").or_else(|| partner.get("longitude")).is_none() {
        return Err(ContractError::InvalidInput);
    }
    let second = xuanyu_western::astro_engine::compute_western_chart(partner).map_err(ContractError::Engine)?;
    let jd_b = second["chart"]["date"]["jd"].as_f64()
        .ok_or_else(|| ContractError::Engine("叠盘人缺少儒略日".into()))?;
    let lat_b = xuanyu_ephe::chart_parameters::coordinate(partner.get("lat").or_else(|| partner.get("latitude")), 0.0, 90.0)
        .map_err(|_| ContractError::InvalidInput)?;
    let lon_b = xuanyu_ephe::chart_parameters::coordinate(partner.get("lon").or_else(|| partner.get("longitude")), 0.0, 180.0)
        .map_err(|_| ContractError::InvalidInput)?;
    Ok(DavisonPartner { jd: jd_b, lat: lat_b, lon: lon_b })
}

/// The reference Davison layer uses the exact UT midpoint and a short-arc
/// geographical midpoint. Its positions and Placidus axes are tropical,
/// independently of either natal chart's zodiac or house-system setting.
fn davison(session: &xuanyu_ephe::EphemerisSession, jd_a: f64, lat_a: f64, lon_a: f64,
    partner: DavisonPartner, include_tnp: bool) -> Value {
    let jd = (jd_a + partner.jd) / 2.0;
    let lat = (lat_a + partner.lat) / 2.0;
    let lon = (lon_a + ((partner.lon - lon_a + 180.0).rem_euclid(360.0) - 180.0) / 2.0 + 180.0)
        .rem_euclid(360.0) - 180.0;
    let mut points = Vec::new();
    let mut errors = Vec::new();
    let bodies = [("Sun",0), ("Moon",1), ("Mercury",2), ("Venus",3), ("Mars",4),
        ("Jupiter",5), ("Saturn",6), ("Uranus",7), ("Neptune",8), ("Pluto",9),
        ("North Node",10), ("South Node",10)];
    for (id, body) in bodies.into_iter().chain(LIST_URANIAN.iter().enumerate()
        .filter(|_| include_tnp).map(|(i, id)| (*id, 40 + i as i32))) {
        match session.planet(jd, body, xuanyu_ephe::SWIEPH | xuanyu_ephe::SPEED) {
            Ok(p) => {
                let longitude = norm(p[0] + if id == "South Node" { 180.0 } else { 0.0 });
                let (sign, signlon) = sign_of(longitude);
                points.push(json!({"id":id,"lon":longitude,"lat":p[1],"lonspeed":p[3],"sign":sign,"signlon":signlon}));
            }
            Err(error) => errors.push(json!({"id":id,"msg":error})),
        }
    }
    let mut angles = Map::new();
    match session.houses(jd, lat, lon, b'P', 0) {
        Ok(houses) => { angles.insert("Asc".into(), json!(norm(houses.angles[0]))); angles.insert("MC".into(), json!(norm(houses.angles[1]))); }
        Err(error) => errors.push(json!({"id":"angles","msg":error})),
    }
    let (year, month, day, hour, minute, second) = session.ut1_to_utc(jd, jd >= xuanyu_ephe::civil_calendar::GREG_START_JD);
    let year = xuanyu_ephe::civil_calendar::display_year(year);
    // Datetime.toCNString uses Swiss UT1→UTC and truncates fractional seconds.
    let utc = format!("{year:02}-{month:02}-{day:02} {hour:02}:{minute:02}:{:02}", second as u32);
    let mut result = json!({"jd":jd,"utc":utc,"lat":lat,"lon":lon,"points":points,"angles":angles});
    if !errors.is_empty() { result["errors"] = json!(errors); }
    result
}

/// `germany/midpoint.py:_getMidpointsUranian` —— 无序对各算一个短弧中点，按 lon 升序。
fn uranian_midpoints(objects: &[&Point], angles: &[&Point], tnps: &[Point]) -> Vec<Value> {
    let mut pool: Vec<&Point> = Vec::new();
    pool.extend(objects.iter().copied());
    pool.extend(angles.iter().copied());
    pool.extend(tnps.iter());
    let mut mids = Vec::new();
    for i in 0..pool.len() {
        for j in (i + 1)..pool.len() {
            let (a, b) = (pool[i], pool[j]);
            let mid = near_midpoint(a.lon, b.lon);
            let (sign, signlon) = sign_of(mid);
            mids.push(json!({
                "lon": mid,
                "signlon": signlon,
                "sign": sign,
                "idA": a.id,
                "idB": b.id,
            }));
        }
    }
    sort_number_then(mids, |row| row["lon"].as_f64().unwrap_or(0.0), |_, _| Ordering::Equal)
}

/// `germany/midpoint.py:_getAspectsUranian` —— 跨 0° 归一的合/刑/冲判定，orb 默认 1.0。
fn uranian_aspects(target: &Point, mids: &[Value], orb: f64) -> Vec<Value> {
    let mut out = Vec::new();
    for mid in mids {
        let mid_lon = mid["lon"].as_f64().unwrap_or(0.0);
        let mut d = (mid_lon - target.lon).abs() % 360.0;
        if d > 180.0 {
            d = 360.0 - d;
        }
        let (mut aspect, mut delta) = (-1.0_f64, 0.0_f64);
        if d < orb {
            aspect = 0.0;
            delta = d;
        } else if (d - 90.0).abs() < orb {
            aspect = 90.0;
            delta = (d - 90.0).abs();
        } else if (d - 180.0).abs() < orb {
            aspect = 180.0;
            delta = (d - 180.0).abs();
        }
        if aspect > -1.0 {
            out.push(json!({
                "idA": mid["idA"], "idB": mid["idB"],
                "aspect": aspect, "delta": delta,
            }));
        }
    }
    out
}

/// The reference uses each object's physical right ascension and declination.
/// Only objects without either coordinate fall back to their ecliptic position.
fn coordinate_midpoints(session: &xuanyu_ephe::EphemerisSession, jd: f64,
    sources: &[&Point], tnps: &[Point], coord: &str, orb: f64) -> Result<Value, ContractError> {
    let eps = session.planet(jd, -1, xuanyu_ephe::SWIEPH).map_err(ContractError::Engine)?[0];
    let points: Vec<(&str, f64)> = sources.iter().copied().chain(tnps.iter()).filter_map(|point| {
        let (ra, decl) = match (point.ra, point.decl) {
            (Some(ra), Some(decl)) => (ra, decl),
            _ => {
                let eq = session.transform_coordinates(point.lon, point.lat, -eps);
                (eq[0], eq[1])
            }
        };
        if !ra.is_finite() || !decl.is_finite() { return None; }
        let value = if coord == "ra" { norm(ra) } else { decl };
        Some((point.id.as_str(), value))
    }).collect();
    let mut mids: Vec<Value> = Vec::new();
    let mut contacts: Vec<Value> = Vec::new();
    for i in 0..points.len() {
        for j in i + 1..points.len() {
            let (a, va) = points[i];
            let (b, vb) = points[j];
            if coord == "decl" && matches!((a, b),
                ("North Node", "South Node") | ("South Node", "North Node") |
                ("Asc", "Desc") | ("Desc", "Asc") | ("MC", "IC") | ("IC", "MC")) {
                continue;
            }
            let value = if coord == "ra" { norm(near_midpoint(va, vb)) } else { (va + vb) / 2.0 };
            mids.push(json!({"idA":a,"idB":b,"value":value}));
            for &(id, v) in &points {
                if id == a || id == b { continue; }
                if coord == "ra" {
                    let d = (v - value).abs() % 360.0;
                    let d = if d > 180.0 { 360.0 - d } else { d };
                    for aspect in [0, 90, 180] {
                        let delta = (d - aspect as f64).abs();
                        if delta < orb {
                            contacts.push(json!({"idA":a,"idB":b,"id":id,"aspect":aspect,"delta":delta}));
                            break;
                        }
                    }
                } else {
                    let parallel = (v - value).abs();
                    let contra = (v + value).abs();
                    if parallel <= orb {
                        contacts.push(json!({"idA":a,"idB":b,"id":id,"aspect":"parallel","delta":parallel}));
                    } else if contra <= orb {
                        contacts.push(json!({"idA":a,"idB":b,"id":id,"aspect":"contraParallel","delta":contra}));
                    }
                }
            }
        }
    }
    mids.sort_by(|a,b| a["value"].as_f64().unwrap().total_cmp(&b["value"].as_f64().unwrap()));
    contacts.sort_by(|a,b| a["delta"].as_f64().unwrap().total_cmp(&b["delta"].as_f64().unwrap()));
    Ok(json!({"coord":coord,"midpoints":mids,"contacts":contacts}))
}

fn equal_cusps(first: f64) -> Vec<f64> {
    let f = norm(first);
    (0..12).map(|i| norm(f + 30.0 * i as f64)).collect()
}

/// `houseframes.py:_house_of` —— 按模 360 弧长判落宫，末宫兜底 12。
fn house_of(lon: f64, cusps: &[f64]) -> i64 {
    let l = norm(lon);
    for i in 0..12 {
        let a = cusps[i];
        let b = cusps[(i + 1) % 12];
        if in_house_interval(l, a, b) {
            return i as i64 + 1;
        }
    }
    12
}

fn placements(points: &[&Point], cusps: &[f64]) -> Value {
    let mut map = Map::new();
    for p in points {
        map.insert(p.id.clone(), json!(house_of(p.lon, cusps)));
    }
    Value::Object(map)
}

fn frame(cusps: &[f64], equal: bool, points: &[&Point], first: Option<f64>, tenth: Option<f64>) -> Value {
    let fc = first.map(norm).unwrap_or_else(|| norm(cusps[0]));
    let tc = tenth.map(norm).unwrap_or_else(|| norm(cusps[9]));
    json!({
        "cusps": cusps.iter().map(|c| norm(*c)).collect::<Vec<_>>(),
        "equal": equal,
        "firstCusp": fc,
        "tenthCusp": tc,
        "placements": placements(points, cusps),
    })
}

/// `/germany/midpoint`：midpoints + aspects + tnp + houseFrames + declination。
pub fn germany(v: &Validated) -> Result<Value, ContractError> {
    let mut args = map_arguments(v);
    let keys = ["davisonDate", "davisonTime", "davisonZone", "davisonLatitude", "davisonLongitude"];
    if keys.iter().any(|key| v.options.contains_key(*key)) {
        if !keys.iter().all(|key| v.options.contains_key(*key)) {
            return Err(ContractError::InvalidInput);
        }
        let opt = &v.options;
        args["davison"] = json!({
            "date": opt["davisonDate"], "time": opt["davisonTime"], "zone": opt["davisonZone"],
            "lat": crate::java_direction(opt["davisonLatitude"].as_f64().unwrap_or(0.0), true),
            "lon": crate::java_direction(opt["davisonLongitude"].as_f64().unwrap_or(0.0), false),
            "hsys": opt.get("davisonHsys").cloned().unwrap_or(json!(0)),
        });
    }
    if !v.options.is_empty() {
        return germany_java_flat(&args);
    }
    germany_flat(&args)
}

/// Original Python handler: chart settings are flat, missing inputs produce
/// a structured source error, and AD follows PerChart's Python conversion.
/// The existing `germany_flat` remains the workbench compatibility entry.
pub fn germany_python_flat(args: &Value) -> Result<Value, ContractError> {
    let source = args.as_object().ok_or(ContractError::InvalidInput)?;
    let missing: Vec<&str> = ["date", "time", "zone", "lat", "lon"].into_iter()
        .filter(|key| match source.get(*key) {
            None | Some(Value::Null) => true,
            Some(Value::String(value)) => value.trim().is_empty(),
            _ => false,
        }).collect();
    if !missing.is_empty() {
        return Ok(json!({"err":"missing_param", "missing":missing}));
    }

    // PerChart splits the date before it parses `ad`, so retain that error
    // ordering for a malformed calendar string.
    if let Some(date) = source.get("date").and_then(Value::as_str) {
        let slash_parts: Vec<_> = date.split('/').collect();
        let count = if slash_parts.len() == 1 { date.split('-').count() } else { slash_parts.len() };
        if count < 3 {
            return Ok(json!({"err":"compute_error", "detail":"list index out of range"}));
        }
    }

    let mut input = args.clone();
    input.as_object_mut().unwrap().remove("options");
    input["tradition"] = json!(false);
    input["predictive"] = json!(false);
    if let Err(detail) = xuanyu_ephe::chart_parameters::normalize_perchart_ad(&mut input) {
        return Ok(json!({"err":"compute_error", "detail":detail}));
    }
    xuanyu_ephe::chart_parameters::normalize_perchart_zodiacal(&mut input);
    let mut partner_error = None;
    if let Some(mut partner) = input.get("davison").filter(|value| value.is_object()).cloned() {
        partner.as_object_mut().unwrap().remove("options");
        partner["tradition"] = json!(false);
        partner["predictive"] = json!(false);
        match xuanyu_ephe::chart_parameters::normalize_perchart_ad(&mut partner) {
            Ok(()) => {
                xuanyu_ephe::chart_parameters::normalize_perchart_zodiacal(&mut partner);
                input["davison"] = partner;
            }
            Err(detail) => {
                input.as_object_mut().unwrap().remove("davison");
                partner_error = Some(detail);
            }
        }
    }
    match germany_flat(&input) {
        Ok(mut result) => {
            if let Some(detail) = partner_error { result["davisonError"] = json!(detail); }
            Ok(result)
        }
        // Unmapped engine failures remain native errors; do not fabricate a
        // Python detail string that was never observed from the source.
        Err(error) => Err(error),
    }
}

// GermanyTechController's TransData lookup consults the exact key and then
// the lowercase spelling, treating null as absent.
fn germany_java_value<'a>(source: &'a Map<String, Value>, key: &str) -> Option<&'a Value> {
    source.get(key).filter(|value| !value.is_null())
        .or_else(|| source.get(&key.to_lowercase()).filter(|value| !value.is_null()))
}

/// Original Java Controller whitelist and ConvertUtility coercions. The
/// returned value is the inner Python result; Java wire errors are intentionally
/// left to the caller's transport envelope.
pub fn germany_java_flat(args: &Value) -> Result<Value, ContractError> {
    let source = args.as_object().ok_or(ContractError::InvalidInput)?;
    let get = |key: &str| germany_java_value(source, key);
    let mut forwarded = Map::new();
    for key in ["date", "time", "zone", "lat", "lon"] {
        forwarded.insert(key.into(), get(key).ok_or(ContractError::InvalidInput)?.clone());
    }
    if let Some(value) = get("ad") {
        let ad = xuanyu_ephe::java_parameters::integer(Some(value), 1);
        forwarded.insert("ad".into(), json!(ad));
        if ad != 1 {
            let date = get("date").and_then(Value::as_str).map(str::to_owned)
                .unwrap_or_else(|| get("date").unwrap().to_string());
            if !date.starts_with('-') { forwarded.insert("date".into(), json!(format!("-{date}"))); }
        }
    } else if get("date").and_then(Value::as_str).is_some_and(|date| date.starts_with('-')) {
        forwarded.insert("ad".into(), json!(-1));
    }
    for key in ["hsys", "zodiacal"] {
        forwarded.insert(key.into(), json!(xuanyu_ephe::java_parameters::integer(get(key), 0)));
    }
    for key in ["strongRecption", "virtualPointReceiveAsp", "simpleAsp", "predictive", "southchart"] {
        forwarded.insert(key.into(), json!(xuanyu_ephe::java_parameters::boolean(get(key), false)));
    }
    forwarded.insert("tradition".into(), json!(false));
    if let Some(value) = get("strictFactors") {
        forwarded.insert("strictFactors".into(), json!(xuanyu_ephe::java_parameters::boolean(Some(value), false)));
    }
    if get("gpsLat").is_some() {
        forwarded.insert("gpsLat".into(), get("gpsLat").unwrap().clone());
        forwarded.insert("gpsLon".into(), get("gpsLon").cloned().unwrap_or(Value::Null));
    }
    const JAVA_KEYS: &[&str] = &[
        "siderealAyanamsa", "orb", "personalOrb", "school", "frames", "declination", "davison",
        "termsVariant", "geminiBoundEmended", "leoBoundFirst", "triplicity", "lotReversal", "westNodeType", "sectBuffer", "sunriseMode",
        "houseCuspAdvance", "cazimiOrb", "combustOrb", "underBeamsOrb", "vocMode", "vocIncludeOuter",
        "starOrb", "starOrbMode", "antisciaOrb", "viaCombustaVariant", "lotsDocReverse", "nodeExaltation",
        "combustOwnChariotExempt", "westLilithType", "topocentricMoon", "stationMarking", "hermeticLotsReversal",
        "erosConstruction", "lotFortuneVariant", "lotFatherCombustAlt", "lotProjection", "dignityDebilities", "almutenTripMode",
        "planetaryHourMethod", "orbSystem", "luminaryOrbBonus", "aspectIncludeCusps", "aspectIncludeLots", "aspectIncludeMidpoints",
        "solarReturnVariant", "returnLatitudeMode", "customTermsDay", "customTermsNight", "userAyanT0", "userAyanDeg", "vulcanCalc", "orbs", "orbScale",
    ];
    for key in JAVA_KEYS {
        if let Some(value) = get(key) { forwarded.insert((*key).into(), value.clone()); }
    }
    if let Some(value) = get("mpCoord") {
        let value = value.as_str().map(str::to_owned).unwrap_or_else(|| value.to_string());
        forwarded.insert("mpCoord".into(), json!(value));
    }
    let result = germany_python_flat(&Value::Object(forwarded))?;
    if let Some(error) = result.get("err").and_then(Value::as_str) {
        return Err(ContractError::Engine(error.into()));
    }
    Ok(result)
}

/// Full original-endpoint parameters for the auxiliary workbench, including
/// the extended house systems and coordinate choices omitted by the legacy form.
pub fn germany_flat(args: &Value) -> Result<Value, ContractError> {
    if !args.is_object() || ["date", "time", "zone"].iter().any(|key|
        args.get(*key).and_then(Value::as_str).map_or(true, |s| s.trim().is_empty()))
        || args.get("lat").or_else(|| args.get("latitude")).is_none()
        || args.get("lon").or_else(|| args.get("longitude")).is_none() {
        return Err(ContractError::InvalidInput);
    }
    let chart = xuanyu_western::astro_engine::compute_western_chart(&args).map_err(ContractError::Engine)?;
    let jd = chart["chart"]["date"]["jd"]
        .as_f64()
        .ok_or_else(|| ContractError::Engine("星盘缺少儒略日".into()))?;
    // 旧核心（Java BFF）传给核心的经纬度是**弧分级字符串**（`39n54` / `151e13`），不是原始十进制：
    // 实测 b08(lon 151.21→151°13′=151.2166667)、b10(lon −0.13→0°08′W=−0.1333333) 用原始十进制时
    // `swe_houses_ex('X')` 的 12 个 cusp 分别偏 −0.0061…−0.0073° / +0.0032…+0.0034°；
    // 改用 `args`（`map_arguments` = `java_args` 的弧分串口径）后与金标 12/12 逐位相符。
    // 口径来源：`web/src-tauri/src/chart_parameters.rs:285 coordinate(value, default, maximum)`。
    let lat = xuanyu_ephe::chart_parameters::coordinate(args.get("lat").or_else(|| args.get("latitude")), 0.0, 90.0)
        .map_err(|_| ContractError::InvalidInput)?;
    let lon = xuanyu_ephe::chart_parameters::coordinate(args.get("lon").or_else(|| args.get("longitude")), 0.0, 180.0)
        .map_err(|_| ContractError::InvalidInput)?;

    let school = args.get("school").and_then(Value::as_str).unwrap_or("classic").trim();
    let include_tnp = school != "cosmo";
    let default_orb = if include_tnp { 1.0 } else { 1.5 };
    let orb = args.get("orb").and_then(python_float)
        .filter(|v| *v > 0.0 && *v <= 10.0).unwrap_or(default_orb);
    let personal_orb = args.get("personalOrb").and_then(python_float)
        .filter(|v| *v > 0.0 && *v <= 30.0);
    let strict_factors = args.get("strictFactors").map(python_truthy).unwrap_or(false);
    let include_frames = args.get("frames").map(python_truthy).unwrap_or(true);
    let include_declination = args.get("declination").map(python_truthy).unwrap_or(true);

    let all_points = points_of(&chart);
    let angle_ids = ["Asc", "Desc", "MC", "IC"];
    let angles: Vec<&Point> = angle_ids
        .iter()
        .filter_map(|id| find(&all_points, id))
        .collect();
    let objects_all: Vec<&Point> = all_points
        .iter()
        .filter(|p| !angle_ids.contains(&p.id.as_str()))
        .collect();

    let davison_input = args.get("davison").filter(|v| v.is_object()).map(davison_partner);
    let sidereal = xuanyu_ephe::chart_parameters::is_sidereal(args);
    let mode = sidereal.then(|| xuanyu_ephe::chart_parameters::ayanamsa(args).1);
    let session = xuanyu_ephe::EphemerisSession::new(mode).map_err(ContractError::Engine)?;
    let tnps = if include_tnp { tnp_points(&session, jd, sidereal) } else { Vec::new() };

    // ① 中点：来源 = LIST_OBJ(14) + Asc/MC + 8 TNP（uranian=True 分支，含 TNP）。
    let mut sources: Vec<&Point> = Vec::new();
    for id in MIDPOINT_OBJECTS {
        if strict_factors && ["Dark Moon", "Purple Clouds"].contains(&id) { continue; }
        if let Some(p) = find(&all_points, id) {
            if !LIST_MIDDLE_POINTS.contains(&p.id.as_str()) {
                sources.push(p);
            }
        }
    }
    for id in ["Asc", "MC"] {
        if let Some(p) = find(&all_points, id) {
            sources.push(p);
        }
    }
    let mids = uranian_midpoints(&sources, &[], &tnps);

    // ② 相位：仅 Basic Five 目标使用显式 personalOrb，其他目标使用普通 orb。
    let mut aspects = Map::new();
    let mut targets: Vec<&Point> = angles.clone();
    targets.extend(objects_all.iter().copied());
    targets.extend(tnps.iter());
    for target in &targets {
        if strict_factors && ["Dark Moon", "Purple Clouds"].contains(&target.id.as_str()) { continue; }
        let target_orb = if BASIC_FIVE.contains(&target.id.as_str()) { personal_orb.unwrap_or(orb) } else { orb };
        let list = uranian_aspects(target, &mids, target_orb);
        if !list.is_empty() {
            aspects.insert(target.id.clone(), Value::Array(list));
        }
    }

    // ③ TNP 明细（原版 tnp 字段集）。
    let tnp_rows: Vec<Value> = tnps
        .iter()
        .map(|p| {
            let (sign, signlon) = sign_of(p.lon);
            json!({
                "id": p.id, "lon": p.lon, "lat": p.lat,
                "lonspeed": p.lonspeed, "sign": sign, "signlon": signlon,
            })
        })
        .collect();

    // ④ 六大宫框：只在请求启用时计算；点集随流派和严格因子设置变化。
    let house_frames = if include_frames {
        let aries_point = Point { id: "AriesPoint".into(), lon: 0.0, lat: 0.0, ra: None, decl: None, lonspeed: None };
        let mut frame_points: Vec<&Point> = sources.clone();
        frame_points.extend(tnps.iter());
        frame_points.push(&aries_point);

        let houses = session
            .houses(jd, lat, lon, b'X', 0)
            .map_err(ContractError::Engine)?;
        let mer_cusps: Vec<f64> = houses.cusps.iter().take(12).map(|c| norm(*c)).collect();
        let east_point = norm(houses.angles[4]);
        let meridian_mc = norm(houses.angles[1]);
        let vertex = norm(houses.angles[3]);
        let asc_lon = find(&all_points, "Asc").map(|p| p.lon);

        let mut frames = Map::new();
        frames.insert(
            "meridian".into(),
            frame(&mer_cusps, false, &frame_points, Some(east_point), Some(meridian_mc)),
        );
        let asc_first = asc_lon.unwrap_or(east_point);
        frames.insert(
            "ascendant".into(),
            frame(&equal_cusps(asc_first), true, &frame_points, Some(asc_first), None),
        );
        if let Some(sun) = find(&all_points, "Sun") {
            frames.insert(
                "sun".into(),
                frame(&equal_cusps(sun.lon - 90.0), true, &frame_points, Some(sun.lon - 90.0), None),
            );
        }
        if let Some(moon) = find(&all_points, "Moon") {
            frames.insert(
                "moon".into(),
                frame(&equal_cusps(moon.lon + 90.0), true, &frame_points, Some(moon.lon + 90.0), None),
            );
        }
        if let Some(node) = find(&all_points, "North Node") {
            frames.insert(
                "node".into(),
                frame(&equal_cusps(node.lon), true, &frame_points, Some(node.lon), None),
            );
        }
        frames.insert(
            "earth".into(),
            frame(&equal_cusps(180.0), true, &frame_points, Some(180.0), None),
        );
        Some(json!({
            "frames": Value::Object(frames),
            "eastPoint": east_point,
            "vertex": vertex,
            "mc": meridian_mc,
            "asc": asc_lon,
        }))
    } else { None };

    // ⑤ 赤纬平行/反平行：10 行星 + 南北交 + 8 TNP；四轴不入；round(...,4)。
    let declination = if include_declination {
        let decl_objects: [&str; 12] = [
            "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus",
            "Neptune", "Pluto", "North Node", "South Node",
        ];
        let mut decls: Vec<(String, f64)> = Vec::new();
        for id in decl_objects {
            if let Some(p) = find(&all_points, id) {
                if let Some(d) = p.decl {
                    if d.is_finite() {
                        decls.push((p.id.clone(), d));
                    }
                }
            }
        }
        // v3.14 reads the ephemeris object's true equatorial declination,
        // using the same date and equatorial flags as the natal planets.
        for p in &tnps {
            if let Some(decl) = p.decl.filter(|value| value.is_finite()) {
                decls.push((p.id.clone(), decl));
            }
        }
        let mut parallel = Vec::new();
        let mut contra = Vec::new();
        for i in 0..decls.len() {
            for j in (i + 1)..decls.len() {
                let (ida, da) = (&decls[i].0, decls[i].1);
                let (idb, db) = (&decls[j].0, decls[j].1);
                if matches!((ida.as_str(), idb.as_str()),
                    ("North Node", "South Node") | ("South Node", "North Node")) { continue; }
                if da * db > 0.0 {
                    let delta = (da - db).abs();
                    if delta <= orb {
                        parallel.push(json!({
                            "a": ida, "b": idb,
                            "decA": round4(da), "decB": round4(db), "delta": round4(delta),
                        }));
                    }
                } else {
                    let delta = (da.abs() - db.abs()).abs();
                    if delta <= orb {
                        contra.push(json!({
                            "a": ida, "b": idb,
                            "decA": round4(da), "decB": round4(db), "delta": round4(delta),
                        }));
                    }
                }
            }
        }
        let mut decl_map = Map::new();
        for (id, d) in &decls {
            decl_map.insert(id.clone(), json!(round4(*d)));
        }
        Some(json!({
            "parallel": parallel,
            "contraParallel": contra,
            "decls": Value::Object(decl_map),
        }))
    } else { None };

    let mut result = json!({
        "midpoints": mids,
        "aspects": Value::Object(aspects),
        "tnp": tnp_rows,
    });
    if let Some(frames) = house_frames { result["houseFrames"] = frames; }
    if let Some(decls) = declination { result["declination"] = decls; }
    if let Some(coord @ ("ra" | "decl")) = args.get("mpCoord").and_then(Value::as_str) {
        result["coordMidpoints"] = coordinate_midpoints(&session, jd, &sources, &tnps, coord, orb)?;
    }
    if let Some(partner) = davison_input {
        match partner {
            Ok(value) => result["davison"] = davison(&session, jd, lat, lon, value, include_tnp),
            Err(error) => result["davisonError"] = json!(format!("{error:?}")),
        }
    }
    Ok(result)
}

#[cfg(test)]
#[path = "../../../tests/support/germany_current_source.rs"]
mod germany_current_source;

#[cfg(test)]
mod tests {
    use super::germany_current_source::{apply_v315_changes, v315_changes};
    #[test]
    fn germany_v315_opposite_midpoint_keeps_the_lower_longitude() {
        let point = |id: &str, lon| super::Point {
            id: id.to_owned(), lon, lat: 0.0, ra: None, decl: None, lonspeed: None,
        };
        for offset in [-1e-11, 0.0, 1e-11] {
            let a = point("North Node", 20.0);
            let b = point("South Node", 200.0 + offset);
            for order in [[&a, &b], [&b, &a]] {
                let rows = super::uranian_midpoints(&order, &[], &[]);
                assert!((rows[0]["lon"].as_f64().unwrap() - 110.0).abs() < 1e-10);
            }
        }
    }

    #[test]
    fn germany_v315_midpoint_ties_keep_generation_order() {
        let point = |id: &str, lon| super::Point {
            id: id.to_owned(), lon, lat: 0.0, ra: None, decl: None, lonspeed: None,
        };
        let a = point("Sun", 10.0);
        let b = point("Moon", 20.0 + 1e-11);
        let c = point("Mars", 20.0);
        let rows = super::uranian_midpoints(&[&a, &b, &c], &[], &[]);
        assert_eq!(rows[0]["idB"], "Moon");
        assert_eq!(rows[1]["idB"], "Mars");
    }

    #[test]
    fn germany_v315_house_cusp_rounding_keeps_the_starting_house() {
        let cusps = super::equal_cusps(0.0);
        assert_eq!(super::house_of(360.0 - 1e-11, &cusps), 1);
        assert_eq!(super::house_of(30.0 - 1e-11, &cusps), 2);
        assert_eq!(super::house_of(29.999, &cusps), 1);
    }

    fn germany_current_reference() -> serde_json::Value {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/test-data/backend-germany-sidereal-original.json");
        let source = std::fs::read_to_string(path).expect("record current Germany reference first");
        let mut fixture: serde_json::Value = serde_json::from_str(&source).expect("current Germany reference JSON");
        for case in fixture["cases"].as_array_mut().unwrap() {
            let name = case["name"].as_str().unwrap().to_owned();
            apply_v315_changes("source", &name, &mut case["expected"]);
        }
        fixture
    }

    /// Compare every field, array item and numeric value, allowing only
    /// cross-build Swiss floating-point rounding at the documented tolerance.
    fn assert_tree(actual: &serde_json::Value, expected: &serde_json::Value, path: &str, tolerance: f64) {
        use serde_json::Value;
        match (actual, expected) {
            (Value::Number(a), Value::Number(b)) => {
                let (a, b) = (a.as_f64().unwrap(), b.as_f64().unwrap());
                assert!((a - b).abs() <= tolerance, "{path}: {a} != reference {b}");
            }
            (Value::Array(a), Value::Array(b)) => {
                assert_eq!(a.len(), b.len(), "{path}: array length");
                for (i, (actual, expected)) in a.iter().zip(b).enumerate() {
                    assert_tree(actual, expected, &format!("{path}/{i}"), tolerance);
                }
            }
            (Value::Object(a), Value::Object(b)) => {
                assert_eq!(a.len(), b.len(), "{path}: object key count");
                for (key, expected) in b {
                    let actual = a.get(key).unwrap_or_else(|| panic!("{path}: missing {key}"));
                    assert_tree(actual, expected, &format!("{path}/{key}"), tolerance);
                }
            }
            _ => assert_eq!(actual, expected, "{path}"),
        }
    }

    fn assert_reference_tree(actual: &serde_json::Value, expected: &serde_json::Value, path: &str) {
        assert_tree(actual, expected, path, 1e-7);
    }

    fn germany_raw_protocol_fixture() -> serde_json::Value {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/test-data/backend-germany-raw-protocol-original.json");
        let source = std::fs::read_to_string(path).expect("record the raw Python Germany source first");
        let fixture: serde_json::Value = serde_json::from_str(&source).expect("valid Germany raw protocol fixture");
        assert_eq!(fixture["cases"].as_array().unwrap().len(), 12, "all source requests must be preserved");
        fixture
    }

    fn compare_germany_raw_protocol(names: &[&str]) {
        let fixture = germany_raw_protocol_fixture();
        let cases = fixture["cases"].as_array().unwrap();
        for name in names {
            let matches: Vec<_> = cases.iter().filter(|case| case["name"].as_str() == Some(*name)).collect();
            assert_eq!(matches.len(), 1, "source case {name} must be unique");
            let case = matches[0];
            let actual = super::germany_python_flat(&case["request"])
                .unwrap_or_else(|error| panic!("{name}: raw source succeeded, native failed: {error:?}"));
            let mut expected = case["expected"].clone();
            apply_v315_changes("rawPython", name, &mut expected);
            assert_reference_tree(&actual, &expected, name);
        }
    }

    #[test]
    fn germany_raw_protocol_ignores_nested_options_on_each_chart() {
        compare_germany_raw_protocol(&["nested-zodiac", "nested-objects", "nested-house",
            "historic-nested-ad", "nested-partner-ad"]);
    }

    #[test]
    fn germany_raw_protocol_keeps_top_level_chart_settings() {
        compare_germany_raw_protocol(&["baseline", "no-house", "top-sidereal", "top-sidereal-nested"]);
    }

    #[test]
    fn germany_raw_protocol_coerces_python_ad_number_and_boolean() {
        compare_germany_raw_protocol(&["historic-ad-false", "historic-ad-float", "historic-ad-integer"]);
    }

    #[test]
    fn germany_workbench_keeps_interpreting_nested_chart_settings() {
        let fixture = germany_raw_protocol_fixture();
        let cases = fixture["cases"].as_array().unwrap();
        let request = |name: &str| &cases.iter().find(|case| case["name"].as_str() == Some(name)).unwrap()["request"];
        let baseline = super::germany_flat(request("baseline")).unwrap();
        let nested = super::germany_flat(request("nested-zodiac")).unwrap();
        assert_ne!(nested["midpoints"], baseline["midpoints"],
            "the workbench continues to apply its nested sidereal option");
    }

    fn compare_germany_raw_protocol_errors(names: &[&str]) {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/test-data/backend-germany-raw-errors-original.json");
        let text = std::fs::read_to_string(path).expect("record raw Python Germany errors first");
        let fixture: serde_json::Value = serde_json::from_str(&text).expect("valid Python error fixture");
        let cases = fixture["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 14, "all independently recorded error inputs must remain covered");
        for name in names {
            let matches: Vec<_> = cases.iter().filter(|case| case["name"].as_str() == Some(*name)).collect();
            assert_eq!(matches.len(), 1, "source case {name} must be unique");
            let case = matches[0];
            let actual = super::germany_python_flat(&case["request"])
                .unwrap_or_else(|error| serde_json::json!({"nativeError": format!("{error:?}")}));
            assert_reference_tree(&actual, &case["expected"], name);
        }
    }

    #[test]
    fn germany_raw_protocol_errors_missing_or_empty_parameters() {
        compare_germany_raw_protocol_errors(&["empty", "missing-date", "missing-time",
            "missing-zone", "missing-lat", "missing-lon", "missing-multiple",
            "null-date", "blank-lat", "coordinate-aliases"]);
    }

    #[test]
    fn germany_raw_protocol_errors_invalid_date_and_era() {
        compare_germany_raw_protocol_errors(&["invalid-ad-string", "invalid-ad-decimal-string",
            "invalid-ad-null", "invalid-date-format"]);
    }

    #[test]
    fn germany_java_protocol_matches_controller_normalization() {
        use std::io::Read;
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/test-data/backend-germany-java-protocol-candidate.json.gz");
        let mut text = String::new();
        flate2::read::GzDecoder::new(std::fs::File::open(path).expect("record Java Germany candidate first"))
            .read_to_string(&mut text).unwrap();
        let fixture: serde_json::Value = serde_json::from_str(&text).unwrap();
        assert_eq!(fixture["sourceBuildVerified"], false, "runtime build identity must remain explicit");
        let cases = fixture["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 9, "all recorded Java controller inputs must be covered");
        for case in cases {
            let id = case["id"].as_str().unwrap();
            let request: serde_json::Value = serde_json::from_str(case["requestJson"].as_str().unwrap()).unwrap();
            let actual = super::germany_java_flat(&request)
                .unwrap_or_else(|error| panic!("{id}: Java candidate succeeded, native failed: {error:?}"));
            let mut expected = case["expected"].clone();
            apply_v315_changes("java", id, &mut expected);
            assert_reference_tree(&actual, &expected, id);
        }
    }

    #[test]
    fn germany_java_protocol_errors_and_fallback_preserve_inner_outcome() {
        use std::io::Read;
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/test-data/backend-germany-java-errors-candidate.json.gz");
        let mut text = String::new();
        flate2::read::GzDecoder::new(std::fs::File::open(path).expect("record Java Germany error wires first"))
            .read_to_string(&mut text).unwrap();
        let fixture: serde_json::Value = serde_json::from_str(&text).unwrap();
        assert_eq!(fixture["sourceBuildVerified"], false, "runtime build identity must remain explicit");
        let cases = fixture["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 12, "all recorded Java wire inputs must remain covered");
        for case in cases {
            let id = case["id"].as_str().unwrap();
            let request: serde_json::Value = serde_json::from_str(case["requestJson"].as_str().unwrap()).unwrap();
            let mut expected = case["expected"].clone();
            apply_v315_changes("javaWire", id, &mut expected);
            let actual = super::germany_java_flat(&request);
            if expected["ResultCode"] == 0 {
                // A successful controller response can contain either the
                // complete Python chart or its structured inner error.
                let actual = actual.unwrap_or_else(|error| panic!("{id}: source returned inner Result but native failed: {error:?}"));
                assert_reference_tree(&actual, &expected["Result"], id);
            } else {
                // Controller-level errors belong to the transport layer;
                // this test requires failure, not a fabricated success body.
                assert!(actual.is_err(), "{id}: Java rejected request, native returned {actual:?}");
            }
        }
    }

    #[test]
    fn germany_current_reference_tnp_tropical_and_sidereal() {
        let fixture = germany_current_reference();
        let cases = fixture["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 41);
        let mut checked = 0;
        for case in cases.iter().filter(|case| matches!(case["name"].as_str(),
            Some("tropical" | "sidereal-lahiri" | "sidereal-raman" | "sidereal-user" |
                "legacy-b01-sid" | "legacy-b08-h2-sid"))) {
            checked += 1;
            let name = case["name"].as_str().unwrap();
            let actual = super::germany_flat(&case["request"]).unwrap();
            let expected = &case["expected"]["tnp"];
            assert_eq!(expected.as_array().unwrap().len(), 8, "{name}");
            assert_reference_tree(&actual["tnp"], expected, &format!("{name}/tnp"));
        }
        assert_eq!(checked, 6, "four zodiac modes plus both historical sidereal inputs");
    }

    #[test]
    fn germany_current_reference_complete_midpoint_aspects() {
        let fixture = germany_current_reference();
        let cases = fixture["cases"].as_array().unwrap();
        let mut checked = 0;
        for case in cases.iter().filter(|case| matches!(case["name"].as_str(),
            Some("tropical" | "sidereal-user" | "legacy-b01-sid" | "legacy-b08-h2-sid"))) {
            checked += 1;
            let name = case["name"].as_str().unwrap();
            let actual = super::germany_flat(&case["request"]).unwrap();
            for field in ["midpoints", "aspects"] {
                assert_reference_tree(&actual[field], &case["expected"][field], &format!("{name}/{field}"));
            }
        }
        assert_eq!(checked, 4, "two baseline charts plus both historical sidereal inputs");
    }

    #[test]
    fn germany_current_reference_legacy_sidereal_full_response() {
        let fixture = germany_current_reference();
        let cases = fixture["cases"].as_array().unwrap();
        let mut checked = 0;
        for case in cases.iter().filter(|case| matches!(case["name"].as_str(),
            Some("legacy-b01-sid" | "legacy-b08-h2-sid"))) {
            checked += 1;
            let name = case["name"].as_str().unwrap();
            let valid = crate::validate(&case["legacyRequest"]).unwrap();
            assert_eq!(crate::map_arguments(&valid), case["request"], "{name}: input mapping");
            let actual = crate::calculate_legacy_at(&valid, crate::goldens::REPLAY_TODAY).unwrap();
            assert_reference_tree(&actual, &case["expected"], name);
        }
        assert_eq!(checked, 2, "both original legacy requests must remain covered");
    }

    #[test]
    fn germany_current_reference_sidereal_equatorial_midpoints() {
        let fixture = germany_current_reference();
        let cases = fixture["cases"].as_array().unwrap();
        let mut checked = 0;
        for case in cases.iter().filter(|case| matches!(case["name"].as_str(),
            Some("legacy-coord-sidereal_decl" | "sidereal-ra"))) {
            checked += 1;
            let name = case["name"].as_str().unwrap();
            let actual = super::germany_flat(&case["request"]).unwrap();
            assert_reference_tree(&actual["coordMidpoints"], &case["expected"]["coordMidpoints"], name);
        }
        assert_eq!(checked, 2, "old declination request and same-input right ascension");
    }

    #[test]
    fn germany_current_reference_options_complete_responses() {
        let fixture = germany_current_reference();
        let cases = fixture["cases"].as_array().unwrap();
        let mut checked = 0;
        for case in cases.iter().filter(|case| case["name"].as_str()
            .is_some_and(|name| name.starts_with("legacy-options-"))) {
            checked += 1;
            let name = case["name"].as_str().unwrap();
            let actual = super::germany_flat(&case["request"]).unwrap();
            assert_reference_tree(&actual, &case["expected"], name);
        }
        assert_eq!(checked, 4, "all four original option inputs");
    }

    #[test]
    fn germany_declination_matches_independent_v314_reference() {
        let fixture: serde_json::Value = serde_json::from_str(include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"), "/test-data/germany-declination-v314.json"
        ))).unwrap();
        for case in fixture["cases"].as_array().unwrap() {
            let actual = super::germany_flat(&case["params"]).unwrap();
            let id = case["id"].as_str().unwrap();
            for field in ["decls", "parallel", "contraParallel"] {
                assert_eq!(actual["declination"][field], case["expected"][field], "{id} {field}");
            }
        }
    }

    #[test]
    fn germany_golden() {
        use std::io::Read;
        // Compare all 28 responses with the same-input current source. Keep
        // exact historical assertions on tropical fields without a v3.15 change.
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../server-rs/tests/goldens/germany.json.gz");
        let mut raw = String::new();
        flate2::read::GzDecoder::new(std::fs::File::open(path).unwrap())
            .read_to_string(&mut raw).unwrap();
        let old: serde_json::Value = serde_json::from_str(&raw).unwrap();
        assert_eq!(old["generatedAt"], "2026-10-22T18:40:01.195063+00:00");
        assert_eq!(crate::goldens::REPLAY_TODAY, (2026, 10, 23));
        let cases = old["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 28);
        let fixture = germany_current_reference();
        let current = fixture["cases"].as_array().unwrap();
        let mut prior_tropical = 0;
        let mut current_sidereal = 0;
        for case in cases {
            let id = case["id"].as_str().unwrap();
            assert_eq!(case["status"], 200, "{id}");
            let valid = crate::validate(&case["request"]).unwrap();
            let actual = crate::calculate_legacy_at(&valid, crate::goldens::REPLAY_TODAY).unwrap();
            let source = current.iter().find(|row| row["name"] == format!("legacy-{id}"))
                .unwrap_or_else(|| panic!("missing current source for {id}"));
            assert_eq!(source["legacyRequest"], case["request"], "{id}: original input");
            assert_eq!(crate::map_arguments(&valid), source["request"], "{id}: mapped source input");
            assert_reference_tree(&actual, &source["expected"], id);
            if matches!(id, "b01-sid" | "b08-h2-sid") {
                current_sidereal += 1;
            } else {
                prior_tropical += 1;
                for field in ["midpoints", "aspects", "tnp", "houseFrames"] {
                    let prefix = format!("/{field}");
                    let changed = v315_changes("source", source["name"].as_str().unwrap()).iter()
                        .any(|change| change["path"].as_str().unwrap().strip_prefix(&prefix)
                            .is_some_and(|rest| rest.is_empty() || rest.starts_with('/')));
                    if !changed {
                        assert_tree(&actual[field], &case["response"]["result"][field],
                            &format!("{id}/{field}: frozen tropical reference"), 0.0);
                    }
                }
            }
        }
        assert_eq!((prior_tropical, current_sidereal), (26, 2));
    }

    #[test]
    fn v313_germany_options_match_reference() {
        use serde_json::Value;
        let cases: Value = serde_json::from_str(include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/test-data/germany-options-v313.json"))).unwrap();
        fn part(value: &Value) -> String {
            value.as_f64().map(|n| n.to_string()).unwrap_or_else(|| value.to_string())
        }
        fn rows(value: &Value, fields: &[&str]) -> Vec<String> {
            let mut result = value.as_array().unwrap().iter().map(|row| {
                fields.iter().map(|field| part(&row[*field])).collect::<Vec<_>>().join("|")
            }).collect::<Vec<_>>();
            result.sort();
            result
        }
        fn expected_rows(value: &Value) -> Vec<String> {
            let mut result = value.as_array().unwrap().iter().map(|row| {
                row.as_array().unwrap().iter().map(part).collect::<Vec<_>>().join("|")
            }).collect::<Vec<_>>();
            result.sort();
            result
        }
        fn compare(actual: &[String], expected: &[String], label: &str) {
            assert_eq!(actual.len(), expected.len(), "{label} count");
            for (a, e) in actual.iter().zip(expected) { assert_eq!(a, e, "{label}"); }
        }
        let current_fixture = germany_current_reference();
        for case in cases.as_array().unwrap() {
            let label = case["id"].as_str().unwrap();
            let source = current_fixture["cases"].as_array().unwrap().iter()
                .find(|item| item["name"] == format!("legacy-options-{label}")).unwrap();
            assert_eq!(source["request"], case["params"], "{label}: original input");
            let actual = super::germany_flat(&case["params"]).unwrap();
            let expected = &case["expected"];
            compare(&rows(&actual["midpoints"], &["idA", "idB"]), &expected_rows(&expected["midpoints"]), &format!("{label} midpoint"));
            let aspects = actual["aspects"].as_object().unwrap();
            let expected_aspects = expected["aspects"].as_object().unwrap();
            assert_eq!(aspects.len(), expected_aspects.len(), "{label} aspect targets");
            for (target, values) in expected_aspects {
                compare(&rows(&aspects[target], &["idA", "idB", "aspect"]), &expected_rows(values), &format!("{label} {target}"));
            }
            let mut tnp = actual["tnp"].as_array().unwrap().iter().map(|p| p["id"].as_str().unwrap()).collect::<Vec<_>>();
            tnp.sort();
            let expected_tnp = expected["tnp"].as_array().unwrap().iter().map(|p| p.as_str().unwrap()).collect::<Vec<_>>();
            assert_eq!(tnp, expected_tnp, "{label} TNP");
            for kind in ["parallel", "contraParallel"] {
                if expected.get(kind).is_some() {
                    compare(&rows(&actual["declination"][kind], &["a", "b"]),
                        &rows(&source["expected"]["declination"][kind], &["a", "b"]), &format!("{label} {kind}"));
                } else { assert!(actual.get("declination").is_none(), "{label} declination disabled"); }
            }
            if let Some(points) = expected.get("framePoints") {
                let mut actual_points = actual["houseFrames"]["frames"]["ascendant"]["placements"].as_object().unwrap().keys().collect::<Vec<_>>();
                actual_points.sort();
                let expected_points = points.as_array().unwrap().iter().map(|p| p.as_str().unwrap()).collect::<Vec<_>>();
                assert_eq!(actual_points.iter().map(|p| p.as_str()).collect::<Vec<_>>(), expected_points, "{label} frame points");
            } else { assert!(actual.get("houseFrames").is_none(), "{label} frames disabled"); }
            if expected.get("coordContactCount").is_some() {
                assert_eq!(actual["coordMidpoints"]["contacts"].as_array().unwrap().len(),
                    source["expected"]["coordMidpoints"]["contacts"].as_array().unwrap().len(), "{label} coordinate contacts");
            }
        }
    }

    #[test]
    fn v313_coordinate_midpoints_match_reference() {
        let cases: serde_json::Value = serde_json::from_str(include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/test-data/germany-coordinates-v313.json"))).unwrap();
        let current_fixture = germany_current_reference();
        for case in cases.as_array().unwrap() {
            let label = case["id"].as_str().unwrap();
            let source = current_fixture["cases"].as_array().unwrap().iter()
                .find(|item| item["name"] == format!("legacy-coord-{label}")).unwrap();
            assert_eq!(source["request"], case["params"], "{label}: original input");
            let actual = super::germany_flat(&case["params"]).unwrap();
            let coords = &actual["coordMidpoints"];
            let expected = &source["expected"]["coordMidpoints"];
            assert_eq!(coords["coord"], case["expected"]["coord"], "{label}: original mode");
            assert_reference_tree(coords, expected, label);
            // All historical midpoint-pair identities remain valid except the
            // explicitly excluded antipodal node pair in declination mode.
            let pairs = |value: &serde_json::Value, omit_nodes: bool| {
                let mut rows = value.as_array().unwrap().iter().filter_map(|row| {
                    let a = row["idA"].as_str().unwrap();
                    let b = row["idB"].as_str().unwrap();
                    if omit_nodes && ((a == "North Node" && b == "South Node") ||
                                      (a == "South Node" && b == "North Node")) {
                        None
                    } else { Some((a.to_string(), b.to_string())) }
                }).collect::<Vec<_>>();
                rows.sort();
                rows
            };
            let decl = case["expected"]["coord"] == "decl";
            assert_eq!(pairs(&coords["midpoints"], false),
                pairs(&case["expected"]["midpoints"], decl), "{label}: original midpoint pairs");
        }
    }

    #[test]
    fn v313_davison_matches_reference() {
        let fixture: serde_json::Value = serde_json::from_str(include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/test-data/germany-davison-v313.json"))).unwrap();
        for case in fixture["cases"].as_array().unwrap() {
            let label = case["id"].as_str().unwrap();
            let actual = super::germany_flat(&case["params"]).unwrap();
            let got = &actual["davison"];
            let expected = &case["expected"];
            assert_eq!(got["utc"], expected["utc"], "{label} UTC");
            for key in ["jd", "lat", "lon"] {
                let a = got[key].as_f64().unwrap_or_else(|| panic!("{label} missing {key}: {got}"));
                let b = expected[key].as_f64().unwrap();
                assert!((a-b).abs() < 1e-8, "{label} {key}: {a} != {b}");
            }
            let points = got["points"].as_array().unwrap();
            let wanted = expected["points"].as_array().unwrap();
            assert_eq!(points.len(), wanted.len(), "{label} point count");
            for (a, b) in points.iter().zip(wanted) {
                assert_eq!(a["id"], b["id"], "{label}");
                for key in ["lon", "lat", "lonspeed"] {
                    let diff = (a[key].as_f64().unwrap()-b[key].as_f64().unwrap()).abs();
                    assert!(diff < 1e-6, "{label} {} {key}: {} != {}", a["id"], a[key], b[key]);
                }
            }
            for key in ["Asc", "MC"] {
                let diff = (got["angles"][key].as_f64().unwrap()-expected["angles"][key].as_f64().unwrap()).abs();
                assert!(diff < 1e-6, "{label} {key}");
            }
        }
    }
}
