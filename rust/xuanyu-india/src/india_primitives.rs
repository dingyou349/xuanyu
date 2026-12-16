//! Source-parity Jyotish primitive helpers, independent of chart construction.
use serde_json::{json, Value};
use std::collections::BTreeSet;

pub const SIGNS: [&str; 12] = [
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
pub const SEVEN: [&str; 7] = [
    "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn",
];
pub const SIGN_LORDS: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Saturn", "Jupiter",
];
pub fn truthy(value: &Value) -> bool {
    match value {
        Value::Null | Value::Bool(false) => false,
        Value::Number(n) => n.as_f64() != Some(0.0),
        Value::String(s) => !s.is_empty(),
        Value::Array(a) => !a.is_empty(),
        Value::Object(o) => !o.is_empty(),
        Value::Bool(true) => true,
    }
}
pub fn zone_hours_lenient(v: &Value) -> f64 {
    if let Some(n) = v.as_f64() {
        return n;
    }
    if let Some(s) = v.as_str() {
        let raw = s.trim();
        if let Some((h, m)) = raw.trim_start_matches(['+', '-']).split_once(':') {
            if let (Ok(h), Ok(m)) = (h.parse::<f64>(), m.parse::<f64>()) {
                return (if raw.starts_with('-') { -1. } else { 1. }) * (h + m / 60.);
            }
        }
        return raw.parse().unwrap_or(0.);
    }
    0.
}
pub fn chart_body(data: &Value) -> &Value {
    data.get("chart").unwrap_or(data)
}
pub fn chart_objects(data: &Value) -> Result<&Vec<Value>, String> {
    chart_body(data)
        .get("objects")
        .and_then(Value::as_array)
        .ok_or_else(|| "India chart objects must be an array".into())
}
pub fn chart_object<'a>(data: &'a Value, id: &str) -> Option<&'a Value> {
    chart_body(data)["objects"]
        .as_array()?
        .iter()
        .find(|o| o["id"].as_str() == Some(id))
}
pub fn object_sign(obj: &Value) -> Result<&str, String> {
    obj["sign"]
        .as_str()
        .ok_or_else(|| "India object has no sign".into())
}
pub fn planet_signs(data: &Value, planets: &[&str]) -> Result<Value, String> {
    let mut result = serde_json::Map::new();
    for planet in planets {
        if let Some(obj) = chart_object(data, planet) {
            result.insert((*planet).into(), json!(object_sign(obj)?));
        }
    }
    Ok(Value::Object(result))
}
pub const JYOTISH_PLANETS: [&str; 9] = [
    "Sun",
    "Moon",
    "Mars",
    "Mercury",
    "Jupiter",
    "Venus",
    "Saturn",
    "North Node",
    "South Node",
];
pub const KARAKA_PLANETS: [&str; 8] = [
    "Sun",
    "Moon",
    "Mars",
    "Mercury",
    "Jupiter",
    "Venus",
    "Saturn",
    "North Node",
];
pub const VARGA_GROUPS: [(&str, &[i64]); 4] = [
    ("shadvarga", &[1, 2, 3, 9, 12, 30]),
    ("saptavarga", &[1, 2, 3, 7, 9, 12, 30]),
    ("dasavarga", &[1, 2, 3, 7, 9, 10, 12, 16, 30, 60]),
    (
        "shodasavarga",
        &[1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60],
    ),
];
pub fn norm(value: f64) -> f64 {
    value.rem_euclid(360.0)
}

pub(crate) fn segment_index(value: f64, span: f64, count: i64) -> i64 {
    ((value / span + 1e-9).floor() as i64).clamp(0, count - 1)
}

/// Flatlib Datetime.fromJD(...).date.dayofweek(), Sunday = 0.
pub(crate) fn local_weekday(jd: f64, zone_hours: f64) -> i64 {
    (((jd + zone_hours / 24.0).round_ties_even().rem_euclid(7.0) as i64) + 1).rem_euclid(7)
}

/// v3.12 shared Vedic day: the local date of the last sunrise. Polar failure
/// retains the civil weekday and exposes the unavailable sunrise explicitly.
pub(crate) fn vedic_weekday(jd: f64, lat: f64, lon: f64, zone_hours: f64) -> (i64, Option<f64>) {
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
    }
    let civil = local_weekday(jd, zone_hours);
    let Ok(_session) = xuanyu_ephe::EphemerisSession::new(None) else {
        return (civil, None);
    };
    let mut geo = [lon, lat, 0.0];
    let mut output = [0.0; 10];
    let mut error = [0 as c_char; 256];
    // SAFETY: the live session serializes Swiss state; all buffers use the
    // Swiss documented sizes and no fixed-star name is supplied.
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
            output.as_mut_ptr(),
            error.as_mut_ptr(),
        )
    };
    let sunrise = output[0];
    if status < 0 || !sunrise.is_finite() || !(jd - 1.5 < sunrise && sunrise <= jd + 1e-9) {
        (civil, None)
    } else {
        (local_weekday(sunrise, zone_hours), Some(sunrise))
    }
}
/// CPython float floor division uses the remainder before correcting a quotient.
pub fn floor_div(value: f64, divisor: f64) -> f64 {
    let remainder = value % divisor;
    let mut quotient = (value - remainder) / divisor;
    if remainder != 0.0 && remainder.is_sign_negative() != divisor.is_sign_negative() {
        quotient -= 1.0;
    }
    let floor = quotient.floor();
    if quotient - floor > 0.5 {
        floor + 1.0
    } else {
        floor
    }
}
pub fn round_decimal(value: f64, places: usize) -> f64 {
    format!("{value:.places$}").parse().unwrap()
}
pub fn own_signs(planet: &str) -> &'static [&'static str] {
    match planet {
        "Sun" => &["Leo"],
        "Moon" => &["Cancer"],
        "Mars" => &["Aries", "Scorpio"],
        "Mercury" => &["Gemini", "Virgo"],
        "Jupiter" => &["Sagittarius", "Pisces"],
        "Venus" => &["Taurus", "Libra"],
        "Saturn" => &["Capricorn", "Aquarius"],
        _ => &[],
    }
}
pub fn exaltation(planet: &str) -> Option<(&'static str, f64)> {
    Some(match planet {
        "Sun" => ("Aries", 10.0),
        "Moon" => ("Taurus", 3.0),
        "Mars" => ("Capricorn", 28.0),
        "Mercury" => ("Virgo", 15.0),
        "Jupiter" => ("Cancer", 5.0),
        "Venus" => ("Pisces", 27.0),
        "Saturn" => ("Libra", 20.0),
        "North Node" => ("Taurus", 20.0),
        "South Node" => ("Scorpio", 20.0),
        _ => return None,
    })
}

pub fn quality(sign: &str) -> &'static str {
    if ["Aries", "Cancer", "Libra", "Capricorn"].contains(&sign) {
        "movable"
    } else if ["Taurus", "Leo", "Scorpio", "Aquarius"].contains(&sign) {
        "fixed"
    } else {
        "dual"
    }
}
pub fn is_odd(sign: &str) -> bool {
    ["Aries", "Gemini", "Leo", "Libra", "Sagittarius", "Aquarius"].contains(&sign)
}
pub fn index_of(sign: &str) -> usize {
    SIGNS.iter().position(|s| *s == sign).unwrap_or(0)
}
pub fn sign_at(index: i64) -> &'static str {
    SIGNS[index.rem_euclid(12) as usize]
}
pub fn offset_sign(sign: &str, offset: i64) -> &'static str {
    sign_at(index_of(sign) as i64 + (offset - 1).rem_euclid(12))
}
pub fn house_distance(from: &str, to: &str) -> usize {
    ((index_of(to) + 12 - index_of(from)) % 12) + 1
}
pub fn natural_relation(from: &str, to: &str) -> &'static str {
    if from == to {
        return "self";
    }
    let (friends, enemies): (&[&str], &[&str]) = match from {
        "Sun" => (&["Moon", "Mars", "Jupiter"], &["Venus", "Saturn"]),
        "Moon" => (&["Sun", "Mercury"], &[]),
        "Mars" => (&["Sun", "Moon", "Jupiter"], &["Mercury"]),
        "Mercury" => (&["Sun", "Venus"], &["Moon"]),
        "Jupiter" => (&["Sun", "Moon", "Mars"], &["Mercury", "Venus"]),
        "Venus" => (&["Mercury", "Saturn"], &["Sun", "Moon"]),
        "Saturn" => (&["Mercury", "Venus"], &["Sun", "Moon", "Mars"]),
        _ => (&[], &[]),
    };
    if friends.contains(&to) {
        "friend"
    } else if enemies.contains(&to) {
        "enemy"
    } else {
        "neutral"
    }
}
pub fn tatkalika_relation(from: &str, to: &str, signs: &Value) -> Option<&'static str> {
    if from == to {
        return None;
    }
    let (a, b) = (signs.get(from)?.as_str()?, signs.get(to)?.as_str()?);
    Some(if [2, 3, 4, 10, 11, 12].contains(&house_distance(a, b)) {
        "friend"
    } else {
        "enemy"
    })
}
pub fn compound_relation(from: &str, to: &str, signs: &Value) -> Option<&'static str> {
    let natural = natural_relation(from, to);
    let temporal = tatkalika_relation(from, to, signs)?;
    Some(match (natural, temporal) {
        ("friend", "friend") => "adhimitra",
        ("neutral", "friend") => "mitra",
        ("enemy", "enemy") => "adhisatru",
        ("neutral", "enemy") => "satru",
        ("friend", "enemy") | ("enemy", "friend") => "sama",
        _ => return None,
    })
}
pub fn compound_friendly(from: &str, to: &str, signs: &Value) -> bool {
    matches!(
        compound_relation(from, to, signs),
        Some("adhimitra" | "mitra")
    )
}
pub fn friend_signs(planet: &str, signs: &Value) -> Vec<&'static str> {
    SIGNS
        .into_iter()
        .filter(|sign| {
            SEVEN.iter().any(|other| {
                *other != planet
                    && compound_friendly(planet, other, signs)
                    && own_signs(other).contains(sign)
            })
        })
        .collect()
}
pub fn rasi_drishti(sign: &str) -> Vec<&'static str> {
    let q = quality(sign);
    SIGNS
        .into_iter()
        .filter(|s| match q {
            "movable" => quality(s) == "fixed" && *s != offset_sign(sign, 2),
            "fixed" => quality(s) == "movable" && *s != offset_sign(sign, 12),
            _ => quality(s) == "dual" && *s != sign,
        })
        .collect()
}
pub fn rasi_aspects(from: &str, to: &str) -> bool {
    rasi_drishti(from).contains(&to)
}
pub fn karaka_degree(planet: &str, lon: f64) -> f64 {
    let degree = lon.rem_euclid(30.0);
    if planet == "North Node" {
        30.0 - degree
    } else {
        degree
    }
}
pub fn source_number(value: &Value) -> Result<f64, String> {
    value
        .as_f64()
        .or_else(|| {
            value.as_str().and_then(|s| {
                crate::india_varga::normalize_python_numeric_string(s)?
                    .parse()
                    .ok()
            })
        })
        .or_else(|| value.as_bool().map(|b| if b { 1.0 } else { 0.0 }))
        .filter(|n| n.is_finite())
        .ok_or_else(|| format!("Invalid source numeric value {value}"))
}

pub fn python_float_error(value: &Value) -> String {
    match value {
        Value::String(_) => format!(
            "could not convert string to float: {}",
            crate::india_virtual_points::python_repr(value)
        ),
        Value::Null => "float() argument must be a string or a real number, not 'NoneType'".into(),
        Value::Array(_) => "float() argument must be a string or a real number, not 'list'".into(),
        Value::Object(_) => "float() argument must be a string or a real number, not 'dict'".into(),
        Value::Number(_) => "int too large to convert to float".into(),
        Value::Bool(_) => unreachable!("Boolean is accepted by the source float conversion"),
    }
}

/// Exact Python int conversion for cyclic indexes, including arbitrary integer
/// strings. Narrow only after reducing the decimal digits to the needed cycle.
pub fn source_integer_modulo(value: &Value, modulus: i64) -> Result<i64, String> {
    if modulus <= 0 {
        return Err("Integer modulus must be positive".into());
    }
    let raw = if let Some(s) = value.as_str() {
        crate::india_varga::normalize_python_numeric_string(s).ok_or("Invalid source integer")?
    } else if let Some(n) = value.as_i64() {
        n.to_string()
    } else if let Some(n) = value.as_u64() {
        n.to_string()
    } else {
        let n = source_number(value)?;
        if !n.is_finite() {
            return Err("Invalid source integer".into());
        }
        format!("{:.0}", n.trunc())
    };
    let negative = raw.starts_with('-');
    let digits = raw.strip_prefix(['-', '+']).unwrap_or(&raw);
    if digits.is_empty() || !digits.bytes().all(|c| c.is_ascii_digit()) {
        return Err("Invalid source integer".into());
    }
    if value.is_string() && digits.len() > 4300 {
        return Err("Source integer text exceeds 4300 decimal digits".into());
    }
    let mut residue = 0i128;
    for c in digits.bytes() {
        residue = (residue * 10 + i128::from(c - b'0')) % i128::from(modulus);
    }
    let residue = residue as i64;
    Ok(if negative {
        (-residue).rem_euclid(modulus)
    } else {
        residue
    })
}

#[cfg(test)]
mod source_conversion_regressions {
    use super::*;
    #[test]
    fn primitive_float_strings_preserve_python_digit_separators() {
        let result = chara_karakas(&json!({"Sun":"1_2.34","Moon":"0.5"}), &json!("8")).unwrap();
        let encoded = result.to_string();
        assert!(encoded.contains("12.34") && encoded.contains("Sun"));
        for invalid in ["_12", "12_", "1__2", "1_.2", "1e_2"] {
            assert!(
                source_number(&json!(invalid)).is_err(),
                "accepted {invalid}"
            );
        }
    }
    #[test]
    fn bav_integer_strings_do_not_accept_fractional_or_exponent_notation() {
        for invalid in ["1.5", "1e1", "1.0"] {
            assert!(
                trikona_sodhana(&json!(vec![invalid; 12])).is_err(),
                "accepted {invalid}"
            );
        }
        assert_eq!(
            trikona_sodhana(&json!(vec!["1_2"; 12])).unwrap(),
            vec![0; 12]
        );
        assert_eq!(trikona_sodhana(&json!(vec![1.5; 12])).unwrap(), vec![0; 12]);
    }
}
pub fn seven_karaka_scheme(value: &Value) -> bool {
    value.as_str() == Some("7") || value.as_i64() == Some(7)
}
pub fn chara_karakas(longitudes: &Value, scheme: &Value) -> Result<Value, String> {
    let seven = seven_karaka_scheme(scheme);
    let labels = if seven {
        &["AK", "AmK", "BK", "MK", "PK", "GK", "DK"][..]
    } else {
        &["AK", "AmK", "BK", "MK", "PiK", "PK", "GK", "DK"][..]
    };
    let fulls = if seven {
        &[
            "Atmakaraka",
            "Amatyakaraka",
            "Bhratrikaraka",
            "Matrikaraka",
            "Putrakaraka",
            "Gnatikaraka",
            "Darakaraka",
        ][..]
    } else {
        &[
            "Atmakaraka",
            "Amatyakaraka",
            "Bhratrikaraka",
            "Matrikaraka",
            "Pitrikaraka",
            "Putrakaraka",
            "Gnatikaraka",
            "Darakaraka",
        ][..]
    };
    let mut rows = Vec::new();
    for planet in KARAKA_PLANETS {
        if seven && planet == "North Node" {
            continue;
        }
        if let Some(lon) = longitudes.get(planet) {
            rows.push((planet, karaka_degree(planet, source_number(lon)?)));
        }
    }
    rows.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap());
    Ok(json!(rows.into_iter().enumerate().map(|(i,(planet,degree))|json!({"planet":planet,"label":labels[i],"full":fulls[i],"degree":round_decimal(degree,4)})).collect::<Vec<_>>()))
}
pub fn sign_of_lon(lon: f64) -> &'static str {
    SIGNS[floor_div(lon, 30.0).rem_euclid(12.0) as usize]
}
pub fn varga_sign(lon: f64, varga: i64) -> &'static str {
    sign_of_lon(crate::india_varga::varga_position(lon, varga, None))
}
pub fn is_vargottama(lon: f64, varga: i64) -> bool {
    sign_of_lon(lon) == varga_sign(lon, varga)
}
pub fn amsa_name(group: &str, count: i64) -> Option<&'static str> {
    let names: &[&str] = match group {
        "shadvarga" => &["Kimsuka", "Vyanjana", "Chamara", "Chatra", "Kundala"],
        "saptavarga" => &[
            "Kimsuka", "Vyanjana", "Chamara", "Chatra", "Kundala", "Mukuta",
        ],
        "dasavarga" => &[
            "Parijata",
            "Uttama",
            "Gopura",
            "Simhasana",
            "Paravata",
            "Devaloka",
            "Brahmaloka",
            "Airavata",
            "Sridhama",
        ],
        "shodasavarga" => &[
            "Bhedaka",
            "Kusuma",
            "Nagapurusha",
            "Kanduka",
            "Kerala",
            "Kalpavriksha",
            "Chandanavana",
            "Poornachandra",
            "Uchchaisrava",
            "Dhanvantari",
            "Suryakanta",
            "Vidruma",
            "Indrasana",
            "Goloka",
            "SreeVallabha",
        ],
        _ => &[],
    };
    if count < 2 {
        None
    } else {
        names.get((count - 2) as usize).copied()
    }
}
pub fn varga_signs(lon: f64, group: &str) -> Value {
    Value::Object(
        VARGA_GROUPS
            .iter()
            .find(|(g, _)| *g == group)
            .map(|(_, members)| *members)
            .unwrap_or(&[])
            .iter()
            .map(|v| (v.to_string(), json!(varga_sign(lon, *v))))
            .collect(),
    )
}
pub fn amsa_bala(dignified: &[i64], group: &str) -> Value {
    let set: BTreeSet<_> = dignified.iter().copied().collect();
    let count = VARGA_GROUPS
        .iter()
        .find(|(g, _)| *g == group)
        .map(|(_, members)| members.iter().filter(|v| set.contains(v)).count())
        .unwrap_or(0);
    json!({"group":group,"count":count,"amsa":amsa_name(group,count as i64)})
}
pub fn rudra_8th(sign: &str) -> Option<&'static str> {
    SIGNS
        .iter()
        .position(|s| *s == sign)
        .map(|i| SIGNS[[7, 2, 9, 8, 3, 10, 1, 8, 3, 2, 9, 4][i]])
}
pub fn rudra_candidate_signs(lagna: &str) -> Value {
    json!([rudra_8th(lagna), rudra_8th(offset_sign(lagna, 7))])
}
pub fn trishoola(rudra: &str) -> Value {
    json!([rudra, offset_sign(rudra, 5), offset_sign(rudra, 9)])
}
pub fn is_abhijit(lon: f64) -> bool {
    (276.0 + 40.0 / 60.0..280.0 + 53.0 / 60.0 + 20.0 / 3600.0).contains(&norm(lon))
}
pub fn nakshatra_number_28(lon: f64, index27: i64) -> i64 {
    if is_abhijit(lon) {
        22
    } else if index27 <= 21 {
        index27
    } else {
        index27 + 1
    }
}
pub fn is_combust(planet: &str, lon: f64, sun: f64, retrograde: bool) -> bool {
    let orb = match (planet, retrograde) {
        ("Moon", _) => 12.0,
        ("Mars", _) => 17.0,
        ("Mercury", true) => 12.0,
        ("Mercury", false) => 14.0,
        ("Jupiter", _) => 11.0,
        ("Venus", true) => 8.0,
        ("Venus", false) => 10.0,
        ("Saturn", _) => 15.0,
        _ => return false,
    };
    (norm(lon - sun + 180.0) - 180.0).abs() < orb
}
pub fn baladi_avastha(sign: &str, degree: f64) -> Value {
    let mut band = floor_div(degree, 6.0).clamp(0.0, 4.0) as usize;
    if [
        "Taurus",
        "Cancer",
        "Virgo",
        "Scorpio",
        "Capricorn",
        "Pisces",
    ]
    .contains(&sign)
    {
        band = 4 - band;
    }
    json!({"key":(["Bala","Kumara","Yuva","Vriddha","Mrita"][band]),"label":(["婴儿","少年","青年","老年","死亡"][band]),"index":band+1})
}
fn bav_values(values: &Value) -> Result<Vec<i64>, String> {
    let integer = |value: &Value| -> Result<i64, String> {
        if let Some(text) = value.as_str() {
            crate::india_varga::parse_python_int(text)
                .ok_or_else(|| format!("Invalid source integer value {value}"))
        } else if let Some(number) = value.as_i64() {
            Ok(number)
        } else {
            let number = source_number(value)?;
            if number < i64::MIN as f64 || number >= i64::MAX as f64 {
                return Err("BAV integer exceeds supported scalar range".into());
            }
            Ok(number.trunc() as i64)
        }
    };
    let mut result = vec![0; 12];
    if let Some(list) = values.as_array() {
        if list.len() < 12 {
            return Err("BAV must contain 12 entries".into());
        }
        for i in 0..12 {
            result[i] = integer(&list[i])?;
        }
    } else if let Some(map) = values.as_object() {
        for (sign, value) in map {
            if let Some(i) = SIGNS.iter().position(|s| *s == sign) {
                result[i] = integer(value)?;
            }
        }
    } else {
        return Err("BAV must be an array or object".into());
    }
    Ok(result)
}
pub fn trikona_sodhana(values: &Value) -> Result<Vec<i64>, String> {
    let mut out = bav_values(values)?;
    for start in 0..4 {
        let min = out[start].min(out[start + 4]).min(out[start + 8]);
        for i in [start, start + 4, start + 8] {
            out[i] -= min;
        }
    }
    Ok(out)
}
pub fn ekadhipatya_sodhana(values: &Value, occupied: &[i64]) -> Result<Vec<i64>, String> {
    let mut out = bav_values(values)?;
    let occupied: BTreeSet<_> = occupied.iter().map(|s| s.rem_euclid(12) as usize).collect();
    for (a, b) in [(0, 7), (1, 6), (2, 5), (8, 11), (9, 10)] {
        if out[a] == 0 || out[b] == 0 {
            continue;
        }
        match (occupied.contains(&a), occupied.contains(&b)) {
            (true, false) => out[b] = if out[b] > out[a] { out[a] } else { 0 },
            (false, true) => out[a] = if out[a] > out[b] { out[b] } else { 0 },
            (false, false) => {
                let min = if out[a] == out[b] {
                    0
                } else {
                    out[a].min(out[b])
                };
                out[a] = min;
                out[b] = min;
            }
            _ => (),
        }
    }
    Ok(out)
}
pub fn sodhana(values: &Value, occupied: &[i64]) -> Result<Vec<i64>, String> {
    ekadhipatya_sodhana(&json!(trikona_sodhana(values)?), occupied)
}

#[cfg(test)]
mod v312_vedic_day_tests {
    use super::*;
    #[test]
    fn before_sunrise_belongs_to_the_previous_vedic_weekday() {
        let jd = xuanyu_ephe::julian_day(1990, 1, 1, 5.0, true) - 8.0 / 24.0;
        assert_eq!(local_weekday(jd, 8.0), 1);
        let (weekday, sunrise) = vedic_weekday(jd, 39.9, 116.4, 8.0);
        assert_eq!(weekday, 0);
        assert!(sunrise.is_some_and(|sr| jd - 1.5 < sr && sr <= jd));
    }

    #[test]
    fn polar_no_sunrise_falls_back_to_the_civil_day() {
        let jd = xuanyu_ephe::julian_day(2024, 6, 21, 12.0, true);
        let (weekday, sunrise) = vedic_weekday(jd, 89.0, 0.0, 0.0);
        assert_eq!(weekday, local_weekday(jd, 0.0));
        assert_eq!(sunrise, None);
    }

    #[test]
    fn civil_weekday_reduces_large_python_integer_days_before_narrowing() {
        for (jd, expected) in [(-1e20, 6), (1e20, 3), (1e300, 2)] {
            assert_eq!(local_weekday(jd, 0.0), expected, "{jd}");
        }
    }
}

#[cfg(test)]
pub(crate) fn oracle_call(name: &str, args: &Value) -> Result<Value, String> {
    use serde_json::json;
    let string = |i: usize| args[i].as_str().unwrap();
    let number = |i: usize| args[i].as_f64().unwrap();
    let integer = |i: usize| args[i].as_i64().unwrap();
    let numbers = |i: usize| {
        args[i]
            .as_array()
            .unwrap()
            .iter()
            .map(|v| v.as_i64().unwrap())
            .collect::<Vec<_>>()
    };
    Ok(match name {
        "quality" => json!(quality(string(0))),
        "is_odd" => json!(is_odd(string(0))),
        "index_of" => json!(index_of(string(0))),
        "sign_at" => json!(sign_at(integer(0))),
        "offset_sign" => json!(offset_sign(string(0), integer(1))),
        "house_distance" => json!(house_distance(string(0), string(1))),
        "natural_relation" => json!(natural_relation(string(0), string(1))),
        "tatkalika_relation" => json!(tatkalika_relation(string(0), string(1), &args[2])),
        "compound_relation" => json!(compound_relation(string(0), string(1), &args[2])),
        "compound_friendly" => json!(compound_friendly(string(0), string(1), &args[2])),
        "friend_signs" => json!(friend_signs(string(0), &args[1])),
        "rasi_drishti" => json!(rasi_drishti(string(0))),
        "rasi_aspects" => json!(rasi_aspects(string(0), string(1))),
        "_karaka_degree" => json!(karaka_degree(string(0), number(1))),
        "chara_karakas" => chara_karakas(&args[0], args.get(1).unwrap_or(&json!("8")))?,
        "sign_of_lon" => json!(sign_of_lon(number(0))),
        "varga_sign" => json!(varga_sign(number(0), integer(1))),
        "is_vargottama" => json!(is_vargottama(number(0), integer(1))),
        "amsa_name" => json!(amsa_name(string(0), integer(1))),
        "varga_signs" => varga_signs(number(0), string(1)),
        "amsa_bala" => amsa_bala(&numbers(0), string(1)),
        "rudra_8th" => json!(rudra_8th(string(0))),
        "rudra_candidate_signs" => rudra_candidate_signs(string(0)),
        "trishoola" => trishoola(string(0)),
        "is_abhijit" => json!(is_abhijit(number(0))),
        "nakshatra_number_28" => json!(nakshatra_number_28(number(0), integer(1))),
        "is_combust" => json!(is_combust(
            string(0),
            number(1),
            number(2),
            args[3].as_bool().unwrap()
        )),
        "baladi_avastha" => baladi_avastha(string(0), number(1)),
        "sodhana" => json!(sodhana(&args[0], &numbers(1))?),
        "trikona_sodhana" => json!(trikona_sodhana(&args[0])?),
        "ekadhipatya_sodhana" => json!(ekadhipatya_sodhana(&args[0], &numbers(1))?),
        "arudha_pada" => json!(crate::india_basics::arudha_pada(string(0), string(1))),
        "argala_signs" => crate::india_basics::argala_signs(string(0), args[1].as_bool().unwrap()),
        _ => return Err(format!("Unknown test primitive {name}")),
    })
}
