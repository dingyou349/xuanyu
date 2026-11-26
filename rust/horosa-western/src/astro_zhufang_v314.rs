//! v3.14 zhufang_arts: tropical Human Design and Hebrew spirit letters.
//! Astronomical inputs use the shared Swiss session and natal engine.
use horosa_ephe::{self as ephe, chart_parameters, EphemerisSession};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet};
use std::sync::OnceLock;

const FLAGS: i32 = ephe::SWIEPH | ephe::SPEED;
const SEVEN: [&str; 7] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
];
const SIGNS: [&str; 12] = [
    "Aries",
    "Taurus",
    "Gemini",
    "Cancer",
    "Leo",
    "Virgo",
    "Libra",
    "Scorpio",
    "Sagittarius",
    "Capricorn",
    "Aquarius",
    "Pisces",
];
const GATES: [u8; 64] = [
    41, 19, 13, 49, 30, 55, 37, 63, 22, 36, 25, 17, 21, 51, 42, 3, 27, 24, 2, 23, 8, 20, 16, 35,
    45, 12, 15, 52, 39, 53, 62, 56, 31, 33, 7, 4, 29, 59, 40, 64, 47, 6, 46, 18, 48, 57, 32, 50,
    28, 44, 1, 43, 14, 34, 9, 5, 26, 11, 10, 58, 38, 54, 61, 60,
];
const CHANNELS: [(u8, u8); 36] = [
    (1, 8),
    (2, 14),
    (3, 60),
    (4, 63),
    (5, 15),
    (6, 59),
    (7, 31),
    (9, 52),
    (10, 20),
    (10, 34),
    (10, 57),
    (11, 56),
    (12, 22),
    (13, 33),
    (16, 48),
    (17, 62),
    (18, 58),
    (19, 49),
    (20, 34),
    (20, 57),
    (21, 45),
    (23, 43),
    (24, 61),
    (25, 51),
    (26, 44),
    (27, 50),
    (28, 38),
    (29, 46),
    (30, 41),
    (32, 54),
    (34, 57),
    (35, 36),
    (37, 40),
    (39, 55),
    (42, 53),
    (47, 64),
];
const CENTERS: [(&str, &[u8]); 9] = [
    ("head", &[64, 61, 63]),
    ("ajna", &[47, 24, 4, 17, 43, 11]),
    ("throat", &[62, 23, 56, 35, 12, 45, 33, 8, 31, 20, 16]),
    ("g", &[7, 1, 13, 25, 46, 2, 15, 10]),
    ("heart", &[21, 40, 26, 51]),
    ("sacral", &[34, 5, 14, 29, 59, 9, 3, 42, 27]),
    ("solar", &[6, 37, 22, 36, 30, 55, 49]),
    ("spleen", &[48, 57, 44, 50, 32, 28, 18]),
    ("root", &[53, 60, 52, 19, 39, 41, 58, 38, 54]),
];
const HEBREW: [(&str, &str); 22] = [
    ("Aleph", "א"),
    ("Beth", "ב"),
    ("Gimel", "ג"),
    ("Daleth", "ד"),
    ("He", "ה"),
    ("Vav", "ו"),
    ("Zayin", "ז"),
    ("Cheth", "ח"),
    ("Teth", "ט"),
    ("Yod", "י"),
    ("Kaph", "כ"),
    ("Lamed", "ל"),
    ("Mem", "מ"),
    ("Nun", "נ"),
    ("Samekh", "ס"),
    ("Ayin", "ע"),
    ("Pe", "פ"),
    ("Tsade", "צ"),
    ("Qoph", "ק"),
    ("Resh", "ר"),
    ("Shin", "ש"),
    ("Tav", "ת"),
];

pub(crate) fn gate_line(lon: f64) -> (u8, u8) {
    let v = (lon - 302.0).rem_euclid(360.0);
    (
        GATES[(v / 5.625).floor() as usize % 64],
        ((v % 5.625) / 0.9375).floor().min(5.0) as u8 + 1,
    )
}
fn center(gate: u8) -> usize {
    CENTERS
        .iter()
        .position(|(_, gates)| gates.contains(&gate))
        .unwrap()
}
fn sun(ep: &EphemerisSession, jd: f64) -> Result<f64, String> {
    Ok(ep.planet(jd, 0, FLAGS)?[0])
}
fn design_jd(ep: &EphemerisSession, jd: f64) -> Result<f64, String> {
    let target = (sun(ep, jd)? - 88.0).rem_euclid(360.0);
    let (mut lo, mut hi) = (jd - 100.0, jd - 80.0);
    for _ in 0..60 {
        let mid = (lo + hi) / 2.0;
        if (sun(ep, mid)? - target + 540.0).rem_euclid(360.0) - 180.0 > 0.0 {
            hi = mid;
        } else {
            lo = mid;
        }
    }
    Ok((lo + hi) / 2.0)
}
fn activations(ep: &EphemerisSession, jd: f64, true_node: bool) -> Result<Vec<Value>, String> {
    let mut positions = BTreeMap::new();
    for (id, body) in [
        ("Sun", 0),
        ("Moon", 1),
        ("Mercury", 2),
        ("Venus", 3),
        ("Mars", 4),
        ("Jupiter", 5),
        ("Saturn", 6),
        ("Uranus", 7),
        ("Neptune", 8),
        ("Pluto", 9),
    ] {
        positions.insert(id, ep.planet(jd, body, FLAGS)?[0]);
    }
    positions.insert("Earth", (positions["Sun"] + 180.0).rem_euclid(360.0));
    let node = ep.planet(jd, if true_node { 11 } else { 10 }, FLAGS)?[0];
    positions.insert("North Node", node);
    positions.insert("South Node", (node + 180.0).rem_euclid(360.0));
    Ok([
        "Sun",
        "Earth",
        "North Node",
        "South Node",
        "Moon",
        "Mercury",
        "Venus",
        "Mars",
        "Jupiter",
        "Saturn",
        "Uranus",
        "Neptune",
        "Pluto",
    ]
    .iter()
    .map(|id| {
        let lon = positions[id];
        let (gate, line) = gate_line(lon);
        json!({"id":id,"lon":lon,"gate":gate,"line":line,"center":CENTERS[center(gate)].0})
    })
    .collect())
}
fn human_design(q: &Value) -> Result<Value, String> {
    let birth = chart_parameters::chart_time(q)?.jd;
    let true_node = match q.get("hdTrueNode") {
        None | Some(Value::Null) => true,
        Some(Value::Bool(v)) => *v,
        Some(Value::String(s)) => {
            ["1", "true", "yes", "on"].contains(&s.trim().to_lowercase().as_str())
        }
        Some(v) => v.as_f64().is_some_and(|v| v != 0.0),
    };
    let ep = EphemerisSession::new(None)?;
    let design_time = design_jd(&ep, birth)?;
    let personality = activations(&ep, birth, true_node)?;
    let design = activations(&ep, design_time, true_node)?;
    let gates: BTreeSet<u8> = personality
        .iter()
        .chain(&design)
        .map(|r| r["gate"].as_u64().unwrap() as u8)
        .collect();
    let channels: Vec<Value> = CHANNELS
        .iter()
        .filter(|(a, b)| gates.contains(a) && gates.contains(b))
        .map(
            |(a, b)| json!({"gates":[a,b],"centers":[CENTERS[center(*a)].0,CENTERS[center(*b)].0]}),
        )
        .collect();
    let edges: Vec<(usize, usize)> = CHANNELS
        .iter()
        .filter(|(a, b)| gates.contains(a) && gates.contains(b))
        .map(|(a, b)| (center(*a), center(*b)))
        .collect();
    let defined: BTreeSet<usize> = edges.iter().flat_map(|(a, b)| [*a, *b]).collect();
    let reachable = |start: usize| {
        let mut found = BTreeSet::new();
        let mut stack = vec![start];
        while let Some(n) = stack.pop() {
            if !found.insert(n) {
                continue;
            }
            for (a, b) in &edges {
                if *a == n {
                    stack.push(*b);
                }
                if *b == n {
                    stack.push(*a);
                }
            }
        }
        found
    };
    let motor_to_throat = defined.contains(&2)
        && [5, 4, 6, 8]
            .iter()
            .filter(|n| defined.contains(n))
            .any(|n| reachable(*n).contains(&2));
    let kind = if defined.is_empty() {
        "reflector"
    } else if defined.contains(&5) {
        if motor_to_throat {
            "manifestingGenerator"
        } else {
            "generator"
        }
    } else if motor_to_throat {
        "manifestor"
    } else {
        "projector"
    };
    let authority = if kind == "reflector" {
        "lunar"
    } else if defined.contains(&6) {
        "emotional"
    } else if defined.contains(&5) {
        "sacral"
    } else if defined.contains(&7) {
        "splenic"
    } else if defined.contains(&4) {
        "ego"
    } else if defined.contains(&3) {
        "self"
    } else {
        "mental"
    };
    let mut components = 0;
    let mut seen = BTreeSet::new();
    for node in &defined {
        if !seen.contains(node) {
            components += 1;
            seen.extend(reachable(*node));
        }
    }
    Ok(
        json!({"birthJd":birth,"designJd":design_time,"trueNode":true_node,"gates":gates,"channels":channels,
        "defined":defined.iter().map(|n|CENTERS[*n].0).collect::<Vec<_>>(),"type":kind,"authority":authority,
        "profile":[personality[0]["line"],design[0]["line"]],"cross":[personality[0]["gate"],personality[1]["gate"],design[0]["gate"],design[1]["gate"]],
        "definition":components,"personality":personality,"design":design}),
    )
}

pub(crate) fn letter_index(lon: f64, asc: f64) -> u8 {
    let index = (lon.floor() - asc.floor()).rem_euclid(360.0) % 22.0;
    if index == 0.0 {
        22
    } else {
        index as u8
    }
}
fn letter(index: u8) -> Value {
    let (name, glyph) = HEBREW[(index as usize - 1) % 22];
    json!({"index":index,"name":name,"glyph":glyph})
}
pub(crate) fn degree_almuten(lon: f64) -> (&'static str, i32) {
    static TABLES: OnceLock<Value> = OnceLock::new();
    let tables = TABLES.get_or_init(|| {
        serde_json::from_str(include_str!(
            "../resources/western-essential-original-tables.json"
        ))
        .unwrap()
    });
    let lon = lon.rem_euclid(360.0);
    let sign = SIGNS[(lon / 30.0).floor() as usize];
    let degree = lon % 30.0;
    let info = &tables["ESSENTIAL_DIGNITIES"][sign];
    let mut scores = [0; 7];
    let mut add = |name: &Value, value: i32| {
        if let Some(i) = SEVEN.iter().position(|p| name == *p) {
            scores[i] += value;
        }
    };
    add(&info["ruler"], 1);
    add(&info["exalt"][0], 1);
    for ruler in info["trip"].as_array().unwrap() {
        add(ruler, 1);
    }
    for row in tables["EGYPTIAN_TERMS"][sign].as_array().unwrap() {
        if row[1].as_f64().unwrap() <= degree && degree < row[2].as_f64().unwrap() {
            add(&row[0], 2);
            break;
        }
    }
    let mut best = 0;
    for i in 1..7 {
        if scores[i] > scores[best] {
            best = i;
        }
    }
    (SEVEN[best], scores[best])
}
fn spirit_names(q: &Value) -> Result<Value, String> {
    let mut params = q.clone();
    params["zodiacal"] = json!(0);
    let natal = crate::astro_engine::compute_western_chart(&params)?;
    let points = natal["chart"]["objects"]
        .as_array()
        .ok_or("灵名缺少本命星位")?;
    let position = |id: &str| {
        points
            .iter()
            .find(|point| point["id"] == id)
            .and_then(|point| point["lon"].as_f64())
            .ok_or_else(|| format!("灵名缺少{id}"))
    };
    let asc = position("Asc")?;
    let sun = position("Sun")?;
    let moon = position("Moon")?;
    let fortune = if natal["isDiurnal"] == true {
        (asc + moon - sun).rem_euclid(360.0)
    } else {
        (asc + sun - moon).rem_euclid(360.0)
    };
    let syzygy = crate::astro_predictive_original::prenatal_syzygy(
        &json!({"date":params["date"],"time":params["time"],"zone":params["zone"]}),
    )
    .ok()
    .and_then(|result| result["moonLon"].as_f64());
    let ibn: Vec<Value> = [
        ("Sun", Some(sun)),
        ("Moon", Some(moon)),
        ("Asc", Some(asc)),
        ("Fortune", Some(fortune)),
        ("Syzygy", syzygy),
    ]
    .iter()
    .map(|(id, lon)| {
        let value = lon.map(|lon| {
            letter(if *id == "Asc" {
                let n = asc.floor().rem_euclid(22.0) as u8;
                if n == 0 {
                    22
                } else {
                    n
                }
            } else {
                letter_index(lon, asc)
            })
        });
        json!({"id":id,"lon":lon,"letter":value})
    })
    .collect();
    let houses = natal["chart"]["houses"].as_array().ok_or("灵名缺少宫头")?;
    let house = |index: i32| {
        houses
            .iter()
            .find(|house| house["id"] == format!("House{index}"))
            .and_then(|house| house["lon"].as_f64())
            .ok_or("灵名缺少所选宫头")
    };
    let ruler = |index: i32| -> Result<Value, String> {
        let cusp = house(index)?;
        let (planet, score) = degree_almuten(cusp);
        let lon = position(planet)?;
        Ok(
            json!({"house":index,"cusp":cusp,"almuten":planet,"score":score,"lon":lon,"letter":letter(letter_index(lon,asc))}),
        )
    };
    let mut eleventh = ruler(11)?;
    eleventh.as_object_mut().unwrap().remove("house");
    let quadrant = q["spiritQuadrant"]
        .as_i64()
        .or_else(|| {
            q["spiritQuadrant"]
                .as_str()
                .and_then(|s| s.trim().parse().ok())
        })
        .or_else(|| q["spiritQuadrant"].as_f64().map(|n| n as i64))
        .filter(|n| (1..=3).contains(n))
        .unwrap_or(1) as i32;
    let mut rows = (0..4)
        .map(|i| ruler(quadrant + i * 3))
        .collect::<Result<Vec<_>, _>>()?;
    rows.sort_by_key(|row| -row["score"].as_i64().unwrap());
    Ok(json!({"asc":asc,"ibnEzra":ibn,"eleventh":eleventh,"quadrant":quadrant,"quadrantRows":rows}))
}

pub fn calculate(raw: &Value) -> Result<Value, String> {
    let mut q = chart_parameters::flatten_options(raw)?;
    if q["date"].as_str().unwrap_or("").trim().is_empty() {
        return Err("诸方需要真实出生日期".into());
    }
    let fields = q.as_object_mut().ok_or("诸方参数必须是对象")?;
    for (key, alias) in [("lat", "latitude"), ("lon", "longitude")] {
        if !fields.contains_key(key) {
            if let Some(value) = fields.get(alias).cloned() {
                fields.insert(key.into(), value);
            }
        }
    }
    for (key, value) in [
        ("time", json!("12:00:00")),
        ("zone", json!("+00:00")),
        ("lat", json!("0n00")),
        ("lon", json!("0e00")),
        ("hsys", json!(0)),
        ("zodiacal", json!(0)),
        ("tradition", json!(false)),
        ("predictive", json!(false)),
    ] {
        fields.entry(key).or_insert(value);
    }
    chart_parameters::chart_time(&q)?;
    // Reference permits either astronomical section to be unavailable while
    // preserving the other. Never fill a failed section with an earlier chart.
    Ok(json!({"humanDesign":human_design(&q).ok(),"spiritNames":spirit_names(&q).ok()}))
}
