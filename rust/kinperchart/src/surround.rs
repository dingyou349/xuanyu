//! Python `astrostudy/perchart.py` 的 surround* 与 besiegementDetail 逐字移植。
//!
//! provenance（`.runtime/core/<sha>/project/astropy/astrostudy/perchart.py`）：
//! - `surroundPlanet` @2511、`surroundSun` @2526、`surroundMoon` @2530、`surroundPlanets` @2534
//! - `getSign` @2565、`surroundAttack` @2576、`surroundAttacks` @2688、`_computeSurroundAttacks` @2693
//! - `_BESIEGE_TYPE` @2713、`_is_strong_house` @2719、`_besiege_defense` @2735、`besiegementDetail` @2780
//! - `surroundHouse` @2862、`surroundHouses` @2890
//! - `orientalOccidental` @2900、`orientalOccidentalHouses` @2949
//! - `takeAttackDelta`（perchart.py 顶部）：`(right.lon-left.lon+360)%360`
//! - flatlib `props.object.orb`：Sun 15 / Moon 12 / Mercury 7 / Venus 8 / Mars 8 / Jupiter 9 / Saturn 9
//!
//! **浮点口径**：严格照 Python 逐算子顺序（`x if x>=0 else x+360`；`(x+360)%360` 的原式位置；
//! `getSign` 里 `if x<0: x=360+x; x%=360`）——金标 `surround.attacks.*.signlon` 的 1e-13
//! 差异正是「合并成 rem_euclid/norm 等价式」造成的，此处禁止合并。
use serde_json::{json, Map, Value};

const SEVEN: [&str; 7] = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
const SIGNS: [&str; 12] = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius",
    "Capricorn", "Aquarius", "Pisces",
];
const ASPECT_LIST: [i32; 8] = [-120, -90, -60, 0, 60, 90, 120, 180];
const WEAK_HOUSES: [&str; 4] = ["House3", "House6", "House8", "House12"];
const SIGN_RULERS: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Saturn", "Jupiter",
];

fn object<'a>(list: &'a [Value], id: &str) -> Option<&'a Value> {
    list.iter().find(|item| item["id"].as_str() == Some(id))
}

fn object_lon(item: &Value) -> Option<f64> {
    item["lon"].as_f64().filter(|lon| lon.is_finite())
}

fn objects_of(chart: &Value) -> Vec<Value> {
    chart["chart"]["objects"].as_array().cloned().unwrap_or_default()
}

fn houses_of(chart: &Value) -> Vec<Value> {
    chart["chart"]["houses"].as_array().cloned().unwrap_or_default()
}

/// flatlib `props.object.orb`（perchart surroundAttack 用）。
fn orb(id: &str) -> f64 {
    match id {
        "Sun" => 15.0,
        "Moon" => 12.0,
        "Mercury" => 7.0,
        "Venus" | "Mars" => 8.0,
        "Jupiter" | "Saturn" => 9.0,
        _ => 0.0,
    }
}

/// 七政的落宫 id（与 `PerChart::reinit` 共用同一口径：`lib.rs::house_planets_map`）。
fn planet_houses(objects: &[Value], houses: &[Value], params: &Value) -> Vec<(String, String)> {
    crate::house_planets_map(objects, houses, false, params)
        .into_iter()
        .filter(|(id, _)| SEVEN.contains(&id.as_str()))
        .collect()
}

/// Python `delta = x - y; delta if delta >= 0 else delta + 360`（逐算子，不用 rem_euclid）。
fn forward_delta(from: f64, to: f64) -> f64 {
    let mut delta = from - to;
    if delta < 0.0 {
        delta += 360.0;
    }
    delta
}

/// Python `x if x <= 180 else 360 - x`（最短弧）。
fn abs_delta(delta: f64) -> f64 {
    if delta <= 180.0 {
        delta
    } else {
        360.0 - delta
    }
}

/// Python `takeDelta` 排序（稳定）。
fn sort_by_delta(list: &mut [Value]) {
    list.sort_by(|a, b| {
        a["delta"]
            .as_f64()
            .unwrap_or(f64::INFINITY)
            .total_cmp(&b["delta"].as_f64().unwrap_or(f64::INFINITY))
    });
}

// ────────────────────────── orientalOccidental ──────────────────────────

/// 七政的 oriental/occidental 列表（Python `orientalOccidental` @2900）。
fn oriental_occidental(objects: &[Value]) -> Map<String, Value> {
    let mut out = Map::new();
    for &id in &SEVEN {
        let Some(planet) = object(objects, id) else { continue };
        let Some(pnt_a) = object_lon(planet) else { continue };
        let pnt_b = if pnt_a <= 180.0 { pnt_a + 180.0 } else { pnt_a - 180.0 };
        let mut oriental: Vec<Value> = Vec::new();
        let mut occidental: Vec<Value> = Vec::new();
        for &other in &SEVEN {
            if other == id {
                continue;
            }
            let Some(planet_b) = object(objects, other) else { continue };
            let Some(lon_b) = object_lon(planet_b) else { continue };
            let east = (pnt_b < lon_b && lon_b < pnt_a)
                || (0.0 <= lon_b && lon_b < pnt_a && pnt_b > 180.0)
                || (pnt_b > 180.0 && lon_b > pnt_b);
            if east {
                let delta = forward_delta(pnt_a, lon_b);
                oriental.push(json!({ "id": other, "delta": delta }));
            } else {
                let delta = forward_delta(lon_b, pnt_a);
                occidental.push(json!({ "id": other, "delta": delta }));
            }
        }
        sort_by_delta(&mut oriental);
        sort_by_delta(&mut occidental);
        out.insert(
            id.to_string(),
            json!({ "oriental": oriental, "occidental": occidental }),
        );
    }
    out
}

/// Python `surroundPlanet` @2511。
fn surround_planet(oc: &Map<String, Value>, id: &str) -> Vec<Value> {
    let Some(entry) = oc.get(id) else { return Vec::new() };
    let oriental = entry["oriental"].as_array().cloned().unwrap_or_default();
    let occidental = entry["occidental"].as_array().cloned().unwrap_or_default();
    if occidental.is_empty() || oriental.is_empty() {
        return Vec::new();
    }
    let first_occi = &occidental[0];
    let first_orient = &oriental[0];
    let sum = first_occi["delta"].as_f64().unwrap_or(0.0)
        + first_orient["delta"].as_f64().unwrap_or(0.0);
    if sum > 90.0 {
        return Vec::new();
    }
    vec![first_orient.clone(), first_occi.clone()]
}

/// Python `surroundPlanets` @2534。
fn surround_planets(objects: &[Value]) -> Value {
    let oc = oriental_occidental(objects);
    let mut out = Map::new();
    out.insert("Sun".into(), json!([]));
    out.insert("Moon".into(), json!([]));
    out.insert("BySunMoon".into(), Value::Null);
    for &id in &SEVEN {
        if object(objects, id).is_none() {
            continue;
        }
        let pair = surround_planet(&oc, id);
        if pair.is_empty() {
            continue;
        }
        if id == "Sun" || id == "Moon" {
            out.insert(id.to_string(), Value::Array(pair));
        } else {
            let a = pair[0]["id"].as_str().unwrap_or("");
            let b = pair[1]["id"].as_str().unwrap_or("");
            if (a == "Sun" && b == "Moon") || (a == "Moon" && b == "Sun") {
                out.insert(id.to_string(), json!({ "id": id, "SunMoon": pair }));
            }
        }
    }
    Value::Object(out)
}

// ────────────────────────── surroundAttacks ──────────────────────────

/// Python `getSign` @2565：返回 `(sign, signlon, point_lon)`。
fn get_sign(lon: f64, aspect: i32) -> (&'static str, f64, f64) {
    let mut point = lon + aspect as f64;
    if point < 0.0 {
        point += 360.0;
    }
    point %= 360.0;
    let idx = (point / 30.0) as usize;
    (SIGNS[idx.min(11)], point % 30.0, point)
}

fn attack_point(id: &str, aspect: i32, sign: &str, signlon: f64, lon: f64, delta: f64) -> Value {
    json!({
        "aspect": aspect,
        "id": id,
        "lon": lon,
        "sign": sign,
        "signlon": signlon,
        "delta": delta,
    })
}

/// Python `surroundAttack` @2576（含 4 层循环与两段围合判断的逐字条件）。
fn surround_attack(objects: &[Value], target: &str) -> Value {
    let Some(target_obj) = object(objects, target) else {
        return json!({ "SunMoon": [], "VenusJupiter": [], "MarsSaturn": [], "MinDelta": [] });
    };
    let Some(target_lon) = object_lon(target_obj) else {
        return json!({ "SunMoon": [], "VenusJupiter": [], "MarsSaturn": [], "MinDelta": [] });
    };
    let orb_main = 27.0;
    let mut all: Vec<(f64, [Value; 2])> = Vec::new();
    for &obj_a in &SEVEN {
        if obj_a == target {
            continue;
        }
        let Some(planet_a) = object(objects, obj_a) else { continue };
        let Some(lon_a) = object_lon(planet_a) else { continue };
        let edge_a = orb(obj_a);
        for aspect_a in ASPECT_LIST {
            let (sign_a, signlon_a, _) = get_sign(lon_a, aspect_a);
            let pnt_a = (lon_a + aspect_a as f64 + 360.0) % 360.0;
            let delta_a = abs_delta((pnt_a - target_lon + 360.0) % 360.0);
            if delta_a > orb_main {
                continue;
            }
            for &obj_b in &SEVEN {
                if obj_a == obj_b || obj_b == target {
                    continue;
                }
                let Some(planet_b) = object(objects, obj_b) else { continue };
                let Some(lon_b) = object_lon(planet_b) else { continue };
                let edge_b = orb(obj_b);
                let pair_orb = edge_a + edge_b;
                for aspect_b in ASPECT_LIST {
                    let (sign_b, signlon_b, _) = get_sign(lon_b, aspect_b);
                    let pnt_b = (lon_b + aspect_b as f64 + 360.0) % 360.0;
                    let delta_b = abs_delta((pnt_b - target_lon + 360.0) % 360.0);
                    if delta_a > pair_orb || delta_b > pair_orb {
                        continue;
                    }
                    let delta_ab = abs_delta((pnt_a - pnt_b + 360.0) % 360.0);
                    if delta_ab > pair_orb || delta_a > edge_a || delta_b > edge_b {
                        continue;
                    }
                    let cong_pnt = (target_lon + 180.0) % 360.0;
                    let a_before = (pnt_a <= target_lon
                        && target_lon <= pnt_b
                        && pnt_b <= cong_pnt)
                        || (cong_pnt <= pnt_a && pnt_a <= target_lon && target_lon <= pnt_b)
                        || (360.0 - pair_orb <= pnt_a
                            && pnt_a <= target_lon
                            && target_lon <= 360.0
                            && 0.0 <= pnt_b
                            && pnt_b <= pair_orb)
                        || (360.0 - pair_orb <= pnt_a
                            && 0.0 <= target_lon
                            && target_lon <= pnt_b
                            && pnt_b <= pair_orb);
                    let b_before = (pnt_b <= target_lon
                        && target_lon <= pnt_a
                        && pnt_a <= cong_pnt)
                        || (cong_pnt <= pnt_b && pnt_b <= target_lon && target_lon <= pnt_a)
                        || (360.0 - orb_main <= pnt_b
                            && pnt_b <= target_lon
                            && target_lon <= 360.0
                            && 0.0 <= pnt_a
                            && pnt_a <= orb_main)
                        || (360.0 - orb_main <= pnt_b
                            && 0.0 <= target_lon
                            && target_lon <= pnt_a
                            && pnt_a <= orb_main);
                    let point_a =
                        attack_point(obj_a, aspect_a, sign_a, signlon_a, pnt_a, delta_a);
                    let point_b =
                        attack_point(obj_b, aspect_b, sign_b, signlon_b, pnt_b, delta_b);
                    if a_before {
                        let key = (pnt_b - pnt_a + 360.0) % 360.0;
                        all.push((key, [point_a, point_b]));
                    } else if b_before {
                        let key = (pnt_a - pnt_b + 360.0) % 360.0;
                        all.push((key, [point_b, point_a]));
                    }
                }
            }
        }
    }
    all.sort_by(|left, right| left.0.total_cmp(&right.0));
    let mut sun_moon: Vec<Value> = Vec::new();
    let mut venus_jupiter: Vec<Value> = Vec::new();
    let mut mars_saturn: Vec<Value> = Vec::new();
    let mut min_delta: Vec<Value> = Vec::new();
    if let Some((_, first)) = all.first() {
        min_delta = first.to_vec();
    }
    for (_, items) in &all {
        let a = items[0]["id"].as_str().unwrap_or("");
        let b = items[1]["id"].as_str().unwrap_or("");
        if (a == "Sun" && b == "Moon") || (a == "Moon" && b == "Sun") {
            sun_moon = items.to_vec();
        } else if (a == "Venus" && b == "Jupiter") || (a == "Jupiter" && b == "Venus") {
            venus_jupiter = items.to_vec();
        } else if (a == "Mars" && b == "Saturn") || (a == "Saturn" && b == "Mars") {
            mars_saturn = items.to_vec();
        }
    }
    json!({
        "SunMoon": sun_moon,
        "VenusJupiter": venus_jupiter,
        "MarsSaturn": mars_saturn,
        "MinDelta": min_delta,
    })
}

/// Python `_computeSurroundAttacks` @2693。
fn surround_attacks(objects: &[Value]) -> Value {
    let mut out = Map::new();
    for &id in &SEVEN {
        if object(objects, id).is_none() {
            continue;
        }
        let attack = surround_attack(objects, id);
        let any = ["SunMoon", "VenusJupiter", "MarsSaturn", "MinDelta"]
            .iter()
            .any(|key| {
                attack[*key]
                    .as_array()
                    .is_some_and(|items| !items.is_empty())
            });
        if any {
            out.insert(id.to_string(), attack);
        }
    }
    Value::Object(out)
}

// ────────────────────────── surroundHouses ──────────────────────────

/// Python `orientalOccidentalHouses` @2949。
///
/// 成员判定用 [`planet_houses`] 现算（Python `house.planets` 由 `setupPlanets` 按
/// `Chart.getHouseByLon` 现算后存入；本仓 `compute_western_chart` 输出的 houses 已按 lon
/// 排序，直接读缓存数组里的 `planets` 在 relocate 后的盘上会串宫，故此处按 id 现算）。
fn oriental_occidental_houses(objects: &[Value], houses: &[Value], params: &Value) -> Map<String, Value> {
    let members = planet_houses(objects, houses, params);
    let mut out = Map::new();
    for &house_id in &crate::LIGHT_HOUSES {
        let Some(house) = object(houses, house_id) else { continue };
        let Some(pnt_a) = object_lon(house) else { continue };
        let pnt_b = if pnt_a <= 180.0 { pnt_a + 180.0 } else { pnt_a - 180.0 };
        let in_house: Vec<&str> = members
            .iter()
            .filter(|(_, hid)| hid == house_id)
            .map(|(id, _)| id.as_str())
            .collect();
        let mut west: Vec<Value> = Vec::new();
        let mut east: Vec<Value> = Vec::new();
        let mut inside: Vec<Value> = Vec::new();
        for &id in &SEVEN {
            let Some(planet) = object(objects, id) else { continue };
            let Some(lon) = object_lon(planet) else { continue };
            if in_house.iter().any(|name| *name == id) {
                inside.push(json!({ "id": id, "delta": lon - pnt_a }));
                continue;
            }
            let orient = (pnt_b < lon && lon < pnt_a)
                || (0.0 <= lon && lon < pnt_a && pnt_b > 180.0)
                || (pnt_b > 180.0 && lon > pnt_b);
            if orient {
                let delta = forward_delta(pnt_a, lon);
                east.push(json!({ "id": id, "delta": delta }));
            } else {
                let delta = forward_delta(lon, pnt_a);
                west.push(json!({ "id": id, "delta": delta }));
            }
        }
        sort_by_delta(&mut inside);
        sort_by_delta(&mut east);
        sort_by_delta(&mut west);
        out.insert(
            house_id.to_string(),
            json!({ "inHouse": inside, "oriental": east, "occidental": west }),
        );
    }
    out
}

/// Python `surroundHouse` @2862。
fn surround_house(oc: &Map<String, Value>, houses: &[Value], house_id: &str) -> Vec<Value> {
    let Some(entry) = oc.get(house_id) else { return Vec::new() };
    let occidental = entry["occidental"].as_array().cloned().unwrap_or_default();
    let oriental = entry["oriental"].as_array().cloned().unwrap_or_default();
    let inside = entry["inHouse"].as_array().cloned().unwrap_or_default();
    if occidental.is_empty() || oriental.is_empty() || !inside.is_empty() {
        return Vec::new();
    }
    let Some(index) = crate::LIGHT_HOUSES.iter().position(|id| *id == house_id) else {
        return Vec::new();
    };
    let prev_id = crate::LIGHT_HOUSES[(12 + index + 11) % 12];
    let next_id = crate::LIGHT_HOUSES[(index + 1) % 12];
    let (Some(house), Some(prev), Some(next)) = (
        object(houses, house_id),
        object(houses, prev_id),
        object(houses, next_id),
    ) else {
        return Vec::new();
    };
    let (Some(size), Some(prev_size), Some(next_size)) = (
        house["size"].as_f64(),
        prev["size"].as_f64(),
        next["size"].as_f64(),
    ) else {
        return Vec::new();
    };
    let first_occi = &occidental[0];
    let first_orient = &oriental[0];
    let occi_delta = first_occi["delta"].as_f64().unwrap_or(0.0);
    let orient_delta = first_orient["delta"].as_f64().unwrap_or(0.0);
    if occi_delta > size + next_size || orient_delta > prev_size {
        return Vec::new();
    }
    vec![
        json!({ "id": first_orient["id"].clone(), "delta": orient_delta }),
        json!({ "id": first_occi["id"].clone(), "delta": occi_delta - size }),
    ]
}

/// Python `surroundHouses` @2890。
fn surround_houses(objects: &[Value], houses: &[Value], params: &Value) -> Value {
    let oc = oriental_occidental_houses(objects, houses, params);
    let mut out = Map::new();
    for &house_id in &crate::LIGHT_HOUSES {
        let result = surround_house(&oc, houses, house_id);
        if result.is_empty() {
            continue;
        }
        out.insert(house_id.to_string(), Value::Array(result));
    }
    Value::Object(out)
}

// ────────────────────────── besiegementDetail ──────────────────────────

struct BesiegeType {
    key: &'static str,
    kind: &'static str,
    nature: &'static str,
}

const BESIEGE_TYPES: [BesiegeType; 3] = [
    BesiegeType { key: "MarsSaturn", kind: "围攻", nature: "凶" },
    BesiegeType { key: "VenusJupiter", kind: "围荣", nature: "富" },
    BesiegeType { key: "SunMoon", kind: "围耀", nature: "贵" },
];

/// Python `round(x, 2)`：CPython 的 `round` 是「二进制值上四舍六入五成双」；
/// Rust 用 `round_ties_even` 对齐（避免 `.round()` 在 .5 处的 banker's 差异）。
fn py_round2(value: f64) -> f64 {
    (value * 100.0).round_ties_even() / 100.0
}

/// Python `_is_strong_house` @2719。
///
/// `ruleHouses` 在 Python 由 `setupPlanets`（:@2004-2016）从「Asc 所在星座起顺行十二宫」算出；
/// 本仓 `compute_western_chart` 的 object 不带该字段时按同一算法派生（与 Rust 既有
/// `western_original_besiegement` 口径一致）。
fn strong_house(id: &str, objects: &[Value], houses: &[Value], params: &Value) -> bool {
    let Some(obj) = object(objects, id) else { return false };
    let ruled: Vec<String> = match obj["ruleHouses"].as_array() {
        Some(items) => items
            .iter()
            .filter_map(|item| item.as_str().map(str::to_string))
            .collect(),
        None => {
            let Some(asc) = object(objects, "Asc") else { return false };
            let Some(asc_sign) = asc["sign"].as_str() else { return false };
            let Some(base) = SIGNS.iter().position(|sign| *sign == asc_sign) else {
                return false;
            };
            (0..12)
                .filter(|i| SIGN_RULERS[(base + i) % 12] == id)
                .map(|i| format!("House{}", i + 1))
                .collect()
        }
    };
    if ruled.iter().any(|house| WEAK_HOUSES.contains(&house.as_str())) {
        return false;
    }
    if !ruled.is_empty() {
        return true;
    }
    // 无主宫时退看落宫（Python：`getattr(planet_obj,'house',None) not in weak`）。
    // 落宫优先用现算（`houses` 数组按 lon 排序后 `obj.house` 缓存可能串宫）。
    let house_by_id = planet_houses(objects, houses, params)
        .into_iter()
        .find(|(planet, _)| planet == id)
        .map(|(_, house)| house);
    let house = house_by_id
        .or_else(|| obj["house"].as_str().map(str::to_string))
        .unwrap_or_default();
    !WEAK_HOUSES.contains(&house.as_str())
}

/// Python `_besiege_defense` @2735。
fn besiege_defense(target: &str, target_lon: f64, attackers: &[Value], objects: &[Value], houses: &[Value], params: &Value) -> Value {
    let signed = |value: f64| ((value - target_lon + 180.0) % 360.0) - 180.0;
    let mut side_attacker: Vec<(&'static str, String, f64)> = Vec::new();
    for attacker in attackers {
        let (Some(id), Some(lon)) = (
            attacker["id"].as_str(),
            attacker["lon"].as_f64(),
        ) else {
            continue;
        };
        let delta = signed(lon);
        let side = if delta > 0.0 { "春" } else { "秋" };
        match side_attacker.iter_mut().find(|(name, _, _)| *name == side) {
            Some((_, attacker_id, distance)) => {
                if delta.abs() < *distance {
                    *attacker_id = id.to_string();
                    *distance = delta.abs();
                }
            }
            None => side_attacker.push((side, id.to_string(), delta.abs())),
        }
    }
    let mut out: Vec<Value> = Vec::new();
    for candidate in ["Jupiter", "Sun", "Venus", "Moon", "Mercury"] {
        if candidate == target {
            continue;
        }
        let Some(planet) = object(objects, candidate) else { continue };
        let Some(planet_lon) = object_lon(planet) else { continue };
        let mut best_aspect = 0;
        let mut best_delta = f64::NAN;
        for aspect in ASPECT_LIST {
            let point = (planet_lon + aspect as f64 + 360.0) % 360.0;
            let delta = signed(point);
            if best_delta.is_nan() || delta.abs() < best_delta.abs() {
                best_aspect = aspect;
                best_delta = delta;
            }
        }
        if best_delta.is_nan() {
            continue;
        }
        let side = if best_delta > 0.0 { "春" } else { "秋" };
        let Some((_, attacker_id, distance)) = side_attacker
            .iter()
            .find(|(name, _, _)| *name == side)
            .map(|(name, id, distance)| (*name, id, *distance))
        else {
            continue;
        };
        if best_delta.abs() > distance + 1e-6 {
            continue;
        }
        let is_strong = strong_house(candidate, objects, houses, params)
            && ["Jupiter", "Sun", "Venus"].contains(&candidate);
        let self_trap = ["Moon", "Mercury"].contains(&candidate);
        out.push(json!({
            "id": candidate,
            "aspect": best_aspect,
            "side": side,
            "against": attacker_id,
            "orb": py_round2(best_delta.abs()),
            "byBody": best_aspect == 0,
            "strong": is_strong,
            "selfTrap": self_trap,
        }));
    }
    Value::Array(out)
}

/// Python `besiegementDetail` @2780。
fn besiegement(objects: &[Value], houses: &[Value], attacks: &Value, mutuals: &Value, params: &Value) -> Value {
    let Some(attacks_map) = attacks.as_object() else {
        return json!([]);
    };
    if attacks_map.is_empty() {
        return json!([]);
    }
    // 日木互容制约：只在日/木主强宫时成立。
    let mut restrained: Vec<(String, Vec<String>)> = Vec::new();
    let push_restrained = |list: &mut Vec<(String, Vec<String>)>, key: &str, authority: &str| {
        match list.iter_mut().find(|(name, _)| name == key) {
            Some((_, items)) => items.push(authority.to_string()),
            None => list.push((key.to_string(), vec![authority.to_string()])),
        }
    };
    for section in ["normal", "abnormal"] {
        let Some(items) = mutuals[section].as_array() else { continue };
        for item in items {
            let a = item["planetA"]["id"].as_str();
            let b = item["planetB"]["id"].as_str();
            for authority in ["Sun", "Jupiter"] {
                if !strong_house(authority, objects, houses, params) {
                    continue;
                }
                if a == Some(authority) {
                    if let Some(other) = b {
                        push_restrained(&mut restrained, other, authority);
                    }
                } else if b == Some(authority) {
                    if let Some(other) = a {
                        push_restrained(&mut restrained, other, authority);
                    }
                }
            }
        }
    }
    let mut besieged: Vec<String> = Vec::new();
    for (target, attack) in attacks_map {
        if ["SunMoon", "VenusJupiter", "MarsSaturn"].iter().any(|key| {
            attack[*key].as_array().is_some_and(|items| !items.is_empty())
        }) {
            besieged.push(target.clone());
        }
    }
    let mut out: Vec<Value> = Vec::new();
    for (target, attack) in attacks_map {
        let Some(target_obj) = object(objects, target) else {
            continue;
        };
        let Some(target_sign) = target_obj["sign"].as_str() else {
            continue;
        };
        let Some(target_sign_idx) = SIGNS.iter().position(|sign| *sign == target_sign) else {
            continue;
        };
        for kind in &BESIEGE_TYPES {
            let Some(besiegers_list) = attack[kind.key].as_array() else {
                continue;
            };
            if besiegers_list.is_empty() {
                continue;
            }
            let malefic = kind.key == "MarsSaturn";
            let mut besiegers: Vec<Value> = Vec::new();
            for point in besiegers_list {
                let Some(besieger_id) = point["id"].as_str() else {
                    continue;
                };
                let Some(besieger) = object(objects, besieger_id) else {
                    continue;
                };
                let Some(besieger_sign) = besieger["sign"].as_str() else {
                    continue;
                };
                let Some(besieger_sign_idx) =
                    SIGNS.iter().position(|sign| *sign == besieger_sign)
                else {
                    continue;
                };
                let offset = (besieger_sign_idx + 12 - target_sign_idx) % 12;
                let season = if (7..=11).contains(&offset) {
                    if offset == 9 {
                        "夏"
                    } else {
                        "春"
                    }
                } else if (1..=5).contains(&offset) {
                    if offset == 3 {
                        "冬"
                    } else {
                        "秋"
                    }
                } else {
                    "中"
                };
                let retro = besieger["lonspeed"].as_f64().unwrap_or(0.0) < 0.0;
                let delta = py_round2(point["delta"].as_f64().unwrap_or(0.0));
                let mut info = json!({
                    "id": besieger_id,
                    "aspect": point["aspect"].clone(),
                    "season": season,
                    "retro": retro,
                    "delta": delta,
                });
                if malefic {
                    let restrained_for = restrained
                        .iter()
                        .find(|(name, _)| name == besieger_id)
                        .map(|(_, items)| items.clone())
                        .unwrap_or_default();
                    info["restrained"] = json!(restrained_for);
                    info["counterBesieged"] = json!(besieged.iter().any(|name| name == besieger_id));
                }
                besiegers.push(info);
            }
            let severe = malefic
                && besiegers
                    .iter()
                    .any(|item| item["season"] == "春" || item["season"] == "夏");
            let defense = if malefic {
                match object_lon(target_obj) {
                    Some(target_lon) => {
                        besiege_defense(target, target_lon, besiegers_list, objects, houses, params)
                    }
                    None => json!([]),
                }
            } else {
                json!([])
            };
            let target_retro = target_obj["lonspeed"].as_f64().unwrap_or(0.0) < 0.0;
            out.push(json!({
                "target": target,
                "type": kind.key,
                "kind": kind.kind,
                "nature": kind.nature,
                "besiegers": besiegers,
                "targetRetro": target_retro,
                "severe": if malefic { json!(severe) } else { Value::Null },
                "defense": defense,
            }));
        }
    }
    Value::Array(out)
}

// ────────────────────────── 入口 ──────────────────────────

/// `webchartsrv.py:326-331` 的 `surround` 段（四项齐全）：
/// `{planets, attacks, houses, besiegement}`。`mutuals` 为 `PerChart.getMutuals()` 的结果
/// （besiegement 的日木互容制约用）。
pub(super) fn calculate(chart: &Value, mutuals: &Value, params: &Value) -> Value {
    let objects = objects_of(chart);
    let houses = houses_of(chart);
    let attacks = surround_attacks(&objects);
    json!({
        "planets": surround_planets(&objects),
        "attacks": attacks,
        "houses": surround_houses(&objects, &houses, params),
        "besiegement": besiegement(&objects, &houses, &attacks, mutuals, params),
    })
}
