//! Source: `astrostudy/india/extra_tables.py::{ashtakoota,build_ashtakoota}`.
//!
//! The pure scorer operates on sidereal Moon longitudes.  The request entry
//! builds each Moon through the shared India kernel and retains the source's
//! independent per-chart ayanamsa precedence and top-level display label.
use crate::{india_kernel, india_primitives};
use serde_json::{json, Value};

const SIGNS: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars",
    "Jupiter", "Saturn", "Saturn", "Jupiter",
];
const VARNA: [u8; 12] = [3, 2, 1, 4, 3, 2, 1, 4, 3, 2, 1, 4];
const VARNA_CLASSIC: [u8; 12] = [2, 4, 3, 1, 2, 4, 3, 1, 2, 4, 3, 1];
const VASHYA: [&[usize]; 12] = [
    &[4, 7], &[3, 6], &[5], &[7, 8], &[6], &[2, 11],
    &[9, 5], &[3], &[11], &[0, 10], &[0], &[9],
];
const YONI: [usize; 27] = [
    0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1,
];
const YONI_TABLE: [[u8; 14]; 14] = [
    [4,2,2,3,2,2,2,1,0,1,3,3,2,1], [2,4,3,3,2,2,2,2,3,1,2,3,2,0],
    [2,3,4,2,1,2,1,3,3,1,2,0,3,1], [3,3,2,4,2,1,1,1,1,2,2,2,0,2],
    [2,2,1,2,4,2,1,2,2,1,0,2,1,1], [2,2,2,1,2,4,0,2,2,1,3,3,2,1],
    [2,2,1,1,1,0,4,2,2,2,2,2,1,2], [1,2,3,1,2,2,2,4,3,0,3,2,2,1],
    [0,3,3,1,2,2,2,3,4,1,2,2,2,1], [1,1,1,2,1,1,2,0,1,4,1,1,2,1],
    [3,2,2,2,0,3,2,3,2,1,4,2,2,1], [3,3,0,2,2,3,2,2,2,1,2,4,3,2],
    [2,2,3,0,1,2,1,2,2,2,2,3,4,2], [1,0,1,2,1,1,2,1,1,1,1,2,2,4],
];
const GANA: [usize; 27] = [
    0,1,2,1,0,1,0,0,2,2,1,1,0,2,0,2,0,2,2,1,1,0,2,2,1,1,0,
];
const GANA_TABLE: [[u8; 3]; 3] = [[6,6,1],[5,6,0],[0,0,6]];
const GANA_CLASSIC: [[u8; 3]; 3] = [[6,6,0],[5,6,0],[1,0,6]];
const NADI: [u8; 27] = [
    0,1,2,2,1,0,0,1,2,2,1,0,0,1,2,2,1,0,0,1,2,2,1,0,0,1,2,
];
const NAMES: [&str; 8] = [
    "Varna", "Vashya", "Tara", "Yoni", "Graha Maitri", "Gana", "Bhakoot", "Nadi",
];

fn sign(lon: f64) -> usize {
    (india_primitives::norm(lon) / 30.0).floor() as usize
}

fn nakshatra(lon: f64) -> usize {
    ((india_primitives::norm(lon) / (360.0 / 27.0) + 1e-9).floor() as usize).min(26)
}

fn pada(lon: f64) -> usize {
    ((india_primitives::norm(lon) * 108.0 / 360.0) as usize) % 4
}

fn maitri(groom: &str, bride: &str, classic: bool) -> f64 {
    if groom == bride {
        return if classic { 3.0 } else { 5.0 };
    }
    let first = india_primitives::natural_relation(groom, bride);
    let second = india_primitives::natural_relation(bride, groom);
    match (first, second) {
        ("friend", "friend") => 5.0,
        ("friend", "neutral") | ("neutral", "friend") => 4.0,
        ("neutral", "neutral") => 3.0,
        ("enemy", "friend") | ("friend", "enemy") => if classic { 2.0 } else { 1.0 },
        ("enemy", "neutral") | ("neutral", "enemy") => if classic { 1.0 } else { 0.5 },
        _ => 0.0,
    }
}

fn tara_good(start: usize, end: usize) -> bool {
    !matches!(((end + 27 - start) % 27 + 1) % 9, 3 | 5 | 7)
}

/// Score the groom and bride lunar longitudes in the original table order.
pub fn score(groom_moon: f64, bride_moon: f64) -> Result<Value, String> {
    if !groom_moon.is_finite() || !bride_moon.is_finite() {
        return Err("Ashtakoota requires finite lunar longitudes".into());
    }
    let gs = sign(groom_moon);
    let bs = sign(bride_moon);
    if gs >= 12 || bs >= 12 {
        return Err("Ashtakoota lunar longitude could not be normalized".into());
    }
    let gn = nakshatra(groom_moon);
    let bn = nakshatra(bride_moon);
    let groom_lord = SIGNS[gs];
    let bride_lord = SIGNS[bs];
    let forward = VASHYA[gs].contains(&bs);
    let backward = VASHYA[bs].contains(&gs);
    let vashya = if gs == bs || (forward && backward) { 2.0 }
        else if forward || backward { 1.0 } else { 0.0 };
    let tara = 1.5 * f64::from(u8::from(tara_good(bn, gn)))
        + 1.5 * f64::from(u8::from(tara_good(gn, bn)));
    let distance = (bs + 12 - gs) % 12 + 1;
    let bhakoot = if [2, 12, 5, 9, 6, 8].contains(&distance) { 0.0 } else { 7.0 };
    let nadi = if NADI[gn] == NADI[bn] { 0.0 } else { 8.0 };
    let standard = [
        f64::from(u8::from(VARNA[gs] >= VARNA[bs])),
        vashya, tara, f64::from(YONI_TABLE[YONI[gn]][YONI[bn]]),
        maitri(groom_lord, bride_lord, false), f64::from(GANA_TABLE[GANA[gn]][GANA[bn]]),
        bhakoot, nadi,
    ];
    let mut classic = standard;
    classic[0] = f64::from(u8::from(VARNA_CLASSIC[gs] >= VARNA_CLASSIC[bs]));
    classic[4] = maitri(groom_lord, bride_lord, true);
    classic[5] = f64::from(GANA_CLASSIC[GANA[gn]][GANA[bn]]);
    let rows: Vec<Value> = NAMES.iter().enumerate().map(|(i, name)| {
        json!({"name":name,"max":i + 1,"score":standard[i],"classic":classic[i]})
    }).collect();

    let mut nadi_cancel = Vec::new();
    if nadi == 0.0 {
        if gs == bs && gn != bn { nadi_cancel.push("sameSignDifferentNakshatra"); }
        if gn == bn && gs != bs { nadi_cancel.push("sameNakshatraDifferentSign"); }
        if gn == bn && pada(groom_moon) != pada(bride_moon) {
            nadi_cancel.push("sameNakshatraDifferentPada");
        }
    }
    let mut bhakoot_cancel = Vec::new();
    if bhakoot == 0.0 {
        if groom_lord == bride_lord {
            bhakoot_cancel.push("sameSignLord");
        } else if india_primitives::natural_relation(groom_lord, bride_lord) == "friend"
            && india_primitives::natural_relation(bride_lord, groom_lord) == "friend" {
            bhakoot_cancel.push("friendlySignLords");
        }
    }
    Ok(json!({
        "rows":rows,
        "total":standard.iter().sum::<f64>(),
        "classicTotal":classic.iter().sum::<f64>(),
        "max":36,
        "doshas":[
            {"koota":"Nadi","present":nadi == 0.0,"cancel":nadi_cancel},
            {"koota":"Bhakoot","present":bhakoot == 0.0,"cancel":bhakoot_cancel},
        ],
    }))
}

/// Compute both chart Moons and return the original `build_ashtakoota` payload.
pub fn build_ashtakoota(params: &Value) -> Result<Value, String> {
    let request = params.as_object().ok_or("Ashtakoota request must be an object")?;
    let inner = request.get("inner").ok_or("Ashtakoota requires an inner chart")?;
    let outer = request.get("outer").ok_or("Ashtakoota requires an outer chart")?;
    let mode = india_kernel::normalize_ayanamsa(
        request.get("siderealAyanamsa").unwrap_or(&Value::Null),
    );
    let inner_moon = sidereal_moon(inner, &mode["key"])?;
    let outer_moon = sidereal_moon(outer, &mode["key"])?;
    let outer_is_male = request.get("maleSide").and_then(Value::as_str) == Some("outer");
    let (groom, bride) = if outer_is_male { (outer_moon, inner_moon) }
        else { (inner_moon, outer_moon) };
    let mut result = score(groom, bride)?;
    result["maleSide"] = json!(if outer_is_male { "outer" } else { "inner" });
    result["ayanamsa"] = mode["label"].clone();
    result["groomNakshatra"] = json!(nakshatra(groom) + 1);
    result["brideNakshatra"] = json!(nakshatra(bride) + 1);
    result["groomSign"] = json!(sign(groom));
    result["brideSign"] = json!(sign(bride));
    Ok(result)
}

fn sidereal_moon(chart: &Value, mode: &Value) -> Result<f64, String> {
    let mut args = chart.as_object().cloned().ok_or("Ashtakoota chart must be an object")?;
    // Reference IndiaChartKernel reads flat fields; nested options are ignored.
    args.remove("options");
    args.insert("tradition".into(), json!(false));
    args.insert("predictive".into(), json!(false));
    args.insert("zodiacal".into(), json!(1));
    args.insert("siderealMode".into(), mode.clone());
    let chart = india_kernel::compute_india_kernel(&Value::Object(args))?;
    chart.pointer("/chart/objects").and_then(Value::as_array)
        .and_then(|objects| objects.iter().find(|point| point["id"] == "Moon"))
        .and_then(|moon| moon["lon"].as_f64())
        .filter(|lon| lon.is_finite())
        .ok_or_else(|| "Ashtakoota could not compute the sidereal Moon".into())
}
