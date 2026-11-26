//! 天星择日扫描引擎 · 支撑层（flatlib-ctrad2 / perchart / classical_tables / astroextra 纯函数逐行移植）。
//!
//! 本模块只收录 election_scan.py 家族在求值期真实消费的支撑件：
//!   · flatlib `props` 表（orb/meanMotion/signJoy/faction/element/sunseason/moonphase）；
//!   · flatlib `aspects`（_aspectDict / isAspecting / aspectType / getAspect 角色与运动）；
//!   · flatlib `essential`（复用 astroextra_engine::DignitySet 的 info；本模块给 isPeregrine 语义）；
//!   · flatlib `tools.chartdynamics`（inDignities / receives / mutualReceptions / isVOC 全六口径）；
//!   · flatlib `ephem.tools`（syzygyJD）、`utils`（eqCoords 常量黄赤交角 / isAboveHorizon / ascdiff）；
//!   · flatlib `chart`+`ephem`（LightMoment.flatchart 的等效：LIST_OBJECTS 位置/宫位/角度）；
//!   · astroextra `zone_value` / `date_time_from_jd`（与 astroextra_engine.rs 同式，本模块自持）；
//!   · astrostudy `classical_tables`（28 月站/单度主/Darijan/度质/特殊度）与 perchart 派生表。
//! 所有数值表逐字对回原版 Python；绝无近似替代。

use crate::astroextra_engine::{py_mod, DignitySet};
use horosa_ephe as ephemeris;
use ephemeris::{EphemerisSession, SWIEPH, SPEED};
use serde_json::{Map, Value};

pub const SEVEN: [&str; 7] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
];
pub const OUTER3: [&str; 3] = ["Uranus", "Neptune", "Pluto"];
pub const PATTERN_POOL: [&str; 10] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Uranus", "Neptune", "Pluto",
];
/// `const.LIST_SIGNS`。
pub const SIGNS: [&str; 12] = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];
/// `const.LIST_OBJECTS`（LightMoment.flatchart 的 IDs）。
pub const LIST_OBJECTS: [&str; 24] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Uranus", "Neptune", "Pluto", "Chiron", "North Node",
    "South Node", "Syzygy", "Pars Fortuna", "Dark Moon", "Purple Clouds",
    "Pholus", "Ceres", "Pallas", "Juno", "Vesta", "Intp_Apog", "Intp_Perg",
];
/// `const.MAJOR_ASPECTS`。
pub const MAJOR_ASPECTS: [f64; 5] = [0.0, 60.0, 90.0, 120.0, 180.0];
/// chartdynamics `LIST_POINTS_PARS` = LIST_ALL_POINTS + LIST_PARS（求值期在盘中存在的子集才参与）。
pub const LIST_POINTS_PARS: [&str; 29] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Uranus", "Neptune", "Pluto", "Chiron", "North Node",
    "South Node", "Syzygy", "Pars Fortuna", "Dark Moon", "Purple Clouds",
    "Pholus", "Ceres", "Pallas", "Juno", "Vesta", "Intp_Apog", "Intp_Perg",
    "MC", "IC", "Asc", "Desc",
    "Pars Spirit",
];
/// election_scan._MOIETY（与前端 aspects.js PLANET_ORB 同源；勿与 flatlib props 表混用）。
pub fn moiety(id: &str) -> f64 {
    match id {
        "Sun" => 15.0,
        "Moon" => 12.0,
        "Mercury" => 7.0,
        "Venus" => 7.0,
        "Mars" => 8.0,
        "Jupiter" => 9.0,
        "Saturn" => 9.0,
        "Uranus" => 5.0,
        "Neptune" => 5.0,
        "Pluto" => 5.0,
        "North Node" => 3.0,
        "South Node" => 3.0,
        "Chiron" => 5.0,
        _ => 5.0,
    }
}
/// election_scan._MAX_SPEED（黄经最大日速）。
pub fn max_speed(id: &str) -> f64 {
    match id {
        "Sun" => 1.03,
        "Moon" => 15.5,
        "Mercury" => 2.3,
        "Venus" => 1.3,
        "Mars" => 0.9,
        "Jupiter" => 0.3,
        "Saturn" => 0.2,
        "Uranus" => 0.1,
        "Neptune" => 0.1,
        "Pluto" => 0.1,
        "North Node" => 0.3,
        "South Node" => 0.3,
        "Chiron" => 0.2,
        _ => 1.0,
    }
}
/// election_scan._MEAN_SPEED（fast/slow 判据基准）。
pub fn mean_speed(id: &str) -> f64 {
    match id {
        "Sun" => 0.9833,
        "Moon" => 13.1833,
        "Mercury" => 1.383,
        "Venus" => 1.2,
        "Mars" => 0.524,
        "Jupiter" => 0.083,
        "Saturn" => 0.033,
        "Uranus" => 0.012,
        "Neptune" => 0.006,
        "Pluto" => 0.004,
        "North Node" => 0.053,
        "South Node" => 0.053,
        "Chiron" => 0.018,
        _ => 1.0,
    }
}
/// flatlib `props.object.orb`（与 _MOIETY 不同表：金星 8 / 交点 12）。
pub fn flatlib_orb(id: &str) -> Option<f64> {
    Some(match id {
        "Sun" => 15.0,
        "Moon" => 12.0,
        "Mercury" => 7.0,
        "Venus" | "Mars" => 8.0,
        "Jupiter" | "Saturn" => 9.0,
        "Uranus" | "Neptune" | "Pluto" | "Chiron" => 5.0,
        "North Node" | "South Node" => 12.0,
        "Pholus" | "Ceres" | "Pallas" | "Juno" | "Vesta" => 3.0,
        "Dark Moon" | "Purple Clouds" | "Syzygy" | "Pars Fortuna" | "Asc" | "Desc" | "MC"
        | "IC" | "Intp_Apog" | "Intp_Perg" | "MoonSun" | "SaturnMars" | "JupiterVenus" => 0.0,
        _ => return None,
    })
}
/// flatlib `props.object.meanMotion`（度/日）。
pub fn flatlib_mean_motion(id: &str) -> Option<f64> {
    Some(match id {
        "Sun" | "Mercury" | "Venus" => 0.9833,
        "Moon" | "North Node" | "South Node" | "Dark Moon" => 13.1833,
        "Mars" => 0.5166,
        "Jupiter" => 0.0833,
        "Saturn" => 0.0333,
        "Uranus" => 0.001,
        "Neptune" => 0.0001,
        "Pluto" | "Chiron" | "Pholus" | "Ceres" | "Pallas" | "Juno" | "Vesta"
        | "Intp_Apog" | "Intp_Perg" => 0.00001,
        "Purple Clouds" => 0.0357,
        "Syzygy" => 0.0,
        "MoonSun" | "SaturnMars" | "JupiterVenus" => 0.00001,
        _ => return None,
    })
}
/// flatlib `props.object.signJoy`。
pub fn sign_joy(id: &str) -> Option<&'static str> {
    Some(match id {
        "Saturn" => "Aquarius",
        "Jupiter" => "Sagittarius",
        "Mars" => "Scorpio",
        "Sun" => "Leo",
        "Venus" => "Taurus",
        "Mercury" => "Virgo",
        "Moon" => "Cancer",
        _ => return None,
    })
}
/// flatlib `props.object.faction`。
pub fn faction(id: &str) -> Option<&'static str> {
    Some(match id {
        "Saturn" | "Jupiter" | "Sun" => "Diurnal",
        "Mars" | "Venus" | "Moon" => "Nocturnal",
        "Mercury" => "Neutral",
        _ => return None,
    })
}
/// flatlib `props.object.element`（七政）。
pub fn planet_element(id: &str) -> Option<&'static str> {
    Some(match id {
        "Saturn" => "Earth",
        "Jupiter" => "Air",
        "Mars" | "Sun" => "Fire",
        "Venus" => "Air",
        "Mercury" => "Earth",
        "Moon" => "Water",
        _ => return None,
    })
}
/// flatlib `props.sign.element`（座序循环 Fire/Earth/Air/Water）。
pub fn sign_element(sign_idx: usize) -> &'static str {
    ["Fire", "Earth", "Air", "Water"][sign_idx % 4]
}
/// flatlib `props.sign.sunseason`（每三座一季）。
pub fn sign_sunseason(sign_idx: usize) -> &'static str {
    ["Spring", "Summer", "Autumn", "Winter"][(sign_idx % 12) / 3]
}
/// flatlib `props.base.sunseasonElement`。
pub fn sunseason_element(season: &str) -> &'static str {
    match season {
        "Spring" => "Air",
        "Summer" => "Fire",
        "Autumn" => "Earth",
        _ => "Water",
    }
}
/// flatlib `props.base.moonphaseElement`。
pub fn moonphase_element(phase: &str) -> &'static str {
    match phase {
        "First Quarter" => "Air",
        "Second Quarter" => "Fire",
        "Third Quarter" => "Earth",
        _ => "Water",
    }
}
/// flatlib `chart.getMoonPhase`（angle.distance(sun, moon) 四分段）。
pub fn moon_phase(sun_lon: f64, moon_lon: f64) -> &'static str {
    let dist = py_mod(moon_lon - sun_lon, 360.0);
    if dist < 90.0 {
        "First Quarter"
    } else if dist < 180.0 {
        "Second Quarter"
    } else if dist < 270.0 {
        "Third Quarter"
    } else {
        "Last Quarter"
    }
}
/// flatlib `props.base.elementTemperament`。
pub fn element_temperament(element: &str) -> &'static str {
    match element {
        "Fire" => "Choleric",
        "Earth" => "Melancholic",
        "Air" => "Sanguine",
        _ => "Phlegmatic",
    }
}
/// flatlib `props.base.temperamentQuality`。
pub fn temperament_quality(temperament: &str) -> [&'static str; 2] {
    match temperament {
        "Choleric" => ["Hot", "Dry"],
        "Melancholic" => ["Cold", "Dry"],
        "Sanguine" => ["Hot", "Humid"],
        _ => ["Cold", "Humid"],
    }
}
/// flatlib `angle.closestdistance` = znorm（(-180,180]，与 election_scan._wrap180 同点行为）。
pub fn closest_distance(a: f64, b: f64) -> f64 {
    let v = py_mod(b - a, 360.0);
    if v <= 180.0 {
        v
    } else {
        v - 360.0
    }
}
/// flatlib `angle.distance`（正向 0..360）。
pub fn angle_distance(a: f64, b: f64) -> f64 {
    py_mod(b - a, 360.0)
}
/// election_scan `_wrap180`（含 -180 → 180 特例，与 flatlib znorm 等价）。
pub fn wrap180(x: f64) -> f64 {
    let v = py_mod(x + 180.0, 360.0) - 180.0;
    if v == -180.0 {
        180.0
    } else {
        v
    }
}
/// election_scan `_norm360`。
pub fn norm360(x: f64) -> f64 {
    let v = x % 360.0;
    if v < 0.0 {
        v + 360.0
    } else {
        v
    }
}
/// Python `str(float)`（整数值带 ".0"；本域内无科学计数）。
pub fn py_float_repr(x: f64) -> String {
    if x.is_finite() && x.fract() == 0.0 && x.abs() < 1e15 {
        format!("{x:.1}")
    } else {
        format!("{x}")
    }
}

/// Python `repr(value)`（错误文案的 `{0!r}` 槽：字符串单引号、True/None、数值同 str）。
pub fn py_repr(v: &Value) -> String {
    match v {
        Value::Null => "None".to_string(),
        Value::Bool(b) => (if *b { "True" } else { "False" }).to_string(),
        Value::Number(n) => match n.as_i64() {
            Some(i) => i.to_string(),
            None => n
                .as_f64()
                .map(py_float_repr)
                .unwrap_or_else(|| n.to_string()),
        },
        Value::String(text) => {
            let escaped = text.replace('\\', "\\\\").replace('\'', "\\'");
            format!("'{escaped}'")
        }
        Value::Array(items) => {
            let parts: Vec<String> = items.iter().map(py_repr).collect();
            format!("[{}]", parts.join(", "))
        }
        Value::Object(map) => {
            let parts: Vec<String> = map
                .iter()
                .map(|(k, v)| format!("{}: {}", py_repr(&Value::String(k.clone())), py_repr(v)))
                .collect();
            format!("{{{}}}", parts.join(", "))
        }
    }
}

/// Python `round(x)`（半取偶）。
pub fn py_round(x: f64) -> f64 {
    x.round_ties_even()
}
/// Python `round(x, digits)`（十进制半取偶到指定位）。
pub fn py_round_digits(x: f64, digits: i32) -> f64 {
    if !x.is_finite() {
        return x;
    }
    let text = format!("{x:.*}", digits.max(0) as usize);
    text.parse::<f64>().unwrap_or(x)
}
/// astroextra `zone_value`（'+08:00' → 8.0）。
pub fn zone_value(zone: &str) -> f64 {
    let text = if zone.trim().is_empty() { "+00:00" } else { zone };
    let sign = if text.starts_with('-') { -1.0 } else { 1.0 };
    let body = text.trim_start_matches(['+', '-']);
    let mut parts = body.split(':');
    let hours: f64 = parts.next().and_then(|p| p.trim().parse().ok()).unwrap_or(0.0);
    let minutes: f64 = parts.next().and_then(|p| p.trim().parse().ok()).unwrap_or(0.0);
    sign * (hours + minutes / 60.0)
}

/// astroextra `date_time_from_jd`（本地分钟/秒截断串；scan 输出行与 flatchart 共用）。
pub struct LocalDateTime {
    pub datetime: String,
    pub date: String,
    pub time: String,
}
pub fn date_time_from_jd(jd: f64, zone: &str) -> LocalDateTime {
    let stamp = ephemeris::civil_calendar::local_datetime(jd, zone_value(zone));
    let date = stamp["date"].as_str().unwrap().to_string();
    let time = stamp["time"].as_str().unwrap().to_string();
    LocalDateTime {
        datetime: format!("{date} {time}"),
        date,
        time,
    }
}

/// flatlib `Datetime(date, time, zone).jd`（Gregorian/JDN 逐式；scan 域内 ≥1582-10-15 全走 Gregorian）。
pub fn flatlib_jd(date_text: &str, time_text: &str, zone: &str) -> Option<f64> {
    let negative = date_text.trim().starts_with('-');
    let normalized = date_text.trim().trim_start_matches('-').replace('-', "/");
    let dparts: Vec<&str> = normalized.split('/').collect();
    if dparts.len() != 3 {
        return None;
    }
    let mut year: i64 = dparts[0].trim().parse().ok()?;
    if negative { year = -year; }
    let month: i64 = dparts[1].trim().parse().ok()?;
    let day: i64 = dparts[2].trim().parse().ok()?;
    if !ephemeris::civil_calendar::ymd_valid(i32::try_from(year).ok()?, u32::try_from(month).ok()?, u32::try_from(day).ok()?) {
        return None;
    }
    let jdn = date_jdn(year, month, day);
    let tparts: Vec<&str> = time_text.split(':').collect();
    if tparts.is_empty() || tparts.len() > 3 {
        return None;
    }
    let mut hms = [0.0f64; 3];
    for (i, part) in tparts.iter().enumerate() {
        hms[i] = part.trim().parse().ok()?;
    }
    let time_hours = hms[0] + hms[1] / 60.0 + hms[2] / 3600.0;
    let offset = zone_value(zone);
    Some(jdn as f64 + time_hours / 24.0 - offset / 24.0 - 0.5)
}

/// flatlib `datetime.dateJDN`（1582-10-15 前用儒略历；域内现代日期走格里高利分支）。
fn date_jdn(year: i64, month: i64, day: i64) -> i64 {
    let a = (14 - month).div_euclid(12);
    let mut y = year + 4800 - a;
    if year < 0 {
        y += 1;
    }
    let m = month + 12 * a - 3;
    let julian = year < 1582
        || (year == 1582 && month < 10)
        || (year == 1582 && month == 10 && day < 15);
    if julian {
        day + (153 * m + 2) / 5 + 365 * y + y / 4 - 32083
    } else {
        day + (153 * m + 2) / 5 + 365 * y + y / 4 - y / 100 + y / 400 - 32045
    }
}

/// flatlib `utils.eqCoords`（常量黄赤交角 -23.44 → 赤经/赤纬；返回 ra∈(-?,?)、decl）。
pub fn eq_coords_const(session: &EphemerisSession, lon: f64, lat: f64) -> (f64, f64) {
    let out = session.transform_coordinates(lon, lat, -23.44);
    (out[0], out[1])
}

/// flatlib `utils.ascdiff`。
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

/// flatlib `utils.isAboveHorizon`（半弧法）。
pub fn is_above_horizon(ra: f64, decl: f64, mc_ra: f64, lat: f64) -> bool {
    let d_arc = 180.0 + 2.0 * ascdiff(decl, lat);
    let dist = closest_distance(mc_ra, ra).abs();
    dist <= d_arc / 2.0 + 0.0003
}

/// flatlib `ephem.tools.syzygyJD`（最近朔/望；MAX_ERROR=0.0003）。
pub fn syzygy_jd(session: &EphemerisSession, mut jd: f64) -> Result<f64, String> {
    let sun = session.planet(jd, 0, SWIEPH | SPEED)?[0];
    let moon = session.planet(jd, 1, SWIEPH | SPEED)?[0];
    let mut dist = angle_distance(sun, moon);
    let offset = if dist >= 180.0 { 180.0 } else { 0.0 };
    let mut guard = 0;
    while dist.abs() > 0.0003 {
        jd -= dist / 13.1833;
        let sun = session.planet(jd, 0, SWIEPH | SPEED)?[0];
        let moon = session.planet(jd, 1, SWIEPH | SPEED)?[0];
        dist = closest_distance(sun - offset, moon);
        guard += 1;
        if guard > 10_000 {
            return Err("syzygy iteration did not converge".into());
        }
    }
    Ok(jd)
}

// ---------------------------------------------------------------------------
// flatlib aspects（_aspectDict / aspectType / isAspecting / getAspect 角色）
// ---------------------------------------------------------------------------

/// 相位求值对象：flatlib GenericObject/Object 的求值期最小面。
#[derive(Clone, Debug)]
pub struct AObj {
    pub id: String,
    pub lon: f64,
    pub lonspeed: f64,
    pub orb: f64,
    /// flatlib `isPlanet()`（type == OBJ_PLANET）。
    pub is_planet: bool,
    /// 星座序（0..11）与座内度；仅在请求级 orb 体系整宫档与运动判据用到。
    pub sign_idx: usize,
    pub signlon: f64,
}

impl AObj {
    pub fn from_chart(obj: &ChartObject) -> Self {
        AObj {
            id: obj.id.clone(),
            lon: obj.lon,
            lonspeed: obj.lonspeed,
            orb: flatlib_orb(&obj.id).unwrap_or(0.0),
            is_planet: obj.is_planet,
            sign_idx: obj.sign_idx,
            signlon: obj.signlon,
        }
    }
    /// 角度（Asc/MC 等）：orb 0、非行星、无速度。
    pub fn angle(id: &str, lon: f64) -> Self {
        AObj {
            id: id.to_string(),
            lon,
            lonspeed: 0.0,
            orb: 0.0,
            is_planet: false,
            sign_idx: ((norm360(lon) / 30.0) as i64).rem_euclid(12) as usize,
            signlon: norm360(lon) % 30.0,
        }
    }
}

/// flatlib `aspects.push_request_orb_policy` 的求值期策略（默认 perObject / bonus 0）。
#[derive(Clone, Copy, Debug)]
pub struct OrbPolicy {
    pub mode: &'static str,
    pub lum_bonus: f64,
}

impl Default for OrbPolicy {
    fn default() -> Self {
        OrbPolicy { mode: "perObject", lum_bonus: 0.0 }
    }
}

impl OrbPolicy {
    /// perchart push_request_orb_policy(d.get('orbSystem'), d.get('luminaryOrbBonus'))。
    pub fn from_request(data: &Value) -> Self {
        let mode = match data.get("orbSystem").and_then(Value::as_str) {
            Some("byAspect") => "byAspect",
            Some("wholeSign") => "wholeSign",
            Some("wholeSignMoiety") => "wholeSignMoiety",
            _ => "perObject",
        };
        let mut bonus = data
            .get("luminaryOrbBonus")
            .and_then(|v| match v {
                Value::Number(n) => n.as_f64(),
                Value::String(s) => s.trim().parse::<f64>().ok(),
                _ => None,
            })
            .unwrap_or(0.0)
            / 100.0;
        if !bonus.is_finite() || bonus < 0.0 || bonus > 1.0 {
            bonus = 0.0;
        }
        OrbPolicy { mode, lum_bonus: bonus }
    }
}

/// flatlib aspects._BY_ASPECT_ORBS（byAspect 轨的相位名封顶表）。
///
/// pub(crate) 供 astroextra_engine 的古典临界区复用同一张表 —— 该表在参考侧只有
/// 一份（aspects.py:44），任何第二份拷贝都是静默分叉点。
pub(crate) const BY_ASPECT_ORBS: [(i64, f64); 5] =
    [(0, 8.0), (180, 8.0), (90, 8.0), (120, 8.0), (60, 4.0)];
/// flatlib aspects.MAX_MINOR_ASP_ORB（次相位上限 3°，也作 byAspect 缺省回落）。
pub(crate) const MAX_MINOR_ASP_ORB: f64 = 3.0;
const MAX_EXACT_ORB: f64 = 0.3;
/// flatlib aspects._LUM_BONUS_IDS（发光体/四轴加成名单）。
pub(crate) const LUM_BONUS_IDS: [&str; 4] = ["Sun", "Moon", "Asc", "MC"];

/// flatlib `aspects._effOrb`（发光体/四轴按 lumBonus 放大；其余原值）。
pub(crate) fn eff_orb(obj: &AObj, policy: &OrbPolicy) -> f64 {
    if policy.lum_bonus > 0.0 && LUM_BONUS_IDS.contains(&obj.id.as_str()) {
        obj.orb * (1.0 + policy.lum_bonus)
    } else {
        obj.orb
    }
}

/// flatlib `aspects._signDistanceMatches`（整星座位相：星座序距 ×30 == 相位角）。
pub(crate) fn sign_distance_matches(obj1: &AObj, obj2: &AObj, asp: f64) -> bool {
    let d = (obj1.sign_idx as i64 - obj2.sign_idx as i64).rem_euclid(12);
    let d = d.min(12 - d);
    (d * 30) as f64 == asp.trunc()
}

/// flatlib `aspects._aspectDict` → (aspect, orb, separation)。
pub fn aspect_dict(
    obj1: &AObj,
    obj2: &AObj,
    asp_list: &[f64],
    policy: &OrbPolicy,
) -> Option<(f64, f64, f64)> {
    if obj1.id == obj2.id || obj1.id == "Syzygy" {
        return None;
    }
    let sep = closest_distance(obj1.lon, obj2.lon);
    let abs_sep = sep.abs();
    for asp in asp_list {
        let orb = (abs_sep - asp).abs();
        if MAJOR_ASPECTS.contains(asp) {
            match policy.mode {
                "byAspect" => {
                    let limit = BY_ASPECT_ORBS
                        .iter()
                        .find(|(a, _)| *a == *asp as i64)
                        .map(|(_, v)| *v)
                        .unwrap_or(MAX_MINOR_ASP_ORB);
                    if limit < orb {
                        continue;
                    }
                }
                "wholeSign" => {
                    if !sign_distance_matches(obj1, obj2, *asp) {
                        continue;
                    }
                }
                "wholeSignMoiety" => {
                    if !sign_distance_matches(obj1, obj2, *asp) {
                        continue;
                    }
                    if (eff_orb(obj1, policy) + eff_orb(obj2, policy)) / 2.0 < orb {
                        continue;
                    }
                }
                _ => {
                    if eff_orb(obj1, policy) < orb && eff_orb(obj2, policy) < orb {
                        continue;
                    }
                }
            }
        } else if MAX_MINOR_ASP_ORB < orb {
            continue;
        }
        // 仅合相起相的点（福点/紫炁/月孛/交点/中点）。
        if [
            "Pars Fortuna", "Purple Clouds", "Dark Moon", "North Node", "South Node",
            "MoonSun", "SaturnMars", "JupiterVenus",
        ]
        .contains(&obj1.id.as_str())
            && *asp != 0.0
        {
            continue;
        }
        return Some((*asp, orb, sep));
    }
    None
}

/// flatlib `aspects.isAspecting`（obj1 有效轨判 orb）。
pub fn is_aspecting(obj1: &AObj, obj2: &AObj, asp_list: &[f64], policy: &OrbPolicy) -> bool {
    match aspect_dict(obj1, obj2, asp_list, policy) {
        Some((_, orb, _)) => orb < obj1.orb,
        None => false,
    }
}

fn get_active_passive<'a>(obj1: &'a AObj, obj2: &'a AObj) -> (&'a AObj, &'a AObj) {
    let speed1 = if obj1.is_planet { obj1.lonspeed.abs() } else { -1.0 };
    let speed2 = if obj2.is_planet { obj2.lonspeed.abs() } else { -1.0 };
    if speed1 > speed2 {
        (obj1, obj2)
    } else {
        (obj2, obj1)
    }
}

/// flatlib `aspects.aspectType`（active/passive 重排后取相位角；无则 NO_ASPECT=None）。
pub fn aspect_type(obj1: &AObj, obj2: &AObj, asp_list: &[f64], policy: &OrbPolicy) -> Option<f64> {
    let (active, passive) = get_active_passive(obj1, obj2);
    aspect_dict(active, passive, asp_list, policy).map(|(asp, _, _)| asp)
}

const STATIONARY: &str = "Stationary";
const APPLICATIVE: &str = "Applicative";
const SEPARATIVE: &str = "Separative";
const EXACT: &str = "Exact";
const NO_MOVEMENT: &str = "None";

fn movement_of(obj: &AObj) -> &'static str {
    if obj.lonspeed.abs() < 0.0003 {
        STATIONARY
    } else if obj.lonspeed > 0.0 {
        "Direct"
    } else {
        "Retrograde"
    }
}

/// flatlib `aspects.getAspect(...).getRole(id)` 的 inOrb/movement。
pub fn aspect_role(
    obj1: &AObj,
    obj2: &AObj,
    id: &str,
    asp_list: &[f64],
    policy: &OrbPolicy,
) -> Option<(bool, &'static str)> {
    let (active, passive) = get_active_passive(obj1, obj2);
    let (asp, orb, sep) = aspect_dict(active, passive, asp_list, policy).unwrap_or((f64::NAN, 0.0, 0.0));
    if asp.is_nan() {
        // NO_ASPECT：inOrb=False、movement=None。
        return Some((false, NO_MOVEMENT));
    }
    let in_orb_active = orb <= eff_orb(active, policy);
    let in_orb_passive = orb <= eff_orb(passive, policy);
    // direction/condition 与运动。
    let orb_dir = if sep >= 0.0 { sep - asp } else { sep + asp };
    let (active_movement, passive_movement);
    if orb_dir.abs() < MAX_EXACT_ORB {
        active_movement = EXACT;
        passive_movement = EXACT;
    } else {
        let mut mov1 = SEPARATIVE;
        if active.is_planet {
            let mv = movement_of(active);
            if (orb_dir > 0.0 && mv == "Direct") || (orb_dir < 0.0 && mv == "Retrograde") {
                mov1 = APPLICATIVE;
            } else if mv == STATIONARY {
                mov1 = STATIONARY;
            }
        } else {
            mov1 = NO_MOVEMENT;
        }
        let mut mov2 = NO_MOVEMENT;
        let obj2_speed = if passive.is_planet { passive.lonspeed } else { 0.0 };
        let same_dir = if active.is_planet {
            active.lonspeed * obj2_speed >= 0.0
        } else {
            true
        };
        if !same_dir {
            mov2 = mov1;
        }
        active_movement = mov1;
        passive_movement = mov2;
    }
    if active.id == id {
        Some((in_orb_active, active_movement))
    } else if passive.id == id {
        Some((in_orb_passive, passive_movement))
    } else {
        None
    }
}

// ---------------------------------------------------------------------------
// flatlib essential 尊贵（DignitySet 之上补齐 isPeregrine / 归一卷）
// ---------------------------------------------------------------------------

/// flatlib `essential.isPeregrine(ID, sign, lon)`。
pub fn is_peregrine(dig: &DignitySet, id: &str, sign: &str, lon: f64) -> bool {
    let info = dig.info(sign, lon);
    for (key, value) in info.iter() {
        if key == "exile" || key == "fall" {
            continue;
        }
        if value.as_str() == Some(id) {
            return false;
        }
    }
    true
}

/// `info` 中值等于 id 的尊贵键（flatlib `getDignities` 语义，含 exile/fall）。
pub fn dignities_of(info: &Map<String, Value>, id: &str) -> Vec<&'static str> {
    const KEYS: [&str; 9] = [
        "ruler", "exalt", "dayTrip", "nightTrip", "partTrip", "term", "face", "exile", "fall",
    ];
    KEYS.iter()
        .filter(|key| info.get(**key).and_then(Value::as_str) == Some(id))
        .copied()
        .collect()
}

/// `election_scan._norm_level`（dayTrip/nightTrip/partTrip → trip）。
pub fn norm_level(dign: &str) -> &str {
    match dign {
        "dayTrip" | "nightTrip" | "partTrip" => "trip",
        other => other,
    }
}

// ---------------------------------------------------------------------------
// flatlib chart + dynamics（LightMoment.flatchart/dynamics 等效）
// ---------------------------------------------------------------------------

/// 盘中天体（flatlib Object 求值期最小面）。
#[derive(Clone, Debug)]
pub struct ChartObject {
    pub id: String,
    pub lon: f64,
    pub lat: f64,
    pub lonspeed: f64,
    pub is_planet: bool,
    pub sign_idx: usize,
    pub signlon: f64,
}

/// 盘面（objects + houses + angles；与 flatlib Chart(IDs=LIST_OBJECTS) 同料）。
pub struct FlatChart {
    pub objects: Vec<ChartObject>,
    pub house_lons: [f64; 12],
    pub house_sizes: [f64; 12],
    pub whole_sign: bool,
    pub asc_lon: f64,
    pub mc_lon: f64,
}

impl FlatChart {
    pub fn object(&self, id: &str) -> Option<&ChartObject> {
        self.objects.iter().find(|o| o.id == id)
    }
    /// flatlib `House.inHouse`（_OFFSET=-5 或整宫豁免）。
    pub fn in_house(&self, lon: f64) -> Option<usize> {
        for i in 0..12 {
            let base = if self.whole_sign { self.house_lons[i] } else { self.house_lons[i] - 5.0 };
            if angle_distance(base, lon) < self.house_sizes[i] {
                return Some(i + 1);
            }
        }
        None
    }
    /// chartdynamics `inDignities(idA, idB)`：A 所在座的尊贵中属于 B 的键。
    pub fn in_dignities(&self, dig: &DignitySet, id_a: &str, id_b: &str) -> Vec<&'static str> {
        match self.object(id_a) {
            Some(obj) => {
                let info = dig.info(SIGNS[obj.sign_idx], obj.signlon);
                dignities_of(&info, id_b)
            }
            None => Vec::new(),
        }
    }
    /// chartdynamics `receives(idA, idB)`（B 以自身轨入相 A → 返回 A 所在座属于 B 的尊贵）。
    pub fn receives(
        &self,
        dig: &DignitySet,
        policy: &OrbPolicy,
        id_a: &str,
        id_b: &str,
    ) -> Vec<&'static str> {
        let (Some(obj_a), Some(obj_b)) = (self.object(id_a), self.object(id_b)) else {
            return Vec::new();
        };
        let a = AObj::from_chart(obj_a);
        let b = AObj::from_chart(obj_b);
        if is_aspecting(&b, &a, &MAJOR_ASPECTS, policy) {
            self.in_dignities(dig, id_b, id_a)
        } else {
            Vec::new()
        }
    }
    /// chartdynamics `mutualReceptions(idA, idB)`。
    pub fn mutual_receptions(
        &self,
        dig: &DignitySet,
        policy: &OrbPolicy,
        id_a: &str,
        id_b: &str,
    ) -> Vec<(&'static str, &'static str)> {
        let ab = self.receives(dig, policy, id_a, id_b);
        let ba = self.receives(dig, policy, id_b, id_a);
        let mut out = Vec::new();
        for a in &ab {
            for b in &ba {
                out.push((*a, *b));
            }
        }
        out
    }
    /// chartdynamics `_vocApplyingOrbs`（mode != lilly 用）。
    fn voc_applying_orbs(&self, policy: &OrbPolicy, id: &str, include_outer: bool) -> Vec<f64> {
        let Some(obj) = self.object(id) else { return Vec::new() };
        let obj = AObj::from_chart(obj);
        let mut targets: Vec<&str> = SEVEN.to_vec();
        if include_outer {
            targets.extend(OUTER3.iter().copied());
        }
        let mut orbs = Vec::new();
        for other_id in targets {
            if other_id == id {
                continue;
            }
            let Some(other) = self.object(other_id) else { continue };
            let other = AObj::from_chart(other);
            if let Some((_, orb, _)) = aspect_dict(&obj, &other, &MAJOR_ASPECTS, policy) {
                if let Some((in_orb, movement)) =
                    aspect_role(&obj, &other, &obj.id, &MAJOR_ASPECTS, policy)
                {
                    if in_orb && (movement == APPLICATIVE || movement == EXACT) {
                        orbs.push(orb.abs());
                    }
                }
            }
        }
        orbs
    }
    /// chartdynamics `_vocAheadArcs`（黄经几何前推弧）。
    fn voc_ahead_arcs(&self, id: &str, include_outer: bool) -> Vec<f64> {
        let Some(obj) = self.object(id) else { return Vec::new() };
        let lon0 = obj.lon;
        let mut targets: Vec<&str> = SEVEN.to_vec();
        if include_outer {
            targets.extend(OUTER3.iter().copied());
        }
        let mut arcs = Vec::new();
        for other_id in targets {
            if other_id == id {
                continue;
            }
            let Some(other) = self.object(other_id) else { continue };
            let olon = other.lon;
            for a in MAJOR_ASPECTS {
                for pt in [py_mod(olon - a, 360.0), py_mod(olon + a, 360.0)] {
                    let x = py_mod(pt - lon0, 360.0);
                    if x > 1e-9 {
                        arcs.push(x);
                    }
                }
            }
        }
        arcs
    }
    /// chartdynamics `aspectsByCat(ID)` 的 (applicative, exact) 计数（lilly 空亡判据）。
    fn voc_lilly_counts(&self, policy: &OrbPolicy, id: &str) -> (usize, usize) {
        let Some(obj) = self.object(id) else { return (0, 0) };
        let obj = AObj::from_chart(obj);
        let mut applicative = 0;
        let mut exact = 0;
        for other_id in LIST_POINTS_PARS {
            if other_id == id {
                continue;
            }
            let Some(other) = self.object(other_id) else { continue };
            let other = AObj::from_chart(other);
            if aspect_type(&obj, &other, &MAJOR_ASPECTS, policy).is_none() {
                continue;
            }
            if let Some((in_orb, movement)) =
                aspect_role(&obj, &other, &obj.id, &MAJOR_ASPECTS, policy)
            {
                if in_orb {
                    if movement == APPLICATIVE {
                        applicative += 1;
                    } else if movement == EXACT {
                        exact += 1;
                    }
                }
            }
        }
        (applicative, exact)
    }
    /// chartdynamics `isVOC(ID, mode, includeOuter)` 全六口径。
    pub fn is_voc(&self, policy: &OrbPolicy, id: &str, mode: &str, include_outer: bool) -> bool {
        if mode.is_empty() || mode == "lilly" || mode == "classic" || mode == "backend" {
            let (applicative, exact) = self.voc_lilly_counts(policy, id);
            return applicative == 0 && exact == 0;
        }
        if mode == "exempt4" {
            let base = self.is_voc(policy, id, "lilly", include_outer);
            if base {
                if let Some(obj) = self.object(id) {
                    const EXEMPT: [&str; 4] = ["Taurus", "Cancer", "Sagittarius", "Pisces"];
                    if EXEMPT.contains(&SIGNS[obj.sign_idx]) {
                        return false;
                    }
                }
            }
            return base;
        }
        let orbs = self.voc_applying_orbs(policy, id, include_outer);
        match mode {
            "by_orb" => !orbs.iter().any(|o| *o <= 12.5),
            "by_sign_perfect" => {
                let remain = self
                    .object(id)
                    .map(|obj| 30.0 - obj.signlon)
                    .unwrap_or(30.0);
                !self
                    .voc_ahead_arcs(id, include_outer)
                    .iter()
                    .any(|x| *x <= remain + 1e-9)
            }
            "kenodromia" => !self
                .voc_ahead_arcs(id, include_outer)
                .iter()
                .any(|x| *x <= 30.0 + 1e-9),
            "by_sign_orb" => orbs.is_empty(),
            _ => self.is_voc(policy, id, "lilly", include_outer),
        }
    }
    /// chart.getMoonPhase。
    pub fn moon_phase(&self) -> &'static str {
        let sun = self.object("Sun").map(|o| o.lon).unwrap_or(0.0);
        let moon = self.object("Moon").map(|o| o.lon).unwrap_or(0.0);
        moon_phase(sun, moon)
    }
}

/// LightMoment.flatchart 的等效构造：
/// LIST_OBJECTS 逐星 Swiss 计算（失败即跳过）+ 派生点（南交/福点/紫炁/朔望）+ 中点；
/// 星座按黄道制归（恒星制减 ayanamsa）；宫位=ctx.hsys_name（极区回退 Porphyry，同 flatlib sweHouses）。
pub fn build_flat_chart(
    session: &EphemerisSession,
    jd: f64,
    lat: f64,
    lon: f64,
    hsys_name: &str,
    hsys_code: u8,
    ayanamsa: f64,
) -> Result<FlatChart, String> {
    let sidereal = ayanamsa != 0.0;
    let mut objects: Vec<ChartObject> = Vec::new();
    let sign_of = |lon_v: f64| -> (usize, f64) {
        let v = norm360(lon_v - ayanamsa);
        (((v / 30.0) as i64).rem_euclid(12) as usize, v % 30.0)
    };
    let body_of = |id: &str| -> Option<i32> {
        Some(match id {
            "Sun" => 0, "Moon" => 1, "Mercury" => 2, "Venus" => 3, "Mars" => 4,
            "Jupiter" => 5, "Saturn" => 6, "Uranus" => 7, "Neptune" => 8, "Pluto" => 9,
            "Chiron" => 15, "Dark Moon" => 12, "Pholus" => 16, "Ceres" => 17,
            "Pallas" => 18, "Juno" => 19, "Vesta" => 20, "Intp_Apog" => 21, "Intp_Perg" => 22,
            _ => return None,
        })
    };
    fn push_obj(
        objects: &mut Vec<ChartObject>,
        sign_of: &dyn Fn(f64) -> (usize, f64),
        id: &str,
        lon_v: f64,
        lat_v: f64,
        speed: f64,
    ) {
        let (sign_idx, signlon) = sign_of(lon_v);
        objects.push(ChartObject {
            id: id.to_string(),
            lon: norm360(lon_v),
            lat: lat_v,
            lonspeed: speed,
            is_planet: true,
            sign_idx,
            signlon,
        });
    }
    let find_obj = |objects: &Vec<ChartObject>, id: &str| -> Option<ChartObject> {
        objects.iter().find(|o| o.id == id).cloned()
    };
    // 朔望（Syzygy）：Moon at syzygyJD(jd)。先算它，因为 LIST_OBJECTS 序把它放在第 14 位，
    // 但计算顺序不影响结果（每项独立）；按原序逐项但派生点内联。
    for id in LIST_OBJECTS {
        match id {
            "South Node" => {
                if let Some(n) = find_obj(&objects, "North Node") {
                    push_obj(&mut objects, &sign_of, "South Node", n.lon + 180.0, n.lat, n.lonspeed);
                }
            }
            "Syzygy" => {
                let szjd = syzygy_jd(session, jd)?;
                if let Ok(rec) = session.planet(szjd, 1, SWIEPH | SPEED) {
                    push_obj(&mut objects, &sign_of, "Syzygy", rec[0], rec[1], rec[3]);
                }
            }
            "Pars Fortuna" => {
                let pflon = pf_lon(session, jd, lat, lon, hsys_code)?;
                push_obj(&mut objects, &sign_of, "Pars Fortuna", pflon, 0.0, 0.0);
            }
            "Purple Clouds" => {
                let pclon = norm360(188.6849 + 360.0 * (jd - 2451543.5) / 10226.78132);
                push_obj(&mut objects, &sign_of, "Purple Clouds", pclon, 0.0, 0.0);
            }
            "North Node" => {
                if let Ok(rec) = session.planet(jd, 10, SWIEPH | SPEED) {
                    push_obj(&mut objects, &sign_of, "North Node", rec[0], rec[1], rec[3]);
                }
            }
            other => {
                if let Some(body) = body_of(other) {
                    if let Ok(rec) = session.planet(jd, body, SWIEPH | SPEED) {
                        push_obj(&mut objects, &sign_of, other, rec[0], rec[1], rec[3]);
                    }
                }
            }
        }
    }
    // calcMiddle：MoonSun / SaturnMars / JupiterVenus（OBJ_MIDDLE：is_planet=false）。
    let mut push_middle = |id: &str, a: &str, b: &str| {
        let (Some(obj1), Some(obj2)) = (
            objects.iter().find(|o| o.id == a).cloned(),
            objects.iter().find(|o| o.id == b).cloned(),
        ) else {
            return;
        };
        let mut mid_lon = (obj1.lon + obj2.lon) / 2.0;
        if (mid_lon - obj1.lon).abs() > 90.0 {
            mid_lon = py_mod(mid_lon + 180.0, 360.0);
        }
        let mid_lat = (obj1.lat + obj2.lat) / 2.0;
        let (sign_idx, signlon) = sign_of(mid_lon);
        objects.push(ChartObject {
            id: id.to_string(),
            lon: mid_lon,
            lat: mid_lat,
            lonspeed: 0.0,
            is_planet: false,
            sign_idx,
            signlon,
        });
    };
    push_middle("MoonSun", "Moon", "Sun");
    push_middle("SaturnMars", "Saturn", "Mars");
    push_middle("JupiterVenus", "Jupiter", "Venus");
    let _ = sidereal;
    // 宫位/角度：sweHouses（flag=0 回归）；恒星制下 flatlib 传 FLG_SIDEREAL → 减 ayanamsa。
    let house = session.houses(jd, lat, lon, hsys_code, 0)?;
    let mut house_lons = [0.0f64; 12];
    let mut house_sizes = [0.0f64; 12];
    for i in 0..12 {
        house_lons[i] = norm360(house.cusps[i] - ayanamsa);
    }
    for i in 0..12 {
        let next = house_lons[(i + 1) % 12];
        let mut size = angle_distance(house_lons[i], next);
        if size <= 0.0 {
            size += 360.0;
        }
        house_sizes[i] = size;
    }
    let asc_lon = norm360(house.angles[0] - ayanamsa);
    let mc_lon = norm360(house.angles[1] - ayanamsa);
    let whole_sign = hsys_name == "Whole Sign";
    Ok(FlatChart {
        objects,
        house_lons,
        house_sizes,
        whole_sign,
        asc_lon,
        mc_lon,
    })
}

/// flatlib `ephem.tools.pfLon`（福点；ASC 用 HOUSES_DEFAULT=Whole Sign；昼夜=utils 半弧口径）。
fn pf_lon(
    session: &EphemerisSession,
    jd: f64,
    lat: f64,
    lon: f64,
    _hsys_code: u8,
) -> Result<f64, String> {
    let sun = session.planet(jd, 0, SWIEPH | SPEED)?[0];
    let moon = session.planet(jd, 1, SWIEPH | SPEED)?[0];
    let house = session.houses(jd, lat, lon, b'W', 0)?;
    let asc = house.angles[0];
    // flatlib isDiurnal：eqCoords(常量交角) + isAboveHorizon(mcRA)。
    let (sun_ra, sun_decl) = eq_coords_const(session, sun, session.planet(jd, 0, SWIEPH | SPEED)?[1]);
    let (mc_ra, _) = eq_coords_const(session, house.angles[1], 0.0);
    let diurnal = is_above_horizon(sun_ra, sun_decl, mc_ra, lat);
    Ok(if diurnal {
        norm360(asc + moon - sun)
    } else {
        norm360(asc + sun - moon)
    })
}

/// perchart `_CHALDEAN_TERMS_DAY`（迦勒底界昼表；扫描路径恒用昼表——夜盘换表只发生在
/// perchart setupPlanets，扫描不建 PerChart）。返回该座内界主，未命中返回 None。
pub fn chaldean_term_day(sign: &str, signlon: f64) -> Option<&'static str> {
    let element = match sign {
        "Aries" | "Leo" | "Sagittarius" => "Fire",
        "Taurus" | "Virgo" | "Capricorn" => "Earth",
        "Gemini" | "Libra" | "Aquarius" => "Air",
        _ => "Water",
    };
    let order: [&'static str; 5] = match element {
        "Fire" => ["Jupiter", "Venus", "Saturn", "Mercury", "Mars"],
        "Earth" => ["Venus", "Saturn", "Mercury", "Mars", "Jupiter"],
        "Air" => ["Saturn", "Mercury", "Mars", "Jupiter", "Venus"],
        _ => ["Mercury", "Venus", "Saturn", "Mars", "Jupiter"],
    };
    let widths = [8.0f64, 7.0, 6.0, 5.0, 4.0];
    let mut start = 0.0f64;
    for (lord, width) in order.iter().zip(widths) {
        if start <= signlon && signlon < start + width {
            return Some(lord);
        }
        start += width;
    }
    None
}

// ---------------------------------------------------------------------------
// astrostudy.classical_tables（度性查表）
// ---------------------------------------------------------------------------

pub const LUNAR_MANSION_WIDTH: f64 = 360.0 / 28.0;

/// `classical_tables.mansion_of` → 1 基宿号。
pub fn mansion_index_of(lon: f64) -> i64 {
    ((lon % 360.0) / LUNAR_MANSION_WIDTH) as i64 % 28 + 1
}

const CHALDEAN_ORDER: [&str; 7] =
    ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"];
const SIGN_RULERS: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury",
    "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter",
];

/// `classical_tables.monomoiria_ruler`。
pub fn monomoiria_ruler(lon: f64) -> &'static str {
    CHALDEAN_ORDER[(lon as i64).rem_euclid(7) as usize]
}

/// `classical_tables.darijan_ruler`。
pub fn darijan_ruler(sign_idx: usize, signlon: f64) -> &'static str {
    let decan = (signlon / 10.0).floor().clamp(0.0, 2.0) as usize;
    SIGN_RULERS[(sign_idx + decan * 4) % 12]
}

const DEGREE_QUALITY: [&[(&str, u32)]; 12] = [
    &[("D", 3), ("B", 5), ("D", 8), ("B", 4), ("E", 4), ("B", 5), ("E", 1)],
    &[("D", 3), ("B", 7), ("E", 2), ("B", 8), ("D", 5), ("B", 3), ("E", 2)],
    &[("B", 7), ("D", 3), ("B", 5), ("E", 2), ("B", 6), ("D", 5), ("E", 2)],
    &[("B", 12), ("D", 2), ("E", 4), ("S", 2), ("B", 8), ("E", 2)],
    &[("D", 10), ("S", 6), ("E", 5), ("B", 9)],
    &[("D", 6), ("B", 3), ("E", 2), ("B", 6), ("S", 4), ("E", 5), ("D", 4)],
    &[("B", 5), ("D", 5), ("B", 8), ("D", 3), ("B", 6), ("E", 3)],
    &[("D", 3), ("B", 5), ("E", 6), ("B", 6), ("S", 2), ("E", 5), ("D", 3)],
    &[("B", 9), ("D", 3), ("B", 7), ("S", 4), ("B", 7)],
    &[("D", 7), ("B", 3), ("S", 5), ("B", 4), ("D", 2), ("E", 4), ("D", 5)],
    &[("S", 4), ("B", 5), ("D", 4), ("B", 8), ("E", 4), ("B", 5)],
    &[("D", 6), ("B", 6), ("D", 6), ("B", 4), ("E", 3), ("B", 3), ("D", 2)],
];

/// `classical_tables.degree_quality`。
pub fn degree_quality(sign_idx: usize, signlon: f64) -> &'static str {
    let s = if signlon < 0.0 {
        0.0
    } else if signlon >= 30.0 {
        29.999
    } else {
        signlon
    };
    let mut acc = 0.0;
    for (q, ln) in DEGREE_QUALITY[sign_idx] {
        acc += *ln as f64;
        if s < acc {
            return q;
        }
    }
    DEGREE_QUALITY[sign_idx].last().unwrap().0
}

const PITTED_DEGREES: [&[u32]; 12] = [
    &[6, 9, 11, 17, 24, 29], &[5, 13, 18, 24, 25, 29], &[2, 12, 17, 26, 30],
    &[12, 17, 23, 26, 30], &[6, 13, 15, 22, 23, 28], &[8, 13, 16, 21, 25],
    &[1, 7, 20, 30], &[9, 10, 22, 23, 27], &[7, 12, 15, 24, 27, 30],
    &[2, 7, 17, 22, 24, 28], &[1, 12, 17, 23, 29], &[4, 9, 24, 27, 28],
];
const AZEMENE_DEGREES: [&[u32]; 12] = [
    &[], &[6, 7, 8, 10], &[], &[9, 10, 11, 12, 13, 14, 15], &[18, 27, 28],
    &[], &[], &[19, 29], &[1, 7, 8, 18, 19], &[26, 27, 28, 29], &[10, 18, 19], &[],
];
const FORTUNE_DEGREES: [&[u32]; 12] = [
    &[19], &[3, 15, 27], &[11], &[1, 2, 3, 14, 15], &[3, 5, 7, 17], &[3, 12, 20],
    &[3, 5, 21], &[7, 12, 20], &[13, 20], &[12, 13, 14, 20], &[7, 17, 20], &[13, 20],
];

/// `classical_tables.special_degree` → (pitted, azemene, fortune)。
pub fn special_degree(sign_idx: usize, signlon: f64) -> (bool, bool, bool) {
    let deg = (signlon as i64 + 1).clamp(1, 30) as u32;
    (
        PITTED_DEGREES[sign_idx].contains(&deg),
        AZEMENE_DEGREES[sign_idx].contains(&deg),
        FORTUNE_DEGREES[sign_idx].contains(&deg),
    )
}
