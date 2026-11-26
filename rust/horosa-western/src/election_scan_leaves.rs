//! 天星择日扫描 · 叶子求值器（原版 `astrostudy/election_scan.py` 16 类逐函数移植）。
//!
//! A 类（连续残差求根）：aspect / in_sign / numeric / midpoint / point_relation / antiscia 等；
//! B 类（布尔谓词粗扫+翻转二分）：in_house / reception / mutual_reception / rulership /
//! dignity_state / considerations / besieged / aspect_pattern / chart_shape / cusp_state；
//! C 类（纯历法生成式）：day_window。
//! ext 家族（light_dynamics/…/lifespan_state）见 `election_scan_ext_leaves.rs`。

use crate::astroextra_engine::py_mod;
use crate::election_scan_engine::*;
use crate::election_scan_support::*;
use horosa_ephe::SWIEPH;
use serde_json::Value;
use std::cell::RefCell;
use std::rc::Rc;

// ---------------------------------------------------------------------------
// 通用助手
// ---------------------------------------------------------------------------

pub fn neg_ivs<F: Fn(f64) -> EResult<f64>>(f: F, j0: f64, j1: f64, step: f64) -> EResult<Vec<Interval>> {
    let err: RefCell<Option<EvalError>> = RefCell::new(None);
    let wrap = |jd: f64| -> f64 {
        if err.borrow().is_some() {
            return 0.0;
        }
        match f(jd) {
            Ok(v) => v,
            Err(e) => {
                *err.borrow_mut() = Some(e);
                0.0
            }
        }
    };
    let out = negative_intervals(&wrap, j0, j1, step);
    match err.into_inner() {
        Some(e) => Err(e),
        None => Ok(out),
    }
}

pub fn bool_ivs<F: Fn(f64) -> EResult<bool>>(f: F, j0: f64, j1: f64, step: f64) -> EResult<Vec<Interval>> {
    let err: RefCell<Option<EvalError>> = RefCell::new(None);
    let wrap = |jd: f64| -> bool {
        if err.borrow().is_some() {
            return false;
        }
        match f(jd) {
            Ok(v) => v,
            Err(e) => {
                *err.borrow_mut() = Some(e);
                false
            }
        }
    };
    let out = true_intervals(&wrap, j0, j1, step);
    match err.into_inner() {
        Some(e) => Err(e),
        None => Ok(out),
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

fn req_f64(params: &Value, key: &str) -> EResult<f64> {
    params
        .get(key)
        .and_then(num_of)
        .ok_or_else(|| EvalError::Invalid(format!("condition param {} must be numeric", py_repr(&Value::String(key.to_string())))))
}

/// Python `float(x or default)`：缺省/0/空 → default。
fn or_f64(params: &Value, key: &str, default: f64) -> f64 {
    match params.get(key).and_then(num_of) {
        Some(v) if v != 0.0 => v,
        _ => default,
    }
}

/// Python `bool(value)`（True/非零/非空串/"1"…）。
fn py_truthy(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64().map(|x| x != 0.0).unwrap_or(false),
        Value::String(s) => !s.is_empty(),
        Value::Array(a) => !a.is_empty(),
        Value::Object(o) => !o.is_empty(),
    }
}

/// Python `params.get(key, default)` 的布尔化：键缺省 → default；键存在 → bool(值)。
fn get_bool_default(params: &Value, key: &str, default: bool) -> bool {
    match params.get(key) {
        None => default,
        Some(v) => py_truthy(v),
    }
}

fn req_str<'a>(params: &'a Value, key: &str) -> EResult<&'a str> {
    params
        .get(key)
        .and_then(Value::as_str)
        .ok_or_else(|| EvalError::Invalid(format!("condition param {} must be a string", py_repr(&Value::String(key.to_string())))))
}

/// Python `params.get(key) or default`（None/空串 → default）。
fn opt_or<'a>(params: &'a Value, key: &str, default: &'a str) -> &'a str {
    match params.get(key).and_then(Value::as_str) {
        Some(s) if !s.is_empty() => s,
        _ => default,
    }
}

/// `_sid_lon`：星座归属用黄经（恒星制减 ayanamsa）。
pub fn sid_lon(m: &Moment, key: &str, ctx: &Rc<ElectionContext>) -> EResult<f64> {
    Ok(norm360(m.lon(key)? - ctx.ayanamsa_deg(m.jd)))
}

/// `_sign_pos` → (座序 0..11, 座内度)。
pub fn sign_pos(m: &Moment, key: &str, ctx: &Rc<ElectionContext>) -> EResult<(usize, f64)> {
    let lon = sid_lon(m, key, ctx)?;
    Ok((((lon / 30.0).floor() as i64 % 12).max(0) as usize, lon % 30.0))
}

/// `_essential_info`（flatlib essential.getInfo 等效）。
/// tv=3（迦勒底界）：DignitySet 以 is_diurnal=true 构造时其 tv=3 走夜表（swap），而扫描推送的
/// perchart 全局表恒为昼表（夜盘换表只在 setupPlanets）——此槽位按 perchart._CHALDEAN_TERMS_DAY 覆盖。
pub fn essential_info(ctx: &Rc<ElectionContext>, lon_sid: f64) -> serde_json::Map<String, Value> {
    let sign = SIGNS[((lon_sid / 30.0).floor() as i64 % 12).max(0) as usize];
    let mut info = ctx.dignities.info(sign, norm360(lon_sid) % 30.0);
    if ctx.terms_variant == 3 {
        let term = chaldean_term_day(sign, norm360(lon_sid) % 30.0);
        info.insert(
            "term".into(),
            term.map(|t| Value::String(t.to_string())).unwrap_or(Value::Null),
        );
    }
    info
}

/// `_house_index`（宫头前移量同 flatlib House._OFFSET 律）。
pub fn house_index(lon: f64, cusps: &[f64; 12], advance: f64) -> i64 {
    let mut h = 12i64;
    for i in 0..12usize {
        let a = cusps[i];
        let b = cusps[(i + 1) % 12];
        let mut span = norm360(b - a);
        if span <= 0.0 {
            span += 360.0;
        }
        if norm360(lon - a) < span {
            h = i as i64 + 1;
            break;
        }
    }
    if advance > 0.0 {
        let nxt = (h % 12) + 1;
        let d = norm360(cusps[(nxt - 1) as usize] - lon);
        if d > 0.0 && d <= advance {
            return nxt;
        }
    }
    h
}

/// `_b_step`（B 类叶粗扫步长）。
pub fn b_step(keys: &[&str], fast: bool) -> f64 {
    if fast {
        return 0.0015;
    }
    let fastest = keys
        .iter()
        .map(|k| max_speed(k))
        .fold(0.0f64, f64::max);
    if fastest > 10.0 {
        1.0 / 24.0
    } else if fastest > 0.5 {
        0.25
    } else {
        1.0
    }
}

/// `_aspect_step`。
fn aspect_step(pa: &str, pb: &str, orb: f64) -> f64 {
    let rel = max_speed(pa) + max_speed(pb);
    let window = 2.0 * orb.max(0.1) / rel.max(1e-6);
    let base: f64 = if rel > 13.0 {
        0.25
    } else if rel > 1.0 {
        1.0
    } else {
        3.0
    };
    (base.min(0.4 * window)).max(0.02)
}

/// `_resolve_point` 的求值期结构。
#[derive(Clone, Debug)]
pub enum PointKind {
    Planet(String),
    Angle(String),
    Lot(String),
    Fixed(f64),
}
#[derive(Clone, Debug)]
pub struct ResolvedPoint {
    pub kind: PointKind,
    pub t_speed: f64,
}
impl ResolvedPoint {
    pub fn lon_at(&self, m: &Moment, _ctx: &Rc<ElectionContext>) -> EResult<f64> {
        Ok(match &self.kind {
            PointKind::Planet(id) => m.lon(id)?,
            PointKind::Angle(axis) => match axis.as_str() {
                "ASC" => m.asc()?,
                "DESC" => norm360(m.asc()? + 180.0),
                "MC" => m.mc()?,
                _ => norm360(m.mc()? + 180.0),
            },
            PointKind::Lot(key) => m.lot_lon(key)?,
            PointKind::Fixed(v) => *v,
        })
    }
    pub fn decl_at(&self, m: &Moment, ctx: &Rc<ElectionContext>) -> EResult<f64> {
        let lon = self.lon_at(m, ctx)?;
        ecl_lon_to_decl(ctx, m.jd, lon)
    }
}

/// `_resolve_point`。
pub fn resolve_point(point: &Value, ctx: &Rc<ElectionContext>) -> EResult<ResolvedPoint> {
    let kind = point.get("kind").and_then(Value::as_str).unwrap_or("");
    match kind {
        "planet" => {
            let pid = point
                .get("id")
                .and_then(Value::as_str)
                .ok_or_else(|| EvalError::Invalid("point.id required".into()))?;
            ctx.swe_id(pid)?;
            Ok(ResolvedPoint { kind: PointKind::Planet(pid.to_string()), t_speed: max_speed(pid) })
        }
        "angle" => {
            let axis = point
                .get("id")
                .and_then(Value::as_str)
                .unwrap_or("ASC")
                .to_uppercase();
            if !["ASC", "MC", "DESC", "IC"].contains(&axis.as_str()) {
                return Err(EvalError::Invalid("angle 点仅支持 ASC/MC/DESC/IC".into()));
            }
            Ok(ResolvedPoint { kind: PointKind::Angle(axis), t_speed: 361.0 })
        }
        "lot" => {
            let lot = point
                .get("id")
                .and_then(Value::as_str)
                .unwrap_or("fortuna")
                .to_lowercase();
            if !["fortuna", "spirit", "basis", "exaltation"].contains(&lot.as_str()) {
                return Err(EvalError::Invalid("lot 点支持 fortuna/spirit/basis/exaltation".into()));
            }
            Ok(ResolvedPoint { kind: PointKind::Lot(lot), t_speed: 361.0 })
        }
        "fixedLon" => {
            let fixed = norm360(point.get("lon").and_then(num_of).unwrap_or(0.0));
            Ok(ResolvedPoint { kind: PointKind::Fixed(fixed), t_speed: 0.0 })
        }
        other => Err(EvalError::Invalid(format!("point.kind 不支持 {}", py_repr(&Value::String(other.to_string()))))),
    }
}

/// `_ecl_lon_to_decl`（黄道点(黄纬0)的赤纬：cotrans 负 eps）。
pub fn ecl_lon_to_decl(ctx: &Rc<ElectionContext>, jd: f64, lon: f64) -> EResult<f64> {
    let eps = ctx
        .session
        .planet(jd, -1, SWIEPH)
        .map_err(EvalError::Internal)?[0];
    let out = ctx.session.transform_coordinates(lon, 0.0, -eps);
    Ok(out[1])
}

/// `_near_axis_midpoint`。
fn near_axis_midpoint(lon_a: f64, lon_b: f64) -> f64 {
    let (a, b) = (norm360(lon_a), norm360(lon_b));
    let mut mid = (a + b) / 2.0;
    if (a - b).abs() > 180.0 {
        mid = norm360(mid + 180.0);
    }
    mid
}

/// `_dial_dist`。
fn dial_dist(x: f64, modulus: f64) -> f64 {
    let d = py_mod(x, modulus);
    d.min(modulus - d)
}

// numeric 字段表（键 = params.field）。
fn numeric_kind(field: &str) -> Option<(&'static str, bool)> {
    Some(match field {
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
        _ => return None,
    })
}

fn numeric_value(m: &Moment, planet: &str, kind: &str, altitude_kind: &str) -> EResult<f64> {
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

fn numeric_step(planet: &str, kind: &str) -> f64 {
    if kind == "azimuth" || kind == "altitude" {
        return 0.0015;
    }
    let speed = max_speed(planet);
    if kind == "lon" || kind == "ra" {
        (1.5 / speed.max(1e-6)).clamp(0.02, 3.0)
    } else if kind == "lat" || kind == "decl" {
        (1.0 / (speed / 4.0).max(1e-6)).clamp(0.1, 3.0)
    } else {
        1.0
    }
}

/// A 类共用：rel>300 → FAST 步长，否则窗宽自适应。
fn point_rel_step(rel: f64, orb: f64) -> f64 {
    if rel > 300.0 {
        0.0015
    } else {
        let window = 2.0 * orb / rel.max(1e-6);
        (0.4 * window).clamp(0.02, if rel > 1.0 { 1.0 } else { 3.0 })
    }
}

// ---------------------------------------------------------------------------
// 叶子分派（election_scan._EVALUATORS 的 16 类；ext 家族转 ext_leaves）
// ---------------------------------------------------------------------------

pub fn eval_leaf(
    ctx: &Rc<ElectionContext>,
    kind: &str,
    params: &Value,
    domain: Interval,
) -> EResult<Vec<Interval>> {
    match kind {
        "aspect" => eval_aspect(ctx, params, domain),
        "in_sign" => eval_in_sign(ctx, params, domain),
        "numeric" => eval_numeric(ctx, params, domain),
        "midpoint" => eval_midpoint(ctx, params, domain),
        "point_relation" => eval_point_relation(ctx, params, domain),
        "in_house" => eval_in_house(ctx, params, domain),
        "reception" => eval_reception(ctx, params, domain),
        "mutual_reception" => eval_mutual_reception(ctx, params, domain),
        "rulership" => eval_rulership(ctx, params, domain),
        "dignity_state" => eval_dignity_state(ctx, params, domain),
        "considerations" => eval_considerations(ctx, params, domain),
        "besieged" => crate::election_scan_ext_leaves::eval_besieged(ctx, params, domain),
        "aspect_pattern" => eval_pattern(ctx, params, domain),
        "chart_shape" => eval_chart_shape(ctx, params, domain),
        "day_window" => eval_day_window(ctx, params, domain),
        "cusp_state" => eval_cusp_state(ctx, params, domain),
        other => crate::election_scan_ext_leaves::eval_leaf(ctx, other, params, domain),
    }
}

// ---------------------------------------------------------------------------
// aspect
// ---------------------------------------------------------------------------

fn eval_aspect(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let pa = req_str(params, "planetA")?;
    let pb = req_str(params, "planetB")?;
    if pa == pb {
        return Err(EvalError::Invalid("aspect 两端不能是同一星体".into()));
    }
    let angle = req_f64(params, "angle")?;
    let orb = req_f64(params, "orb")?;
    let motion = opt_or(params, "motion", "any").to_string();
    let side = opt_or(params, "side", "any").to_string();
    let partile = opt_or(params, "partile", "off").to_string();
    let (jd0, jd1) = domain;
    let step = aspect_step(pa, pb, orb);
    let branches: Vec<f64> = if angle == 0.0 || angle == 180.0 { vec![angle] } else { vec![angle, -angle] };
    let delta = |m: &Moment| -> EResult<f64> { Ok(wrap180(m.lon(pa)? - m.lon(pb)?)) };

    let mut hits: Vec<Interval> = Vec::new();
    for br in &branches {
        let br = *br;
        let g = |jd: f64| -> EResult<f64> {
            let m = ctx.moment(jd)?;
            Ok(wrap180(delta(&m)? - br).abs() - orb)
        };
        hits = iv_or(&hits, &neg_ivs(g, jd0, jd1, step)?);
    }
    if hits.is_empty() {
        return Ok(Vec::new());
    }
    if partile == "le3" || partile == "le1" {
        let tight = if partile == "le3" { 3.0 } else { 1.0 };
        if tight < orb {
            let mut tight_hits: Vec<Interval> = Vec::new();
            for br in &branches {
                let br = *br;
                let gt = |jd: f64| -> EResult<f64> {
                    let m = ctx.moment(jd)?;
                    Ok(wrap180(delta(&m)? - br).abs() - tight)
                };
                tight_hits = iv_or(&tight_hits, &neg_ivs(gt, jd0, jd1, step)?);
            }
            hits = tight_hits;
        }
    } else if partile == "same_degree" {
        let mut refined: Vec<Interval> = Vec::new();
        for (s, e) in &hits {
            let sub_step = 0.003f64.max((e - s) / 24.0);
            let sub = bool_ivs(
                |jd| -> EResult<bool> {
                    let m = ctx.moment(jd)?;
                    Ok((m.lon(pa)? % 30.0) as i64 == (m.lon(pb)? % 30.0) as i64)
                },
                *s,
                *e,
                sub_step,
            )?;
            refined = iv_or(&refined, &sub);
        }
        hits = refined;
    }
    if motion == "applying" || motion == "separating" {
        let want_applying = motion == "applying";
        let branches2 = branches.clone();
        let mut refined: Vec<Interval> = Vec::new();
        for (s, e) in &hits {
            let sub_step = 0.01f64.max((e - s) / 6.0);
            let sub = bool_ivs(
                |jd| -> EResult<bool> {
                    let m = ctx.moment(jd)?;
                    let d = wrap180(m.lon(pa)? - m.lon(pb)?);
                    let mut best: Option<f64> = None;
                    for br in &branches2 {
                        let r = wrap180(d - br);
                        if best.is_none() || r.abs() < best.unwrap().abs() {
                            best = Some(r);
                        }
                    }
                    let dres = m.lonspeed(pa)? - m.lonspeed(pb)?;
                    Ok(((best.unwrap_or(0.0) * dres) < 0.0) == want_applying)
                },
                *s,
                *e,
                sub_step,
            )?;
            refined = iv_or(&refined, &sub);
        }
        hits = refined;
    }
    if (side == "dexter" || side == "sinister") && angle != 0.0 && angle != 180.0 {
        let mut keep = Vec::new();
        for (s, e) in &hits {
            let mid = 0.5 * (s + e);
            let m = ctx.moment(mid)?;
            let d = wrap180(m.lon(pb)? - m.lon(pa)?);
            let is_dexter = d < 0.0;
            if (side == "dexter") == is_dexter {
                keep.push((*s, *e));
            }
        }
        hits = keep;
    }
    Ok(hits)
}

// ---------------------------------------------------------------------------
// in_sign / numeric / midpoint / point_relation
// ---------------------------------------------------------------------------

fn eval_in_sign(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let planet = req_str(params, "planet")?;
    let signs = params
        .get("signs")
        .and_then(Value::as_array)
        .filter(|v| !v.is_empty())
        .ok_or_else(|| EvalError::Invalid("in_sign 需要非空 signs 列表".into()))?;
    let (jd0, jd1) = domain;
    let speed = max_speed(planet);
    let step = (0.35 * 30.0 / speed.max(1e-6)).clamp(0.05, 3.0);
    let mut hits: Vec<Interval> = Vec::new();
    for s in signs {
        let idx = num_of(s).map(|v| v as i64).unwrap_or(0);
        let center = (idx % 12) as f64 * 30.0 + 15.0;
        let g = |jd: f64| -> EResult<f64> {
            let m = ctx.moment(jd)?;
            Ok(wrap180(sid_lon(&m, planet, ctx)? - center).abs() - 15.0)
        };
        hits = iv_or(&hits, &neg_ivs(g, jd0, jd1, step)?);
    }
    Ok(hits)
}

fn eval_numeric(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let planet = req_str(params, "planet")?;
    let field = req_str(params, "field")?;
    let (kind, circular) = numeric_kind(field)
        .ok_or_else(|| EvalError::Invalid(format!("numeric 不支持字段 {}", py_repr(&Value::String(field.to_string())))))?;
    let op = req_str(params, "op")?;
    let value = req_f64(params, "value")?;
    let value2 = params.get("value2").and_then(num_of);
    let eps = match params.get("eps").and_then(num_of) {
        Some(v) if v != 0.0 => v,
        _ => {
            if circular {
                0.01
            } else {
                0.001
            }
        }
    };
    let altitude_kind = opt_or(params, "altitudeKind", "true").to_string();
    let (jd0, jd1) = domain;
    let step = numeric_step(planet, kind);
    let zodiacal = ctx.zodiacal;
    let val = |jd: f64| -> EResult<f64> {
        let m = ctx.moment(jd)?;
        let mut v = numeric_value(&m, planet, kind, &altitude_kind)?;
        if kind == "lon" && zodiacal != 0 {
            v = norm360(v - ctx.ayanamsa_deg(jd));
        }
        Ok(v)
    };
    let g: Box<dyn Fn(f64) -> EResult<f64>> = if circular {
        if op == "eq" {
            Box::new(move |jd| Ok(wrap180(val(jd)? - value).abs() - eps))
        } else if op == "between" {
            let hi = value2.ok_or_else(|| EvalError::Invalid("between 需要 value2".into()))?;
            let mut arc = norm360(hi - value);
            if arc == 0.0 {
                arc = 360.0;
            }
            let center = norm360(value + arc / 2.0);
            let half = arc / 2.0;
            Box::new(move |jd| Ok(wrap180(val(jd)? - center).abs() - half))
        } else {
            return Err(EvalError::Invalid(format!(
                "角度型字段 {field} 只支持 between/eq(圆弧语义)"
            )));
        }
    } else if op == "gt" || op == "gte" {
        Box::new(move |jd| Ok(value - val(jd)?))
    } else if op == "lt" || op == "lte" {
        Box::new(move |jd| Ok(val(jd)? - value))
    } else if op == "eq" {
        Box::new(move |jd| Ok((val(jd)? - value).abs() - eps))
    } else if op == "between" {
        let hi = value2.ok_or_else(|| EvalError::Invalid("between 需要 value2".into()))?;
        let (lo, hi) = (value.min(hi), value.max(hi));
        Box::new(move |jd| {
            let v = val(jd)?;
            Ok((lo - v).max(v - hi))
        })
    } else {
        return Err(EvalError::Invalid(format!("numeric 不支持 op {}", py_repr(&Value::String(op.to_string())))));
    };
    neg_ivs(g, jd0, jd1, step)
}

fn eval_midpoint(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let a = req_str(params, "a")?;
    let b = req_str(params, "b")?;
    let modulus = req_f64(params, "modulus")?;
    let orb = req_f64(params, "orb")?;
    if !(modulus > 0.0 && modulus <= 360.0) {
        return Err(EvalError::Invalid("modulus 需在 (0,360]".into()));
    }
    if !(orb > 0.0 && orb < modulus / 2.0) {
        return Err(EvalError::Invalid("orb 需在 (0, modulus/2)".into()));
    }
    let target = params.get("target").cloned().unwrap_or(Value::Null);
    let tkind = target.get("kind").and_then(Value::as_str).unwrap_or("");
    // target: 星体/角点/希腊点/固定黄经 → ResolvedPoint；中点对（pair）→ 求值期 near_axis_midpoint。
    let mut pair_ids: Vec<String> = Vec::new();
    let (resolved_target, t_speed): (Option<ResolvedPoint>, f64) = if tkind == "midpoint" {
        let pair = target
            .get("pair")
            .and_then(Value::as_array)
            .filter(|v| v.len() == 2)
            .ok_or_else(|| EvalError::Invalid("target.midpoint 需要 pair 两星".into()))?;
        pair_ids = pair.iter().filter_map(|x| x.as_str().map(str::to_string)).collect();
        ctx.swe_id(&pair_ids[0])?;
        ctx.swe_id(&pair_ids[1])?;
        let t = (max_speed(&pair_ids[0]) + max_speed(&pair_ids[1])) / 2.0;
        (None, t)
    } else {
        let pt = resolve_point(&target, ctx)?;
        let t = pt.t_speed;
        (Some(pt), t)
    };
    ctx.swe_id(a)?;
    ctx.swe_id(b)?;
    let (jd0, jd1) = domain;
    let mid_speed = (max_speed(a) + max_speed(b)) / 2.0;
    let rel = mid_speed + t_speed;
    let step = if rel > 300.0 {
        0.0015
    } else {
        let window = 2.0 * orb / rel.max(1e-6);
        (0.4 * window).max(0.02).min(if rel > 1.0 { 1.0 } else { 3.0 })
    };
    let a_owned = a.to_string();
    let b_owned = b.to_string();
    let g = move |jd: f64| -> EResult<f64> {
        let m = ctx.moment(jd)?;
        let mid = if a_owned != b_owned {
            near_axis_midpoint(m.lon(&a_owned)?, m.lon(&b_owned)?)
        } else {
            m.lon(&a_owned)?
        };
        let t_lon = match &resolved_target {
            Some(pt) => pt.lon_at(&m, ctx)?,
            None => near_axis_midpoint(m.lon(&pair_ids[0])?, m.lon(&pair_ids[1])?),
        };
        Ok(dial_dist(mid - t_lon, modulus) - orb)
    };
    neg_ivs(g, jd0, jd1, step)
}

const SOFT_ANGLES: [f64; 2] = [60.0, 120.0];
const HARD_ANGLES: [f64; 3] = [0.0, 90.0, 180.0];
const MAJOR_ANGLES: [f64; 5] = [0.0, 60.0, 90.0, 120.0, 180.0];

fn eval_point_relation(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let planet = req_str(params, "planet")?;
    ctx.swe_id(planet)?;
    let relation = req_str(params, "relation")?;
    let orb = or_f64(params, "orb", 3.0);
    let point = params.get("point").cloned().unwrap_or(Value::Null);
    let resolved = resolve_point(&point, ctx)?;
    let (jd0, jd1) = domain;
    let p_speed = max_speed(planet);
    let t_speed = resolved.t_speed;
    let rel = p_speed + t_speed;
    let step = point_rel_step(rel, orb);
    if relation == "parallel" || relation == "contraparallel" {
        let d_step = if t_speed > 300.0 { step } else { step.max(0.25) };
        let g = |jd: f64| -> EResult<f64> {
            let m = ctx.moment(jd)?;
            let da = m.equatorial(planet)?.decl;
            let dt = resolved.decl_at(&m, ctx)?;
            let diff = if relation == "parallel" { da - dt } else { da + dt };
            Ok(diff.abs() - orb)
        };
        return neg_ivs(g, jd0, jd1, d_step);
    }
    let angles: Vec<f64> = match relation {
        "any" => MAJOR_ANGLES.to_vec(),
        "soft" => SOFT_ANGLES.to_vec(),
        "hard" => HARD_ANGLES.to_vec(),
        "angles" => {
            let list: Vec<f64> = params
                .get("angles")
                .and_then(Value::as_array)
                .map(|v| v.iter().filter_map(num_of).collect())
                .unwrap_or_default();
            if list.is_empty() {
                return Err(EvalError::Invalid("relation=angles 需要非空 angles".into()));
            }
            list
        }
        other => return Err(EvalError::Invalid(format!("point_relation 不支持 relation {}", py_repr(&Value::String(other.to_string()))))),
    };
    let mut hits: Vec<Interval> = Vec::new();
    for ang in angles {
        let branches: Vec<f64> = if ang == 0.0 || ang == 180.0 { vec![ang] } else { vec![ang, -ang] };
        for br in branches {
            let g = |jd: f64| -> EResult<f64> {
                let m = ctx.moment(jd)?;
                Ok(wrap180(wrap180(m.lon(planet)? - resolved.lon_at(&m, ctx)?) - br).abs() - orb)
            };
            hits = iv_or(&hits, &neg_ivs(g, jd0, jd1, step)?);
        }
    }
    Ok(hits)
}

// ---------------------------------------------------------------------------
// in_house / reception / mutual_reception / rulership
// ---------------------------------------------------------------------------

fn eval_in_house(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let planet = req_str(params, "planet")?;
    ctx.swe_id(planet)?;
    let houses = params
        .get("houses")
        .and_then(Value::as_array)
        .filter(|v| !v.is_empty())
        .ok_or_else(|| EvalError::Invalid("in_house 需要非空 houses 列表".into()))?;
    let mut want: Vec<i64> = Vec::new();
    for h in houses {
        let v = num_of(h).map(|x| x as i64).unwrap_or(0);
        if !(1..=12).contains(&v) {
            return Err(EvalError::Invalid("houses 取值需在 1-12".into()));
        }
        want.push(v);
    }
    let (jd0, jd1) = domain;
    let whole_sidereal = ctx.zodiacal != 0 && ctx.hsys_code == b'W';
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        if whole_sidereal {
            return Ok(want.contains(&m.whole_sign_house(planet)?));
        }
        let (cusps, _angles) = m.houses()?;
        let h = house_index(m.lon(planet)?, &cusps, ctx.house_advance());
        Ok(want.contains(&h))
    };
    bool_ivs(pred, jd0, jd1, b_step(&[planet], true))
}

fn reception_hits(
    ctx: &Rc<ElectionContext>,
    m: &Moment,
    a: &str,
    b: &str,
    levels: &[String],
    match_all: bool,
    require_asp: bool,
) -> EResult<bool> {
    let chart = m.flat_chart()?;
    let digs = if require_asp {
        chart.receives(&ctx.dignities, &ctx.orb_policy, a, b)
    } else {
        chart.in_dignities(&ctx.dignities, b, a)
    };
    let got: Vec<&str> = digs
        .into_iter()
        .filter(|d| *d != "exile" && *d != "fall")
        .map(norm_level)
        .collect();
    if match_all {
        return Ok(levels.iter().all(|l| got.contains(&l.as_str())));
    }
    Ok(levels.iter().any(|l| got.contains(&l.as_str())))
}

fn eval_reception(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let a = req_str(params, "planetA")?;
    let b = req_str(params, "planetB")?;
    if a == b {
        return Err(EvalError::Invalid("reception 两端不能相同".into()));
    }
    let levels: Vec<String> = match params.get("levels").and_then(Value::as_array) {
        Some(list) if !list.is_empty() => list.iter().filter_map(|v| v.as_str().map(str::to_string)).collect(),
        _ => ["ruler", "exalt", "trip", "term", "face"].iter().map(|s| s.to_string()).collect(),
    };
    let match_all = opt_or(params, "match", "any") == "all";
    let require_asp = get_bool_default(params, "requireAspect", true);
    let (jd0, jd1) = domain;
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        reception_hits(ctx, &m, a, b, &levels, match_all, require_asp)
    };
    bool_ivs(pred, jd0, jd1, b_step(&[a, b], false))
}

fn eval_mutual_reception(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let a = req_str(params, "planetA")?;
    let b = req_str(params, "planetB")?;
    if a == b {
        return Err(EvalError::Invalid("mutual_reception 两端不能相同".into()));
    }
    let levels: Vec<String> = match params.get("levels").and_then(Value::as_array) {
        Some(list) if !list.is_empty() => list.iter().filter_map(|v| v.as_str().map(str::to_string)).collect(),
        _ => ["ruler", "exalt", "trip", "term", "face"].iter().map(|s| s.to_string()).collect(),
    };
    let pairing = opt_or(params, "pairing", "any_pair");
    let require_asp = get_bool_default(params, "requireAspect", true);
    let (jd0, jd1) = domain;
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        let chart = m.flat_chart()?;
        let mut pairs: Vec<(&str, &str)> = if require_asp {
            chart.mutual_receptions(&ctx.dignities, &ctx.orb_policy, a, b)
        } else {
            let ab = chart.in_dignities(&ctx.dignities, b, a);
            let ba = chart.in_dignities(&ctx.dignities, a, b);
            let mut out = Vec::new();
            for x in &ab {
                for y in &ba {
                    out.push((*x, *y));
                }
            }
            out
        };
        pairs = pairs
            .into_iter()
            .filter(|(x, y)| *x != "exile" && *y != "exile" && *x != "fall" && *y != "fall")
            .map(|(x, y)| (norm_level(x), norm_level(y)))
            .filter(|(x, y)| levels.iter().any(|l| l == x) && levels.iter().any(|l| l == y))
            .collect();
        if pairing == "same_level" {
            return Ok(pairs.iter().any(|(x, y)| x == y));
        }
        Ok(!pairs.is_empty())
    };
    bool_ivs(pred, jd0, jd1, b_step(&[a, b], false))
}

fn eval_rulership(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let a = req_str(params, "planetA")?;
    let b = req_str(params, "planetB")?;
    let mode = req_str(params, "mode")?;
    ctx.swe_id(a)?;
    ctx.swe_id(b)?;
    if mode != "rules" && mode != "dispositor_is" {
        return Err(EvalError::Invalid("rulership.mode 需为 rules/dispositor_is".into()));
    }
    let (jd0, jd1) = domain;
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        if mode == "rules" {
            let info = essential_info(ctx, sid_lon(&m, b, ctx)?);
            return Ok(info.get("ruler").and_then(Value::as_str) == Some(a));
        }
        let info = essential_info(ctx, sid_lon(&m, a, ctx)?);
        Ok(info.get("ruler").and_then(Value::as_str) == Some(b))
    };
    let key = if mode == "rules" { b } else { a };
    bool_ivs(pred, jd0, jd1, b_step(&[key], false))
}

// ---------------------------------------------------------------------------
// dignity_state
// ---------------------------------------------------------------------------

const DIGNITY_STATES: [&str; 24] = [
    "ruler", "exalt", "trip", "term", "face", "detriment", "fall", "peregrine",
    "cazimi", "combust", "under_beams", "free_of_sun", "oriental", "occidental",
    "direct", "retrograde", "station", "fast", "slow",
    "angular", "succedent", "cadent", "feral", "oob",
];
const TRIP_KEYS: [&str; 3] = ["dayTrip", "nightTrip", "partTrip"];

fn feral(m: &Moment, planet: &str) -> EResult<bool> {
    let lon_p = m.lon(planet)?;
    for other in SEVEN {
        if other == planet {
            continue;
        }
        let orb_lim = (moiety(planet) + moiety(other)) / 2.0;
        let d = wrap180(lon_p - m.lon(other)?);
        for ang in MAJOR_ANGLES {
            let branches: Vec<f64> = if ang == 0.0 || ang == 180.0 { vec![ang] } else { vec![ang, -ang] };
            for br in branches {
                if wrap180(d - br).abs() <= orb_lim {
                    return Ok(false);
                }
            }
        }
    }
    Ok(true)
}

pub fn dignity_state_one(ctx: &Rc<ElectionContext>, m: &Moment, planet: &str, state: &str, sub: &Value) -> EResult<bool> {
    if ["ruler", "exalt", "term", "face"].contains(&state) {
        let info = essential_info(ctx, sid_lon(m, planet, ctx)?);
        return Ok(info.get(state).and_then(Value::as_str) == Some(planet));
    }
    if state == "trip" {
        let info = essential_info(ctx, sid_lon(m, planet, ctx)?);
        return Ok(TRIP_KEYS
            .iter()
            .any(|k| info.get(*k).and_then(Value::as_str) == Some(planet)));
    }
    if state == "detriment" {
        let info = essential_info(ctx, sid_lon(m, planet, ctx)?);
        return Ok(info.get("exile").and_then(Value::as_str) == Some(planet));
    }
    if state == "fall" {
        let info = essential_info(ctx, sid_lon(m, planet, ctx)?);
        return Ok(info.get("fall").and_then(Value::as_str) == Some(planet));
    }
    if state == "peregrine" {
        let (sign_idx, signlon) = sign_pos(m, planet, ctx)?;
        return Ok(is_peregrine(&ctx.dignities, planet, SIGNS[sign_idx], signlon));
    }
    if ["cazimi", "combust", "under_beams", "free_of_sun"].contains(&state) {
        if planet == "Sun" {
            return Ok(state == "free_of_sun");
        }
        let d = wrap180(m.lon(planet)? - m.lon("Sun")?).abs();
        let cz = ctx.eff.cazimi_orb;
        let cb = ctx.eff.combust_orb;
        let ub = ctx.eff.under_beams_orb;
        return Ok(match state {
            "cazimi" => d < cz,
            "combust" => d >= cz && d < cb,
            "under_beams" => d >= cb && d < ub,
            _ => d >= ub,
        });
    }
    if ["oriental", "occidental"].contains(&state) {
        if planet == "Sun" {
            return Ok(false);
        }
        let d = wrap180(m.lon(planet)? - m.lon("Sun")?);
        return Ok(if state == "oriental" { d < 0.0 } else { d > 0.0 });
    }
    if state == "direct" {
        return Ok(m.lonspeed(planet)? > 0.0);
    }
    if state == "retrograde" {
        return Ok(m.lonspeed(planet)? < 0.0);
    }
    if state == "station" {
        let thresh = sub
            .get("stationOrb")
            .and_then(num_of)
            .filter(|v| *v != 0.0)
            .unwrap_or(0.05);
        return Ok(m.lonspeed(planet)?.abs() < thresh);
    }
    if state == "fast" || state == "slow" {
        let mean = mean_speed(planet);
        return Ok(if state == "fast" {
            m.lonspeed(planet)?.abs() >= mean
        } else {
            m.lonspeed(planet)?.abs() < mean
        });
    }
    if ["angular", "succedent", "cadent"].contains(&state) {
        let (cusps, _angles) = m.houses()?;
        let h = house_index(m.lon(planet)?, &cusps, ctx.house_advance());
        let group: [i64; 4] = match state {
            "angular" => [1, 4, 7, 10],
            "succedent" => [2, 5, 8, 11],
            _ => [3, 6, 9, 12],
        };
        return Ok(group.contains(&h));
    }
    if state == "feral" {
        return feral(m, planet);
    }
    if state == "oob" {
        return Ok(m.equatorial(planet)?.decl.abs() > m.obliquity()?);
    }
    Err(EvalError::Invalid(format!("dignity_state 不支持 {}", py_repr(&Value::String(state.to_string())))))
}

fn eval_dignity_state(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let planet = req_str(params, "planet")?;
    ctx.swe_id(planet)?;
    let states: Vec<String> = params
        .get("states")
        .and_then(Value::as_array)
        .filter(|v| !v.is_empty())
        .ok_or_else(|| EvalError::Invalid("dignity_state 需要非空 states".into()))?
        .iter()
        .filter_map(|v| v.as_str().map(str::to_string))
        .collect();
    for s in &states {
        if !DIGNITY_STATES.contains(&s.as_str()) {
            return Err(EvalError::Invalid(format!("未知 dignity_state 状态 {}", py_repr(&Value::String(s.clone())))));
        }
    }
    let require = opt_or(params, "require", "all");
    let sub = params.clone();
    let (jd0, jd1) = domain;
    let fast = states
        .iter()
        .any(|s| ["angular", "succedent", "cadent"].contains(&s.as_str()));
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        if require == "all" {
            for s in &states {
                if !dignity_state_one(ctx, &m, planet, s, &sub)? {
                    return Ok(false);
                }
            }
            Ok(true)
        } else {
            for s in &states {
                if dignity_state_one(ctx, &m, planet, s, &sub)? {
                    return Ok(true);
                }
            }
            Ok(false)
        }
    };
    let keys: Vec<&str> = if planet == "Sun" { vec![planet] } else { vec![planet, "Sun"] };
    bool_ivs(pred, jd0, jd1, b_step(&keys, fast))
}

// ---------------------------------------------------------------------------
// considerations
// ---------------------------------------------------------------------------

const CONSIDERATION_ITEMS: [&str; 11] = [
    "moon_voc", "moon_waxing", "moon_waning", "moon_fast", "moon_slow",
    "via_combusta", "moon_early_sign", "moon_late_sign", "asc_near_boundary",
    "sun_above_horizon", "sun_below_horizon",
];
const VIA_COMBUSTA: [(&str, (f64, f64)); 4] = [
    ("standard", (195.0, 225.0)),
    ("scorpioFull", (195.0, 240.0)),
    ("bothFull", (180.0, 240.0)),
    ("narrow", (208.0, 217.0)),
];

fn voc_mode_key(mode: Option<&str>) -> String {
    match mode {
        None | Some("") | Some("classic") | Some("backend") => "lilly".to_string(),
        Some(other) => other.to_string(),
    }
}

/// `_sun_horizon_intervals`（rise_trans 事件流；极区零事件 → 正午真高度整段）。
fn sun_horizon_intervals(ctx: &Rc<ElectionContext>, domain: Interval, above: bool) -> EResult<Vec<Interval>> {
    let (jd0, jd1) = domain;
    let geo = [ctx.lon, ctx.lat, ctx.alt];
    let next_evt = |jd: f64, which: i32| -> Option<f64> {
        ctx.session.rise_set_transit(jd, 0, which, geo).ok()
    };
    let mut events: Vec<(f64, &'static str)> = Vec::new();
    for (which, kind) in [(1i32, "rise"), (2i32, "set")] {
        let mut t = jd0 - 1.5;
        let guard = (jd1 - jd0) as i64 + 8;
        for _ in 0..guard {
            let Some(nxt) = next_evt(t, which) else { break };
            if nxt <= t {
                break;
            }
            if nxt > jd1 + 1.5 {
                break;
            }
            events.push((nxt, kind));
            t = nxt + 1e-4;
        }
    }
    if events.is_empty() {
        let mid_alt = ctx.moment(0.5 * (jd0 + jd1))?.horizontal("Sun")?.altitude_true;
        let state_above = mid_alt > 0.0;
        return Ok(if state_above == above { vec![(jd0, jd1)] } else { Vec::new() });
    }
    events.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
    let mut state_up = events[0].1 == "set";
    let mut out = Vec::new();
    let mut cur = jd0;
    for (t, kind) in events {
        if t <= jd0 {
            state_up = kind == "rise";
            continue;
        }
        if t >= jd1 {
            break;
        }
        if state_up == above && t > cur {
            out.push((cur, t));
        }
        cur = t;
        state_up = kind == "rise";
    }
    if state_up == above && jd1 > cur {
        out.push((cur, jd1));
    }
    Ok(norm_intervals(&out))
}

fn eval_considerations(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let item = req_str(params, "item")?;
    if !CONSIDERATION_ITEMS.contains(&item) {
        return Err(EvalError::Invalid(format!("considerations 不支持 item {}", py_repr(&Value::String(item.to_string())))));
    }
    let (jd0, jd1) = domain;
    if item == "sun_above_horizon" || item == "sun_below_horizon" {
        return sun_horizon_intervals(ctx, domain, item == "sun_above_horizon");
    }
    let fast = item == "asc_near_boundary";
    let pred: Box<dyn Fn(f64) -> EResult<bool>> = if item == "moon_voc" {
        let mode_param = params.get("vocMode").and_then(Value::as_str);
        let mode = voc_mode_key(mode_param.or(ctx.eff.voc_mode.as_deref()));
        let include_outer = get_bool_default(params, "vocIncludeOuter", ctx.eff.voc_include_outer);
        Box::new(move |jd| {
            let m = ctx.moment(jd)?;
            let chart = m.flat_chart()?;
            Ok(chart.is_voc(&ctx.orb_policy, "Moon", &mode, include_outer))
        })
    } else if item == "moon_waxing" || item == "moon_waning" {
        let waxing = item == "moon_waxing";
        Box::new(move |jd| {
            let m = ctx.moment(jd)?;
            let elong = norm360(m.lon("Moon")? - m.lon("Sun")?);
            Ok(if waxing { elong < 180.0 } else { elong >= 180.0 })
        })
    } else if item == "moon_fast" || item == "moon_slow" {
        let mode = opt_or(params, "speedMode", "ramesey");
        let thresh = match mode {
            "ramesey" => 13.0 + 10.0 / 60.0,
            "mean" => 13.1833,
            "twelve" => 12.0,
            _ => return Err(EvalError::Invalid("speedMode 需为 ramesey/mean/twelve".into())),
        };
        let fast_item = item == "moon_fast";
        Box::new(move |jd| {
            let v = ctx.moment(jd)?.lonspeed("Moon")?.abs();
            Ok(if fast_item { v >= thresh } else { v < thresh })
        })
    } else if item == "via_combusta" {
        let variant = opt_or(params, "variant", "")
            .to_string();
        let variant = if variant.is_empty() {
            ctx.eff.via_combusta_variant.clone().unwrap_or_else(|| "standard".into())
        } else {
            variant
        };
        let rng = VIA_COMBUSTA
            .iter()
            .find(|(k, _)| *k == variant)
            .map(|(_, r)| *r)
            .ok_or_else(|| EvalError::Invalid("viaCombusta variant 需为 standard/scorpioFull/bothFull/narrow".into()))?;
        Box::new(move |jd| {
            let m = ctx.moment(jd)?;
            let lon = sid_lon(&m, "Moon", ctx)?;
            Ok(rng.0 <= lon && lon < rng.1)
        })
    } else if item == "moon_early_sign" || item == "moon_late_sign" {
        let early = match params.get("earlyDeg") {
            None | Some(Value::Null) => 3.0,
            Some(Value::String(s)) if s.is_empty() => 3.0,
            Some(v) => num_of(v).ok_or_else(|| EvalError::Invalid("earlyDeg must be numeric".into()))?,
        };
        let late = match params.get("lateDeg").and_then(num_of) {
            Some(v) if v != 0.0 => v,
            _ => 27.0,
        };
        let early_item = item == "moon_early_sign";
        Box::new(move |jd| {
            let m = ctx.moment(jd)?;
            let (_sign, signlon) = sign_pos(&m, "Moon", ctx)?;
            Ok(if early_item { signlon < early } else { signlon >= late })
        })
    } else {
        // asc_near_boundary
        let early = match params.get("earlyDeg") {
            None | Some(Value::Null) => 3.0,
            Some(Value::String(s)) if s.is_empty() => 3.0,
            Some(v) => num_of(v).ok_or_else(|| EvalError::Invalid("earlyDeg must be numeric".into()))?,
        };
        let late = match params.get("lateDeg").and_then(num_of) {
            Some(v) if v != 0.0 => v,
            _ => 27.0,
        };
        Box::new(move |jd| {
            let m = ctx.moment(jd)?;
            let asc_sid = if ctx.zodiacal != 0 {
                norm360(m.asc()? - ctx.ayanamsa_deg(jd))
            } else {
                m.asc()?
            };
            let signlon = asc_sid % 30.0;
            Ok(signlon < early || signlon >= late)
        })
    };
    bool_ivs(pred, jd0, jd1, b_step(&["Moon"], fast))
}

// ---------------------------------------------------------------------------
// aspect_pattern / chart_shape
// ---------------------------------------------------------------------------

const PATTERNS: [&str; 6] = ["t_square", "grand_trine", "grand_cross", "kite", "yod", "mystic_rectangle"];

fn within(lons: &[(String, f64)], a: usize, b: usize, angle: f64, orb: f64) -> bool {
    let d = wrap180(lons[a].1 - lons[b].1);
    wrap180(d - angle).abs() <= orb || wrap180(d + angle).abs() <= orb
}

fn pattern_hits(
    lons: &[(String, f64)],
    pattern: &str,
    apex: &str,
    members: Option<&[String]>,
    orb: f64,
) -> EResult<bool> {
    let pool: Vec<usize> = lons
        .iter()
        .enumerate()
        .filter(|(_, (id, _))| {
            members.map(|m| m.iter().any(|x| x == id)).unwrap_or(true)
        })
        .map(|(i, _)| i)
        .collect();
    let n = pool.len();
    let idx_of = |k: usize| pool[k];
    match pattern {
        "t_square" => {
            for i in 0..n {
                for j in 0..n {
                    if j <= i || !within(lons, idx_of(i), idx_of(j), 180.0, orb) {
                        continue;
                    }
                    for k in 0..n {
                        if k == i || k == j {
                            continue;
                        }
                        if !apex.is_empty() && apex != "any" && lons[idx_of(k)].0 != apex {
                            continue;
                        }
                        if within(lons, idx_of(k), idx_of(i), 90.0, orb)
                            && within(lons, idx_of(k), idx_of(j), 90.0, orb)
                        {
                            return Ok(true);
                        }
                    }
                }
            }
            Ok(false)
        }
        "grand_trine" => {
            for i in 0..n {
                for j in 0..n {
                    if j <= i || !within(lons, idx_of(i), idx_of(j), 120.0, orb) {
                        continue;
                    }
                    for k in 0..n {
                        if k <= j {
                            continue;
                        }
                        if within(lons, idx_of(k), idx_of(i), 120.0, orb)
                            && within(lons, idx_of(k), idx_of(j), 120.0, orb)
                        {
                            return Ok(true);
                        }
                    }
                }
            }
            Ok(false)
        }
        "grand_cross" => {
            for i in 0..n {
                for j in 0..n {
                    if j <= i || !within(lons, idx_of(i), idx_of(j), 180.0, orb) {
                        continue;
                    }
                    for k in 0..n {
                        if k == i || k == j {
                            continue;
                        }
                        for l in 0..n {
                            if l <= k || l == i || l == j || !within(lons, idx_of(k), idx_of(l), 180.0, orb) {
                                continue;
                            }
                            if within(lons, idx_of(i), idx_of(k), 90.0, orb)
                                && within(lons, idx_of(i), idx_of(l), 90.0, orb)
                                && within(lons, idx_of(j), idx_of(k), 90.0, orb)
                                && within(lons, idx_of(j), idx_of(l), 90.0, orb)
                            {
                                return Ok(true);
                            }
                        }
                    }
                }
            }
            Ok(false)
        }
        "kite" => {
            for i in 0..n {
                for j in 0..n {
                    if j <= i || !within(lons, idx_of(i), idx_of(j), 120.0, orb) {
                        continue;
                    }
                    for k in 0..n {
                        if k <= j {
                            continue;
                        }
                        if !(within(lons, idx_of(k), idx_of(i), 120.0, orb)
                            && within(lons, idx_of(k), idx_of(j), 120.0, orb))
                        {
                            continue;
                        }
                        for l in 0..n {
                            if l == i || l == j || l == k {
                                continue;
                            }
                            for tail in [i, j, k] {
                                let others: Vec<usize> = [i, j, k].into_iter().filter(|x| *x != tail).collect();
                                if within(lons, idx_of(l), idx_of(tail), 180.0, orb)
                                    && within(lons, idx_of(l), idx_of(others[0]), 60.0, orb)
                                    && within(lons, idx_of(l), idx_of(others[1]), 60.0, orb)
                                {
                                    return Ok(true);
                                }
                            }
                        }
                    }
                }
            }
            Ok(false)
        }
        "yod" => {
            for i in 0..n {
                for j in 0..n {
                    if j <= i || !within(lons, idx_of(i), idx_of(j), 60.0, orb) {
                        continue;
                    }
                    for k in 0..n {
                        if k == i || k == j {
                            continue;
                        }
                        if !apex.is_empty() && apex != "any" && lons[idx_of(k)].0 != apex {
                            continue;
                        }
                        if within(lons, idx_of(k), idx_of(i), 150.0, orb)
                            && within(lons, idx_of(k), idx_of(j), 150.0, orb)
                        {
                            return Ok(true);
                        }
                    }
                }
            }
            Ok(false)
        }
        "mystic_rectangle" => {
            for i in 0..n {
                for j in 0..n {
                    if j <= i || !within(lons, idx_of(i), idx_of(j), 180.0, orb) {
                        continue;
                    }
                    for k in 0..n {
                        if k == i || k == j {
                            continue;
                        }
                        for l in 0..n {
                            if l <= k || l == i || l == j || !within(lons, idx_of(k), idx_of(l), 180.0, orb) {
                                continue;
                            }
                            if within(lons, idx_of(i), idx_of(k), 60.0, orb)
                                && within(lons, idx_of(j), idx_of(l), 60.0, orb)
                                && within(lons, idx_of(i), idx_of(l), 120.0, orb)
                                && within(lons, idx_of(j), idx_of(k), 120.0, orb)
                            {
                                return Ok(true);
                            }
                            if within(lons, idx_of(i), idx_of(k), 120.0, orb)
                                && within(lons, idx_of(j), idx_of(l), 120.0, orb)
                                && within(lons, idx_of(i), idx_of(l), 60.0, orb)
                                && within(lons, idx_of(j), idx_of(k), 60.0, orb)
                            {
                                return Ok(true);
                            }
                        }
                    }
                }
            }
            Ok(false)
        }
        other => Err(EvalError::Invalid(format!("aspect_pattern 不支持 {}", py_repr(&Value::String(other.to_string()))))),
    }
}

fn eval_pattern(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let pattern = req_str(params, "pattern")?;
    if !PATTERNS.contains(&pattern) {
        return Err(EvalError::Invalid(format!("aspect_pattern 不支持 {}", py_repr(&Value::String(pattern.to_string())))));
    }
    let apex = opt_or(params, "apex", "any").to_string();
    let members: Option<Vec<String>> = match params.get("members") {
        Some(Value::Array(list)) => {
            let ids: Vec<String> = list.iter().filter_map(|v| v.as_str().map(str::to_string)).collect();
            for id in &ids {
                ctx.swe_id(id)?;
            }
            Some(ids)
        }
        // Python `members != 'any'` 时按可迭代对象逐项校验：裸字符串会逐字符 swe_id（原版即此语义）。
        Some(Value::String(s)) if !s.is_empty() && s != "any" => {
            let ids: Vec<String> = s.chars().map(|c| c.to_string()).collect();
            for id in &ids {
                ctx.swe_id(id)?;
            }
            Some(ids)
        }
        _ => None,
    };
    let orb = or_f64(params, "orb", 6.0);
    let (jd0, jd1) = domain;
    let pool_ids: Vec<String> = members
        .clone()
        .unwrap_or_else(|| PATTERN_POOL.iter().map(|s| s.to_string()).collect());
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        let mut lons: Vec<(String, f64)> = Vec::new();
        for id in &pool_ids {
            lons.push((id.clone(), m.lon(id)?));
        }
        pattern_hits(&lons, pattern, &apex, members.as_deref(), orb)
    };
    let keys: Vec<&str> = pool_ids.iter().map(|s| s.as_str()).collect();
    bool_ivs(pred, jd0, jd1, b_step(&keys, false))
}

const JONES_SHAPES: [&str; 8] =
    ["splash", "bundle", "bowl", "locomotive", "seesaw", "sling", "bucket", "splay"];

fn jones_type(lons_list: &[f64], with_sling: bool) -> &'static str {
    let mut lons: Vec<f64> = lons_list.iter().map(|x| norm360(*x)).collect();
    lons.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let n = lons.len();
    if n < 4 {
        return "splash";
    }
    let mut gaps = Vec::with_capacity(n);
    for i in 0..n {
        if i < n - 1 {
            gaps.push(norm360(lons[i + 1] - lons[i]));
        } else {
            gaps.push(norm360(lons[0] + 360.0 - lons[i]));
        }
    }
    if with_sling && n >= 5 {
        for i in 0..n {
            let a = gaps[(i + n - 1) % n];
            let b = gaps[i];
            if a.min(b) < 60.0 {
                continue;
            }
            let rest: Vec<f64> = gaps
                .iter()
                .enumerate()
                .filter(|(j, _)| *j != i && *j != (i + n - 1) % n)
                .map(|(_, g)| *g)
                .collect();
            if !rest.is_empty()
                && rest.iter().fold(f64::NEG_INFINITY, |m, g| m.max(*g)) < 60.0
            {
                let span = 360.0 - a - b;
                return if span <= 120.0 { "sling" } else { "bucket" };
            }
        }
    }
    let mut g_sorted = gaps.clone();
    g_sorted.sort_by(|a, b| b.partial_cmp(a).unwrap_or(std::cmp::Ordering::Equal));
    let g1 = g_sorted[0];
    let g2 = if g_sorted.len() > 1 { g_sorted[1] } else { 0.0 };
    if g1 >= 240.0 {
        return "bundle";
    }
    if g1 >= 180.0 {
        return if g2 >= 60.0 { "bucket" } else { "bowl" };
    }
    if g1 >= 120.0 {
        return if g2 >= 90.0 { "seesaw" } else { "locomotive" };
    }
    if g1 < 62.0 {
        return "splash";
    }
    "splay"
}

fn eval_chart_shape(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let shape = req_str(params, "shape")?;
    if !JONES_SHAPES.contains(&shape) {
        return Err(EvalError::Invalid(format!("chart_shape 不支持 {}", py_repr(&Value::String(shape.to_string())))));
    }
    let include_outer = get_bool_default(params, "includeOuter", true);
    let pool: Vec<&str> = if include_outer { PATTERN_POOL.to_vec() } else { SEVEN.to_vec() };
    let (jd0, jd1) = domain;
    let shape_owned = shape.to_string();
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        let mut lons = Vec::with_capacity(pool.len());
        for id in &pool {
            lons.push(m.lon(id)?);
        }
        Ok(jones_type(&lons, true) == shape_owned)
    };
    bool_ivs(pred, jd0, jd1, b_step(&pool, false))
}

// ---------------------------------------------------------------------------
// day_window / cusp_state
// ---------------------------------------------------------------------------

fn eval_day_window(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let parse_hm = |text: Option<&Value>, name: &str| -> EResult<f64> {
        // Python `str(text or '')`：None/缺省 → ''；数字/布尔按 str() 形态。
        let text_str = match text {
            None | Some(Value::Null) => String::new(),
            Some(Value::String(s)) => s.clone(),
            Some(other) => other.to_string(),
        };
        let seg: Vec<&str> = text_str.split(':').collect();
        let hh = seg.first().and_then(|s| s.trim().parse::<i64>().ok());
        let mm = if seg.len() > 1 {
            seg[1].trim().parse::<i64>().ok()
        } else {
            Some(0)
        };
        let (Some(hh), Some(mm)) = (hh, mm) else {
            return Err(EvalError::Invalid(format!("day_window.{name} 需为 HH:mm")));
        };
        if !(0..=23).contains(&hh) || !(0..=59).contains(&mm) {
            return Err(EvalError::Invalid(format!("day_window.{name} 超出 00:00-23:59")));
        }
        Ok(hh as f64 + mm as f64 / 60.0)
    };
    let from_text = params.get("from");
    let to_text = params.get("to");
    let fh = parse_hm(from_text, "from")?;
    let th = parse_hm(to_text, "to")?;
    if (fh - th).abs() < 1e-9 {
        return Err(EvalError::Invalid("day_window from/to 不能相同".into()));
    }
    let cross = th < fh;
    let (jd0, jd1) = domain;
    let z = zone_value(&ctx.zone) / 24.0;
    let day_local0 = (jd0 + z + 0.5).floor() - 0.5;
    let mut out = Vec::new();
    let mut d = day_local0 - 1.0;
    while d - z <= jd1 + 1.0 {
        let s = d + fh / 24.0 - z;
        let e = d + if cross { 1.0 } else { 0.0 } + th / 24.0 - z;
        let s2 = s.max(jd0);
        let e2 = e.min(jd1);
        if e2 > s2 {
            out.push((s2, e2));
        }
        d += 1.0;
    }
    Ok(norm_intervals(&out))
}

fn eval_cusp_state(ctx: &Rc<ElectionContext>, params: &Value, domain: Interval) -> EResult<Vec<Interval>> {
    let house = match params.get("house").and_then(num_of) {
        Some(v) if v != 0.0 => v as i64,
        _ => 1,
    };
    let mode = opt_or(params, "mode", "in_sign");
    let signs: Vec<i64> = params
        .get("signs")
        .and_then(Value::as_array)
        .map(|v| v.iter().filter_map(|x| num_of(x).map(|f| f as i64)).collect())
        .unwrap_or_default();
    let orb = or_f64(params, "orb", 3.0);
    let idx = (house.clamp(1, 12) - 1) as usize;
    let (jd0, jd1) = domain;
    let mode_owned = mode.to_string();
    let pred = |jd: f64| -> EResult<bool> {
        let m = ctx.moment(jd)?;
        let (cusps, _angles) = m.houses()?;
        let mut lon = if idx < cusps.len() { cusps[idx] } else { cusps[0] };
        if ctx.zodiacal != 0 {
            lon = norm360(lon - ctx.ayanamsa_deg(jd));
        }
        if mode_owned == "near_boundary" {
            let off = lon % 30.0;
            return Ok(off <= orb || off >= 30.0 - orb);
        }
        Ok(signs.contains(&((lon / 30.0).floor() as i64)))
    };
    bool_ivs(pred, jd0, jd1, 4.0 / 1440.0)
}

