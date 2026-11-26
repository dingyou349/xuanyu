//! Original Jyotish strength layers with explicit display and D1 dependencies.
use crate::india_basics as basics;
use crate::india_primitives as primitive;
use crate::india_varga as varga;
use horosa_ephe::{EphemerisSession, SWIEPH};
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;
use std::os::raw::{c_char, c_double, c_int};

extern "C" {
    fn swe_rise_trans(
        jd: c_double,
        body: c_int,
        star: *mut c_char,
        flags: c_int,
        rsmi: c_int,
        geo: *mut c_double,
        pressure: c_double,
        temperature: c_double,
        result: *mut c_double,
        error: *mut c_char,
    ) -> c_int;
    fn swe_time_equ(jd: c_double, result: *mut c_double, error: *mut c_char) -> c_int;
}
fn chart(data: &Value) -> &Value {
    data.get("chart").unwrap_or(data)
}
fn objects(data: &Value) -> Result<&Vec<Value>, String> {
    chart(data)["objects"]
        .as_array()
        .ok_or_else(|| "India chart objects must be an array".into())
}
fn object<'a>(data: &'a Value, id: &str) -> Option<&'a Value> {
    chart(data)["objects"]
        .as_array()?
        .iter()
        .find(|o| o["id"].as_str() == Some(id))
}
fn number(value: &Value) -> Result<f64, String> {
    primitive::source_number(value)
}
fn integer(value: &Value) -> Result<i64, String> {
    if let Some(n) = value.as_i64() {
        return Ok(n);
    }
    if let Some(s) = value.as_str() {
        return varga::parse_python_int(s).ok_or_else(|| "Invalid source integer".into());
    }
    let n = number(value)?;
    if !n.is_finite() || n < i64::MIN as f64 || n >= 9223372036854775808.0 {
        return Err("Source integer out of range".into());
    }
    Ok(n as i64)
}
// The source accepts arbitrary Python integers for cyclic houses and clamped
// segment indexes. Reduce their exact decimal digits before narrowing to i64.
fn integer_digits(value: &Value) -> Result<(bool, String), String> {
    let raw = if let Some(s) = value.as_str() {
        varga::normalize_python_numeric_string(s).ok_or("Invalid source integer")?
    } else if let Some(n) = value.as_i64() {
        n.to_string()
    } else if let Some(n) = value.as_u64() {
        n.to_string()
    } else {
        let n = number(value)?;
        if !n.is_finite() {
            return Err("Invalid source integer".into());
        }
        format!("{:.0}", n.trunc())
    };
    let negative = raw.starts_with('-');
    let digits = raw.strip_prefix(['-', '+']).unwrap_or(&raw);
    if digits.is_empty() || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return Err("Invalid source integer".into());
    }
    if value.is_string() && digits.len() > 4300 {
        return Err("Source integer text exceeds 4300 decimal digits".into());
    }
    Ok((negative, digits.to_string()))
}
fn integer_modulo(value: &Value, modulus: i64) -> Result<i64, String> {
    let (negative, digits) = integer_digits(value)?;
    let mut residue = 0;
    for digit in digits.bytes() {
        residue = (residue * 10 + i64::from(digit - b'0')) % modulus;
    }
    Ok(if negative {
        (-residue).rem_euclid(modulus)
    } else {
        residue
    })
}
fn integer_segment(value: &Value) -> Result<i64, String> {
    let (negative, digits) = integer_digits(value)?;
    if negative {
        return Ok(0);
    }
    let mut clamped = 0;
    for digit in digits.bytes() {
        clamped = (clamped * 10 + i64::from(digit - b'0')).min(2);
    }
    Ok(clamped)
}
fn truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64() != Some(0.0),
        Value::String(s) => !s.is_empty(),
        Value::Array(a) => !a.is_empty(),
        Value::Object(o) => !o.is_empty(),
    }
}
fn nget(value: &Value, key: &str, default: f64) -> Result<f64, String> {
    value.get(key).map(number).unwrap_or(Ok(default))
}
fn optional_number(value: &Value) -> Result<Option<f64>, String> {
    if value.is_null() {
        Ok(None)
    } else {
        number(value).map(Some)
    }
}
fn round(value: f64) -> f64 {
    primitive::round_decimal(value, 4)
}
fn sign_of_lon(lon: f64) -> &'static str {
    primitive::sign_at(primitive::floor_div(lon, 30.0) as i64)
}
fn house_number(obj: &Value) -> Option<i64> {
    obj["house"].as_str()?.strip_prefix("House")?.parse().ok()
}
fn sign(obj: &Value) -> Result<&str, String> {
    obj["sign"]
        .as_str()
        .ok_or_else(|| "India object has no sign".into())
}
fn planet_signs(data: &Value, planets: &[&str]) -> Result<Value, String> {
    let mut result = Map::new();
    for planet in planets {
        if let Some(obj) = object(data, planet) {
            result.insert((*planet).into(), json!(sign(obj)?));
        }
    }
    Ok(Value::Object(result))
}
fn planet_lons(data: &Value, planets: &[&str]) -> Result<Value, String> {
    let mut result = Map::new();
    for planet in planets {
        if let Some(obj) = object(data, planet) {
            result.insert((*planet).into(), json!(number(&obj["lon"])?));
        }
    }
    Ok(Value::Object(result))
}
const LORDS: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Saturn", "Jupiter",
];
const EXALT: [f64; 7] = [10.0, 33.0, 298.0, 165.0, 95.0, 357.0, 200.0];
const NATURAL: [f64; 7] = [
    60.0,
    60.0 * 6.0 / 7.0,
    60.0 * 2.0 / 7.0,
    60.0 * 3.0 / 7.0,
    60.0 * 4.0 / 7.0,
    60.0 * 5.0 / 7.0,
    60.0 / 7.0,
];
const DIG_HOUSE: [i64; 7] = [10, 4, 10, 1, 1, 4, 7];
const MEAN_SPEED: [f64; 7] = [0.9833, 13.1833, 0.5166, 0.9833, 0.0833, 0.9833, 0.0333];
const REQUIRED: [f64; 7] = [5.0, 6.0, 5.0, 7.0, 6.5, 5.5, 5.0];
const SAPTAVARGA: [i64; 7] = [1, 2, 3, 7, 9, 12, 30];
const WEEKDAY: [&str; 7] = primitive::SEVEN;
const CHALDEAN: [&str; 7] = [
    "Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon",
];
const WEIGHTS: [(&str, &[(i64, f64)]); 4] = [
    (
        "shadvarga",
        &[(1, 6.0), (2, 2.0), (3, 4.0), (9, 5.0), (12, 2.0), (30, 1.0)],
    ),
    (
        "saptavarga",
        &[
            (1, 5.0),
            (2, 2.0),
            (3, 3.0),
            (7, 2.5),
            (9, 4.5),
            (12, 2.0),
            (30, 1.0),
        ],
    ),
    (
        "dasavarga",
        &[
            (1, 3.0),
            (2, 1.5),
            (3, 1.5),
            (7, 1.5),
            (9, 1.5),
            (10, 1.5),
            (12, 1.5),
            (16, 1.5),
            (30, 1.5),
            (60, 5.0),
        ],
    ),
    (
        "shodasavarga",
        &[
            (1, 3.5),
            (2, 1.0),
            (3, 1.0),
            (4, 0.5),
            (7, 0.5),
            (9, 3.0),
            (10, 0.5),
            (12, 0.5),
            (16, 2.0),
            (20, 0.5),
            (24, 0.5),
            (27, 0.5),
            (30, 1.0),
            (40, 0.5),
            (45, 0.5),
            (60, 4.0),
        ],
    ),
];
fn seven_index(planet: &str) -> Option<usize> {
    primitive::SEVEN.iter().position(|p| *p == planet)
}
fn benefic(planet: &str) -> bool {
    ["Moon", "Mercury", "Jupiter", "Venus"].contains(&planet)
}
fn angular_separation(a: f64, b: f64) -> f64 {
    ((a - b + 180.0).rem_euclid(360.0) - 180.0).abs()
}
pub fn naisargika_bala(planet: &str) -> f64 {
    seven_index(planet).map(|i| NATURAL[i]).unwrap_or(0.0)
}
pub fn uchcha_bala(planet: &str, lon: f64) -> f64 {
    seven_index(planet)
        .map(|i| angular_separation(lon, (EXALT[i] + 180.0).rem_euclid(360.0)) / 3.0)
        .unwrap_or(0.0)
}
fn dignity_value(dignity: &str) -> f64 {
    match dignity {
        "moolatrikona" => 45.0,
        "own_sign" => 30.0,
        "adhimitra" => 22.5,
        "friend" => 15.0,
        "neutral" => 7.5,
        "enemy" => 3.75,
        "adhisatru" => 1.875,
        _ => 0.0,
    }
}
fn classify_dignity(
    planet: &str,
    sign: &str,
    degree: f64,
    signs: &Value,
    mt: bool,
) -> &'static str {
    let range = match planet {
        "Sun" => Some(("Leo", 0.0, 20.0)),
        "Moon" => Some(("Taurus", 4.0, 30.0)),
        "Mars" => Some(("Aries", 0.0, 12.0)),
        "Mercury" => Some(("Virgo", 16.0, 20.0)),
        "Jupiter" => Some(("Sagittarius", 0.0, 10.0)),
        "Venus" => Some(("Libra", 0.0, 15.0)),
        "Saturn" => Some(("Aquarius", 0.0, 20.0)),
        _ => None,
    };
    if mt
        && range
            .map(|(s, lo, hi)| s == sign && lo <= degree && degree <= hi)
            .unwrap_or(false)
    {
        return "moolatrikona";
    }
    if primitive::own_signs(planet).contains(&sign) {
        return "own_sign";
    }
    let Some(index) = primitive::SIGNS.iter().position(|s| *s == sign) else {
        return "own_sign";
    };
    let lord = LORDS[index];
    if lord == planet {
        return "own_sign";
    }
    match primitive::compound_relation(planet, lord, signs) {
        Some("adhimitra") => "adhimitra",
        Some("mitra") => "friend",
        Some("satru") => "enemy",
        Some("adhisatru") => "adhisatru",
        _ => "neutral",
    }
}
fn varga_dignity_at(
    planet: &str,
    lon: f64,
    signs: &Value,
    degree: Option<f64>,
    chartnum: i64,
    variants: &BTreeMap<i64, String>,
) -> &'static str {
    if chartnum == 1 {
        classify_dignity(
            planet,
            sign_of_lon(lon),
            degree.unwrap_or(lon.rem_euclid(30.0)),
            signs,
            true,
        )
    } else {
        let vlon =
            varga::varga_position(lon, chartnum, variants.get(&chartnum).map(String::as_str));
        classify_dignity(
            planet,
            sign_of_lon(vlon),
            vlon.rem_euclid(30.0),
            signs,
            false,
        )
    }
}
pub fn saptavargaja_dignity_map(
    planet: &str,
    lon: f64,
    signs: &Value,
    degree: Option<f64>,
    raw_variants: &Value,
) -> Value {
    let variants = varga::normalize_varga_variants(raw_variants);
    Value::Object(
        SAPTAVARGA
            .iter()
            .map(|v| {
                (
                    v.to_string(),
                    json!(varga_dignity_at(planet, lon, signs, degree, *v, &variants)),
                )
            })
            .collect(),
    )
}
pub fn saptavargaja_bala(dignities: &Value) -> Result<Value, String> {
    if !truthy(dignities) {
        return Ok(json!({"virupa":0.0,"pending":true}));
    }
    let values = dignities
        .as_object()
        .ok_or("Varga dignities must be an object")?;
    Ok(
        json!({"virupa":values.values().map(|v|dignity_value(v.as_str().unwrap_or(""))).sum::<f64>(),"pending":false}),
    )
}
pub fn vimsopaka_bala(
    planet: &str,
    lon: f64,
    signs: &Value,
    degree: Option<f64>,
    raw_variants: &Value,
) -> Value {
    let variants = varga::normalize_varga_variants(raw_variants);
    let mut result = Map::new();
    for (group, weights) in WEIGHTS {
        let mut total = 0.0;
        let mut charts = Map::new();
        for (v, weight) in weights {
            let dignity = varga_dignity_at(planet, lon, signs, degree, *v, &variants);
            let points = match dignity {
                "moolatrikona" | "own_sign" => 20.0,
                "adhimitra" => 18.0,
                "friend" => 15.0,
                "enemy" => 7.0,
                "adhisatru" => 5.0,
                _ => 10.0,
            };
            let contribution = *weight * points / 20.0;
            total += contribution;
            charts.insert(
                v.to_string(),
                json!({"dignity":dignity,"points":points,"contribution":round(contribution)}),
            );
        }
        result.insert(
            group.into(),
            json!({"total":round(total),"max":20,"perChart":charts,"scale":"bphs_20_18_15_10_7_5"}),
        );
    }
    Value::Object(result)
}
fn navamsa_sign(lon: f64) -> &'static str {
    let index = (primitive::floor_div(lon, 30.0) as i64).rem_euclid(12);
    let nav = primitive::segment_index(lon.rem_euclid(30.0), 30.0 / 9.0, 9);
    let start = index
        + match index % 3 {
            0 => 0,
            1 => 8,
            _ => 4,
        };
    primitive::sign_at(start + nav)
}
pub fn ojayugma_bala(planet: &str, lon: f64) -> f64 {
    if seven_index(planet).is_none() {
        return 0.0;
    }
    let even = ["Moon", "Venus"].contains(&planet);
    [sign_of_lon(lon), navamsa_sign(lon)]
        .into_iter()
        .filter(|s| primitive::is_odd(s) != even)
        .count() as f64
        * 15.0
}
pub fn kendradi_bala(house: i64) -> f64 {
    match (house.rem_euclid(3) - 1).rem_euclid(3) {
        0 => 60.0,
        1 => 30.0,
        _ => 15.0,
    }
}
pub fn drekkana_bala(planet: &str, degree: f64) -> f64 {
    let Some(index) = seven_index(planet) else {
        return 0.0;
    };
    let target = [0, 1, 0, 2, 0, 1, 2][index];
    if (primitive::floor_div(degree, 10.0) as i64).min(2) == target {
        15.0
    } else {
        0.0
    }
}
pub fn sthana_bala(
    planet: &str,
    lon: f64,
    degree: f64,
    house: i64,
    dignities: &Value,
) -> Result<Value, String> {
    let uc = uchcha_bala(planet, lon);
    let sv = saptavargaja_bala(dignities)?;
    let svv = number(&sv["virupa"])?;
    let oj = ojayugma_bala(planet, lon);
    let kd = kendradi_bala(house);
    let dk = drekkana_bala(planet, degree);
    Ok(
        json!({"uchcha":round(uc),"saptavargaja":round(svv),"saptavargajaPending":sv["pending"],
        "ojayugma":round(oj),"kendradi":round(kd),"drekkana":round(dk),"virupa":round(uc+svv+oj+kd+dk)}),
    )
}
pub fn dig_bala(planet: &str, house: i64) -> f64 {
    let Some(index) = seven_index(planet) else {
        return 0.0;
    };
    let h = (house.rem_euclid(12) - 1).rem_euclid(12) + 1;
    let weak = (DIG_HOUSE[index] + 5).rem_euclid(12) + 1;
    (h - weak).rem_euclid(12).min((weak - h).rem_euclid(12)) as f64 * 10.0
}
pub fn dig_weak_point(planet: &str, angles: &Value) -> Result<Option<f64>, String> {
    if !truthy(angles) || angles["asc"].is_null() || angles["mc"].is_null() {
        return Ok(None);
    }
    let Some(index) = seven_index(planet) else {
        return Ok(None);
    };
    let asc = number(&angles["asc"])?.rem_euclid(360.0);
    let mc = number(&angles["mc"])?.rem_euclid(360.0);
    let strong = match DIG_HOUSE[index] {
        1 => asc,
        4 => mc + 180.0,
        7 => asc + 180.0,
        _ => mc,
    };
    Ok(Some((strong + 180.0).rem_euclid(360.0)))
}
pub fn dig_bala_continuous(
    planet: &str,
    lon: Option<f64>,
    angles: &Value,
) -> Result<Option<f64>, String> {
    Ok(dig_weak_point(planet, angles)?
        .zip(lon)
        .map(|(weak, lon)| angular_separation(lon, weak) / 3.0))
}
pub fn nathonnatha_bala(planet: &str, fraction: f64) -> f64 {
    if planet == "Mercury" {
        return 60.0;
    }
    let day = (1.0 - (fraction.rem_euclid(1.0) - 0.5).abs() / 0.5) * 60.0;
    match planet {
        "Sun" | "Jupiter" | "Venus" => day,
        "Moon" | "Mars" | "Saturn" => 60.0 - day,
        _ => 0.0,
    }
}
pub fn paksha_bala(planet: &str, sun: f64, moon: f64, double: bool) -> f64 {
    let ben = angular_separation(sun, moon) / 180.0 * 60.0;
    let value = if benefic(planet) { ben } else { 60.0 - ben };
    value * if double && planet == "Moon" { 2.0 } else { 1.0 }
}
pub fn tribhaga_bala(planet: &str, day: bool, index: i64) -> Value {
    let lords = if day {
        ["Mercury", "Sun", "Saturn"]
    } else {
        ["Moon", "Venus", "Mars"]
    };
    json!({"virupa":if planet=="Jupiter"||planet==lords[index.clamp(0,2) as usize]{60.0}else{0.0},"pending":false})
}
pub fn hora_lord_at(weekday: i64, hour: i64) -> &'static str {
    let vara = WEEKDAY[weekday.rem_euclid(7) as usize];
    let start = CHALDEAN.iter().position(|p| *p == vara).unwrap() as i64;
    CHALDEAN[(start + hour).rem_euclid(7) as usize]
}
pub fn abda_masa_bala(planet: &str, year: Option<&str>, month: Option<&str>) -> Value {
    json!({"virupa":if year==Some(planet){15.0}else{0.0}+if month==Some(planet){30.0}else{0.0},
        "pending":year.is_none()||month.is_none()})
}
pub fn ayana_bala(planet: &str, decl: Option<f64>) -> Value {
    let Some(decl) = decl else {
        return json!({"virupa":0.0,"pending":true});
    };
    let sign = if ["Moon", "Saturn"].contains(&planet) {
        -1.0
    } else {
        1.0
    };
    let mut value = (24.0 + sign * decl) / 48.0 * 60.0;
    if planet == "Sun" {
        value *= 2.0;
    }
    json!({"virupa":value.clamp(0.0,120.0),"pending":false})
}
pub fn kala_bala(planet: &str, ctx: &Value) -> Result<Value, String> {
    let nn = nathonnatha_bala(planet, nget(ctx, "fractionFromMidnight", 0.5)?);
    let pk = paksha_bala(
        planet,
        nget(ctx, "sunLon", 0.0)?,
        nget(ctx, "moonLon", 0.0)?,
        true,
    );
    let tb = tribhaga_bala(
        planet,
        ctx.get("isDay").map(truthy).unwrap_or(true),
        ctx.get("tribhagaIndex")
            .map(integer_segment)
            .unwrap_or(Ok(0))?,
    );
    let va = if ctx["weekdayLord"].as_str() == Some(planet) {
        45.0
    } else {
        0.0
    };
    let ho = if ctx["horaLord"].as_str() == Some(planet) {
        60.0
    } else {
        0.0
    };
    let am = abda_masa_bala(planet, ctx["yearLord"].as_str(), ctx["monthLord"].as_str());
    let ay = ayana_bala(planet, optional_number(&ctx["declination"])?);
    let yu = nget(ctx, "yuddhaVirupa", 0.0)?;
    let tbv = number(&tb["virupa"])?;
    let amv = number(&am["virupa"])?;
    let ayv = number(&ay["virupa"])?;
    Ok(
        json!({"nathonnatha":round(nn),"paksha":round(pk),"tribhaga":round(tbv),"vara":round(va),"hora":round(ho),
        "abdaMasa":round(amv),"ayana":round(ayv),"yuddha":round(yu),"virupa":round(nn+pk+tbv+va+ho+amv+ayv+yu),
        "pending":truthy(&am["pending"])||truthy(&ay["pending"])||ctx["horaLord"].is_null()}),
    )
}
pub fn cheshta_bala(
    planet: &str,
    retro: bool,
    stationary: bool,
    speed: Option<f64>,
    mean: Option<f64>,
    previous: bool,
) -> Value {
    if ["Sun", "Moon"].contains(&planet) {
        return json!({"virupa":0.0,"state":"substitute","pending":false});
    }
    let (state, value) = if stationary {
        ("vikala", 15.0)
    } else if retro {
        if previous {
            ("anuvakra", 30.0)
        } else {
            ("vakra", 60.0)
        }
    } else if speed.is_none() || mean.is_none() || mean.unwrap() <= 0.0 {
        ("chara", 45.0)
    } else {
        let ratio = speed.unwrap() / mean.unwrap();
        if ratio >= 1.5 {
            ("atichara", 30.0)
        } else if ratio >= 1.0 {
            ("chara", 45.0)
        } else if ratio >= 0.85 {
            ("sama", 7.5)
        } else if ratio >= 0.5 {
            ("manda", 30.0)
        } else {
            ("mandatara", 15.0)
        }
    };
    json!({"virupa":value,"state":state,"pending":false})
}
fn drishti_general(a: f64) -> f64 {
    if a < 30.0 {
        0.0
    } else if a < 60.0 {
        (a - 30.0) / 2.0
    } else if a < 90.0 {
        a - 45.0
    } else if a < 120.0 {
        30.0 + (120.0 - a) / 2.0
    } else if a < 150.0 {
        150.0 - a
    } else if a < 180.0 {
        2.0 * (a - 150.0)
    } else if a < 300.0 {
        (300.0 - a) / 2.0
    } else {
        0.0
    }
}
pub fn sphuta_drishti(planet: &str, angle: f64) -> f64 {
    let a = angle.rem_euclid(360.0);
    match planet {
        "Saturn" if (30.0..60.0).contains(&a) => (a - 30.0) * 2.0,
        "Saturn" if (60.0..90.0).contains(&a) => 45.0 + (90.0 - a) / 2.0,
        "Saturn" if (240.0..270.0).contains(&a) => a - 210.0,
        "Saturn" if (270.0..300.0).contains(&a) => 2.0 * (300.0 - a),
        "Mars" | "Jupiter" if (90.0..120.0).contains(&a) => 45.0 + (a - 90.0) / 2.0,
        "Mars" | "Jupiter" if (120.0..150.0).contains(&a) => 2.0 * (150.0 - a),
        "Mars" if (180.0..210.0).contains(&a) => 60.0,
        "Mars" if (210.0..240.0).contains(&a) => 270.0 - a,
        "Jupiter" if (210.0..240.0).contains(&a) => 45.0 + (a - 210.0) / 2.0,
        "Jupiter" if (240.0..270.0).contains(&a) => 15.0 + 2.0 * (270.0 - a) / 3.0,
        _ => drishti_general(a),
    }
}
pub fn drik_bala(aspecting: &Value, target: Option<f64>) -> Result<Value, String> {
    if !truthy(aspecting) {
        return Ok(json!({"virupa":0.0,"pending":false}));
    }
    let rows = aspecting
        .as_array()
        .ok_or("Aspecting list must be an array")?;
    let mut net = 0.0;
    for row in rows {
        let planet = row[0].as_str().ok_or("Aspecting planet must be a string")?;
        let value = number(&row[1])?;
        let d = target
            .map(|lon| sphuta_drishti(planet, (lon - value).rem_euclid(360.0)))
            .unwrap_or(value);
        net += if benefic(planet) { d } else { -d };
    }
    Ok(json!({"virupa":round(net/4.0),"pending":false}))
}
pub fn ishta_kashta_phala(uchcha: f64, cheshta: f64, pending: bool) -> Value {
    let uc = uchcha.clamp(0.0, 60.0);
    let ch = cheshta.clamp(0.0, 60.0);
    json!({"ishta":round((uc*ch).sqrt()),"kashta":round(((60.0-uc)*(60.0-ch)).sqrt()),"pending":pending})
}
pub fn compute_shadbala(planet: &str, ctx: &Value) -> Result<Value, String> {
    let lon = nget(ctx, "lon", 0.0)?;
    let degree = nget(ctx, "signlon", lon.rem_euclid(30.0))?;
    let house = ctx
        .get("houseFromLagna")
        .map(|n| integer_modulo(n, 12))
        .unwrap_or(Ok(1))?;
    let dignities = if ctx["perVargaDignity"].is_null()
        && truthy(&ctx["planetSigns"])
        && seven_index(planet).is_some()
    {
        let d1lon = nget(ctx, "d1Lon", lon)?;
        let d1degree = optional_number(&ctx["d1Signlon"])?;
        saptavargaja_dignity_map(
            planet,
            d1lon,
            &ctx["planetSigns"],
            Some(d1degree.unwrap_or(d1lon.rem_euclid(30.0))),
            &ctx["vargaVariants"],
        )
    } else {
        ctx["perVargaDignity"].clone()
    };
    let sthana = sthana_bala(planet, lon, degree, house, &dignities)?;
    let continuous = dig_bala_continuous(planet, Some(lon), &ctx["angles"])?;
    let dig = continuous.unwrap_or_else(|| dig_bala(planet, house));
    let kala = kala_bala(planet, ctx)?;
    let cheshta = cheshta_bala(
        planet,
        truthy(&ctx["retrograde"]),
        truthy(&ctx["stationary"]),
        optional_number(&ctx["speed"])?,
        optional_number(&ctx["meanSpeed"])?,
        truthy(&ctx["enteredPrevSign"]),
    );
    let natural = naisargika_bala(planet);
    let drik = drik_bala(&ctx["aspecting"], optional_number(&ctx["lon"])?)?;
    let total = round(
        number(&sthana["virupa"])?
            + dig
            + number(&kala["virupa"])?
            + number(&cheshta["virupa"])?
            + natural
            + number(&drik["virupa"])?,
    );
    let rupas = round(total / 60.0);
    let required = seven_index(planet).map(|i| REQUIRED[i]);
    let ratio = required.map(|req| rupas / req);
    let pending = json!({"saptavargaja":sthana["saptavargajaPending"],"kala":kala["pending"],"cheshta":cheshta["pending"],"drik":drik["pending"]});
    let any = pending.as_object().unwrap().values().any(truthy);
    Ok(
        json!({"planet":planet,"sthana":sthana,"dig":round(dig),"digMethod":if continuous.is_some(){"continuous"}else{"house_step"},"kala":kala,"cheshta":cheshta,"naisargika":round(natural),"drik":drik,
        "totalVirupa":total,"rupas":rupas,"requiredRupas":required,"strengthRatio":ratio.map(round),"sufficient":ratio.map(|r|r>=1.0).unwrap_or(false),"pending":pending,"anyPending":any}),
    )
}
pub fn compute_all(contexts: &Value) -> Result<Value, String> {
    compute_all_with_yuddha(contexts, &Value::Null)
}
pub fn compute_all_with_yuddha(contexts: &Value, pairs: &Value) -> Result<Value, String> {
    let mut output = Map::new();
    let mut any = false;
    for planet in primitive::SEVEN {
        let Some(ctx) = contexts.get(planet).filter(|v| !v.is_null()) else {
            continue;
        };
        let mut result = compute_shadbala(planet, ctx)?;
        let ch = if planet == "Sun" {
            number(&result["kala"]["ayana"])? / 2.0
        } else if planet == "Moon" {
            paksha_bala(
                planet,
                nget(ctx, "sunLon", 0.0)?,
                nget(ctx, "moonLon", 0.0)?,
                false,
            )
        } else {
            number(&result["cheshta"]["virupa"])?
        };
        let ik = ishta_kashta_phala(
            number(&result["sthana"]["uchcha"])?,
            ch,
            truthy(&result["cheshta"]["pending"]),
        );
        result["ishta"] = ik["ishta"].clone();
        result["kashta"] = ik["kashta"].clone();
        result["ishtaKashta"] = ik;
        result["vimsopaka"] = (|| -> Result<Value, String> {
            let vl = ctx
                .get("d1Lon")
                .or_else(|| ctx.get("lon"))
                .ok_or("Missing D1 longitude")?;
            let vl = number(vl)?;
            let vd = optional_number(&ctx["d1Signlon"])?;
            Ok(vimsopaka_bala(
                planet,
                vl,
                &ctx["planetSigns"],
                Some(vd.unwrap_or(vl.rem_euclid(30.0))),
                &ctx["vargaVariants"],
            ))
        })()
        .unwrap_or(Value::Null);
        any = any || truthy(&result["anyPending"]);
        output.insert(planet.into(), result);
    }
    let mut applied = Vec::new();
    for pair in pairs.as_array().into_iter().flatten() {
        let (Some(winner), Some(loser)) = (pair["winner"].as_str(), pair["loser"].as_str()) else {
            continue;
        };
        let base = |p: &str| {
            output.get(p).map(|r| {
                r["sthana"]["virupa"].as_f64().unwrap()
                    + r["dig"].as_f64().unwrap()
                    + r["kala"]["virupa"].as_f64().unwrap()
                    - r["kala"]["yuddha"].as_f64().unwrap_or(0.0)
            })
        };
        let (Some(w), Some(l)) = (base(winner), base(loser)) else {
            continue;
        };
        let difference = (w - l).abs();
        for (planet, sign) in [(winner, 1.0), (loser, -1.0)] {
            let r = output.get_mut(planet).unwrap();
            let delta = sign * difference;
            r["kala"]["yuddha"] = json!(round(number(&r["kala"]["yuddha"])? + delta));
            r["kala"]["virupa"] = json!(round(number(&r["kala"]["virupa"])? + delta));
            let total = round(number(&r["totalVirupa"])? + delta);
            let rupas = round(total / 60.0);
            let ratio = r["requiredRupas"]
                .as_f64()
                .filter(|n| *n != 0.0)
                .map(|required| rupas / required);
            r["totalVirupa"] = json!(total);
            r["rupas"] = json!(rupas);
            r["strengthRatio"] = json!(ratio.map(round));
            r["sufficient"] = json!(ratio.is_some_and(|ratio| ratio >= 1.0));
        }
        applied.push(json!({"winner":winner,"loser":loser,"virupa":round(difference)}));
    }
    output.insert("yuddha".into(), json!(applied));
    output.insert("approximations".into(), json!([
        "Dig:连续式(与弱点角距÷3),弱点取上升 / 天顶 / 下降 / 天底经度;角点缺时回落按宫阶跃。",
        "Nathonnatha:按出生距当地视午夜(日没与次日出中点)的实际时长,12 小时满 60;极昼 / 极夜求不出日出日没时,视午夜改按视太阳时(经度 + 均时差)取。",
        "Abda/Masa:平太阳速度回推入白羊 / 入当前星座之日,取该吠陀日星期主(非 Kali 积日法)。",
        "Cheshta:八态查表(逆 / 反退 / 留 / 缓 / 更缓 / 平 / 速 / 超速),非 Cheshta Kendra 连续式;反退 = 逆行且已退回逆行起点的前一座。",
        "Yuddha:Raman 口径(交战两星 Sthana+Dig+Kala 之差加胜者、扣败者),不除视圆面直径差。"
    ]));
    output.insert("anyPending".into(), json!(any));
    output.insert("method".into(), json!("six_source"));
    output.insert("note".into(),json!("六源六力(Sthana/Dig/Kala/Cheshta/Naisargika/Drik):Saptavargaja 七盘尊贵档累加、Tribhaga 段主、Ayana 赤纬式、Drik 分段虚拉为标准式;Dig / Nathonnatha / Abda·Masa / Cheshta / Yuddha 的近似口径逐条列于 approximations。主曜缺时对应子项 pending 计 0。"));
    Ok(Value::Object(output))
}

fn exalted(dignity: Option<&str>) -> bool {
    matches!(dignity, Some("deep_exaltation" | "exaltation"))
}
fn own_like(dignity: Option<&str>) -> bool {
    matches!(dignity, Some("moolatrikona" | "own_sign"))
}
pub fn jagradadi_avastha(dignity: Option<&str>, relation: Option<&str>) -> Value {
    let (key, label, power, index) = if exalted(dignity) || own_like(dignity) {
        ("Jagrita", "警觉", "full", 1)
    } else if dignity == Some("debilitation") || relation == Some("enemy") {
        ("Sushupta", "睡", "weak", 3)
    } else {
        ("Swapna", "梦", "mid", 2)
    };
    json!({"key":key,"label":label,"power":power,"index":index})
}
pub fn deeptadi_avastha(
    dignity: Option<&str>,
    relation: Option<&str>,
    combust: bool,
    conjunct_malefic: bool,
    in_malefic_sign: bool,
    compound: Option<&str>,
) -> Value {
    deeptadi_avastha_with_rule(
        dignity,
        relation,
        combust,
        conjunct_malefic,
        in_malefic_sign,
        compound,
        "malefic_sign",
    )
}
pub fn deeptadi_avastha_with_rule(
    dignity: Option<&str>,
    relation: Option<&str>,
    combust: bool,
    conjunct_malefic: bool,
    in_malefic_sign: bool,
    compound: Option<&str>,
    khala_rule: &str,
) -> Value {
    let (key, label, index) = if exalted(dignity) {
        ("Deepta", "明耀", 1)
    } else if own_like(dignity) {
        ("Swastha", "安住", 2)
    } else if khala_rule == "debilitation" && dignity == Some("debilitation") {
        ("Khala", "凶恶", 8)
    } else if compound == Some("adhimitra") {
        ("Mudita", "欢喜", 3)
    } else if compound == Some("mitra") || (compound.is_none() && relation == Some("friend")) {
        ("Saanta", "安详", 4)
    } else if combust {
        ("Kopita", "愤激", 9)
    } else if conjunct_malefic {
        ("Vikala", "残损", 7)
    } else if in_malefic_sign && khala_rule != "debilitation" {
        ("Khala", "凶恶", 8)
    } else if matches!(compound, Some("satru" | "adhisatru"))
        || (compound.is_none() && relation == Some("enemy"))
    {
        ("Duhkhita", "苦恼", 6)
    } else {
        ("Deena", "困弱", 5)
    };
    json!({"key":key,"label":label,"index":index})
}
pub fn lajjitadi_avastha(
    house: Option<i64>,
    dignity: Option<&str>,
    sign: Option<&str>,
    conjuncts: &Value,
    malefic_aspect: bool,
    combust: bool,
) -> Value {
    let has = |planets: &[&str]| {
        conjuncts
            .as_array()
            .map(|rows| {
                rows.iter()
                    .any(|v| v.as_str().map(|p| planets.contains(&p)).unwrap_or(false))
            })
            .unwrap_or(false)
    };
    let mut result = Vec::new();
    let mut add = |key: &str, label: &str, en: &str, nature: &str| {
        result.push(json!({"key":key,"label":label,"en":en,"nature":nature}))
    };
    if house == Some(5) && has(&["Sun", "Saturn", "Mars", "North Node", "South Node"]) {
        add("lajjita", "羞", "Lajjita", "bad");
    }
    if exalted(dignity) || dignity == Some("moolatrikona") {
        add("garvita", "傲", "Garvita", "good");
    }
    if dignity == Some("debilitation") {
        add("kshudita", "饥", "Kshudita", "bad");
    }
    if matches!(sign, Some("Cancer" | "Scorpio" | "Pisces")) && malefic_aspect {
        add("trishita", "渴", "Trishita", "bad");
    }
    if dignity == Some("own_sign") || has(&["Jupiter", "Venus"]) {
        add("mudita", "喜", "Mudita", "good");
    }
    if combust && malefic_aspect {
        add("kshobhita", "扰", "Kshobhita", "bad");
    }
    json!(result)
}
const SAYANADI: [(&str, &str); 12] = [
    ("Sayana", "卧"),
    ("Upavesana", "坐"),
    ("Netrapaani", "揉眼"),
    ("Prakaasana", "发光"),
    ("Gamana", "行进"),
    ("Aagamana", "归来"),
    ("Sabhaa", "在会"),
    ("Aagama", "到来"),
    ("Bhojana", "进食"),
    ("Nriyalipsaa", "欲舞"),
    ("Kautuka", "热切"),
    ("Nidraa", "眠"),
];
const NAME_VALUES: [i64; 27] = [
    1, 1, 1, 4, 2, 1, 3, 3, 1, 2, 3, 3, 5, 5, 4, 1, 1, 2, 2, 3, 3, 3, 1, 3, 3, 3, 4,
];
pub fn sayanadi_avastha(
    nak: Option<i64>,
    planet: Option<&str>,
    nav: Option<i64>,
    moon: Option<i64>,
    ghati: Option<i64>,
    lagna: Option<i64>,
) -> Value {
    let ordinal = planet.and_then(|p| {
        primitive::JYOTISH_PLANETS
            .iter()
            .position(|x| *x == p)
            .map(|i| i as i64 + 1)
            .or_else(|| match p {
                "Rahu" => Some(8),
                "Ketu" => Some(9),
                _ => None,
            })
    });
    let (Some(c), Some(p), Some(a), Some(m), Some(g), Some(l)) =
        (nak, ordinal, nav, moon, ghati, lagna)
    else {
        return Value::Null;
    };
    if !(1..=27).contains(&c) {
        return Value::Null;
    }
    let index = (c * p * a + m + g + l - 1).rem_euclid(12) + 1;
    let (state, label) = SAYANADI[(index - 1) as usize];
    let adjustment = match p {
        1 | 5 => 5,
        2 | 3 => 2,
        4 | 6 | 7 => 3,
        _ => 4,
    };
    let t = (index * index + NAME_VALUES[(c - 1) as usize]).rem_euclid(12);
    let (activity, activity_label) = match (t + adjustment).rem_euclid(3) {
        2 => ("cheshta", "活跃(全效)"),
        1 => ("drishti", "中等(半效)"),
        _ => ("vicheshta", "微弱(微效)"),
    };
    json!({"key":"sayanadi","label":"活动态","index":index,"stateKey":state,"stateLabel":label,"activity":activity,"activityLabel":activity_label})
}
pub fn naisargika_karaka(house: i64) -> Result<&'static str, String> {
    let values = [
        "Sun", "Jupiter", "Mars", "Moon", "Jupiter", "Mars", "Venus", "Saturn", "Jupiter",
        "Mercury", "Jupiter", "Saturn",
    ];
    if !(1..=12).contains(&house) {
        return Err("house must be 1-12".into());
    }
    Ok(values[(house - 1) as usize])
}
pub fn naisargika_karaka_table() -> Value {
    Value::Object(
        (1..=12)
            .map(|h| (h.to_string(), json!(naisargika_karaka(h).unwrap())))
            .collect(),
    )
}
pub fn sthira_karaka() -> Value {
    json!([
        {"key":"pitri","label":"父","candidates":["Sun","Venus"]},
        {"key":"matri","label":"母","candidates":["Moon","Mars"]},
        {"key":"sahaja","label":"弟妹/连襟妯娌","planet":"Mars"},
        {"key":"matrula","label":"母系亲","planet":"Mercury"},
        {"key":"putra","label":"夫/子/父系","planet":"Jupiter"},
        {"key":"kalatra","label":"妻/岳家/母系祖","planet":"Venus"},
        {"key":"jyeshtha","label":"兄姐","planet":"Saturn"}
    ])
}
pub fn bhava_dig_bala_for_sign(sign: Option<&str>, house: Option<i64>) -> f64 {
    let full = match sign {
        Some("Aries" | "Taurus" | "Leo") => 10,
        Some("Gemini" | "Virgo" | "Libra" | "Sagittarius" | "Aquarius") => 1,
        Some("Cancer" | "Capricorn" | "Pisces") => 4,
        Some("Scorpio") => 7,
        _ => return 0.0,
    };
    let dist = house.map(|h| (h - full).abs().rem_euclid(12)).unwrap_or(0);
    let dist = dist.min(12 - dist);
    round(60.0 * (1.0 - dist as f64 / 6.0))
}
fn planet_total(planet: Option<&str>, shadbala: &Value) -> Option<f64> {
    let planet = planet?;
    shadbala.get(planet)?.as_object()?;
    let value = shadbala[planet].get("totalVirupa")?;
    if value.is_null() {
        None
    } else {
        number(value).ok()
    }
}
pub fn bhava_bala(input: &Value) -> Result<Value, String> {
    let lagna = input["lagna_sign"].as_str();
    let mut lords: BTreeMap<i64, Option<String>> = BTreeMap::new();
    let mut signs: BTreeMap<i64, Option<String>> = BTreeMap::new();
    let base = lagna.map(primitive::index_of).unwrap_or(0) as i64;
    if truthy(&input["house_lords"]) {
        for (h, p) in input["house_lords"]
            .as_object()
            .ok_or("House lords must be an object")?
        {
            let house = h.parse::<i64>().map_err(|_| "Invalid house key")?;
            lords.insert(house, p.as_str().map(str::to_owned));
        }
        if lagna.is_some() {
            for h in 1..=12 {
                signs.insert(h, Some(primitive::sign_at(base + h - 1).into()));
            }
        } else {
            for (h, p) in &lords {
                signs.insert(
                    *h,
                    p.as_deref()
                        .and_then(|p| LORDS.iter().position(|l| *l == p))
                        .map(|i| primitive::SIGNS[i].into()),
                );
            }
        }
    } else if lagna.is_some() {
        for h in 1..=12 {
            let s = primitive::sign_at(base + h - 1);
            signs.insert(h, Some(s.into()));
            lords.insert(h, Some(LORDS[primitive::index_of(s)].into()));
        }
    } else {
        return Ok(
            json!({"available":false,"houses":[],"note":"缺 house_lords 且缺 lagna_sign，无法定宫主/宫起点。"}),
        );
    }
    let mut occupancy: BTreeMap<i64, Vec<String>> = (1..=12).map(|h| (h, Vec::new())).collect();
    if truthy(&input["house_occupancy"]) {
        for (h, planets) in input["house_occupancy"]
            .as_object()
            .ok_or("House occupancy must be an object")?
        {
            let h = h.parse().map_err(|_| "Invalid house key")?;
            let planets = if truthy(planets) {
                planets
                    .as_array()
                    .ok_or("Occupants must be an array")?
                    .iter()
                    .map(|v| {
                        v.as_str()
                            .map(str::to_owned)
                            .ok_or("Occupant must be a string")
                    })
                    .collect::<Result<Vec<_>, _>>()?
            } else {
                Vec::new()
            };
            occupancy.insert(h, planets);
        }
    } else if !input["planet_signs"].is_null() && lagna.is_some() {
        for (planet, sign) in input["planet_signs"]
            .as_object()
            .ok_or("Planet signs must be an object")?
        {
            if seven_index(planet).is_some() {
                let h = (primitive::index_of(sign.as_str().unwrap_or("")) as i64 - base)
                    .rem_euclid(12)
                    + 1;
                occupancy.get_mut(&h).unwrap().push(planet.clone());
            }
        }
    }
    let provided = truthy(&input["house_cusps"]);
    let mut cusps: BTreeMap<i64, f64> = BTreeMap::new();
    if provided {
        for (h, cusp) in input["house_cusps"]
            .as_object()
            .ok_or("House cusps must be an object")?
        {
            if !cusp.is_null() {
                cusps.insert(h.parse().map_err(|_| "Invalid house key")?, number(cusp)?);
            }
        }
    } else {
        for (h, s) in &signs {
            if let Some(s) = s {
                cusps.insert(*h, primitive::index_of(s) as f64 * 30.0 + 15.0);
            }
        }
    }
    let shadbala = &input["planet_shadbala"];
    let has_lons = truthy(&input["planet_lons"]);
    let mut houses = Vec::new();
    let mut any = false;
    for h in 1..=12 {
        let lord = lords.get(&h).and_then(|v| v.as_deref());
        let sign = signs.get(&h).and_then(|v| v.as_deref());
        let adhip = planet_total(lord, shadbala);
        let adhip_pending = adhip.is_none();
        let dig = bhava_dig_bala_for_sign(sign, Some(h));
        let (raw, pending) = if has_lons && cusps.contains_key(&h) {
            let mut net = 0.0;
            for (p, lon) in input["planet_lons"]
                .as_object()
                .ok_or("Planet longitudes must be an object")?
            {
                if seven_index(p).is_some() && !lon.is_null() {
                    let d = sphuta_drishti(p, (cusps[&h] - number(lon)?).rem_euclid(360.0));
                    net += if benefic(p) { d } else { -d };
                }
            }
            (net / 4.0, !provided)
        } else {
            (0.0, true)
        };
        let mut occupant_bala = 0.0;
        let mut occupants = Vec::new();
        for p in &occupancy[&h] {
            if let Some(total) = planet_total(Some(p), shadbala) {
                occupant_bala += total;
                occupants.push(p.clone());
            }
        }
        let adhip = round(adhip.unwrap_or(0.0));
        let dig = round(dig);
        let drishti = round(raw.max(0.0));
        let occupant_bala = round(occupant_bala);
        let total = round(adhip + dig + drishti + occupant_bala);
        any = any || adhip_pending || pending;
        houses.push(json!({"house":h,"sign":sign,"lord":lord,"bhavadhipatiBala":adhip,"bhavaDigBala":dig,
            "bhavaDrishtiBala":drishti,"bhavaDrishtiRaw":round(raw),"occupantBala":occupant_bala,"occupants":occupants,
            "totalVirupa":total,"rupas":round(total/60.0),"pending":{"bhavadhipati":adhip_pending,"drishti":pending},"anyPending":adhip_pending||pending}));
    }
    let mut order = (0..12).collect::<Vec<_>>();
    order.sort_by(|a, b| {
        houses[*b]["totalVirupa"]
            .as_f64()
            .unwrap()
            .partial_cmp(&houses[*a]["totalVirupa"].as_f64().unwrap())
            .unwrap()
    });
    for (rank, index) in order.iter().enumerate() {
        houses[*index]["rank"] = json!(rank + 1);
    }
    let mut weakest = 0;
    for h in 1..12 {
        if houses[h]["totalVirupa"].as_f64() < houses[weakest]["totalVirupa"].as_f64() {
            weakest = h;
        }
    }
    let note="四源宫力(宫主力 Bhavadhipati + 宫方位力 Bhava Dig + 宫受视力 Bhava Drishti + 居宫星力 Occupant)。受视净受凶相位时计 0。";
    Ok(
        json!({"available":true,"strongest":order[0]+1,"weakest":weakest+1,"houses":houses,
        "cuspMode":if provided{"provided"}else{"wholeSignMid"},"anyPending":any,
        "note":format!("{note}{}",if provided{""}else{"未传真实宫始度，受视以整宫制宫中点(星座起点+15°)近似，标 pending 待真实 cusp 精算。"})}),
    )
}

struct BirthTime {
    jd: f64,
    lat: f64,
    lon: f64,
    zone: f64,
}
impl BirthTime {
    fn from(data: &Value) -> Result<Self, String> {
        Ok(Self {
            jd: number(&chart(data)["date"]["jd"])?,
            lat: number(&chart(data)["geo"]["lat"])?,
            lon: number(&chart(data)["geo"]["lon"])?,
            zone: number(&chart(data)["date"]["utcoffset"]["value"])?,
        })
    }
    fn transit(&self, _session: &EphemerisSession, jd: f64, rise: bool) -> Result<f64, String> {
        let mut geo = [self.lon, self.lat, 0.0];
        let mut output = [0.0; 10];
        let mut error = [0 as c_char; 256];
        // SAFETY: a live session guards Swiss state; no fixed star is passed,
        // and every C input/output buffer has the documented size.
        let status = unsafe {
            swe_rise_trans(
                jd,
                0,
                std::ptr::null_mut(),
                SWIEPH,
                if rise { 1 } else { 2 },
                geo.as_mut_ptr(),
                0.0,
                0.0,
                output.as_mut_ptr(),
                error.as_mut_ptr(),
            )
        };
        if status == -1 || status < -2 || !output[0].is_finite() {
            return Err("Swiss solar transit failed".into());
        }
        // The reference accepts status -2 and its returned JD zero, including
        // polar day/night; treating it differently changes original outputs.
        Ok(output[0])
    }
    fn day_window(&self) -> Result<(bool, f64, f64, f64, f64), String> {
        let session = EphemerisSession::new(None)?;
        let sunrise = self.transit(&session, self.jd - 1.0, true)?;
        let sunset = self.transit(&session, sunrise, false)?;
        let next_sunrise = self.transit(&session, sunset, true)?;
        let previous_sunset = self.transit(&session, sunrise - 1.0, false)?;
        if !(previous_sunset < sunrise && sunrise < sunset && sunset < next_sunrise) {
            return Err("Bad Vedic day window".into());
        }
        Ok((
            sunrise <= self.jd && self.jd < sunset,
            sunrise,
            sunset,
            next_sunrise,
            previous_sunset,
        ))
    }
    fn apparent_unnata(&self) -> Result<f64, String> {
        let _session = EphemerisSession::new(None)?;
        let mut equation = 0.0;
        let mut error = [0 as c_char; 256];
        // SAFETY: the session guards Swiss mutable state and both buffers
        // follow the documented equation-of-time FFI contract.
        if unsafe { swe_time_equ(self.jd, &mut equation, error.as_mut_ptr()) } < 0 {
            return Err("Equation of time failed".into());
        }
        let fraction = (self.jd + 0.5 + self.lon / 360.0 + equation).rem_euclid(1.0);
        Ok(fraction.min(1.0 - fraction).min(0.5))
    }
    fn time_context(&self, day: bool) -> Result<(i64, f64, Option<i64>), String> {
        let Ok((_, sunrise, sunset, next_sunrise, previous_sunset)) = self.day_window() else {
            return Ok((0, self.apparent_unnata().unwrap_or(0.5), None));
        };
        let day_length = sunset - sunrise;
        let night_length = next_sunrise - sunset;
        let fraction = if day {
            (self.jd - sunrise) / day_length
        } else {
            (self.jd - sunset) / night_length
        };
        let hora = if day {
            (fraction * 12.0) as i64
        } else {
            12 + (fraction * 12.0) as i64
        };
        let segment = (fraction.clamp(0.0, 0.999999) * 3.0) as i64;
        let m_previous = (previous_sunset + sunrise) / 2.0;
        let m_next = (sunset + next_sunrise) / 2.0;
        let unnata = (self.jd - m_previous)
            .abs()
            .min((self.jd - m_next).abs())
            .min(0.5);
        Ok((segment.min(2), unnata, Some(hora.clamp(0, 23))))
    }
    fn sayanadi_ghati(&self) -> Result<i64, String> {
        let session = EphemerisSession::new(None)?;
        let sunrise = self.transit(&session, self.jd - 1.0, true)?;
        let elapsed = (self.jd - sunrise) * 1440.0;
        Ok(primitive::floor_div(elapsed, 24.0) as i64 + 1)
    }
}
fn shadbala_time_context(display: &Value, day: bool) -> (i64, f64, Option<i64>) {
    BirthTime::from(display)
        .and_then(|context| context.time_context(day))
        .unwrap_or((0, 0.5, None))
}
fn sayanadi_ghati(d1: &Value) -> Option<i64> {
    BirthTime::from(d1)
        .and_then(|context| context.sayanadi_ghati())
        .ok()
}
fn weekday(display: &Value) -> Result<i64, String> {
    let birth = BirthTime::from(display)?;
    Ok(primitive::vedic_weekday(birth.jd, birth.lat, birth.lon, birth.zone).0)
}
fn abda_masa_lords(display: &Value, sun: f64) -> (Option<&'static str>, Option<&'static str>) {
    if let Ok(birth) = BirthTime::from(display) {
        let jd = birth.jd;
        let sun = sun.rem_euclid(360.0);
        let mean = 360.0 / 365.2422;
        let start = primitive::floor_div(sun, 30.0) as i64 as f64 * 30.0;
        let month_jd = jd - (sun - start) / mean;
        let year_jd = jd - sun / mean;
        let month = primitive::vedic_weekday(month_jd, birth.lat, birth.lon, birth.zone).0;
        let year = primitive::vedic_weekday(year_jd, birth.lat, birth.lon, birth.zone).0;
        (Some(WEEKDAY[year as usize]), Some(WEEKDAY[month as usize]))
    } else {
        (None, None)
    }
}
fn historical_shadbala(display: &Value) -> Result<Value, String> {
    let mut rows = Vec::new();
    for (index, planet) in primitive::SEVEN.iter().enumerate() {
        let Some(obj) = object(display, planet) else {
            continue;
        };
        let degree = number(&obj["signlon"])?;
        let dignity = basics::dignity(planet, sign(obj)?, degree);
        let house = house_number(obj);
        let dig = if let Some(house) = house.filter(|h| *h != 0) {
            let target = DIG_HOUSE[index];
            let distance = (house - target)
                .rem_euclid(12)
                .min((target - house).rem_euclid(12));
            (60 - distance * 10).max(0) as f64
        } else {
            0.0
        };
        let chesta = if obj["movedir"].as_str() == Some("Retrograde") {
            45.0
        } else {
            30.0
        };
        let sthana = match dignity {
            "deep_exaltation" => 60.0,
            "exaltation" => 55.0,
            "moolatrikona" => 50.0,
            "own_sign" => 45.0,
            "debilitation" => 15.0,
            _ => 30.0,
        };
        let natural = [60.0, 51.0, 17.0, 26.0, 34.0, 43.0, 9.0][index];
        let total = sthana + dig + chesta + natural;
        let uchcha = obj
            .get("lon")
            .filter(|v| !v.is_null())
            .map(number)
            .transpose()?
            .map(|lon| {
                let debil = (EXALT[index] + 180.0).rem_euclid(360.0);
                let d = (lon.rem_euclid(360.0) - debil).abs();
                round(d.min(360.0 - d) / 3.0)
            });
        let ik = uchcha.map(|uc| ishta_kashta_phala(uc, chesta, false));
        rows.push(json!({"id":planet,"label":basics::planet_label(planet),"sthana":sthana,"dig":dig,"chesta":chesta,"naisargika":natural,
            "uchchaBala":uchcha,"ishta":ik.as_ref().map(|ik|ik["ishta"].clone()),"kashta":ik.as_ref().map(|ik|ik["kashta"].clone()),
            "totalVirupa":total,"totalRupa":primitive::round_decimal(total/60.0,2),"dignity":dignity,"house":house}));
    }
    rows.sort_by(|a, b| {
        b["totalVirupa"]
            .as_f64()
            .unwrap()
            .partial_cmp(&a["totalVirupa"].as_f64().unwrap())
            .unwrap()
    });
    Ok(
        json!({"available":!rows.is_empty(),"method":"structured_rule_estimate_from_Horosa_D1",
        "note":"Uses Horosa chart JSON positions only; replaceable with full BPHS component formulas in the same isolated layer.","planets":rows}),
    )
}
fn chart_shadbala_bphs(display: &Value, params: &Value, d1: &Value) -> Result<Value, String> {
    let sun = object(d1, "Sun")
        .map(|o| number(&o["lon"]))
        .transpose()?
        .unwrap_or(0.0);
    let moon = object(d1, "Moon")
        .map(|o| number(&o["lon"]))
        .transpose()?
        .unwrap_or(0.0);
    let day = BirthTime::from(d1)
        .and_then(|b| b.day_window())
        .map(|win| win.0)
        .unwrap_or_else(|_| chart(d1).get("isDiurnal").map(truthy).unwrap_or(true));
    let vara = basics::compute_india_basic_method("panchanga", display, params, Some(d1))
        .ok()
        .and_then(|p| p["vara"]["lord"]["id"].as_str().map(str::to_owned));
    let signs = planet_signs(d1, &primitive::SEVEN)?;
    let d1lons = planet_lons(d1, &primitive::SEVEN)?;
    let (segment, midnight, hora_seq) = shadbala_time_context(d1, day);
    let hora = hora_seq
        .map(|seq| weekday(d1).map(|day| hora_lord_at(day, seq)))
        .transpose()?;
    let (year, month) = abda_masa_lords(d1, sun);
    let angles = object(display, "Asc")
        .zip(object(display, "MC"))
        .and_then(|(asc, mc)| number(&asc["lon"]).ok().zip(number(&mc["lon"]).ok()))
        .map(|(asc, mc)| json!({"asc":asc,"mc":mc}));
    let variants = varga::normalize_varga_variants(&params["vargaVariant"]);
    let variants = Value::Object(
        variants
            .into_iter()
            .map(|(v, name)| (v.to_string(), json!(name)))
            .collect(),
    );
    let mut contexts = Map::new();
    for (index, planet) in primitive::SEVEN.iter().enumerate() {
        let Some(obj) = object(display, planet) else {
            continue;
        };
        let lon = number(&obj["lon"])?;
        let d1lon = d1lons[*planet].as_f64().unwrap_or(lon);
        let aspects = primitive::SEVEN
            .iter()
            .filter(|p| *p != planet)
            .filter_map(|p| {
                object(display, p).map(|obj| json!([p, obj.get("lon").unwrap_or(&json!(0.0))]))
            })
            .collect::<Vec<_>>();
        let d1_obj = object(d1, planet).unwrap_or(obj);
        let entered_previous = entered_prev_sign(d1, params, planet).unwrap_or(false);
        contexts.insert((*planet).into(),json!({"lon":lon,"signlon":obj["signlon"],"houseFromLagna":house_number(obj),"angles":angles,
            "d1Lon":d1lon,"d1Signlon":d1lon.rem_euclid(30.0),"planetSigns":signs,"vargaVariants":variants,
            "sunLon":sun,"moonLon":moon,"isDay":day,"tribhagaIndex":segment,"fractionFromMidnight":midnight,
            "weekdayLord":vara,"horaLord":hora,"yearLord":year,"monthLord":month,"declination":d1_obj["decl"],
            "retrograde":obj["movedir"].as_str()==Some("Retrograde"),"stationary":obj["movedir"].as_str()==Some("Stationary"),
            "speed":nget(obj,"lonspeed",0.0)?.abs(),"meanSpeed":MEAN_SPEED[index],"enteredPrevSign":entered_previous,"aspecting":aspects}));
    }
    // The original wrapper catches failures of six-source aggregation.
    let war = basics::compute_india_basic_method("grahaYuddha", display, params, Some(d1))
        .unwrap_or(Value::Null);
    Ok(
        compute_all_with_yuddha(&Value::Object(contexts), &war["pairs"])
            .unwrap_or(json!({"available":false})),
    )
}
fn entered_prev_sign(d1: &Value, params: &Value, planet: &str) -> Result<bool, String> {
    let Some(obj) = object(d1, planet) else {
        return Ok(false);
    };
    if obj["movedir"].as_str() != Some("Retrograde") {
        return Ok(false);
    }
    let current = (primitive::floor_div(number(&obj["lon"])?, 30.0) as i64).rem_euclid(12);
    let jd = number(&chart(d1)["date"]["jd"])?;
    let ayanamsa = crate::india_kernel::normalize_ayanamsa(
        params
            .get("indiaAyanamsa")
            .or_else(|| params.get("ayanamsa"))
            .or_else(|| params.get("siderealMode"))
            .unwrap_or(&Value::Null),
    );
    let session = EphemerisSession::new(Some(horosa_ephe::SiderealMode {
        mode: ayanamsa["mode"].as_i64().unwrap() as i32,
        t0: 0.0,
        ayan_t0: 0.0,
    }))?;
    let body = match planet {
        "Sun" => 0,
        "Moon" => 1,
        "Mercury" => 2,
        "Venus" => 3,
        "Mars" => 4,
        "Jupiter" => 5,
        "Saturn" => 6,
        _ => return Ok(false),
    };
    for days in 1..=200 {
        let position = session.planet(
            jd - days as f64,
            body,
            SWIEPH | horosa_ephe::SPEED | horosa_ephe::SIDEREAL,
        )?;
        if position[3] > 0.0 {
            let stationary_sign = primitive::floor_div(position[0].rem_euclid(360.0), 30.0) as i64;
            return Ok(current == (stationary_sign - 1).rem_euclid(12));
        }
    }
    Ok(false)
}
fn planetary_strengths(display: &Value, params: &Value, d1: &Value) -> Result<Value, String> {
    let source_sign_index = |sign: &str| {
        primitive::SIGNS
            .iter()
            .position(|s| *s == sign)
            .ok_or_else(|| format!("Unknown source planetary sign: {sign}"))
    };
    let sun = object(d1, "Sun")
        .map(|o| optional_number(&o["lon"]))
        .transpose()?
        .flatten();
    let moon_nak = object(d1, "Moon")
        .map(|o| crate::india_dasha::nakshatra_from_lon(number(&o["lon"])?))
        .transpose()?
        .and_then(|v| v["index"].as_i64());
    let ghati = sayanadi_ghati(d1);
    let lagna = object(d1, "Asc")
        .map(|o| sign(o).and_then(|s| source_sign_index(s).map(|index| index as i64 + 1)))
        .transpose()?;
    let signs = planet_signs(display, &primitive::JYOTISH_PLANETS)?;
    let d1_signs = planet_signs(d1, &primitive::JYOTISH_PLANETS)?;
    let dasha_variants = crate::india_dasha::normalize_dasha_variants(&params["dashaVariants"]);
    let nakshatras = basics::compute_india_basic_method("nakshatras", display, params, Some(d1))?;
    let mut malefic_aspected = [false; 12];
    for (planet, offsets) in [
        ("Sun", &[7][..]),
        ("Mars", &[4, 7, 8][..]),
        ("Saturn", &[3, 7, 10][..]),
        ("North Node", &[5, 7, 9][..]),
        ("South Node", &[5, 7, 9][..]),
    ] {
        if let Some(s) = signs[planet].as_str() {
            let source_index = source_sign_index(s)?;
            for offset in offsets {
                malefic_aspected[(source_index + offset - 1) % 12] = true;
            }
        }
    }
    let mut states = Vec::new();
    for planet in primitive::JYOTISH_PLANETS {
        let Some(obj) = object(display, planet) else {
            continue;
        };
        let lon = number(&obj["lon"])?;
        let degree = number(&obj["signlon"])?;
        let sign = sign(obj)?;
        let source_index = source_sign_index(sign)?;
        let dignity = basics::dignity(planet, sign, degree);
        let retro = obj["movedir"].as_str() == Some("Retrograde");
        let combust = sun
            .zip(object(d1, planet))
            .map(|(sun, d1_obj)| {
                number(&d1_obj["lon"]).map(|dlon| primitive::is_combust(planet, dlon, sun, retro))
            })
            .transpose()?
            .unwrap_or(false);
        let vargottama = object(d1, planet)
            .map(|o| number(&o["lon"]).map(|lon| primitive::is_vargottama(lon, 9)))
            .transpose()?
            .unwrap_or(false);
        let nak = crate::india_dasha::nakshatra_from_lon(lon)?["index"].as_i64();
        let nav = primitive::segment_index(degree, 30.0 / 9.0, 9) + 1;
        let conjuncts = signs
            .as_object()
            .unwrap()
            .iter()
            .filter(|(p, s)| p.as_str() != planet && s.as_str() == Some(sign))
            .map(|(p, _)| json!(p))
            .collect::<Vec<_>>();
        let house = house_number(obj);
        let lord = LORDS[source_index];
        let compound = if lord == planet || seven_index(planet).is_none() {
            None
        } else {
            primitive::compound_relation(planet, lord, &d1_signs)
        };
        let relation = match compound {
            Some("adhimitra" | "mitra") => Some("friend"),
            Some("satru" | "adhisatru") => Some("enemy"),
            Some("sama") => Some("neutral"),
            _ => None,
        };
        let conjunct_malefic = conjuncts.iter().any(|p| {
            matches!(
                p.as_str(),
                Some("Sun" | "Mars" | "Saturn" | "North Node" | "South Node")
            )
        });
        let in_malefic_sign = ["Sun", "Mars", "Saturn"].contains(&lord) && lord != planet;
        states.push(json!({"id":planet,"label":basics::planet_label(planet),"lon":lon,"sign":sign,"signLabel":basics::sign_label(sign),
            "signlon":degree,"house":house,"motion":obj["movedir"],"retrograde":retro,"combust":combust,"vargottama":vargottama,
            "baladi":primitive::baladi_avastha(sign,degree),"jagradadi":jagradadi_avastha(Some(dignity),relation),
            "deeptadi":deeptadi_avastha_with_rule(Some(dignity),None,combust,conjunct_malefic,in_malefic_sign,compound,dasha_variants["deeptadiKhala"].as_str().unwrap_or("malefic_sign")),
            "sayanadi":sayanadi_avastha(nak,Some(planet),Some(nav),moon_nak,ghati,lagna),
            "lajjitadi":lajjitadi_avastha(house,Some(dignity),Some(sign),&json!(conjuncts),malefic_aspected[source_index],combust),
            "dignity":dignity,"nakshatra":nakshatras[planet]}));
    }
    let states = json!(states);
    let dignity = basics::varga_dignity(&states, d1, &params["vargaVariant"])?;
    Ok(
        json!({"planetaryStates":states,"vargaDignity":dignity,"naisargikaKaraka":naisargika_karaka_table(),"sthiraKaraka":sthira_karaka()}),
    )
}
/// Four original strength results. Display geometry/time and D1 varga/state
/// seeds are supplied separately so switching the displayed varga cannot
/// silently change the natal longitude/friendship basis.
pub fn compute_india_strengths(
    display: &Value,
    params: &Value,
    d1: &Value,
) -> Result<Value, String> {
    objects(display)?;
    objects(d1)?;
    let six_source = chart_shadbala_bphs(display, params, d1)?;
    let strengths = planetary_strengths(display, params, d1)?;
    let bhava = if let Some(asc) = object(display, "Asc") {
        let inputs = json!({"lagna_sign":sign(asc)?,"planet_shadbala":six_source,
            "planet_lons":planet_lons(display,&primitive::SEVEN)?,"planet_signs":planet_signs(display,&primitive::SEVEN)?});
        // JyotishEngine never supplies cusps here; preserve its midpoint
        // approximation and pending metadata even if the chart has cusps.
        bhava_bala(&inputs).unwrap_or(json!({"available":false}))
    } else {
        json!({"available":false})
    };
    Ok(json!({"shadbalaBphs":six_source,"strengths":strengths,"bhavaBala":bhava}))
}

/// Individual source compute() blocks retain independent error handling.
pub fn compute_india_strength_method(
    method: &str,
    display: &Value,
    params: &Value,
    d1: &Value,
) -> Result<Value, String> {
    objects(display)?;
    objects(d1)?;
    match method {
        "shadbala" => historical_shadbala(display),
        "shadbalaBphs" => chart_shadbala_bphs(display, params, d1),
        "strengths" => planetary_strengths(display, params, d1),
        "bhavaBala" => {
            let source_result = (|| -> Result<Value, String> {
                let Some(asc) = object(display, "Asc") else {
                    return Ok(json!({"available":false}));
                };
                let source = chart_shadbala_bphs(display, params, d1)?;
                let inputs = json!({"lagna_sign":sign(asc)?, "planet_shadbala":source,
                    "planet_lons":planet_lons(display,&primitive::SEVEN)?,
                    "planet_signs":planet_signs(display,&primitive::SEVEN)?});
                bhava_bala(&inputs)
            })();
            Ok(source_result.unwrap_or(json!({"available":false})))
        }
        _ => Err(format!("Unsupported India strength method {method}")),
    }
}

#[cfg(test)]
fn oracle_call(name: &str, args: &Value, kwargs: &Value) -> Result<Value, String> {
    let string = |i: usize| args[i].as_str();
    let planet = || string(0).ok_or_else(|| "Planet must be a string".to_string());
    let n = |i: usize| number(&args[i]);
    let i = |index: usize| integer(&args[index]);
    let optn = |index: usize| optional_number(&args[index]);
    let b = |i: usize| truthy(&args[i]);
    Ok(match name {
        "naisargika_bala" => json!(naisargika_bala(planet()?)),
        "uchcha_bala" => json!(uchcha_bala(planet()?, n(1)?)),
        "saptavargaja_bala" => saptavargaja_bala(&args[0])?,
        "saptavargaja_dignity_map" => {
            saptavargaja_dignity_map(planet()?, n(1)?, &args[2], optn(3)?, &args[4])
        }
        "vimsopaka_bala" => vimsopaka_bala(planet()?, n(1)?, &args[2], optn(3)?, &args[4]),
        "ojayugma_bala" => json!(ojayugma_bala(planet()?, n(1)?)),
        "kendradi_bala" => json!(kendradi_bala(i(0)?)),
        "drekkana_bala" => json!(drekkana_bala(planet()?, n(1)?)),
        "sthana_bala" => sthana_bala(planet()?, n(1)?, n(2)?, i(3)?, &args[4])?,
        "dig_bala" => json!(dig_bala(planet()?, i(1)?)),
        "dig_weak_point" => json!(dig_weak_point(planet()?, &args[1])?),
        "dig_bala_continuous" => json!(dig_bala_continuous(planet()?, optn(1)?, &args[2])?),
        "nathonnatha_bala" => json!(nathonnatha_bala(planet()?, n(1)?)),
        "paksha_bala" => json!(paksha_bala(
            planet()?,
            n(1)?,
            n(2)?,
            if args.as_array().unwrap().len() > 3 {
                b(3)
            } else {
                true
            }
        )),
        "tribhaga_bala" => tribhaga_bala(planet()?, b(1), i(2)?),
        "hora_lord_at" => json!(hora_lord_at(i(0)?, i(1)?)),
        "vara_bala" => json!(if string(1) == Some(planet()?) {
            45.0
        } else {
            0.0
        }),
        "hora_bala" => json!(if string(1) == Some(planet()?) {
            60.0
        } else {
            0.0
        }),
        "abda_masa_bala" => abda_masa_bala(planet()?, string(1), string(2)),
        "ayana_bala" => ayana_bala(planet()?, optn(1)?),
        "kala_bala" => {
            let mut ctx = json!({"sunLon":args[1],"moonLon":args[2]});
            let keys = [
                "fractionFromMidnight",
                "isDay",
                "tribhagaIndex",
                "weekdayLord",
                "horaLord",
                "yearLord",
                "monthLord",
                "declination",
                "yuddhaVirupa",
            ];
            for (index, key) in keys.iter().enumerate() {
                if args.as_array().unwrap().len() > index + 3 {
                    ctx[*key] = args[index + 3].clone();
                }
            }
            kala_bala(planet()?, &ctx)?
        }
        "cheshta_bala" => cheshta_bala(planet()?, b(1), b(2), optn(3)?, optn(4)?, b(5)),
        "sphuta_drishti" => json!(sphuta_drishti(planet()?, n(1)?)),
        "drik_bala" => drik_bala(&args[0], optn(1)?)?,
        "compute_shadbala" => compute_shadbala(planet()?, &args[1])?,
        "ishta_kashta_phala" => ishta_kashta_phala(n(0)?, n(1)?, b(2)),
        "compute_all" => compute_all_with_yuddha(&args[0], &kwargs["yuddha_pairs"])?,
        "jagradadi_avastha" => jagradadi_avastha(string(0), string(1)),
        "deeptadi_avastha" => deeptadi_avastha_with_rule(
            string(0),
            string(1),
            truthy(&kwargs["combust"]),
            truthy(&kwargs["conjunct_malefic"]),
            truthy(&kwargs["in_malefic_sign"]),
            kwargs["compound"].as_str(),
            kwargs["khala_rule"].as_str().unwrap_or("malefic_sign"),
        ),
        "lajjitadi_avastha" => lajjitadi_avastha(
            if args[0].is_null() { None } else { Some(i(0)?) },
            string(1),
            string(2),
            &args[3],
            b(4),
            b(5),
        ),
        "sayanadi_avastha" => sayanadi_avastha(
            i(0).ok(),
            string(1),
            i(2).ok(),
            i(3).ok(),
            i(4).ok(),
            i(5).ok(),
        ),
        "naisargika_karaka" => json!(naisargika_karaka(i(0)?)?),
        "naisargika_karaka_table" => naisargika_karaka_table(),
        "sthira_karaka" => sthira_karaka(),
        "bhava_dig_bala_for_sign" => json!(bhava_dig_bala_for_sign(
            string(0),
            if args.as_array().unwrap().len() > 1 {
                i(1).ok()
            } else {
                Some(1)
            }
        )),
        "bhava_bala" => bhava_bala(kwargs)?,
        _ => return Err(format!("Unsupported strength source helper {name}")),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::OnceLock;

    fn oracle() -> &'static Value {
        static ORACLE: OnceLock<Value> = OnceLock::new();
        ORACLE.get_or_init(|| {
            let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("test-data/india-strengths-oracle.json");
            serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap()
        })
    }
    fn initialize_ephemeris() {
        static READY: OnceLock<()> = OnceLock::new();
        READY.get_or_init(|| {
            let resource = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("../../web/src-tauri/resources/ephe");
            if let Err(error) = horosa_ephe::set_data_path(resource) {
                assert_eq!(error, "Ephemeris data path already configured");
            }
        });
    }
    fn assert_source(actual: &Value, expected: &Value, path: &str) {
        match expected {
            Value::Number(want) => {
                let want = want.as_f64().unwrap();
                let got = actual
                    .as_f64()
                    .unwrap_or_else(|| panic!("{path}: not numeric {actual}"));
                assert!((got - want).abs() <= 1e-10, "{path}: {got} != {want}");
            }
            Value::Array(want) => {
                let got = actual
                    .as_array()
                    .unwrap_or_else(|| panic!("{path}: not an array"));
                assert_eq!(got.len(), want.len(), "{path}: length");
                for (i, (got, want)) in got.iter().zip(want).enumerate() {
                    assert_source(got, want, &format!("{path}[{i}]"));
                }
            }
            Value::Object(want) => {
                let got = actual
                    .as_object()
                    .unwrap_or_else(|| panic!("{path}: not an object {actual}"));
                assert_eq!(got.len(), want.len(), "{path}: keys");
                for (key, want) in want {
                    assert_source(
                        got.get(key)
                            .unwrap_or_else(|| panic!("{path}: missing {key}")),
                        want,
                        &format!("{path}.{key}"),
                    );
                }
            }
            _ => assert_eq!(actual, expected, "{path}"),
        }
    }
    #[test]
    fn india_strengths_original_analyses_and_d1_boundaries() {
        initialize_ephemeris();
        for case in oracle()["cases"].as_array().unwrap() {
            let actual = compute_india_strengths(&case["display"], &case["params"], &case["d1"]);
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
    fn india_strengths_pure_helpers_all_source_branches() {
        for (index, case) in oracle()["pureCases"].as_array().unwrap().iter().enumerate() {
            let actual = oracle_call(
                case["name"].as_str().unwrap(),
                &case["args"],
                &case["kwargs"],
            );
            if case.get("expectedError").is_some() {
                assert!(actual.is_err(), "pure[{index}] {}", case["name"]);
            } else {
                assert_source(
                    &actual.unwrap(),
                    &case["expected"],
                    &format!("pure[{index}]: {}", case["name"]),
                );
            }
        }
    }
    #[test]
    fn india_strengths_actual_native_kernel_varga() {
        initialize_ephemeris();
        let mut count = 0;
        for case in oracle()["cases"].as_array().unwrap() {
            if case["nativeKernel"].as_bool() != Some(true) {
                continue;
            }
            let d1 = crate::india_kernel::compute_india_kernel(&case["params"]).unwrap();
            let mut display = d1.clone();
            let chartnum = case["display"]["params"]["chartnum"].as_i64().unwrap();
            if chartnum != 1 {
                let variants =
                    crate::india_varga::normalize_varga_variants(&case["params"]["vargaVariant"]);
                crate::india_kernel::apply_india_varga(
                    &mut display,
                    chartnum,
                    variants.get(&chartnum).map(String::as_str),
                )
                .unwrap();
            }
            let actual = compute_india_strengths(&display, &case["params"], &d1).unwrap();
            let expected = crate::india_current_source_tests::strength_expected(count, case);
            assert_source(&actual, &expected, case["id"].as_str().unwrap());
            count += 1;
        }
        assert_eq!(count, 176);
    }
}
