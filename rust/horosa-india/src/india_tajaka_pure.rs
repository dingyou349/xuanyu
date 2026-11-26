//! Original Tajaka pure rule layer. No foreign runtime or fixture calculation.
use crate::india_primitives as p;
use serde_json::{json, Map, Value};
use std::sync::OnceLock;
pub const SEVEN_PLANETS: [&str; 7] = [
    "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn",
];
const LORDS: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Saturn", "Jupiter",
];
fn tables() -> &'static Value {
    static T: OnceLock<Value> = OnceLock::new();
    T.get_or_init(|| serde_json::from_str(include_str!("india_tajaka_tables.json")).unwrap())
}
fn truth(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64() != Some(0.),
        Value::String(s) => !s.is_empty(),
        Value::Array(a) => !a.is_empty(),
        Value::Object(o) => !o.is_empty(),
    }
}
fn s(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
fn num(v: &Value) -> Result<f64, String> {
    p::source_number(v).map_err(|_| p::python_float_error(v))
}
fn integer(v: &Value) -> Result<i64, String> {
    if let Some(n) = v.as_f64() {
        if n.is_finite() {
            return Ok(n.trunc() as i64);
        }
    }
    if let Some(b) = v.as_bool() {
        return Ok(i64::from(b));
    }
    if let Some(t) = v.as_str() {
        return crate::india_varga::parse_python_int(t)
            .ok_or_else(|| format!("invalid literal for int() with base 10: '{t}'"));
    }
    Err(format!(
        "int() argument must be a string, a bytes-like object or a real number, not '{}'",
        if v.is_null() {
            "NoneType"
        } else if v.is_array() {
            "list"
        } else {
            "dict"
        }
    ))
}
fn n(p: &Value, k: &str) -> Result<f64, String> {
    num(&p[k])
}
fn default_number(v: &Value, default: f64) -> Result<f64, String> {
    if v.is_null() {
        Ok(default)
    } else {
        num(v)
    }
}
fn round(v: f64) -> f64 {
    p::round_decimal(v, 4)
}
fn sign(lon: f64) -> &'static str {
    p::sign_of_lon(lon)
}
pub fn sign_lord(sign: &str) -> Option<&'static str> {
    p::SIGNS.iter().position(|s| *s == sign).map(|i| LORDS[i])
}
fn aspect(a: &str, b: &str) -> Value {
    let d = p::house_distance(a, b);
    let info = match d {
        5 | 9 => Some(("trinal", "benefic_strong")),
        3 | 11 => Some(("sextile", "benefic_weak")),
        4 | 10 => Some(("square", "malefic_weak")),
        7 => Some(("opposition", "malefic_strong")),
        1 => Some(("conjunction", "malefic_strong")),
        2 | 12 => Some(("semisextile", "neutral")),
        _ => None,
    };
    info.map(|(a, n)| json!({"distance":d,"aspect":a,"nature":n}))
        .unwrap_or(Value::Null)
}
fn within(a: &str, al: f64, b: &str, bl: f64) -> bool {
    let d = (al.rem_euclid(30.) - bl.rem_euclid(30.)).abs();
    tables()["DEEPTAMSA"][a]
        .as_f64()
        .zip(tables()["DEEPTAMSA"][b].as_f64())
        .map(|(oa, ob)| d < ob && d < oa)
        .unwrap_or(false)
}
fn speed(planet: &str) -> i64 {
    match planet {
        "Saturn" => 0,
        "North Node" | "South Node" => 1,
        "Jupiter" => 2,
        "Mars" => 3,
        "Sun" => 4,
        "Venus" => 5,
        "Mercury" => 6,
        "Moon" => 7,
        _ => -1,
    }
}
fn faster<'a>(a: &'a str, b: &'a str) -> (&'a str, &'a str) {
    if speed(a) >= speed(b) {
        (a, b)
    } else {
        (b, a)
    }
}
fn applying(a: &str, al: f64, b: &str, bl: f64, ar: bool, br: bool) -> bool {
    let (f, slow) = faster(a, b);
    let fl=if f==a{al}else{bl};
    let sl=if slow==a{al}else{bl};
    let r=if f==a{ar}else{br};
    if r {
        fl.rem_euclid(30.) > sl.rem_euclid(30.)
    } else {
        fl.rem_euclid(30.) < sl.rem_euclid(30.)
    }
}
fn ith(a: &str, al: f64, b: &str, bl: f64, ar: bool, br: bool) -> Value {
    let info = aspect(sign(al), sign(bl));
    if info.is_null() {
        return Value::Null;
    }
    let w = within(a, al, b, bl);
    let app = applying(a, al, b, bl, ar, br);
    let (fast, slow) = faster(a, b);
    let diff = ((if fast==a{al}else{bl}).rem_euclid(30.) - (if slow==a{al}else{bl}).rem_euclid(30.)).abs();
    let typ = if w && app {
        Some(if diff < 1. { "poorna" } else { "vartamana" })
    } else if w && !app {
        Some("eesarpha")
    } else if !w && app && diff <= 1. {
        Some("bhavishya")
    } else {
        None
    };
    json!({"aspect":info["aspect"],"nature":info["nature"],"withinOrb":w,"applying":app,"type":typ,"advDiff":round(diff),"faster":fast,"slower":slow})
}
fn exalt_or_own(planet: &str, sg: &str) -> bool {
    sign_lord(sg) == Some(planet) || tables()["EXALTATION"][planet][0] == sg
}
fn relation(a: &str, b: &str) -> &'static str {
    if a == b {
        "self"
    } else {
        p::natural_relation(a, b)
    }
}
fn hadda(sg: &str, degree: f64, scheme: &str) -> Result<Option<String>, String> {
    if scheme == "equal6" {
        let odd = ["Mars", "Saturn", "Jupiter", "Mercury", "Venus"];
        let even = ["Venus", "Mercury", "Jupiter", "Saturn", "Mars"];
        let seq = if p::is_odd(sg) { odd } else { even };
        let mut idx = p::floor_div(degree, 6.).min(4.) as i64;
        if idx < 0 {
            idx += 5
        }
        return if (0..5).contains(&idx) {
            Ok(Some(seq[idx as usize].into()))
        } else {
            Err("tuple index out of range".into())
        };
    }
    let Some(rows) = tables()["HADDA_LORDS"][sg].as_array() else {
        return Ok(None);
    };
    Ok(rows
        .iter()
        .find(|r| degree < r[0].as_f64().unwrap())
        .or_else(|| rows.last())
        .map(|r| s(&r[1]).into()))
}
fn bala_relation(planet: &str, lord: &str, own: f64, friendly: f64, enemy: f64) -> f64 {
    if planet == lord {
        own
    } else {
        match relation(planet, lord) {
            "friend" => friendly,
            "enemy" => enemy,
            _ => (friendly + enemy) / 2.,
        }
    }
}
fn uchcha(planet: &str, lon: f64) -> f64 {
    let ex = &tables()["EXALTATION"][planet];
    if ex.is_null() {
        return 0.;
    }
    let exlon = p::index_of(s(&ex[0])) as f64 * 30. + ex[1].as_f64().unwrap();
    let deblon = (exlon + 180.).rem_euclid(360.);
    let mut diff = (p::norm(lon) - deblon).abs();
    if diff > 180. {
        diff = 360. - diff
    }
    20. * (diff / 180.)
}
fn pancha(
    planet: &str,
    sg: &str,
    lon: f64,
    d3: Option<&str>,
    d9: Option<&str>,
    scheme: &str,
) -> Result<Value, String> {
    let k = bala_relation(planet, sign_lord(sg).unwrap_or(""), 30., 15., 7.5);
    let u = uchcha(planet, lon);
    let h = bala_relation(
        planet,
        hadda(sg, lon.rem_euclid(30.), scheme)?
            .as_deref()
            .unwrap_or(""),
        15.,
        7.5,
        3.75,
    );
    let dre = d3
        .filter(|s| !s.is_empty())
        .map(|s| bala_relation(planet, sign_lord(s).unwrap_or(""), 10., 5., 2.5))
        .unwrap_or(0.);
    let nav = d9
        .filter(|s| !s.is_empty())
        .map(|s| bala_relation(planet, sign_lord(s).unwrap_or(""), 5., 2.5, 1.25))
        .unwrap_or(0.);
    Ok(
        json!({"kshetra":k,"uchcha":round(u),"hadda":h,"drekkana":dre,"navamsa":nav,"total":round((k+u+h+dre+nav)/4.)}),
    )
}
fn muntha(sg: &str, age: &Value) -> Result<Value, String> {
    let steps = integer(age)?.rem_euclid(12);
    let sg = p::offset_sign(sg, steps + 1);
    Ok(json!({"sign":sg,"lord":sign_lord(sg),"houseFromNatalLagna":steps+1}))
}
fn candidates(natal: &str, annual: &str, mun: &str, sun: &str, moon: &str, day: bool) -> Value {
    json!([{"rule":1,"planet":sign_lord(if day{sun}else{moon})},{"rule":2,"planet":sign_lord(natal)},{"rule":3,"planet":sign_lord(mun)},{"rule":4,"planet":sign_lord(annual)},{"rule":5,"planet":tables()["TRIRAASI_LORDS"][annual][if day{0}else{1}]}])
}
fn select(cands: &Value, annual: &str, signs: &Value, balas: &Value) -> Result<Value, String> {
    let rows = cands.as_array().ok_or("candidates must be a list")?;
    let mut order: Vec<String> = Vec::new();
    let mut counts: Map<String, Value> = Map::new();
    for c in rows {
        if let Some(pid) = c["planet"].as_str() {
            if !counts.contains_key(pid) {
                order.push(pid.into())
            }
            counts.insert(
                pid.into(),
                json!(counts.get(pid).and_then(Value::as_u64).unwrap_or(0) + 1),
            );
        }
    }
    if order.is_empty() {
        return Ok(Value::Null);
    }
    let pick = |pool: Vec<&String>, via: &str| -> Result<Value, String> {
        let mut ranked = pool
            .into_iter()
            .map(|p| {
                Ok((
                    p,
                    default_number(&balas[p], 0.)?,
                    counts[p].as_u64().unwrap(),
                ))
            })
            .collect::<Result<Vec<_>, String>>()?;
        ranked.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap().then(b.2.cmp(&a.2)));
        let (p, b, c) = ranked[0];
        Ok(json!({"planet":p,"via":via,"candidacyCount":c,"panchaBala":round(b)}))
    };
    let ben: Vec<_> = order
        .iter()
        .filter(|p| {
            !signs[*p].is_null()
                && s(&aspect(s(&signs[*p]), annual)["nature"]).starts_with("benefic")
        })
        .collect();
    if !ben.is_empty() {
        return pick(ben, "benefic_aspect");
    }
    let any: Vec<_> = order
        .iter()
        .filter(|p| !signs[*p].is_null() && !aspect(s(&signs[*p]), annual).is_null())
        .collect();
    if !any.is_empty() {
        return pick(any, "malefic_aspect");
    }
    let strong = order
        .iter()
        .filter_map(|p| match default_number(&balas[p], 0.) {
            Ok(v) if v > 10. => Some(Ok(p)),
            Ok(_) => None,
            Err(e) => Some(Err(e)),
        })
        .collect::<Result<Vec<_>, String>>()?;
    if !strong.is_empty() {
        return pick(strong, "strong_no_aspect");
    }
    if let Some(first) = rows.first().and_then(|c| c["planet"].as_str()) {
        Ok(
            json!({"planet":first,"via":"first_candidate_fallback","candidacyCount":counts[first],"panchaBala":round(default_number(&balas[first],0.)?)}),
        )
    } else {
        Ok(Value::Null)
    }
}
fn harsha(signs: &Value, lons: &Value, asc: &str, day: bool) -> Result<Value, String> {
    let mut out = Map::new();
    for pid in SEVEN_PLANETS {
        let Some(sg) = signs.get(pid) else { continue };
        let _ = default_number(&lons[pid], 0.)?.rem_euclid(30.);
        let h = p::house_distance(asc, s(sg));
        let masculine = ["Sun", "Mars", "Jupiter"].contains(&pid);
        let feminine = !masculine;
        let ss = [
            if tables()["_HARSHA_HOUSE"][pid].as_u64() == Some(h as u64) {
                5
            } else {
                0
            },
            if exalt_or_own(pid, s(sg)) { 5 } else { 0 },
            if if feminine {
                [1, 2, 3, 7, 8, 9].contains(&h)
            } else {
                [4, 5, 6, 10, 11, 12].contains(&h)
            } {
                5
            } else {
                0
            },
            if if day { masculine } else { feminine } {
                5
            } else {
                0
            },
        ];
        out.insert(
            pid.into(),
            json!({"total":ss.iter().sum::<i32>(),"sources":ss}),
        );
    }
    Ok(json!(out))
}
fn pairwise(signs: &Value, lons: &Value, retro: &Value, details: bool) -> Result<Value, String> {
    let planets: Vec<_> = SEVEN_PLANETS
        .into_iter()
        .filter(|p| signs.get(*p).is_some() && lons.get(*p).is_some())
        .collect();
    let mut rows = Vec::new();
    for (i, a) in planets.iter().enumerate() {
        for b in &planets[i + 1..] {
            let al = num(&lons[a])?;
            let bl = num(&lons[b])?;
            let mut row = if details {
                ith(a, al, b, bl, truth(&retro[a]), truth(&retro[b]))
            } else {
                aspect(s(&signs[a]), s(&signs[b]))
            };
            if row.is_null() {
                continue;
            }
            row["a"] = json!(a);
            row["b"] = json!(b);
            if !details {
                row["withinOrb"] = json!(within(a, al, b, bl))
            }
            rows.push(row)
        }
    }
    Ok(json!(rows))
}
fn higher(lons: &Value, retro: &Value) -> Result<Value, String> {
    let planets: Vec<_> = SEVEN_PLANETS
        .into_iter()
        .filter(|p| lons.get(*p).is_some())
        .collect();
    let detail = |a: &str, b: &str| -> Result<Value, String> {
        Ok(ith(
            a,
            num(&lons[a])?,
            b,
            num(&lons[b])?,
            truth(&retro[a]),
            truth(&retro[b]),
        ))
    };
    let isith = |a: &str, b: &str| -> Result<bool, String> {
        let d = detail(a, b)?;
        Ok(["vartamana", "poorna", "bhavishya"].contains(&s(&d["type"])))
    };
    let mut nakta = Vec::new();
    let mut yamaya = Vec::new();
    let mut kamboola = Vec::new();
    for (i, a) in planets.iter().enumerate() {
        for b in &planets[i + 1..] {
            let d = detail(a, b)?;
            if !d.is_null() && (truth(&d["withinOrb"]) || truth(&d["applying"])) {
                continue;
            }
            for c in &planets {
                if c == a || c == b {
                    continue;
                }
                if isith(c, a)? && isith(c, b)? {
                    if speed(c) > speed(a) && speed(c) > speed(b) {
                        nakta.push(json!({"a":a,"b":b,"via":c}))
                    } else if speed(c) < speed(a) && speed(c) < speed(b) {
                        yamaya.push(json!({"a":a,"b":b,"via":c}))
                    }
                }
            }
        }
    }
    if planets.contains(&"Moon") {
        for (i, a) in planets.iter().enumerate() {
            for b in &planets[i + 1..] {
                if *a == "Moon" || *b == "Moon" {
                    continue;
                }
                if isith(a, b)? && (isith("Moon", a)? || isith("Moon", b)?) {
                    kamboola.push(json!({"pair":[a,b],"moonWith":if isith("Moon",a)?{a}else{b}}))
                }
            }
        }
    }
    Ok(json!({"nakta":nakta,"yamaya":yamaya,"kamboola":kamboola}))
}
fn position(signs: &Value, asc: &str) -> Value {
    let hs: Vec<_> = SEVEN_PLANETS
        .iter()
        .filter_map(|p| {
            signs
                .get(*p)
                .filter(|v| !v.is_null())
                .map(|v| p::house_distance(asc, s(v)))
        })
        .collect();
    json!({"ishkavala":!hs.is_empty()&&hs.iter().all(|h|[1,4,7,10,2,5,8,11].contains(h)),"induvara":!hs.is_empty()&&hs.iter().all(|h|[3,6,9,12].contains(h))})
}
fn higher_for_pair(higher: &Value, a: &Value, b: &Value) -> Value {
    if !higher.is_object() || !truth(a) || !truth(b) || a == b { return json!([]); }
    let pair_matches=|first:&Value,second:&Value|(first==a && second==b)||(first==b && second==a);
    let mut out=Vec::new();
    for (kind,label) in [("nakta","传光 Nakta"),("yamaya","集光 Yamaya")] {
        for row in higher[kind].as_array().into_iter().flatten() {
            if row.is_object() && pair_matches(&row["a"],&row["b"]) {
                out.push(json!({"type":kind,"label":label,"a":row["a"],"b":row["b"],"via":row["via"]}));
            }
        }
    }
    for row in higher["kamboola"].as_array().into_iter().flatten() {
        if row.is_object() && row["pair"].as_array().is_some_and(|p|p.len()==2 && pair_matches(&p[0],&p[1])) {
            out.push(json!({"type":"kamboola","label":"月助 Kamboola","a":row["pair"][0],"b":row["pair"][1],"via":"Moon","moonWith":row["moonWith"]}));
        }
    }
    json!(out)
}
fn arc(b: f64, a: f64, c: f64) -> bool {
    (c - b).rem_euclid(360.) <= (a - b).rem_euclid(360.)
}
fn saham(
    a: Option<f64>,
    b: Option<f64>,
    c: Option<f64>,
    day: bool,
    invariant: bool,
) -> Option<f64> {
    let (a, b, c) = (a?, b?, c?);
    let (hi, lo) = if day || invariant { (a, b) } else { (b, a) };
    let mut v = (hi - lo + c).rem_euclid(360.);
    if !arc(lo, hi, c) {
        v = (v + 30.).rem_euclid(360.)
    }
    Some(v)
}
fn resolve(term: &Value, ctx: &Value) -> Result<Option<f64>, String> {
    let lons = &ctx["planet_lons"];
    let byplanet = |pid: &str| lons.get(pid).map(|v| num(v).map(p::norm)).transpose();
    if term == "lagna" {
        return Ok(Some(p::norm(num(&ctx["lagna_lon"])?)));
    }
    if term == "lagnaLord" {
        return sign_lord(s(&ctx["lagna_sign"]))
            .map(byplanet)
            .transpose()
            .map(Option::flatten);
    }
    if let Some(t) = term.as_array() {
        return match s(&t[0]) {
            "saham" => Ok(ctx["saham_lons"][s(&t[1])].as_f64()),
            "houseCusp" => Ok(Some(p::norm(
                num(&ctx["lagna_lon"])? + (num(&t[1])? - 1.) * 30.,
            ))),
            "houseLord" => {
                let sg = p::offset_sign(s(&ctx["lagna_sign"]), integer(&t[1])?);
                sign_lord(sg).map(byplanet).transpose().map(Option::flatten)
            }
            "fixedSignDeg" => Ok(Some(p::norm(
                p::index_of(s(&t[1])) as f64 * 30. + num(&t[2])?,
            ))),
            "signLord" => {
                let ref_lon = byplanet(s(&t[1]))?;
                ref_lon
                    .and_then(|lon| sign_lord(sign(lon)))
                    .map(byplanet)
                    .transpose()
                    .map(Option::flatten)
            }
            _ => Ok(None),
        };
    }
    byplanet(s(term))
}
fn sahams(lons: &Value, asc: f64, ascsign: &str, day: bool) -> Result<Value, String> {
    let mut normalized = Map::new();
    for (k, v) in lons.as_object().ok_or("planet_lons must be an object")? {
        normalized.insert(k.clone(), json!(p::norm(num(v)?)));
    }
    let mut ctx = json!({"planet_lons":normalized,"lagna_lon":p::norm(asc),"lagna_sign":ascsign,"saham_lons":{}});
    let mut out = Map::new();
    for def in tables()["SAHAM_DEFS"].as_array().unwrap() {
        let key = s(&def[0]);
        let (mut a, mut b, mut c) = (def[2].clone(), def[3].clone(), def[4].clone());
        if key == "samartha" && sign_lord(ascsign) == Some("Mars") {
            a = json!("Jupiter");
            b = json!("Mars")
        }
        if key == "karyasiddhi" && !day {
            a = json!("Saturn");
            b = json!("Moon");
            c = json!(["signLord", "Moon"])
        }
        let lon = saham(
            resolve(&a, &ctx)?,
            resolve(&b, &ctx)?,
            resolve(&c, &ctx)?,
            day,
            truth(&def[5]),
        );
        ctx["saham_lons"][key] = json!(lon);
        let mut row = json!({"label":def[1],"lon":lon});
        if let Some(lon) = lon {
            row["sign"] = json!(sign(lon));
            row["signLon"] = json!(round(lon.rem_euclid(30.)))
        }
        out.insert(key.into(), row);
    }
    Ok(json!(out))
}
fn patyayini(lons: &Value, asc: f64, year: f64, cusp: bool) -> Result<Value, String> {
    let mut rows = vec![("lagna", if cusp { 0. } else { asc.rem_euclid(30.) })];
    for p in SEVEN_PLANETS {
        if let Some(lon) = lons.get(p) {
            rows.push((p, num(lon)?.rem_euclid(30.)))
        }
    }
    rows.sort_by(|a, b| a.1.partial_cmp(&b.1).unwrap());
    let total = rows.last().unwrap().1;
    let mut prev = None;
    let mut out = Vec::new();
    for (pid, kris) in rows {
        let pat = prev.map(|p| kris - p).unwrap_or(kris);
        prev = Some(kris);
        let days = if total != 0. { year * pat / total } else { 0. };
        out.push(json!({"ref":pid,"krisamsa":round(kris),"patyamsa":round(pat),"days":round(days)}))
    }
    Ok(
        json!({"totalDays":round(out.iter().map(|v|v["days"].as_f64().unwrap()).sum()),"order":out,"sumPatyamsa":round(total)}),
    )
}
fn mudda_first(key: &str, age: &Value) -> Result<Option<&'static str>, String> {
    let keys = [
        "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury", "Ketu", "Venus",
    ];
    let Some(i) = keys.iter().position(|k| *k == key) else {
        return Ok(None);
    };
    let idx = (i as i64 + 1 + integer(age)?).rem_euclid(9);
    Ok(Some(keys[if idx == 0 { 8 } else { idx as usize - 1 }]))
}
fn mudda(key: &str, age: &Value, remaining: &Value, year: f64) -> Result<Value, String> {
    let Some(first) = mudda_first(key, age)? else {
        return Ok(json!({"available":false,"reason":"unknown_natal_lord"}));
    };
    let rows = tables()["MUDDA_SEQUENCE"].as_array().unwrap();
    let idx = rows.iter().position(|r| r["key"] == first).unwrap();
    let scale = year / 360.;
    let mut out = Vec::new();
    let mut total = 0.;
    for r in rows {
        total += r["days"].as_f64().unwrap()
            * if (scale - 1.).abs() > 1e-12 {
                scale
            } else {
                1.
            };
    }
    for i in 0..rows.len() {
        let r = &rows[(idx + i) % rows.len()];
        let days = r["days"].as_f64().unwrap()
            * if (scale - 1.).abs() > 1e-12 {
                scale
            } else {
                1.
            };
        let mut row = json!({"key":r["key"],"days":days});
        if i == 0 {
            row["balance"] = json!(round(days * num(remaining)?))
        }
        out.push(row)
    }
    Ok(json!({"available":true,"firstLord":first,"totalDays":total,"sequence":out}))
}
fn annual_yogini(lon: &Value, year: f64) -> Value {
    let Ok(lon) = num(lon).map(p::norm) else {
        return json!({"available":false,"reason":"moon_lon_invalid"});
    };
    let span = 360. / 27.;
    let idx = p::segment_index(lon, span, 27) + 1;
    let frac = ((lon - (idx - 1) as f64 * span) / span).max(0.0);
    let start = ((idx + 3).rem_euclid(8) - 1).rem_euclid(8) as usize;
    let rows = tables()["_ANNUAL_YOGINI_SEQ"].as_array().unwrap();
    let mut seq = Vec::new();
    for k in 0..8 {
        let r = &rows[(start + k) % 8];
        let days = r[2].as_f64().unwrap() * (year / 36.);
        let mut row = json!({"yogini":r[0],"lordKey":r[1],"lordCN":tables()["_YOGINI_CN"][s(&r[1])],"units":r[2],"days":round(days)});
        if k == 0 {
            row["balance"] = json!(round(days * (1. - frac)))
        }
        seq.push(row)
    }
    json!({"available":true,"startYogini":seq[0]["yogini"],"moonNakIndex":idx,"totalDays":round(seq.iter().map(|v|v["days"].as_f64().unwrap()).sum()),"sequence":seq,"yearBasisDays":year})
}
fn tripataki(positions: &Value) -> Result<Value, String> {
    if !truth(&positions["Moon"]) {
        return Ok(json!({"available":false,"reason":"missing_moon"}));
    }
    let base = crate::india_dasha::nakshatra_from_lon(p::norm(num(&positions["Moon"]["lon"])?))?;
    let idx = base["index"].as_i64().unwrap();
    let mut rows = Vec::new();
    for (pid, v) in positions
        .as_object()
        .ok_or("annual_positions must be an object")?
    {
        let nak = crate::india_dasha::nakshatra_from_lon(p::norm(num(&v["lon"])?))?;
        let d = (nak["index"].as_i64().unwrap() - idx).rem_euclid(27) + 1;
        let tara = &tables()["TARA_NAMES"][((d - 1) % 9) as usize];
        let good = tables()["TARA_GOOD"].as_array().unwrap().contains(tara);
        rows.push(json!({"planet":pid,"transitNak":nak["name"],"transitNakIndex":nak["index"],"distance":d,"flag":if d<=9{1}else if d<=18{2}else{3},"tara":tara,"taraLabel":tables()["TARA_CN"][s(tara)],"good":good,"verdict":if good{"吉"}else if tara=="Janma"{"平"}else{"凶"}}))
    }
    Ok(
        json!({"available":true,"baseNak":base["name"],"baseNakIndex":idx,"rows":rows,"note":"宿距三旗:1-9 内旗/10-18 中旗/19-27 外旗;吉凶按 27 宿通用 Tārā 九循环。原典规则随书 → 本卡为可计算版并标注。"}),
    )
}
fn build(q: &Value) -> Result<Value, String> {
    let positions = &q["annual_positions"];
    let dv = crate::india_dasha::normalize_dasha_variants(&q["variants"]);
    let mut signs = Map::new();
    let mut lons = Map::new();
    for (pid, v) in positions
        .as_object()
        .ok_or("annual_positions must be an object")?
    {
        if v.get("sign").is_none() {
            return Err("'sign'".into());
        }
        signs.insert(pid.clone(), v["sign"].clone());
        lons.insert(pid.clone(), json!(p::norm(num(&v["lon"])?)));
    }
    let signs = json!(signs);
    let lons = json!(lons);
    let asclon = n(q, "annual_lagna_lon")?;
    let asc = sign(asclon);
    let day = truth(&q["day_birth"]);
    let mut mun = muntha(s(&q["natal_lagna_sign"]), &q["age_completed"])?;
    mun["houseInAnnual"] = json!(p::house_distance(asc, s(&mun["sign"])));
    let mut pan = Map::new();
    let mut balas = Map::new();
    for pid in SEVEN_PLANETS {
        if signs.get(pid).is_some() {
            let val = pancha(
                pid,
                s(&signs[pid]),
                num(&lons[pid])?,
                q["d3_signs"][pid].as_str(),
                q["d9_signs"][pid].as_str(),
                s(&dv["haddaScheme"]),
            )?;
            balas.insert(pid.into(), val["total"].clone());
            pan.insert(pid.into(), val);
        }
    }
    let cands = candidates(
        s(&q["natal_lagna_sign"]),
        asc,
        s(&mun["sign"]),
        s(&signs["Sun"]),
        s(&signs["Moon"]),
        day,
    );
    let year = match s(&dv["patyayiniYearConstant"]) {
        "d365" => 365.,
        "sidereal365_2563" => 365.2563,
        "savana360" => 360.,
        _ => 365.2425,
    };
    let nakyear = if dv["annualNakYearBasis"] == "julian365_25" {
        365.25
    } else {
        360.
    };
    let mut allpos = positions.clone();
    if let Some(nodes) = q["node_positions"].as_object() {
        for (k, v) in nodes {
            allpos[k] = v.clone();
        }
    }
    let mut dasas = json!({"patyayini":patyayini(&lons,asclon,year,dv["patyayiniLagnaPoint"]=="cusp")?,"annualYogini":annual_yogini(&positions["Moon"]["lon"],nakyear),"varshaNarayanaLagna":mun["sign"]});
    if !q["natal_first_vimshottari_key"].is_null() && !q["natal_moon_remaining_ratio"].is_null() {
        dasas["mudda"] = mudda(
            s(&q["natal_first_vimshottari_key"]),
            &q["age_completed"],
            &q["natal_moon_remaining_ratio"],
            nakyear,
        )?;
    }
    Ok(
        json!({"available":true,"ageCompleted":integer(&q["age_completed"])? ,"dayBirth":day,"annualLagnaSign":asc,"muntha":mun,"yearLordCandidates":cands,"yearLord":select(&cands,asc,&signs,&json!(balas))?,"harshaBala":harsha(&signs,&lons,asc,day)?,"panchaVargeeyaBala":pan,"aspects":pairwise(&signs,&lons,&Value::Null,false)?,"yogas":{"position":position(&signs,asc),"pairwise":pairwise(&signs,&lons,&q["retro"],true)?,"higher":higher(&lons,&q["retro"] )?,"catalog":tables()["TAJAKA_YOGA_CATALOG"].as_array().unwrap().iter().map(|r|json!({"key":r[0],"label":r[1],"note":r[2]})).collect::<Vec<_>>()},"sahams":sahams(&lons,asclon,asc,day)?,"tripatakiNak":tripataki(&allpos)?,"dasas":dasas}),
    )
}
pub fn compute_india_tajaka_pure(method: &str, q: &Value) -> Result<Value, String> {
    Ok(match method {
        "_lon" => json!(p::norm(n(q, "x")?)),
        "_signlon" => json!(n(q, "lon")?.rem_euclid(30.)),
        "_sign_of_lon" => json!(sign(n(q, "lon")?)),
        "sign_lord" => json!(sign_lord(s(&q["sign"]))),
        "muntha" => muntha(s(&q["natal_lagna_sign"]), &q["age_completed"])?,
        "varsha_narayana_lagna" => {
            muntha(s(&q["natal_lagna_sign"]), &q["age_completed"])?["sign"].clone()
        }
        "muntha_house_in_annual" => json!(p::house_distance(
            s(&q["annual_lagna_sign"]),
            s(&q["muntha_sign"])
        )),
        "tajaka_aspect_type" => aspect(s(&q["from_sign"]), s(&q["to_sign"])),
        "_aspect_arc_overlap" => json!([
            n(q, "a_lon")?.rem_euclid(30.),
            n(q, "b_lon")?.rem_euclid(30.)
        ]),
        "within_deeptamsa" => json!(within(
            s(&q["a_planet"]),
            n(q, "a_lon")?,
            s(&q["b_planet"]),
            n(q, "b_lon")?
        )),
        "planet_aspects" => pairwise(&q["planet_signs"], &q["planet_lons"], &Value::Null, false)?,
        "_is_exalted_or_own" => json!(exalt_or_own(s(&q["planet"]), s(&q["sign"]))),
        "harsha_bala" => harsha(
            &q["planet_signs"],
            &q["planet_lons"],
            s(&q["annual_lagna_sign"]),
            truth(&q["day_birth"]),
        )?,
        "hadda_lord" => json!(hadda(
            s(&q["sign"]),
            n(q, "signlon")?,
            q["scheme"].as_str().unwrap_or("egyptian")
        )?),
        "_relation_simple" => json!(relation(s(&q["viewer"]), s(&q["target"]))),
        "_kshetra_bala" => json!(bala_relation(
            s(&q["planet"]),
            sign_lord(s(&q["sign"])).unwrap_or(""),
            30.,
            15.,
            7.5
        )),
        "_uchcha_bala" => json!(uchcha(s(&q["planet"]), n(q, "lon")?)),
        "_hadda_bala" => json!(bala_relation(
            s(&q["planet"]),
            hadda(
                s(&q["sign"]),
                n(q, "signlon")?,
                q["scheme"].as_str().unwrap_or("egyptian")
            )?
            .as_deref()
            .unwrap_or(""),
            15.,
            7.5,
            3.75
        )),
        "_drekkana_bala" => json!(bala_relation(
            s(&q["planet"]),
            sign_lord(s(&q["d3_sign"])).unwrap_or(""),
            10.,
            5.,
            2.5
        )),
        "_navamsa_bala" => json!(bala_relation(
            s(&q["planet"]),
            sign_lord(s(&q["d9_sign"])).unwrap_or(""),
            5.,
            2.5,
            1.25
        )),
        "pancha_vargeeya_bala" => pancha(
            s(&q["planet"]),
            s(&q["sign"]),
            n(q, "lon")?,
            q["d3_sign"].as_str(),
            q["d9_sign"].as_str(),
            q["hadda_scheme"].as_str().unwrap_or("egyptian"),
        )?,
        "triraasi_lord" => tables()["TRIRAASI_LORDS"][s(&q["lagna_sign"])]
            [if truth(&q["day_birth"]) { 0 } else { 1 }]
        .clone(),
        "year_lord_candidates" => candidates(
            s(&q["natal_lagna_sign"]),
            s(&q["annual_lagna_sign"]),
            s(&q["muntha_sign"]),
            s(&q["sun_sign"]),
            s(&q["moon_sign"]),
            truth(&q["day_birth"]),
        ),
        "select_year_lord" => select(
            &q["candidates"],
            s(&q["annual_lagna_sign"]),
            &q["planet_signs"],
            &q["pancha_bala_by_planet"],
        )?,
        "_resolve_term" => json!(resolve(&q["term"], &q["ctx"])?),
        "_arc_contains" => json!(arc(n(q, "b_lon")?, n(q, "a_lon")?, n(q, "c_lon")?)),
        "compute_saham" => json!(saham(
            q["a"].as_f64(),
            q["b"].as_f64(),
            q["c"].as_f64(),
            truth(&q["day_birth"]),
            truth(&q["day_night_invariant"])
        )),
        "all_sahams" => sahams(
            &q["planet_lons"],
            n(q, "lagna_lon")?,
            s(&q["lagna_sign"]),
            truth(&q["day_birth"]),
        )?,
        "speed_rank" => json!(speed(s(&q["planet"]))),
        "faster_of" => {
            let (a, b) = faster(s(&q["a"]), s(&q["b"]));
            json!([a, b])
        }
        "is_applying_ithasala" => json!(applying(
            s(&q["a_planet"]),
            n(q, "a_lon")?,
            s(&q["b_planet"]),
            n(q, "b_lon")?,
            truth(&q["a_retro"]),
            truth(&q["b_retro"])
        )),
        "ithasala_detail" => ith(
            s(&q["a_planet"]),
            n(q, "a_lon")?,
            s(&q["b_planet"]),
            n(q, "b_lon")?,
            truth(&q["a_retro"]),
            truth(&q["b_retro"]),
        ),
        "detect_position_yogas" => position(&q["planet_signs"], s(&q["annual_lagna_sign"])),
        "detect_pairwise_yogas" => {
            pairwise(&q["planet_signs"], &q["planet_lons"], &q["retro"], true)?
        }
        "detect_higher_yogas" => higher(&q["planet_lons"], &q["retro"])?,
        "higher_yogas_for_pair" => higher_for_pair(&q["higher"], &q["lord_a"], &q["lord_b"]),
        "patyayini_dasa" => patyayini(
            &q["planet_lons"],
            n(q, "lagna_lon")?,
            default_number(&q["year_days"], 365.2425)?,
            q["lagna_point"] == "cusp",
        )?,
        "mudda_first_lord" => json!(mudda_first(
            s(&q["natal_first_vimshottari_key"]),
            &q["years_completed"]
        )?),
        "mudda_dasa" => mudda(
            s(&q["natal_first_vimshottari_key"]),
            &q["years_completed"],
            &q["natal_moon_remaining_ratio"],
            default_number(&q["year_basis_days"], 360.)?,
        )?,
        "tripataki_nakshatra" => tripataki(&q["annual_positions"])?,
        "annual_yogini_dasa" => annual_yogini(
            &q["annual_moon_lon"],
            default_number(&q["year_basis_days"], 360.)?,
        ),
        "build_tajaka" => build(q)?,
        "_hl" => q["pairs"].clone(),
        _ => return Err(format!("Unknown Tajaka pure method: {method}")),
    })
}
pub fn tithi_pravesh_moment<F: Fn(f64) -> Option<f64>>(
    elong_fn: F,
    natal_elongation: Option<f64>,
    anchor_jd: Option<f64>,
    _mode: &str,
    search_half_days: f64,
) -> (Option<f64>, Option<f64>) {
    let (Some(target), Some(anchor)) = (natal_elongation, anchor_jd) else {
        return (None, None);
    };
    let target = p::norm(target);
    let f = |jd: f64| elong_fn(jd).map(|e| (e - target + 180.).rem_euclid(360.) - 180.);
    let (lo, hi) = (anchor - search_half_days, anchor + search_half_days);
    let n = 64usize.max(((hi - lo) * 8.).trunc().max(0.) as usize);
    let (mut prev_jd, mut prev_v): (Option<f64>, Option<f64>) = (None, None);
    let mut roots = Vec::new();
    for i in 0..=n {
        let jd = lo + (hi - lo) * i as f64 / n as f64;
        let Some(v) = f(jd) else {
            prev_jd = None;
            prev_v = None;
            continue;
        };
        if let (Some(pjd), Some(pv)) = (prev_jd, prev_v) {
            if (pv < 0.) != (v < 0.) && (v - pv).abs() < 180. {
                let (mut a, mut b, mut fa) = (pjd, jd, pv);
                for _ in 0..60 {
                    let m = (a + b) / 2.;
                    let Some(fm) = f(m) else { break };
                    if fm.abs() < 1e-7 {
                        a = m;
                        b = m;
                        break;
                    }
                    if (fa < 0.) != (fm < 0.) {
                        b = m
                    } else {
                        a = m;
                        fa = fm
                    }
                }
                let root = (a + b) / 2.;
                if let Some(v) = f(root) {
                    roots.push((root, v.abs()))
                }
            }
        }
        prev_jd = Some(jd);
        prev_v = Some(v)
    }
    roots
        .into_iter()
        .min_by(|a, b| {
            (a.0 - anchor)
                .abs()
                .partial_cmp(&(b.0 - anchor).abs())
                .unwrap()
        })
        .map(|(j, e)| (Some(j), Some(e)))
        .unwrap_or((None, None))
}

#[cfg(test)]
#[path = "india_prashna_test_support.rs"]
mod test_support;
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::sync::OnceLock;
    fn data() -> &'static Value {
        static DATA: OnceLock<Value> = OnceLock::new();
        DATA.get_or_init(|| test_support::oracle("india-tajaka-pure-oracle.json"))
    }
    #[test]
    fn owned_complete_tajaka_original_pure_functions() {
        for c in data()["pureCases"].as_array().unwrap() {
            let method = c["method"].as_str().unwrap();
            let p = &c["params"];
            let actual = if method == "tithi_pravesh_moment" {
                Ok(json!(tithi_pravesh_moment(
                    |jd| test_support::callback(&p["callback"], jd),
                    p["natal_elongation"].as_f64(),
                    p["anchor_jd"].as_f64(),
                    p["mode"].as_str().unwrap_or("nearest_birthday"),
                    p["search_half_days"].as_f64().unwrap_or(20.)
                )))
            } else {
                compute_india_tajaka_pure(method, p)
            };
            if let Some(error) = c.get("error") {
                assert_eq!(actual.unwrap_err(), error.as_str().unwrap(), "{}", c["id"]);
            } else {
                test_support::exact(&actual.unwrap(), &c["expected"], c["id"].as_str().unwrap());
            }
        }
    }
}
