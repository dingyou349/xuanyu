//! The complete original Jyotish basics subset, with explicit D1 dependencies.
use crate::india_primitives as primitive;
use serde_json::{json, Map, Value};
use std::os::raw::{c_char, c_double, c_int};
use std::sync::OnceLock;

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

const METHODS: [&str; 9] = [
    "panchanga",
    "nakshatras",
    "grahaDrishti",
    "nodeRasiDrishti",
    "ashtakavarga",
    "jaimini",
    "arudha",
    "grahaYuddha",
    "grahaMaitri",
];
const SIGN_CN: [&str; 12] = [
    "白羊", "金牛", "双子", "巨蟹", "狮子", "处女", "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼",
];
pub fn planet_label(planet: &str) -> &str {
    match planet {
        "Sun" => "太阳",
        "Moon" => "月亮",
        "Mars" => "火星",
        "Mercury" => "水星",
        "Jupiter" => "木星",
        "Venus" => "金星",
        "Saturn" => "土星",
        "North Node" => "罗睺",
        "South Node" => "计都",
        _ => planet,
    }
}
pub fn sign_label(sign: &str) -> &str {
    primitive::SIGNS
        .iter()
        .position(|s| *s == sign)
        .map(|i| SIGN_CN[i])
        .unwrap_or(sign)
}
fn chart(data: &Value) -> &Value {
    data.get("chart").unwrap_or(data)
}
fn objects(data: &Value) -> Result<&Vec<Value>, String> {
    chart(data)
        .get("objects")
        .and_then(Value::as_array)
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
fn sign(obj: &Value) -> Result<&str, String> {
    obj["sign"]
        .as_str()
        .ok_or_else(|| "India object has no sign".into())
}
fn sign_index(lon: f64) -> usize {
    ((primitive::norm(lon) / 30.0).trunc() as i64).rem_euclid(12) as usize
}
fn planet_signs(data: &Value, planets: &[&str]) -> Result<Value, String> {
    objects(data)?;
    let mut output = Map::new();
    for id in planets {
        if let Some(obj) = object(data, id) {
            output.insert((*id).into(), json!(sign(obj)?));
        }
    }
    Ok(Value::Object(output))
}
pub fn compute_india_basics(
    display: &Value,
    params: &Value,
    d1: Option<&Value>,
) -> Result<Value, String> {
    objects(display)?;
    if let Some(seed) = d1 {
        objects(seed)?;
    }
    let mut output = Map::new();
    let mut errors = Vec::new();
    for method in METHODS {
        match compute_india_basic_method(method, display, params, d1) {
            Ok(value) => {
                output.insert(method.into(), value);
            }
            Err(_) => {
                output.insert(method.into(), Value::Null);
                errors.push(method);
            }
        }
    }
    if !errors.is_empty() {
        output.insert("partialErrors".into(), json!(errors));
    }
    Ok(Value::Object(output))
}
pub fn compute_india_basic_method(
    method: &str,
    display: &Value,
    params: &Value,
    d1: Option<&Value>,
) -> Result<Value, String> {
    let d1 = d1.unwrap_or(display);
    match method {
        "panchanga" => panchanga(display, d1),
        "nakshatras" => nakshatras(display),
        "grahaDrishti" => graha_drishti(display),
        "nodeRasiDrishti" => node_rasi_drishti(display),
        "ashtakavarga" => ashtakavarga(display),
        "jaimini" => jaimini(display, params, d1),
        "arudha" => arudha(d1),
        "grahaYuddha" => graha_yuddha(d1, params),
        "grahaMaitri" => graha_maitri(d1),
        _ => Err(format!("Unsupported India basic method {method}")),
    }
}
pub fn planet_sign_map(display: &Value) -> Result<Value, String> {
    objects(display)?;
    let mut output = Map::new();
    for id in primitive::JYOTISH_PLANETS {
        if let Some(obj) = object(display, id) {
            output.insert(id.into(), json!(sign_index(longitude(obj)?)));
        }
    }
    Ok(Value::Object(output))
}
/// v3.12 classifies all degree inputs through the shared numeric conversion.
pub fn source_dignity(planet: &str, sign: &Value, degree: &Value) -> Result<&'static str, String> {
    let value = primitive::source_number(degree)?;
    let Some(sign) = sign.as_str() else {
        return Ok("neutral");
    };
    Ok(dignity(planet, sign, value))
}
pub fn dignity(planet: &str, sign: &str, degree: f64) -> &'static str {
    if let Some((exalted, peak)) = primitive::exaltation(planet) {
        let band_end = match planet {
            "Moon" => 4.0,
            "Mercury" => 16.0,
            _ => 30.0,
        };
        if sign == exalted && degree < band_end {
            return if (degree - peak).abs() < 1.0 {
                "deep_exaltation"
            } else {
                "exaltation"
            };
        }
        if sign == primitive::offset_sign(exalted, 7) {
            return "debilitation";
        }
    }
    let mt = match planet {
        "Sun" => Some(("Leo", 0.0, 20.0)),
        "Moon" => Some(("Taurus", 4.0, 30.0)),
        "Mars" => Some(("Aries", 0.0, 12.0)),
        "Mercury" => Some(("Virgo", 16.0, 20.0)),
        "Jupiter" => Some(("Sagittarius", 0.0, 10.0)),
        "Venus" => Some(("Libra", 0.0, 15.0)),
        "Saturn" => Some(("Aquarius", 0.0, 20.0)),
        _ => None,
    };
    if let Some((mt, start, end)) = mt {
        if sign == mt && degree >= start && degree <= end {
            return "moolatrikona";
        }
    }
    if primitive::own_signs(planet).contains(&sign) {
        "own_sign"
    } else {
        "neutral"
    }
}
pub fn varga_dignity(planets: &Value, d1: &Value, raw_variants: &Value) -> Result<Value, String> {
    let planets = planets
        .as_array()
        .ok_or("Varga dignity planets must be an array")?;
    objects(d1)?;
    let variants = crate::india_varga::normalize_varga_variants(raw_variants);
    let mut result = Vec::new();
    for item in planets {
        let id = item["id"]
            .as_str()
            .ok_or("Varga dignity planet has no id")?;
        let mut row = json!({"id":id,"label":item["label"],"d1":item["dignity"]});
        if let Some(obj) = object(d1, id) {
            let lon = longitude(obj)?;
            let mut dignified = Vec::new();
            for v in primitive::VARGA_GROUPS[3].1 {
                let vlon = crate::india_varga::varga_position(
                    lon,
                    *v,
                    variants.get(v).map(String::as_str),
                );
                if ["deep_exaltation", "exaltation", "moolatrikona", "own_sign"].contains(&dignity(
                    id,
                    primitive::sign_of_lon(vlon),
                    vlon.rem_euclid(30.0),
                )) {
                    dignified.push(*v);
                }
            }
            row["amsa"] = Value::Object(
                primitive::VARGA_GROUPS
                    .iter()
                    .map(|(group, _)| ((*group).into(), primitive::amsa_bala(&dignified, group)))
                    .collect(),
            );
        }
        result.push(row);
    }
    Ok(json!(result))
}
fn rich_nakshatra(lon: f64) -> Result<Value, String> {
    let mut result = crate::india_dasha::nakshatra_from_lon(lon)?;
    let index = result["index"].as_u64().unwrap() as usize;
    static TABLE: OnceLock<Value> = OnceLock::new();
    result["detail"] = TABLE.get_or_init(|| {
        serde_json::from_str(NAKSHATRA_RICH).expect("Static original nakshatra table")
    })[index - 1]
        .clone();
    result["number28"] = json!(primitive::nakshatra_number_28(lon, index as i64));
    if primitive::is_abhijit(lon) {
        result["abhijitLabel"] = json!("牛");
    }
    Ok(result)
}
fn nakshatras(display: &Value) -> Result<Value, String> {
    objects(display)?;
    let mut result = Map::new();
    for id in primitive::JYOTISH_PLANETS.into_iter().chain(["Asc"]) {
        if let Some(obj) = object(display, id) {
            result.insert(id.into(), rich_nakshatra(longitude(obj)?)?);
        }
    }
    Ok(Value::Object(result))
}
fn dasha_lord(key: &str) -> Value {
    let (id, years) = match key {
        "Ketu" => ("South Node", 7),
        "Venus" => ("Venus", 20),
        "Sun" => ("Sun", 6),
        "Moon" => ("Moon", 10),
        "Mars" => ("Mars", 7),
        "Rahu" => ("North Node", 18),
        "Jupiter" => ("Jupiter", 16),
        "Saturn" => ("Saturn", 19),
        "Mercury" => ("Mercury", 17),
        _ => unreachable!(),
    };
    json!({"key":key,"id":id,"label":planet_label(id),"years":years})
}
fn panchanga(display: &Value, d1: &Value) -> Result<Value, String> {
    const TITHI: [&str; 15] = [
        "Pratipada",
        "Dvitiya",
        "Tritiya",
        "Chaturthi",
        "Panchami",
        "Shashthi",
        "Saptami",
        "Ashtami",
        "Navami",
        "Dashami",
        "Ekadashi",
        "Dwadashi",
        "Trayodashi",
        "Chaturdashi",
        "Purnima/Amavasya",
    ];
    const YOGA: [&str; 27] = [
        "Vishkambha",
        "Priti",
        "Ayushman",
        "Saubhagya",
        "Shobhana",
        "Atiganda",
        "Sukarman",
        "Dhriti",
        "Shula",
        "Ganda",
        "Vriddhi",
        "Dhruva",
        "Vyaghata",
        "Harshana",
        "Vajra",
        "Siddhi",
        "Vyatipata",
        "Variyan",
        "Parigha",
        "Shiva",
        "Siddha",
        "Sadhya",
        "Shubha",
        "Shukla",
        "Brahma",
        "Indra",
        "Vaidhriti",
    ];
    let sun = object(d1, "Sun").map(longitude).transpose()?.unwrap_or(0.0);
    let moon = object(d1, "Moon")
        .map(longitude)
        .transpose()?
        .unwrap_or(0.0);
    let angle = primitive::norm(moon - sun);
    let tithi = primitive::segment_index(angle, 12.0, 30) as usize + 1;
    let sum = primitive::norm(sun + moon);
    let span = 360.0 / 27.0;
    let yoga = primitive::segment_index(sum, span, 27) as usize;
    let karana = primitive::segment_index(angle, 6.0, 60) as usize;
    let name = match karana {
        0 => "Kimstughna",
        57 => "Shakuni",
        58 => "Chatushpada",
        59 => "Naga",
        _ => [
            "Bava", "Balava", "Kaulava", "Taitila", "Gara", "Vanija", "Vishti",
        ][(karana - 1) % 7],
    };
    let jd = primitive::source_number(&chart(d1)["date"]["jd"])?;
    let zone = primitive::source_number(&chart(d1)["date"]["utcoffset"]["value"])?;
    let lat = primitive::source_number(&chart(d1)["geo"]["lat"])?;
    let lon = primitive::source_number(&chart(d1)["geo"]["lon"])?;
    let civil = primitive::local_weekday(jd, zone) as usize;
    let vara = primitive::vedic_weekday(jd, lat, lon, zone).0 as usize;
    let lords = [
        "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn",
    ];
    Ok(
        json!({"vara":{"index":vara,"name":(["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][vara]),
        "label":(["星期日","星期一","星期二","星期三","星期四","星期五","星期六"][vara]),"lord":dasha_lord(lords[vara]),
        "basis":"sunrise","civilIndex":civil,"civilName":(["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][civil]),
        "civilLabel":(["星期日","星期一","星期二","星期三","星期四","星期五","星期六"][civil])},
        "tithi":{"index":tithi,"name":if tithi==15{"Purnima"}else if tithi==30{"Amavasya"}else{TITHI[(tithi-1)%15]},"paksha":if tithi<=15{"Shukla"}else{"Krishna"},"angle":angle,"progress":angle.rem_euclid(12.0)/12.0},
        "nakshatra":rich_nakshatra(moon)?,"yoga":{"index":yoga+1,"name":YOGA[yoga],"progress":sum.rem_euclid(span)/span},
        "karana":{"index":karana+1,"name":name},"sunrise":chart(display)["sunrise"]}),
    )
}
fn graha_drishti(display: &Value) -> Result<Value, String> {
    let sign_map = planet_sign_map(display)?;
    let signs = sign_map.as_object().unwrap();
    let mut result = Vec::new();
    for id in primitive::JYOTISH_PLANETS {
        let houses: &[usize] = match id {
            "Mars" => &[4, 7, 8],
            "Jupiter" | "North Node" | "South Node" => &[5, 7, 9],
            "Saturn" => &[3, 7, 10],
            _ => &[7],
        };
        if let Some(source) = signs.get(id) {
            for house in houses {
                let target = (source.as_u64().unwrap() as usize + house - 1) % 12;
                let receives = signs
                    .iter()
                    .filter(|(p, s)| p.as_str() != id && s.as_u64() == Some(target as u64))
                    .map(|(p, _)| p.as_str())
                    .collect::<Vec<_>>();
                result.push(json!({"giver":id,"giverLabel":planet_label(id),"aspectHouse":house,
                "targetSign":primitive::SIGNS[target],"targetSignLabel":SIGN_CN[target],"receives":receives}));
            }
        }
    }
    Ok(json!(result))
}
fn node_rasi_drishti(display: &Value) -> Result<Value, String> {
    let signs = planet_sign_map(display)?;
    let mut result = Vec::new();
    for id in ["North Node", "South Node"] {
        if let Some(idx) = signs[id].as_u64() {
            for target in primitive::rasi_drishti(primitive::SIGNS[idx as usize]) {
                let receives = signs
                    .as_object()
                    .unwrap()
                    .iter()
                    .filter(|(p, s)| {
                        p.as_str() != id && s.as_u64() == Some(primitive::index_of(target) as u64)
                    })
                    .map(|(p, _)| p.as_str())
                    .collect::<Vec<_>>();
                result.push(json!({"giver":id,"giverLabel":planet_label(id),"kind":"rasiDrishti","note":"节点主照(rasi drishti)",
                "targetSign":target,"targetSignLabel":sign_label(target),"receives":receives}));
            }
        }
    }
    Ok(json!(result))
}
fn graha_yuddha(display: &Value, params: &Value) -> Result<Value, String> {
    let criterion = if params["yuddhaCriterion"].as_str() == Some("longitude") {
        "longitude"
    } else {
        "latitude"
    };
    let objs = ["Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
        .into_iter()
        .filter_map(|id| object(display, id).map(|obj| (id, obj)))
        .collect::<Vec<_>>();
    let mut pairs = Vec::new();
    for i in 0..objs.len() {
        for j in i + 1..objs.len() {
            let (a, oa) = objs[i];
            let (b, ob) = objs[j];
            if sign(oa)? != sign(ob)? {
                continue;
            }
            let (al, bl) = (longitude(oa)?, longitude(ob)?);
            let sep = (al - bl).abs().rem_euclid(360.0);
            let sep = sep.min(360.0 - sep);
            if sep >= 1.0 {
                continue;
            }
            let a_wins = if criterion == "longitude" {
                al <= bl
            } else {
                let latitude = |o: &Value| {
                    let raw = &o["lat"];
                    if raw.is_null()
                        || raw == false
                        || raw == ""
                        || raw == 0
                        || raw == 0.0
                        || raw.as_array().is_some_and(|a| a.is_empty())
                        || raw.as_object().is_some_and(|a| a.is_empty())
                    {
                        Ok(0.0)
                    } else {
                        primitive::source_number(raw)
                    }
                };
                match (latitude(oa), latitude(ob)) {
                    (Ok(a_lat), Ok(b_lat)) => a_lat >= b_lat,
                    _ => return Ok(json!({"available":false})),
                }
            };
            let (winner, loser) = if a_wins { (a, b) } else { (b, a) };
            pairs.push(json!({"a":a,"aLabel":planet_label(a),"b":b,"bLabel":planet_label(b),
            "winner":winner,"winnerLabel":planet_label(winner),"loser":loser,"loserLabel":planet_label(loser),"sepDeg":primitive::round_decimal(sep,3)}));
        }
    }
    Ok(json!({"available":true,"pairs":pairs,"criterion":criterion,"basis":"d1"}))
}
#[cfg(test)]
mod source_war_conversion_regression {
    use super::*;
    #[test]
    fn latitude_comparison_consumes_source_numeric_strings() {
        let display = json!({"chart":{"objects":[
            {"id":"Mars","sign":"Taurus","lon":45.0,"lat":"0"},
            {"id":"Mercury","sign":"Taurus","lon":45.1,"lat":"1"}
        ]}});
        let result = graha_yuddha(&display, &json!({"yuddhaCriterion":"latitude"})).unwrap();
        assert_eq!(result["pairs"][0]["winner"], "Mercury");
    }
}
fn graha_maitri(display: &Value) -> Result<Value, String> {
    let signs = planet_signs(display, &primitive::SEVEN)?;
    let planets = primitive::SEVEN
        .into_iter()
        .filter(|p| signs.get(*p).is_some())
        .collect::<Vec<_>>();
    if planets.is_empty() {
        return Ok(json!({"available":false}));
    }
    let mut matrix = Vec::new();
    for a in &planets {
        let mut cells = Vec::new();
        for b in &planets {
            if a == b {
                cells.push(json!({"planet":b,"planetLabel":planet_label(b),"self":true}));
                continue;
            }
            let nat = primitive::natural_relation(a, b);
            let tat = primitive::tatkalika_relation(a, b, &signs);
            let comp = primitive::compound_relation(a, b, &signs);
            cells.push(json!({"planet":b,"planetLabel":planet_label(b),"natural":nat,"naturalCn":match nat{"friend"=>"友","neutral"=>"中","enemy"=>"敌",_=>nat},
                "temporal":tat,"temporalCn":match tat{Some("friend")=>"临友",Some("enemy")=>"临敌",_=>"—"},
                "compound":comp,"compoundCn":match comp{Some("adhimitra")=>"大友",Some("mitra")=>"友",Some("sama")=>"中立",Some("satru")=>"敌",Some("adhisatru")=>"大敌",_=>"—"}}));
        }
        matrix.push(json!({"planet":a,"planetLabel":planet_label(a),"cells":cells}));
    }
    let rasi=primitive::SIGNS.into_iter().map(|s|{let seen=primitive::rasi_drishti(s);json!({"sign":s,"signLabel":sign_label(s),"aspects":seen,"aspectLabels":seen.iter().map(|s|sign_label(s)).collect::<Vec<_>>()})}).collect::<Vec<_>>();
    Ok(
        json!({"available":true,"basis":"d1","planets":planets,"planetLabels":planets.iter().map(|p|planet_label(p)).collect::<Vec<_>>(),"matrix":matrix,
        "legend":[{"key":"adhimitra","label":"大友"},{"key":"mitra","label":"友"},{"key":"sama","label":"中立"},{"key":"satru","label":"敌"},{"key":"adhisatru","label":"大敌"}],"rasiDrishti":rasi}),
    )
}

pub fn arudha_pada(reference: &str, lord_sign: &str) -> &'static str {
    let n = primitive::house_distance(reference, lord_sign);
    let landed = primitive::offset_sign(lord_sign, n as i64);
    if [1, 7].contains(&primitive::house_distance(reference, landed)) {
        primitive::offset_sign(landed, 10)
    } else {
        landed
    }
}
pub fn argala_signs(reference: &str, reverse: bool) -> Value {
    let offset = |distance: i64| {
        primitive::sign_at(
            primitive::index_of(reference) as i64
                + if reverse {
                    -(distance - 1)
                } else {
                    distance - 1
                },
        )
    };
    let mut argala = Map::new();
    let mut virodha = Map::new();
    for dist in [2, 4, 11, 5] {
        argala.insert(dist.to_string(), json!(offset(dist)));
    }
    for dist in [12, 10, 3, 9] {
        virodha.insert(dist.to_string(), json!(offset(dist)));
    }
    json!({"argala":argala,"virodha":virodha})
}

fn ashtakavarga(display: &Value) -> Result<Value, String> {
    let mut natal = Map::new();
    for id in primitive::SEVEN {
        if let Some(obj) = object(display, id) {
            natal.insert(id.into(), json!(sign_index(longitude(obj)?)));
        }
    }
    if let Some(asc) = object(display, "Asc") {
        natal.insert("Lagna".into(), json!(sign_index(longitude(asc)?)));
    }
    if natal.len() < 8 {
        return Ok(json!({"available":false,"reason":"missing_planets"}));
    }
    static TABLE: OnceLock<Value> = OnceLock::new();
    let table = TABLE.get_or_init(|| {
        serde_json::from_str(BENEFIC_HOUSES).expect("Static original benefic house table")
    });
    let mut bhinna = Map::new();
    let mut sarva = [0_i64; 12];
    let mut sodhana = Map::new();
    let mut kakshya = Map::new();
    let mut pinda = Map::new();
    const KAKSHYA: [&str; 8] = [
        "Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon", "Lagna",
    ];
    const RASI_GUNAKARA: [i64; 12] = [7, 10, 8, 4, 10, 5, 7, 8, 9, 5, 11, 12];
    const GRAHA_GUNAKARA: [i64; 7] = [5, 5, 8, 5, 10, 7, 5];
    let occupied = primitive::SEVEN
        .iter()
        .map(|p| natal[*p].as_i64().unwrap())
        .collect::<Vec<_>>();
    for target in primitive::SEVEN {
        let mut values = [0_i64; 12];
        let row = &table[target];
        for (contributor, houses) in row.as_object().unwrap() {
            if let Some(source) = natal[contributor].as_u64() {
                for house in houses.as_array().unwrap() {
                    values[(source as usize + house.as_u64().unwrap() as usize - 1) % 12] += 1;
                }
            }
        }
        for i in 0..12 {
            sarva[i] += values[i];
        }
        let reduced = primitive::sodhana(&json!(values), &occupied)?;
        let rasi_pinda = (0..12).map(|i| reduced[i] * RASI_GUNAKARA[i]).sum::<i64>();
        let graha_pinda = primitive::SEVEN
            .iter()
            .enumerate()
            .map(|(i, p)| reduced[natal[*p].as_u64().unwrap() as usize] * GRAHA_GUNAKARA[i])
            .sum::<i64>();
        pinda.insert(
            target.into(),
            json!({"rasiPinda":rasi_pinda,"grahaPinda":graha_pinda,"total":rasi_pinda+graha_pinda}),
        );
        sodhana.insert(target.into(), json!(reduced));
        bhinna.insert(
            target.into(),
            Value::Object(
                primitive::SIGNS
                    .iter()
                    .enumerate()
                    .map(|(i, s)| ((*s).into(), json!(values[i])))
                    .collect(),
            ),
        );
        let grid = (0..12)
            .map(|idx| {
                KAKSHYA
                    .iter()
                    .map(|lord| {
                        let source = natal[*lord].as_i64().unwrap();
                        let distance = (idx - source).rem_euclid(12) + 1;
                        i64::from(
                            row[*lord]
                                .as_array()
                                .map(|houses| houses.iter().any(|h| h.as_i64() == Some(distance)))
                                .unwrap_or(false),
                        )
                    })
                    .collect::<Vec<_>>()
            })
            .collect::<Vec<_>>();
        kakshya.insert(target.into(), json!(grid));
    }
    Ok(json!({"available":true,"bhinna":bhinna,"sodhana":sodhana,
        "sarva":Value::Object(primitive::SIGNS.iter().enumerate().map(|(i,s)|((*s).into(),json!(sarva[i]))).collect()),
        "sarvaBySign":primitive::SIGNS.iter().enumerate().map(|(i,s)|json!({"sign":s,"label":SIGN_CN[i],"bindu":sarva[i]})).collect::<Vec<_>>(),
        "kakshya":kakshya,"kakshyaLords":KAKSHYA,"sodhyaPinda":pinda}))
}
fn sign_lords(sign: &str) -> &'static [&'static str] {
    match sign {
        "Aries" => &["Mars"],
        "Taurus" | "Libra" => &["Venus"],
        "Gemini" | "Virgo" => &["Mercury"],
        "Cancer" => &["Moon"],
        "Leo" => &["Sun"],
        "Scorpio" => &["Mars", "South Node"],
        "Sagittarius" | "Pisces" => &["Jupiter"],
        "Capricorn" => &["Saturn"],
        "Aquarius" => &["Saturn", "North Node"],
        _ => &[],
    }
}
fn arudha_of_sign(reference: &str, signs: &Value, longitudes: &Value) -> Option<&'static str> {
    let lords = sign_lords(reference);
    let dignified = |p: &&str| {
        signs[*p]
            .as_str()
            .map(|s| {
                primitive::own_signs(p).contains(&s)
                    || primitive::exaltation(p)
                        .map(|(ex, _)| ex == s)
                        .unwrap_or(false)
            })
            .unwrap_or(false)
    };
    let mut pool = lords.iter().copied().filter(dignified).collect::<Vec<_>>();
    if pool.is_empty() {
        pool = lords.to_vec();
    }
    // Stable descending degrees retain the source's traditional-first tie rule.
    pool.sort_by(|a, b| {
        let degree = |p: &str| {
            longitudes[p]
                .as_f64()
                .map(|lon| lon.rem_euclid(30.0))
                .unwrap_or(-1.0)
        };
        degree(b).partial_cmp(&degree(a)).unwrap()
    });
    pool.first()
        .and_then(|p| signs[*p].as_str())
        .map(|s| arudha_pada(reference, s))
}
fn argala_for_sign(reference: &str, signs: &Value) -> Value {
    const BENEFICS: [&str; 4] = ["Moon", "Jupiter", "Venus", "Mercury"];
    const MALEFICS: [&str; 5] = ["Sun", "Mars", "Saturn", "North Node", "South Node"];
    let planets = |s: &str| {
        signs
            .as_object()
            .unwrap()
            .iter()
            .filter(|(_, value)| value.as_str() == Some(s))
            .map(|(p, _)| p.as_str())
            .collect::<Vec<_>>()
    };
    let reverse = planets(reference).contains(&"South Node");
    let geo = argala_signs(reference, reverse);
    let third =
        primitive::sign_at(primitive::index_of(reference) as i64 + if reverse { -2 } else { 2 });
    let third_planets = planets(third);
    let mal = third_planets
        .iter()
        .filter(|p| MALEFICS.contains(p))
        .count();
    let ben = third_planets
        .iter()
        .filter(|p| BENEFICS.contains(p))
        .count();
    let flipped = mal >= 2 && mal > ben;
    let mut argala = Vec::new();
    let mut virodha = Vec::new();
    let row = |distance: i64, s: &str| {
        let ps = planets(s);
        json!({"dist":distance,"sign":s,"planets":ps,"count":ps.len(),
            "subha":ps.iter().filter(|p|BENEFICS.contains(p)).collect::<Vec<_>>(),"papa":ps.iter().filter(|p|MALEFICS.contains(p)).collect::<Vec<_>>()})
    };
    for d in [2, 4, 11, 5] {
        argala.push(row(d, geo["argala"][d.to_string()].as_str().unwrap()));
    }
    for d in [12, 10, 3, 9] {
        let s = geo["virodha"][d.to_string()].as_str().unwrap();
        if d == 3 && flipped {
            let mut r = row(d, s);
            r["flippedFromVirodha"] = json!(true);
            argala.push(r);
        } else {
            let ps = planets(s);
            virodha.push(json!({"dist":d,"sign":s,"planets":ps,"count":ps.len()}));
        }
    }
    let argala_count = argala
        .iter()
        .map(|r| r["count"].as_u64().unwrap())
        .sum::<u64>();
    let virodha_count = virodha
        .iter()
        .map(|r| r["count"].as_u64().unwrap())
        .sum::<u64>();
    json!({"ref":reference,"reverse":reverse,"thirdFlip":flipped,"argala":argala,"virodha":virodha,
        "argalaCount":argala_count,"virodhaCount":virodha_count,"netStronger":if argala_count>virodha_count{"argala"}else if argala_count<virodha_count{"virodha"}else{"equal"}})
}
fn arudha(d1: &Value) -> Result<Value, String> {
    let Some(asc) = object(d1, "Asc") else {
        return Ok(json!({"available":false}));
    };
    let lagna = sign(asc)?;
    let signs = planet_signs(d1, &primitive::JYOTISH_PLANETS)?;
    let mut longitudes = Map::new();
    for id in primitive::JYOTISH_PLANETS {
        if let Some(obj) = object(d1, id) {
            longitudes.insert(id.into(), json!(longitude(obj)?));
        }
    }
    let longitudes = Value::Object(longitudes);
    let mut houses = Vec::new();
    let mut argala = Map::new();
    let mut graha = Map::new();
    for h in 1..=12 {
        let reference = primitive::offset_sign(lagna, h);
        let pada = arudha_of_sign(reference, &signs, &longitudes);
        houses.push(json!({"house":h,"label":format!("A{h}"),"refSign":reference,"sign":pada,"signIndex":pada.map(|s|primitive::index_of(s)+1)}));
        argala.insert(h.to_string(), argala_for_sign(reference, &signs));
    }
    for (id, reference) in signs.as_object().unwrap() {
        let reference = reference.as_str().unwrap();
        let pada = arudha_of_sign(reference, &signs, &longitudes);
        graha.insert(id.into(),json!({"planet":id,"refSign":reference,"sign":pada,"signIndex":pada.map(|s|primitive::index_of(s)+1)}));
    }
    Ok(
        json!({"lagnaSign":lagna,"houseArudhas":houses,"arudhaLagna":arudha_of_sign(lagna,&signs,&longitudes),
        "upapadaLagna":arudha_of_sign(primitive::offset_sign(lagna,12),&signs,&longitudes),"argala":argala,"grahaPadas":graha,"available":true}),
    )
}
fn jaimini(_display: &Value, params: &Value, d1: &Value) -> Result<Value, String> {
    let display = d1;
    let mut longitudes = Map::new();
    for id in primitive::KARAKA_PLANETS {
        if let Some(obj) = object(display, id) {
            longitudes.insert(id.into(), json!(longitude(obj)?));
        }
    }
    let seven = primitive::seven_karaka_scheme(&params["karakaScheme"]);
    let scheme = if seven { "7" } else { "8" };
    let karakas = primitive::chara_karakas(&Value::Object(longitudes), &json!(scheme))?;
    let mut rows = Vec::new();
    for row in karakas.as_array().unwrap() {
        let id = row["planet"].as_str().unwrap();
        let obj = object(display, id).unwrap();
        let s = sign(obj)?;
        rows.push(json!({"karaka":row["full"],"karakaLabel":row["label"],"planet":id,"label":planet_label(id),
            "sign":s,"signLabel":sign_label(s),"signlon":obj["signlon"],"karakaDegree":row["degree"]}));
    }
    Ok(
        json!({"charaKarakas":rows,"karakaScheme":scheme,"basis":"d1","ayurTriPair":ayur_tri_pair(display,d1)}),
    )
}
fn last_sunrise(d1: &Value) -> Result<f64, String> {
    let jd = primitive::source_number(&chart(d1)["date"]["jd"])?;
    let lat = primitive::source_number(&chart(d1)["geo"]["lat"])?;
    let lon = primitive::source_number(&chart(d1)["geo"]["lon"])?;
    // A session guards all Swiss mutable state, including direct sunrise FFI.
    let _session = horosa_ephe::EphemerisSession::new(None)?;
    let mut star = [0 as c_char; 1];
    let mut geo = [lon, lat, 0.0];
    let mut result = [0.0; 10];
    let mut error = [0 as c_char; 256];
    let status = unsafe {
        swe_rise_trans(
            jd - 1.0,
            0,
            star.as_mut_ptr(),
            2,
            1,
            geo.as_mut_ptr(),
            0.0,
            0.0,
            result.as_mut_ptr(),
            error.as_mut_ptr(),
        )
    };
    if status < -2 || status == -1 {
        return Err("Sunrise calculation failed".into());
    }
    // The original accepts Swiss status -2 (circumpolar), whose returned JD is 0.
    Ok(result[0])
}
pub(crate) fn ayur_tri_pair(display: &Value, d1: &Value) -> Value {
    let asc = object(d1, "Asc").or_else(|| object(display, "Asc"));
    let moon = object(d1, "Moon").or_else(|| object(display, "Moon"));
    let sat = object(d1, "Saturn");
    let sun = object(d1, "Sun");
    let (Some(asc), Some(moon), Some(sat), Some(sun)) = (asc, moon, sat, sun) else {
        return json!({"available":false,"reason":"missing_points"});
    };
    let Ok(sunrise) = last_sunrise(d1) else {
        return json!({"available":false,"reason":"sunrise_unavailable"});
    };
    let calculate = || -> Result<Value, String> {
        let jd = primitive::source_number(&chart(d1)["date"]["jd"])?;
        let elapsed = (jd - sunrise) * 1440.0;
        let sun_at_sunrise = primitive::norm(longitude(sun)? - 0.98565 * (elapsed / 1440.0));
        let hl = primitive::norm(sun_at_sunrise + elapsed * 0.5);
        let (asc, moon, sat) = (
            primitive::norm(longitude(asc)?),
            primitive::norm(longitude(moon)?),
            primitive::norm(longitude(sat)?),
        );
        let quality = |lon| primitive::quality(primitive::SIGNS[sign_index(lon)]);
        let verdict = |a, b| match (quality(a), quality(b)) {
            ("movable", "movable") | ("fixed", "dual") | ("dual", "fixed") => "purna",
            ("fixed", "fixed") | ("movable", "dual") | ("dual", "movable") => "alpa",
            _ => "madhya",
        };
        let label = |band| match band {
            "purna" => "长寿 Pūrṇa(约64-100)",
            "alpa" => "短寿 Alpa(约0-32)",
            _ => "中寿 Madhya(约32-64)",
        };
        let mut pairs = Vec::new();
        let mut votes = [0_u64; 3];
        for (name, an, a, bn, b) in [
            ("Lagna × Hora Lagna", "Lagna", asc, "Hora Lagna", hl),
            ("Moon × Lagna", "Moon", moon, "Lagna", asc),
            ("Saturn × Hora Lagna", "Saturn", sat, "Hora Lagna", hl),
        ] {
            let v = verdict(a, b);
            votes[match v {
                "purna" => 0,
                "madhya" => 1,
                _ => 2,
            }] += 1;
            let (sa, sb) = (
                primitive::SIGNS[sign_index(a)],
                primitive::SIGNS[sign_index(b)],
            );
            pairs.push(json!({"name":name,"aPoint":an,"bPoint":bn,"aSign":sa,"aSignLabel":sign_label(sa),
                "bSign":sb,"bSignLabel":sign_label(sb),"aQuality":quality(a),"bQuality":quality(b),"verdict":v,"verdictLabel":label(v)}));
        }
        let max = *votes.iter().max().unwrap();
        let leaders = (0..3).filter(|i| votes[*i] == max).collect::<Vec<_>>();
        let majority = if leaders.len() == 1 {
            ["purna", "madhya", "alpa"][leaders[0]]
        } else {
            "madhya"
        };
        Ok(
            json!({"available":true,"pairs":pairs,"votes":{"purna":votes[0],"madhya":votes[1],"alpa":votes[2]},
            "majority":majority,"band":majority,"bandLabel":label(majority),"horaLagnaLon":primitive::round_decimal(hl,4),
            "note":"三对法·古籍通行版本(各版配对略异);同质=本档(动长/固短/双中),混合取第三态;仅档位参考,不作寿命断言。"}),
        )
    };
    calculate().unwrap_or_else(|error| json!({"available":false,"reason":error}))
}

// Static source tables copied verbatim; all chart calculations remain native.
const NAKSHATRA_RICH: &str = r##"[{"index":1,"sanskrit":"Ashwini","labelCn":"娄","rangeStart":0.0,"lord":"Ketu","activity":"被动","varna":"吠舍","facing":"水平","windDir":"南","gunas":"RRR","purushartha":"法","element":"地","gender":"阳","gana":"神","bodyPart":"膝·脚上半","symbol":"马头","deity":"Ashwini-Kumaras","yoniAnimal":"马","rangeEnd":13.3333},{"index":2,"sanskrit":"Bharani","labelCn":"胃","rangeStart":13.3333,"lord":"Venus","activity":"平衡","varna":"种姓外","facing":"向下","windDir":"西","gunas":"RRT","purushartha":"利","element":"地","gender":"阴","gana":"人","bodyPart":"头·脚底","symbol":"女阴","deity":"Yama","yoniAnimal":"象","rangeEnd":26.6666},{"index":3,"sanskrit":"Krittika","labelCn":"昴","rangeStart":26.6667,"lord":"Sun","activity":"主动","varna":"婆罗门","facing":"向下","windDir":"北","gunas":"RRS","purushartha":"欲","element":"地","gender":"阴","gana":"鬼","bodyPart":"臀·腰·头上半(后)","symbol":"剃刀","deity":"Agni","yoniAnimal":"羊","rangeEnd":40.0},{"index":4,"sanskrit":"Rohini","labelCn":"毕","rangeStart":40.0,"lord":"Moon","activity":"平衡","varna":"首陀罗","facing":"向上","windDir":"东","gunas":"RTR","purushartha":"解脱","element":"地","gender":"阴","gana":"人","bodyPart":"腰·腿·肚·踝","symbol":"牛车/皇室座车","deity":"Brahma","yoniAnimal":"蛇","rangeEnd":53.3333},{"index":5,"sanskrit":"Mrigashira","labelCn":"觜","rangeStart":53.3333,"lord":"Mars","activity":"被动","varna":"奴僕","facing":"水平","windDir":"南","gunas":"RTT","purushartha":"解脱","element":"地","gender":"中","gana":"神","bodyPart":"眼睛·眉毛","symbol":"鹿头","deity":"Soma","yoniAnimal":"蛇","rangeEnd":66.6666},{"index":6,"sanskrit":"Ardra","labelCn":"参","rangeStart":66.6667,"lord":"Rahu","activity":"平衡","varna":"屠夫","facing":"向上","windDir":"西","gunas":"RTS","purushartha":"欲","element":"水","gender":"阴","gana":"人","bodyPart":"颈后上端·眼睛","symbol":"钻石/泪珠","deity":"Rudra","yoniAnimal":"犬","rangeEnd":80.0},{"index":7,"sanskrit":"Punarvasu","labelCn":"井","rangeStart":80.0,"lord":"Jupiter","activity":"被动","varna":"吠舍","facing":"水平","windDir":"北","gunas":"RSR","purushartha":"利","element":"水","gender":"阳","gana":"神","bodyPart":"手指·鼻子","symbol":"弓","deity":"Aditi","yoniAnimal":"猫","rangeEnd":93.3333},{"index":8,"sanskrit":"Pushya","labelCn":"鬼","rangeStart":93.3333,"lord":"Saturn","activity":"被动","varna":"刹帝利","facing":"向上","windDir":"东","gunas":"RST","purushartha":"法","element":"水","gender":"阳","gana":"神","bodyPart":"嘴·脸","symbol":"花/箭/圆","deity":"Brihaspati","yoniAnimal":"羊","rangeEnd":106.6666},{"index":9,"sanskrit":"Ashlesha","labelCn":"柳","rangeStart":106.6667,"lord":"Mercury","activity":"主动","varna":"种姓外","facing":"向下","windDir":"南","gunas":"RSS","purushartha":"法","element":"水","gender":"阴","gana":"鬼","bodyPart":"关节·指甲·耳朵","symbol":"蛇","deity":"Nagas","yoniAnimal":"猫","rangeEnd":120.0},{"index":10,"sanskrit":"Magha","labelCn":"星","rangeStart":120.0,"lord":"Ketu","activity":"主动","varna":"首陀罗","facing":"向下","windDir":"西","gunas":"TRR","purushartha":"利","element":"水","gender":"阴","gana":"鬼","bodyPart":"脚·身左侧","symbol":"肩上轿子","deity":"Pitris","yoniAnimal":"鼠","rangeEnd":133.3333},{"index":11,"sanskrit":"PurvaPhalguni","labelCn":"张","rangeStart":133.3333,"lord":"Venus","activity":"平衡","varna":"婆罗门","facing":"向下","windDir":"北","gunas":"TRT","purushartha":"欲","element":"水","gender":"阴","gana":"人","bodyPart":"性器官","symbol":"床前脚","deity":"Bhaga","yoniAnimal":"鼠","rangeEnd":146.6666},{"index":12,"sanskrit":"UttaraPhalguni","labelCn":"翼","rangeStart":146.6667,"lord":"Sun","activity":"平衡","varna":"刹帝利","facing":"向上","windDir":"东","gunas":"TRS","purushartha":"解脱","element":"火","gender":"阴","gana":"人","bodyPart":"性器官·左手","symbol":"床后二脚","deity":"Aryaman","yoniAnimal":"牛","rangeEnd":160.0},{"index":13,"sanskrit":"Hasta","labelCn":"轸","rangeStart":160.0,"lord":"Moon","activity":"被动","varna":"吠舍","facing":"水平","windDir":"南","gunas":"TTR","purushartha":"解脱","element":"火","gender":"阳","gana":"神","bodyPart":"手·手指头","symbol":"手","deity":"Savitar","yoniAnimal":"水牛","rangeEnd":173.3333},{"index":14,"sanskrit":"Chitra","labelCn":"角","rangeStart":173.3333,"lord":"Mars","activity":"主动","varna":"奴僕","facing":"水平","windDir":"西","gunas":"TTT","purushartha":"欲","element":"火","gender":"阴","gana":"鬼","bodyPart":"颈·前额","symbol":"珍珠","deity":"Tvashtar","yoniAnimal":"虎","rangeEnd":186.6666},{"index":15,"sanskrit":"Swati","labelCn":"亢","rangeStart":186.6667,"lord":"Rahu","activity":"被动","varna":"屠夫","facing":"水平","windDir":"北","gunas":"TTS","purushartha":"利","element":"火","gender":"阴","gana":"神","bodyPart":"胸部·肠","symbol":"珊瑚","deity":"Vayu","yoniAnimal":"水牛","rangeEnd":200.0},{"index":16,"sanskrit":"Vishakha","labelCn":"氐","rangeStart":200.0,"lord":"Jupiter","activity":"主动","varna":"种姓外","facing":"向下","windDir":"东","gunas":"TSR","purushartha":"法","element":"火","gender":"阴","gana":"鬼","bodyPart":"手臂·乳房","symbol":"辘轳/转盘","deity":"Indra-Agni","yoniAnimal":"虎","rangeEnd":213.3333},{"index":17,"sanskrit":"Anuradha","labelCn":"房","rangeStart":213.3333,"lord":"Saturn","activity":"被动","varna":"首陀罗","facing":"水平","windDir":"南","gunas":"TST","purushartha":"法","element":"火","gender":"阳","gana":"神","bodyPart":"乳房·胃·子宫·肠","symbol":"莲花","deity":"Mitra","yoniAnimal":"鹿","rangeEnd":226.6666},{"index":18,"sanskrit":"Jyeshtha","labelCn":"心","rangeStart":226.6667,"lord":"Mercury","activity":"主动","varna":"奴僕","facing":"水平","windDir":"西","gunas":"TSS","purushartha":"利","element":"风","gender":"阴","gana":"鬼","bodyPart":"颈·身右侧","symbol":"耳坠","deity":"Indra","yoniAnimal":"鹿","rangeEnd":240.0},{"index":19,"sanskrit":"Mula","labelCn":"尾","rangeStart":240.0,"lord":"Ketu","activity":"主动","varna":"屠夫","facing":"向下","windDir":"北","gunas":"SRR","purushartha":"欲","element":"风","gender":"中","gana":"鬼","bodyPart":"脚·身左侧","symbol":"狮尾/绑根","deity":"Nirriti","yoniAnimal":"犬","rangeEnd":253.3333},{"index":20,"sanskrit":"PurvaAshadha","labelCn":"箕","rangeStart":253.3333,"lord":"Venus","activity":"平衡","varna":"婆罗门","facing":"向下","windDir":"东","gunas":"SRT","purushartha":"解脱","element":"风","gender":"阴","gana":"人","bodyPart":"大腿骨·背部","symbol":"象牙/风扇","deity":"Apas","yoniAnimal":"猴","rangeEnd":266.6666},{"index":21,"sanskrit":"UttaraAshadha","labelCn":"斗","rangeStart":266.6667,"lord":"Sun","activity":"平衡","varna":"刹帝利","facing":"向上","windDir":"南","gunas":"SRS","purushartha":"解脱","element":"风","gender":"阴","gana":"人","bodyPart":"腰·大腿","symbol":"床板","deity":"Vishwadevas","yoniAnimal":"獴","rangeEnd":280.0},{"index":22,"sanskrit":"Shravana","labelCn":"女","rangeStart":280.0,"lord":"Moon","activity":"被动","varna":"种姓外","facing":"向上","windDir":"北","gunas":"STR","purushartha":"利","element":"风","gender":"阴","gana":"神","bodyPart":"耳朵·性器官","symbol":"耳朵","deity":"Vishnu","yoniAnimal":"猴","rangeEnd":293.3333},{"index":23,"sanskrit":"Dhanishtha","labelCn":"虚","rangeStart":293.3333,"lord":"Mars","activity":"主动","varna":"奴僕","facing":"向上","windDir":"东","gunas":"STT","purushartha":"法","element":"乙太","gender":"阴","gana":"鬼","bodyPart":"背部·肛门","symbol":"鼓/笛","deity":"Vasus","yoniAnimal":"狮","rangeEnd":306.6666},{"index":24,"sanskrit":"Shatabhisha","labelCn":"危","rangeStart":306.6667,"lord":"Rahu","activity":"主动","varna":"屠夫","facing":"向上","windDir":"南","gunas":"STS","purushartha":"法","element":"乙太","gender":"中","gana":"鬼","bodyPart":"颌骨·右大腿","symbol":"一百颗星","deity":"Varuna","yoniAnimal":"马","rangeEnd":320.0},{"index":25,"sanskrit":"PurvaBhadra","labelCn":"室","rangeStart":320.0,"lord":"Jupiter","activity":"被动","varna":"婆罗门","facing":"向下","windDir":"西","gunas":"SSR","purushartha":"利","element":"乙太","gender":"阳","gana":"人","bodyPart":"脚掌·左大腿股·身侧","symbol":"刀剑","deity":"Aja-Ekapada","yoniAnimal":"狮","rangeEnd":333.3333},{"index":26,"sanskrit":"UttaraBhadra","labelCn":"壁","rangeStart":333.3333,"lord":"Saturn","activity":"平衡","varna":"刹帝利","facing":"向上","windDir":"北","gunas":"SST","purushartha":"欲","element":"乙太","gender":"阳","gana":"人","bodyPart":"胫·脚掌·身侧(含肋)","symbol":"双生子","deity":"Ahir-Budhnya","yoniAnimal":"牛","rangeEnd":346.6666},{"index":27,"sanskrit":"Revati","labelCn":"奎","rangeStart":346.6667,"lord":"Mercury","activity":"平衡","varna":"首陀罗","facing":"水平","windDir":"东","gunas":"SSS","purushartha":"解脱","element":"乙太","gender":"阴","gana":"神","bodyPart":"腹部·鼠蹊·脚踝","symbol":"鱼","deity":"Pushan","yoniAnimal":"象","rangeEnd":360.0}]"##;
const BENEFIC_HOUSES: &str = r##"{"Sun":{"Sun":[1,2,4,7,8,9,10,11],"Moon":[3,6,10,11],"Mars":[1,2,4,7,8,9,10,11],"Mercury":[3,5,6,9,10,11,12],"Jupiter":[5,6,9,11],"Venus":[6,7,12],"Saturn":[1,2,4,7,8,9,10,11],"Lagna":[3,4,6,10,11,12]},"Moon":{"Sun":[3,6,7,8,10,11],"Moon":[1,3,6,7,10,11],"Mars":[2,3,5,6,9,10,11],"Mercury":[1,3,4,5,7,8,10,11],"Jupiter":[1,4,7,8,10,11,12],"Venus":[3,4,5,7,9,10,11],"Saturn":[3,5,6,11],"Lagna":[3,6,10,11]},"Mars":{"Sun":[3,5,6,10,11],"Moon":[3,6,11],"Mars":[1,2,4,7,8,10,11],"Mercury":[3,5,6,11],"Jupiter":[6,10,11,12],"Venus":[6,8,11,12],"Saturn":[1,4,7,8,9,10,11],"Lagna":[1,3,6,10,11]},"Mercury":{"Sun":[5,6,9,11,12],"Moon":[2,4,6,8,10,11],"Mars":[1,2,4,7,8,9,10,11],"Mercury":[1,3,5,6,9,10,11,12],"Jupiter":[6,8,11,12],"Venus":[1,2,3,4,5,8,9,11],"Saturn":[1,2,4,7,8,9,10,11],"Lagna":[1,2,4,6,8,10,11]},"Jupiter":{"Sun":[1,2,3,4,7,8,9,10,11],"Moon":[2,5,7,9,11],"Mars":[1,2,4,7,8,10,11],"Mercury":[1,2,4,5,6,9,10,11],"Jupiter":[1,2,3,4,7,8,10,11],"Venus":[2,5,6,9,10,11],"Saturn":[3,5,6,12],"Lagna":[1,2,4,5,6,7,9,10,11]},"Venus":{"Sun":[8,11,12],"Moon":[1,2,3,4,5,8,9,11,12],"Mars":[3,5,6,9,11,12],"Mercury":[3,5,6,9,11],"Jupiter":[5,8,9,10,11],"Venus":[1,2,3,4,5,8,9,10,11],"Saturn":[3,4,5,8,9,10,11],"Lagna":[1,2,3,4,5,8,9,11]},"Saturn":{"Sun":[1,2,4,7,8,10,11],"Moon":[3,6,11],"Mars":[3,5,6,10,11,12],"Mercury":[6,8,9,10,11,12],"Jupiter":[5,6,11,12],"Venus":[6,11,12],"Saturn":[3,5,6,11],"Lagna":[1,3,4,6,10,11]}}"##;

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::sync::OnceLock;
    fn oracle() -> &'static Value {
        static ORACLE: OnceLock<Value> = OnceLock::new();
        ORACLE.get_or_init(|| {
            serde_json::from_str(include_str!("../test-data/india-basics-oracle.json")).unwrap()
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
                    .unwrap_or_else(|| panic!("{path}: not a number {actual}"));
                assert!((got - want).abs() <= 1e-10, "{path}: {got} != {want}");
            }
            Value::Array(want) => {
                let got = actual
                    .as_array()
                    .unwrap_or_else(|| panic!("{path}: not an array {actual}"));
                assert_eq!(got.len(), want.len(), "{path}: length");
                for (i, (got, want)) in got.iter().zip(want).enumerate() {
                    assert_source(got, want, &format!("{path}[{i}]"));
                }
            }
            Value::Object(want) => {
                let got = actual
                    .as_object()
                    .unwrap_or_else(|| panic!("{path}: not an object {actual}"));
                assert_eq!(got.len(), want.len(), "{path}: key count");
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
    fn india_basics_complete_analyses_match_actual_source() {
        initialize_ephemeris();
        for case in oracle()["cases"].as_array().unwrap() {
            let actual = compute_india_basics(
                &case["display"],
                &case["params"],
                if case["d1"].is_null() {
                    None
                } else {
                    Some(&case["d1"])
                },
            )
            .unwrap();
            assert_source(&actual, &case["expected"], case["id"].as_str().unwrap());
            assert_source(
                &planet_sign_map(&case["display"]).unwrap(),
                &case["planetSignMap"],
                "planetSignMap",
            );
            let actual = varga_dignity(
                &case["vargaDignityInput"],
                if case["d1"].is_null() {
                    &case["display"]
                } else {
                    &case["d1"]
                },
                &case["params"]["vargaVariant"],
            )
            .unwrap();
            assert_source(&actual, &case["vargaDignity"], "vargaDignity");
        }
    }
    #[test]
    fn india_basics_panchanga_nakshatra_yuddha_boundaries_match_actual_source() {
        initialize_ephemeris();
        for case in oracle()["methodCases"].as_array().unwrap() {
            let mut output = serde_json::Map::new();
            for name in case["methods"].as_array().unwrap() {
                let method = name.as_str().unwrap();
                let actual = compute_india_basic_method(
                    method,
                    &case["display"],
                    &case["params"],
                    if case["d1"].is_null() {
                        None
                    } else {
                        Some(&case["d1"])
                    },
                )
                .unwrap();
                output.insert(method.into(), actual);
            }
            assert_source(
                &Value::Object(output),
                &case["expected"],
                case["id"].as_str().unwrap(),
            );
        }
    }
    #[test]
    fn india_basics_all_primitives_match_actual_source() {
        for (index, case) in oracle()["primitiveCases"]
            .as_array()
            .unwrap()
            .iter()
            .enumerate()
        {
            let actual =
                crate::india_primitives::oracle_call(case["name"].as_str().unwrap(), &case["args"]);
            if case.get("expectedError").is_some() {
                assert!(actual.is_err());
                continue;
            }
            assert_source(
                &actual.unwrap(),
                &case["expected"],
                &format!("primitive[{index}]: {}", case["name"]),
            );
        }
    }
    #[test]
    fn india_basics_dignity_all_boundaries_match_actual_source() {
        for (index, case) in oracle()["dignityCases"]
            .as_array()
            .unwrap()
            .iter()
            .enumerate()
        {
            assert_source(
                &json!(dignity(
                    case["id"].as_str().unwrap(),
                    case["sign"].as_str().unwrap(),
                    case["degree"].as_f64().unwrap()
                )),
                &case["expected"],
                &format!("dignity[{index}]"),
            );
        }
    }
    #[test]
    fn india_basics_actual_native_charts_match_original_analysis() {
        initialize_ephemeris();
        let mut count = 0;
        for case in oracle()["cases"].as_array().unwrap() {
            let id = case["id"].as_str().unwrap();
            // These ten cases intentionally remove original chart objects.
            if id.starts_with("missing-") {
                continue;
            }
            let d1 = crate::india_kernel::compute_india_kernel(&case["params"])
                .unwrap_or_else(|error| panic!("{id}: {error}"));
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
            let actual = compute_india_basics(&display, &case["params"], Some(&d1)).unwrap();
            assert_source(&actual, &case["expected"], id);
            count += 1;
        }
        assert_eq!(count, 102);
    }
}
