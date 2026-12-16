//! Native original Jaimini Rasi dasha families and source fixed tables.
use crate::india_primitives as p;
use serde_json::{json, Map, Value};
use std::sync::OnceLock;
type R = Result<Value, String>;
/// Optional pure-source scoring callback. It is native code, never a runtime
/// interpreter or fixture lookup; None-sign candidates remain actual JSON null.
pub type StrengthProxy<'a> = dyn Fn(&Value, &Value) -> Result<f64, String> + 'a;
#[derive(Clone, Copy)]
pub struct StrengthPolicy<'a> {
    pub order: &'a str,
    pub proxy: Option<&'a StrengthProxy<'a>>,
}
impl<'a> From<&'a str> for StrengthPolicy<'a> {
    fn from(order: &'a str) -> Self {
        Self { order, proxy: None }
    }
}
const LABELS: [&str; 12] = [
    "白羊", "金牛", "双子", "巨蟹", "狮子", "处女", "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼",
];
use crate::india_primitives::SIGN_LORDS as LORDS;
fn tables() -> &'static Value {
    static TABLES: OnceLock<Value> = OnceLock::new();
    TABLES.get_or_init(|| {
        serde_json::from_str(include_str!("india_rasi_dasha_tables.json"))
            .expect("Original fixed Rasi tables")
    })
}
fn idx(s: &str) -> Result<usize, String> {
    p::SIGNS
        .iter()
        .position(|v| *v == s)
        .ok_or_else(|| format!("Unknown rasi {s}"))
}
fn sign(v: &Value) -> Result<&str, String> {
    let s = v.as_str().ok_or("Invalid rasi type")?;
    idx(s)?;
    Ok(s)
}
fn si(s: &str) -> i64 {
    p::index_of(s) as i64
}
fn at(i: i64) -> &'static str {
    p::sign_at(i)
}
fn off(s: &str, h: i64) -> &'static str {
    at(si(s) + h - 1)
}
fn foot(s: &str) -> bool {
    [
        "Aries",
        "Taurus",
        "Gemini",
        "Libra",
        "Scorpio",
        "Sagittarius",
    ]
    .contains(&s)
}
fn direction(d: i64) -> &'static str {
    if d == 1 {
        "forward"
    } else {
        "reverse"
    }
}
fn number(v: &Value) -> Result<f64, String> {
    p::source_number(v)
}
fn real_number(v: &Value) -> Result<f64, String> {
    v.as_f64()
        .or_else(|| v.as_bool().map(|b| if b { 1.0 } else { 0.0 }))
        .filter(|v| v.is_finite())
        .ok_or_else(|| "Expected source real number".into())
}
use crate::india_primitives::truthy as truth;
fn ps<'a>(signs: &'a Value, pid: &str) -> Option<&'a str> {
    signs.get(pid).and_then(Value::as_str)
}
fn hashable(v: &Value) -> bool {
    !matches!(v, Value::Array(_) | Value::Object(_))
}
fn source_sign_location<'a>(signs: &'a Value, pid: &str) -> Result<Option<&'a str>, String> {
    let Some(v) = signs.get(pid).filter(|v| !v.is_null()) else {
        return Ok(None);
    };
    if !hashable(v) {
        return Err("Unhashable source sign".into());
    }
    Ok(Some(v.as_str().unwrap_or("__unknown_hashable_rasi__")))
}
fn cmp(a: f64, b: f64) -> i64 {
    if a > b {
        1
    } else if a < b {
        -1
    } else {
        0
    }
}
pub fn sign_lords(s: &str) -> Result<Vec<&'static str>, String> {
    let i = idx(s)?;
    let mut out = vec![LORDS[i]];
    if s == "Scorpio" {
        out.push("South Node");
    } else if s == "Aquarius" {
        out.push("North Node");
    }
    Ok(out)
}
pub fn is_exalted_in(pid: &str, s: Option<&str>) -> bool {
    p::exaltation(pid)
        .map(|(e, _)| Some(e) == s)
        .unwrap_or(false)
}
pub fn is_debilitated_in(pid: &str, s: Option<&str>) -> bool {
    p::exaltation(pid)
        .map(|(e, _)| Some(off(e, 7)) == s)
        .unwrap_or(false)
}
pub fn is_own_sign(pid: &str, s: Option<&str>) -> bool {
    s.map(|s| p::own_signs(pid).contains(&s)).unwrap_or(false)
}
fn dignified(pid: &str, s: Option<&str>) -> bool {
    is_exalted_in(pid, s) || is_own_sign(pid, s)
}
fn occupants<'a>(s: &str, signs: &'a Value) -> Vec<&'a str> {
    signs
        .as_object()
        .map(|o| {
            o.iter()
                .filter(|(_, v)| v.as_str() == Some(s))
                .map(|(k, _)| k.as_str())
                .collect()
        })
        .unwrap_or_default()
}
fn conjunct<'a>(pid: &str, signs: &'a Value) -> Vec<&'a str> {
    let Some(s) = signs.get(pid).filter(|v| !v.is_null()) else {
        return Vec::new();
    };
    signs
        .as_object()
        .map(|o| {
            o.iter()
                .filter(|(p, v)| p.as_str() != pid && *v == s)
                .map(|(p, _)| p.as_str())
                .collect()
        })
        .unwrap_or_default()
}
fn aspect_count(s: &str, signs: &Value) -> usize {
    signs
        .as_object()
        .map(|o| {
            o.values()
                .filter(|v| !v.is_null() && hashable(v))
                .filter(|from| {
                    p::rasi_aspects(from.as_str().unwrap_or("__unknown_hashable_rasi__"), s)
                })
                .count()
        })
        .unwrap_or(0)
}
fn advance(pid: &str, lons: &Value) -> Result<Option<f64>, String> {
    let Some(v) = lons.get(pid) else {
        return Ok(None);
    };
    let deg = number(v)?.rem_euclid(30.0);
    Ok(Some(if ["North Node", "South Node"].contains(&pid) {
        30.0 - deg
    } else {
        deg
    }))
}
fn atmakaraka<'a>(signs: &'a Value, lons: &Value, seven: bool) -> Result<Option<&'a str>, String> {
    if !truth(lons) {
        return Ok(None);
    };
    let mut best = None;
    let mut best_adv = None;
    if let Some(o) = signs.as_object() {
        for pid in o.keys() {
            if pid == "South Node" || (seven && pid == "North Node") {
                continue;
            }
            if let Some(a) = advance(pid, lons)? {
                if best_adv.is_none() || a > best_adv.unwrap() {
                    best = Some(pid.as_str());
                    best_adv = Some(a)
                }
            }
        }
    }
    Ok(best)
}
pub fn planet_strength_compare(
    a: &str,
    b: &str,
    signs: &Value,
    lons: &Value,
    order: &str,
) -> Result<i64, String> {
    if ["ak_first", "ak_first_7"].contains(&order) {
        if let Some(ak) = atmakaraka(signs, lons, order == "ak_first_7")? {
            let c = cmp((a == ak) as u8 as f64, (b == ak) as u8 as f64);
            if c != 0 {
                return Ok(c);
            }
        }
    }
    let (sa, sb) = (ps(signs, a), ps(signs, b));
    let (ca, cb) = (conjunct(a, signs), conjunct(b, signs));
    let levels = [
        cmp(ca.len() as f64, cb.len() as f64),
        cmp(dignified(a, sa) as u8 as f64, dignified(b, sb) as u8 as f64),
        cmp(
            ca.iter().any(|pid| is_exalted_in(pid, ps(signs, pid))) as u8 as f64,
            cb.iter().any(|pid| is_exalted_in(pid, ps(signs, pid))) as u8 as f64,
        ),
    ];
    for c in levels {
        if c != 0 {
            return Ok(c);
        }
    }
    if let (Some(sa), Some(sb)) = (
        signs.get(a).filter(|v| !v.is_null()),
        signs.get(b).filter(|v| !v.is_null()),
    ) {
        let c = cmp(
            sa.as_str().map(|s| aspect_count(s, signs)).unwrap_or(0) as f64,
            sb.as_str().map(|s| aspect_count(s, signs)).unwrap_or(0) as f64,
        );
        if c != 0 {
            return Ok(c);
        }
    }
    if let (Some(da), Some(db)) = (advance(a, lons)?, advance(b, lons)?) {
        return Ok(cmp(da, db));
    }
    Ok(0)
}
fn support(s: &str, signs: &Value) -> usize {
    let mut candidates = vec!["Jupiter", "Mercury", LORDS[p::index_of(s)]];
    candidates.sort();
    candidates.dedup();
    candidates
        .iter()
        .filter(|pid| {
            source_sign_location(signs, pid)
                .ok()
                .flatten()
                .map(|v| v == s || p::rasi_aspects(v, s))
                .unwrap_or(false)
        })
        .count()
}
pub fn sign_strength_compare(
    a: &str,
    b: &str,
    signs: &Value,
    lons: &Value,
    order: &str,
) -> Result<i64, String> {
    if ["ak_first", "ak_first_7"].contains(&order) {
        if let Some(ak) = atmakaraka(signs, lons, order == "ak_first_7")? {
            let aks = ps(signs, ak);
            let c = cmp((aks == Some(a)) as u8 as f64, (aks == Some(b)) as u8 as f64);
            if c != 0 {
                return Ok(c);
            }
        }
    }
    let opposite = |s: &str| -> Result<bool, String> {
        let ls = source_sign_location(signs, LORDS[idx(s)?])?;
        Ok(ls.map(|ls| p::is_odd(s) != p::is_odd(ls)).unwrap_or(false))
    };
    let rank = |s: &str| match p::quality(s) {
        "dual" => 3,
        "fixed" => 2,
        _ => 1,
    };
    let c = cmp(
        occupants(a, signs).len() as f64,
        occupants(b, signs).len() as f64,
    );
    if c != 0 {
        return Ok(c);
    }
    idx(a)?;
    idx(b)?;
    let c = cmp(support(a, signs) as f64, support(b, signs) as f64);
    if c != 0 {
        return Ok(c);
    }
    let c = cmp(
        occupants(a, signs)
            .iter()
            .any(|pid| is_exalted_in(pid, Some(a))) as u8 as f64,
        occupants(b, signs)
            .iter()
            .any(|pid| is_exalted_in(pid, Some(b))) as u8 as f64,
    );
    if c != 0 {
        return Ok(c);
    }
    let c = cmp(opposite(a)? as u8 as f64, opposite(b)? as u8 as f64);
    if c != 0 {
        return Ok(c);
    }
    let c = cmp(rank(a) as f64, rank(b) as f64);
    if c != 0 {
        return Ok(c);
    }
    if let (Some(da), Some(db)) = (
        advance(LORDS[p::index_of(a)], lons)?,
        advance(LORDS[p::index_of(b)], lons)?,
    ) {
        return Ok(cmp(da, db));
    }
    Ok(0)
}
pub fn stronger_sign<'a, 'policy>(
    a: &'a str,
    b: &'a str,
    signs: &Value,
    lons: &Value,
    order: impl Into<StrengthPolicy<'policy>>,
) -> Result<&'a str, String> {
    let order = order.into();
    if let Some(proxy) = order.proxy {
        return Ok(if proxy(&json!(a), signs)? >= proxy(&json!(b), signs)? {
            a
        } else {
            b
        });
    }
    Ok(
        if sign_strength_compare(a, b, signs, lons, order.order)? >= 0 {
            a
        } else {
            b
        },
    )
}
fn stronger_sign_value<'policy>(
    a: &Value,
    b: &Value,
    signs: &Value,
    lons: &Value,
    order: impl Into<StrengthPolicy<'policy>>,
) -> R {
    let order = order.into();
    if let Some(proxy) = order.proxy {
        return Ok(if proxy(a, signs)? >= proxy(b, signs)? {
            a
        } else {
            b
        }
        .clone());
    }
    if ["ak_first", "ak_first_7"].contains(&order.order) {
        if let Some(ak) = atmakaraka(signs, lons, order.order == "ak_first_7")? {
            let c = cmp(
                (signs.get(ak) == Some(a)) as u8 as f64,
                (signs.get(ak) == Some(b)) as u8 as f64,
            );
            if c != 0 {
                return Ok(if c > 0 { a } else { b }.clone());
            }
        }
    }
    let count = |s: &Value| {
        signs
            .as_object()
            .map(|o| o.values().filter(|v| *v == s).count())
            .unwrap_or(0)
    };
    let c = cmp(count(a) as f64, count(b) as f64);
    if c != 0 {
        return Ok(if c > 0 { a } else { b }.clone());
    }
    let (a_s, b_s) = (
        a.as_str().ok_or("Missing sign lord in comparison")?,
        b.as_str().ok_or("Missing sign lord in comparison")?,
    );
    Ok(json!(stronger_sign(a_s, b_s, signs, lons, order)?))
}
pub fn stronger_lord<'policy>(
    s: &str,
    signs: &Value,
    lons: &Value,
    order: impl Into<StrengthPolicy<'policy>>,
) -> Result<&'static str, String> {
    let order = order.into();
    let ls = sign_lords(s)?;
    if ls.len() > 1 {
        if let Some(proxy) = order.proxy {
            let mut best = ls[0];
            let mut best_score = None;
            for &lord in &ls {
                let score = if let Some(s) = signs.get(lord).filter(|v| !v.is_null()) {
                    proxy(s, signs)?
                } else {
                    -1e9
                };
                if best_score.is_none() || score > best_score.unwrap() {
                    best = lord;
                    best_score = Some(score)
                }
            }
            return Ok(best);
        }
    }
    Ok(
        if ls.len() == 1 || planet_strength_compare(ls[0], ls[1], signs, lons, order.order)? >= 0 {
            ls[0]
        } else {
            ls[1]
        },
    )
}
pub fn narayana_period_years<'policy>(
    s: &str,
    signs: &Value,
    lons: &Value,
    order: impl Into<StrengthPolicy<'policy>>,
) -> Result<i64, String> {
    let order = order.into();
    let lord = stronger_lord(s, signs, lons, order)?;
    let Some(ls) = source_sign_location(signs, lord)? else {
        return Ok(12);
    };
    let mut years = (if foot(s) {
        si(ls) - si(s)
    } else {
        si(s) - si(ls)
    })
    .rem_euclid(12);
    if years == 0 {
        years = 12
    }
    if is_exalted_in(lord, Some(ls)) {
        years += 1
    } else if is_debilitated_in(lord, Some(ls)) {
        years -= 1
    }
    Ok(years.clamp(1, 12))
}
fn consecutive(seed: &str, d: i64) -> Vec<&'static str> {
    (0..12).map(|i| at(si(seed) + d * i)).collect()
}
fn kendradi(seed: &str, d: i64) -> Vec<&'static str> {
    [1, 4, 7, 10, 2, 5, 8, 11, 3, 6, 9, 12]
        .iter()
        .map(|r| at(si(seed) + d * (r - 1)))
        .collect()
}
fn assemble<'policy>(
    seq: &[&str],
    signs: &Value,
    lons: &Value,
    order: impl Into<StrengthPolicy<'policy>>,
    equal: bool,
) -> Result<Vec<Value>, String> {
    let order = order.into();
    let mut rows = Vec::new();
    for cycle in 1..=2 {
        for s in seq {
            let fy = if equal {
                9
            } else {
                narayana_period_years(s, signs, lons, order)?
            };
            rows.push(json!({"rasi":s,"years":if cycle==1 {fy} else {12-fy},"cycle":cycle,"quality":p::quality(s),"lord":stronger_lord(s,signs,lons,order)?}));
        }
    }
    Ok(rows)
}
pub fn narayana_dasha<'policy>(
    lagna: &str,
    signs: &Value,
    lons: &Value,
    strength: impl Into<StrengthPolicy<'policy>>,
) -> R {
    let strength = strength.into();
    let seventh = off(lagna, 7);
    let seed = stronger_sign(lagna, seventh, signs, lons, strength)?;
    let (sat, ketu) = (
        ps(signs, "Saturn") == Some(seed),
        ps(signs, "South Node") == Some(seed),
    );
    let mut d = if foot(off(seed, 9)) { 1 } else { -1 };
    if sat {
        d = 1
    }
    if ketu {
        d = -d
    }
    let column = if sat {
        "sat"
    } else if ketu {
        "ketu"
    } else {
        "normal"
    };
    let token = tables()["tokens"]
        .as_object()
        .unwrap()
        .iter()
        .find(|(_, v)| v.as_str() == Some(seed))
        .ok_or("Unknown original Narayana table seed")?
        .0;
    let seq: Vec<&str> = tables()["narayana"][token][column]
        .as_str()
        .unwrap()
        .split_whitespace()
        .map(|t| tables()["tokens"][t].as_str().unwrap())
        .collect();
    Ok(
        json!({"system":"Narayana","seed":seed,"seventh":seventh,"deity":if sat||p::quality(seed)=="movable" {"Brahma"} else if p::quality(seed)=="fixed" {"Shiva"} else {"Vishnu"},"direction":direction(d),"order":seq,"mahadashas":assemble(&seq,signs,lons,strength,false)?,"note":"逐格序取自权威序表(全 12 种子 × normal/sat/ketu)；动/定/双宫序均精确"}),
    )
}
pub fn lagna_kendradi_dasha<'policy>(
    lagna: &str,
    signs: &Value,
    lons: &Value,
    strength: impl Into<StrengthPolicy<'policy>>,
) -> R {
    let strength = strength.into();
    let seventh = off(lagna, 7);
    let seed = stronger_sign(lagna, seventh, signs, lons, strength)?;
    let mut d = if p::is_odd(lagna) { 1 } else { -1 };
    if ps(signs, "Saturn") == Some(seed) {
        d = 1
    }
    if ps(signs, "South Node") == Some(seed) {
        d = -d
    }
    let seq = kendradi(seed, d);
    Ok(
        json!({"system":"LagnaKendradi","seed":seed,"seventh":seventh,"direction":direction(d),"order":seq,"mahadashas":assemble(&seq,signs,lons,strength,false)?}),
    )
}
pub fn compute_brahma(lagna: &str, signs: &Value, lons: &Value, strength: &str) -> R {
    if !truth(signs) {
        return Ok(Value::Null);
    }
    let reference = stronger_sign(lagna, off(lagna, 7), signs, lons, strength)?;
    let mut cands = Vec::new();
    for h in [6, 8, 12] {
        let s = off(reference, h);
        let lord = LORDS[p::index_of(s)];
        if lord == "Saturn" {
            continue;
        }
        if let Some(ls) = ps(signs, lord) {
            cands.push((lord, ls, h, s));
        }
    }
    let Some(mut best) = cands.first().copied() else {
        return Ok(Value::Null);
    };
    for c in cands.iter().skip(1) {
        let v = sign_strength_compare(c.1, best.1, signs, lons, strength)?;
        if v > 0 || (v == 0 && p::is_odd(c.1) && !p::is_odd(best.1)) {
            best = *c
        }
    }
    Ok(
        json!({"planet":best.0,"sign":best.1,"ref":reference,"fromHouse":best.2,"lordSign":best.3,"candidateSigns":[off(reference,6),off(reference,8),off(reference,12)]}),
    )
}
pub fn sthira_dasha(lagna: &str, brahma: &Value) -> R {
    let start = brahma
        .get("sign")
        .filter(|v| !v.is_null())
        .map(|v| v.as_str().ok_or_else(|| "Invalid Brahma sign".to_string()))
        .transpose()?
        .unwrap_or(lagna);
    let mode = if start != lagna || brahma.get("sign").filter(|v| !v.is_null()).is_some() {
        "brahma"
    } else {
        "lagna"
    };
    let d = if foot(start) { 1 } else { -1 };
    let seq = consecutive(start, d);
    let mut cum = 0;
    let rows: Vec<Value> = seq
        .iter()
        .map(|s| {
            let y = 7 + si(s) % 3;
            let row = json!({"rasi":s,"years":y,"startAge":cum,"endAge":cum+y});
            cum += y;
            row
        })
        .collect();
    let mut out = json!({"system":"Sthira","startMode":mode,"startSign":start,"direction":direction(d),"order":seq,"totalYears":cum,"mahadashas":rows,"note":"起座默认 Lagna(通行简法);Brahma 起座为变体(BPHS:Lagna/7强者之6/8/12宫主,排除土罗计,取最强偏奇象)。"});
    if mode == "brahma" {
        out["brahma"] = brahma.clone()
    }
    Ok(out)
}
pub fn yogardha_dasha<'policy>(
    lagna: &str,
    signs: &Value,
    lons: &Value,
    strength: impl Into<StrengthPolicy<'policy>>,
) -> R {
    let strength = strength.into();
    let nar = narayana_dasha(lagna, signs, lons, strength)?;
    let seq = nar["order"].as_array().unwrap();
    let mut cum = 0.0;
    let mut rows = Vec::new();
    for s in seq {
        let s = s.as_str().unwrap();
        let y = (narayana_period_years(s, signs, lons, strength)? + 7 + si(s) % 3) as f64 / 2.0;
        rows.push(json!({"rasi":s,"years":y,"startAge":cum,"endAge":cum+y}));
        cum += y
    }
    Ok(
        json!({"system":"Yogardha","base":"narayana","order":seq,"totalYears":cum,"mahadashas":rows,"note":"每座年 =(Sthira+Narayana)/2;序随 Narayana 变动运。"}),
    )
}
pub fn manduka_dasha(lagna: &str) -> R {
    let odd = foot(lagna);
    let seed = if odd { lagna } else { off(lagna, 7) };
    let d = if odd { 1 } else { -1 };
    let seq = kendradi(seed, d);
    let mut cum = 0;
    let rows: Vec<Value> = seq
        .iter()
        .map(|s| {
            let y = 7 + si(s) % 3;
            let row = json!({"rasi":s,"years":y,"startAge":cum,"endAge":cum+y});
            cum += y;
            row
        })
        .collect();
    Ok(
        json!({"system":"Manduka","seed":seed,"direction":direction(d),"order":seq,"totalYears":cum,"mahadashas":rows,"note":"蛙跳序(kendra/+3);年长 7/8/9 按类型;奇足起 Lagna、偶足起第7逆。"}),
    )
}
pub fn sudasa_dasha<'policy>(
    seed: &str,
    signlon: f64,
    signs: &Value,
    lons: &Value,
    strength: impl Into<StrengthPolicy<'policy>>,
) -> R {
    let strength = strength.into();
    let mut d = if p::is_odd(seed) { 1 } else { -1 };
    if ps(signs, "Saturn") == Some(seed) {
        d = 1
    }
    if ps(signs, "South Node") == Some(seed) {
        d = -d
    }
    let seq = kendradi(seed, d);
    let mut rows = assemble(&seq, signs, lons, strength, false)?;
    let ratio = (30.0 - signlon.rem_euclid(30.0)) / 30.0;
    let full = rows[0]["years"].as_f64().unwrap();
    rows[0]["fullYears"] = rows[0]["years"].clone();
    rows[0]["years"] = json!(p::round_decimal(full * ratio, 4));
    rows[0]["balanceRatio"] = json!(p::round_decimal(ratio, 4));
    Ok(
        json!({"system":"Sudasa","seed":seed,"direction":direction(d),"sreeLagnaSignlon":p::round_decimal(signlon.rem_euclid(30.0),4),"firstBalanceRatio":p::round_decimal(ratio,4),"order":seq,"mahadashas":rows}),
    )
}
pub fn drigdasa<'policy>(
    lagna: &str,
    signs: &Value,
    lons: &Value,
    strength: impl Into<StrengthPolicy<'policy>>,
) -> R {
    let strength = strength.into();
    let mut groups = Vec::new();
    let mut seq = Vec::new();
    for h in [9, 10, 11] {
        let seed = off(lagna, h);
        let d = if foot(seed) { 1 } else { -1 };
        let mut group = vec![seed];
        group.extend(p::rasi_drishti(seed));
        group.sort_by_key(|s| (d * (si(s) - si(seed))).rem_euclid(12));
        groups.push(json!({"seed":seed,"direction":direction(d),"signs":group}));
        seq.extend(group)
    }
    Ok(
        json!({"system":"Drigdasa","groups":groups,"order":seq,"mahadashas":assemble(&seq,signs,lons,strength,false)?,"note":"组内 4 宫次序按种子自身奇足(顺)/偶足(逆)方向(权威对照算例核定)"}),
    )
}
pub fn niryana_shoola_dasha<'policy>(
    lagna: &str,
    signs: &Value,
    lons: &Value,
    strength: impl Into<StrengthPolicy<'policy>>,
) -> R {
    let strength = strength.into();
    let (second, eighth) = (off(lagna, 2), off(lagna, 8));
    let seed = stronger_sign(second, eighth, signs, lons, strength)?;
    let d = if p::is_odd(seed) { 1 } else { -1 };
    let seq = consecutive(seed, d);
    let mut rows = Vec::new();
    for s in &seq {
        rows.push(json!({"rasi":s,"years":7+si(s)%3,"quality":p::quality(s),"lord":stronger_lord(s,signs,lons,strength)?}))
    }
    let candidates = p::rudra_candidate_signs(lagna);
    let rudra = stronger_sign_value(&candidates[0], &candidates[1], signs, lons, strength)?;
    let rudra_s = rudra.as_str().unwrap_or("__unknown_hashable_rasi__");
    Ok(
        json!({"system":"NiryanaShoola","seed":seed,"second":second,"eighth":eighth,"direction":direction(d),"order":seq,"mahadashas":rows,"maraka":{"rudraCandidates":candidates,"rudra":rudra,"trishoola":[rudra,off(rudra_s,5),off(rudra_s,9)]}}),
    )
}
pub fn shoola_dasha<'policy>(
    lagna: &str,
    signs: &Value,
    lons: &Value,
    variant: &str,
    strength: impl Into<StrengthPolicy<'policy>>,
) -> R {
    let strength = strength.into();
    let (a, b) = match variant {
        "pitri" => (9, 3),
        "bhratri" => (3, 9),
        "matri" => (4, 10),
        "dara" => (7, 1),
        "putra" => (5, 11),
        _ => (1, 7),
    };
    let seed = stronger_sign(off(lagna, a), off(lagna, b), signs, lons, strength)?;
    let seq = consecutive(seed, 1);
    let mut rows = Vec::new();
    for s in &seq {
        rows.push(json!({"rasi":s,"years":9,"quality":p::quality(s),"lord":stronger_lord(s,signs,lons,strength)?}))
    }
    Ok(
        json!({"system":"Shoola","variant":variant,"seed":seed,"direction":"forward","order":seq,"mahadashas":rows}),
    )
}
pub fn shoola_sub_periods(s: &str) -> R {
    Ok(json!(consecutive(s, 1)
        .iter()
        .map(|s| json!({"rasi":s,"months":9,"years":0.75}))
        .collect::<Vec<_>>()))
}

pub fn kalachakra_period_years(s: &str) -> Result<i64, String> {
    Ok([7, 16, 9, 21, 5, 9, 16, 7, 10, 4, 4, 10][idx(s)?])
}
pub fn kalachakra_paramayush(seq: &Value) -> Result<i64, String> {
    let mut total = 0;
    for s in seq.as_array().ok_or("Invalid rasi sequence")? {
        total += kalachakra_period_years(sign(s)?)?
    }
    Ok(total)
}
fn nak_group(name: &str) -> Option<&'static str> {
    tables()["kalachakraGroups"]
        .as_object()
        .unwrap()
        .iter()
        .find(|(_, v)| v.as_array().unwrap().iter().any(|v| v == name))
        .map(|(k, _)| k.as_str())
}
fn integer(v: &Value) -> Result<i64, String> {
    if let Some(s) = v.as_str() {
        crate::india_varga::normalize_python_numeric_string(s)
            .ok_or("Invalid source integer")?
            .parse::<i64>()
            .map_err(|_| "Invalid source integer".into())
    } else {
        Ok(number(v)?.trunc() as i64)
    }
}
pub fn kalachakra_pada_sequence(name: &str, pada: &Value) -> R {
    let Some(group) = nak_group(name) else {
        return Ok(Value::Null);
    };
    let pi = integer(pada)?;
    let row = &tables()["kalachakraPada"][group][pi.to_string()];
    if row.is_null() {
        return Ok(Value::Null);
    };
    let tokens = &tables()["tokens"];
    Ok(
        json!({"group":group,"savya":group.starts_with("savya"),"seq":row["seq"].as_array().unwrap().iter().map(|t|tokens[t.as_str().unwrap()].clone()).collect::<Vec<_>>(),"deha":tokens[row["deha"].as_str().unwrap()],"jeeva":tokens[row["jeeva"].as_str().unwrap()],"paramayush":row["paramayush"]}),
    )
}
pub fn within_pada_fraction(moon: f64) -> f64 {
    let span = 360.0 / 27.0;
    let v = moon.rem_euclid(360.0);
    let i = p::segment_index(v, span, 27);
    let progress = ((v - i as f64 * span) / span).max(0.0);
    (progress * 4.0).rem_euclid(1.0)
}
pub fn kalachakra_gati_of(prev: &str, s: &str, savya: bool) -> Option<&'static str> {
    if [("Pisces", "Scorpio"), ("Sagittarius", "Aries")].contains(&(prev, s)) {
        return Some("simhavalokana");
    }
    if savya {
        match (prev, s) {
            ("Virgo", "Cancer") | ("Leo", "Gemini") => Some("manduka"),
            ("Cancer", "Leo") => Some("markata"),
            _ => None,
        }
    } else {
        match (prev, s) {
            ("Gemini", "Leo") | ("Cancer", "Virgo") => Some("manduka"),
            ("Leo", "Cancer") => Some("markata"),
            _ => None,
        }
    }
}
pub fn kalachakra_next_pada<'a>(name: &'a str, pada: i64, cycle: &str) -> (&'a str, i64) {
    if cycle == "same_nak_carry" {
        return (name, pada.rem_euclid(4) + 1);
    }
    if ["repeat", "reset"].contains(&cycle) {
        return (name, pada);
    }
    let Some(group) = nak_group(name) else {
        return (name, pada);
    };
    if pada < 4 {
        return (name, pada + 1);
    }
    let names = tables()["kalachakraGroups"][group].as_array().unwrap();
    let ni = names.iter().position(|n| n == name).unwrap();
    (names[(ni + 1) % names.len()].as_str().unwrap(), 1)
}
#[allow(clippy::too_many_arguments)]
pub fn kalachakra_dasha(
    moon: Option<f64>,
    name: &str,
    pada: &Value,
    progress: Option<f64>,
    cycle: &str,
    applicability: &str,
    moon_rasi: Option<&str>,
    moon_d9: Option<&str>,
    signs: &Value,
    lons: &Value,
) -> R {
    let info = kalachakra_pada_sequence(name, pada)?;
    if info.is_null() {
        return Ok(
            json!({"available":false,"reason":"kalachakra_pada_table_incomplete","system":"Kalachakra","nakshatra":name,"pada":pada}),
        );
    }
    let seq = info["seq"].as_array().unwrap();
    let savya = info["savya"].as_bool().unwrap();
    let mut rows = Vec::new();
    let mut prev = None;
    for rasi in seq {
        let rasi = rasi.as_str().unwrap();
        let mut row = json!({"rasi":rasi,"years":kalachakra_period_years(rasi)?,"quality":p::quality(rasi),"lord":LORDS[p::index_of(rasi)]});
        if let Some(gati) = prev.and_then(|prev| kalachakra_gati_of(prev, rasi, savya)) {
            row["gati"] = json!(gati);
            row["gatiCN"] = json!(match gati {
                "manduka" => "蛙跳",
                "markata" => "猴跳",
                _ => "狮顾",
            })
        }
        rows.push(row);
        prev = Some(rasi);
    }
    let mut result = json!({"available":true,"system":"Kalachakra","nakshatra":name,"pada":pada,"group":info["group"],"savya":savya,"sequence":seq,"deha":info["deha"],"jeeva":info["jeeva"],"paramayush":info["paramayush"],"sumOfPeriods":kalachakra_paramayush(&info["seq"])?,"mahadashas":rows,"note":"9-rasi 序/deha/jeeva/paramayush 取自对照表(27 宿×4 pada 全覆盖，已逐格核)","cycleMethod":cycle});
    let (next_name, next_pada) = kalachakra_next_pada(name, integer(pada)?, cycle);
    let next = kalachakra_pada_sequence(next_name, &json!(next_pada))?;
    if !next.is_null() {
        result["nextCycle"] = json!({"method":cycle,"nakshatra":next_name,"pada":next_pada,"sequence":next["seq"],"paramayush":next["paramayush"]});
        if ["repeat", "reset"].contains(&cycle) {
            result["nextCycle"]["note"] = json!("循环/归零两法在轮级延展下输出一致(细部权威未详)")
        }
    }
    if applicability == "navamsa_stronger" {
        let applicable = if let (Some(d9), Some(rasi)) = (moon_d9, moon_rasi) {
            if truth(signs) {
                sign_strength_compare(d9, rasi, signs, lons, "standard")
                    .ok()
                    .map(|v| v > 0)
            } else {
                None
            }
        } else {
            None
        };
        result["applicability"] = json!({"mode":"navamsa_stronger","applicable":applicable,"note":"月亮 navamsa 座强于 rasi 座才主用(判据不足时为 null;不禁算,仅标注)"});
    }
    if let Some(frac) = progress.or_else(|| moon.map(within_pada_fraction)) {
        let elapsed = frac * info["paramayush"].as_f64().unwrap();
        let mut cursor = 0.0;
        let mut start = 0;
        let mut balance = 0.0;
        for (i, rasi) in seq.iter().enumerate() {
            let span = kalachakra_period_years(rasi.as_str().unwrap())? as f64;
            if cursor + span > elapsed {
                start = i;
                balance = cursor + span - elapsed;
                break;
            }
            cursor += span
        }
        result["startRasi"] = seq[start].clone();
        result["startBalanceYears"] = json!(p::round_decimal(balance, 4));
        result["elapsedYears"] = json!(p::round_decimal(elapsed, 4));
        result["padaProgress"] = json!(p::round_decimal(frac, 4));
    }
    Ok(result)
}
pub fn tara_lagna_dasha(lagna: Option<&str>, moon: Option<f64>) -> R {
    let (Some(lagna), Some(moon)) = (lagna, moon) else {
        return Ok(json!({"available":false,"reason":"missing_lagna_or_moon"}));
    };
    let span = 360.0 / 27.0;
    let q = p::segment_index(moon.rem_euclid(360.0), span / 12.0, 27 * 12) % 12;
    let tl = off(lagna, q + 1);
    let d = if p::is_odd(tl) { 1 } else { -1 };
    let rows: Vec<Value> = consecutive(tl, d)
        .iter()
        .enumerate()
        .map(|(i, s)| json!({"rasi":s,"years":9,"startYear":i*9,"endYear":(i+1)*9}))
        .collect();
    Ok(
        json!({"available":true,"system":"TaraLagna","taraLagna":tl,"taraLagnaHouse":q+1,"direction":direction(d),"totalYears":108,"mahadashas":rows}),
    )
}
pub fn chakra_dasha_parashara(
    lagna: Option<&str>,
    lagna_lord: Option<&str>,
    moon_lord: Option<&str>,
    is_day: Option<bool>,
    signlon: &Value,
    rule: &str,
) -> R {
    let (start, note) = match is_day {
        None => (lagna, "day_state_unknown_fallback_lagna"),
        Some(day) if rule == "reversed" => (
            if day { moon_lord } else { lagna_lord }
                .filter(|s| !s.is_empty())
                .or(lagna),
            "reversed(昼=月座主所在座/夜=Lagna主所在座)",
        ),
        Some(day) => (
            if day { lagna_lord } else { lagna }
                .filter(|s| !s.is_empty())
                .or(lagna),
            "bphs(夜=Lagna座/昼=Lagna主座;黄昏窗未判,二分近似)",
        ),
    };
    let Some(start) = start else {
        return Ok(json!({"available":false,"reason":"missing_start_sign","system":"Chakra"}));
    };
    let rows:Vec<Value>=consecutive(start,1).iter().map(|s|json!({"rasi":s,"years":10,"quality":p::quality(s),"lord":LORDS[p::index_of(s)],"antardashas":consecutive(s,1).iter().map(|ad|json!({"rasi":ad,"years":10.0/12.0})).collect::<Vec<_>>()})).collect();
    let mut out = json!({"available":true,"system":"Chakra","label":"Chakra(每座 10 年·顺行)","startRasi":start,"startRule":rule,"startNote":note,"totalYears":120,"mahadashas":rows});
    if !signlon.is_null() {
        if let Ok(lon) = number(signlon) {
            let rem = 30.0 - lon.rem_euclid(30.0);
            let deg = rem as i64;
            let mins = (rem - deg as f64) * 60.0;
            out["startBalance"] = json!({"months":deg*4,"days":p::round_decimal(mins*2.0,2),"note":"上升座内未行弧:整度×4=月/余分×2=日(次源)"})
        }
    }
    Ok(out)
}
pub fn trikona_dasha<'policy>(
    lagna: &str,
    signs: &Value,
    lons: &Value,
    strength: impl Into<StrengthPolicy<'policy>>,
) -> R {
    let strength = strength.into();
    let seed = stronger_sign(lagna, off(lagna, 7), signs, lons, strength)?;
    let d = if foot(seed) { 1 } else { -1 };
    let mut seq = Vec::new();
    for g in 0..4 {
        let mut ranked: Vec<&str> = (0..3).map(|t| at(si(seed) + d * g + d * 4 * t)).collect();
        for i in 0..2 {
            for j in 0..(2 - i) {
                if sign_strength_compare(ranked[j + 1], ranked[j], signs, lons, strength.order)? > 0
                {
                    ranked.swap(j, j + 1)
                }
            }
        }
        seq.extend(ranked)
    }
    Ok(
        json!({"available":true,"system":"Trikona","seed":seed,"direction":direction(d),"order":seq,"mahadashas":assemble(&seq,signs,lons,strength,false)?,"note":"三角三联组·组内强度序·期长同 Narayana(数到主−1)"}),
    )
}
pub fn navamsa_dasha_d9<'policy>(
    lagna: &str,
    signs: &Value,
    lons: &Value,
    strength: impl Into<StrengthPolicy<'policy>>,
) -> R {
    let strength = strength.into();
    let mut res = narayana_dasha(lagna, signs, lons, strength)?;
    res["system"] = json!("NavamsaDasha");
    res["label"] = json!("Navamsa 大运(D-9 上跑 Narayana)");
    res["varga"] = json!("D9");
    Ok(res)
}
pub fn varnada_dasha<'policy>(
    vl: Option<&str>,
    signs: &Value,
    lons: &Value,
    rule: &str,
    strength: impl Into<StrengthPolicy<'policy>>,
) -> R {
    let strength = strength.into();
    let Some(vl) = vl else {
        return Ok(json!({"available":false,"reason":"missing_varnada_lagna","system":"Varnada"}));
    };
    let d = if p::is_odd(vl) { 1 } else { -1 };
    let seq = consecutive(vl, d);
    let rule = if rule == "equal_nine" {
        rule
    } else {
        "count_to_lord"
    };
    let mut out = json!({"available":true,"system":"Varnada","seed":vl,"direction":direction(d),"order":seq,"periodRule":rule,"mahadashas":assemble(&seq,signs,lons,strength,rule=="equal_nine")?});
    if rule == "equal_nine" {
        out["note"] = json!("等长变体:每座首轮恒 9 年(总 108),二轮 12−9=3")
    }
    Ok(out)
}
pub fn paryaya_extension(maha: &Value) -> R {
    let mut rows = Vec::new();
    if !truth(maha) {
        return Ok(json!(rows));
    };
    for m in maha.as_array().ok_or("Invalid mahadashas")? {
        let Some(y) = m.get("years").filter(|v| !v.is_null()) else {
            continue;
        };
        let y = number(y)?;
        let mut row = m.clone();
        row["years"] = json!(if y == 12.0 { 12.0 } else { 12.0 - y });
        row["cycle"] = json!(2);
        row.as_object_mut()
            .ok_or("Invalid mahadasha")?
            .remove("antardashas");
        rows.push(row)
    }
    Ok(json!(rows))
}
pub fn chara_sthira_paryaya<'policy>(
    chara: &Value,
    lagna: &str,
    signs: &Value,
    lons: &Value,
    strength: impl Into<StrengthPolicy<'policy>>,
) -> R {
    let strength = strength.into();
    let tri = [lagna, off(lagna, 5), off(lagna, 9)];
    let mut occupied = false;
    if let Some(o) = signs.as_object() {
        for v in o.values() {
            if !hashable(v) {
                return Err("Unhashable planet sign in Paryaya trikona".into());
            }
            if v.as_str().map(|s| tri.contains(&s)).unwrap_or(false) {
                occupied = true;
                break;
            }
        }
    }
    let cp = if !occupied {
        json!({"available":false,"reason":"trikona_unoccupied","note":"自 Lagna 三角(1/5/9)无行星 → Chara Paryaya 废(注疏规则)"})
    } else if truth(&chara["mahadashas"]) {
        json!({"available":true,"system":"CharaParyaya","mahadashas":paryaya_extension(&chara["mahadashas"])?,"note":"二轮=12−首轮;常规座双轮和 12,自座 12 之特例座仍 12(双轮 24)"})
    } else {
        json!({"available":false,"reason":"missing_chara"})
    };
    let seed = stronger_sign(lagna, off(lagna, 7), signs, lons, strength)?;
    let st = sthira_dasha(seed, &Value::Null)?;
    let mut rows = st["mahadashas"].as_array().unwrap().clone();
    for row in &mut rows {
        row["cycle"] = json!(2)
    }
    Ok(
        json!({"charaParyaya":cp,"sthiraParyaya":{"available":true,"system":"SthiraParyaya","seed":seed,"mahadashas":rows,"note":"自 Lagna/7 强者起;定值(动7/固8/变9)二轮同值"}}),
    )
}

pub fn chara_lord(
    s: &str,
    signs: &Value,
    lons: &Value,
    variant: &str,
    strength_order: &str,
) -> Result<&'static str, String> {
    idx(s)?;
    let Some((node, trad)) = chara_dual_classic(s) else {
        return Ok(LORDS[p::index_of(s)]);
    };
    if variant == "stronger" {
        return stronger_lord(s, signs, lons, strength_order);
    }
    let in_node = ps(signs, node) == Some(s);
    let in_trad = ps(signs, trad) == Some(s);
    if in_node && !in_trad {
        return Ok(trad);
    }
    if in_trad && !in_node {
        return Ok(node);
    }
    Ok(trad)
}
fn chara_dual_classic(s: &str) -> Option<(&'static str, &'static str)> {
    match s {
        "Scorpio" => Some(("South Node", "Mars")),
        "Aquarius" => Some(("North Node", "Saturn")),
        _ => None,
    }
}
/// BPHS 46.158-166 天蝎/水瓶双主（v3.16.0）：两主都在本座 → None（12 年）；一在座一在外 → 取在外者；都在外 → 取强者。
fn chara_lord_bphs(
    s: &str,
    signs: &Value,
    lons: &Value,
    strength_order: &str,
) -> Result<Option<&'static str>, String> {
    let Some((node, trad)) = chara_dual_classic(s) else {
        return Ok(Some(LORDS[p::index_of(s)]));
    };
    let in_node = ps(signs, node) == Some(s);
    let in_trad = ps(signs, trad) == Some(s);
    if in_node && in_trad {
        return Ok(None);
    }
    if in_node {
        return Ok(Some(trad));
    }
    if in_trad {
        return Ok(Some(node));
    }
    Ok(Some(stronger_lord(s, signs, lons, strength_order)?))
}
fn chara_lord_shown(
    s: &str,
    signs: &Value,
    lons: &Value,
    variant: &str,
    bphs: bool,
    strength_order: &str,
) -> Result<&'static str, String> {
    if bphs {
        if let Some((_, trad)) = chara_dual_classic(s) {
            return Ok(chara_lord_bphs(s, signs, lons, strength_order)?.unwrap_or(trad));
        }
    }
    chara_lord(s, signs, lons, variant, strength_order)
}
#[allow(clippy::too_many_arguments)]
pub fn chara_period_years(
    s: &str,
    signs: &Value,
    lons: &Value,
    variant: &str,
    count_direction: Option<i64>,
    dignity: &str,
    bphs: bool,
    strength_order: &str,
) -> Result<i64, String> {
    let lord = if bphs && chara_dual_classic(s).is_some() {
        match chara_lord_bphs(s, signs, lons, strength_order)? {
            Some(l) => l,
            None => return Ok(12),
        }
    } else {
        chara_lord(s, signs, lons, variant, strength_order)?
    };
    let Some(ls) = source_sign_location(signs, lord)? else {
        return Ok(12);
    };
    let d = if bphs {
        if foot(s) { 1 } else { -1 }
    } else {
        count_direction.unwrap_or(if p::is_odd(s) { 1 } else { -1 })
    };
    let mut y = (if d == 1 {
        si(ls) - si(s)
    } else {
        si(s) - si(ls)
    })
    .rem_euclid(12);
    if y == 0 {
        y = 12
    }
    if dignity == "none" {
        return Ok(y);
    }
    if is_exalted_in(lord, Some(ls)) {
        y += 1
    } else if is_debilitated_in(lord, Some(ls)) {
        y -= 1
    }
    Ok(y.clamp(1, 12))
}
#[allow(clippy::too_many_arguments)]
pub fn chara_antardashas(
    s: &str,
    d: i64,
    signs: &Value,
    lons: &Value,
    variant: &str,
    antar_first: &str,
    count_direction: Option<i64>,
    dignity: &str,
    bphs: bool,
    strength_order: &str,
) -> R {
    let mut seq = consecutive(s, d);
    if antar_first == "dasa_sign_last" {
        seq.rotate_left(1)
    }
    let mut periods = Vec::new();
    for s in &seq {
        periods.push(chara_period_years(
            s,
            signs,
            lons,
            variant,
            count_direction,
            dignity,
            bphs,
            strength_order,
        )?)
    }
    let total = periods.iter().sum::<i64>().max(1) as f64;
    let mut rows = Vec::new();
    for (s, y) in seq.iter().zip(periods) {
        rows.push(json!({"rasi":s,"rasiLabel":LABELS[p::index_of(s)],"periodYears":y,"ratio":y as f64/total,"lord":chara_lord_shown(s,signs,lons,variant,bphs,strength_order)?}))
    }
    Ok(json!(rows))
}
#[allow(clippy::too_many_arguments)]
pub fn chara_dasha(
    lagna: &str,
    signs: &Value,
    lons: &Value,
    variant: &str,
    with_antardashas: bool,
    direction_rule: &str,
    dignity_rule: &str,
    antar_first: &str,
    strength_order: &str,
) -> R {
    let bphs = direction_rule == "ninth_foot";
    let d = if bphs {
        if foot(off(lagna, 9)) {
            1
        } else {
            -1
        }
    } else if p::is_odd(lagna) {
        1
    } else {
        -1
    };
    let count_dir = None;
    let seq = consecutive(lagna, d);
    let mut rows = Vec::new();
    for s in &seq {
        let mut item = json!({"rasi":s,"rasiLabel":LABELS[p::index_of(s)],"years":chara_period_years(s,signs,lons,variant,count_dir,dignity_rule,bphs,strength_order)?,"quality":p::quality(s),"lord":chara_lord_shown(s,signs,lons,variant,bphs,strength_order)?});
        if with_antardashas {
            item["antardashas"] = chara_antardashas(
                s,
                d,
                signs,
                lons,
                variant,
                antar_first,
                count_dir,
                dignity_rule,
                bphs,
                strength_order,
            )?
        }
        rows.push(item)
    }
    Ok(
        json!({"system":"Chara","variant":variant,"directionRule":direction_rule,"dignityRule":dignity_rule,"seed":lagna,"seedLabel":idx(lagna).map(|i|LABELS[i]).unwrap_or(lagna),"direction":direction(d),"order":seq,"mahadashas":rows}),
    )
}

pub fn build_rasi_dashas(inputs: &Value) -> R {
    build_rasi_dashas_with_strength_proxy(inputs, None)
}
pub fn build_rasi_dashas_with_strength_proxy<'a>(
    inputs: &'a Value,
    proxy: Option<&'a StrengthProxy<'a>>,
) -> R {
    let Some(lagna) = inputs.get("lagna_sign").filter(|v| !v.is_null()) else {
        return Ok(json!({"available":false,"reason":"missing_lagna"}));
    };
    let lagna = lagna.as_str().ok_or("Invalid Lagna sign")?;
    let empty = json!({});
    let signs = if truth(&inputs["planet_signs"]) {
        &inputs["planet_signs"]
    } else {
        &empty
    };
    if !signs.is_object() {
        return Err("Invalid planet signs mapping".into());
    }
    let lons = &inputs["planet_lons"];
    let dv = if truth(&inputs["dashaVariants"]) {
        &inputs["dashaVariants"]
    } else {
        &empty
    };
    if !dv.is_object() {
        return Err("Invalid dasha variants mapping".into());
    }
    let get =
        |key: &str, default: &'static str| dv.get(key).and_then(Value::as_str).unwrap_or(default);
    let mut strength = get("jaiminiStrengthOrder", "standard");
    if strength == "ak_first" && (inputs["karakaScheme"] == "7" || inputs["karakaScheme"] == 7) {
        strength = "ak_first_7"
    }
    let brahma = if inputs["sthira_start"] == "brahma" {
        compute_brahma(lagna, signs, lons, strength)?
    } else {
        Value::Null
    };
    let strength = StrengthPolicy {
        order: strength,
        proxy,
    };
    let mut out = json!({"available":true,"narayana":narayana_dasha(lagna,signs,lons,strength)?,"lagnaKendradi":lagna_kendradi_dasha(lagna,signs,lons,strength)?,"drigdasa":drigdasa(lagna,signs,lons,strength)?,"niryanaShoola":niryana_shoola_dasha(lagna,signs,lons,strength)?,"shoola":shoola_dasha(lagna,signs,lons,"self",strength)?,"taraLagna":tara_lagna_dasha(Some(lagna),inputs.get("moon_lon").filter(|v|!v.is_null()).map(number).transpose()?)?,"sthira":sthira_dasha(lagna,&brahma)?,"yogardha":yogardha_dasha(lagna,signs,lons,strength)?,"manduka":manduka_dasha(lagna)?});
    out["sudasa"] = if let (Some(sl), Some(lon)) = (
        inputs.get("sree_lagna_sign").filter(|v| !v.is_null()),
        inputs.get("sree_lagna_signlon").filter(|v| !v.is_null()),
    ) {
        sudasa_dasha(
            sl.as_str().ok_or("Invalid Sree Lagna sign")?,
            number(lon)?,
            signs,
            lons,
            strength,
        )?
    } else {
        json!({"available":false,"reason":"missing_sree_lagna"})
    };
    out["chakra"] = chakra_dasha_parashara(
        Some(lagna),
        inputs["lagna_lord_sign"].as_str(),
        inputs["moon_lord_sign"].as_str(),
        inputs.get("is_day").filter(|v| !v.is_null()).map(truth),
        &inputs["lagna_signlon"],
        get("chakraDayStart", "bphs"),
    )?;
    out["trikona"] = trikona_dasha(lagna, signs, lons, strength)?;
    out["navamsaDasha"] = if truth(&inputs["d9_lagna_sign"]) && truth(&inputs["d9_planet_signs"]) {
        navamsa_dasha_d9(
            inputs["d9_lagna_sign"]
                .as_str()
                .ok_or("Invalid D9 Lagna sign")?,
            &inputs["d9_planet_signs"],
            &inputs["d9_planet_lons"],
            strength,
        )?
    } else {
        json!({"available":false,"reason":"missing_d9_inputs"})
    };
    out["varnada"] = varnada_dasha(
        inputs["varnada_lagna_sign"].as_str(),
        signs,
        lons,
        get("varnadaPeriodRule", "count_to_lord"),
        strength,
    )?;
    out["paryaya"] = chara_sthira_paryaya(&inputs["chara_result"], lagna, signs, lons, strength)?;
    out["kalachakra"] = if let (Some(nak), Some(pada)) = (
        inputs.get("moon_nak_name").filter(|v| !v.is_null()),
        inputs.get("moon_pada").filter(|v| !v.is_null()),
    ) {
        kalachakra_dasha(
            if inputs.get("moon_lon").is_none() {
                Some(0.0)
            } else {
                inputs
                    .get("moon_lon")
                    .filter(|v| !v.is_null())
                    .map(number)
                    .transpose()?
            },
            nak.as_str().ok_or("Invalid nakshatra")?,
            pada,
            None,
            get("kalachakraCycle", "carry"),
            get("kalachakraApplicability", "universal"),
            ps(signs, "Moon"),
            inputs["moon_d9_sign"].as_str(),
            signs,
            lons,
        )?
    } else {
        json!({"available":false,"reason":"missing_moon_nakshatra"})
    };
    Ok(out)
}

extern "C" {
    fn swe_rise_trans(
        jd: f64,
        body: i32,
        star: *mut std::os::raw::c_char,
        flags: i32,
        rsmi: i32,
        geo: *mut f64,
        pressure: f64,
        temperature: f64,
        result: *mut f64,
        error: *mut std::os::raw::c_char,
    ) -> i32;
}
fn chart(v: &Value) -> &Value {
    v.get("chart").unwrap_or(v)
}
fn object<'a>(data: &'a Value, id: &str) -> Option<&'a Value> {
    chart(data)["objects"]
        .as_array()?
        .iter()
        .find(|v| v["id"] == id)
}
fn wrapper_varnada(
    d1: &Value,
    params: &Value,
    asc: &Value,
    sun: &Value,
) -> Result<Option<String>, String> {
    let jd = real_number(&chart(d1)["date"]["jd"])?;
    let lat = real_number(&chart(d1)["geo"]["lat"])?;
    let lon = real_number(&chart(d1)["geo"]["lon"])?;
    let raw = d1
        .get("params")
        .and_then(|v| v.get("ayanamsa"))
        .or_else(|| params.get("indiaAyanamsa"))
        .unwrap_or(&Value::Null);
    let mode = crate::india_kernel::normalize_ayanamsa(raw)["mode"]
        .as_i64()
        .unwrap() as i32;
    let session = xuanyu_ephe::EphemerisSession::new(Some(xuanyu_ephe::SiderealMode {
        mode,
        t0: 0.0,
        ayan_t0: 0.0,
    }))?;
    let mut geo = [lon, lat, 0.0];
    let mut result = [0.0; 10];
    let mut error = [0 as std::os::raw::c_char; 256];
    // SAFETY: session owns Swiss state; buffers satisfy Swiss API sizes. Source
    // lastSunrise is nextSunrise(jd - 1), and polar status -2 yields accepted JD0.
    let status = unsafe {
        swe_rise_trans(
            jd - 1.0,
            0,
            std::ptr::null_mut(),
            xuanyu_ephe::SWIEPH,
            1,
            geo.as_mut_ptr(),
            0.0,
            0.0,
            result.as_mut_ptr(),
            error.as_mut_ptr(),
        )
    };
    drop(session);
    if status == -1 || status < -2 {
        return Err("Swiss sunrise failed".into());
    }
    let elapsed = (jd - result[0]) * 1440.0;
    let sun_lon = number(&sun["lon"])?;
    let sun_rise = (sun_lon - 0.98565 * (elapsed / 1440.0)).rem_euclid(360.0);
    let hl = (sun_rise + (elapsed / 60.0) * 30.0).rem_euclid(360.0);
    Ok(
        crate::india_virtual_points::varnada_lagna(asc["sign"].as_str(), Some(p::sign_of_lon(hl)))
            ["sign"]
            .as_str()
            .map(str::to_owned),
    )
}
pub fn compute_india_rasi_dashas(display: &Value, params: &Value, d1: Option<&Value>) -> R {
    let d1 = d1.unwrap_or(display);
    let Some(asc) = object(d1, "Asc") else {
        return Ok(json!({"available":false}));
    };
    let mut signs = Map::new();
    let mut lons = Map::new();
    for pid in p::JYOTISH_PLANETS {
        if let Some(obj) = object(d1, pid) {
            signs.insert(pid.into(), obj["sign"].clone());
            lons.insert(pid.into(), obj["lon"].clone());
        }
    }
    if !hashable(&asc["sign"]) {
        return Err("Unhashable D1 ascendant sign".into());
    }
    let lagna = asc["sign"].as_str().unwrap_or("__unknown_hashable_rasi__");
    let asc_lon = number(&asc["lon"])?;
    let dv = crate::india_dasha::normalize_dasha_variants(&params["dashaVariants"]);
    let sthira = params["sthiraStart"]
        .as_str()
        .unwrap_or("lagna")
        .to_lowercase();
    let mut inputs = json!({"lagna_sign":asc["sign"],"planet_signs":signs,"planet_lons":lons,"sthira_start":sthira,"dashaVariants":dv,"karakaScheme":if params["karakaScheme"]=="7"||params["karakaScheme"]==7{"7"}else{"8"},"is_day":crate::india_extended_dasha::source_day_birth(d1).ok(),"lagna_signlon":if truth(&asc["signlon"]){number(&asc["signlon"])?}else{0.0},"lagna_lord_sign":idx(lagna).ok().and_then(|i|signs.get(LORDS[i])),"d9_lagna_sign":p::sign_of_lon((asc_lon*9.0).rem_euclid(360.0))});
    let mut d9_signs = Map::new();
    let mut d9_lons = Map::new();
    for (pid, lon) in &lons {
        let lon = (number(lon)? * 9.0).rem_euclid(360.0);
        d9_signs.insert(pid.clone(), json!(p::sign_of_lon(lon)));
        d9_lons.insert(pid.clone(), json!(lon));
    }
    inputs["d9_planet_signs"] = json!(d9_signs);
    inputs["d9_planet_lons"] = json!(d9_lons);
    inputs["varnada_lagna_sign"] = object(d1, "Sun")
        .and_then(|sun| wrapper_varnada(d1, params, asc, sun).ok().flatten())
        .map(Value::String)
        .unwrap_or(Value::Null);
    let chara_strength = {
        let ord = dv["jaiminiStrengthOrder"].as_str().unwrap_or("standard");
        if ord == "ak_first" && inputs["karakaScheme"].as_str() == Some("7") {
            "ak_first_7"
        } else {
            ord
        }
    };
    inputs["chara_result"] = chara_dasha(
        lagna,
        &inputs["planet_signs"],
        &inputs["planet_lons"],
        "classic",
        false,
        dv["charaDirection"].as_str().unwrap(),
        dv["charaDignity"].as_str().unwrap(),
        "dasa_sign_first",
        chara_strength,
    )
    .unwrap_or(Value::Null);
    if let Some(moon) = object(d1, "Moon") {
        let moon_lon = number(&moon["lon"])?;
        if !hashable(&moon["sign"]) {
            return Err("Unhashable D1 Moon sign".into());
        }
        let moon_lord = moon["sign"]
            .as_str()
            .and_then(|s| idx(s).ok())
            .map(|i| LORDS[i]);
        inputs["moon_lord_sign"] = moon_lord
            .map(|pid| inputs["planet_signs"][pid].clone())
            .unwrap_or(Value::Null);
        let span = 360.0 / 27.0;
        let sl = (asc_lon + (moon_lon.rem_euclid(span) / span) * 360.0).rem_euclid(360.0);
        let nak = crate::india_dasha::nakshatra_from_lon(moon_lon)?;
        inputs["sree_lagna_sign"] = json!(p::sign_of_lon(sl));
        inputs["sree_lagna_signlon"] = json!(sl.rem_euclid(30.0));
        inputs["moon_lon"] = json!(moon_lon);
        inputs["moon_d9_sign"] = json!(p::sign_of_lon((moon_lon * 9.0).rem_euclid(360.0)));
        inputs["moon_nak_name"] = nak["name"].clone();
        inputs["moon_pada"] = nak["pada"].clone();
        inputs["moon_nak_progress"] = nak["progress"].clone();
    }
    Ok(build_rasi_dashas(&inputs).unwrap_or_else(|_| json!({"available":false})))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    fn oracle() -> &'static Value {
        static ORACLE: OnceLock<Value> = OnceLock::new();
        ORACLE.get_or_init(|| {
            serde_json::from_str(include_str!("../test-data/india-rasi-dasha-oracle.json")).unwrap()
        })
    }
    fn assert_source(actual: &Value, expected: &Value, path: &str) {
        match (actual, expected) {
            (Value::Object(a), Value::Object(e)) => {
                assert_eq!(a.len(), e.len(), "object shape {path}");
                for (key, value) in e {
                    assert!(a.contains_key(key), "missing key {path}.{key}");
                    assert_source(&a[key], value, &format!("{path}.{key}"));
                }
            }
            (Value::Array(a), Value::Array(e)) => {
                assert_eq!(a.len(), e.len(), "array shape {path}");
                for (i, (av, ev)) in a.iter().zip(e).enumerate() {
                    assert_source(av, ev, &format!("{path}[{i}]"));
                }
            }
            (Value::Number(a), Value::Number(e)) => {
                let (a, e) = (a.as_f64().unwrap(), e.as_f64().unwrap());
                assert!(
                    (a - e).abs() <= 1e-9_f64.max(e.abs() * 1e-12),
                    "numeric {path}: {a} != {e}"
                );
            }
            _ => assert_eq!(actual, expected, "value {path}"),
        }
    }
    fn initialize() {
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
        let path = if root.join("resources/ephe").exists() {
            root.join("resources/ephe")
        } else {
            root.join("../../web/src-tauri/resources/ephe")
        };
        if let Err(error) = xuanyu_ephe::set_data_path(path) {
            assert!(error.contains("already configured"), "{error}");
        }
    }
    fn pure_call(case: &Value) -> R {
        let args = &case["args"];
        let kw = &case["kwargs"];
        let s = |i: usize| {
            args[i]
                .as_str()
                .ok_or_else(|| "Invalid string argument".to_string())
        };
        let k = |name: &str, default: &'static str| {
            kw.get(name).and_then(Value::as_str).unwrap_or(default)
        };
        match case["name"].as_str().unwrap() {
            "sign_lords" => Ok(json!(sign_lords(s(0)?)?)),
            "is_exalted_in" => Ok(json!(is_exalted_in(s(0)?, args[1].as_str()))),
            "is_debilitated_in" => Ok(json!(is_debilitated_in(s(0)?, args[1].as_str()))),
            "is_own_sign" => Ok(json!(is_own_sign(s(0)?, args[1].as_str()))),
            "manduka_dasha" => manduka_dasha(s(0)?),
            "kalachakra_period_years" => Ok(json!(kalachakra_period_years(s(0)?)?)),
            "narayana_period_years" => Ok(json!(narayana_period_years(
                s(0)?,
                &args[1],
                &kw["planet_lons"],
                k("strength_order", "standard")
            )?)),
            "chara_period_years" => Ok(json!(chara_period_years(
                s(0)?,
                &args[1],
                &args[2],
                k("variant", "classic"),
                None,
                k("dignity_rule", "plus_minus_one"),
                kw.get("bphs").map(truth).unwrap_or(false),
                k("strength_order", "standard"),
            )?)),
            "drigdasa" => drigdasa(
                s(0)?,
                &args[1],
                &kw["planet_lons"],
                k("strength_order", "standard"),
            ),
            "niryana_shoola_dasha" => niryana_shoola_dasha(
                s(0)?,
                &args[1],
                &kw["planet_lons"],
                k("strength_order", "standard"),
            ),
            "tara_lagna_dasha" => tara_lagna_dasha(
                args[0].as_str(),
                args.get(1)
                    .filter(|v| !v.is_null())
                    .map(number)
                    .transpose()?,
            ),
            "sudasa_dasha" => sudasa_dasha(
                s(0)?,
                number(&args[1])?,
                &args[2],
                &kw["planet_lons"],
                k("strength_order", "standard"),
            ),
            "varnada_dasha" => varnada_dasha(
                args[0].as_str(),
                &args[1],
                &kw["planet_lons"],
                k("period_rule", "count_to_lord"),
                k("strength_order", "standard"),
            ),
            "_brahma_order" => Ok(json!(consecutive(s(0)?, integer(&args[1])?))),
            "_kendradi_order" => Ok(json!(kendradi(s(0)?, integer(&args[1])?))),
            "second_cycle_years" => Ok(json!(12.0 - number(&args[0])?)),
            "_within_pada_fraction" => Ok(json!(within_pada_fraction(number(&args[0])?))),
            "_narayana_table_order" => {
                let token = tables()["tokens"]
                    .as_object()
                    .unwrap()
                    .iter()
                    .find(|(_, v)| v.as_str() == Some(s(0).unwrap()))
                    .ok_or("Unknown table seed")?
                    .0;
                Ok(json!(tables()["narayana"][token][s(1)?]
                    .as_str()
                    .ok_or("Unknown table column")?
                    .split_whitespace()
                    .map(|t| tables()["tokens"][t].clone())
                    .collect::<Vec<_>>()))
            }
            "_validate_narayana_table" => {
                for seed in p::SIGNS {
                    let token = tables()["tokens"]
                        .as_object()
                        .unwrap()
                        .iter()
                        .find(|(_, v)| v.as_str() == Some(seed))
                        .unwrap()
                        .0;
                    for column in ["normal", "sat", "ketu"] {
                        let seq: Vec<&str> = tables()["narayana"][token][column]
                            .as_str()
                            .unwrap()
                            .split_whitespace()
                            .map(|t| tables()["tokens"][t].as_str().unwrap())
                            .collect();
                        assert_eq!(seq.len(), 12);
                        assert_eq!(seq[0], seed);
                        assert_eq!(
                            seq.iter().collect::<std::collections::BTreeSet<_>>().len(),
                            12
                        );
                        if column == "sat" {
                            assert_eq!(seq, consecutive(seed, 1))
                        }
                    }
                }
                Ok(Value::Null)
            }
            "build_rasi_dashas" => {
                if let Some(kind) = case["strengthProxy"].as_str() {
                    let proxy = |sign: &Value, signs: &Value| -> Result<f64, String> {
                        if kind == "flat" {
                            return Ok(0.0);
                        }
                        if kind == "occupants" {
                            return Ok(signs
                                .as_object()
                                .map(|o| o.values().filter(|v| *v == sign).count())
                                .unwrap_or(0) as f64);
                        }
                        let index = sign.as_str().map(p::index_of).unwrap_or(0) as f64;
                        Ok(if kind == "negative_index" {
                            -index
                        } else {
                            index
                        })
                    };
                    build_rasi_dashas_with_strength_proxy(&args[0], Some(&proxy))
                } else {
                    build_rasi_dashas(&args[0])
                }
            }
            "shoola_dasha" => shoola_dasha(
                s(0)?,
                &args[1],
                &kw["planet_lons"],
                k("variant", "self"),
                k("strength_order", "standard"),
            ),
            "shoola_sub_periods" => shoola_sub_periods(s(0)?),
            "sthira_dasha" => sthira_dasha(s(0)?, &kw["brahma"]),
            "chara_dasha" => chara_dasha(
                s(0)?,
                &args[1],
                &args[2],
                k("variant", "classic"),
                kw.get("with_antardashas").map(truth).unwrap_or(true),
                k("direction_rule", "lagna_parity_sign"),
                k("dignity_rule", "plus_minus_one"),
                k("antar_first", "dasa_sign_first"),
                k("strength_order", "standard"),
            ),
            "planet_strength_compare" => Ok(json!(planet_strength_compare(
                s(0)?,
                s(1)?,
                &args[2],
                &args[3],
                k("order", "standard")
            )?)),
            "sign_strength_compare" => Ok(json!(sign_strength_compare(
                s(0)?,
                s(1)?,
                &args[2],
                &args[3],
                k("order", "standard")
            )?)),
            "kalachakra_pada_sequence" => kalachakra_pada_sequence(s(0)?, &args[1]),
            "kalachakra_dasha" => kalachakra_dasha(
                args.get(0)
                    .filter(|v| !v.is_null())
                    .map(number)
                    .transpose()?,
                s(1)?,
                &args[2],
                kw.get("nak_progress")
                    .filter(|v| !v.is_null())
                    .map(number)
                    .transpose()?,
                k("cycle_method", "carry"),
                k("applicability", "universal"),
                kw["moon_rasi_sign"].as_str(),
                kw["moon_d9_sign"].as_str(),
                &kw["planet_signs"],
                &kw["planet_lons"],
            ),
            "chakra_dasha_parashara" => chakra_dasha_parashara(
                args[0].as_str(),
                args[1].as_str(),
                kw["moon_lord_sign"].as_str(),
                kw.get("is_day").filter(|v| !v.is_null()).map(truth),
                &kw["lagna_signlon"],
                k("day_start_rule", "bphs"),
            ),
            "paryaya_extension" => paryaya_extension(&args[0]),
            _ => Err(format!("Unimplemented pure function {}", case["name"])),
        }
    }
    #[test]
    fn india_rasi_dasha_all_pure_source_functions() {
        for (i, case) in oracle()["pureCases"].as_array().unwrap().iter().enumerate() {
            let path = format!("pure-{i}-{}", case["name"].as_str().unwrap());
            let result = pure_call(case);
            if case.get("expectedError").is_some() {
                assert!(result.is_err(), "{path}: expected source error");
            } else {
                assert_source(
                    &result.unwrap_or_else(|e| panic!("{path}: {e}")),
                    &case["expected"],
                    &path,
                );
            }
        }
    }
    #[test]
    fn india_rasi_dasha_actual_source_full_wrappers() {
        initialize();
        for case in oracle()["cases"].as_array().unwrap() {
            let actual =
                compute_india_rasi_dashas(&case["display"], &case["params"], Some(&case["d1"]));
            if case.get("expectedError").is_some() {
                assert!(actual.is_err(), "{}", case["id"]);
            } else {
                assert_source(
                    &actual.unwrap(),
                    &case["expected"],
                    case["id"].as_str().unwrap(),
                );
            }
        }
    }
    #[test]
    fn india_rasi_dasha_actual_native_kernel_composition() {
        initialize();
        for case in oracle()["cases"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|c| c["nativeKernel"] == true)
        {
            let d1 = crate::india_kernel::compute_india_kernel(&case["params"]).unwrap();
            let mut display = d1.clone();
            let chartnum = case["chartnum"].as_i64().unwrap();
            if chartnum != 1 {
                crate::india_kernel::apply_india_varga(
                    &mut display,
                    chartnum,
                    case["variant"].as_str(),
                )
                .unwrap();
            }
            assert_source(
                &compute_india_rasi_dashas(&display, &case["params"], Some(&d1)).unwrap(),
                &case["expected"],
                case["id"].as_str().unwrap(),
            );
        }
    }
    #[test]
    fn india_rasi_dasha_missing_lagna_matches_source() {
        assert_eq!(
            build_rasi_dashas(&json!({})).unwrap(),
            json!({"available":false,"reason":"missing_lagna"})
        );
    }
    #[test]
    fn india_rasi_dasha_invalid_selected_seed_returns_source_error() {
        let inputs =
            json!({"lagna_sign":"unknown","planet_signs":{"Sun":"unknown","Moon":"unknown"}});
        assert!(build_rasi_dashas(&inputs).is_err());
    }

    #[test]
    fn v3161_chara_dual_lord_classic_default_follows_bphs_outer_lord() {
        // classic: 一主在本座、一主在外 → 取在外者 (BPHS 46.158–166); 同在本座 → 本座 12 年; 都在外 → 传统主。
        let ps_ketu_sc = json!({"Mars": "Aries", "South Node": "Scorpio"});
        assert_eq!(
            chara_lord("Scorpio", &ps_ketu_sc, &Value::Null, "classic", "standard").unwrap(),
            "Mars"
        );
        let ps_mars_sc = json!({"Mars": "Scorpio", "South Node": "Taurus"});
        assert_eq!(
            chara_lord("Scorpio", &ps_mars_sc, &Value::Null, "classic", "standard").unwrap(),
            "South Node"
        );
        let ps_both = json!({"Mars": "Scorpio", "South Node": "Scorpio"});
        assert_eq!(
            chara_period_years(
                "Scorpio",
                &ps_both,
                &Value::Null,
                "classic",
                None,
                "plus_minus_one",
                false,
                "standard"
            )
            .unwrap(),
            12
        );
        let ps_out = json!({"Mars": "Aries", "South Node": "Taurus"});
        assert_eq!(
            chara_lord("Scorpio", &ps_out, &Value::Null, "classic", "standard").unwrap(),
            "Mars"
        );
        let ps_rahu_aq = json!({"North Node": "Aquarius", "Saturn": "Libra"});
        assert_eq!(
            chara_lord("Aquarius", &ps_rahu_aq, &Value::Null, "classic", "standard").unwrap(),
            "Saturn"
        );
        let ps_sat_aq = json!({"Saturn": "Aquarius", "North Node": "Leo"});
        assert_eq!(
            chara_lord("Aquarius", &ps_sat_aq, &Value::Null, "classic", "standard").unwrap(),
            "North Node"
        );
        // 与 BPHS 档在「一在一外」上同口径
        for (ps, sg) in [
            (&ps_ketu_sc, "Scorpio"),
            (&ps_mars_sc, "Scorpio"),
            (&ps_rahu_aq, "Aquarius"),
            (&ps_sat_aq, "Aquarius"),
        ] {
            assert_eq!(
                Some(chara_lord(sg, ps, &Value::Null, "classic", "standard").unwrap()),
                chara_lord_bphs(sg, ps, &Value::Null, "standard").unwrap()
            );
        }
    }

    #[test]
    fn v3161_india_chara_bphs_full_parity() {
        let count = |from: &str, to: &str, forward: bool| -> i64 {
            let i = si(from);
            let j = si(to);
            let d = if forward {
                (j - i).rem_euclid(12) + 1
            } else {
                (i - j).rem_euclid(12) + 1
            };
            if d - 1 <= 0 { 12 } else { d - 1 }
        };

        // 1. test_each_sign_counts_by_its_own_foot
        let ps = json!({
            "Sun": "Aries", "Moon": "Leo", "Mercury": "Libra", "Venus": "Capricorn",
            "Mars": "Gemini", "Jupiter": "Aquarius", "Saturn": "Taurus",
            "North Node": "Virgo", "South Node": "Pisces"
        });
        for s in ["Taurus", "Leo", "Cancer", "Sagittarius"] {
            let lord = LORDS[p::index_of(s)];
            let want = count(s, ps[lord].as_str().unwrap(), foot(s));
            let got = chara_period_years(
                s,
                &ps,
                &Value::Null,
                "classic",
                None,
                "none",
                true,
                "standard",
            )
            .unwrap();
            assert_eq!(got, want, "sign={s}");
        }
        assert_ne!(
            chara_period_years("Taurus", &ps, &Value::Null, "classic", None, "none", true, "standard").unwrap(),
            chara_period_years("Taurus", &ps, &Value::Null, "classic", None, "none", false, "standard").unwrap()
        );

        // 2. test_dual_lords_follow_bphs
        let both = json!({
            "Sun": "Aries", "Moon": "Leo", "Mercury": "Libra", "Venus": "Capricorn",
            "Jupiter": "Aquarius", "Saturn": "Taurus", "North Node": "Taurus",
            "Mars": "Scorpio", "South Node": "Scorpio"
        });
        assert_eq!(
            chara_period_years("Scorpio", &both, &Value::Null, "classic", None, "none", true, "standard").unwrap(),
            12
        );
        let ketu_in = json!({
            "Sun": "Aries", "Moon": "Leo", "Mercury": "Libra", "Venus": "Capricorn",
            "Jupiter": "Aquarius", "Saturn": "Taurus", "North Node": "Taurus",
            "Mars": "Gemini", "South Node": "Scorpio"
        });
        assert_eq!(
            chara_period_years("Scorpio", &ketu_in, &Value::Null, "classic", None, "none", true, "standard").unwrap(),
            count("Scorpio", "Gemini", true)
        );
        assert_eq!(
            chara_period_years("Scorpio", &ketu_in, &Value::Null, "classic", None, "none", false, "standard").unwrap(),
            5
        );
        let mars_in = json!({
            "Sun": "Aries", "Moon": "Leo", "Mercury": "Libra", "Venus": "Capricorn",
            "Jupiter": "Aquarius", "Saturn": "Taurus", "North Node": "Taurus",
            "Mars": "Scorpio", "South Node": "Pisces"
        });
        assert_eq!(
            chara_period_years("Scorpio", &mars_in, &Value::Null, "classic", None, "none", true, "standard").unwrap(),
            count("Scorpio", "Pisces", true)
        );

        // 3. test_ninth_foot_antardashas_and_lords_follow_the_same_rule
        let ps2 = json!({
            "Sun": "Leo", "Moon": "Cancer", "Mercury": "Virgo", "Venus": "Libra",
            "Mars": "Aries", "Jupiter": "Pisces", "Saturn": "Capricorn",
            "North Node": "Taurus", "South Node": "Scorpio"
        });
        let r = chara_dasha("Aries", &ps2, &Value::Null, "classic", true, "ninth_foot", "plus_minus_one", "dasa_sign_first", "standard").unwrap();
        let sc = r["mahadashas"]
            .as_array()
            .unwrap()
            .iter()
            .find(|m| m["rasi"] == "Scorpio")
            .unwrap();
        assert_eq!(sc["lord"], "Mars");
        assert_eq!(sc["years"], 5);
        let r_default = chara_dasha("Aries", &ps2, &Value::Null, "classic", true, "lagna_parity_sign", "plus_minus_one", "dasa_sign_first", "standard").unwrap();
        let sc_default = r_default["mahadashas"]
            .as_array()
            .unwrap()
            .iter()
            .find(|m| m["rasi"] == "Scorpio")
            .unwrap();
        assert_eq!(sc_default["lord"], "Mars");

        // 4. test_dual_lord_stronger_follows_the_strength_order_switch
        let ps3 = json!({
            "Sun": "Taurus", "Moon": "Taurus", "Venus": "Taurus", "South Node": "Taurus",
            "Mars": "Leo", "Mercury": "Gemini", "Jupiter": "Libra", "Saturn": "Capricorn",
            "North Node": "Virgo"
        });
        let lons3 = json!({
            "Sun": 35.0, "Moon": 40.0, "Venus": 45.0, "South Node": 50.0, "Mars": 149.5,
            "Mercury": 65.0, "Jupiter": 190.0, "Saturn": 280.0, "North Node": 170.0
        });
        let sc_lord = |dir: &str, variant: &str, order: &str| -> String {
            let res = chara_dasha("Aries", &ps3, &lons3, variant, false, dir, "plus_minus_one", "dasa_sign_first", order).unwrap();
            res["mahadashas"]
                .as_array()
                .unwrap()
                .iter()
                .find(|m| m["rasi"] == "Scorpio")
                .unwrap()["lord"]
                .as_str()
                .unwrap()
                .to_string()
        };
        assert_eq!(sc_lord("ninth_foot", "classic", "standard"), "South Node");
        assert_eq!(sc_lord("ninth_foot", "classic", "ak_first"), "Mars");
        assert_eq!(sc_lord("lagna_parity_sign", "stronger", "standard"), "South Node");
        assert_eq!(sc_lord("lagna_parity_sign", "stronger", "ak_first"), "Mars");
    }
}
