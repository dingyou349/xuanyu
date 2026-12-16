//! India varga pure calculations, ported from the pinned reference varga.py.
use serde_json::{json, Value};
use std::collections::BTreeMap;

pub const VARGA_ENGINE_VERSION: &str = "india_kernel_varga_v2";

const DEFINITIONS: [(i64, &str); 20] = [
    (1, "Rashi"),
    (2, "Hora"),
    (3, "Drekkana"),
    (4, "Chaturthamsa"),
    (5, "Panchamsa"),
    (6, "Shashthamsa"),
    (7, "Saptamsa"),
    (8, "Ashtamsa"),
    (9, "Navamsa"),
    (10, "Dasamsa"),
    (11, "Rudramsa"),
    (12, "Dwadasamsa"),
    (16, "Shodasamsa"),
    (20, "Vimsamsa"),
    (24, "Chaturvimsamsa"),
    (27, "Nakshatramsa"),
    (30, "Trimsamsa"),
    (40, "Khavedamsa"),
    (45, "Akshavedamsa"),
    (60, "Shashtiamsa"),
];

const SIGN_NAMES: [&str; 12] = [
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

const D60_NAMES: [&str; 60] = [
    "Ghora",
    "Rākṣasa",
    "Deva",
    "Kubera",
    "Yakṣa",
    "Kinnara",
    "Bhraṣṭa",
    "Kulaghna",
    "Garala",
    "Vahni",
    "Māyā",
    "Puriṣaka",
    "Apāmpati",
    "Marut",
    "Kāla",
    "Sarpa",
    "Amṛta",
    "Indu",
    "Mṛdu",
    "Komala",
    "Heramba",
    "Brahmā",
    "Viṣṇu",
    "Maheśvara",
    "Deva",
    "Ārdra",
    "Kalināśa",
    "Kṣitīśvara",
    "Kamalākara",
    "Gulika",
    "Mṛtyu",
    "Kāla",
    "Dāvāgni",
    "Ghora",
    "Yama",
    "Kaṇṭaka",
    "Sudhā",
    "Amṛta",
    "Pūrṇacandra",
    "Viṣadagdha",
    "Kulanāśa",
    "Vaṃśakṣaya",
    "Utpāta",
    "Kāla",
    "Saumya",
    "Komala",
    "Śītala",
    "Karāladaṃṣṭra",
    "Candramukhī",
    "Pravīṇa",
    "Kālapāvaka",
    "Daṇḍāyudha",
    "Nirmala",
    "Saumya",
    "Krūra",
    "Atiśītala",
    "Amṛta",
    "Payodhi",
    "Bhramaṇa",
    "Candrarekhā",
];

const D60_KRURA: [i64; 24] = [
    1, 2, 8, 9, 10, 11, 12, 15, 16, 30, 31, 32, 33, 34, 35, 39, 40, 42, 43, 44, 48, 51, 52, 59,
];
const D2_KASH_DAY: [i64; 12] = [7, 6, 5, 4, 4, 5, 6, 7, 11, 10, 10, 11];
const D2_KASH_NIGHT: [i64; 12] = [0, 1, 2, 3, 3, 2, 1, 0, 8, 9, 9, 8];

fn supported_chartnum(chartnum: i64) -> i64 {
    if DEFINITIONS.iter().any(|(cn, _)| *cn == chartnum) {
        chartnum
    } else {
        1
    }
}

// Python int accepts surrounding whitespace, signs and digit-separated
// underscores; it rejects decimal strings such as "9.0" and names such as "d9".
pub(crate) fn normalize_python_numeric_string(raw: &str) -> Option<String> {
    // Decimal digit blocks in Unicode 14, the pinned reference Python's table.
    const DIGIT_ZEROS: [u32; 66] = [
        0x30, 0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66,
        0xde6, 0xe50, 0xed0, 0xf20, 0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
        0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50, 0xabf0,
        0xff10, 0x104a0, 0x10d30, 0x11066, 0x110f0, 0x11136, 0x111d0, 0x112f0, 0x11450, 0x114d0,
        0x11650, 0x116c0, 0x11730, 0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x16a60, 0x16ac0,
        0x16b50, 0x1d7ce, 0x1d7d8, 0x1d7e2, 0x1d7ec, 0x1d7f6, 0x1e140, 0x1e2f0, 0x1e950, 0x1fbf0,
    ];
    let input: String = raw
        .trim()
        .chars()
        .map(|ch| {
            let cp = ch as u32;
            DIGIT_ZEROS
                .iter()
                .find(|zero| cp >= **zero && cp < **zero + 10)
                .map(|zero| char::from(b'0' + (cp - *zero) as u8))
                .unwrap_or(ch)
        })
        .collect();
    let bytes = input.as_bytes();
    for (index, byte) in bytes.iter().enumerate() {
        if *byte == b'_'
            && (index == 0
                || index + 1 == bytes.len()
                || !bytes[index - 1].is_ascii_digit()
                || !bytes[index + 1].is_ascii_digit())
        {
            return None;
        }
    }
    Some(input.replace('_', ""))
}

pub(crate) fn parse_python_int(raw: &str) -> Option<i64> {
    normalize_python_numeric_string(raw)?.parse().ok()
}

/// Match source normalization, including Python int's truncation of floats.
/// D150 is a separate nadi segment calculation and intentionally falls back to D1.
pub fn normalize_chartnum(raw: &Value) -> i64 {
    let candidate = match raw {
        Value::String(text) => parse_python_int(text),
        Value::Bool(flag) => Some(i64::from(*flag)),
        Value::Number(number) => number.as_i64().or_else(|| {
            number
                .as_f64()
                .filter(|v| v.is_finite() && *v >= i64::MIN as f64 && *v < i64::MAX as f64)
                .map(|v| v.trunc() as i64)
        }),
        _ => None,
    };
    supported_chartnum(candidate.unwrap_or(1))
}

fn normalized_variant(chartnum: i64, variant: Option<&str>) -> Option<&str> {
    let value = variant?;
    match (chartnum, value) {
        (2, "parivritti" | "kashinatha")
        | (3, "parivritti" | "jagannatha" | "somanatha")
        | (5, "parashara")
        | (11, "cyclic")
        | (24, "correct")
        | (30, "equal") => Some(value),
        _ => None,
    }
}

/// Only source-registered choices survive; invalid requests are empty.
pub fn normalize_varga_variants(raw: &Value) -> BTreeMap<i64, String> {
    let parsed;
    let value = if let Value::String(text) = raw {
        parsed = serde_json::from_str::<Value>(text).unwrap_or(Value::Null);
        &parsed
    } else {
        raw
    };
    let mut result = BTreeMap::new();
    if let Some(map) = value.as_object() {
        for (key, value) in map {
            if let Some(chartnum) = parse_python_int(key) {
                if let Some(variant) = normalized_variant(chartnum, value.as_str()) {
                    result.insert(chartnum, variant.to_owned());
                }
            }
        }
    }
    result
}

fn chart_definition(chartnum: i64, variant: Option<&str>) -> Value {
    let chartnum = supported_chartnum(chartnum);
    let name = DEFINITIONS
        .iter()
        .find(|(cn, _)| *cn == chartnum)
        .unwrap()
        .1;
    let mut definition = json!({"chartnum":chartnum,"key":format!("d{chartnum}"),
                                "name":name,"label":format!("D{chartnum} {name}")});
    if let Some(variant) = normalized_variant(chartnum, variant) {
        definition["variant"] = json!(variant);
    }
    definition
}

pub fn get_supported_vargas() -> Value {
    Value::Array(
        DEFINITIONS
            .iter()
            .map(|(cn, _)| chart_definition(*cn, None))
            .collect(),
    )
}

fn modulo(longitude: f64, divisor: f64) -> f64 {
    let result = longitude.rem_euclid(divisor);
    if result == 0.0 {
        0.0
    } else {
        result
    }
}

fn part(degree_in_sign: f64, chartnum: i64) -> i64 {
    let interval = 30.0 / chartnum as f64;
    ((degree_in_sign / interval + 1e-9).floor() as i64).clamp(0, chartnum - 1)
}

fn modality_start(sign: i64, movable: i64, fixed: i64, dual: i64) -> i64 {
    match sign % 3 {
        0 => movable,
        1 => fixed,
        _ => dual,
    }
}

fn variant_sign(chartnum: i64, variant: Option<&str>, sign: i64, part: i64) -> Option<i64> {
    match (chartnum, variant?) {
        (2, "parivritti") => Some(((sign % 6) * 2 + part) % 12),
        (2, "kashinatha") => Some(if part == sign % 2 {
            D2_KASH_DAY[sign as usize]
        } else {
            D2_KASH_NIGHT[sign as usize]
        }),
        (3, "parivritti") => Some((3 * sign + part) % 12),
        (3, "jagannatha") => {
            let offsets = [[0, 4, 8], [8, 0, 4], [4, 8, 0]];
            Some((sign + offsets[(sign % 3) as usize][part as usize]) % 12)
        }
        (3, "somanatha") => Some(if sign % 2 == 0 {
            (3 * (sign / 2) + part) % 12
        } else {
            (11 - 3 * ((sign - 1) / 2) - part).rem_euclid(12)
        }),
        (5, "parashara") => Some(if sign % 2 == 0 {
            [0, 10, 8, 2, 6][part as usize]
        } else {
            [1, 5, 11, 9, 7][part as usize]
        }),
        (11, "cyclic") => Some((sign * 11 + part) % 12),
        (24, "correct") => Some(if sign % 2 == 0 {
            (4 + part) % 12
        } else {
            (3 - part).rem_euclid(12)
        }),
        (30, "equal") => Some((sign + part) % 12),
        _ => None,
    }
}

fn d30_position(sign: i64, degree_in_sign: f64) -> (i64, f64) {
    let ranges = if sign % 2 == 0 {
        [
            (0.0, 5.0, 0),
            (5.0, 10.0, 10),
            (10.0, 18.0, 8),
            (18.0, 25.0, 2),
            (25.0, 30.0, 6),
        ]
    } else {
        [
            (0.0, 5.0, 1),
            (5.0, 12.0, 5),
            (12.0, 20.0, 11),
            (20.0, 25.0, 9),
            (25.0, 30.0, 7),
        ]
    };
    for (start, end, target) in ranges {
        if degree_in_sign < end || end == 30.0 {
            return (
                target,
                (((degree_in_sign - start) / (end - start)) * 30.0).clamp(0.0, 29.999999999),
            );
        }
    }
    (ranges[4].2, 0.0)
}

/// All source-supported D1..D60 charts, with the exact standard/variant formulas.
/// Invalid chart numbers become D1 and invalid/crossed variants become standard.
pub fn varga_position(longitude: f64, chartnum: i64, variant: Option<&str>) -> f64 {
    let chartnum = supported_chartnum(chartnum);
    let lon = modulo(longitude, 360.0);
    if chartnum == 1 {
        return lon;
    }
    let sign = (lon / 30.0).floor() as i64 % 12;
    let degree_in_sign = modulo(lon, 30.0);
    let part = part(degree_in_sign, chartnum);
    let interval = 30.0 / chartnum as f64;
    let mut degree = (((degree_in_sign - part as f64 * interval) / interval) * 30.0).clamp(0.0, 29.999999999);
    if let Some(target) = variant_sign(chartnum, variant, sign, part) {
        return modulo(target as f64 * 30.0 + degree, 360.0);
    }
    let odd = sign % 2 == 0;
    let target = match chartnum {
        2 => {
            if odd == (degree_in_sign < 15.0) {
                4
            } else {
                3
            }
        }
        3 => (sign + part * 4) % 12,
        4 => (sign + part * 3) % 12,
        5 | 6 | 40 => ((if odd { 0 } else { 6 }) + part) % 12,
        7 => (sign + (if odd { 0 } else { 6 }) + part) % 12,
        8 => (modality_start(sign, 0, 8, 4) + part) % 12,
        11 | 16 | 45 => (modality_start(sign, 0, 4, 8) + part) % 12,
        9 => ([0, 9, 6, 3][(sign % 4) as usize] + part) % 12,
        10 => (sign + (if odd { 0 } else { 8 }) + part) % 12,
        12 | 60 => (sign + part) % 12,
        20 => (modality_start(sign, 0, 8, 4) + part) % 12,
        24 => ((if odd { 4 } else { 3 }) + part) % 12,
        27 => ([0, 3, 6, 9][(sign % 4) as usize] + part) % 12,
        30 => {
            let (target, scaled) = d30_position(sign, degree_in_sign);
            degree = scaled;
            target
        }
        _ => sign,
    };
    modulo(target as f64 * 30.0 + degree, 360.0)
}

pub fn shashtiamsa_nature(longitude: f64) -> Value {
    let lon = modulo(longitude, 360.0);
    let sign = (lon / 30.0).floor() as i64 % 12;
    let segment = ((modulo(lon, 30.0) * 2.0).floor() as i64 + 1).min(60);
    let deity = if sign % 2 == 0 { segment } else { 61 - segment };
    json!({"segment":segment,"deityIndex":deity,"deity":D60_NAMES[(deity-1) as usize],
           "nature":if D60_KRURA.contains(&deity) { "malefic" } else { "benefic" }})
}

fn round4(value: f64) -> f64 {
    // Fixed-precision decimal formatting rounds the original binary value to
    // nearest-even, matching Python round(value, 4) without multiply-and-round.
    format!("{value:.4}").parse().unwrap_or(value)
}

/// D150 is the source nadi segment index, not a registered chart relocation.
/// Source nadi_names.py contains no names, so name remains JSON null.
pub fn nadiamsa(longitude: f64) -> Value {
    let lon = modulo(longitude, 360.0);
    let sign = (modulo(lon, 360.0) / 30.0).floor() as i64 % 12;
    let within = modulo(lon, 30.0);
    let raw = ((within / 0.2) as i64).min(149);
    json!({"nadiamsa":if sign % 2 == 0 { raw + 1 } else { 150 - raw },
           "segment":raw + 1,"signIndex":sign,"withinSignDeg":round4(within),
           "startLon":round4(sign as f64 * 30.0 + raw as f64 * 0.2),
           "endLon":round4(sign as f64 * 30.0 + raw as f64 * 0.2 + 0.2),"name":null})
}

fn house_equatorial(longitude: f64) -> (f64, f64) {
    extern "C" { fn swe_cotrans(input: *const f64, output: *mut f64, epsilon: f64); }
    let input = [longitude, 0.0, 1.0];
    let mut output = [0.0; 3];
    // flatlib.utils.eqCoords calls this pure transform directly; reproducing
    // its trigonometry with host math libraries introduces observable ULP drift.
    unsafe { swe_cotrans(input.as_ptr(), output.as_mut_ptr(), -23.44); }
    (output[0], output[1])
}

/// Geometry that apply_varga_chart computes, including houseCode=5 equal cusps.
/// D1 does not relocate source houses; its geometry only returns metadata/angles.
pub fn varga_geometry(
    asc: f64,
    mc: f64,
    chartnum: i64,
    variant: Option<&str>,
    house_code: i64,
) -> Value {
    let chartnum = supported_chartnum(chartnum);
    let asclon = varga_position(asc, chartnum, variant);
    let mclon = varga_position(mc, chartnum, variant);
    let mut result = json!({"asc":asclon,"mc":mclon,
        "desc":modulo(asclon+180.0,360.0),"ic":modulo(mclon+180.0,360.0),
        "vargaChart":chart_definition(chartnum,variant),"engineVersion":VARGA_ENGINE_VERSION});
    if chartnum != 1 {
        let house1 = if house_code == 5 {
            asclon
        } else {
            (asclon / 30.0).floor() * 30.0
        };
        let cusps: Vec<f64> = (0..12)
            .map(|n| modulo(house1 + n as f64 * 30.0, 360.0))
            .collect();
        let coords: Vec<(f64, f64)> = cusps.iter().map(|lon| house_equatorial(*lon)).collect();
        result["cusps"] = json!(cusps);
        result["houseRa"] = json!(coords.iter().map(|pair| pair.0).collect::<Vec<_>>());
        result["houseDecl"] = json!(coords.iter().map(|pair| pair.1).collect::<Vec<_>>());
    }
    result
}

fn relocate(point: &mut Value, longitude: f64) {
    let lon = modulo(longitude, 360.0);
    point["lon"] = json!(lon);
    point["signlon"] = json!(modulo(lon, 30.0));
    point["sign"] = json!(SIGN_NAMES[(lon / 30.0).floor() as usize % 12]);
}

/// Apply the source relocation stage to a flatlib-shaped JSON perchart:
/// {houseCode,house,chart:{angles,houses,objects,pars}}. D1 only sets metadata.
/// The caller must rebuild its derived chart fields (the source reinit step).
pub fn apply_varga_chart(
    perchart: &mut Value,
    chartnum: i64,
    variant: Option<&str>,
) -> Result<(), String> {
    if !perchart.is_object() {
        return Err("perchart must be an object".into());
    }
    let chartnum = supported_chartnum(chartnum);
    if chartnum == 1 {
        perchart["vargaChart"] = chart_definition(chartnum, variant);
        perchart["vargaEngineVersion"] = json!(VARGA_ENGINE_VERSION);
        return Ok(());
    }
    let house_code = perchart["houseCode"].as_i64().unwrap_or(0);
    let hsys = perchart.get("house").cloned().unwrap_or(Value::Null);
    let chart = perchart
        .get_mut("chart")
        .filter(|chart| chart.is_object())
        .ok_or("missing chart object")?;
    let angles = chart["angles"].as_array().ok_or("missing chart angles")?;
    let find_lon = |id| {
        angles
            .iter()
            .find(|point| point["id"].as_str() == Some(id))
            .and_then(|point| point["lon"].as_f64())
            .ok_or_else(|| format!("missing {id} longitude"))
    };
    let geometry = varga_geometry(
        find_lon("Asc")?,
        find_lon("MC")?,
        chartnum,
        variant,
        house_code,
    );
    for point in chart["angles"].as_array_mut().unwrap() {
        let key = match point["id"].as_str() {
            Some("Asc") => "asc",
            Some("MC") => "mc",
            Some("Desc") => "desc",
            Some("IC") => "ic",
            _ => continue,
        };
        relocate(point, geometry[key].as_f64().unwrap());
    }
    if let Some(houses) = chart["houses"].as_array_mut() {
        for house in houses {
            let number = house["id"]
                .as_str()
                .and_then(|id| id.strip_prefix("House"))
                .and_then(|text| text.parse::<usize>().ok())
                .filter(|n| *n >= 1 && *n <= 12)
                .ok_or("invalid house id")?;
            let index = number - 1;
            relocate(house, geometry["cusps"][index].as_f64().unwrap());
            house["hsys"] = hsys.clone();
            house["size"] = json!(30.0);
            house["ra"] = geometry["houseRa"][index].clone();
            house["decl"] = geometry["houseDecl"][index].clone();
        }
    }
    for key in ["objects", "pars"] {
        if let Some(points) = chart[key].as_array_mut() {
            for point in points {
                let lon = point["lon"].as_f64().ok_or("missing object longitude")?;
                relocate(point, varga_position(lon, chartnum, variant));
            }
        }
    }
    perchart["vargaChart"] = geometry["vargaChart"].clone();
    perchart["vargaEngineVersion"] = json!(VARGA_ENGINE_VERSION);
    Ok(())
}

/// Source JyotishEngine.varga_variants comparison cards, computed from D1 objects.
pub fn varga_variants(d1_objects: &Value, raw_variants: &Value) -> Value {
    const LABELS_CN: [&str; 12] = [
        "白羊", "金牛", "双子", "巨蟹", "狮子", "处女", "天秤", "天蝎", "射手", "摩羯", "水瓶",
        "双鱼",
    ];
    const PLANETS: [&str; 9] = [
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
    let schemes: [(i64, &str, &[(&str, &str)]); 6] = [
        (
            2,
            "D2 Horā 二分盘",
            &[
                ("standard", "标准 Parāśara"),
                ("parivritti", "Parivṛtti 循环"),
                ("kashinatha", "Kāśīnātha 财富·依主星"),
            ],
        ),
        (
            3,
            "D3 Drekkāṇa 三分盘",
            &[
                ("standard", "标准 Parāśara"),
                ("parivritti", "Parivṛtti 循环"),
                ("jagannatha", "Jagannātha"),
                ("somanatha", "Somanātha 奇顺偶逆"),
            ],
        ),
        (
            5,
            "D5 Pañcāṃśa 五分盘",
            &[("standard", "标准 奇白羊偶天秤"), ("parashara", "Parāśara 主星序")],
        ),
        (
            11,
            "D11 Rudrāṃśa 十一分盘",
            &[("standard", "标准 动定双起"), ("cyclic", "连续循环")],
        ),
        (
            24,
            "D24 Siddhāṃśa 廿四分盘",
            &[("standard", "标准"), ("correct", "Narasiṃha 偶座逆")],
        ),
        (
            30,
            "D30 Triṃśāṃśa 卅分盘",
            &[("standard", "标准 不等分"), ("equal", "等分 1°")],
        ),
    ];
    let selected = normalize_varga_variants(raw_variants);
    let empty = Vec::new();
    let objects = d1_objects.as_array().unwrap_or(&empty);
    let mut charts = Vec::new();
    for (chartnum, label, variants) in schemes {
        let mut rows = Vec::new();
        let mut has_difference = false;
        for planet in PLANETS {
            // flatlib ObjectList replaces an earlier object with the same id.
            let object = match objects
                .iter()
                .rev()
                .find(|object| object["id"].as_str() == Some(planet))
            {
                Some(object) => object,
                None => continue,
            };
            let d1_lon = match object["lon"]
                .as_f64()
                .or_else(|| object["lon"].as_str().and_then(|v| v.parse::<f64>().ok()))
            {
                Some(lon) => modulo(lon, 360.0),
                None => return json!({"available":false,"reason":"invalid_planet_longitude"}),
            };
            let cells: Vec<Value> = variants
                .iter()
                .map(|(key, _)| {
                    let longitude = varga_position(d1_lon, chartnum, Some(key));
                    let sign = (modulo(longitude, 360.0) / 30.0).floor() as usize % 12;
                    json!({"variant":key,"sign":SIGN_NAMES[sign],"signLabel":LABELS_CN[sign]})
                })
                .collect();
            let differs = cells.iter().any(|cell| cell["sign"] != cells[0]["sign"]);
            has_difference |= differs;
            rows.push(json!({"planet":planet,"cells":cells,"differs":differs}));
        }
        charts.push(json!({"chartnum":chartnum,"key":format!("d{chartnum}"),"label":label,
            "variants":variants.iter().map(|(key,label)|json!({"key":key,"label":label})).collect::<Vec<_>>(),
            "planets":rows,"hasDifference":has_difference,
            "selected":selected.get(&chartnum).map(|value|value.as_str()).unwrap_or("standard")}));
    }
    json!({"available":true,"charts":charts,
           "note":"分盘变体对照:同曜在各流派分盘落座可异;标准 Parāśara 为默认。含 Kashinatha/Somanatha 等变体。"})
}

#[cfg(test)]
mod tests {
    use super::*;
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

    fn oracle() -> Value {
        serde_json::from_str(include_str!("../test-data/varga-oracle.json")).unwrap()
    }

    fn assert_longitude(actual: f64, expected: f64, label: &str) {
        let distance = (actual - expected).abs();
        assert!(
            distance < 1e-9,
            "{label}: actual={actual:.17}, expected={expected:.17}, delta={distance:.17}"
        );
    }

    // Detect missing supported charts, incorrect int conversion, and aliases that
    // broaden the source contract (e.g. treating d9 or 150 as a valid chart).
    #[test]
    fn source_chart_number_normalization_and_catalog() {
        let data = oracle();
        assert_eq!(get_supported_vargas(), data["supported"]);
        for row in data["normalization"].as_array().unwrap() {
            assert_eq!(
                normalize_chartnum(&row[0]),
                row[1].as_i64().unwrap(),
                "raw={}",
                row[0]
            );
        }
    }

    // Detect crossed-chart variants and invalid/standard values leaking into
    // selected variant metadata, including JSON encoded map requests.
    #[test]
    fn source_variant_request_normalization() {
        for row in oracle()["variantNormalization"].as_array().unwrap() {
            assert_eq!(
                json!(normalize_varga_variants(&row[0])),
                row[1],
                "raw={}",
                row[0]
            );
        }
    }

    // Detect every wrong target-sign branch, segment selection and scaled degree,
    // especially values one IEEE neighbour away from a boundary.
    #[test]
    fn source_positions_all_charts_variants_and_boundaries() {
        let data = oracle();
        let variants = data["variants"].as_array().unwrap();
        for row in data["positions"].as_array().unwrap() {
            let cn = row[0].as_i64().unwrap();
            let lon = row[1].as_f64().unwrap();
            for (index, variant) in variants.iter().enumerate() {
                let actual = varga_position(lon, cn, variant.as_str());
                let expected = row[2][index].as_f64().unwrap();
                assert_longitude(
                    actual,
                    expected,
                    &format!("D{cn}, lon={lon:.17}, variant={variant}"),
                );
            }
        }
    }

    #[test]
    fn unsupported_charts_fall_back_to_d1_even_with_variant() {
        for cn in [-1, 0, 13, 14, 15, 17, 19, 21, 28, 29, 31, 59, 61, 150, 1000] {
            assert_eq!(varga_position(-12.34, cn, Some("parivritti")), 347.66);
        }
    }

    #[test]
    fn source_d60_deity_names_and_even_sign_reversal() {
        for row in oracle()["nature"].as_array().unwrap() {
            assert_eq!(
                shashtiamsa_nature(row[0].as_f64().unwrap()),
                row[1],
                "longitude={}",
                row[0]
            );
        }
    }

    #[test]
    fn source_d150_segment_numbers_and_even_sign_reversal() {
        for row in oracle()["nadi"].as_array().unwrap() {
            assert_eq!(
                nadiamsa(row[0].as_f64().unwrap()),
                row[1],
                "longitude={}",
                row[0]
            );
        }
    }

    #[test]
    fn source_chart_application_angles_house_modes_and_metadata() {
        for row in oracle()["geometry"].as_array().unwrap() {
            let cn = row[0].as_i64().unwrap();
            if cn == 1 {
                continue;
            } // D1 does not relocate existing source houses.
            let actual = varga_geometry(
                row[3].as_f64().unwrap(),
                row[4].as_f64().unwrap(),
                cn,
                row[1].as_str(),
                row[2].as_i64().unwrap(),
            );
            let expected = &row[5];
            assert!(actual.is_object(), "missing varga geometry for D{cn}");
            for key in ["asc", "mc", "desc", "ic"] {
                assert_longitude(
                    actual[key].as_f64().unwrap(),
                    expected[key].as_f64().unwrap(),
                    key,
                );
            }
            for key in ["cusps", "houseRa", "houseDecl"] {
                for index in 0..12 {
                    assert_longitude(
                        actual[key][index].as_f64().unwrap(),
                        expected[key][index].as_f64().unwrap(),
                        key,
                    );
                }
            }
            for key in ["vargaChart", "engineVersion"] {
                assert_eq!(actual[key], expected[key]);
            }
        }
    }

    #[test]
    fn source_chart_relocation_updates_objects_pars_and_preserves_d1() {
        for row in oracle()["geometry"].as_array().unwrap() {
            let cn = row[0].as_i64().unwrap();
            let asc = row[3].as_f64().unwrap();
            let mc = row[4].as_f64().unwrap();
            let houses: Vec<Value> = (1..=12)
                .map(|n| json!({"id":format!("House{n}"),"lon":(n-1) as f64 * 30.0}))
                .collect();
            let mut chart = json!({"houseCode":row[2], "house":"Whole Sign", "chart":{
                "angles":[{"id":"Asc","lon":asc},{"id":"MC","lon":mc},
                          {"id":"Desc","lon":(asc+180.0)%360.0},{"id":"IC","lon":(mc+180.0)%360.0}],
                "houses":houses,
                "objects":[{"id":"Sun","lon":17.4167,"lat":0.123,"lonspeed":0.987},
                           {"id":"Moon","lon":47.4167,"lat":0.456,"lonspeed":12.3}],
                "pars":[{"id":"Fortune","lon":355.0}]}});
            let before = chart["chart"].clone();
            apply_varga_chart(&mut chart, cn, row[1].as_str()).unwrap();
            assert_eq!(chart["vargaChart"], row[5]["vargaChart"]);
            assert_eq!(chart["vargaEngineVersion"], row[5]["engineVersion"]);
            if cn == 1 {
                assert_eq!(chart["chart"], before);
                continue;
            }
            for key in ["objects", "pars"] {
                for (index, point) in chart["chart"][key].as_array().unwrap().iter().enumerate() {
                    let want = row[5][key][index].as_f64().unwrap();
                    assert_longitude(point["lon"].as_f64().unwrap(), want, key);
                    assert_eq!(
                        point["sign"],
                        json!(SIGNS[(want / 30.0).floor() as usize % 12])
                    );
                    assert_longitude(point["signlon"].as_f64().unwrap(), want % 30.0, "signlon");
                }
            }
            assert_eq!(
                chart["chart"]["objects"][0]["lat"],
                before["objects"][0]["lat"]
            );
            assert_eq!(
                chart["chart"]["objects"][0]["lonspeed"],
                before["objects"][0]["lonspeed"]
            );
            for (index, key) in ["asc", "mc", "desc", "ic"].iter().enumerate() {
                assert_longitude(
                    chart["chart"]["angles"][index]["lon"].as_f64().unwrap(),
                    row[5][key].as_f64().unwrap(),
                    key,
                );
            }
            for (index, house) in chart["chart"]["houses"]
                .as_array()
                .unwrap()
                .iter()
                .enumerate()
            {
                assert_longitude(
                    house["lon"].as_f64().unwrap(),
                    row[5]["cusps"][index].as_f64().unwrap(),
                    "house",
                );
                assert_eq!(house["size"], json!(30.0));
                assert_eq!(house["hsys"], json!("Whole Sign"));
            }
        }
    }

    #[test]
    fn source_comparison_cards_use_d1_positions_and_selected_variants() {
        for row in oracle()["comparisons"].as_array().unwrap() {
            assert_eq!(
                varga_variants(&row[0], &row[1]),
                row[2],
                "objects={},variants={}",
                row[0],
                row[1]
            );
        }
    }
}
