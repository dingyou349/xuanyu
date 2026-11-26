//! Original Gochara, SBC and Tripataki pure computations and transit context.
use crate::india_primitives as primitive;
use serde_json::{json, Map, Number, Value};
use std::sync::OnceLock;

fn tables() -> &'static Value {
    static TABLES: OnceLock<Value> = OnceLock::new();
    &TABLES.get_or_init(|| {
        serde_json::from_str(include_str!("india_transit_tables.json"))
            .expect("fixed original transit dictionaries")
    })["tables"]
}
fn truthy(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.to_string() != "0" && n.to_string() != "0.0",
        Value::String(s) => !s.is_empty(),
        Value::Array(a) => !a.is_empty(),
        Value::Object(m) => !m.is_empty(),
    }
}
fn dictionary(v: &Value) -> Result<&Map<String, Value>, String> {
    v.as_object()
        .ok_or_else(|| "Original transit mapping expected".into())
}
fn optional_dictionary(v: &Value) -> Result<Map<String, Value>, String> {
    if !truthy(v) {
        Ok(Map::new())
    } else {
        Ok(dictionary(v)?.clone())
    }
}
fn source_int(value: &Value) -> Result<Value, String> {
    let raw = match value {
        Value::Bool(b) => i64::from(*b).to_string(),
        Value::Number(n) => {
            if !n.to_string().contains(['.', 'e', 'E']) {
                n.to_string()
            } else if let Some(v) = n.as_f64() {
                if !v.is_finite() {
                    return Err("Invalid original integer".into());
                }
                format!("{:.0}", v.trunc())
            } else {
                n.to_string()
            }
        }
        Value::String(s) => crate::india_varga::normalize_python_numeric_string(s)
            .ok_or("Invalid original integer")?,
        _ => return Err("Invalid original integer".into()),
    };
    let negative = raw.starts_with('-');
    let digits = raw.strip_prefix(['-', '+']).unwrap_or(&raw);
    if digits.is_empty()
        || !digits.bytes().all(|c| c.is_ascii_digit())
        || (value.is_string() && digits.len() > 4300)
    {
        return Err("Invalid original integer".into());
    }
    let digits = digits.trim_start_matches('0');
    let canonical = if digits.is_empty() {
        "0".to_owned()
    } else {
        format!("{}{digits}", if negative { "-" } else { "" })
    };
    canonical
        .parse::<Number>()
        .map(Value::Number)
        .map_err(|_| "Original integer is outside JSON representation".into())
}
fn modulo(value: &Value, m: i64) -> Result<i64, String> {
    let integer = source_int(value)?;
    let raw = integer.to_string();
    let negative = raw.starts_with('-');
    let mut result = 0i64;
    for d in raw.trim_start_matches('-').bytes() {
        result = (result * 10 + i64::from(d - b'0')) % m;
    }
    Ok(if negative {
        (-result).rem_euclid(m)
    } else {
        result
    })
}
fn nak(v: &Value) -> Option<i64> {
    source_int(v)
        .ok()?
        .as_i64()
        .filter(|i| (1..=27).contains(i))
}
fn sign_index(v: &Value) -> Option<i64> {
    primitive::SIGNS
        .iter()
        .position(|s| v.as_str() == Some(s))
        .map(|i| i as i64)
}
fn house_from(a: &Value, b: &Value) -> Option<i64> {
    Some((sign_index(b)? - sign_index(a)?).rem_euclid(12) + 1)
}
fn sign_label(v: &Value) -> Result<Value, String> {
    if v.is_array() || v.is_object() {
        return Err("Unhashable original sign".into());
    }
    Ok(v.as_str()
        .and_then(|s| tables()["SIGN_CN"].get(s))
        .cloned()
        .unwrap_or_else(|| v.clone()))
}
fn good_houses(planet: &str) -> Value {
    let proxy = tables()["NODE_PROXY"][planet].as_str().unwrap_or(planet);
    tables()["GOCHARA_GOOD_HOUSES"]
        .get(proxy)
        .cloned()
        .unwrap_or(json!([]))
}
fn vedha_house(planet: &str, house: &Value) -> Option<i64> {
    let proxy = tables()["NODE_PROXY"][planet].as_str().unwrap_or(planet);
    tables()["VEDHA_PAIRS"][proxy]
        .get(source_int(house).ok()?.to_string())?
        .as_i64()
}
fn label(planet: &str) -> Value {
    tables()["PLANET_CN"]
        .get(planet)
        .cloned()
        .unwrap_or(json!(planet))
}
fn transit_rows(
    reference: &Value,
    signs: &Value,
    reference_label: &str,
) -> Result<Vec<Value>, String> {
    let signs = dictionary(signs)?;
    let mut rows = Vec::new();
    for pid in primitive::JYOTISH_PLANETS {
        let Some(sign) = signs.get(pid).filter(|s| !s.is_null()) else {
            continue;
        };
        let house = house_from(reference, sign);
        let goods = good_houses(pid);
        let good = house.map(|h| goods.as_array().unwrap().contains(&json!(h)));
        rows.push(json!({"planet":pid,"planetLabel":label(pid),"sign":sign,"signLabel":sign_label(sign)?,"house":house,
            "good":good,"goodHouses":goods,"verdict":good.map(|b|if b{"good"}else{"bad"}),"reference":reference_label}));
    }
    Ok(rows)
}
fn apply_vedha(
    rows: &mut [Value],
    reference: &Value,
    signs: &Value,
    exclude_nodes: bool,
) -> Result<(), String> {
    let signs = dictionary(signs)?;
    let mut houses: Vec<(i64, &str)> = Vec::new();
    for pid in primitive::JYOTISH_PLANETS {
        if exclude_nodes && ["North Node", "South Node"].contains(&pid) {
            continue;
        }
        if let Some(h) = signs
            .get(pid)
            .filter(|s| !s.is_null())
            .and_then(|s| house_from(reference, s))
        {
            houses.push((h, pid));
        }
    }
    for row in rows {
        row["vedhaHouse"] = Value::Null;
        row["vedhaBy"] = Value::Null;
        row["effective"] = row["good"].clone();
        if !truthy(&row["good"]) {
            continue;
        }
        let pid = row["planet"].as_str().unwrap().to_owned();
        let vh = vedha_house(&pid, &row["house"]);
        row["vedhaHouse"] = json!(vh);
        let blocker = houses
            .iter()
            .find(|(h, other)| {
                Some(*h) == vh
                    && *other != pid
                    && !((pid == "Sun" && *other == "Saturn")
                        || (pid == "Saturn" && *other == "Sun")
                        || (pid == "Moon" && *other == "Mercury")
                        || (pid == "Mercury" && *other == "Moon"))
            })
            .map(|(_, pid)| *pid);
        if let Some(blocker) = blocker {
            row["vedhaBy"] = json!(blocker);
            row["effective"] = json!(false);
        }
    }
    Ok(())
}
fn numeric_cmp(value: &Value, threshold: i64) -> Result<std::cmp::Ordering, String> {
    if let Some(b) = value.as_bool() {
        return Ok(i64::from(b).cmp(&threshold));
    }
    if let Value::Number(n) = value {
        if let Some(f) = n.as_f64() {
            return f
                .partial_cmp(&(threshold as f64))
                .ok_or("Invalid original comparison".into());
        }
        return Ok(if n.to_string().starts_with('-') {
            std::cmp::Ordering::Less
        } else {
            std::cmp::Ordering::Greater
        });
    }
    Err("Original number comparison expected".into())
}
fn av_verdict(bav: &Value, sav: &Value) -> Result<Value, String> {
    use std::cmp::Ordering::{Greater, Less};
    let b = if bav.is_null() {
        None
    } else {
        Some(if numeric_cmp(bav, 5)? != Less {
            "good"
        } else if numeric_cmp(bav, 3)? != Greater {
            "bad"
        } else {
            "neutral"
        })
    };
    let s = if sav.is_null() {
        None
    } else {
        Some(if numeric_cmp(sav, 30)? == Greater {
            "good"
        } else if numeric_cmp(sav, 25)? == Less {
            "bad"
        } else {
            "neutral"
        })
    };
    Ok(json!({"bav":b,"sav":s,"bavBindu":bav,"savBindu":sav}))
}
fn av_bindus(av: &Value, pid: &str, sign: &Value) -> Result<(Value, Value), String> {
    if !truthy(av) {
        return Ok((Value::Null, Value::Null));
    }
    let map = dictionary(av)?;
    if !map.get("available").is_some_and(truthy) {
        return Ok((Value::Null, Value::Null));
    }
    let sign = sign
        .as_str()
        .ok_or("Original sign dictionary key expected")?;
    let bhinna = optional_dictionary(&av["bhinna"])?;
    let table = optional_dictionary(bhinna.get(pid).unwrap_or(&Value::Null))?;
    let sarva = optional_dictionary(&av["sarva"])?;
    Ok((
        table.get(sign).cloned().unwrap_or(Value::Null),
        sarva.get(sign).cloned().unwrap_or(Value::Null),
    ))
}
fn saturn_afflictions(moon: &Value, saturn: &Value) -> Result<Value, String> {
    let base = json!({"source":"community_standard","sourceLabel":"通行用法·非本书",
        "disclaimer":"Sade Sati / Kantaka / Ashtama Sani 为印度占星通行用法，非本计划主书所载技法，仅供参考。"});
    let Some(h) = house_from(moon, saturn) else {
        let mut out = base;
        out["available"] = json!(false);
        out["reason"] = json!("missing_sign");
        return Ok(out);
    };
    let phase = &tables()["SADE_SATI_PHASE"][h.to_string()];
    let mut out = base;
    out.as_object_mut().unwrap().extend(json!({"available":true,"natalMoonSign":moon,"natalMoonSignLabel":sign_label(moon)?,
        "saturnSign":saturn,"saturnSignLabel":sign_label(saturn)?,"saturnHouseFromMoon":h,
        "sadeSati":{"active":([12,1,2].contains(&h)),"phase":phase["key"],"phaseLabel":phase["label"],"houses":[12,1,2],"note":"seven_and_half_years_total_across_three_signs"},
        "kantaka":{"active":([4,8].contains(&h)),"houses":[4,8],"alias":"Ardhashtama Sani"},"ashtamaSani":{"active":h==8,"house":8}}).as_object().unwrap().clone());
    Ok(out)
}
fn nak_count(a: &Value, b: &Value) -> Option<i64> {
    Some((nak(b)? - nak(a)?).rem_euclid(27) + 1)
}
fn nak_at(a: &Value, count: &Value, forward: bool) -> Result<Value, String> {
    let Some(a) = nak(a) else {
        return Ok(Value::Null);
    };
    let step = (modulo(count, 27)? - 1).rem_euclid(27);
    Ok(json!(
        (a - 1 + if forward { step } else { -step }).rem_euclid(27) + 1
    ))
}
fn tara(a: &Value, b: &Value) -> Value {
    let Some(count) = nak_count(a, b) else {
        return Value::Null;
    };
    let number = (count - 1) % 9 + 1;
    let info = &tables()["TARA_NAMES"][number.to_string()];
    let mut out = info.clone();
    out["count"] = json!(count);
    out["taraNumber"] = json!(number);
    out
}
fn special_naks(a: &Value) -> Value {
    let Some(base) = nak(a) else {
        return Value::Null;
    };
    let mut result = Map::new();
    for spec in tables()["SPECIAL_NAKSHATRA_DEFS"].as_array().unwrap() {
        let mut row = spec.clone();
        let key = row
            .as_object_mut()
            .unwrap()
            .remove("key")
            .unwrap()
            .as_str()
            .unwrap()
            .to_owned();
        row["nakIndex"] =
            json!((base - 1 + spec["count"].as_i64().unwrap() - 1).rem_euclid(27) + 1);
        result.insert(key, row);
    }
    Value::Object(result)
}
fn nak_aspects(planet: &str, a: &Value) -> Value {
    let Some(base) = nak(a) else { return json!([]) };
    json!(tables()["NAKSHATRA_ASPECTS"][planet]
        .as_array()
        .map(|list| list
            .iter()
            .map(|c| (base - 1 + c.as_i64().unwrap() - 1).rem_euclid(27) + 1)
            .collect::<Vec<_>>())
        .unwrap_or_default())
}
fn latta(planet: &str, transit: &Value, moon: &Value, lagna: &Value) -> Value {
    let rule = &tables()["LATTA_RULES"][planet];
    let Some(rule) = rule.as_array() else {
        return Value::Null;
    };
    let Some(base) = nak(transit) else {
        return Value::Null;
    };
    let count = rule[0].as_i64().unwrap();
    let forward = rule[1].as_bool().unwrap();
    let hit = (base - 1 + if forward { count - 1 } else { -(count - 1) }).rem_euclid(27) + 1;
    let hits_moon = nak(moon) == Some(hit);
    let hits_lagna = nak(lagna).map(|n| n == hit);
    json!({"lattaNak":hit,"count":count,"direction":if forward{"forward"}else{"backward"},"hitsMoon":hits_moon,"hitsLagna":hits_lagna,"afflicts":hits_moon||hits_lagna==Some(true)})
}
fn nak_rows(moon: &Value, naks: &Value, lagna: &Value) -> Result<Value, String> {
    let naks = dictionary(naks)?;
    let mut rows = Vec::new();
    for pid in primitive::JYOTISH_PLANETS {
        let Some(n) = naks.get(pid).filter(|n| !n.is_null()) else {
            continue;
        };
        rows.push(json!({"planet":pid,"planetLabel":label(pid),"transitNak":nak(n),"tara":tara(moon,n),"latta":latta(pid,n,moon,lagna),"aspects":nak_aspects(pid,n)}));
    }
    Ok(json!(rows))
}
fn gochara(p: &Value) -> Result<Value, String> {
    let moon = &p["natal_moon_sign"];
    let lagna = &p["natal_lagna_sign"];
    let sun = &p["natal_sun_sign"];
    let signs = &p["transit_signs"];
    if moon.is_null() || !truthy(signs) {
        return Ok(
            json!({"available":false,"reason":"missing_natal_moon_or_transit","source":"gochara_standard","transitDate":p["transit_date"]}),
        );
    }
    let exclude = p["vedha_blockers"] == "exclude_nodes";
    let av = &p["ashtakavarga"];
    let mut from_moon = transit_rows(moon, signs, "fromMoon")?;
    apply_vedha(&mut from_moon, moon, signs, exclude)?;
    let mut from_lagna = if lagna.is_null() {
        Vec::new()
    } else {
        transit_rows(lagna, signs, "fromLagna")?
    };
    let mut from_sun = if sun.is_null() {
        Vec::new()
    } else {
        transit_rows(sun, signs, "fromSun")?
    };
    apply_vedha(&mut from_sun, sun, signs, exclude)?;
    for row in from_moon
        .iter_mut()
        .chain(&mut from_lagna)
        .chain(&mut from_sun)
    {
        let (bav, sav) = av_bindus(av, row["planet"].as_str().unwrap(), &row["sign"])?;
        row["av"] = av_verdict(&bav, &sav)?;
    }
    let moon_nak = json!(nak(&p["natal_moon_nak_index"]));
    let lagna_nak = json!(nak(&p["natal_lagna_nak_index"]));
    let tara_rows = if !moon_nak.is_null() && truthy(&p["transit_naks"]) {
        nak_rows(&moon_nak, &p["transit_naks"], &lagna_nak)?
    } else {
        json!([])
    };
    Ok(
        json!({"available":true,"source":"gochara_standard","transitDate":p["transit_date"],
        "reference":{"moonSign":moon,"moonSignLabel":sign_label(moon)?,"sunSign":sun,"sunSignLabel":if truthy(sun){sign_label(sun)?}else{Value::Null},
            "lagnaSign":lagna,"lagnaSignLabel":if truthy(lagna){sign_label(lagna)?}else{Value::Null},"moonNak":moon_nak,"lagnaNak":lagna_nak},
        "fromMoon":from_moon,"fromLagna":from_lagna,"fromSun":from_sun,"saturnAfflictions":saturn_afflictions(moon,&signs["Saturn"])?,
        "taraBala":tara_rows,"specialNakshatras":special_naks(&moon_nak)}),
    )
}
fn ring_cell(i: i64) -> (i64, i64) {
    let i = i.rem_euclid(28);
    let k = i % 7;
    match i / 7 {
        0 => (0, k + 1),
        1 => (k + 1, 8),
        2 => (8, 7 - k),
        _ => (7 - k, 0),
    }
}
fn ring_index(r: i64, c: i64) -> Option<i64> {
    (0..28).find(|i| ring_cell(*i) == (r, c))
}
fn enabled_op(ops: &Value, key: &str) -> Result<bool, String> {
    match ops {
        Value::Null => Ok(true),
        Value::String(s) => Ok(s.contains(key)),
        Value::Array(a) => Ok(a.contains(&json!(key))),
        Value::Object(m) => Ok(m.contains_key(key)),
        _ => Err("Original Vedha operator collection expected".into()),
    }
}
fn ring_targets(i: i64, ops: &Value) -> Result<Value, String> {
    let (r, c) = ring_cell(i);
    let mut indices = Vec::new();
    let mut result = Vec::new();
    for (key, (tr, tc)) in [
        ("sammukha", (8 - r, 8 - c)),
        ("vertical", (8 - r, c)),
        ("horizontal", (r, 8 - c)),
        ("konaMain", (c, r)),
        ("konaAnti", (8 - c, 8 - r)),
    ] {
        if !enabled_op(ops, key)? {
            continue;
        }
        if let Some(t) = ring_index(tr, tc) {
            if t != i.rem_euclid(28) && !indices.contains(&t) {
                indices.push(t);
                result.push(json!([key, t]));
            }
        }
    }
    Ok(json!(result))
}
fn sbc(p: &Value) -> Result<Value, String> {
    let mut rows = Vec::new();
    for i in 0..28 {
        let (r, c) = ring_cell(i);
        let nk = &tables()["nak28Names"][i as usize];
        rows.push(json!({"ringIndex":i,"row":r,"col":c,"nak28":i+1,"sanskrit":nk["sanskrit"],"labelCn":nk["labelCn"],"isAbhijit":nk["isAbhijit"]}));
    }
    let mut transits = Vec::new();
    for (pid, n) in optional_dictionary(&p["transit_nak28"])? {
        if truthy(&n) {
            transits.push(json!({"planet":pid,"nak28":source_int(&n)?}));
        }
    }
    Ok(
        json!({"available":true,"grid":{"n":9,"derivation":"arithmetic_4x7","cornersEmpty":true},
        "layout":{"source":"placeholder_sequential","rows":rows,"note":"环序占位(1..28 顺排)·非经典格位;经典锚待录入,Vedha 判定按纪律禁用"},
        "innerGrid":null,"vedhaEnabled":false,"vedhaGraph":[],"natalRefs":if truthy(&p["natal_refs"]){p["natal_refs"].clone()}else{json!({})},"transits":transits,"hits":[]}),
    )
}
fn month_rows(
    center: &Value,
    signs: &Value,
    index: &Value,
    label: &Value,
    exclude: bool,
) -> Result<Value, String> {
    let mut rows = transit_rows(center, signs, "tripataki")?;
    apply_vedha(&mut rows, center, signs, exclude)?;
    for row in &mut rows {
        let group = tables()["flagGroups"]
            .as_array()
            .unwrap()
            .iter()
            .find(|g| g["houses"].as_array().unwrap().contains(&row["house"]))
            .map(|g| g["key"].clone());
        row["flagGroup"] = json!(group);
        row["blocked"] = json!(truthy(&row["good"]) && !truthy(&row["effective"]));
    }
    let good = rows.iter().filter(|r| truthy(&r["effective"])).count() as i64;
    let blocked = rows.iter().filter(|r| truthy(&r["blocked"])).count();
    let bad = rows.iter().filter(|r| r["good"] == false).count() as i64;
    Ok(
        json!({"month":index,"label":label,"rows":rows,"score":{"effectiveGood":good,"blocked":blocked,"bad":bad,"net":good-bad}}),
    )
}
fn tripataki(p: &Value) -> Result<Value, String> {
    let centers = optional_dictionary(&p["centers"])?;
    let months = if truthy(&p["months"]) {
        p["months"]
            .as_array()
            .ok_or("Original months array expected")?
            .clone()
    } else {
        Vec::new()
    };
    let mut by_center = Map::new();
    for (key, center) in centers {
        if !truthy(&center) {
            by_center.insert(
                key,
                json!({"available":false,"reason":"missing_center_sign"}),
            );
            continue;
        }
        let mut results = Vec::new();
        for m in &months {
            let signs = Value::Object(optional_dictionary(&m["signs"])?);
            let mut result = month_rows(
                &center,
                &signs,
                &m["index"],
                &m["label"],
                p["vedha_blockers"] == "exclude_nodes",
            )?;
            for row in result["rows"].as_array_mut().unwrap() {
                row.as_object_mut().unwrap().remove("goodHouses");
            }
            results.push(result);
        }
        by_center.insert(
            key,
            json!({"available":true,"centerSign":center,"months":results}),
        );
    }
    let goods = primitive::JYOTISH_PLANETS
        .into_iter()
        .map(|pid| (pid.to_owned(), good_houses(pid)))
        .collect::<Map<_, _>>();
    Ok(
        json!({"available":true,"monthBasis":if truthy(&p["month_basis"]){p["month_basis"].clone()}else{json!("equal12")},
        "monthBasisNote":"月界权威未定义:equal12=年盘时刻起每 1/12 回归年一采(默认);solar_ingress 预留",
        "layoutSource":"horosa_derived_kendradi","layoutNote":"三旗格位权威未给,取权威自有 Kendradi 三分(仅呈现分组,不参与判定)",
        "flagGroups":tables()["flagGroups"],"goodHousesByPlanet":goods,"byCenter":by_center}),
    )
}

pub fn compute_india_transit_pure(method: &str, p: &Value) -> Result<Value, String> {
    Ok(match method {
        "compute_gochara" => gochara(p)?,
        "house_from" => json!(house_from(&p["reference_sign"], &p["target_sign"])),
        "sign_at_house" => {
            if let Some(a) = sign_index(&p["reference_sign"]) {
                json!(primitive::sign_at(a + modulo(&p["house"], 12)? - 1))
            } else {
                Value::Null
            }
        }
        "av_transit_verdict" => av_verdict(&p["bav_bindu"], &p["sav_bindu"])?,
        "tara_bala" => tara(&p["natal_moon_nak_index"], &p["transit_planet_nak_index"]),
        "special_nakshatras" => special_naks(&p["natal_moon_nak_index"]),
        "nak_at_count" => nak_at(
            &p["reference_nak"],
            &p["count"],
            p.get("forward").map_or(true, truthy),
        )?,
        "nakshatra_aspects_from" => nak_aspects(
            p["planet"]
                .as_str()
                .ok_or("Original planet dictionary key expected")?,
            &p["transit_nak_index"],
        ),
        "latta_afflicts" => latta(
            p["planet"]
                .as_str()
                .ok_or("Original planet dictionary key expected")?,
            &p["transit_nak_index"],
            &p["natal_moon_nak_index"],
            &p["natal_lagna_nak_index"],
        ),
        "murthi_for_house" => source_int(&p["transit_moon_house_from_natal_moon"])
            .ok()
            .and_then(|i| tables()["MURTHI_BY_HOUSE"].get(i.to_string()).cloned())
            .unwrap_or(Value::Null),
        "ring_cell" => {
            let (r, c) = ring_cell(modulo(&p["i"], 28)?);
            json!([r, c])
        }
        "ring_index" => {
            let cell = p["cell"]
                .as_array()
                .ok_or("Original cell sequence expected")?;
            if cell.iter().any(|v| v.is_array() || v.is_object()) {
                return Err("Original cell is unhashable".into());
            }
            if cell.len() != 2 {
                Value::Null
            } else {
                json!(cell[0]
                    .as_i64()
                    .zip(cell[1].as_i64())
                    .and_then(|(r, c)| ring_index(r, c)))
            }
        }
        "vedha_ring_targets" => ring_targets(modulo(&p["i"], 28)?, &p["ops"])?,
        "compute_sbc" => sbc(p)?,
        "build_tripataki" => tripataki(p)?,
        _ => return Err(format!("Unknown original transit pure method {method}")),
    })
}

fn object<'a>(d1: &'a Value, id: &str) -> Option<&'a Value> {
    d1["chart"]["objects"]
        .as_array()?
        .iter()
        .find(|p| p["id"] == id)
}
pub struct TransitContext {
    pub date: Value,
    pub signs: Value,
    pub naks: Value,
    pub naks28: Value,
    pub chart: Value,
}
pub fn compute_transit_context(data: &Value, now_local: &str) -> Option<TransitContext> {
    let date = if truthy(&data["transitDate"]) {
        data["transitDate"].clone()
    } else {
        json!(now_local.get(..10)?.replace('-', "/"))
    };
    let mut tdata = data.clone();
    tdata["date"] = date.clone();
    tdata["time"] = json!("12:00:00");
    tdata.as_object_mut()?.remove("chartnum");
    horosa_ephe::civil_calendar::reset_ad_for_date(&mut tdata);
    let chart = crate::india_kernel::compute_india_kernel(&tdata).ok()?;
    let (mut signs, mut naks, mut naks28) = (Map::new(), Map::new(), Map::new());
    for pid in primitive::JYOTISH_PLANETS {
        if let Some(o) = object(&chart, pid) {
            let lon = o["lon"].as_f64()?;
            let nk = crate::india_dasha::nakshatra_from_lon(lon).ok()?;
            let index = nk["index"].as_i64()?;
            signs.insert(pid.into(), o["sign"].clone());
            naks.insert(pid.into(), json!(index));
            naks28.insert(
                pid.into(),
                json!(primitive::nakshatra_number_28(lon, index)),
            );
        }
    }
    Some(TransitContext {
        date,
        signs: Value::Object(signs),
        naks: Value::Object(naks),
        naks28: Value::Object(naks28),
        chart,
    })
}
pub fn compute_india_transit_service(
    data: &Value,
    d1: &Value,
    jyotish: &Value,
    now_local: &str,
) -> Value {
    let context=compute_transit_context(data,now_local);
    compute_india_transit_service_with_context(data,d1,jyotish,context.as_ref())
}

pub(crate) fn compute_india_transit_service_with_context(
    data:&Value,d1:&Value,jyotish:&Value,context:Option<&TransitContext>,
)->Value {
    let Some(context)=context else {
        return json!({"gochara":null,"sarvatobhadra":null});
    };
    let moon = object(d1, "Moon");
    let lagna = object(d1, "Asc");
    let sun = object(d1, "Sun");
    let nk = |o: Option<&Value>| {
        o.and_then(|o| o["lon"].as_f64())
            .and_then(|lon| crate::india_dasha::nakshatra_from_lon(lon).ok())
            .map(|v| v["index"].clone())
            .unwrap_or(Value::Null)
    };
    let sign = |o: Option<&Value>| o.map(|o| o["sign"].clone()).unwrap_or(Value::Null);
    let variants = crate::india_dasha::normalize_dasha_variants(&data["dashaVariants"]);
    let d1_av = if jyotish["engine"]["chartnum"].as_i64().unwrap_or(1) != 1 {
        crate::india_basics::compute_india_basic_method("ashtakavarga", d1, data, Some(d1)).unwrap_or(Value::Null)
    } else { jyotish["ashtakavarga"].clone() };
    let gochara = if moon.is_none() || lagna.is_none() {
        Value::Null
    } else {
        gochara(&json!({"natal_moon_sign":sign(moon),"natal_lagna_sign":sign(lagna),
        "natal_sun_sign":sign(sun),"transit_signs":context.signs,"ashtakavarga":d1_av,"transit_date":context.date,
        "natal_moon_nak_index":nk(moon),"natal_lagna_nak_index":nk(lagna),"transit_naks":context.naks,"vedha_blockers":variants["vedhaBlockers"]})).unwrap_or(Value::Null)
    };
    let mut refs = Map::new();
    for (key, o) in [("moon", moon), ("lagna", lagna)] {
        if let Some(o) = o {
            if let (Some(lon), Some(index)) = (o["lon"].as_f64(), nk(Some(o)).as_i64()) {
                refs.insert(
                    key.into(),
                    json!(primitive::nakshatra_number_28(lon, index)),
                );
            }
        }
    }
    let mut sbc =
        sbc(&json!({"natal_refs":refs,"transit_nak28":context.naks28})).unwrap_or(Value::Null);
    if let Some(map) = sbc.as_object_mut() {
        map.insert("transitDate".into(), context.date.clone());
    }
    json!({"gochara":gochara,"sarvatobhadra":sbc})
}

#[cfg(test)]
mod tests {
    use super::*;
    fn oracle() -> Value {
        serde_json::from_str(include_str!("../test-data/india-transit-oracle.json")).unwrap()
    }
    fn compare(got: &Value, want: &Value, path: &str) {
        match (got, want) {
            (Value::Object(got), Value::Object(want)) => {
                assert_eq!(got.len(), want.len(), "{path} field count");
                for (key, item) in want {
                    compare(
                        got.get(key)
                            .unwrap_or_else(|| panic!("{path}/{key} missing")),
                        item,
                        &format!("{path}/{key}"),
                    );
                }
            }
            (Value::Array(got), Value::Array(want)) => {
                assert_eq!(got.len(), want.len(), "{path} length");
                for (index, (got, want)) in got.iter().zip(want).enumerate() {
                    compare(got, want, &format!("{path}/{index}"));
                }
            }
            (Value::Number(got), Value::Number(want)) => {
                if let (Some(got_num), Some(want_num)) = (got.as_f64(), want.as_f64()) {
                    assert!((got_num - want_num).abs() < 1e-8, "{path}: {got} != {want}");
                } else {
                    assert_eq!(got.to_string(), want.to_string(), "{path} full integer");
                }
            }
            _ => assert_eq!(got, want, "{path}"),
        }
    }
    #[test]
    fn original_india_transit_pure_functions_match_every_source_output() {
        for case in oracle()["pureCases"].as_array().unwrap() {
            let actual =
                compute_india_transit_pure(case["method"].as_str().unwrap(), &case["params"]);
            if case.get("error").is_some() {
                assert!(
                    actual.is_err(),
                    "{} source rejection became success",
                    case["id"]
                );
            } else {
                compare(
                    &actual.unwrap_or_else(|error| panic!("{}: {error}", case["id"])),
                    &case["expected"],
                    case["id"].as_str().unwrap(),
                );
            }
        }
    }
    #[test]
    fn original_india_transit_service_context_and_native_kernels_match() {
        let manifest = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
        let native = manifest.join("resources/ephe");
        horosa_ephe::set_data_path(if native.is_dir() {
            native
        } else {
            manifest.join("../../web/src-tauri/resources/ephe")
        })
        .unwrap();
        for case in oracle()["cases"].as_array().unwrap() {
            let data = &case["params"];
            let now = case["nowLocal"].as_str().unwrap();
            let actual = compute_india_transit_service(data, &case["d1"], &case["jyotish"], now);
            compare(&actual, &case["expected"], case["id"].as_str().unwrap());
            let d1 = crate::india_kernel::compute_india_kernel(data).unwrap();
            let mut display = d1.clone();
            let num = case["chartnum"].as_i64().unwrap();
            if num != 1 {
                crate::india_kernel::apply_india_varga(&mut display, num, None).unwrap();
            }
            let av = crate::india_basics::compute_india_basic_method(
                "ashtakavarga",
                &display,
                data,
                Some(&d1),
            )
            .unwrap();
            let actual = compute_india_transit_service(data, &d1, &json!({"ashtakavarga":av}), now);
            compare(
                &actual,
                &case["expected"],
                &format!("{}/native", case["id"]),
            );
        }
    }
}
