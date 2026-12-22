//! Original Jyotish virtual points and dasha seeds, with separate D1 context.
use crate::india_primitives as primitive;
use xuanyu_ephe::{EphemerisSession, SiderealMode, SIDEREAL, SWIEPH};
use serde_json::{json, Map, Value};
use std::os::raw::{c_char, c_double, c_int};

mod python_unicode {
    include!("python_unicode14.rs");
}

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
}
pub const SUN_BASED_DEFS: [(&str, &str); 5] = [
    ("Dhuma", "烟"),
    ("Vyatipata", "灾厄"),
    ("Parivesha", "日月晕"),
    ("Indrachapa", "虹"),
    ("Upaketu", "彗"),
];
pub const TIME_BASED_DEFS: [(&str, &str, &str); 6] = [
    ("Kala", "Sun", "日子"),
    ("Mrityu", "Mars", "火子"),
    ("ArthaPrahara", "Mercury", "水子"),
    ("YamaGhantaka", "Jupiter", "木子"),
    ("Gulika", "Saturn", "土子(段中点)"),
    ("Maandi", "Saturn", "土子(段起点)"),
];
const DAY: [[Option<&str>; 8]; 7] = [
    [
        Some("Sun"),
        Some("Moon"),
        Some("Mars"),
        Some("Mercury"),
        Some("Jupiter"),
        Some("Venus"),
        Some("Saturn"),
        None,
    ],
    [
        Some("Moon"),
        Some("Mars"),
        Some("Mercury"),
        Some("Jupiter"),
        Some("Venus"),
        Some("Saturn"),
        Some("Sun"),
        None,
    ],
    [
        Some("Mars"),
        Some("Mercury"),
        Some("Jupiter"),
        Some("Venus"),
        Some("Saturn"),
        Some("Sun"),
        Some("Moon"),
        None,
    ],
    [
        Some("Mercury"),
        Some("Jupiter"),
        Some("Venus"),
        Some("Saturn"),
        Some("Sun"),
        Some("Moon"),
        Some("Mars"),
        None,
    ],
    [
        Some("Jupiter"),
        Some("Venus"),
        Some("Saturn"),
        Some("Sun"),
        Some("Moon"),
        Some("Mars"),
        Some("Mercury"),
        None,
    ],
    [
        Some("Venus"),
        Some("Saturn"),
        Some("Sun"),
        Some("Moon"),
        Some("Mars"),
        Some("Mercury"),
        Some("Jupiter"),
        None,
    ],
    [
        Some("Saturn"),
        Some("Sun"),
        Some("Moon"),
        Some("Mars"),
        Some("Mercury"),
        Some("Jupiter"),
        Some("Venus"),
        None,
    ],
];
const NIGHT: [[Option<&str>; 8]; 7] = [DAY[4], DAY[5], DAY[6], DAY[0], DAY[1], DAY[2], DAY[3]];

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
fn longitude(obj: &Value) -> Result<f64, String> {
    primitive::source_number(&obj["lon"])
}
fn object_longitude(data: &Value, id: &str) -> Result<Option<f64>, String> {
    object(data, id)
        .and_then(|obj| obj.get("lon"))
        .filter(|v| !v.is_null())
        .map(primitive::source_number)
        .transpose()
}
pub fn sun_based_upagrahas(sun_lon: f64) -> Value {
    let s = primitive::norm(sun_lon);
    let dhuma = primitive::norm(s + (133.0 + 20.0 / 60.0));
    let vyatipata = primitive::norm(360.0 - dhuma);
    let parivesha = primitive::norm(vyatipata + 180.0);
    let indrachapa = primitive::norm(360.0 - parivesha);
    let upaketu = primitive::norm(indrachapa + (16.0 + 40.0 / 60.0));
    json!(SUN_BASED_DEFS
        .iter()
        .zip([dhuma, vyatipata, parivesha, indrachapa, upaketu])
        .map(|((key, note), lon)| json!({"key":key,"note":note,"lon":lon}))
        .collect::<Vec<_>>())
}
pub fn pranapada(sun_lon: f64, elapsed_minutes: f64) -> f64 {
    let x = primitive::norm(elapsed_minutes * 5.0);
    let idx = primitive::floor_div(primitive::norm(sun_lon), 30.0) as i64 % 12;
    let offset = if [0, 3, 6, 9].contains(&idx) {
        0.0
    } else if [1, 4, 7, 10].contains(&idx) {
        240.0
    } else {
        120.0
    };
    primitive::norm(sun_lon + x + offset)
}
pub fn special_lagnas(
    sun_at_sunrise: f64,
    elapsed_minutes: f64,
    lagna_lon: f64,
    moon_lon: f64,
    sun_at_birth: Option<f64>,
) -> Value {
    let s = primitive::norm(sun_at_sunrise);
    let ghatis = elapsed_minutes / 24.0;
    let bl = primitive::norm(s + (ghatis / 5.0) * 30.0);
    let hl = primitive::norm(s + (ghatis / 2.5) * 30.0);
    let gl = primitive::norm(s + ghatis * 30.0);
    let span = 360.0 / 27.0;
    let moon = primitive::norm(moon_lon);
    let progress = moon.rem_euclid(span) / span;
    let sl = primitive::norm(lagna_lon + progress * 360.0);
    let pp = pranapada(s, elapsed_minutes);
    let mut pp = json!({"key":"PP","label":"Praṇapada","lon":pp,"variantSunrise":pp,
        "note":"BPHS/Jātaka Pārijāta 用日出太阳;现代变体用出生太阳(差<1°,近座界可跳座)。"});
    if let Some(sun) = sun_at_birth {
        pp["variantBirth"] = json!(pranapada(sun, elapsed_minutes));
    }
    json!({"bhavaLagna":{"key":"BL","label":"Bhava Lagna","lon":bl},
        "horaLagna":{"key":"HL","label":"Hora Lagna","lon":hl},
        "ghatikaLagna":{"key":"GL","label":"Ghatika Lagna","lon":gl},
        "sreeLagna":{"key":"SL","label":"Sree Lagna","lon":sl},"pranapada":pp})
}
pub fn segment_index_of_planet(weekday: i64, planet: Option<&str>, night: bool) -> Option<usize> {
    let table = if night { &NIGHT } else { &DAY };
    table[weekday.rem_euclid(7) as usize]
        .iter()
        .position(|p| *p == planet)
}
pub fn time_based_segment(name: &str, weekday: i64, night: bool) -> Value {
    let Some((_, planet, _)) = TIME_BASED_DEFS.iter().find(|(key, _, _)| *key == name) else {
        return Value::Null;
    };
    let Some(segment) = segment_index_of_planet(weekday, Some(planet), night) else {
        return Value::Null;
    };
    json!({"segment":segment,"point":if name=="Maandi"{"start"}else{"mid"},"planet":planet})
}

struct Context {
    jd: f64,
    lat: f64,
    lon: f64,
    zone: f64,
    mode: i32,
    house: u8,
}
impl Context {
    fn from(d1: &Value, params: &Value) -> Result<Self, String> {
        let jd = primitive::source_number(&chart(d1)["date"]["jd"])?;
        let lat = primitive::source_number(&chart(d1)["geo"]["lat"])?;
        let lon = primitive::source_number(&chart(d1)["geo"]["lon"])?;
        let zone = primitive::source_number(&chart(d1)["date"]["utcoffset"]["value"])?;
        let ayanamsa = d1
            .get("params")
            .and_then(|p| p.get("ayanamsa"))
            .or_else(|| params.get("indiaAyanamsa"))
            .or_else(|| params.get("ayanamsa"))
            .or_else(|| params.get("siderealMode"))
            .unwrap_or(&Value::Null);
        let mode = crate::india_kernel::normalize_ayanamsa(ayanamsa)["mode"]
            .as_i64()
            .unwrap() as i32;
        let hsys = d1
            .get("params")
            .and_then(|p| p.get("hsys"))
            .or_else(|| params.get("indiaHsys"))
            .or_else(|| params.get("hsys"))
            .unwrap_or(&Value::Null);
        let (_, system) = crate::india_kernel::normalize_house_system(hsys);
        let name = system["flatlib"].as_str().unwrap();
        let house = if name == "Equal 2" {
            b'E'
        } else {
            xuanyu_ephe::chart_parameters::HOUSE_SYSTEMS
                .iter()
                .find(|(key, _)| *key == name)
                .ok_or("Unknown India virtual-point house system")?
                .1
        };
        Ok(Self {
            jd,
            lat,
            lon,
            zone,
            mode,
            house,
        })
    }
    fn session(&self) -> Result<EphemerisSession, String> {
        EphemerisSession::new(Some(SiderealMode {
            mode: self.mode,
            t0: 0.0,
            ayan_t0: 0.0,
        }))
    }
    fn transit(&self, _session: &EphemerisSession, jd: f64, rise: bool) -> Result<f64, String> {
        let mut geo = [self.lon, self.lat, 0.0];
        let mut result = [0.0; 10];
        let mut error = [0 as c_char; 256];
        // SAFETY: the caller holds a Swiss session for all stateful calls;
        // no fixed star is requested, and all result/error buffers meet C sizes.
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
                result.as_mut_ptr(),
                error.as_mut_ptr(),
            )
        };
        if status == -1 || status < -2 || !result[0].is_finite() {
            return Err("Swiss solar transit failed".into());
        }
        // Source pyswisseph returns JD 0 for status -2, and callers accept it.
        Ok(result[0])
    }
}
fn round_even(value: f64) -> f64 {
    let floor = value.floor();
    let fraction = value - floor;
    if fraction < 0.5 {
        floor
    } else if fraction > 0.5 || floor % 2.0 != 0.0 {
        floor + 1.0
    } else {
        floor
    }
}
fn time_based_upagrahas(context: &Context, session: &EphemerisSession) -> Result<Value, String> {
    let sunrise = crate::india_kernel::last_sun_event_with_session(session, context.jd, context.lat, context.lon, true)?;
    let sunset = context.transit(session, sunrise, false)?;
    let (night, origin, span) = if context.jd < sunset {
        (false, sunrise, sunset - sunrise)
    } else {
        let next_sunrise = context.transit(session, sunset, true)?;
        (true, sunset, next_sunrise - sunset)
    };
    if span <= 0.0 {
        return Ok(Value::Null);
    }
    let weekday = (round_even(sunrise + context.zone / 24.0) as i64 + 1).rem_euclid(7);
    let mut result = Vec::new();
    for (name, planet, note) in TIME_BASED_DEFS {
        let segment = time_based_segment(name, weekday, night);
        let idx = segment["segment"].as_u64().unwrap() as usize;
        let point = segment["point"].as_str().unwrap();
        let frac = (idx as f64 + if point == "mid" { 0.5 } else { 0.0 }) / 8.0;
        let houses = session.houses(
            origin + frac * span,
            context.lat,
            context.lon,
            context.house,
            SIDEREAL,
        )?;
        result.push(json!({"key":name,"planet":planet,"note":note,"segment":idx,"point":point,"lon":primitive::norm(houses.angles[0])}));
    }
    Ok(json!(result))
}
pub fn compute_upagraha(d1: &Value, params: &Value) -> Result<Value, String> {
    objects(d1)?;
    let sun = object_longitude(d1, "Sun")?;
    let Some(sun) = sun else {
        return Ok(json!({"available":false}));
    };
    let mut result = json!({"available":true,"sunBased":sun_based_upagrahas(sun)});
    let context = Context::from(d1, params);
    if let Ok(context) = context {
        if let Ok(session) = context.session() {
            let special = || -> Result<Value, String> {
                let sunrise = crate::india_kernel::last_sun_event_with_session(&session, context.jd, context.lat, context.lon, true)?;
                let elapsed = (context.jd - sunrise) * 1440.0;
                let sun_at_sunrise = primitive::norm(sun - 0.98565 * (elapsed / 1440.0));
                // getattr(missing_object, "lon", 0) defaults to zero; an
                // existing object whose longitude is null must still fail.
                let special_longitude = |id: &str| -> Result<f64, String> {
                    match object(d1, id).and_then(|obj| obj.get("lon")) {
                        None => Ok(0.0),
                        Some(value) => primitive::source_number(value),
                    }
                };
                let asc = special_longitude("Asc")?;
                let moon = special_longitude("Moon")?;
                Ok(special_lagnas(
                    sun_at_sunrise,
                    elapsed,
                    asc,
                    moon,
                    Some(sun),
                ))
            };
            match special() {
                Ok(value) => result["specialLagnas"] = value,
                Err(_) => {
                    result["specialLagnas"] = Value::Null;
                    result["note"] = json!("日出不定(极地等)，特殊上升优雅降级");
                }
            }
            result["timeBased"] = time_based_upagrahas(&context, &session).unwrap_or(Value::Null);
            return Ok(result);
        }
    }
    result["specialLagnas"] = Value::Null;
    result["note"] = json!("日出不定(极地等)，特殊上升优雅降级");
    result["timeBased"] = Value::Null;
    Ok(result)
}

#[derive(Debug, Clone, PartialEq)]
pub struct ResolvedDashaSeed {
    /// Normalized requested key, as stored by the original constructor.
    pub seed_key: String,
    /// Actual longitude; unavailable requested points use the D1 Moon.
    pub longitude: Option<f64>,
}

pub fn compute_india_virtual_points(
    display: &Value,
    params: &Value,
    d1: Option<&Value>,
) -> Result<Value, String> {
    objects(display)?;
    let d1 = d1.unwrap_or(display);
    objects(d1)?;
    let upagraha = compute_upagraha(d1, params)?;
    let supplement = compute_chart_supplementary_lagnas(display, d1, params, &upagraha)
        .unwrap_or_else(|_| json!({"available":false}));
    Ok(json!({"upagraha":upagraha,"supplementaryLagnas":supplement}))
}

pub fn sign_index(sign: Option<&str>) -> Option<usize> {
    sign.and_then(|s| primitive::SIGNS.iter().position(|v| *v == s))
}
pub fn offset_sign(sign: Option<&str>, offset: i64) -> Option<&'static str> {
    sign_index(sign).map(|i| primitive::sign_at(i as i64 + offset.rem_euclid(12) - 1))
}
pub fn lagna_lord(sign: Option<&str>) -> Option<&'static str> {
    const LORDS: [&str; 12] = [
        "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
        "Saturn", "Jupiter",
    ];
    sign_index(sign).map(|i| LORDS[i])
}
fn entry(key: &str, label: &str, sign: Option<&str>) -> Value {
    json!({"key":key,"label":label,"sign":sign,"signIndex":sign_index(sign),
        "signLabel":sign.filter(|s|sign_index(Some(s)).is_some()).map(crate::india_basics::sign_label)})
}
pub fn chandra_lagna(moon_sign: Option<&str>) -> Value {
    entry("chandraLagna", "月上升", moon_sign)
}
pub fn paaka_lagna(lagna_sign: Option<&str>, lord_sign: Option<&str>) -> Value {
    entry("paakaLagna", "烹煮上升", lord_sign.or(lagna_sign))
}
pub fn karakamsa(ak_navamsa_sign: Option<&str>) -> Value {
    entry("karakamsa", "Karakamsa", ak_navamsa_sign)
}
pub fn swamsa(ak_navamsa_sign: Option<&str>) -> Value {
    entry("swamsa", "Swamsa", ak_navamsa_sign)
}
pub fn graha_lagnas(planet_signs: &Value) -> Value {
    let mut result = Vec::new();
    const HOUSES: [&[i64]; 7] = [
        &[9, 10, 11],
        &[4, 1, 2, 11, 9],
        &[3],
        &[6],
        &[5],
        &[7],
        &[8, 12],
    ];
    for (planet, houses) in primitive::SEVEN.iter().zip(HOUSES) {
        if let Some(sign) = planet_signs[*planet].as_str() {
            let targets=houses.iter().map(|h|{
                let target=offset_sign(Some(sign),*h);
                json!({"house":h,"sign":target,"signIndex":sign_index(target),"signLabel":target.map(crate::india_basics::sign_label)})
            }).collect::<Vec<_>>();
            result.push(json!({"planet":planet,"label":crate::india_basics::planet_label(planet),"sign":sign,"signIndex":sign_index(Some(sign)),
                "signLabel":sign_index(Some(sign)).map(|_|crate::india_basics::sign_label(sign)),"houses":houses,"houseSigns":targets}));
        }
    }
    json!(result)
}
pub fn indu_lagna(lagna_sign: Option<&str>, moon_sign: Option<&str>) -> Value {
    let (lord_l, lord_m) = (
        lagna_lord(offset_sign(lagna_sign, 9)),
        lagna_lord(offset_sign(moon_sign, 9)),
    );
    let kala = |lord| match lord {
        Some("Sun") => Some(30),
        Some("Moon") => Some(16),
        Some("Mars") => Some(6),
        Some("Mercury") => Some(8),
        Some("Jupiter") => Some(10),
        Some("Venus") => Some(12),
        Some("Saturn") => Some(1),
        _ => None,
    };
    let (Some(k1), Some(k2), Some(moon)) = (kala(lord_l), kala(lord_m), moon_sign) else {
        return entry("induLagna", "Indu 财富上升", None);
    };
    let sum = k1 + k2;
    let step = if sum % 12 == 0 { 12 } else { sum % 12 };
    let mut result = entry("induLagna", "Indu 财富上升", offset_sign(Some(moon), step));
    result["sumKala"] = json!(sum);
    result["stepS"] = json!(step);
    result["ninthFromLagnaLord"] = json!(lord_l);
    result["ninthFromMoonLord"] = json!(lord_m);
    result
}
pub fn varnada_lagna(lagna_sign: Option<&str>, hora_sign: Option<&str>) -> Value {
    let (Some(lagna), Some(hora)) = (lagna_sign, hora_sign) else {
        return entry("varnadaLagna", "Varṇada 种姓上升", None);
    };
    let (Some(lidx), Some(hidx)) = (sign_index(Some(lagna)), sign_index(Some(hora))) else {
        return entry("varnadaLagna", "Varṇada 种姓上升", None);
    };
    let (lo, ho) = (primitive::is_odd(lagna), primitive::is_odd(hora));
    let a = if lo { lidx + 1 } else { 12 - lidx };
    let b = if ho { hidx + 1 } else { 12 - hidx };
    let n = if lo == ho { a + b } else { a.abs_diff(b) } % 12;
    let n = if n == 0 { 12 } else { n };
    let vlidx = |forward: bool| if forward { n - 1 } else { 12 - n };
    let (main, alt) = (vlidx(lo), vlidx(n % 2 == 1));
    let mut result = entry(
        "varnadaLagna",
        "Varṇada 种姓上升",
        Some(primitive::SIGNS[main]),
    );
    result["countLagna"] = json!(a);
    result["countHora"] = json!(b);
    result["step"] = json!(n);
    result["altSign"] = json!(primitive::SIGNS[alt]);
    result["altSignLabel"] = json!(crate::india_basics::sign_label(primitive::SIGNS[alt]));
    result["altDiffers"] = json!(alt != main);
    result["methodNote"] = json!("方向:默认 Lagna 奇偶(通行);altSign=积数 N 奇偶(译本变体)。");
    result
}
pub fn compute_supplementary_lagnas(
    lagna_sign: Option<&str>,
    moon_sign: Option<&str>,
    ak_navamsa_sign: Option<&str>,
    planet_signs: &Value,
    lagna_lord_sign: Option<&str>,
    hora_lagna_sign: Option<&str>,
) -> Value {
    json!({"chandraLagna":chandra_lagna(moon_sign),"paakaLagna":paaka_lagna(lagna_sign,lagna_lord_sign),
        "lagnaLord":lagna_lord(lagna_sign),"karakamsa":karakamsa(ak_navamsa_sign),"swamsa":swamsa(ak_navamsa_sign),
        "induLagna":indu_lagna(lagna_sign,moon_sign),"varnadaLagna":varnada_lagna(lagna_sign,hora_lagna_sign),"grahaLagnas":graha_lagnas(planet_signs)})
}
fn compute_chart_supplementary_lagnas(
    _display: &Value,
    d1: &Value,
    params: &Value,
    upagraha: &Value,
) -> Result<Value, String> {
    let Some(asc) = object(d1, "Asc") else {
        return Ok(json!({"available":false}));
    };
    let lagna = asc["sign"].as_str().ok_or("D1 Asc has no sign")?;
    let moon = object(d1, "Moon").and_then(|obj| obj["sign"].as_str());
    let lord_sign = lagna_lord(Some(lagna))
        .and_then(|lord| object(d1, lord))
        .and_then(|obj| obj["sign"].as_str());
    // Karaka identity and its standard D9 longitude both use natal D1.
    let mut longitudes = Map::new();
    for planet in primitive::KARAKA_PLANETS {
        if let Some(obj) = object(d1, planet) {
            longitudes.insert(planet.into(), json!(longitude(obj)?));
        }
    }
    let karakas = primitive::chara_karakas(&Value::Object(longitudes), &params["karakaScheme"])?;
    let ak = karakas
        .as_array()
        .unwrap()
        .first()
        .and_then(|row| row["planet"].as_str());
    let ak_longitude = ak
        .map(|planet| object_longitude(d1, planet))
        .transpose()?
        .flatten();
    let ak_navamsa = ak_longitude
        .map(|lon| primitive::sign_of_lon(crate::india_varga::varga_position(lon, 9, None)));
    let mut planets = Map::new();
    for planet in primitive::JYOTISH_PLANETS {
        if let Some(obj) = object(d1, planet) {
            planets.insert(planet.into(), obj["sign"].clone());
        }
    }
    let hora = upagraha["specialLagnas"]["horaLagna"]["lon"]
        .as_f64()
        .map(primitive::sign_of_lon);
    let mut result = compute_supplementary_lagnas(
        Some(lagna),
        moon,
        ak_navamsa,
        &Value::Object(planets),
        lord_sign,
        hora,
    );
    result["available"] = json!(true);
    Ok(result)
}

fn python_truth(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::String(s) => !s.is_empty(),
        Value::Array(a) => !a.is_empty(),
        Value::Object(m) => !m.is_empty(),
        Value::Number(n) => n.as_f64() != Some(0.0),
    }
}
pub(crate) fn python_repr(value: &Value) -> String {
    if let Some(s) = value.as_str() {
        let quote = if s.contains('\'') && !s.contains('"') {
            '"'
        } else {
            '\''
        };
        let mut result = String::new();
        result.push(quote);
        for ch in s.chars() {
            match ch {
                '\\' => result.push_str("\\\\"),
                '\n' => result.push_str("\\n"),
                '\r' => result.push_str("\\r"),
                '\t' => result.push_str("\\t"),
                ch if ch == quote => {
                    result.push('\\');
                    result.push(ch);
                }
                ch if python_unicode::NON_PRINTABLE_RANGES
                    .binary_search_by(|(start, end)| {
                        let cp = ch as u32;
                        if cp < *start {
                            std::cmp::Ordering::Greater
                        } else if cp > *end {
                            std::cmp::Ordering::Less
                        } else {
                            std::cmp::Ordering::Equal
                        }
                    })
                    .is_ok() =>
                {
                    let cp = ch as u32;
                    if cp <= 0xff {
                        result.push_str(&format!("\\x{cp:02x}"));
                    } else if cp <= 0xffff {
                        result.push_str(&format!("\\u{cp:04x}"));
                    } else {
                        result.push_str(&format!("\\U{cp:08x}"));
                    }
                }
                ch => result.push(ch),
            }
        }
        result.push(quote);
        result
    } else {
        python_string(value)
    }
}
fn python_string(value: &Value) -> String {
    match value {
        Value::Null => "None".into(),
        Value::Bool(b) => {
            if *b {
                "True".into()
            } else {
                "False".into()
            }
        }
        Value::String(s) => s.clone(),
        Value::Number(n) => {
            if !n.is_f64() {
                return n.to_string();
            }
            let value = n.as_f64().unwrap();
            if value != 0.0 && (value.abs() < 1e-4 || value.abs() >= 1e16) {
                let scientific = format!("{value:e}");
                let (mantissa, exponent) = scientific.split_once('e').unwrap();
                let exponent: i32 = exponent.parse().unwrap();
                format!(
                    "{mantissa}e{}{abs:02}",
                    if exponent < 0 { "-" } else { "+" },
                    abs = exponent.unsigned_abs()
                )
            } else if value.fract() == 0.0 {
                format!("{value:.1}")
            } else {
                value.to_string()
            }
        }
        Value::Array(values) => format!(
            "[{}]",
            values
                .iter()
                .map(python_repr)
                .collect::<Vec<_>>()
                .join(", ")
        ),
        Value::Object(values) => format!(
            "{{{}}}",
            values
                .iter()
                .map(|(k, v)| format!("{}: {}", python_repr(&json!(k)), python_repr(v)))
                .collect::<Vec<_>>()
                .join(", ")
        ),
    }
}
pub fn normalize_dasha_seed(raw: &Value) -> String {
    if python_truth(raw) {
        python_string(raw).to_lowercase()
    } else {
        "moon".into()
    }
}
pub fn resolve_dasha_seed(
    d1: &Value,
    params: &Value,
    virtuals: &Value,
) -> Result<ResolvedDashaSeed, String> {
    objects(d1)?;
    let seed_key = normalize_dasha_seed(&params["dashaSeed"]);
    let default = object_longitude(d1, "Moon")?;
    let lon = match seed_key.as_str() {
        "moon" => default,
        "asc" | "lagna" => {
            if let Some(obj) = object(d1, "Asc") {
                if let Some(value) = obj.get("lon") {
                    if value.is_null() {
                        None
                    } else {
                        Some(primitive::source_number(value)?)
                    }
                } else {
                    default
                }
            } else {
                default
            }
        }
        "sun" | "mars" | "mercury" | "jupiter" | "venus" | "saturn" | "rahu" | "ketu" => {
            let planet = match seed_key.as_str() {
                "sun" => "Sun",
                "mars" => "Mars",
                "mercury" => "Mercury",
                "jupiter" => "Jupiter",
                "venus" => "Venus",
                "saturn" => "Saturn",
                "rahu" => "North Node",
                _ => "South Node",
            };
            object_longitude(d1, planet)?.or(default)
        }
        _ => {
            let up = virtuals.get("upagraha").unwrap_or(virtuals);
            let special = match seed_key.as_str() {
                "bhavalagna" => Some("bhavaLagna"),
                "horalagna" => Some("horaLagna"),
                "ghatikalagna" | "ghatilagna" => Some("ghatikaLagna"),
                "sreelagna" => Some("sreeLagna"),
                _ => None,
            };
            let mut longitude = special.and_then(|key| up["specialLagnas"][key]["lon"].as_f64());
            if longitude.is_none() {
                for bucket in ["timeBased", "sunBased"] {
                    if let Some(rows) = up[bucket].as_array() {
                        if let Some(row) = rows.iter().find(|r| {
                            r["key"].as_str().map(|k| k.to_lowercase()) == Some(seed_key.clone())
                                && !r["lon"].is_null()
                        }) {
                            longitude = row["lon"].as_f64();
                            if longitude.is_some() {
                                break;
                            }
                        }
                    }
                }
            }
            longitude.or(default)
        }
    };
    Ok(ResolvedDashaSeed {
        seed_key,
        longitude: lon,
    })
}

#[cfg(test)]
fn oracle_call(name: &str, args: &Value) -> Result<Value, String> {
    let string = |i: usize| args[i].as_str();
    let number = |i: usize| args[i].as_f64().unwrap();
    let integer = |i: usize| args[i].as_i64().unwrap();
    Ok(match name {
        "sun_based_upagrahas" => sun_based_upagrahas(number(0)),
        "pranapada" => json!(pranapada(number(0), number(1))),
        "special_lagnas" => {
            special_lagnas(number(0), number(1), number(2), number(3), args[4].as_f64())
        }
        "time_based_segment" => {
            time_based_segment(string(0).unwrap(), integer(1), args[2].as_bool().unwrap())
        }
        "_segment_index_of_planet" => json!(segment_index_of_planet(
            integer(0),
            string(1),
            args[2].as_bool().unwrap()
        )),
        "sign_index" => json!(sign_index(string(0))),
        "offset_sign" => json!(offset_sign(string(0), integer(1))),
        "lagna_lord" => json!(lagna_lord(string(0))),
        "chandra_lagna" => chandra_lagna(string(0)),
        "paaka_lagna" => paaka_lagna(string(0), string(1)),
        "karakamsa" => karakamsa(string(0)),
        "swamsa" => swamsa(string(0)),
        "graha_lagnas" => graha_lagnas(&args[0]),
        "indu_lagna" => indu_lagna(string(0), string(1)),
        "varnada_lagna" => varnada_lagna(string(0), string(1)),
        "compute_supplementary_lagnas" => compute_supplementary_lagnas(
            string(0),
            string(1),
            string(2),
            &args[3],
            string(4),
            string(5),
        ),
        _ => return Err(format!("Unknown source virtual-point helper {name}")),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::sync::OnceLock;
    fn oracle() -> &'static Value {
        static ORACLE: OnceLock<Value> = OnceLock::new();
        ORACLE.get_or_init(|| {
            serde_json::from_str(include_str!(
                "../test-data/india-virtual-points-oracle.json"
            ))
            .unwrap()
        })
    }
    fn initialize_ephemeris() {
        static READY: OnceLock<()> = OnceLock::new();
        READY.get_or_init(|| {
            let resource = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("../../web/src-tauri/resources/ephe");
            if let Err(error) = xuanyu_ephe::set_data_path(resource) {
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
    fn india_virtual_points_source_analyses_and_d1_seeds() {
        initialize_ephemeris();
        for case in oracle()["cases"].as_array().unwrap() {
            let id = case["id"].as_str().unwrap();
            let d1 = if case["d1"].is_null() {
                &case["display"]
            } else {
                &case["d1"]
            };
            let actual =
                compute_india_virtual_points(&case["display"], &case["params"], Some(d1)).unwrap();
            assert_source(&actual, &case["expected"], id);
            for seed in case["seeds"].as_array().unwrap() {
                let mut params = case["params"].clone();
                params["dashaSeed"] = seed["raw"].clone();
                let result = resolve_dasha_seed(d1, &params, &actual).unwrap();
                assert_source(
                    &json!(result.seed_key),
                    &seed["seedKey"],
                    &format!("{id}: normalized seed"),
                );
                assert_source(
                    &json!(result.longitude),
                    &seed["lon"],
                    &format!("{id}: seed {}", seed["raw"]),
                );
            }
        }
    }
    #[test]
    fn india_virtual_points_pure_helpers_all_boundaries() {
        for (index, case) in oracle()["pureCases"].as_array().unwrap().iter().enumerate() {
            let actual = oracle_call(case["name"].as_str().unwrap(), &case["args"]);
            if case.get("expectedError").is_some() {
                assert!(actual.is_err());
                continue;
            }
            assert_source(
                &actual.unwrap(),
                &case["expected"],
                &format!("pure[{index}]: {}", case["name"]),
            );
        }
    }
    #[test]
    fn india_virtual_points_actual_native_kernel_varga_and_seeds() {
        initialize_ephemeris();
        let mut count = 0;
        for case in oracle()["cases"].as_array().unwrap() {
            if case["nativeKernel"].as_bool() != Some(true) {
                continue;
            }
            let id = case["id"].as_str().unwrap();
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
            let actual =
                compute_india_virtual_points(&display, &case["params"], Some(&d1)).unwrap();
            assert_source(&actual, &case["expected"], id);
            for seed in case["seeds"].as_array().unwrap() {
                let mut params = case["params"].clone();
                params["dashaSeed"] = seed["raw"].clone();
                assert_source(
                    &json!(resolve_dasha_seed(&d1, &params, &actual).unwrap().longitude),
                    &seed["lon"],
                    &format!("{id}: {}", seed["raw"]),
                );
            }
            count += 1;
        }
        assert_eq!(count, 175);
    }
}
