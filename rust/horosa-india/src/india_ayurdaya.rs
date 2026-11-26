//! Original D1 longevity contribution and interpretation pipelines.
use crate::{
    india_basics as b, india_dasha, india_primitives as p, india_rasi_dasha, india_virtual_points,
};
use serde_json::{json, Map, Value};
use std::sync::OnceLock;
#[path = "india_source_value.rs"]
#[allow(dead_code)]
mod source;
const PLANETS: [&str; 7] = [
    "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn",
];
const CN: [&str; 7] = ["日", "月", "火", "水", "木", "金", "土"];
const LORDS: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Saturn", "Jupiter",
];
fn tables() -> &'static Value {
    static T: OnceLock<Value> = OnceLock::new();
    T.get_or_init(|| serde_json::from_str(include_str!("india_ayurdaya_tables.json")).unwrap())
}
fn obj<'a>(d: &'a Value, id: &str) -> Option<&'a Value> {
    d.get("chart").unwrap_or(d)["objects"]
        .as_array()?
        .iter()
        .find(|v| v["id"] == id)
}
fn number(v: &Value) -> Result<f64, String> {
    source::float(v)
}
fn lon(o: &Value) -> Result<f64, String> {
    number(source::attr(o, "lon")?)
}
fn sign(o: &Value) -> &str {
    o["sign"].as_str().unwrap_or("")
}
fn raw_sign(o: &Value) -> Result<&Value, String> {
    source::attr(o, "sign")
}
fn own(pid: &str, o: &Value) -> Result<bool, String> {
    Ok(raw_sign(o)?
        .as_str()
        .map(|s| p::own_signs(pid).contains(&s))
        .unwrap_or(false))
}
fn varg(o: &Value) -> Result<bool, String> {
    let v = lon(o)?;
    source::int_float(p::norm(v) / 30.)?;
    Ok(p::is_vargottama(v, 9))
}
fn type_name(v: &Value) -> &'static str {
    match v {
        Value::Null => "NoneType",
        Value::Bool(_) => "bool",
        Value::Number(n) if n.to_string().contains(['.', 'e', 'E']) => "float",
        Value::Number(_) => "int",
        Value::String(_) => "str",
        Value::Array(_) => "list",
        Value::Object(_) => "dict",
    }
}
fn subscript<'a>(v: &'a Value, key: &str) -> Result<&'a Value, String> {
    match v {
        Value::Object(o) => o.get(key).ok_or_else(|| format!("'{key}'")),
        Value::String(_) => Err("string indices must be integers, not 'str'".into()),
        Value::Array(_) => Err("list indices must be integers or slices, not str".into()),
        _ => Err(format!("'{}' object is not subscriptable", type_name(v))),
    }
}
fn contains(v: &Value, key: &str) -> Result<bool, String> {
    match v {
        Value::Object(o) => Ok(o.contains_key(key)),
        Value::String(s) => Ok(s.contains(key)),
        Value::Array(a) => Ok(a.contains(&json!(key))),
        _ => Err(format!(
            "argument of type '{}' is not iterable",
            type_name(v)
        )),
    }
}
fn arithmetic_number(v: &Value, op: &str) -> Result<f64, String> {
    if v.is_number() || v.is_boolean() {
        return number(v);
    }
    Err(match (op, v) {
        ("*", Value::String(_) | Value::Array(_)) => {
            "can't multiply sequence by non-int of type 'float'".into()
        }
        ("+", Value::String(_)) => "can only concatenate str (not \"float\") to str".into(),
        ("+", Value::Array(_)) => "can only concatenate list (not \"float\") to list".into(),
        _ => format!(
            "unsupported operand type(s) for {op}: '{}' and 'float'",
            type_name(v)
        ),
    })
}
fn house(a: &Value, s: &Value) -> Result<usize, String> {
    source::hashable(s)?;
    source::hashable(a)?;
    Ok(p::house_distance(
        a.as_str().unwrap_or(""),
        s.as_str().unwrap_or(""),
    ))
}
fn dignity(pid: &str, o: &Value) -> Result<&'static str, String> {
    source::attr(o, "sign")?;
    let degree = number(source::attr(o, "signlon")?)?;
    Ok(b::dignity(pid, sign(o), degree))
}
fn r(v: f64, n: usize) -> f64 {
    p::round_decimal(v, n)
}
fn fail(e: String) -> Value {
    json!({"available":false,"reason":e})
}
fn base(pid: &str, o: &Value, full: &Value) -> Result<(f64, f64, f64), String> {
    let full = subscript(full, pid)?;
    let ex = tables()["exaltLongitudes"][pid].as_f64().unwrap();
    let a = (lon(o)? - (ex + 180.0).rem_euclid(360.0)).rem_euclid(360.0);
    let f = 0.5 + 0.5 * (180.0 - (a - 180.0).abs()) / 180.0;
    Ok((arithmetic_number(full, "*")? * f, a, f))
}
/// The original pure Harana pipeline. All option defaults are retained.
pub fn ayurdaya_harana(d1: &Value, kwargs: &Value) -> Value {
    harana(d1, kwargs).unwrap_or_else(fail)
}
fn harana(d1: &Value, k: &Value) -> Result<Value, String> {
    let Some(asc) = obj(d1, "Asc") else {
        return Ok(fail("missing_lagna".into()));
    };
    let full = k
        .get("full_table")
        .filter(|v| !v.is_null())
        .unwrap_or(&tables()["fullYears"]);
    let base_map = k.get("base_map").filter(|v| !v.is_null());
    let sun = obj(d1, "Sun").map(lon).transpose()?;
    let moon = if sun.is_some() {
        obj(d1, "Moon").map(lon).transpose()?
    } else {
        None
    };
    let waning = moon
        .zip(sun)
        .map(|(m, s)| (m - s).rem_euclid(360.0) > 180.0)
        .unwrap_or(false);
    let mut mal_signs = Vec::new();
    for pid in ["Sun", "Mars", "Saturn"] {
        if let Some(o) = obj(d1, pid) {
            let s = raw_sign(o)?;
            source::hashable(s)?;
            mal_signs.push(s)
        }
    }
    let mal = |pid: &str, s: &Value| {
        ["Sun", "Mars", "Saturn"].contains(&pid)
            || (pid == "Moon" && waning)
            || (pid == "Mercury" && mal_signs.contains(&s))
    };
    let mut rows = Vec::new();
    let (mut reduced_sum, mut base_sum) = (0.0, 0.0);
    let mut kr: Option<&str> = None;
    for (i, pid) in PLANETS.iter().enumerate() {
        let Some(o) = obj(d1, pid) else {
            continue;
        };
        let by = if let Some(map) = base_map {
            if !contains(map, pid)? {
                continue;
            }
            number(subscript(map, pid)?)?
        } else {
            base(pid, o, full)?.0
        };
        base_sum += by;
        let retro = o["movedir"] == "Retrograde";
        let rawsign = raw_sign(o)?;
        source::hashable(rawsign)?;
        let lord = p::SIGNS
            .iter()
            .position(|s| *s == sign(o))
            .map(|i| LORDS[i]);
        let enemy = lord
            .map(|l| l != *pid && p::natural_relation(pid, l) == "enemy")
            .unwrap_or(false);
        let shatru = enemy
            && if k["satruksetra_exemption"] == "mars" {
                *pid != "Mars"
            } else {
                !retro
            };
        let combust = if let Some(sun) = sun {
            !["Venus", "Saturn"].contains(pid) && p::is_combust(pid, lon(o)?, sun, retro)
        } else {
            false
        };
        let mut dh: f64 = if combust {
            0.5
        } else if shatru {
            1.0 / 3.0
        } else {
            0.0
        };
        if source::truth(&k["neecha_half"]) && dignity(pid, o).ok() == Some("debilitation") {
            dh = dh.max(0.5);
        }
        let h = house(raw_sign(asc)?, rawsign)?;
        let mut chakra = match h {
            12 => 1.0,
            11 => 0.5,
            10 => 1.0 / 3.0,
            9 => 0.25,
            8 => 0.2,
            7 => 1.0 / 6.0,
            _ => 0.0,
        };
        if !mal(pid, rawsign) {
            chakra /= 2.0;
        }
        let reduced = by * (1.0 - dh) * (1.0 - chakra);
        reduced_sum += reduced;
        if h == 1 && mal(pid, rawsign) && kr.is_none() {
            kr = Some(pid);
        }
        rows.push(json!({"planet":pid,"planetCN":CN[i],"baseYears":r(by,3),"enemySign":enemy,"combust":combust,"dignityHarana":r(dh,3),"house":h,"chakrapata":r(chakra,4),"reducedYears":r(reduced,3)}));
    }
    let mut mitigated = false;
    if kr.is_some() {
        for pid in ["Jupiter", "Venus", "Mercury", "Moon"] {
            let Some(o) = obj(d1, pid) else {
                continue;
            };
            let rawsign = raw_sign(o)?;
            if pid == "Mercury" {
                source::hashable(rawsign)?;
            }
            if (pid == "Mercury" && mal_signs.contains(&rawsign)) || (pid == "Moon" && waning) {
                continue;
            }
            let h = house(raw_sign(asc)?, rawsign)?;
            if h == 7 || (pid == "Jupiter" && [5, 9].contains(&h)) {
                mitigated = true;
                break;
            }
        }
    }
    if k.get("apply_krurodaya")
        .map(|v| !source::truth(v))
        .unwrap_or(false)
    {
        kr = None;
    }
    let mit = if mitigated { 0.5 } else { 1.0 };
    let minutes = lon(asc)?.rem_euclid(30.0) * 60.0;
    let ka = if kr.is_some() {
        reduced_sum * minutes / 21600.0 * mit
    } else {
        0.0
    };
    let count = source::int_float(lon(asc)?.rem_euclid(360.0) / (30.0 / 9.0))? as f64 + 1.0;
    let kb = if kr.is_some() {
        reduced_sum * count / 108.0 * mit
    } else {
        0.0
    };
    let lagna = minutes / 200.0;
    let full_base = k
        .get("raw_total")
        .filter(|v| !v.is_null())
        .map(|v| arithmetic_number(v, "+"))
        .transpose()?
        .unwrap_or(base_sum);
    let mut result = tables()["_ayurdaya_harana"].clone();
    result["available"] = json!(true);
    result["method"] = k.get("method_label").cloned().unwrap_or(json!("Piṇḍāyu"));
    result["planets"] = json!(rows);
    result["baseSum"] = json!(r(base_sum, 3));
    result["sumReduced"] = json!(r(reduced_sum, 3));
    result["lagnaAyu"] = json!(r(lagna, 3));
    result["krurodaya"] = json!({"applies":kr.is_some(),"planetCN":kr.and_then(|pid|PLANETS.iter().position(|p|*p==pid).map(|i|CN[i])),"mitigated":mitigated,"formulaA":r(ka,3),"formulaB":r(kb,3)});
    for (i, savana) in [
        full_base + lagna,
        reduced_sum - ka + lagna,
        reduced_sum - kb + lagna,
    ]
    .iter()
    .enumerate()
    {
        result["profiles"][i]["savanaYears"] = json!(r(*savana, 2));
        result["profiles"][i]["solarYears"] = json!(r(savana * 360.0 / 365.0, 2));
    }
    Ok(result)
}
fn amsa(pid: &str, o: &Value) -> Result<(f64, i64, i64, i64), String> {
    let by = (lon(o)?.rem_euclid(360.0) * 60.0 / 200.0).rem_euclid(12.0);
    let dig = dignity(pid, o)?;
    let exalt = ["exaltation", "deep_exaltation"].contains(&dig);
    let retro = o["movedir"] == "Retrograde";
    let varg = varg(o)?;
    let own = own(pid, o)?;
    let high = if exalt || retro {
        3
    } else if own || varg {
        2
    } else {
        1
    };
    let bphs = if exalt || own { 3 } else { 1 };
    let mul = if (exalt || retro) && (own || varg) {
        6
    } else {
        high
    };
    Ok((by, high, bphs, mul))
}
fn ayurdaya(d1: &Value, dv: &Value) -> Result<Value, String> {
    let mut out = tables()["ayurdaya"].clone();
    let mut contribs = Vec::new();
    let mut ams = Vec::new();
    let mut base_sum = 0.0;
    let mut totals = [0.0; 3];
    let mut natural = Vec::new();
    for (i, pid) in PLANETS.iter().enumerate() {
        natural.push(json!({"planet":pid,"planetCN":CN[i],"years":tables()["naturalYears"][pid]}));
        let Some(o) = obj(d1, pid) else {
            continue;
        };
        let (y, a, f) = base(pid, o, &tables()["fullYears"])?;
        base_sum += y;
        contribs.push(json!({"planet":pid,"planetCN":CN[i],"fullYears":tables()["fullYears"][pid],"exaltLon":tables()["exaltLongitudes"][pid],"lon":lon(o)?.rem_euclid(360.0),"arcFromDebil":a,"fraction":r(f,4),"years":r(y,3)}));
    }
    for (i, pid) in PLANETS.iter().enumerate() {
        let Some(o) = obj(d1, pid) else { continue };
        let (by, hi, bphs, mul) = amsa(pid, o)?;
        for (k, m) in [hi, bphs, mul].iter().enumerate() {
            totals[k] += by * (*m as f64);
        }
        ams.push(json!({"planet":pid,"planetCN":CN[i],"baseYears":r(by,3),"multiplier":hi,"multiplierBphs":bphs,"multiplierMul":mul,"years":r(by*hi as f64,3)}));
    }
    out["available"] = json!(true);
    out["pindayu"]["contributions"] = json!(contribs);
    out["pindayu"]["baseYears"] = json!(r(base_sum, 2));
    out["nisargayu"]["naturalYears"] = json!(natural);
    out["amsayu"]["contributions"] = json!(ams);
    out["amsayu"]["baseYears"] = json!(r(totals[0], 2));
    for (i, t) in totals.iter().enumerate() {
        out["amsayu"]["bharanaVariants"][i]["baseYears"] = json!(r(*t, 2));
    }
    let satru = dv["satruksetraExemption"].clone();
    out["harana"] = ayurdaya_harana(d1, &json!({"satruksetra_exemption":satru}));
    out["haranaNisarga"] = ayurdaya_harana(
        d1,
        &json!({"full_table":tables()["naturalYears"],"method_label":"Nisargāyu","raw_total":120.0,"satruksetra_exemption":satru}),
    );
    Ok(out)
}
fn final_of(h: &Value, none: bool, raw: f64, mode: &str) -> Value {
    if h["available"] != true {
        return Value::Null;
    }
    let sav = if none {
        raw + h["lagnaAyu"].as_f64().unwrap()
    } else {
        h["sumReduced"].as_f64().unwrap()
            - h["krurodaya"][if mode == "zodiac21600" {
                "formulaA"
            } else {
                "formulaB"
            }]
            .as_f64()
            .unwrap()
            + h["lagnaAyu"].as_f64().unwrap()
    };
    json!({"savanaYears":r(sav,2),"solarYears":r(sav*(360.0/365.0),2)})
}
fn final_result(display: &Value, d1: &Value, params: &Value, dv: &Value) -> Result<Value, String> {
    let Some(asc) = obj(d1, "Asc") else {
        return Ok(fail("missing_lagna".into()));
    };
    let asc_sign = raw_sign(asc)?;
    source::hashable(asc_sign)?;
    let li = p::SIGNS.iter().position(|s| Some(*s) == asc_sign.as_str());
    let mut scores = Map::new();
    let mut best = "lagna";
    let mut max = f64::NEG_INFINITY;
    for (k, pid) in [
        ("lagna", li.map(|i| LORDS[i])),
        ("sun", Some("Sun")),
        ("moon", Some("Moon")),
    ] {
        let score = if let Some((pid, o)) = pid.and_then(|pid| obj(d1, pid).map(|o| (pid, o))) {
            let rank = match dignity(pid, o).unwrap_or("neutral") {
                "deep_exaltation" | "exaltation" => 5,
                "moolatrikona" => 4,
                "own_sign" => 3,
                "debilitation" => 1,
                _ => 2,
            };
            rank as f64 * 100.0 + number(source::attr(o, "signlon")?)?
        } else {
            -1.0
        };
        if score > max {
            best = k;
            max = score;
        }
        scores.insert(k.into(), json!(r(score, 2)));
    }
    let auto = match best {
        "sun" => "pindayu",
        "moon" => "nisargayu",
        _ => "amsayu",
    };
    let over = dv["ayurdayaMethod"].as_str().unwrap();
    let selected = if over == "auto" { auto } else { over };
    let satru = dv["satruksetraExemption"].clone();
    let mode = dv["krurodayaDenominator"].as_str().unwrap();
    let hp = ayurdaya_harana(d1, &json!({"satruksetra_exemption":satru}));
    let hn = ayurdaya_harana(
        d1,
        &json!({"full_table":tables()["naturalYears"],"method_label":"Nisargāyu","raw_total":120.0,"satruksetra_exemption":satru}),
    );
    let mut bm = Map::new();
    for pid in PLANETS {
        let Some(o) = obj(d1, pid) else {
            continue;
        };
        // final wrapper catches dignity errors before choosing its multiplier.
        let by = (lon(o)?.rem_euclid(360.0) * 60.0 / 200.0).rem_euclid(12.0);
        let dig = dignity(pid, o).unwrap_or("neutral");
        let exalt = ["exaltation", "deep_exaltation"].contains(&dig);
        let retro = o["movedir"] == "Retrograde";
        let varg = varg(o)?;
        let own = own(pid, o)?;
        let high = if exalt || retro {
            3
        } else if own || varg {
            2
        } else {
            1
        };
        let mult = match dv["amsayuMultiplier"].as_str().unwrap() {
            "bphs_literal" => {
                if exalt || own {
                    3
                } else {
                    1
                }
            }
            "saravali_multiply" => {
                if (exalt || retro) && (own || varg) {
                    6
                } else {
                    high
                }
            }
            _ => high,
        };
        bm.insert(pid.into(), json!(by * mult as f64));
    }
    let ha = ayurdaya_harana(
        d1,
        &json!({"base_map":bm,"method_label":"Aṁśāyu","satruksetra_exemption":satru,"apply_krurodaya":false,"neecha_half":true}),
    );
    let finals = json!({"pindayu":final_of(&hp,false,0.0,mode),"nisargayu":final_of(&hn,dv["nisargayuHarana"]=="none",120.0,mode),"amsayu":final_of(&ha,false,0.0,mode)});
    let sel = finals[selected].clone();
    let y = sel["solarYears"].as_f64();
    let mid = if dv["ayuClassBoundaries"] == "bphs_32_64_120" {
        64
    } else {
        70
    };
    let class = y
        .map(|y| {
            let (key, label) = if y < 8.0 {
                ("balarishta", "婴夭险段(0-8)".into())
            } else if y < 20.0 {
                ("yogarishta", "少亡险段(8-20)".into())
            } else if y < 32.0 {
                ("alpa", "短寿 Alpa(≤32)".into())
            } else if y < (mid as f64) {
                ("madhya", format!("中寿 Madhya(32-{mid})"))
            } else if y <= 120.0 {
                ("purna", format!("长寿 Purna({mid}-120)"))
            } else {
                ("divya", "神寿 Divya(>120)".into())
            };
            json!({"key":key,"label":label})
        })
        .unwrap_or(Value::Null);
    let tri = b::ayur_tri_pair(display, d1);
    let votes = tri["votes"].clone();
    let tri_years = if let Some(v) = votes.as_object() {
        let mut found = None;
        for (k, ys) in [
            ("purna", [91, 108, 120]),
            ("madhya", [64, 72, 80]),
            ("alpa", [40, 36, 32]),
        ] {
            let n = v[k].as_u64().unwrap_or(0);
            if n > 0 {
                found = Some(ys[n as usize - 1]);
                break;
            }
        }
        json!(found)
    } else {
        Value::Null
    };
    let li = li.ok_or_else(|| source::repr(asc_sign))?;
    let second = p::SIGNS[(li + 1) % 12];
    let seventh = p::SIGNS[(li + 6) % 12];
    let mut lords = vec![LORDS[(li + 1) % 12], LORDS[(li + 6) % 12]];
    lords.sort();
    lords.dedup();
    let mut occupants = Vec::new();
    for pid in p::JYOTISH_PLANETS {
        if let Some(o) = obj(d1, pid) {
            raw_sign(o)?;
            if [second, seventh].contains(&sign(o)) {
                occupants.push(pid)
            }
        }
    }
    let mut marakas = lords.clone();
    marakas.extend(occupants.clone());
    marakas.sort();
    marakas.dedup();
    let trishula = (|| -> Result<Value, String> {
        let mut signs = Map::new();
        let mut lons = Map::new();
        for pid in p::JYOTISH_PLANETS {
            if let Some(o) = obj(d1, pid) {
                signs.insert(pid.into(), raw_sign(o)?.clone());
                lons.insert(pid.into(), source::attr(o, "lon")?.clone());
            }
        }
        let candidates = p::rudra_candidate_signs(sign(asc));
        india_rasi_dasha::stronger_sign(
            candidates[0].as_str().unwrap(),
            candidates[1].as_str().unwrap(),
            &json!(signs),
            &json!(lons),
            "standard",
        )
        .map(|s| json!({"rudraSign":s,"signs":p::trishoola(s)}))
    })()
    .unwrap_or(Value::Null);
    let laglon = lon(asc)?.rem_euclid(360.0);
    let g = source::int_float(p::floor_div(laglon, 10.0))? as usize;
    let d22 = (g + 21) % 36;
    let ds = p::SIGNS[d22 / 3];
    let dl = LORDS[(d22 / 3 + [0, 4, 8][d22 % 3]) % 12];
    let moon = obj(d1, "Moon");
    let navbase = moon.map(lon).transpose()?.unwrap_or(laglon);
    let n0 = p::segment_index(navbase.rem_euclid(360.0), 30.0 / 9.0, 108) as usize;
    let ns = (n0 + 63) % 108 % 12;
    let mut projection = Value::Null;
    // The original local-birth parser calls perchart.time.split(':'). A numeric
    // zero time is valid for the kernel but leaves this projection unavailable.
    if let Some(tgt) = y.filter(|_| params.get("time").map(|v| v.is_string()).unwrap_or(true)) {
        let calc = || -> Result<Value, String> {
            let virtuals =
                india_virtual_points::compute_india_virtual_points(display, params, Some(d1))?;
            let seed = india_virtual_points::resolve_dasha_seed(d1, params, &virtuals)?;
            let das = india_dasha::compute_nakshatra_dashas(
                d1["params"]["birth"].as_str(),
                seed.longitude,
                params,
                "2000-01-01 00:00:00",
            )?;
            for m in das["vimshottari"]["mahadashas"]
                .as_array()
                .unwrap_or(&Vec::new())
            {
                if let (Some(sa), Some(ea)) = (m["startAge"].as_f64(), m["endAge"].as_f64()) {
                    if sa <= tgt && tgt < ea {
                        let mut pr = json!({"mahaLord":m["lord"],"mahaStartAge":sa,"mahaEndAge":ea,"mahaIsMaraka":m["lord"]["id"].as_str().map(|p|marakas.contains(&p)).unwrap_or(false)});
                        for ad in m["antardashas"].as_array().unwrap_or(&Vec::new()) {
                            // Source sub-periods presently omit these age fields.
                            // Preserve the original guard and resulting absent
                            // antarLord, rather than deriving new ages here.
                            if let (Some(a), Some(e)) =
                                (ad["startAge"].as_f64(), ad["endAge"].as_f64())
                            {
                                if a <= tgt && tgt < e {
                                    pr["antarLord"] = ad["lord"].clone();
                                    pr["antarIsMaraka"] = json!(ad["lord"]["id"]
                                        .as_str()
                                        .map(|p| marakas.contains(&p))
                                        .unwrap_or(false));
                                    break;
                                }
                            }
                        }
                        return Ok(pr);
                    }
                }
            }
            Ok(Value::Null)
        };
        projection = calc().unwrap_or(Value::Null);
    }
    let mut out = tables()["ayurdaya_final"].clone();
    out["available"] = json!(true);
    out["methodSelection"]["auto"] = json!(auto);
    out["methodSelection"]["override"] = json!(over);
    out["methodSelection"]["selected"] = json!(selected);
    out["methodSelection"]["scores"] = json!(scores);
    out["finals"] = finals;
    out["selectedFinal"] = sel;
    out["ayuClass"] = class;
    out["classBoundaries"] = dv["ayuClassBoundaries"].clone();
    out["triPairYears"] = tri_years;
    out["triPairVotes"] = votes;
    out["maraka"] = json!({"sthana":{"second":second,"seventh":seventh},"lords":lords,"occupants":occupants,"planets":marakas});
    out["trishula"] = trishula;
    out["drekkana22"] = json!({"sign":ds,"lord":dl});
    out["navamsa64"] = json!({"sign":p::SIGNS[ns],"lord":LORDS[ns],"basis":if moon.is_some(){"moon"}else{"lagna"}});
    out["projection"] = projection;
    Ok(out)
}
pub fn compute_india_ayurdaya_method(
    method: &str,
    display: &Value,
    params: &Value,
    d1: Option<&Value>,
) -> Result<Value, String> {
    let d1 = d1.unwrap_or(display);
    let dv = india_dasha::normalize_dasha_variants(&params["dashaVariants"]);
    let result = match method {
        "ayurdaya" => ayurdaya(d1, &dv),
        "ayurdayaFinal" => final_result(display, d1, params, &dv),
        _ => return Err(format!("Unknown India Ayurdaya method: {method}")),
    };
    Ok(result.unwrap_or_else(fail))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::OnceLock;
    fn oracle() -> &'static Value {
        static DATA: OnceLock<Value> = OnceLock::new();
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
        let path = if root.join("resources/ephe").exists() {
            root.join("resources/ephe")
        } else {
            root.join("../../web/src-tauri/resources/ephe")
        };
        let _ = horosa_ephe::set_data_path(path);
        DATA.get_or_init(|| {
            serde_json::from_str(include_str!("../test-data/india-ayurdaya-oracle.json")).unwrap()
        })
    }
    fn exact(a: &Value, b: &Value, path: &str) {
        match b {
            Value::Number(n) => assert!(
                (a.as_f64().unwrap_or(f64::NAN) - n.as_f64().unwrap()).abs() <= 1e-9,
                "{path}: {a} != {b}"
            ),
            Value::Array(rows) => {
                assert_eq!(a.as_array().map(Vec::len), Some(rows.len()), "{path}");
                for (i, v) in rows.iter().enumerate() {
                    exact(&a[i], v, &format!("{path}[{i}]"));
                }
            }
            Value::Object(fields) => {
                assert_eq!(
                    a.as_object().map(|v| v.len()),
                    Some(fields.len()),
                    "{path}: {a}"
                );
                for (k, v) in fields {
                    exact(&a[k], v, &format!("{path}.{k}"));
                }
            }
            _ => assert_eq!(a, b, "{path}"),
        }
    }
    #[test]
    fn owned_original_ayurdaya_wrappers() {
        for c in oracle()["cases"].as_array().unwrap() {
            for m in ["ayurdaya", "ayurdayaFinal"] {
                let d1 = c.get("d1").filter(|d| !d.is_null());
                exact(
                    &compute_india_ayurdaya_method(m, &c["display"], &c["params"], d1).unwrap(),
                    &c["expected"][m],
                    &format!("{}.{}", c["id"], m),
                );
            }
        }
    }
    #[test]
    fn owned_original_harana_pure_dependency() {
        for c in oracle()["cases"].as_array().unwrap() {
            if let Some(expected) = c.get("expectedHarana") {
                exact(
                    &ayurdaya_harana(
                        c.get("d1")
                            .filter(|v| !v.is_null())
                            .unwrap_or(&c["display"]),
                        &c["helperKwargs"],
                    ),
                    expected,
                    c["id"].as_str().unwrap(),
                );
            }
        }
    }
    #[test]
    fn owned_independent_ayurdaya_review_regression() {
        let _ = oracle();
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
        let path = if root.join("test-data").exists() {
            root.join("test-data")
        } else {
            root.join("../../web/src-tauri/test-data")
        };
        let data: Value = serde_json::from_slice(
            &std::fs::read(path.join("india-yogas-ayurdaya-review-regression.json")).unwrap(),
        )
        .unwrap();
        for c in data["cases"].as_array().unwrap() {
            let d1 = c.get("d1").filter(|v| !v.is_null());
            for m in ["ayurdaya", "ayurdayaFinal", "harana"] {
                if let Some(expected) = c["expected"].get(m) {
                    let actual = if m == "harana" {
                        ayurdaya_harana(d1.unwrap_or(&c["display"]), &c["helperKwargs"])
                    } else {
                        compute_india_ayurdaya_method(m, &c["display"], &c["params"], d1).unwrap()
                    };
                    exact(
                        &actual,
                        expected,
                        &format!("{}.{}", c["id"].as_str().unwrap(), m),
                    );
                }
            }
        }
    }
    #[test]
    fn owned_ayurdaya_actual_native_kernel_compounds() {
        for c in oracle()["cases"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|c| c["native"] == true)
        {
            let d1 = crate::india_kernel::compute_india_kernel(&c["params"]).unwrap();
            let mut d = d1.clone();
            let n = c["chartnum"].as_i64().unwrap();
            if n != 1 {
                crate::india_kernel::apply_india_varga(&mut d, n, None).unwrap();
            }
            for m in ["ayurdaya", "ayurdayaFinal"] {
                exact(
                    &compute_india_ayurdaya_method(m, &d, &c["params"], Some(&d1)).unwrap(),
                    &c["expected"][m],
                    &format!("{}.{}", c["id"], m),
                );
            }
        }
    }
}
