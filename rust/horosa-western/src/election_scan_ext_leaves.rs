//! 天星择日扫描 · 判读条件求值层（原版 `astrostudy/election_scan_ext.py` +
//! `election_scan_cores.py` 逐函数移植）：light_dynamics/royal_attendance/sect_joy/degree_state/
//! decan_state/pattern_overview/dispositor_cycle/almuten_is/distribution_state/temperament/
//! accidental_score/classical_pattern/eminence_level/antiscia/fixed_star/planetary_hour/
//! lifespan_state/besieged，以及 explain 逐叶「设定 vs 实际」实测文本。

use crate::astroextra_engine::py_mod;
use crate::election_scan_engine::*;
use crate::election_scan_leaves::*;
use crate::election_scan_support::*;
use horosa_ephe::SWIEPH;
use serde_json::{json, Map, Value};
use std::rc::Rc;

/// Python `str(float)` 形式（整数值带 ".0"；本域内无科学计数）。
fn py_float_repr(x: f64) -> String {
    if x.is_finite() && x.fract() == 0.0 && x.abs() < 1e15 {
        format!("{x:.1}")
    } else {
        format!("{x}")
    }
}

fn num_of(v: &Value) -> Option<f64> {
    match v {
        Value::Number(n) => n.as_f64(),
        Value::String(s) => s.trim().parse().ok(),
        Value::Bool(b) => Some(if *b { 1.0 } else { 0.0 }),
        _ => None,
    }
}
fn req_str<'a>(params: &'a Value, key: &str) -> EResult<&'a str> {
    params
        .get(key)
        .and_then(Value::as_str)
        .ok_or_else(|| EvalError::Invalid(format!("condition param {} must be a string", py_repr(&Value::String(key.to_string())))))
}
fn opt_str<'a>(params: &'a Value, key: &str, default: &'a str) -> &'a str {
    match params.get(key).and_then(Value::as_str) {
        Some(s) if !s.is_empty() => s,
        _ => default,
    }
}
fn truthy(v: Option<&Value>) -> bool {
    match v {
        None | Some(Value::Null) => false,
        Some(Value::Bool(b)) => *b,
        Some(Value::Number(n)) => n.as_f64().map(|x| x != 0.0).unwrap_or(false),
        Some(Value::String(s)) => !matches!(s.as_str(), "" | "0" | "false"),
        Some(Value::Array(a)) => !a.is_empty(),
        Some(Value::Object(o)) => !o.is_empty(),
    }
}
/// cores._dist。
fn cdist(a: f64, b: f64) -> f64 {
    let d = py_mod(a - b, 360.0).abs();
    d.min(360.0 - d)
}
/// cores._chart_orb = max(props.object.orb[a], props.object.orb[b])，缺省 5.0。
fn chart_orb(a: &str, b: &str) -> f64 {
    flatlib_orb(a).unwrap_or(5.0).max(flatlib_orb(b).unwrap_or(5.0))
}
const JOY_HOUSE: [(&str, i64); 7] = [
    ("Mercury", 1), ("Moon", 3), ("Venus", 5), ("Mars", 6),
    ("Sun", 9), ("Jupiter", 11), ("Saturn", 12),
];
fn joy_house(id: &str) -> Option<i64> {
    JOY_HOUSE.iter().find(|(k, _)| *k == id).map(|(_, v)| *v)
}
const DOMICILE_BY_SIGN: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury",
    "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter",
];
fn mean_speed_table() -> Vec<(&'static str, f64)> {
    SEVEN
        .iter()
        .map(|id| (*id, flatlib_mean_motion(id).unwrap_or(1.0)))
        .collect()
}

// ---------------------------------------------------------------------------
// 七政快照（_seven_snapshot）
// ---------------------------------------------------------------------------

pub fn seven_snapshot(
    ctx: &Rc<ElectionContext>,
    m: &Moment,
    need: &[&str],
) -> EResult<Rc<SevenSnapshot>> {
    let mut sorted: Vec<String> = need.iter().map(|s| s.to_string()).collect();
    sorted.sort();
    let key = format!("snap7:{}", sorted.join(","));
    if let Some(snap) = m.ext.borrow().get(&key) {
        return Ok(snap.clone());
    }
    let off = ctx.ayanamsa_deg(m.jd);
    let mut bodies: std::collections::HashMap<String, SevenBody> = std::collections::HashMap::new();
    for pid in SEVEN {
        let p = m.planet(pid)?;
        let sid = norm360(p.lon - off);
        bodies.insert(
            pid.to_string(),
            SevenBody {
                lon: p.lon,
                lonspeed: p.lonspeed,
                sign_idx: (sid / 30.0).floor() as i64,
                house: None,
                rule_houses: None,
                above: None,
            },
        );
    }
    let mut node_lon = None;
    if need.contains(&"node") {
        node_lon = Some(m.planet("North Node")?.lon);
    }
    let mut cusps_opt = None;
    let mut asc_opt = None;
    let mut mc_opt = None;
    if need.contains(&"houses") || need.contains(&"rules") {
        let (cusps, angles) = m.houses()?;
        cusps_opt = Some(cusps);
        asc_opt = Some(angles[0]);
        mc_opt = Some(angles[1]);
        for pid in SEVEN {
            let lon = bodies.get(pid).unwrap().lon;
            let h = house_index(lon, &cusps, ctx.house_advance());
            bodies.get_mut(pid).unwrap().house = Some(h);
        }
    }
    if need.contains(&"rules") {
        let cusps = cusps_opt.unwrap();
        let mut rule_houses: std::collections::HashMap<String, Vec<i64>> =
            SEVEN.iter().map(|p| (p.to_string(), Vec::new())).collect();
        for hn in 1..=12i64 {
            let cusp = cusps[(hn - 1) as usize];
            let sidx = ((norm360(cusp - off) / 30.0).floor() as i64).rem_euclid(12) as usize;
            let info = ctx.dignities.info(SIGNS[sidx], 15.0);
            if let Some(ruler) = info.get("ruler").and_then(Value::as_str) {
                if let Some(list) = rule_houses.get_mut(ruler) {
                    list.push(hn);
                }
            }
        }
        for pid in SEVEN {
            bodies.get_mut(pid).unwrap().rule_houses = Some(rule_houses[pid].clone());
        }
    }
    if need.contains(&"above") {
        for pid in SEVEN {
            let above = m.horizontal(pid)?.altitude_true > 0.0;
            bodies.get_mut(pid).unwrap().above = Some(above);
        }
    }
    let mut is_day = None;
    if need.contains(&"sect") {
        is_day = Some(m.is_diurnal(&ctx.eff.sect_buffer)?);
    }
    let snap = Rc::new(SevenSnapshot {
        bodies,
        jd: m.jd,
        node_lon,
        cusps: cusps_opt,
        asc: asc_opt,
        mc: mc_opt,
        is_day,
        lit: None,
    });
    m.ext.borrow_mut().insert(key, snap.clone());
    Ok(snap)
}

// ---------------------------------------------------------------------------
// light_dynamics（cores._light_dynamics_core）
// ---------------------------------------------------------------------------

fn light_dynamics_core(
    bodies: &Map<String, Value>,
    node_lon: Option<f64>,
    void_classical: bool,
    mean_speed: &[(&str, f64)],
) -> Value {
    let ids: Vec<&str> = SEVEN
        .iter()
        .copied()
        .filter(|i| bodies.contains_key(*i))
        .collect();
    let lon = |i: &str| bodies[i]["lon"].as_f64().unwrap_or(0.0);
    let spd = |i: &str| bodies[i].get("lonspeed").and_then(Value::as_f64).unwrap_or(0.0);
    let sign_idx = |i: &str| bodies[i]["sign_idx"].as_i64().unwrap_or(0);
    let applying = |a: &str, b: &str, asp: f64| -> bool {
        let now = (cdist(lon(a), lon(b)) - asp).abs();
        let nxt = (cdist(lon(a) + spd(a) * 0.02, lon(b) + spd(b) * 0.02) - asp).abs();
        nxt < now
    };
    let mut aspects: Vec<Value> = Vec::new();
    for (i, a) in ids.iter().enumerate() {
        for b in ids.iter().skip(i + 1) {
            for asp in [0.0, 60.0, 90.0, 120.0, 180.0] {
                let d = cdist(lon(a), lon(b));
                if (d - asp).abs() <= chart_orb(a, b) {
                    let off = (sign_idx(a) - sign_idx(b)).rem_euclid(12);
                    let hand = if [9, 10, 11, 8].contains(&off) { "dexter" } else { "sinister" };
                    aspects.push(json!({
                        "a": a, "b": b, "aspect": asp,
                        "orb": py_round_digits((d - asp).abs(), 2),
                        "applying": applying(a, b, asp), "hand": hand,
                    }));
                    break;
                }
            }
        }
    }
    let speeds: Vec<(&str, f64)> = ids.iter().map(|i| (*i, spd(i).abs())).collect();
    let speed_of = |k: &str| speeds.iter().find(|(n, _)| *n == k).map(|(_, v)| *v).unwrap_or(0.0);
    fn rec<'a>(x: &'a Value, key: &str) -> &'a str {
        x[key].as_str().unwrap_or("")
    }
    let other_of = |x: &Value, mover: &str| -> String {
        if rec(x, "a") == mover { rec(x, "b").to_string() } else { rec(x, "a").to_string() }
    };

    // translation
    let mut translation: Vec<Value> = Vec::new();
    for mover in &ids {
        let seps: Vec<&Value> = aspects
            .iter()
            .filter(|x| (rec(x, "a") == *mover || rec(x, "b") == *mover) && x["applying"].as_bool() != Some(true))
            .collect();
        let apps: Vec<&Value> = aspects
            .iter()
            .filter(|x| (rec(x, "a") == *mover || rec(x, "b") == *mover) && x["applying"].as_bool() == Some(true))
            .collect();
        for s in seps {
            let other_s = other_of(s, mover);
            for ap in &apps {
                let other_a = other_of(ap, mover);
                if other_s != other_a
                    && speed_of(mover) >= speed_of(&other_s)
                    && speed_of(mover) >= speed_of(&other_a)
                {
                    translation.push(json!({"mover": mover, "from": other_s, "to": other_a}));
                }
            }
        }
    }
    // collection
    let mut collection: Vec<Value> = Vec::new();
    let aspect_set = |a: &str, b: &str| -> bool {
        aspects.iter().any(|x| {
            (rec(x, "a") == a && rec(x, "b") == b) || (rec(x, "a") == b && rec(x, "b") == a)
        })
    };
    for collector in &ids {
        let incoming: Vec<&Value> = aspects
            .iter()
            .filter(|x| (rec(x, "a") == *collector || rec(x, "b") == *collector) && x["applying"].as_bool() == Some(true))
            .collect();
        let fasters: Vec<String> = incoming
            .iter()
            .map(|x| other_of(x, collector))
            .filter(|o| speed_of(o) > speed_of(collector))
            .collect();
        for m in 0..fasters.len() {
            for n in m + 1..fasters.len() {
                if !aspect_set(&fasters[m], &fasters[n]) {
                    collection.push(json!({"collector": collector, "p1": fasters[m], "p2": fasters[n]}));
                }
            }
        }
    }
    // aversion
    let mut aversion: Vec<Value> = Vec::new();
    for (i, a) in ids.iter().enumerate() {
        for b in ids.iter().skip(i + 1) {
            let off = (sign_idx(a) - sign_idx(b)).rem_euclid(12);
            if [1, 5, 7, 11].contains(&off) {
                aversion.push(json!({"a": a, "b": b}));
            }
        }
    }
    // bending
    let mut bending: Vec<Value> = Vec::new();
    if let Some(node) = node_lon {
        for i in &ids {
            for (tgt, tag) in [(node + 90.0, "北弯"), (node - 90.0, "南弯")] {
                if cdist(lon(i), py_mod(tgt, 360.0)) <= 3.0 {
                    bending.push(json!({"planet": i, "at": tag}));
                }
            }
        }
    }
    // applying_list
    let mut applying_list: Vec<Value> = Vec::new();
    for x in &aspects {
        if x["applying"].as_bool() != Some(true) {
            continue;
        }
        let sa = speed_of(rec(x, "a"));
        let sb = speed_of(rec(x, "b"));
        let (mover, target) = if sa >= sb { (rec(x, "a"), rec(x, "b")) } else { (rec(x, "b"), rec(x, "a")) };
        applying_list.push(json!({"mover": mover, "target": target,
            "aspect": x["aspect"], "r": x["orb"]}));
    }
    fn al_rec<'a>(x: &'a Value, key: &str) -> &'a str {
        x[key].as_str().unwrap_or("")
    }
    // void
    let mut void: Vec<Value> = Vec::new();
    let void_id: Option<&str> = if bodies.contains_key("Moon") {
        Some("Moon")
    } else {
        ids.first().copied()
    };
    if let Some(void_id) = void_id {
        let signlon = bodies[void_id]
            .get("signlon")
            .and_then(Value::as_f64)
            .unwrap_or_else(|| lon(void_id) % 30.0);
        let raw_speed = spd(void_id);
        let window = if void_classical {
            30.0
        } else if raw_speed < 0.0 {
            signlon
        } else {
            30.0 - signlon
        };
        let will_perfect = applying_list.iter().any(|x| {
            (al_rec(x, "mover") == void_id || al_rec(x, "target") == void_id)
                && x["r"].as_f64().unwrap_or(0.0) <= window
        });
        if !will_perfect {
            void.push(json!({"planet": void_id, "window": py_round_digits(window, 2),
                "mode": if void_classical { "classical" } else { "sign" }}));
        }
    }
    // prohibition
    let mut prohibition: Vec<Value> = Vec::new();
    for ab in &applying_list {
        let a = al_rec(ab, "mover");
        let b = al_rec(ab, "target");
        for cb in &applying_list {
            if al_rec(cb, "target") != b || al_rec(cb, "mover") == a {
                continue;
            }
            let c = al_rec(cb, "mover");
            let cb_r = cb["r"].as_f64().unwrap_or(0.0);
            let ab_r = ab["r"].as_f64().unwrap_or(0.0);
            if cb_r < ab_r && speed_of(c) > speed_of(a) {
                prohibition.push(json!({"blocker": c, "between": a, "to": b,
                    "rBlocker": py_round_digits(cb_r, 2), "rOriginal": py_round_digits(ab_r, 2)}));
            }
        }
    }
    // frustration
    let mut frustration: Vec<Value> = Vec::new();
    for ab in &applying_list {
        let a = al_rec(ab, "mover");
        let b = al_rec(ab, "target");
        for bd in &applying_list {
            if al_rec(bd, "mover") != b && al_rec(bd, "target") != b {
                continue;
            }
            let d = if al_rec(bd, "mover") == b { al_rec(bd, "target") } else { al_rec(bd, "mover") };
            if d == a || d == b {
                continue;
            }
            let bd_r = bd["r"].as_f64().unwrap_or(0.0);
            let ab_r = ab["r"].as_f64().unwrap_or(0.0);
            if bd_r < ab_r {
                frustration.push(json!({"frustrated": a, "via": b, "to": d,
                    "rOriginal": py_round_digits(ab_r, 2), "rDefect": py_round_digits(bd_r, 2)}));
            }
        }
    }
    // refranation
    let mut refranation: Vec<Value> = Vec::new();
    let mut seen_refran: Vec<&str> = Vec::new();
    for ab in &applying_list {
        let a = al_rec(ab, "mover");
        if seen_refran.contains(&a) {
            continue;
        }
        let sp = spd(a);
        let ms = mean_speed.iter().find(|(k, _)| *k == a).map(|(_, v)| *v);
        let tiny = (ms.is_some_and(|m| m.abs() > 0.0 && sp.abs() < m.abs() * 0.04))
            || sp.abs() < 0.0005;
        if tiny {
            refranation.push(json!({"planet": a, "to": al_rec(ab, "target"),
                "r": ab["r"].clone()}));
            seen_refran.push(a);
        }
    }
    json!({
        "aspects": aspects,
        "translation": translation,
        "collection": collection,
        "aversion": aversion,
        "bending": bending,
        "void": void,
        "prohibition": prohibition,
        "frustration": frustration,
        "refranation": refranation,
    })
}

fn snap_for_light(ctx: &Rc<ElectionContext>, m: &Moment) -> EResult<Map<String, Value>> {
    let snap = seven_snapshot(ctx, m, &[])?;
    let off = ctx.ayanamsa_deg(m.jd);
    let mut bodies = Map::new();
    for pid in SEVEN {
        let rec = &snap.bodies[pid];
        bodies.insert(
            pid.to_string(),
            json!({
                "lon": rec.lon, "lonspeed": rec.lonspeed, "sign_idx": rec.sign_idx,
                "signlon": norm360(rec.lon - off) % 30.0,
            }),
        );
    }
    Ok(bodies)
}

const LD_ITEMS: [&str; 8] = [
    "translation", "collection", "prohibition", "frustration",
    "refranation", "aversion", "bending", "void",
];

fn eval_light_dynamics(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let item = req_str(params, "item")?;
    if !LD_ITEMS.contains(&item) {
        return Err(EvalError::Invalid(format!(
            "light_dynamics.item 需为 {}",
            LD_ITEMS.join("/")
        )));
    }
    let roles: &[(&str, &str)] = match item {
        "translation" => &[("mover", "mover"), ("from", "from"), ("to", "to")],
        "collection" => &[("collector", "collector")],
        "prohibition" => &[("blocker", "blocker"), ("between", "between"), ("to", "to")],
        "frustration" => &[("frustrated", "frustrated"), ("via", "via"), ("to", "to")],
        "refranation" => &[("planet", "planet"), ("to", "to")],
        "bending" => &[("planet", "planet")],
        _ => &[],
    };
    let mut want: Vec<(&str, String)> = Vec::new();
    for (pkey, rkey) in roles {
        let v = opt_str(params, pkey, "any");
        if v != "any" {
            if !SEVEN.contains(&v) {
                return Err(EvalError::Invalid(format!("light_dynamics.{pkey} 需为七政或 any")));
            }
            want.push((rkey, v.to_string()));
        }
    }
    let mut pair: Option<(String, String)> = None;
    if item == "aversion" {
        let a = opt_str(params, "a", "any");
        let b = opt_str(params, "b", "any");
        for v in [a, b] {
            if v != "any" && !SEVEN.contains(&v) {
                return Err(EvalError::Invalid("light_dynamics.a/b 需为七政或 any".into()));
            }
        }
        if a != "any" && b != "any" && a == b {
            return Err(EvalError::Invalid("light_dynamics.a/b 不能相同".into()));
        }
        pair = Some((a.to_string(), b.to_string()));
    }
    let mut which: Option<String> = None;
    if item == "bending" {
        let w = opt_str(params, "which", "any");
        if !["north", "south", "any"].contains(&w) {
            return Err(EvalError::Invalid("light_dynamics.which 需为 north/south/any".into()));
        }
        which = Some(w.to_string());
    }
    let void_planet = opt_str(params, "planet", "Moon");
    if item == "void" && void_planet != "Moon" {
        return Err(EvalError::Invalid("void 目前仅支持月亮(与页签口径一致)".into()));
    }
    let void_classical = params.get("voidClassical").map(|v| truthy(Some(v))).unwrap_or(false);
    let mean_speed = mean_speed_table();
    let (jd0, jd1) = domain;
    let need_node = item == "bending";
    let item_owned = item.to_string();
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        let bodies = snap_for_light(ctx, &m)?;
        let node_lon = if need_node { Some(m.planet("North Node")?.lon) } else { None };
        let res = light_dynamics_core(&bodies, node_lon, void_classical, &mean_speed);
        let mut recs: Vec<Value> = res[item_owned.as_str()].as_array().cloned().unwrap_or_default();
        if item_owned == "aversion" {
            if let Some((a, b)) = &pair {
                for r in &recs {
                    let ids = [r["a"].as_str().unwrap_or(""), r["b"].as_str().unwrap_or("")];
                    if (a == "any" || ids.contains(&a.as_str()))
                        && (b == "any" || ids.contains(&b.as_str()))
                        && (a == "any" || b == "any"
                            || (ids.contains(&a.as_str()) && ids.contains(&b.as_str())))
                    {
                        return Ok(true);
                    }
                }
                return Ok(false);
            }
        }
        if item_owned == "bending" {
            if let Some(w) = &which {
                if w != "any" {
                    let tag = if w == "north" { "北弯" } else { "南弯" };
                    recs = recs.into_iter().filter(|r| r["at"].as_str() == Some(tag)).collect();
                }
            }
        }
        if item_owned == "collection" {
            let p1 = opt_str(params, "p1", "any");
            let p2 = opt_str(params, "p2", "any");
            recs = recs
                .into_iter()
                .filter(|r| {
                    let ids = [r["p1"].as_str().unwrap_or(""), r["p2"].as_str().unwrap_or("")];
                    (p1 == "any" || ids.contains(&p1))
                        && (p2 == "any" || ids.contains(&p2))
                        && (p1 == "any" || p2 == "any" || (ids.contains(&p1) && ids.contains(&p2)))
                })
                .collect();
        }
        for r in &recs {
            if want
                .iter()
                .all(|(rk, pv)| r.get(*rk).and_then(Value::as_str) == Some(pv.as_str()))
            {
                return Ok(true);
            }
        }
        Ok(false)
    };
    let keys: Vec<&str> = SEVEN.to_vec();
    bool_ivs(pred, jd0, jd1, b_step(&keys, false))
}

// ---------------------------------------------------------------------------
// royal_attendance（cores._companions_core）
// ---------------------------------------------------------------------------

fn companions_core(lons: &[(&str, f64)], reference: &str) -> Value {
    let mut occ: Vec<(f64, &str)> = Vec::new();
    let mut ori: Vec<(f64, &str)> = Vec::new();
    let r_lon = lons.iter().find(|(k, _)| *k == reference).map(|(_, v)| *v).unwrap_or(0.0);
    for (pid, lon) in lons {
        if *pid == reference {
            continue;
        }
        let d_occ = py_mod(lon - r_lon, 360.0);
        if d_occ > 0.0 && d_occ < 180.0 {
            occ.push((d_occ, pid));
        }
        let d_ori = py_mod(r_lon - lon, 360.0);
        if d_ori > 0.0 && d_ori < 180.0 {
            ori.push((d_ori, pid));
        }
    }
    occ.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
    ori.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
    json!({
        "firstOccidental": occ.first().map(|(_, k)| *k),
        "firstOriental": ori.first().map(|(_, k)| *k),
        "occidental": occ.iter().map(|(_, k)| *k).collect::<Vec<_>>(),
        "oriental": ori.iter().map(|(_, k)| *k).collect::<Vec<_>>(),
    })
}

fn eval_royal_attendance(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let reference = req_str(params, "ref")?;
    let slot = req_str(params, "slot")?;
    let companion = req_str(params, "companion")?;
    if !SEVEN.contains(&reference) {
        return Err(EvalError::Invalid("royal_attendance.ref 需为七政".into()));
    }
    if !["first_occidental", "first_oriental", "any_occidental", "any_oriental"].contains(&slot) {
        return Err(EvalError::Invalid("royal_attendance.slot 非法".into()));
    }
    if !SEVEN.contains(&companion) || companion == reference {
        return Err(EvalError::Invalid("royal_attendance.companion 需为七政且异于 ref".into()));
    }
    let (jd0, jd1) = domain;
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        let mut lons: Vec<(&str, f64)> = Vec::new();
        for pid in SEVEN {
            lons.push((pid, m.lon(pid)?));
        }
        let comp = companions_core(&lons, reference);
        Ok(match slot {
            "first_occidental" => comp["firstOccidental"].as_str() == Some(companion),
            "first_oriental" => comp["firstOriental"].as_str() == Some(companion),
            "any_occidental" => comp["occidental"]
                .as_array()
                .is_some_and(|v| v.iter().any(|x| x.as_str() == Some(companion))),
            _ => comp["oriental"]
                .as_array()
                .is_some_and(|v| v.iter().any(|x| x.as_str() == Some(companion))),
        })
    };
    bool_ivs(pred, jd0, jd1, b_step(&[reference, companion], false))
}

// ---------------------------------------------------------------------------
// sect_joy
// ---------------------------------------------------------------------------

const HAYYIZ_LEVELS: [&str; 4] = ["Hayyiz", "DemiHayyiz", "InWrongPos", "None"];

fn above_horizon_semiarc(ctx: &Rc<ElectionContext>, m: &Moment, planet: &str) -> EResult<bool> {
    let eq = m.equatorial(planet)?;
    let (mc_ra, _mc_decl) = eq_coords_const(&ctx.session, m.mc()?, 0.0);
    Ok(is_above_horizon(eq.ra, eq.decl, mc_ra, ctx.lat))
}

fn hayyiz_level(ctx: &Rc<ElectionContext>, m: &Moment, planet: &str, is_day: bool) -> EResult<&'static str> {
    if !above_horizon_semiarc(ctx, m, planet)? {
        return Ok("None");
    }
    let fact = faction(planet);
    let off = ctx.ayanamsa_deg(m.jd);
    let sigidx = (norm360(m.lon(planet)? - off) / 30.0).floor() as i64;
    Ok(if is_day && fact == Some("Diurnal") {
        if sigidx % 2 == 0 {
            "Hayyiz"
        } else {
            "None"
        }
    } else if !is_day && fact == Some("Diurnal") && sigidx % 2 == 1 {
        "InWrongPos"
    } else if !is_day && fact == Some("Nocturnal") {
        if planet == "Mars" {
            if sigidx % 2 == 0 {
                "Hayyiz"
            } else {
                "DemiHayyiz"
            }
        } else if sigidx % 2 == 1 {
            "Hayyiz"
        } else {
            "None"
        }
    } else if is_day && fact == Some("Nocturnal") && sigidx % 2 == 0 {
        "InWrongPos"
    } else {
        "None"
    })
}

fn eval_sect_joy(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let item = req_str(params, "item")?;
    if !["diurnal", "of_sect", "hayyiz", "house_joy", "sign_joy"].contains(&item) {
        return Err(EvalError::Invalid(
            "sect_joy.item 需为 diurnal/of_sect/hayyiz/house_joy/sign_joy".into(),
        ));
    }
    let planet_opt = params.get("planet").and_then(Value::as_str);
    if item != "diurnal" {
        let Some(planet) = planet_opt else {
            return Err(EvalError::Invalid("sect_joy.planet 需为七政".into()));
        };
        if !SEVEN.contains(&planet) {
            return Err(EvalError::Invalid("sect_joy.planet 需为七政".into()));
        }
    }
    let levels: Vec<String> = match params.get("hayyizLevels").and_then(Value::as_array) {
        Some(list) if !list.is_empty() => list.iter().filter_map(|v| v.as_str().map(str::to_string)).collect(),
        _ => vec!["Hayyiz".to_string()],
    };
    if item == "hayyiz" {
        for lv in &levels {
            if !HAYYIZ_LEVELS.contains(&lv.as_str()) {
                return Err(EvalError::Invalid(format!("hayyizLevels 含未知档 {}", py_repr(&Value::String(lv.clone())))));
            }
        }
    }
    let buf = ctx.eff.sect_buffer.clone();
    let (jd0, jd1) = domain;
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        match item {
            "diurnal" => m.is_diurnal(&buf),
            "of_sect" => {
                let planet = planet_opt.unwrap();
                let is_day = m.is_diurnal(&buf)?;
                if ["Sun", "Jupiter", "Saturn"].contains(&planet) {
                    return Ok(is_day);
                }
                if ["Moon", "Venus", "Mars"].contains(&planet) {
                    return Ok(!is_day);
                }
                let oriental = wrap180(m.lon("Mercury")? - m.lon("Sun")?) < 0.0;
                Ok(oriental == is_day)
            }
            "hayyiz" => {
                let planet = planet_opt.unwrap();
                let is_day = m.is_diurnal(&buf)?;
                let level = hayyiz_level(ctx, &m, planet, is_day)?;
                Ok(levels.iter().any(|l| l == level))
            }
            "house_joy" => {
                let planet = planet_opt.unwrap();
                Ok(m.whole_sign_house(planet)? == joy_house(planet).unwrap_or(0))
            }
            _ => {
                let planet = planet_opt.unwrap();
                let off = ctx.ayanamsa_deg(jd);
                let sign_idx = ((norm360(m.lon(planet)? - off) / 30.0).floor() as i64).rem_euclid(12) as usize;
                Ok(sign_joy(planet) == Some(SIGNS[sign_idx]))
            }
        }
    };
    let step = if item == "sign_joy" {
        b_step(&[planet_opt.unwrap_or("Sun")], false)
    } else {
        b_step(&[planet_opt.unwrap_or("Sun")], true)
    };
    bool_ivs(pred, jd0, jd1, step)
}

// ---------------------------------------------------------------------------
// degree_state / decan_state
// ---------------------------------------------------------------------------

const DEGREE_WIDTH: [(&str, f64); 5] = [
    ("mansion", 12.857),
    ("monomoiria", 1.0),
    ("darijan", 10.0),
    ("quality", 1.0),
    ("special", 1.0),
];

fn b_step_width(planet: &str, width_deg: f64) -> f64 {
    let speed = max_speed(planet);
    (0.35 * width_deg / speed.max(1e-6)).clamp(0.02, 3.0)
}

fn eval_degree_state(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let planet = req_str(params, "planet")?;
    ctx.swe_id(planet)?;
    let item = req_str(params, "item")?;
    let Some((_, width)) = DEGREE_WIDTH.iter().find(|(k, _)| *k == item) else {
        return Err(EvalError::Invalid(
            "degree_state.item 需为 mansion/monomoiria/darijan/quality/special".into(),
        ));
    };
    let width = *width;
    let mansion = params.get("mansion").and_then(num_of).unwrap_or(0.0);
    let ruler = params.get("ruler").and_then(Value::as_str).unwrap_or("");
    let quality = params.get("quality").and_then(Value::as_str).unwrap_or("");
    let special = params.get("special").and_then(Value::as_str).unwrap_or("");
    if item == "mansion" && !(1.0..=28.0).contains(&mansion) {
        return Err(EvalError::Invalid("mansion 需为 1-28".into()));
    }
    if (item == "monomoiria" || item == "darijan") && !SEVEN.contains(&ruler) {
        return Err(EvalError::Invalid("degree_state.ruler 需为七政".into()));
    }
    if item == "quality" && !["B", "D", "E", "S"].contains(&quality) {
        return Err(EvalError::Invalid("quality 需为 B/D/E/S(明/暗/空/烟)".into()));
    }
    if item == "special" && !["pitted", "azemene", "increasing_fortune"].contains(&special) {
        return Err(EvalError::Invalid("special 需为 pitted/azemene/increasing_fortune".into()));
    }
    let (jd0, jd1) = domain;
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        let lon = sid_lon(&m, planet, ctx)?;
        let sign_idx = ((lon / 30.0).floor() as i64).rem_euclid(12) as usize;
        let signlon = lon % 30.0;
        Ok(match item {
            "mansion" => mansion_index_of(lon) as f64 == mansion,
            "monomoiria" => monomoiria_ruler(lon) == ruler,
            "darijan" => darijan_ruler(sign_idx, signlon) == ruler,
            "quality" => degree_quality(sign_idx, signlon) == quality,
            _ => {
                let (pitted, azemene, fortune) = special_degree(sign_idx, signlon);
                match special {
                    "pitted" => pitted,
                    "azemene" => azemene,
                    _ => fortune,
                }
            }
        })
    };
    bool_ivs(pred, jd0, jd1, b_step_width(planet, width))
}

fn decan_of(lon: f64) -> i64 {
    (norm360(lon) / 10.0).floor() as i64 + 1
}

fn eval_decan_state(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let mode = req_str(params, "mode")?;
    if !["planet_in", "ruler_is", "talisman"].contains(&mode) {
        return Err(EvalError::Invalid("decan_state.mode 需为 planet_in/ruler_is/talisman".into()));
    }
    let planet_opt = params.get("planet").and_then(Value::as_str);
    let ruler = params.get("ruler").and_then(Value::as_str).unwrap_or("");
    let decans: Option<Vec<i64>> = match params.get("decans").and_then(Value::as_array) {
        Some(list) if !list.is_empty() => {
            let vals: Vec<i64> = list.iter().filter_map(|v| num_of(v).map(|f| f as i64)).collect();
            for d in &vals {
                if !(1..=36).contains(d) {
                    return Err(EvalError::Invalid("decans 取值需在 1-36".into()));
                }
            }
            Some(vals)
        }
        _ => None,
    };
    if mode == "planet_in" || mode == "ruler_is" {
        let Some(planet) = planet_opt else {
            return Err(EvalError::Invalid("decan_state.planet 必填".into()));
        };
        ctx.swe_id(planet)?;
    }
    if mode == "planet_in" || mode == "talisman" {
        if decans.is_none() {
            return Err(EvalError::Invalid("decan_state.decans 需为非空列表(1-36)".into()));
        }
    }
    if mode == "ruler_is" && !SEVEN.contains(&ruler) {
        return Err(EvalError::Invalid("decan_state.ruler 需为七政".into()));
    }
    let (jd0, jd1) = domain;
    let decans = decans.unwrap_or_default();
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        match mode {
            "planet_in" => {
                let d = decan_of(sid_lon(&m, planet_opt.unwrap(), ctx)?);
                Ok(decans.contains(&d))
            }
            "ruler_is" => {
                let planet = planet_opt.unwrap();
                let lon = sid_lon(&m, planet, ctx)?;
                let sign_idx = ((lon / 30.0).floor() as i64).rem_euclid(12) as usize;
                let info = ctx.dignities.info(SIGNS[sign_idx], lon % 30.0);
                Ok(info.get("face").and_then(Value::as_str) == Some(ruler))
            }
            _ => {
                let off = ctx.ayanamsa_deg(jd);
                let asc_d = decan_of(m.asc()? - off);
                let moon_d = decan_of(m.lon("Moon")? - off);
                Ok(decans.contains(&asc_d) || decans.contains(&moon_d))
            }
        }
    };
    let planet = planet_opt.unwrap_or("Sun");
    let step = if mode == "talisman" {
        b_step(&["Moon"], true)
    } else {
        b_step_width(planet, 10.0)
    };
    bool_ivs(pred, jd0, jd1, step)
}

// ---------------------------------------------------------------------------
// pattern_overview + dispositor_cycle
// ---------------------------------------------------------------------------

const OVERVIEW_ITEMS: [&str; 8] = [
    "dragon_embrace", "dragon_intercept", "lone_moon", "apriori_power",
    "eight_kill", "strong_jupiter", "afflicted_ruler", "sentient_link",
];
const PURITY_KEYS: [&str; 5] =
    ["mundane_pure", "eso_pure", "eso_mundane", "insentient", "any_pure"];
const MALEFIC_HOUSES: [i64; 3] = [6, 8, 12];
const JUP_WEAK_HOUSES: [i64; 4] = [3, 6, 8, 12];
const NON_MUNDANE: [i64; 2] = [8, 12];

fn classify_star(rules: &[i64], fall: Option<i64>) -> Option<&'static str> {
    if rules.is_empty() {
        return None;
    }
    let fall = fall?;
    let rules_eso = rules.iter().any(|h| NON_MUNDANE.contains(h));
    let fall_eso = NON_MUNDANE.contains(&fall);
    if !rules_eso && !fall_eso {
        return Some("T1");
    }
    if rules_eso && fall_eso {
        return Some("T2");
    }
    if !rules_eso && fall_eso {
        return Some("T3");
    }
    Some("T4")
}

fn judge_realm_purity(parts: &[(Vec<i64>, Option<i64>)]) -> Option<Value> {
    if parts.is_empty() {
        return None;
    }
    let types: Vec<Option<&str>> = parts
        .iter()
        .map(|(rules, fall)| classify_star(rules, *fall))
        .collect();
    if types.iter().any(Option::is_none) {
        return None;
    }
    let all_t = |t: &str| types.iter().all(|x| *x == Some(t));
    let swap = parts.len() == 2
        && parts[0].1.is_some()
        && parts[1].1.is_some()
        && parts[1].1.is_some_and(|f| parts[0].0.contains(&f))
        && parts[0].1.is_some_and(|f| parts[1].0.contains(&f));
    if swap {
        if all_t("T1") {
            return Some(json!({"pure": true, "realm": "mundane_pure", "swap": true}));
        }
        if all_t("T2") {
            return Some(json!({"pure": true, "realm": "eso_pure", "swap": true}));
        }
        return Some(json!({"pure": true, "realm": "eso_mundane", "swap": true}));
    }
    if all_t("T1") {
        return Some(json!({"pure": true, "realm": "mundane_pure", "swap": false}));
    }
    if all_t("T2") {
        return Some(json!({"pure": true, "realm": "eso_pure", "swap": false}));
    }
    if all_t("T3") {
        return Some(json!({"pure": true, "realm": "eso_mundane", "swap": false}));
    }
    Some(json!({"pure": false, "realm": "insentient", "swap": false}))
}

struct OverviewBodies {
    lon: std::collections::HashMap<String, f64>,
    house: std::collections::HashMap<String, i64>,
    rule_houses: std::collections::HashMap<String, Vec<i64>>,
    above: std::collections::HashMap<String, bool>,
    lit: Vec<String>,
}

fn dispositors_core(sign_idx_by_planet: &[(&str, i64)]) -> Value {
    let mut step: Vec<(&str, &str)> = Vec::new();
    for pid in SEVEN {
        if let Some((_, si)) = sign_idx_by_planet.iter().find(|(k, _)| *k == pid) {
            step.push((pid, DOMICILE_BY_SIGN[si.rem_euclid(12) as usize]));
        }
    }
    let step_of = |k: &str| step.iter().find(|(n, _)| *n == k).map(|(_, v)| *v);
    let mut chains = Map::new();
    let mut finals: Vec<&str> = Vec::new();
    let mut loops: Vec<Vec<&str>> = Vec::new();
    for start in SEVEN {
        if step_of(start).is_none() {
            continue;
        }
        let mut path: Vec<&str> = Vec::new();
        let mut seen: Vec<&str> = Vec::new();
        let mut cur: Option<&str> = Some(start);
        while let Some(c) = cur {
            let Some(nxt) = step_of(c) else { break };
            if seen.contains(&c) {
                let idx = path.iter().position(|x| *x == c).unwrap();
                loops.push(path[idx..].to_vec());
                path.push(c);
                break;
            }
            seen.push(c);
            path.push(c);
            if nxt == c {
                finals.push(c);
                break;
            }
            cur = Some(nxt);
        }
        chains.insert(start.to_string(), json!(path));
    }
    let mut seen_loop: Vec<String> = Vec::new();
    let mut uniq: Vec<Vec<&str>> = Vec::new();
    for c in loops {
        let mut key: Vec<&str> = c.clone();
        key.sort_unstable();
        let key = key.join(">");
        if !seen_loop.contains(&key) {
            seen_loop.push(key);
            uniq.push(c);
        }
    }
    json!({
        "step": step.iter().map(|(k, v)| (k.to_string(), json!(v))).collect::<Map<String, Value>>(),
        "chains": chains,
        "finals": finals,
        "loops": uniq,
    })
}

/// `_link_records`（纯几何复刻：互容/接纳/合相）。
fn link_records(ctx: &Rc<ElectionContext>, m: &Moment) -> EResult<(Vec<(String, String)>, Vec<Vec<String>>)> {
    let off = ctx.ayanamsa_deg(m.jd);
    let mut lons: Vec<(&str, f64)> = Vec::new();
    let mut info: Vec<(&str, Map<String, Value>)> = Vec::new();
    for pid in SEVEN {
        let lon = m.lon(pid)?;
        lons.push((pid, lon));
        let sid = norm360(lon - off);
        let sign_idx = ((sid / 30.0).floor() as i64).rem_euclid(12) as usize;
        info.push((pid, ctx.dignities.info(SIGNS[sign_idx], sid % 30.0)));
    }
    let lon_of = |k: &str| lons.iter().find(|(n, _)| *n == k).map(|(_, v)| *v).unwrap_or(0.0);
    let digs_in = |info_map: &Map<String, Value>, owner: &str| -> bool {
        info_map.values().any(|v| v.as_str() == Some(owner))
    };
    let info_of = |k: &str| info.iter().find(|(n, _)| *n == k).map(|(_, v)| v).unwrap();
    let mut recs: Vec<(String, String)> = Vec::new();
    let mut pairs: Vec<Vec<String>> = Vec::new();
    for (i, a) in SEVEN.iter().enumerate() {
        for b in SEVEN.iter().skip(i + 1) {
            let d = cdist(lon_of(a), lon_of(b));
            let asp_from = |src: &str| -> bool {
                let orb = flatlib_orb(src).unwrap_or(5.0);
                crate::election_scan_support::MAJOR_ASPECTS
                    .iter()
                    .any(|asp| (d - asp).abs() < orb)
            };
            let b_in_a = digs_in(info_of(b), a);
            let a_in_b = digs_in(info_of(a), b);
            let mut linked = (asp_from(b) && b_in_a) || (asp_from(a) && a_in_b);
            if !linked {
                let moiety_lim = 0.5 * (moiety(a) + moiety(b));
                if d <= moiety_lim {
                    linked = true;
                }
            }
            if linked {
                recs.push((a.to_string(), b.to_string()));
                let mut pair = vec![a.to_string(), b.to_string()];
                pair.sort();
                if !pairs.contains(&pair) {
                    pairs.push(pair);
                }
            }
        }
    }
    Ok((recs, pairs))
}

fn jupiter_lit(m: &Moment) -> EResult<Vec<String>> {
    let mut lit = Vec::new();
    for pid in SEVEN {
        if pid == "Jupiter" {
            continue;
        }
        let d = cdist(m.lon(pid)?, m.lon("Jupiter")?);
        let moiety_lim = 0.5 * (moiety(pid) + moiety("Jupiter"));
        if crate::election_scan_support::MAJOR_ASPECTS
            .iter()
            .any(|asp| (d - asp).abs() <= moiety_lim)
        {
            lit.push(pid.to_string());
        }
    }
    Ok(lit)
}

fn pattern_overview_core(
    bodies: &OverviewBodies,
    node_lon: Option<f64>,
    is_day: bool,
    linked_pairs: &[Vec<String>],
    link_records: &[(String, String)],
    loops: &[Vec<String>],
) -> Value {
    let ids: Vec<&str> = SEVEN
        .iter()
        .copied()
        .filter(|i| bodies.lon.contains_key(*i))
        .collect();
    // 龙脉
    let mut dragon = json!({"has": false});
    if let Some(node) = node_lon {
        if ids.len() == 7 {
            let mut side_a: Vec<&str> = Vec::new();
            let mut side_b: Vec<&str> = Vec::new();
            for pid in &ids {
                if norm360(bodies.lon[*pid] - node) < 180.0 {
                    side_a.push(pid);
                } else {
                    side_b.push(pid);
                }
            }
            let small = if side_a.len() <= side_b.len() { &side_a } else { &side_b };
            if small.is_empty() {
                dragon = json!({"has": true, "kind": "embrace"});
            } else if small.len() == 1 {
                dragon = json!({"has": true, "kind": "intercept", "lone": small[0]});
            } else if small.len() == 2 && linked_pairs.contains(&{
                let mut pair: Vec<String> = small.iter().map(|s| s.to_string()).collect();
                pair.sort();
                pair
            }) {
                dragon = json!({"has": true, "kind": "intercept", "pair": small});
            }
        }
    }
    // 孤月独明
    let lone_moon = if is_day {
        false
    } else {
        let above: Vec<&&str> = ids
            .iter()
            .filter(|pid| *bodies.above.get(**pid).unwrap_or(&false))
            .collect();
        above.len() == 1 && *above[0] == "Moon"
    };
    // 先验权力
    let in_or_rules = |pid: &str, h: i64| -> bool {
        if bodies.house.get(pid) == Some(&h) {
            return true;
        }
        bodies.rule_houses.get(pid).is_some_and(|r| r.contains(&h))
    };
    let apriori_link = |a: &str, b: &str| -> Option<&'static str> {
        if (in_or_rules(a, 8) && in_or_rules(b, 12)) || (in_or_rules(a, 12) && in_or_rules(b, 8)) {
            return Some("8_12");
        }
        if (in_or_rules(a, 8) && in_or_rules(b, 1)) || (in_or_rules(a, 1) && in_or_rules(b, 8)) {
            return Some("8_1");
        }
        None
    };
    let mut apriori = json!({"has": false, "links": []});
    let mut pairs_seen: Vec<(String, String)> = link_records.to_vec();
    for lp in loops {
        for x in 0..lp.len() {
            for y in x + 1..lp.len() {
                pairs_seen.push((lp[x].clone(), lp[y].clone()));
            }
        }
    }
    let mut links: Vec<Value> = Vec::new();
    for (a, b) in &pairs_seen {
        if let Some(w) = apriori_link(a, b) {
            links.push(json!({"a": a, "b": b, "which": w}));
        }
    }
    if !links.is_empty() {
        apriori = json!({"has": true, "links": links});
    }
    // 强吉木星
    let mut jupiter = json!({"present": false});
    if bodies.lon.contains_key("Jupiter") {
        let rh: Vec<i64> = bodies.rule_houses.get("Jupiter").cloned().unwrap_or_default();
        let mut rh_set: Vec<i64> = rh.clone();
        rh_set.sort_unstable();
        rh_set.dedup();
        let is69 = rh_set == vec![6, 9];
        let strong = !rh.iter().any(|h| JUP_WEAK_HOUSES.contains(h)) || is69;
        jupiter = json!({"present": true, "strong": strong, "lit": bodies.lit,
            "litCount": bodies.lit.len()});
    }
    let afflicted: Vec<&str> = ids
        .iter()
        .filter(|pid| {
            bodies
                .rule_houses
                .get(**pid)
                .is_some_and(|rh| rh.iter().any(|h| MALEFIC_HOUSES.contains(h)))
        })
        .copied()
        .collect();
    // 有情无情
    let mut sentients: Vec<Value> = Vec::new();
    for (a, b) in link_records {
        let purity = judge_realm_purity(&[
            (
                bodies.rule_houses.get(a).cloned().unwrap_or_default(),
                bodies.house.get(a).copied(),
            ),
            (
                bodies.rule_houses.get(b).cloned().unwrap_or_default(),
                bodies.house.get(b).copied(),
            ),
        ]);
        if let Some(purity) = purity {
            sentients.push(json!({"a": a, "b": b, "purity": purity}));
        }
    }
    json!({
        "dragon": dragon,
        "lone_moon": lone_moon,
        "apriori": apriori,
        "jupiter": jupiter,
        "afflicted": afflicted,
        "sentients": sentients,
    })
}

fn eval_pattern_overview(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let item = req_str(params, "item")?;
    if !OVERVIEW_ITEMS.contains(&item) {
        return Err(EvalError::Invalid(format!(
            "pattern_overview.item 需为 {}",
            OVERVIEW_ITEMS.join("/")
        )));
    }
    let planet = opt_str(params, "planet", "any").to_string();
    if planet != "any" && !SEVEN.contains(&planet.as_str()) {
        return Err(EvalError::Invalid("pattern_overview.planet 需为七政或 any".into()));
    }
    let which = opt_str(params, "which", "any").to_string();
    if (item == "apriori_power" || item == "eight_kill") && !["any", "8_12", "8_1"].contains(&which.as_str()) {
        return Err(EvalError::Invalid("pattern_overview.which 需为 any/8_12/8_1".into()));
    }
    let min_lit = params.get("minLit").and_then(num_of).unwrap_or(0.0) as i64;
    if item == "strong_jupiter" && !(0..=6).contains(&min_lit) {
        return Err(EvalError::Invalid("minLit 需为 0-6".into()));
    }
    let require_strong = params.get("requireStrong").map(|v| truthy(Some(v))).unwrap_or(true);
    let purity = opt_str(params, "purity", "any_pure").to_string();
    if item == "sentient_link" && !PURITY_KEYS.contains(&purity.as_str()) {
        return Err(EvalError::Invalid(format!("purity 需为 {}", PURITY_KEYS.join("/"))));
    }
    let (jd0, jd1) = domain;
    let need_links = ["dragon_intercept", "apriori_power", "eight_kill", "sentient_link"].contains(&item);
    let need_houses = ["apriori_power", "eight_kill", "strong_jupiter", "afflicted_ruler", "sentient_link", "lone_moon"].contains(&item);
    let need_above = item == "lone_moon";
    let need_sect = ["lone_moon", "eight_kill"].contains(&item);
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        let mut need: Vec<&str> = vec!["node"];
        if need_houses {
            need.push("houses");
            need.push("rules");
        }
        if need_above {
            need.push("above");
        }
        if need_sect {
            need.push("sect");
        }
        let snap = seven_snapshot(ctx, &m, &need)?;
        let mut bodies = OverviewBodies {
            lon: std::collections::HashMap::new(),
            house: std::collections::HashMap::new(),
            rule_houses: std::collections::HashMap::new(),
            above: std::collections::HashMap::new(),
            lit: Vec::new(),
        };
        for (pid, rec) in &snap.bodies {
            bodies.lon.insert(pid.clone(), rec.lon);
            if let Some(h) = rec.house {
                bodies.house.insert(pid.clone(), h);
            }
            if let Some(rh) = &rec.rule_houses {
                bodies.rule_houses.insert(pid.clone(), rh.clone());
            }
            if let Some(a) = rec.above {
                bodies.above.insert(pid.clone(), a);
            }
        }
        let (mut link_recs, mut link_pairs): (Vec<(String, String)>, Vec<Vec<String>>) = (Vec::new(), Vec::new());
        let mut loops: Vec<Vec<String>> = Vec::new();
        if need_links {
            let (recs, pairs) = link_records(ctx, &m)?;
            link_recs = recs;
            link_pairs = pairs;
            if item == "apriori_power" || item == "eight_kill" {
                let sign_idx: Vec<(&str, i64)> =
                    SEVEN.iter().map(|p| (*p, snap.bodies[*p].sign_idx)).collect();
                let disp = dispositors_core(&sign_idx);
                loops = disp["loops"]
                    .as_array()
                    .map(|v| {
                        v.iter()
                            .map(|lp| {
                                lp.as_array()
                                    .map(|x| x.iter().filter_map(|s| s.as_str().map(str::to_string)).collect())
                                    .unwrap_or_default()
                            })
                            .collect()
                    })
                    .unwrap_or_default();
            }
        }
        if item == "strong_jupiter" {
            bodies.lit = jupiter_lit(&m)?;
        }
        let ov = pattern_overview_core(
            &bodies,
            snap.node_lon,
            snap.is_day.unwrap_or(false),
            &link_pairs,
            &link_recs,
            &loops,
        );
        Ok(match item {
            "dragon_embrace" => {
                ov["dragon"]["has"].as_bool() == Some(true)
                    && ov["dragon"]["kind"].as_str() == Some("embrace")
            }
            "dragon_intercept" => {
                let d = &ov["dragon"];
                if !(d["has"].as_bool() == Some(true) && d["kind"].as_str() == Some("intercept")) {
                    return Ok(false);
                }
                if planet == "any" {
                    return Ok(true);
                }
                d["lone"].as_str() == Some(planet.as_str())
                    || d["pair"]
                        .as_array()
                        .is_some_and(|v| v.iter().any(|x| x.as_str() == Some(planet.as_str())))
            }
            "lone_moon" => ov["lone_moon"].as_bool() == Some(true),
            "apriori_power" | "eight_kill" => {
                let mut links: Vec<&Value> = ov["apriori"]["links"]
                    .as_array()
                    .map(|v| v.iter().collect())
                    .unwrap_or_default();
                if which != "any" {
                    links.retain(|l| l["which"].as_str() == Some(which.as_str()));
                }
                if planet != "any" {
                    links.retain(|l| {
                        l["a"].as_str() == Some(planet.as_str()) || l["b"].as_str() == Some(planet.as_str())
                    });
                }
                if links.is_empty() {
                    return Ok(false);
                }
                if item == "eight_kill" {
                    return Ok(!snap.is_day.unwrap_or(true));
                }
                true
            }
            "strong_jupiter" => {
                let j = &ov["jupiter"];
                if j["present"].as_bool() != Some(true) {
                    return Ok(false);
                }
                if require_strong && j["strong"].as_bool() != Some(true) {
                    return Ok(false);
                }
                j["litCount"].as_i64().unwrap_or(0) >= min_lit
            }
            "afflicted_ruler" => {
                let afflicted: Vec<&str> = ov["afflicted"]
                    .as_array()
                    .map(|v| v.iter().filter_map(|x| x.as_str()).collect())
                    .unwrap_or_default();
                if planet == "any" {
                    !afflicted.is_empty()
                } else {
                    afflicted.contains(&planet.as_str())
                }
            }
            _ => {
                let hits: Vec<&Value> = ov["sentients"]
                    .as_array()
                    .map(|v| v.iter().collect())
                    .unwrap_or_default();
                let hits: Vec<&&Value> = hits
                    .iter()
                    .filter(|s| {
                        planet == "any"
                            || s["a"].as_str() == Some(planet.as_str())
                            || s["b"].as_str() == Some(planet.as_str())
                    })
                    .collect();
                if purity == "any_pure" {
                    hits.iter().any(|s| s["purity"]["pure"].as_bool() == Some(true))
                } else {
                    hits.iter().any(|s| s["purity"]["realm"].as_str() == Some(purity.as_str()))
                }
            }
        })
    };
    let keys: Vec<&str> = SEVEN.to_vec();
    bool_ivs(pred, jd0, jd1, b_step(&keys, false))
}

fn eval_dispositor_cycle(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let mode = req_str(params, "mode")?;
    if !["final_is", "final_exists", "in_loop", "loop_exists"].contains(&mode) {
        return Err(EvalError::Invalid(
            "dispositor_cycle.mode 需为 final_is/final_exists/in_loop/loop_exists".into(),
        ));
    }
    let planet = params.get("planet").and_then(Value::as_str).unwrap_or("");
    if (mode == "final_is" || mode == "in_loop") && !SEVEN.contains(&planet) {
        return Err(EvalError::Invalid("dispositor_cycle.planet 需为七政".into()));
    }
    let (jd0, jd1) = domain;
    let planet_owned = planet.to_string();
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        let snap = seven_snapshot(ctx, &m, &[])?;
        let sign_idx: Vec<(&str, i64)> = SEVEN.iter().map(|p| (*p, snap.bodies[*p].sign_idx)).collect();
        let res = dispositors_core(&sign_idx);
        Ok(match mode {
            "final_is" => res["finals"]
                .as_array()
                .is_some_and(|v| v.iter().any(|x| x.as_str() == Some(planet_owned.as_str()))),
            "final_exists" => res["finals"].as_array().is_some_and(|v| !v.is_empty()),
            "in_loop" => res["loops"].as_array().is_some_and(|v| {
                v.iter().any(|lp| {
                    lp.as_array()
                        .is_some_and(|x| x.iter().any(|y| y.as_str() == Some(planet_owned.as_str())))
                })
            }),
            _ => res["loops"].as_array().is_some_and(|v| !v.is_empty()),
        })
    };
    let keys: Vec<&str> = SEVEN.to_vec();
    bool_ivs(pred, jd0, jd1, b_step(&keys, false))
}

// ---------------------------------------------------------------------------
// almuten_is / distribution_state
// ---------------------------------------------------------------------------

const HOUSE_SCORES_N: [i64; 12] = [12, 6, 3, 9, 7, 1, 10, 4, 5, 11, 8, 2];
const DIGNITY_SCORES_EXT: [(&str, i64); 7] = [
    ("ruler", 5), ("exalt", 4), ("dayTrip", 3), ("nightTrip", 3),
    ("partTrip", 3), ("term", 2), ("face", 1),
];

/// `_dig_scores_at`：某恒星化黄经处的必然尊贵积分表。
fn dig_scores_at(ctx: &Rc<ElectionContext>, lon_sid: f64) -> Vec<(&'static str, i64)> {
    let sign_idx = ((norm360(lon_sid) / 30.0).floor() as i64).rem_euclid(12) as usize;
    let dig = ctx.dignities.info(SIGNS[sign_idx], norm360(lon_sid) % 30.0);
    let mut out: Vec<(&'static str, i64)> = Vec::new();
    for (key, sc) in DIGNITY_SCORES_EXT {
        let oid = dig.get(key).and_then(Value::as_str).unwrap_or("");
        let Some(pid) = SEVEN.iter().find(|p| **p == oid).copied() else { continue };
        if let Some(entry) = out.iter_mut().find(|(k, _)| *k == pid) {
            entry.1 += sc;
        } else {
            out.push((pid, sc));
        }
    }
    out
}

/// `_almuten_winner` → (winner, totals)。
fn almuten_winner(ctx: &Rc<ElectionContext>, m: &Moment) -> EResult<(String, Vec<(&'static str, i64)>)> {
    let off = ctx.ayanamsa_deg(m.jd);
    let mut totals: Vec<(&'static str, i64)> = SEVEN.iter().map(|p| (*p, 0)).collect();
    let points = [
        m.lon("Sun")? - off,
        m.lon("Moon")? - off,
        m.asc()? - off,
        m.lot_lon("fortuna")? - off,
        m.syzygy_lon()? - off,
    ];
    for lon in points {
        for (pid, sc) in dig_scores_at(ctx, lon) {
            if let Some(entry) = totals.iter_mut().find(|(k, _)| *k == pid) {
                entry.1 += sc;
            }
        }
    }
    let (cusps, _angles) = m.houses()?;
    for pid in SEVEN {
        let hn = house_index(m.lon(pid)?, &cusps, ctx.house_advance());
        if let Some(entry) = totals.iter_mut().find(|(k, _)| *k == pid) {
            entry.1 += HOUSE_SCORES_N[(hn.clamp(1, 12) - 1) as usize];
        }
    }
    let mut winner = "Sun".to_string();
    let mut best = i64::MIN;
    for (pid, score) in &totals {
        if *score > best {
            best = *score;
            winner = (*pid).to_string();
        }
    }
    Ok((winner, totals))
}

fn eval_almuten_is(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let scope = opt_str(params, "scope", "chart");
    let planet = params.get("planet").and_then(Value::as_str).unwrap_or("");
    if !["chart", "topic"].contains(&scope) {
        return Err(EvalError::Invalid("almuten_is.scope 需为 chart/topic".into()));
    }
    if !SEVEN.contains(&planet) {
        return Err(EvalError::Invalid("almuten_is.planet 需为七政".into()));
    }
    let mut house = 0i64;
    if scope == "topic" {
        house = params.get("house").and_then(num_of).unwrap_or(0.0) as i64;
        if !(1..=12).contains(&house) {
            return Err(EvalError::Invalid("almuten_is.house 需为 1-12".into()));
        }
    }
    let (jd0, jd1) = domain;
    let planet_owned = planet.to_string();
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        if scope == "chart" {
            return Ok(almuten_winner(ctx, &m)?.0 == planet_owned);
        }
        let off = ctx.ayanamsa_deg(jd);
        let (cusps, _angles) = m.houses()?;
        let cusp = cusps[(house - 1) as usize];
        let scores = dig_scores_at(ctx, cusp - off);
        if scores.is_empty() {
            return Ok(false);
        }
        let mut best = i64::MIN;
        let mut winner = String::new();
        for pid in SEVEN {
            if let Some((_, sc)) = scores.iter().find(|(k, _)| *k == pid) {
                if *sc > best {
                    best = *sc;
                    winner = pid.to_string();
                }
            }
        }
        Ok(winner == planet_owned)
    };
    bool_ivs(pred, jd0, jd1, b_step(&["Sun"], true))
}

const ELEMENT_BY_SIGN: [&str; 4] = ["Fire", "Earth", "Air", "Water"];
const MODE_BY_SIGN: [&str; 3] = ["Cardinal", "Fixed", "Mutable"];

fn eval_distribution_state(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let axis = req_str(params, "axis")?;
    let key = req_str(params, "key")?;
    let op = opt_str(params, "op", "max");
    let valid_keys: [(&str, &[&str]); 3] = [
        ("element", &["Fire", "Earth", "Air", "Water"]),
        ("mode", &["Cardinal", "Fixed", "Mutable"]),
        ("hemisphere", &["east", "west", "above", "below"]),
    ];
    let Some((_, keys)) = valid_keys.iter().find(|(k, _)| *k == axis) else {
        return Err(EvalError::Invalid("distribution_state.axis 需为 element/mode/hemisphere".into()));
    };
    if !keys.contains(&key) {
        return Err(EvalError::Invalid(format!("distribution_state.key 非法({axis} 轴)")));
    }
    if !["max", "gte", "lte", "eq"].contains(&op) {
        return Err(EvalError::Invalid("distribution_state.op 需为 max/gte/lte/eq".into()));
    }
    let value = if op != "max" {
        let v = match params.get("value") {
            Some(Value::Null) | None => -1,
            Some(v) => num_of(v).map(|f| f as i64).unwrap_or(-99),
        };
        if !(0..=10).contains(&v) {
            return Err(EvalError::Invalid("distribution_state.value 需为 0-10".into()));
        }
        v
    } else {
        0
    };
    let include_outer = params.get("includeOuter").map(|v| truthy(Some(v))).unwrap_or(true);
    let mut planets: Vec<&str> = SEVEN.to_vec();
    if include_outer {
        planets.extend(OUTER3.iter().copied());
    }
    let (jd0, jd1) = domain;
    let key_owned = key.to_string();
    let axis_owned = axis.to_string();
    let op_owned = op.to_string();
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        let off = ctx.ayanamsa_deg(jd);
        let mut counts: Vec<(&str, i64)> = keys.iter().map(|k| (*k, 0)).collect();
        let asc = m.asc()?;
        let mc = m.mc()?;
        for pid in &planets {
            let lon = m.lon(pid)?;
            if axis_owned == "element" {
                let idx = ((norm360(lon - off) / 30.0).floor() as i64).rem_euclid(12) as usize;
                let k = ELEMENT_BY_SIGN[idx % 4];
                counts.iter_mut().find(|(n, _)| *n == k).unwrap().1 += 1;
            } else if axis_owned == "mode" {
                let idx = ((norm360(lon - off) / 30.0).floor() as i64).rem_euclid(12) as usize;
                let k = MODE_BY_SIGN[idx % 3];
                counts.iter_mut().find(|(n, _)| *n == k).unwrap().1 += 1;
            } else if key_owned == "above" || key_owned == "below" {
                let k = if py_mod(lon - asc, 360.0) < 180.0 { "below" } else { "above" };
                counts.iter_mut().find(|(n, _)| *n == k).unwrap().1 += 1;
            } else {
                let k = if py_mod(lon - mc, 360.0) < 180.0 { "east" } else { "west" };
                counts.iter_mut().find(|(n, _)| *n == k).unwrap().1 += 1;
            }
        }
        let n = counts.iter().find(|(k, _)| *k == key_owned).map(|(_, v)| *v).unwrap_or(0);
        Ok(match op_owned.as_str() {
            "max" => counts
                .iter()
                .filter(|(k, _)| *k != key_owned)
                .all(|(_, v)| n > *v),
            "gte" => n >= value,
            "lte" => n <= value,
            _ => n == value,
        })
    };
    let step = if axis == "hemisphere" {
        b_step(&["Sun"], true)
    } else {
        let keys7: Vec<&str> = SEVEN.to_vec();
        b_step(&keys7, false)
    };
    bool_ivs(pred, jd0, jd1, step)
}

// ---------------------------------------------------------------------------
// temperament（flatlib protocols.temperament）
// ---------------------------------------------------------------------------

const USEFUL_HOUSES: [i64; 7] = [1, 10, 11, 7, 4, 9, 5];
const ANGULAR_HOUSES: [i64; 4] = [1, 4, 7, 10];

fn ruler_of_sign_idx(ctx: &Rc<ElectionContext>, sign_idx: i64) -> String {
    ctx.dignities
        .info(SIGNS[sign_idx.rem_euclid(12) as usize], 15.0)
        .get("ruler")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string()
}

/// flatlib `protocols.temperament.Temperament(chart).getScore()` 的评分类（getModifiers 不参与计分）。
fn temperament_scores(ctx: &Rc<ElectionContext>, m: &Moment) -> EResult<Vec<&'static str>> {
    let chart = m.flat_chart()?;
    let policy = &ctx.orb_policy;
    let asc_sign_idx = ((chart.asc_lon / 30.0).floor() as i64).rem_euclid(12) as usize;
    let mut elements: Vec<&'static str> = Vec::new();
    // flatlib singleFactor 的行星对象分支序：Sun→季 element / Moon→月相 element / 七政→（aspect?座element:行星element）。
    let object_element = |id: &str, aspect: bool| -> Option<&'static str> {
        let obj = chart.object(id)?;
        if id == "Sun" {
            Some(sunseason_element(sign_sunseason(obj.sign_idx)))
        } else if id == "Moon" {
            Some(moonphase_element(chart.moon_phase()))
        } else if SEVEN.contains(&id) {
            if aspect {
                Some(sign_element(obj.sign_idx))
            } else {
                planet_element(id)
            }
        } else {
            None
        }
    };
    // Asc sign + Asc ruler + Asc ruler sign
    elements.push(sign_element(asc_sign_idx));
    let asc_ruler = chart
        .object(&ruler_of_sign_idx(ctx, asc_sign_idx as i64))
        .map(|o| o.id.clone())
        .unwrap_or_default();
    if let Some(pe) = object_element(&asc_ruler, false) {
        elements.push(pe);
    }
    let asc_ruler_sign = chart
        .object(&asc_ruler)
        .map(|o| o.sign_idx)
        .unwrap_or(0);
    elements.push(sign_element(asc_ruler_sign));
    // House1 planets
    let mut house1: Vec<String> = Vec::new();
    for obj in &chart.objects {
        if chart.in_house(obj.lon) == Some(1) {
            house1.push(obj.id.clone());
        }
    }
    let factor_of = |elements: &mut Vec<&'static str>, id: &str, aspect: bool| {
        if let Some(e) = object_element(id, aspect) {
            elements.push(e);
        }
    };
    for id in &house1 {
        factor_of(&mut elements, id, false);
    }
    // Conj Asc / asp Asc（planet 对象；Asc 为角度点 orb 0）
    let asc_point = AObj::angle("Asc", chart.asc_lon);
    let conj_asc: Vec<String> = chart
        .objects
        .iter()
        .filter(|o| o.is_planet && !house1.contains(&o.id))
        .filter(|o| {
            let a = AObj::from_chart(o);
            is_aspecting(&a, &asc_point, &[0.0], policy)
        })
        .map(|o| o.id.clone())
        .collect();
    for id in &conj_asc {
        factor_of(&mut elements, id, false);
    }
    let asp_asc: Vec<String> = chart
        .objects
        .iter()
        .filter(|o| o.is_planet)
        .filter(|o| {
            let a = AObj::from_chart(o);
            is_aspecting(&a, &asc_point, &[60.0, 90.0, 120.0, 180.0], policy)
        })
        .map(|o| o.id.clone())
        .collect();
    for id in &asp_asc {
        factor_of(&mut elements, id, true);
    }
    // Moon sign / phase / dispositor
    if let Some(moon) = chart.object("Moon") {
        elements.push(sign_element(moon.sign_idx));
        elements.push(moonphase_element(chart.moon_phase()));
        elements.push(sign_element(
            chart
                .object(&ruler_of_sign_idx(ctx, moon.sign_idx as i64))
                .map(|o| o.sign_idx)
                .unwrap_or(0),
        ));
        let moon_point = AObj::from_chart(moon);
        let conj_moon: Vec<String> = chart
            .objects
            .iter()
            .filter(|o| o.is_planet)
            .filter(|o| {
                let a = AObj::from_chart(o);
                is_aspecting(&a, &moon_point, &[0.0], policy)
            })
            .map(|o| o.id.clone())
            .collect();
        for id in &conj_moon {
            factor_of(&mut elements, id, false);
        }
        let asp_moon: Vec<String> = chart
            .objects
            .iter()
            .filter(|o| o.is_planet)
            .filter(|o| {
                let a = AObj::from_chart(o);
                is_aspecting(&a, &moon_point, &[60.0, 90.0, 120.0, 180.0], policy)
            })
            .map(|o| o.id.clone())
            .collect();
        for id in &asp_moon {
            factor_of(&mut elements, id, true);
        }
    }
    // Sun season
    if let Some(sun) = chart.object("Sun") {
        elements.push(sunseason_element(sign_sunseason(sun.sign_idx)));
    }
    Ok(elements)
}

fn eval_temperament(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let kind = req_str(params, "kind")?;
    let value = req_str(params, "value")?;
    let op = opt_str(params, "op", "dominant");
    let keys: [(&str, &[&str]); 2] = [
        ("temperament", &["Choleric", "Melancholic", "Sanguine", "Phlegmatic"]),
        ("quality", &["Hot", "Cold", "Dry", "Humid"]),
    ];
    let Some((_, valid)) = keys.iter().find(|(k, _)| *k == kind) else {
        return Err(EvalError::Invalid("temperament.kind 需为 temperament/quality".into()));
    };
    if !valid.contains(&value) {
        return Err(EvalError::Invalid(format!("temperament.value 非法({kind})")));
    }
    if !["dominant", "gte", "lte"].contains(&op) {
        return Err(EvalError::Invalid("temperament.op 需为 dominant/gte/lte".into()));
    }
    let count = if op != "dominant" {
        let v = match params.get("count") {
            Some(Value::Null) | None => -1,
            Some(v) => num_of(v).map(|f| f as i64).unwrap_or(-99),
        };
        if !(0..=12).contains(&v) {
            return Err(EvalError::Invalid("temperament.count 需为 0-12".into()));
        }
        v
    } else {
        0
    };
    let (jd0, jd1) = domain;
    let kind_owned = kind.to_string();
    let value_owned = value.to_string();
    let op_owned = op.to_string();
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        let elements = temperament_scores(ctx, &m)?;
        let mut temperaments: Vec<(&str, i64)> = vec![
            ("Choleric", 0), ("Melancholic", 0), ("Sanguine", 0), ("Phlegmatic", 0),
        ];
        let mut qualities: Vec<(&str, i64)> = vec![("Hot", 0), ("Cold", 0), ("Dry", 0), ("Humid", 0)];
        for element in elements {
            let t = element_temperament(element);
            temperaments.iter_mut().find(|(k, _)| *k == t).unwrap().1 += 1;
            let tq = temperament_quality(t);
            for q in tq {
                qualities.iter_mut().find(|(k, _)| *k == q).unwrap().1 += 1;
            }
        }
        let table: &[(&str, i64)] = if kind_owned == "temperament" { &temperaments } else { &qualities };
        let n = table.iter().find(|(k, _)| *k == value_owned).map(|(_, v)| *v).unwrap_or(0);
        Ok(match op_owned.as_str() {
            "dominant" => table
                .iter()
                .filter(|(k, _)| *k != value_owned)
                .all(|(_, v)| n > *v),
            "gte" => n >= count,
            _ => n <= count,
        })
    };
    bool_ivs(pred, jd0, jd1, b_step(&["Sun"], true))
}

// ---------------------------------------------------------------------------
// accidental_score / classical_pattern
// ---------------------------------------------------------------------------

const ACC_INNER: [&str; 2] = ["Mercury", "Venus"];
const ACC_OUTER: [&str; 3] = ["Mars", "Jupiter", "Saturn"];
const ACC_MALEFICS: [&str; 2] = ["Mars", "Saturn"];
const ARCUS_VISIONIS: [(&str, f64); 5] = [
    ("Mercury", 10.0), ("Venus", 5.0), ("Mars", 11.5), ("Jupiter", 10.0), ("Saturn", 11.0),
];

fn accidental_score_at(ctx: &Rc<ElectionContext>, m: &Moment, pid: &str) -> EResult<i64> {
    let mut score: i64 = 0;
    let lon = m.lon(pid)?;
    let (cusps, _angles) = m.houses()?;
    let hn = house_index(lon, &cusps, ctx.house_advance());
    if [1, 4, 7, 10].contains(&hn) {
        score += 5;
    } else if [2, 5, 8, 11].contains(&hn) {
        score += 3;
    } else {
        score -= 2;
    }
    if pid != "Sun" && pid != "Moon" {
        let ms = flatlib_mean_motion(pid).unwrap_or(1.0);
        score += if m.lonspeed(pid)?.abs() > ms.abs() { 2 } else { -2 };
    }
    let sun_lon = m.lon("Sun")?;
    if pid != "Sun" {
        let el = wrap180(lon - sun_lon);
        if ACC_OUTER.contains(&pid) && el < 0.0 {
            score += 2;
        } else if ACC_INNER.contains(&pid) && el > 0.0 {
            score += 2;
        }
        if let Some((_, arcus)) = ARCUS_VISIONIS.iter().find(|(k, _)| *k == pid) {
            let d = el.abs();
            if d <= ctx.eff.cazimi_orb {
                score += 5;
            } else if d < ctx.eff.combust_orb {
                score -= 5;
            } else if d >= *arcus {
                score += 5;
            }
        }
    }
    if pid == "Moon" {
        let me = py_mod(lon - sun_lon, 360.0);
        score += if me > 0.0 && me < 180.0 { 2 } else { -2 };
    }
    for (bid, w) in [("Jupiter", 5i64), ("Venus", 4), ("Saturn", -5), ("Mars", -4)] {
        if bid != pid && wrap180(lon - m.lon(bid)?).abs() <= chart_orb(pid, bid) {
            score += w;
        }
    }
    if m.whole_sign_house(pid)? == joy_house(pid).unwrap_or(0) {
        score += 5;
    }
    if !ACC_MALEFICS.contains(&pid) {
        let mut left = false;
        let mut right = false;
        for mid in ACC_MALEFICS {
            let el = wrap180(m.lon(mid)? - lon);
            if (-7.0..0.0).contains(&el) {
                left = true;
            } else if el > 0.0 && el <= 7.0 {
                right = true;
            }
        }
        if left && right {
            score -= 5;
        }
    }
    Ok(score)
}

fn eval_accidental_score(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let planet = req_str(params, "planet")?;
    let op = opt_str(params, "op", "gte");
    if !SEVEN.contains(&planet) {
        return Err(EvalError::Invalid("accidental_score.planet 需为七政".into()));
    }
    if !["gte", "lte", "top1"].contains(&op) {
        return Err(EvalError::Invalid("accidental_score.op 需为 gte/lte/top1".into()));
    }
    let value = if op != "top1" {
        let v = match params.get("value") {
            Some(Value::Null) | None => -99.0,
            Some(v) => num_of(v).unwrap_or(-98.0),
        };
        if !(-30.0..=40.0).contains(&v) {
            return Err(EvalError::Invalid("accidental_score.value 需在 -30..40".into()));
        }
        v
    } else {
        0.0
    };
    let (jd0, jd1) = domain;
    let op_owned = op.to_string();
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        let n = accidental_score_at(ctx, &m, planet)?;
        if op_owned == "gte" {
            return Ok(n as f64 >= value);
        }
        if op_owned == "lte" {
            return Ok(n as f64 <= value);
        }
        for pid in SEVEN {
            if pid != planet && !(n > accidental_score_at(ctx, &m, pid)?) {
                return Ok(false);
            }
        }
        Ok(true)
    };
    bool_ivs(pred, jd0, jd1, b_step(&[planet], true))
}

fn classical_hits(ctx: &Rc<ElectionContext>, m: &Moment, want: &str) -> EResult<Vec<Value>> {
    let off = ctx.ayanamsa_deg(m.jd);
    let mut lons: Vec<(&str, f64)> = Vec::new();
    for pid in SEVEN {
        lons.push((pid, m.lon(pid)?));
    }
    let lon_of = |k: &str| lons.iter().find(|(n, _)| *n == k).map(|(_, v)| *v).unwrap_or(0.0);
    let is_day = m.is_diurnal(&ctx.eff.sect_buffer)?;
    let mut out: Vec<Value> = Vec::new();
    if want == "doryphory" {
        let merc_oriental = wrap180(lon_of("Mercury") - lon_of("Sun")) < 0.0;
        let mut sect_pl: Vec<&str> = if is_day {
            let mut v = vec!["Sun", "Jupiter", "Saturn"];
            if merc_oriental {
                v.push("Mercury");
            }
            v
        } else {
            let mut v = vec!["Moon", "Venus", "Mars"];
            if !merc_oriental {
                v.push("Mercury");
            }
            v
        };
        let light = if is_day { "Sun" } else { "Moon" };
        let ll = lon_of(light);
        for pid in sect_pl.drain(..) {
            if pid == light {
                continue;
            }
            let el = wrap180(lon_of(pid) - ll);
            if (-15.0..=-7.0).contains(&el) {
                out.push(json!({"planet": pid, "light": light}));
            }
        }
        return Ok(out);
    }
    if want == "overcoming" {
        let ovr = [(8i64, "trine"), (9, "square"), (10, "sextile")];
        let sidx: Vec<(&str, i64)> = SEVEN
            .iter()
            .map(|pid| (*pid, ((norm360(lon_of(pid) - off) / 30.0).floor() as i64).rem_euclid(12)))
            .collect();
        for a in SEVEN {
            for b in SEVEN {
                if a == b {
                    continue;
                }
                let offn = (sidx.iter().find(|(k, _)| *k == a).unwrap().1
                    - sidx.iter().find(|(k, _)| *k == b).unwrap().1)
                    .rem_euclid(12);
                if let Some((_, asp)) = ovr.iter().find(|(k, _)| *k == offn) {
                    out.push(json!({"over": a, "under": b, "aspect": asp}));
                }
            }
        }
        return Ok(out);
    }
    // besieging（度数围攻 ±7 夹且间无他星）
    for tid in SEVEN {
        if tid == "Mars" || tid == "Saturn" {
            continue;
        }
        let t = lon_of(tid);
        let mut left: Option<(&str, f64)> = None;
        let mut right: Option<(&str, f64)> = None;
        for mid in ["Mars", "Saturn"] {
            let el = wrap180(lon_of(mid) - t);
            if (-7.0..0.0).contains(&el) {
                left = Some((mid, el));
            } else if el > 0.0 && el <= 7.0 {
                right = Some((mid, el));
            }
        }
        if let (Some(left), Some(right)) = (left, right) {
            let between = SEVEN.iter().any(|oid| {
                !(oid == &tid || oid == &left.0 || oid == &right.0)
                    && left.1 < wrap180(lon_of(oid) - t)
                    && wrap180(lon_of(oid) - t) < right.1
            });
            if !between {
                out.push(json!({"planet": tid, "left": left.0, "right": right.0}));
            }
        }
    }
    Ok(out)
}

fn eval_classical_pattern(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let pattern = req_str(params, "pattern")?;
    if !["doryphory", "overcoming", "besieging_degree"].contains(&pattern) {
        return Err(EvalError::Invalid(
            "classical_pattern.pattern 需为 doryphory/overcoming/besieging_degree".into(),
        ));
    }
    let planet = opt_str(params, "planet", "any").to_string();
    let over = opt_str(params, "over", "any").to_string();
    let under = opt_str(params, "under", "any").to_string();
    let aspect_kind = opt_str(params, "aspectKind", "any").to_string();
    for v in [&planet, &over, &under] {
        if v != "any" && !SEVEN.contains(&v.as_str()) {
            return Err(EvalError::Invalid("classical_pattern 星槽需为七政或 any".into()));
        }
    }
    if !["any", "trine", "square", "sextile"].contains(&aspect_kind.as_str()) {
        return Err(EvalError::Invalid("aspectKind 需为 any/trine/square/sextile".into()));
    }
    if pattern == "overcoming" && over != "any" && over == under {
        return Err(EvalError::Invalid("over/under 不能相同".into()));
    }
    let (jd0, jd1) = domain;
    let want = if pattern == "besieging_degree" { "besieging" } else { pattern };
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        let hits = classical_hits(ctx, &m, want)?;
        Ok(if pattern == "doryphory" {
            hits.iter().any(|h| planet == "any" || h["planet"].as_str() == Some(planet.as_str()))
        } else if pattern == "overcoming" {
            hits.iter().any(|h| {
                (over == "any" || h["over"].as_str() == Some(over.as_str()))
                    && (under == "any" || h["under"].as_str() == Some(under.as_str()))
                    && (aspect_kind == "any" || h["aspect"].as_str() == Some(aspect_kind.as_str()))
            })
        } else {
            hits.iter().any(|h| planet == "any" || h["planet"].as_str() == Some(planet.as_str()))
        })
    };
    let fast = pattern == "doryphory";
    let keys: Vec<&str> = SEVEN.to_vec();
    bool_ivs(pred, jd0, jd1, b_step(&keys, fast))
}

// ---------------------------------------------------------------------------
// eminence_level
// ---------------------------------------------------------------------------

fn self_dignities(ctx: &Rc<ElectionContext>, m: &Moment, pid: &str) -> EResult<Vec<&'static str>> {
    let lon = sid_lon(m, pid, ctx)?;
    let sign_idx = ((lon / 30.0).floor() as i64).rem_euclid(12) as usize;
    let dig = ctx.dignities.info(SIGNS[sign_idx], lon % 30.0);
    Ok([
        "ruler", "exalt", "dayTrip", "nightTrip", "partTrip", "term", "face", "exile", "fall",
    ]
    .iter()
    .filter(|k| dig.get(**k).and_then(Value::as_str) == Some(pid))
    .copied()
    .collect())
}

fn aspected_by(m: &Moment, pid: &str, pid_lon: f64, bid: &str) -> EResult<bool> {
    let d = cdist(pid_lon, m.lon(bid)?);
    let moiety_lim = 0.5 * (moiety(pid) + moiety(bid));
    Ok(crate::election_scan_support::MAJOR_ASPECTS
        .iter()
        .any(|asp| (d - asp).abs() <= moiety_lim))
}

fn eminence_total(ctx: &Rc<ElectionContext>, m: &Moment) -> EResult<f64> {
    let off = ctx.ayanamsa_deg(m.jd);
    let (cusps, _angles) = m.houses()?;
    let is_day = m.is_diurnal(&ctx.eff.sect_buffer)?;
    let house_of_lon = |lon: f64| house_index(lon, &cusps, ctx.house_advance());
    let sign_idx = |lon: f64| ((norm360(lon - off) / 30.0).floor() as i64).rem_euclid(12);
    // s1 两光
    let mut s1 = 0.0f64;
    for pid in ["Sun", "Moon"] {
        let lon = m.lon(pid)?;
        let h = house_of_lon(lon);
        let mut pt = 0.0f64;
        if USEFUL_HOUSES.contains(&h) {
            pt = if ANGULAR_HOUSES.contains(&h) { 1.0 } else { 0.5 };
        }
        let mal: Vec<f64> = ["Mars", "Saturn"]
            .iter()
            .map(|x| m.lon(x))
            .collect::<EResult<Vec<f64>>>()?
            .into_iter()
            .filter(|x| house_of_lon(*x) == h)
            .collect();
        if mal.len() >= 2 && mal.iter().any(|x| *x < lon) && mal.iter().any(|x| *x > lon) {
            pt = 0.0;
        }
        s1 += pt;
    }
    let s1 = (py_round(s1 * 2.0) / 2.0).min(2.0);
    // s2 福点及主星
    let mut s2 = 0.0f64;
    let f_lon = m.lot_lon("fortuna")?;
    if ANGULAR_HOUSES.contains(&house_of_lon(f_lon)) {
        s2 += 1.0;
    }
    let lord = ruler_of_sign_idx(ctx, sign_idx(f_lon));
    let lord_digs = self_dignities(ctx, m, &lord)?;
    let lord_good = lord_digs.iter().any(|d| *d != "exile" && *d != "fall")
        || aspected_by(m, &lord, m.lon(&lord)?, "Venus")?
        || aspected_by(m, &lord, m.lon(&lord)?, "Jupiter")?;
    if lord_good {
        s2 += 1.0;
    }
    let s2 = s2.min(2.0);
    // s3 持矛
    let light = if is_day { "Sun" } else { "Moon" };
    let lh = house_of_lon(m.lon(light)?);
    let mut guards = 0i64;
    for gid in ["Venus", "Jupiter", "Mercury", "Mars", "Saturn"] {
        let same_sect = if ["Sun", "Jupiter", "Saturn"].contains(&gid) {
            is_day
        } else if ["Moon", "Venus", "Mars"].contains(&gid) {
            !is_day
        } else {
            (wrap180(m.lon("Mercury")? - m.lon("Sun")?) < 0.0) == is_day
        };
        let digs = self_dignities(ctx, m, gid)?;
        let strong = digs.iter().any(|d| *d == "ruler" || *d == "exalt");
        if !same_sect && !strong {
            continue;
        }
        let gh = house_of_lon(m.lon(gid)?);
        let dd = (gh - lh).abs();
        if dd.min(12 - dd) <= 1 {
            guards += 1;
        }
    }
    let s3 = if guards == 0 {
        0.0
    } else if guards >= 2 {
        2.0
    } else {
        1.0
    };
    // s4 盘主有力（上升座庙主）
    let asc_lord = ruler_of_sign_idx(ctx, sign_idx(m.asc()?));
    let mut s4 = 0.0f64;
    if ANGULAR_HOUSES.contains(&house_of_lon(m.lon(&asc_lord)?)) {
        s4 += 1.0;
    }
    let asc_lord_digs = self_dignities(ctx, m, &asc_lord)?;
    if asc_lord_digs.iter().any(|d| *d == "ruler" || *d == "exalt") {
        s4 += 1.0;
    }
    let s4 = s4.min(2.0);
    // s5 四显赫点
    let mut s5 = 0.0f64;
    for key in ["fortuna", "spirit", "basis", "exaltation"] {
        let lon = m.lot_lon(key)?;
        if !USEFUL_HOUSES.contains(&house_of_lon(lon)) {
            continue;
        }
        let lord = ruler_of_sign_idx(ctx, sign_idx(lon));
        let digs = self_dignities(ctx, m, &lord)?;
        if !digs.iter().any(|d| *d == "exile" || *d == "fall") {
            s5 += 0.5;
        }
    }
    let s5 = (py_round(s5 * 2.0) / 2.0).min(2.0);
    Ok(py_round((s1 + s2 + s3 + s4 + s5) * 2.0) / 2.0)
}

fn eval_eminence_level(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let op = opt_str(params, "op", "band");
    if !["gte", "lte", "band"].contains(&op) {
        return Err(EvalError::Invalid("eminence_level.op 需为 gte/lte/band".into()));
    }
    let band = params.get("band").and_then(Value::as_str).unwrap_or("");
    let value = if op == "band" {
        if !["eminent", "notable", "ordinary", "obscure"].contains(&band) {
            return Err(EvalError::Invalid("band 需为 eminent/notable/ordinary/obscure".into()));
        }
        0.0
    } else {
        let v = match params.get("value") {
            Some(Value::Null) | None => -1.0,
            Some(v) => num_of(v).unwrap_or(-2.0),
        };
        if !(0.0..=10.0).contains(&v) {
            return Err(EvalError::Invalid("eminence_level.value 需为 0-10".into()));
        }
        v
    };
    let (jd0, jd1) = domain;
    let op_owned = op.to_string();
    let band_owned = band.to_string();
    let pred = |jd: f64| -> EResult<bool> {
        let mm = ctx.moment(jd)?;
        let t = eminence_total(ctx, &mm)?;
        Ok(match op_owned.as_str() {
            "gte" => t >= value,
            "lte" => t <= value,
            "band" => match band_owned.as_str() {
                "eminent" => t >= 8.0,
                "notable" => (6.0..8.0).contains(&t),
                "ordinary" => (3.0..6.0).contains(&t),
                _ => t < 3.0,
            },
            _ => false,
        })
    };
    bool_ivs(pred, jd0, jd1, b_step(&["Sun"], true))
}

// ---------------------------------------------------------------------------
// antiscia / fixed_star / planetary_hour
// ---------------------------------------------------------------------------

fn eval_antiscia(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let planet = req_str(params, "planet")?;
    ctx.swe_id(planet)?;
    let kind = req_str(params, "kind")?;
    if kind != "antiscia" && kind != "contra" {
        return Err(EvalError::Invalid("antiscia.kind 需为 antiscia/contra".into()));
    }
    let orb = match params.get("orb").and_then(num_of) {
        Some(v) if v != 0.0 => v,
        _ => 1.0,
    };
    if !(0.05..=5.0).contains(&orb) {
        return Err(EvalError::Invalid("antiscia.orb 需在 0.05-5".into()));
    }
    let point = params.get("target").cloned().unwrap_or(Value::Null);
    let resolved = resolve_point(&point, ctx)?;
    let (jd0, jd1) = domain;
    let rel = max_speed(planet) + resolved.t_speed;
    let step = if rel > 300.0 {
        0.0015
    } else {
        let window = 2.0 * orb / rel.max(1e-6);
        (0.4 * window).max(0.02).min(if rel > 1.0 { 1.0 } else { 3.0 })
    };
    let g = |jd: f64| -> EResult<f64> {
        let m = ctx.moment(jd)?;
        let lon = m.lon(planet)?;
        let mirror = if kind == "antiscia" { 180.0 - lon } else { 360.0 - lon };
        Ok(wrap180(mirror - resolved.lon_at(&m, ctx)?).abs() - orb)
    };
    neg_ivs(g, jd0, jd1, step)
}

fn eval_fixed_star(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let star = req_str(params, "star")?;
    let point = params.get("target").cloned().unwrap_or(Value::Null);
    let orb = match params.get("orb").and_then(num_of) {
        Some(v) if v != 0.0 => v,
        _ => 1.0,
    };
    if !(0.1..=5.0).contains(&orb) {
        return Err(EvalError::Invalid("fixed_star.orb 需在 0.1-5".into()));
    }
    let (jd0, jd1) = domain;
    let star_lon = match ctx.session.fixed_star(0.5 * (jd0 + jd1), star, SWIEPH) {
        Ok(xx) => norm360(xx[0]),
        Err(_) => return Err(EvalError::Invalid(format!("未知恒星名 {}", py_repr(&Value::String(star.to_string()))))),
    };
    let resolved = resolve_point(&point, ctx)?;
    let rel = resolved.t_speed.max(1e-6);
    let window = 2.0 * orb / rel;
    let step = if rel > 300.0 {
        0.0015
    } else {
        (0.4 * window).max(0.02).min(3.0)
    };
    let g = |jd: f64| -> EResult<f64> {
        let m = ctx.moment(jd)?;
        Ok(wrap180(resolved.lon_at(&m, ctx)? - star_lon).abs() - orb)
    };
    neg_ivs(g, jd0, jd1, step)
}

const DAY_RULER_BY_DOW: [&str; 7] =
    ["Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Sun"];
const CHALDEAN_DESC: [&str; 7] =
    ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"];

/// `_zone_hours`（'+08:00' → 8.0；'-05:30' → -5.5）。
fn zone_hours(zone: &str) -> f64 {
    let s = if zone.trim().is_empty() { "+00:00" } else { zone };
    let sign = if s.starts_with('-') { -1.0 } else { 1.0 };
    let body = s.trim_start_matches(['+', '-']);
    let mut parts = body.split(':');
    let hh: f64 = parts.next().and_then(|p| p.trim().parse().ok()).unwrap_or(0.0);
    let mm: f64 = parts.next().and_then(|p| p.trim().parse().ok()).unwrap_or(0.0);
    sign * (hh + mm / 60.0)
}

/// pyswisseph `day_of_week`（0=周一..6=周日）。
fn day_of_week(jd: f64) -> i64 {
    ((jd + 1.0).floor() as i64).rem_euclid(7)
}

fn eval_planetary_hour(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let kind = req_str(params, "kind")?;
    let planet = req_str(params, "planet")?;
    if kind != "hour_ruler" && kind != "day_ruler" {
        return Err(EvalError::Invalid("planetary_hour.kind 需为 hour_ruler/day_ruler".into()));
    }
    if !SEVEN.contains(&planet) {
        return Err(EvalError::Invalid("planetary_hour.planet 需为七政".into()));
    }
    let (jd0, jd1) = domain;
    let geo = [ctx.lon, ctx.lat, ctx.alt];
    let next_evt = |jd: f64, which: i32| -> Option<f64> {
        ctx.session.rise_set_transit(jd, 0, which, geo).ok()
    };
    let mut rises: Vec<f64> = Vec::new();
    let mut t = jd0 - 1.5;
    let guard = (jd1 - jd0) as i64 + 8;
    for _ in 0..guard {
        let Some(nxt) = next_evt(t, 1) else { break };
        if nxt <= t {
            break;
        }
        if nxt > jd1 + 1.8 {
            rises.push(nxt);
            break;
        }
        rises.push(nxt);
        t = nxt + 1e-4;
    }
    let mut out: Vec<Interval> = Vec::new();
    for i in 0..rises.len().saturating_sub(1) {
        let sr = rises[i];
        let sr_next = rises[i + 1];
        if sr_next <= jd0 || sr >= jd1 {
            continue;
        }
        let dow = day_of_week(sr + zone_hours(&ctx.zone) / 24.0);
        let day_ruler = DAY_RULER_BY_DOW[dow.rem_euclid(7) as usize];
        if kind == "day_ruler" {
            if day_ruler == planet {
                out.push((sr.max(jd0), sr_next.min(jd1)));
            }
            continue;
        }
        let Some(ss) = next_evt(sr + 1e-4, 2) else { continue };
        if ss >= sr_next {
            continue;
        }
        let start_idx = CHALDEAN_DESC.iter().position(|r| *r == day_ruler).unwrap_or(0);
        let day_len = (ss - sr) / 12.0;
        let night_len = (sr_next - ss) / 12.0;
        for k in 0..24i64 {
            let ruler = CHALDEAN_DESC[((start_idx as i64 + k) % 7) as usize];
            if ruler != planet {
                continue;
            }
            let (s, e) = if k < 12 {
                (sr + k as f64 * day_len, sr + (k + 1) as f64 * day_len)
            } else {
                (ss + (k - 12) as f64 * night_len, ss + (k - 11) as f64 * night_len)
            };
            let s = s.max(jd0);
            let e = e.min(jd1);
            if e > s {
                out.push((s, e));
            }
        }
    }
    Ok(norm_intervals(&out))
}

// ---------------------------------------------------------------------------
// lifespan_state
// ---------------------------------------------------------------------------

const APHETIC_RULES: [(&str, [(i64, i64); 6], [i64; 3], bool, bool, bool); 3] = [
    ("ptolemy", [(10, 5), (1, 4), (11, 3), (7, 2), (9, 1), (0, 0)], [0; 3], false, false, false),
    ("alcabitius", [(10, 5), (1, 4), (11, 3), (7, 2), (8, 1), (9, 1)], [7, 8, 9], false, true, false),
    ("dorotheus", [(10, 5), (1, 4), (11, 3), (7, 2), (9, 1), (0, 0)], [0; 3], true, false, true),
];
const HYLEG_ORDER_DAY: [&str; 5] = ["sun", "moon", "asc", "fortune", "syzygy"];
const HYLEG_ORDER_NIGHT: [&str; 5] = ["moon", "sun", "asc", "fortune", "syzygy"];
const LIFE_DIG_ORDER: [&str; 5] = ["ruler", "exalt", "term", "trip", "face"];

fn sign_aspect(lon_a: f64, lon_b: f64) -> Option<f64> {
    let d = ((norm360(lon_a) / 30.0).floor() as i64 - (norm360(lon_b) / 30.0).floor() as i64).abs();
    let d = d.min(12 - d);
    match d {
        0 => Some(0.0),
        2 => Some(60.0),
        3 => Some(90.0),
        4 => Some(120.0),
        6 => Some(180.0),
        _ => None,
    }
}

fn life_lords(ctx: &Rc<ElectionContext>, lon_sid: f64, is_day: bool) -> Map<String, Value> {
    let sign_idx = ((norm360(lon_sid) / 30.0).floor() as i64).rem_euclid(12) as usize;
    let dig = ctx.dignities.info(SIGNS[sign_idx], norm360(lon_sid) % 30.0);
    let mut out = Map::new();
    out.insert("ruler".into(), dig.get("ruler").cloned().unwrap_or(Value::Null));
    out.insert("exalt".into(), dig.get("exalt").cloned().unwrap_or(Value::Null));
    out.insert(
        "trip".into(),
        dig.get(if is_day { "dayTrip" } else { "nightTrip" })
            .cloned()
            .unwrap_or(Value::Null),
    );
    out.insert("term".into(), dig.get("term").cloned().unwrap_or(Value::Null));
    out.insert("face".into(), dig.get("face").cloned().unwrap_or(Value::Null));
    out
}

struct LifeState {
    hyleg: Option<&'static str>,
    alcocoden: Option<String>,
    oikodespotes: Option<&'static str>,
    kurios: String,
    afflicted: bool,
}

fn life_state(ctx: &Rc<ElectionContext>, m: &Moment, method: &str) -> EResult<LifeState> {
    let is_day = m.is_diurnal(&ctx.eff.sect_buffer)?;
    let rule = APHETIC_RULES
        .iter()
        .find(|(k, _, _, _, _, _)| *k == method)
        .map(|(_, houses, gender, use_gender, five, downgrade)| {
            (*houses, *gender, *use_gender, *five, *downgrade)
        })
        .unwrap_or((APHETIC_RULES[0].1, APHETIC_RULES[0].2, false, false, false));
    let (rule_houses, rule_gender_houses, rule_use_gender, rule_five_degree, rule_downgrade) = rule;
    let off = ctx.ayanamsa_deg(m.jd);
    let pts: [(&'static str, f64); 5] = [
        ("sun", m.lon("Sun")? - off),
        ("moon", m.lon("Moon")? - off),
        ("asc", m.asc()? - off),
        ("fortune", m.lot_lon("fortuna")? - off),
        ("syzygy", m.syzygy_lon()? - off),
    ];
    let (cusps, _angles) = m.houses()?;
    let point_of = |key: &str| pts.iter().find(|(k, _)| *k == key).map(|(_, v)| *v).unwrap_or(0.0);
    let house_of = |lon_sid: f64| house_index(norm360(lon_sid + off), &cusps, ctx.house_advance());
    let gender_of = |lon_sid: f64| -> &'static str {
        if ((norm360(lon_sid) / 30.0).floor() as i64) % 2 == 0 {
            "masculine"
        } else {
            "feminine"
        }
    };
    let pref_of = |key: &str| -> Option<&'static str> {
        if key == "sun" {
            Some("masculine")
        } else if key == "moon" {
            Some("feminine")
        } else {
            None
        }
    };
    let aphetic = |key: &str| -> (bool, i64) {
        let lon = point_of(key);
        let mut h = house_of(lon);
        if rule_five_degree {
            let nxt = (h % 12) + 1;
            let nc = cusps[(nxt - 1) as usize];
            let d = wrap180(nc - norm360(lon + off));
            if d > 0.0 && d <= 5.0 {
                h = nxt;
            }
        }
        if !rule_houses.iter().any(|(hh, _)| *hh == h) {
            return (false, h);
        }
        if rule_gender_houses.contains(&h) {
            if let Some(pref) = pref_of(key) {
                if gender_of(lon) != pref {
                    return (false, h);
                }
            }
        }
        if rule_use_gender {
            if let Some(pref) = pref_of(key) {
                if gender_of(lon) != pref {
                    return (false, h);
                }
            }
        }
        (true, h)
    };
    let alcocoden_for = |hy_key: &str| -> EResult<Option<String>> {
        let lords = life_lords(ctx, point_of(hy_key), is_day);
        for dig in LIFE_DIG_ORDER {
            let pid = lords.get(dig).and_then(Value::as_str).unwrap_or("");
            if !SEVEN.contains(&pid) {
                continue;
            }
            if sign_aspect(norm360(m.lon(pid)? - off), point_of(hy_key)).is_some() {
                return Ok(Some(pid.to_string()));
            }
        }
        Ok(None)
    };
    let mut hyleg: Option<&'static str> = None;
    for key in if is_day { HYLEG_ORDER_DAY } else { HYLEG_ORDER_NIGHT } {
        let (ok, _h) = aphetic(key);
        if !ok {
            continue;
        }
        if rule_downgrade && alcocoden_for(key)?.is_none() {
            continue;
        }
        hyleg = Some(key);
        break;
    }
    let alc = match hyleg {
        Some(h) => alcocoden_for(h)?,
        None => None,
    };
    let oiko = hyleg.map(|h| DOMICILE_BY_SIGN[((norm360(point_of(h)) / 30.0).floor() as i64).rem_euclid(12) as usize]);
    // kurios
    let mut totals: Vec<(&'static str, i64)> = SEVEN.iter().map(|p| (*p, 0)).collect();
    let digw = [("ruler", 5i64), ("exalt", 4), ("trip", 3), ("term", 2), ("face", 1)];
    for key in ["sun", "moon", "asc", "fortune", "syzygy"] {
        let lords = life_lords(ctx, point_of(key), is_day);
        for (dig, w) in digw {
            let pid = lords.get(dig).and_then(Value::as_str).unwrap_or("");
            if let Some(entry) = totals.iter_mut().find(|(k, _)| *k == pid) {
                entry.1 += w;
            }
        }
    }
    for pid in SEVEN {
        let hn = house_index(m.lon(pid)?, &cusps, ctx.house_advance());
        totals.iter_mut().find(|(k, _)| *k == pid).unwrap().1 +=
            HOUSE_SCORES_N[(hn.clamp(1, 12) - 1) as usize];
    }
    let mut kurios = "Sun".to_string();
    let mut best = i64::MIN;
    for (pid, score) in &totals {
        if *score > best {
            best = *score;
            kurios = (*pid).to_string();
        }
    }
    let mut afflicted = false;
    if let Some(h) = hyleg {
        for mid in ["Mars", "Saturn"] {
            let asp = sign_aspect(norm360(m.lon(mid)? - off), point_of(h));
            if asp == Some(0.0) || asp == Some(90.0) || asp == Some(180.0) {
                afflicted = true;
                break;
            }
        }
    }
    Ok(LifeState { hyleg, alcocoden: alc, oikodespotes: oiko, kurios, afflicted })
}

fn eval_lifespan_state(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let item = req_str(params, "item")?;
    let items = [
        "hyleg_is", "alcocoden_is", "epikratetor_is", "oikodespotes_is", "kurios_is", "medical_crisis",
    ];
    if !items.contains(&item) {
        return Err(EvalError::Invalid(format!("lifespan_state.item 需为 {}", items.join("/"))));
    }
    let method = opt_str(params, "method", "ptolemy");
    if !["ptolemy", "alcabitius", "dorotheus"].contains(&method) {
        return Err(EvalError::Invalid("method 需为 ptolemy/alcabitius/dorotheus".into()));
    }
    let point = params.get("point").and_then(Value::as_str).unwrap_or("");
    let planet = params.get("planet").and_then(Value::as_str).unwrap_or("");
    if item == "hyleg_is" || item == "epikratetor_is" {
        if !["sun", "moon", "asc", "fortune", "syzygy", "none"].contains(&point) {
            return Err(EvalError::Invalid("point 需为 sun/moon/asc/fortune/syzygy/none".into()));
        }
    }
    if ["alcocoden_is", "oikodespotes_is", "kurios_is"].contains(&item) {
        if planet != "none" && !SEVEN.contains(&planet) {
            return Err(EvalError::Invalid("planet 需为七政或 none".into()));
        }
    }
    let (jd0, jd1) = domain;
    let point_owned = point.to_string();
    let planet_owned = planet.to_string();
    let pred = |jd: f64| -> EResult<bool> {
        let mm = ctx.moment(jd)?;
        let st = life_state(ctx, &mm, method)?;
        Ok(match item {
            "hyleg_is" | "epikratetor_is" => (st.hyleg.unwrap_or("none")) == point_owned,
            "alcocoden_is" => st.alcocoden.as_deref().unwrap_or("none") == planet_owned,
            "oikodespotes_is" => st.oikodespotes.unwrap_or("none") == planet_owned,
            "kurios_is" => st.kurios == planet_owned,
            _ => st.afflicted,
        })
    };
    bool_ivs(pred, jd0, jd1, b_step(&["Sun"], true))
}

// ---------------------------------------------------------------------------
// besieged（election_scan._besieged_core + _eval_besieged）
// ---------------------------------------------------------------------------

const RAY_OFFSETS: [f64; 8] = [0.0, 60.0, -60.0, 90.0, -90.0, 120.0, -120.0, 180.0];

fn side_dist(target_lon: f64, lon: f64) -> f64 {
    wrap180(lon - target_lon)
}

fn nearest_body_each_side(
    target: &str,
    lons: &[(String, f64)],
    pool: &[String],
) -> (Option<String>, Option<f64>, Option<String>, Option<f64>) {
    let t = lons.iter().find(|(k, _)| k == target).map(|(_, v)| *v).unwrap_or(0.0);
    let (mut fwd, mut back): (Option<String>, Option<String>) = (None, None);
    let (mut fwd_d, mut back_d) = (1e9f64, 1e9f64);
    for key in pool {
        if key == target {
            continue;
        }
        let d = side_dist(t, lons.iter().find(|(k, _)| k == key).map(|(_, v)| *v).unwrap_or(0.0));
        if d >= 0.0 {
            if d < fwd_d {
                fwd = Some(key.clone());
                fwd_d = d;
            }
        } else if -d < back_d {
            back = Some(key.clone());
            back_d = -d;
        }
    }
    (
        fwd.clone(),
        if fwd.is_some() { Some(fwd_d) } else { None },
        back.clone(),
        if back.is_some() { Some(back_d) } else { None },
    )
}

fn besieged_core(params: &Value, lons: &[(String, f64)]) -> bool {
    let target = params.get("target").and_then(Value::as_str).unwrap_or("");
    let ba = params.get("besiegerA").and_then(Value::as_str).unwrap_or("");
    let bb = params.get("besiegerB").and_then(Value::as_str).unwrap_or("");
    let mode = opt_str(params, "mode", "body");
    let orb_l = match params.get("orbLeft").and_then(num_of) {
        Some(v) if v != 0.0 => v,
        _ => 8.0,
    };
    let orb_r = match params.get("orbRight").and_then(num_of) {
        Some(v) if v != 0.0 => v,
        _ => 8.0,
    };
    let rescue = params.get("rescue").cloned().unwrap_or(Value::Null);
    let rescue_on = rescue.get("enabled").map(|v| truthy(Some(v))).unwrap_or(true);
    let rescuers: Vec<String> = match rescue.get("rescuers") {
        Some(Value::Array(list)) => list.iter().filter_map(|v| v.as_str().map(str::to_string)).collect(),
        _ => vec!["Venus".to_string(), "Jupiter".to_string()],
    };
    let rescue_body = rescue.get("byBody").map(|v| truthy(Some(v))).unwrap_or(true);
    let rescue_ray = rescue.get("byRay").map(|v| truthy(Some(v))).unwrap_or(false);
    let t = lons.iter().find(|(k, _)| k == target).map(|(_, v)| *v).unwrap_or(0.0);
    let lon_of = |k: &str| lons.iter().find(|(n, _)| n == k).map(|(_, v)| *v).unwrap_or(0.0);
    if mode == "body" {
        let pool: Vec<String> = SEVEN
            .iter()
            .filter(|k| **k != target)
            .map(|k| k.to_string())
            .collect();
        let (fwd, fwd_d, back, back_d) = nearest_body_each_side(target, lons, &pool);
        let (Some(fwd), Some(back)) = (fwd, back) else { return false };
        if !((fwd == ba && back == bb) || (fwd == bb && back == ba)) {
            return false;
        }
        if fwd_d.unwrap_or(1e9) > orb_l || back_d.unwrap_or(1e9) > orb_r {
            return false;
        }
        if rescue_on && rescue_body {
            for rk in &rescuers {
                if lons.iter().any(|(k, _)| k == rk) && rk != ba && rk != bb && rk != target {
                    let d = side_dist(t, lon_of(rk));
                    if (d >= 0.0 && d < fwd_d.unwrap_or(1e9))
                        || (d < 0.0 && d > -back_d.unwrap_or(1e9))
                    {
                        return false;
                    }
                }
            }
        }
        return true;
    }
    let side_rays = |key: &str| -> (Option<f64>, Option<f64>) {
        let (mut fwd_best, mut back_best): (Option<f64>, Option<f64>) = (None, None);
        for off in RAY_OFFSETS {
            let d = side_dist(t, lon_of(key) + off);
            if d >= 0.0 {
                if fwd_best.is_none() || d < fwd_best.unwrap() {
                    fwd_best = Some(d);
                }
            } else if back_best.is_none() || -d < back_best.unwrap() {
                back_best = Some(-d);
            }
        }
        (fwd_best, back_best)
    };
    let (a_fwd, a_back) = side_rays(ba);
    let (b_fwd, b_back) = side_rays(bb);
    let mut combos: Vec<(f64, f64)> = Vec::new();
    if let (Some(f), Some(b)) = (a_fwd, b_back) {
        combos.push((f, b));
    }
    if let (Some(f), Some(b)) = (b_fwd, a_back) {
        combos.push((f, b));
    }
    let mut hit: Option<(f64, f64)> = None;
    for (fwd_d, back_d) in combos {
        if fwd_d <= orb_l && back_d <= orb_r {
            if hit.is_none() || (fwd_d + back_d) < (hit.unwrap().0 + hit.unwrap().1) {
                hit = Some((fwd_d, back_d));
            }
        }
    }
    let Some((fwd_d, back_d)) = hit else { return false };
    if rescue_on {
        for rk in &rescuers {
            if !lons.iter().any(|(k, _)| k == rk) || rk == ba || rk == bb || rk == target {
                continue;
            }
            if rescue_body {
                let d = side_dist(t, lon_of(rk));
                if (d >= 0.0 && d < fwd_d) || (d < 0.0 && d > -back_d) {
                    return false;
                }
            }
            if rescue_ray {
                let (rf, rb) = side_rays(rk);
                if (rf.is_some() && rf.unwrap() < fwd_d) || (rb.is_some() && rb.unwrap() < back_d) {
                    return false;
                }
            }
        }
    }
    true
}

pub fn eval_besieged(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let target = req_str(params, "target")?;
    let ba = req_str(params, "besiegerA")?;
    let bb = req_str(params, "besiegerB")?;
    for k in [target, ba, bb] {
        ctx.swe_id(k)?;
    }
    if target == ba || target == bb || ba == bb {
        return Err(EvalError::Invalid("besieged 三星必须互异".into()));
    }
    let mode = opt_str(params, "mode", "body");
    if mode != "body" && mode != "ray" {
        return Err(EvalError::Invalid("besieged.mode 需为 body/ray".into()));
    }
    let mitigation = params.get("mitigation").cloned().unwrap_or(Value::Null);
    let reception_breaks = mitigation
        .get("receptionBreaks")
        .map(|v| truthy(Some(v)))
        .unwrap_or(false);
    let rescuers: Vec<String> = match params.get("rescue").and_then(|r| r.get("rescuers")) {
        Some(Value::Array(list)) => list.iter().filter_map(|v| v.as_str().map(str::to_string)).collect(),
        _ => vec!["Venus".to_string(), "Jupiter".to_string()],
    };
    let (jd0, jd1) = domain;
    let mut keys: Vec<&str> = vec![target, ba, bb];
    if mode == "body" {
        keys.extend(SEVEN.iter().copied());
    }
    keys.extend(rescuers.iter().map(|s| s.as_str()));
    keys.sort_unstable();
    keys.dedup();
    let params_owned = params.clone();
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        let mut lons: Vec<(String, f64)> = Vec::new();
        for k in SEVEN {
            lons.push((k.to_string(), m.lon(k)?));
        }
        for extra in [target, ba, bb] {
            if !lons.iter().any(|(k, _)| k == extra) {
                lons.push((extra.to_string(), m.lon(extra)?));
            }
        }
        for extra in &rescuers {
            if !lons.iter().any(|(k, _)| k == extra) {
                lons.push((extra.clone(), m.lon(extra)?));
            }
        }
        if !besieged_core(&params_owned, &lons) {
            return Ok(false);
        }
        if reception_breaks {
            let chart = m.flat_chart()?;
            for other in [ba, bb] {
                for (x, y) in [(target, other), (other, target)] {
                    let digs: Vec<&str> = chart
                        .in_dignities(&ctx.dignities, x, y)
                        .into_iter()
                        .filter(|d| *d != "exile" && *d != "fall")
                        .collect();
                    if !digs.is_empty() {
                        return Ok(false);
                    }
                }
            }
        }
        Ok(true)
    };
    bool_ivs(pred, jd0, jd1, b_step(&keys, false))
}

// ---------------------------------------------------------------------------
// ext 分派
// ---------------------------------------------------------------------------

pub fn eval_leaf(
    ctx: &Rc<ElectionContext>,
    kind: &str,
    params: &Value,
    domain: Interval,
) -> EResult<Vec<Interval>> {
    match kind {
        "light_dynamics" => eval_light_dynamics(ctx, params, domain),
        "royal_attendance" => eval_royal_attendance(ctx, params, domain),
        "sect_joy" => eval_sect_joy(ctx, params, domain),
        "degree_state" => eval_degree_state(ctx, params, domain),
        "decan_state" => eval_decan_state(ctx, params, domain),
        "pattern_overview" => eval_pattern_overview(ctx, params, domain),
        "dispositor_cycle" => eval_dispositor_cycle(ctx, params, domain),
        "almuten_is" => eval_almuten_is(ctx, params, domain),
        "distribution_state" => eval_distribution_state(ctx, params, domain),
        "temperament" => eval_temperament(ctx, params, domain),
        "accidental_score" => eval_accidental_score(ctx, params, domain),
        "classical_pattern" => eval_classical_pattern(ctx, params, domain),
        "eminence_level" => eval_eminence_level(ctx, params, domain),
        "antiscia" => eval_antiscia(ctx, params, domain),
        "fixed_star" => eval_fixed_star(ctx, params, domain),
        "planetary_hour" => eval_planetary_hour(ctx, params, domain),
        "lifespan_state" => eval_lifespan_state(ctx, params, domain),
        "besieged" => eval_besieged(ctx, params, domain),
        other => Err(EvalError::Invalid(format!("unknown condition type: {}", py_repr(&Value::String(other.to_string()))))),
    }
}

// ---------------------------------------------------------------------------
// explain（R4 单时刻逐叶判读）
// ---------------------------------------------------------------------------

const SIGN_CN: [&str; 12] = [
    "白羊", "金牛", "双子", "巨蟹", "狮子", "处女",
    "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼",
];
fn cn(pid: &str) -> &'static str {
    match pid {
        "Sun" => "日",
        "Moon" => "月",
        "Mercury" => "水",
        "Venus" => "金",
        "Mars" => "火",
        "Jupiter" => "木",
        "Saturn" => "土",
        "Uranus" => "天",
        "Neptune" => "海",
        "Pluto" => "冥",
        "North Node" => "北交",
        "South Node" => "南交",
        "Chiron" => "凯龙",
        _ => "",
    }
}
fn cn_or(pid: Option<&str>) -> &'static str {
    match pid {
        Some(p) => {
            let c = cn(p);
            if c.is_empty() {
                ""
            } else {
                c
            }
        }
        None => "",
    }
}

fn fmt_pos(ctx: &Rc<ElectionContext>, m: &Moment, pid: &str) -> EResult<String> {
    let lon = sid_lon(m, pid, ctx)?;
    let d = lon % 30.0;
    let sign_idx = ((lon / 30.0).floor() as i64).rem_euclid(12) as usize;
    let minutes = ((d - d.floor()) * 60.0).round_ties_even() as i64 % 60;
    Ok(format!(
        "{}在{} {}°{:02}′",
        cn(pid),
        SIGN_CN[sign_idx],
        d.floor() as i64,
        minutes
    ))
}

pub fn leaf_actual(ctx: &Rc<ElectionContext>, m: &Moment, leaf: &Value) -> String {
    match leaf_actual_inner(ctx, m, leaf) {
        Ok(text) => text,
        Err(_) => "—".to_string(),
    }
}

fn leaf_actual_inner(ctx: &Rc<ElectionContext>, m: &Moment, leaf: &Value) -> EResult<String> {
    let t = leaf.get("type").and_then(Value::as_str).unwrap_or("");
    let params = leaf.get("params").cloned().unwrap_or(Value::Null);
    let p = &params;
    Ok(match t {
        "aspect" => {
            let a = p.get("planetA").and_then(Value::as_str).unwrap_or("");
            let b = p.get("planetB").and_then(Value::as_str).unwrap_or("");
            let d = cdist(m.lon(a)?, m.lon(b)?);
            let rel = m.lonspeed(a)? - m.lonspeed(b)?;
            let angle = p.get("angle").and_then(num_of).unwrap_or(0.0);
            let res = d - angle;
            let motion = if (res > 0.0) == (rel < 0.0) { "入相位" } else { "出相位" };
            let angle_text = match p.get("angle") {
                Some(Value::Number(n)) => format!("{n}"),
                Some(Value::String(s)) => s.clone(),
                _ => "0".to_string(),
            };
            format!(
                "{}—{} 角距 {:.2}°(距 {}° 差 {:.2}°)·{}",
                cn(a), cn(b), d, angle_text, res.abs(), motion
            )
        }
        "in_sign" => fmt_pos(ctx, m, p.get("planet").and_then(Value::as_str).unwrap_or(""))?,
        "in_house" => {
            let planet = p.get("planet").and_then(Value::as_str).unwrap_or("");
            let (cusps, _angles) = m.houses()?;
            let hn = house_index(m.lon(planet)?, &cusps, ctx.house_advance());
            format!("{}在 {} 宫", cn(planet), hn)
        }
        "reception" | "mutual_reception" => {
            let a = p.get("planetA").and_then(Value::as_str).unwrap_or("");
            let b = p.get("planetB").and_then(Value::as_str).unwrap_or("");
            let chart = m.flat_chart()?;
            let ab = chart.in_dignities(&ctx.dignities, b, a);
            let ba = chart.in_dignities(&ctx.dignities, a, b);
            let join = |v: &[&str]| -> String {
                if v.is_empty() {
                    "无".to_string()
                } else {
                    v.join("/")
                }
            };
            format!(
                "{}位含{}尊贵:{};{}位含{}尊贵:{}",
                cn(b), cn(a), join(&ab), cn(a), cn(b), join(&ba)
            )
        }
        "rulership" => {
            let mode = p.get("mode").and_then(Value::as_str).unwrap_or("");
            let key = if mode == "rules" {
                p.get("planetB").and_then(Value::as_str).unwrap_or("")
            } else {
                p.get("planetA").and_then(Value::as_str).unwrap_or("")
            };
            let lon = sid_lon(m, key, ctx)?;
            let sign_idx = ((lon / 30.0).floor() as i64).rem_euclid(12) as usize;
            let ruler = DOMICILE_BY_SIGN[sign_idx];
            format!("{}落{},庙主={}", cn(key), SIGN_CN[sign_idx], cn(ruler))
        }
        "dignity_state" => {
            let planet = p.get("planet").and_then(Value::as_str).unwrap_or("");
            let digs = self_dignities(ctx, m, planet)?;
            let sp = m.lonspeed(planet)?;
            let mut sorted: Vec<&str> = digs.clone();
            sorted.sort_unstable();
            let joined = if sorted.is_empty() { "无".to_string() } else { sorted.join("/") };
            format!("{} 尊贵:{};速 {:+.3}°/日", cn(planet), joined, sp)
        }
        "considerations" => {
            let lon_speed = m.lonspeed("Moon")?.abs();
            let _ = lon_speed;
            format!(
                "月速 {:.2}°/日;{}",
                m.lonspeed("Moon")?.abs(),
                fmt_pos(ctx, m, "Moon")?
            )
        }
        "besieged" => {
            let target = p.get("target").and_then(Value::as_str).unwrap_or("");
            let mut lons: Vec<(&str, f64)> = Vec::new();
            for pid in SEVEN {
                lons.push((pid, m.lon(pid)?));
            }
            let comp = companions_core(&lons, target);
            format!(
                "{} 前={} 后={}",
                cn(target),
                cn_or(comp["firstOccidental"].as_str()),
                cn_or(comp["firstOriental"].as_str())
            )
        }
        "aspect_pattern" | "chart_shape" => {
            let mut parts = String::from("盘面七政:");
            for (i, pid) in SEVEN.iter().enumerate() {
                if i > 0 {
                    parts.push(' ');
                }
                parts.push_str(&format!("{}{:.0}°", cn(pid), m.lon(pid)?));
            }
            parts
        }
        "point_relation" => {
            let point = p.get("point").cloned().unwrap_or(Value::Null);
            let resolved = resolve_point(&point, ctx)?;
            let planet = p.get("planet").and_then(Value::as_str).unwrap_or("");
            if ["parallel", "contraparallel"].contains(&p.get("relation").and_then(Value::as_str).unwrap_or("")) {
                let da = m.equatorial(planet)?.decl;
                let dt = resolved.decl_at(m, ctx)?;
                format!("赤纬 {da:+.2}° vs {dt:+.2}°")
            } else {
                let d = cdist(m.lon(planet)?, resolved.lon_at(m, ctx)?);
                format!("{}与点角距 {:.2}°", cn(planet), d)
            }
        }
        "numeric" => {
            let planet = p.get("planet").and_then(Value::as_str).unwrap_or("");
            let field = p.get("field").and_then(Value::as_str).unwrap_or("");
            let (kind, _circular) = match field {
                "Long" => ("lon", true),
                "Lat" => ("lat", false),
                "LongSpeed" => ("lonspeed", false),
                "LatSpeed" => ("latspeed", false),
                "RA" => ("ra", true),
                "RASpeed" => ("raspeed", false),
                "Decl" => ("decl", false),
                "DeclSpeed" => ("declspeed", false),
                "Azimuth" => ("azimuth", true),
                "Altitude" => ("altitude", false),
                _ => return Ok("—".to_string()),
            };
            let ak = p.get("altitudeKind").and_then(Value::as_str).unwrap_or("true");
            let v = numeric_value_pub(m, planet, kind, ak)?;
            format!("{} {} = {:.4}", cn(planet), field, v)
        }
        "midpoint" => {
            let a = p.get("a").and_then(Value::as_str).unwrap_or("");
            let b = p.get("b").and_then(Value::as_str).unwrap_or(a);
            let la = m.lon(a)?;
            let lb = m.lon(b)?;
            let mid = norm360(la + wrap180(lb - la) / 2.0);
            format!("中点 {:.2}°", mid)
        }
        "day_window" => {
            let rec = date_time_from_jd(m.jd, &ctx.zone);
            format!("当地时刻 {}", &rec.datetime[11..16])
        }
        "light_dynamics" => {
            let bodies = snap_for_light(ctx, m)?;
            let item = p.get("item").and_then(Value::as_str).unwrap_or("");
            let node_lon = if item == "bending" { Some(m.planet("North Node")?.lon) } else { None };
            let void_classical = p.get("voidClassical").map(|v| truthy(Some(v))).unwrap_or(false);
            let res = light_dynamics_core(&bodies, node_lon, void_classical, &mean_speed_table());
            let recs: Vec<Value> = res[item].as_array().cloned().unwrap_or_default();
            if recs.is_empty() {
                return Ok("此刻无该学说记录".to_string());
            }
            let fmt = |r: &Value| -> String {
                r.as_object()
                    .map(|obj| {
                        obj.iter()
                            .take(4)
                            .map(|(k, v)| match v.as_str() {
                                Some(s) if !cn(s).is_empty() => format!("{k}={}", cn(s)),
                                Some(s) => format!("{k}={s}"),
                                None => format!("{k}={v}"),
                            })
                            .collect::<Vec<_>>()
                            .join("·")
                    })
                    .unwrap_or_default()
            };
            recs.iter().take(3).map(fmt).collect::<Vec<_>>().join(";")
        }
        "royal_attendance" => {
            let reference = p.get("ref").and_then(Value::as_str).unwrap_or("");
            let mut lons: Vec<(&str, f64)> = Vec::new();
            for pid in SEVEN {
                lons.push((pid, m.lon(pid)?));
            }
            let comp = companions_core(&lons, reference);
            format!(
                "{} 第一西没={},第一东升={}",
                cn(reference),
                cn_or(comp["firstOccidental"].as_str()),
                cn_or(comp["firstOriental"].as_str())
            )
        }
        "sect_joy" => {
            let item = p.get("item").and_then(Value::as_str).unwrap_or("");
            let is_day = m.is_diurnal(&ctx.eff.sect_buffer)?;
            if item == "diurnal" {
                return Ok(if is_day { "昼盘".into() } else { "夜盘".into() });
            }
            let pid = p.get("planet").and_then(Value::as_str).unwrap_or("");
            if item == "hayyiz" {
                let level = hayyiz_level(ctx, m, pid, is_day)?;
                return Ok(format!("{} 得时档={}", cn(pid), level));
            }
            if item == "house_joy" {
                return Ok(format!(
                    "{} 整宫 {} 宫(喜乐宫 {})",
                    cn(pid),
                    m.whole_sign_house(pid)?,
                    joy_house(pid).unwrap_or(0)
                ));
            }
            format!("{}{}", fmt_pos(ctx, m, pid)?, if is_day { ";昼盘" } else { ";夜盘" })
        }
        "pattern_overview" => {
            let need = ["node", "houses", "rules", "above", "sect"];
            let snap = seven_snapshot(ctx, m, &need)?;
            let (link_recs, link_pairs) = link_records(ctx, m)?;
            let sign_idx: Vec<(&str, i64)> = SEVEN.iter().map(|p2| (*p2, snap.bodies[*p2].sign_idx)).collect();
            let disp = dispositors_core(&sign_idx);
            let loops: Vec<Vec<String>> = disp["loops"]
                .as_array()
                .map(|v| {
                    v.iter()
                        .map(|lp| {
                            lp.as_array()
                                .map(|x| x.iter().filter_map(|s| s.as_str().map(str::to_string)).collect())
                                .unwrap_or_default()
                        })
                        .collect()
                })
                .unwrap_or_default();
            let mut bodies = OverviewBodies {
                lon: std::collections::HashMap::new(),
                house: std::collections::HashMap::new(),
                rule_houses: std::collections::HashMap::new(),
                above: std::collections::HashMap::new(),
                lit: Vec::new(),
            };
            for (pid, rec) in &snap.bodies {
                bodies.lon.insert(pid.clone(), rec.lon);
                if let Some(h) = rec.house {
                    bodies.house.insert(pid.clone(), h);
                }
                if let Some(rh) = &rec.rule_houses {
                    bodies.rule_houses.insert(pid.clone(), rh.clone());
                }
                if let Some(a) = rec.above {
                    bodies.above.insert(pid.clone(), a);
                }
            }
            let item = p.get("item").and_then(Value::as_str).unwrap_or("");
            if item == "strong_jupiter" {
                bodies.lit = jupiter_lit(m)?;
            }
            let ov = pattern_overview_core(
                &bodies,
                snap.node_lon,
                snap.is_day.unwrap_or(false),
                &link_pairs,
                &link_recs,
                &loops,
            );
            if item == "dragon_embrace" || item == "dragon_intercept" {
                let d = &ov["dragon"];
                let mut text = format!("龙脉:{}", d["kind"].as_str().unwrap_or("分布均衡"));
                if let Some(lone) = d["lone"].as_str() {
                    text.push_str(&format!("·孤星{}", cn(lone)));
                }
                return Ok(text);
            }
            if item == "lone_moon" {
                return Ok(if ov["lone_moon"].as_bool() == Some(true) {
                    "孤月独明".into()
                } else {
                    "非孤月".into()
                });
            }
            if item == "apriori_power" || item == "eight_kill" {
                let ls = ov["apriori"]["links"].as_array().cloned().unwrap_or_default();
                let joined = ls
                    .iter()
                    .take(3)
                    .map(|x| {
                        format!(
                            "{}-{}({})",
                            cn(x["a"].as_str().unwrap_or("")),
                            cn(x["b"].as_str().unwrap_or("")),
                            x["which"].as_str().unwrap_or("")
                        )
                    })
                    .collect::<Vec<_>>()
                    .join(";");
                return Ok(format!("联结:{}", if joined.is_empty() { "无".into() } else { joined }));
            }
            if item == "strong_jupiter" {
                let j = &ov["jupiter"];
                return Ok(format!(
                    "木星{}·照耀{}星",
                    if j["strong"].as_bool() == Some(true) { "强吉" } else { "非强吉" },
                    j["litCount"].as_i64().unwrap_or(0)
                ));
            }
            if item == "afflicted_ruler" {
                let xs: Vec<&str> = ov["afflicted"]
                    .as_array()
                    .map(|v| v.iter().filter_map(|x| x.as_str()).collect())
                    .unwrap_or_default();
                let joined = xs.iter().map(|x| cn(x)).collect::<Vec<_>>().join("/");
                return Ok(format!("后天凶星:{}", if joined.is_empty() { "无".into() } else { joined }));
            }
            let ss = ov["sentients"].as_array().cloned().unwrap_or_default();
            let joined = ss
                .iter()
                .take(3)
                .map(|x| {
                    format!(
                        "{}-{}·{}",
                        cn(x["a"].as_str().unwrap_or("")),
                        cn(x["b"].as_str().unwrap_or("")),
                        x["purity"]["realm"].as_str().unwrap_or("")
                    )
                })
                .collect::<Vec<_>>()
                .join(";");
            format!("有情联结:{}", if joined.is_empty() { "无".into() } else { joined })
        }
        "dispositor_cycle" => {
            let snap = seven_snapshot(ctx, m, &[])?;
            let sign_idx: Vec<(&str, i64)> = SEVEN.iter().map(|p2| (*p2, snap.bodies[*p2].sign_idx)).collect();
            let res = dispositors_core(&sign_idx);
            let mut finals: Vec<&str> = res["finals"]
                .as_array()
                .map(|v| v.iter().filter_map(|x| x.as_str()).collect())
                .unwrap_or_default();
            finals.sort_unstable();
            let finals_text = finals.iter().map(|x| cn(x)).collect::<Vec<_>>().join("/");
            let loops_text = res["loops"]
                .as_array()
                .map(|v| {
                    v.iter()
                        .map(|lp| {
                            lp.as_array()
                                .map(|x| {
                                    x.iter()
                                        .map(|y| cn(y.as_str().unwrap_or("")))
                                        .collect::<Vec<_>>()
                                        .join("-")
                                })
                                .unwrap_or_default()
                        })
                        .collect::<Vec<_>>()
                        .join(";")
                })
                .unwrap_or_default();
            format!(
                "终极主宰:{};环:{}",
                if finals_text.is_empty() { "无".into() } else { finals_text },
                if loops_text.is_empty() { "无".into() } else { loops_text }
            )
        }
        "almuten_is" => {
            if p.get("scope").and_then(Value::as_str) == Some("topic") {
                let off = ctx.ayanamsa_deg(m.jd);
                let (cusps, _angles) = m.houses()?;
                let house = p.get("house").and_then(num_of).unwrap_or(1.0) as i64;
                let cusp = cusps[(house - 1).clamp(0, 11) as usize];
                let scores = dig_scores_at(ctx, cusp - off);
                let mut winner: Option<&str> = None;
                let mut best = i64::MIN;
                for pid in SEVEN {
                    if let Some((_, sc)) = scores.iter().find(|(k, _)| *k == pid) {
                        if *sc > best {
                            best = *sc;
                            winner = Some(pid);
                        }
                    }
                }
                return Ok(format!("第{}宫题主星={}", house, cn_or(winner)));
            }
            let (winner, totals) = almuten_winner(ctx, m)?;
            let score = totals.iter().find(|(k, _)| *k == winner).map(|(_, v)| *v).unwrap_or(0);
            format!("盘主={}({}分)", cn(&winner), score)
        }
        "distribution_state" => "分布实况见比较值".to_string(),
        "temperament" => {
            let elements = temperament_scores(ctx, m)?;
            let mut temperaments: Vec<(&str, i64)> = vec![
                ("Choleric", 0), ("Melancholic", 0), ("Sanguine", 0), ("Phlegmatic", 0),
            ];
            let mut qualities: Vec<(&str, i64)> = vec![("Hot", 0), ("Cold", 0), ("Dry", 0), ("Humid", 0)];
            for element in elements {
                let tt = element_temperament(element);
                temperaments.iter_mut().find(|(k, _)| *k == tt).unwrap().1 += 1;
                for q in temperament_quality(tt) {
                    qualities.iter_mut().find(|(k, _)| *k == q).unwrap().1 += 1;
                }
            }
            let table = if p.get("kind").and_then(Value::as_str) == Some("temperament") {
                temperaments
            } else {
                qualities
            };
            table
                .iter()
                .map(|(k, v)| format!("{}{v}", &k[..4]))
                .collect::<Vec<_>>()
                .join(" ")
        }
        "accidental_score" => {
            let planet = p.get("planet").and_then(Value::as_str).unwrap_or("");
            let score = accidental_score_at(ctx, m, planet)?;
            format!("{} 偶然分={}", cn(planet), score)
        }
        "classical_pattern" => {
            let pattern = p.get("pattern").and_then(Value::as_str).unwrap_or("");
            let want = if pattern == "besieging_degree" { "besieging" } else { pattern };
            let hits = classical_hits(ctx, m, want)?;
            let text = hits
                .iter()
                .take(3)
                .map(|h| {
                    let map = h.as_object().cloned().unwrap_or_default();
                    let inner = map
                        .iter()
                        .map(|(k, v)| match v.as_str() {
                            Some(s) => format!("'{k}': '{}'", if cn(s).is_empty() { s.to_string() } else { cn(s).to_string() }),
                            None => format!("'{k}': {v}"),
                        })
                        .collect::<Vec<_>>()
                        .join(", ");
                    format!("{{{inner}}}")
                })
                .collect::<Vec<_>>()
                .join("; ");
            format!("命中:{}", if text.is_empty() { "无".to_string() } else { text })
        }
        "eminence_level" => {
            let tt = eminence_total(ctx, m)?;
            let band = if tt >= 8.0 {
                "显赫"
            } else if tt >= 6.0 {
                "显著"
            } else if tt >= 3.0 {
                "平凡"
            } else {
                "暗晦"
            };
            format!("显赫 {}/10·{band}", py_float_repr(tt))
        }
        "lifespan_state" => {
            let method = p.get("method").and_then(Value::as_str).unwrap_or("ptolemy");
            let st = life_state(ctx, m, method)?;
            format!(
                "生命主={};寿主={};家主={};盘主={}{}",
                st.hyleg.unwrap_or("无"),
                st.alcocoden.as_deref().map(cn).unwrap_or("无"),
                st.oikodespotes.map(cn).unwrap_or("无"),
                cn(&st.kurios),
                if st.afflicted { ";受克" } else { "" }
            )
        }
        "degree_state" => {
            let planet = p.get("planet").and_then(Value::as_str).unwrap_or("");
            let lon = sid_lon(m, planet, ctx)?;
            let sign_idx = ((lon / 30.0).floor() as i64).rem_euclid(12) as usize;
            let signlon = lon % 30.0;
            let mansion = mansion_index_of(lon);
            format!(
                "{};第{}宿;单度主={};Darijan={};度质={}",
                fmt_pos(ctx, m, planet)?,
                mansion,
                cn(monomoiria_ruler(lon)),
                cn(darijan_ruler(sign_idx, signlon)),
                degree_quality(sign_idx, signlon)
            )
        }
        "decan_state" => {
            let off = ctx.ayanamsa_deg(m.jd);
            if p.get("mode").and_then(Value::as_str) == Some("talisman") {
                let asc_d = decan_of(m.asc()? - off);
                let moon_d = decan_of(m.lon("Moon")? - off);
                return Ok(format!("ASC第{}旬;月第{}旬", asc_d, moon_d));
            }
            let planet = p.get("planet").and_then(Value::as_str).unwrap_or("");
            let lon = sid_lon(m, planet, ctx)?;
            let sign_idx = ((lon / 30.0).floor() as i64).rem_euclid(12) as usize;
            let info = ctx.dignities.info(SIGNS[sign_idx], lon % 30.0);
            let face = info.get("face").and_then(Value::as_str).unwrap_or("");
            format!(
                "{} 第{}旬·旬主{}",
                cn(planet),
                (lon / 10.0).floor() as i64 + 1,
                cn(face)
            )
        }
        "antiscia" => {
            let planet = p.get("planet").and_then(Value::as_str).unwrap_or("");
            let lon = m.lon(planet)?;
            let kind = p.get("kind").and_then(Value::as_str).unwrap_or("");
            let mirror = if kind == "antiscia" { 180.0 - lon } else { 360.0 - lon };
            let point = p.get("target").cloned().unwrap_or(Value::Null);
            let resolved = resolve_point(&point, ctx)?;
            let d = wrap180(norm360(mirror) - resolved.lon_at(m, ctx)?).abs();
            format!("映点 {:.2}°,与目标差 {:.2}°", norm360(mirror), d)
        }
        "fixed_star" => {
            let star = p.get("star").and_then(Value::as_str).unwrap_or("");
            let xx = ctx
                .session
                .fixed_star(m.jd, star, SWIEPH)
                .map_err(EvalError::Internal)?;
            let point = p.get("target").cloned().unwrap_or(Value::Null);
            let resolved = resolve_point(&point, ctx)?;
            let d = wrap180(resolved.lon_at(m, ctx)? - norm360(xx[0])).abs();
            format!("{} {:.2}°,与点差 {:.2}°", star, norm360(xx[0]), d)
        }
        "planetary_hour" => {
            let planet = p.get("planet").and_then(Value::as_str).unwrap_or("");
            let params2 = json!({"kind": "hour_ruler", "planet": planet});
            let ivs = eval_planetary_hour(ctx, &params2, (m.jd - 0.02, m.jd + 0.02))?;
            let now = ivs.iter().any(|(s, e)| *s <= m.jd && m.jd < *e);
            format!("{} 此刻{}值时", cn(planet), if now { "" } else { "非" })
        }
        _ => "—".to_string(),
    })
}

fn numeric_value_pub(m: &Moment, planet: &str, kind: &str, altitude_kind: &str) -> EResult<f64> {
    Ok(match kind {
        "lon" => m.planet(planet)?.lon,
        "lat" => m.planet(planet)?.lat,
        "lonspeed" => m.planet(planet)?.lonspeed,
        "latspeed" => m.planet(planet)?.latspeed,
        "ra" => m.equatorial(planet)?.ra,
        "decl" => m.equatorial(planet)?.decl,
        "raspeed" => m.equatorial(planet)?.raspeed,
        "declspeed" => m.equatorial(planet)?.declspeed,
        "azimuth" => m.horizontal(planet)?.azimuth,
        "altitude" => {
            let hor = m.horizontal(planet)?;
            if altitude_kind == "apparent" {
                hor.altitude_appa
            } else {
                hor.altitude_true
            }
        }
        other => return Err(EvalError::Invalid(format!("unknown numeric kind: {other}"))),
    })
}

/// `explain_tree`：逐节点判读（pass=同 evaluator 微域自证；actual=实测文本）。
pub fn explain_tree(ctx: &Rc<ElectionContext>, tree: &Value, jd: f64) -> EResult<Value> {
    let m = ctx.moment(jd)?;
    let (lo, hi) = (jd - 1.0 / 1440.0, jd + 2.0 / 1440.0);
    let leaf_pass = |leaf: &Value| -> bool {
        let t = leaf.get("type").and_then(Value::as_str).unwrap_or("");
        let params = leaf.get("params").cloned().unwrap_or(Value::Null);
        match crate::election_scan_leaves::eval_leaf(ctx, t, &params, (lo, hi)) {
            Ok(ivs) => ivs.iter().any(|(s, e)| (*s <= jd && jd < *e) || (*s <= jd && jd <= *e)),
            Err(_) => false,
        }
    };
    fn walk(
        ctx: &Rc<ElectionContext>,
        m: &Moment,
        node: &Value,
        leaf_pass: &dyn Fn(&Value) -> bool,
    ) -> Value {
        let Some(obj) = node.as_object() else {
            return json!({"kind": "leaf", "pass": false, "actual": "非法节点"});
        };
        let t = obj.get("type").and_then(Value::as_str).unwrap_or("");
        if GROUP_TYPES.contains(&t) {
            let kids: Vec<Value> = obj
                .get("conditions")
                .and_then(Value::as_array)
                .map(|subs| subs.iter().map(|c| walk(ctx, m, c, leaf_pass)).collect())
                .unwrap_or_default();
            let vals: Vec<bool> = kids
                .iter()
                .map(|k| k["pass"].as_bool().unwrap_or(false))
                .collect();
            let ok = match t {
                "all" => !vals.is_empty() && vals.iter().all(|v| *v),
                "any" => vals.iter().any(|v| *v),
                "not" => !vals.first().copied().unwrap_or(false),
                _ => vals.iter().filter(|v| **v).count() % 2 == 1,
            };
            return json!({"kind": "group", "op": t, "pass": ok, "children": kids});
        }
        json!({
            "kind": "leaf",
            "type": t,
            "pass": leaf_pass(node),
            "actual": leaf_actual(ctx, m, node),
        })
    }
    Ok(walk(ctx, &m, tree, &leaf_pass))
}
