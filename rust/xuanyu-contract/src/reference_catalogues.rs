//! Standalone reference catalogue and heart-Yi endpoints.
//!
//! These functions return the inner `Result`; the transport owns the envelope.
//! The Java Gua and pithy resources and the three Wangji texts are embedded
//! byte-for-byte from the reference distribution; see the source manifest.
#[path = "reference_catalogues/data.rs"]
mod data;

use crate::kinds::b_vendor_python::{geomancy, wangji};
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::sync::LazyLock;

#[cfg(test)]
#[test]
fn formula_help_matches_v315_signed_result() {
    use sha2::{Digest, Sha256};

    let endpoint = "reference/java/calc/formula";
    let input = json!({});
    let result = crate::reference_techniques::dispatch(endpoint, &input)
        .expect("formula help must be reachable through the shared reference contract");
    let (status, response) = crate::reference_techniques::envelope(endpoint, result);
    assert_eq!(status, 200);
    assert_eq!(response["ResultCode"], 0);
    let rows = response["Result"]["formula"].as_array().expect("ordered help catalogue");
    assert_eq!(rows.len(), 454);
    // Hash the complete ordered table from the signed v3.15.0 response.
    let actual = Sha256::digest(serde_json::to_vec(rows).unwrap());
    assert_eq!(format!("{actual:x}"), "cba3bcdcf04d8399e7a1f8ca484da76dc3db04f9d9f1a25f6103817f805d1c3e");
}

pub fn dispatch(endpoint: &str, params: &Value) -> Option<Result<Value, String>> {
    match endpoint.trim_start_matches('/') {
        "common/pithy" => Some(Ok(json!({"pithy": PITHY.clone()}))),
        "common/naying" => Some(Ok(naying())),
        "reference/java/calc/formula" => Some(Ok(json!({ "formula": &*FORMULA_HELP }))),
        "gua/desc" => Some(gua(params, &GUA)),
        "gua/meiyi" => Some(gua(params, &MEIYI)),
        "wangji/classic" => Some(Ok(classic(params))),
        "wangji/xinyi" => Some(xinyi(params)),
        "geomancy/catalog" => Some(Ok(geomancy_catalog(params))),
        _ => None,
    }
}

static PITHY: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(data::PITHY).expect("valid bundled Java BaZi pithy JSON")
});

// Extracted in source order from FormulaUtility.getHelp() in the signed v3.15.0 response.
static FORMULA_HELP: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "data/reference-catalogues/mxparser-4.4.2-formula.json"
    ))
    .expect("valid bundled mXparser formula catalogue")
});

struct GuaLookup {
    values: Vec<Value>,
    aliases: HashMap<String, usize>,
}

impl GuaLookup {
    fn from_files(files: &[(&str, &str)], is_desc: bool) -> Self {
        let mut values = Vec::with_capacity(files.len());
        let mut aliases = HashMap::new();
        for (code, raw) in files {
            let item: Value = serde_json::from_str(raw).expect("valid bundled Gua JSON");
            let index = values.len();
            aliases.insert((*code).to_string(), index);
            let fields: &[&str] = if is_desc {
                &["name", "guaname", "abrname"]
            } else {
                &["name", "abrname"]
            };
            for field in fields {
                if let Some(name) = item.get(*field).and_then(Value::as_str) {
                    aliases.insert(name.to_string(), index);
                }
            }
            values.push(item);
        }
        Self { values, aliases }
    }
}

static GUA: LazyLock<GuaLookup> = LazyLock::new(|| GuaLookup::from_files(data::GUA, true));
static MEIYI: LazyLock<GuaLookup> = LazyLock::new(|| GuaLookup::from_files(&data::MEIYI, false));

fn java_class(value: &Value) -> &'static str {
    match value {
        Value::String(_) => "java.lang.String",
        Value::Bool(_) => "java.lang.Boolean",
        Value::Array(_) => "java.util.ArrayList",
        Value::Object(_) => "java.util.LinkedHashMap",
        Value::Number(n) if n.is_i64() || n.is_u64() => {
            if n.as_i64().is_some_and(|i| i32::try_from(i).is_ok()) {
                "java.lang.Integer"
            } else {
                "java.lang.Long"
            }
        }
        Value::Number(_) => "java.lang.Double",
        Value::Null => "null",
    }
}

fn java_cast_error(value: &Value, target: &str) -> String {
    let actual = java_class(value);
    format!("class {actual} cannot be cast to class {target} ({actual} and {target} are in module java.base of loader 'bootstrap')")
}

fn gua(params: &Value, lookup: &GuaLookup) -> Result<Value, String> {
    let names = match params.get("name") {
        None | Some(Value::Null) => return Err("miss.guanames".to_string()),
        Some(Value::Array(items)) => items,
        Some(other) => return Err(java_cast_error(other, "java.util.List")),
    };
    let mut result = Map::new();
    for item in names {
        let name = match item {
            Value::Null => continue,
            Value::String(text) if text.is_empty() => continue,
            Value::String(text) => text,
            other => return Err(java_cast_error(other, "java.lang.String")),
        };
        let value = lookup
            .aliases
            .get(name)
            .map(|index| lookup.values[*index].clone())
            .unwrap_or(Value::Null);
        result.insert(name.clone(), value);
    }
    Ok(Value::Object(result))
}

/// Java `StemBranch.JiaZi` and `JiaZiNaYing`, with its HashMap traversal
/// order for the separately returned NaYingMap.
fn naying() -> Value {
    let stems = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
    let branches = [
        "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
    ];
    let names = [
        "海中金",
        "炉中火",
        "大林木",
        "路旁土",
        "剑锋金",
        "山头火",
        "涧下水",
        "城头土",
        "白蜡金",
        "杨柳木",
        "井泉水",
        "屋上土",
        "霹雳火",
        "松柏木",
        "长流水",
        "砂中金",
        "山下火",
        "平地木",
        "壁上土",
        "金箔金",
        "覆灯火",
        "天河水",
        "大驿土",
        "钗钏金",
        "桑柘木",
        "大溪水",
        "砂中土",
        "天上火",
        "石榴木",
        "大海水",
    ];
    let pairs: Vec<(String, &str)> = (0..60)
        .map(|index| {
            (
                format!("{}{}", stems[index % 10], branches[index % 12]),
                names[index / 2],
            )
        })
        .collect();
    let sixty: Vec<Value> = pairs.iter().map(|(name, _)| json!(name)).collect();
    let mut indexed: Vec<_> = pairs.iter().collect();
    indexed.sort_by_key(|(key, _)| {
        let hash = key
            .encode_utf16()
            .fold(0u32, |h, unit| h.wrapping_mul(31).wrapping_add(unit as u32));
        (hash ^ (hash >> 16)) & 127
    });
    let map: Map<String, Value> = indexed
        .into_iter()
        .map(|(key, value)| (key.clone(), json!(value)))
        .collect();
    json!({"naying": map, "sixty": sixty})
}

static CLASSIC_META: LazyLock<Value> = LazyLock::new(|| {
    json!([
        {"key":"huangji_jingshi_shu", "title":"皇極經世書", "author":"（宋）邵雍", "description":"邵雍原著，包含觀物篇、元會運世等內容。"},
        {"key":"xinyi_fawei", "title":"皇極經世心易發微", "author":"（明）楊體仁（野厓）", "description":"實用發揮，著重起卦法、體用、占例、聲音說、納甲、卜筮等應用。"},
        {"key":"guanwu_yanyi", "title":"皇極經世觀物外篇衍義", "author":"（宋）張行成", "description":"對《皇極經世》觀物外篇的衍義與註解。"},
    ])
});

static CLASSIC_SECTIONS: LazyLock<Vec<Value>> = LazyLock::new(|| {
    data::CLASSIC_KEYS
        .iter()
        .map(|key| parse_classic(data::classic_source(key)))
        .collect()
});

/// `kinwangji.classics.get_sections` uses `^(#{2,3})\s+(.*)` headings and
/// Python universal-newline input; Rust's `lines` also strips CRLF endings.
fn parse_classic(source: &str) -> Value {
    let mut sections = Vec::new();
    let mut title = "";
    let mut level = 0;
    let mut body = Vec::new();
    for line in source.lines() {
        let heading = if let Some(rest) = line.strip_prefix("###") {
            Some((3, rest))
        } else {
            line.strip_prefix("##").map(|rest| (2, rest))
        };
        let heading =
            heading.filter(|(_, rest)| rest.chars().next().is_some_and(char::is_whitespace));
        if let Some((next_level, next_title)) = heading {
            if !title.is_empty() {
                sections.push(
                    json!({"level": level, "title": title, "content": body.join("\n").trim()}),
                );
            }
            level = next_level;
            title = next_title.trim();
            body.clear();
        } else {
            body.push(line);
        }
    }
    if !title.is_empty() {
        sections.push(json!({"level": level, "title": title, "content": body.join("\n").trim()}));
    }
    Value::Array(sections)
}

pub(crate) fn classic(params: &Value) -> Value {
    let key = py_text(params.get("classicKey"), "huangji_jingshi_shu");
    let index = data::CLASSIC_KEYS
        .iter()
        .position(|name| *name == key)
        .unwrap_or(0);
    json!({"meta": CLASSIC_META.clone(), "selectedKey": data::CLASSIC_KEYS[index], "sections": CLASSIC_SECTIONS[index].clone()})
}

fn py_truthy(value: &Value) -> bool {
    xuanyu_core::shared_primitives::truthy_py(value)
}

fn py_repr(value: &Value) -> String {
    match value {
        Value::Null => "None".to_string(),
        Value::Bool(true) => "True".to_string(),
        Value::Bool(false) => "False".to_string(),
        Value::String(text) => {
            let quote = if text.contains('\'') && !text.contains('"') {
                '"'
            } else {
                '\''
            };
            let escaped = text
                .replace('\\', "\\\\")
                .replace(quote, &format!("\\{quote}"))
                .replace('\n', "\\n")
                .replace('\r', "\\r")
                .replace('\t', "\\t");
            format!("{quote}{escaped}{quote}")
        }
        Value::Number(n) => n.to_string(),
        Value::Array(items) => format!(
            "[{}]",
            items.iter().map(py_repr).collect::<Vec<_>>().join(", ")
        ),
        Value::Object(items) => format!(
            "{{{}}}",
            items
                .iter()
                .map(|(k, v)| format!("{}: {}", py_repr(&json!(k)), py_repr(v)))
                .collect::<Vec<_>>()
                .join(", ")
        ),
    }
}

fn py_text(value: Option<&Value>, default: &str) -> String {
    let text = match value {
        None | Some(Value::Null) => return default.to_string(),
        Some(Value::String(text)) => text.clone(),
        Some(value) => py_repr(value),
    };
    let text = text.trim();
    if text.is_empty() {
        default.to_string()
    } else {
        text.to_string()
    }
}

/// Python's `int` accepts signs, surrounding whitespace and underscores
/// between decimal digits. Return normalized ASCII digits for exact modulo.
fn integer_digits(raw: &str) -> Option<(bool, String)> {
    let raw = raw.trim();
    let (negative, digits) = if let Some(rest) = raw.strip_prefix('-') {
        (true, rest)
    } else if let Some(rest) = raw.strip_prefix('+') {
        (false, rest)
    } else {
        (false, raw)
    };
    if digits.is_empty() {
        return None;
    }
    let bytes = digits.as_bytes();
    for (index, byte) in bytes.iter().enumerate() {
        if byte.is_ascii_digit() {
            continue;
        }
        if *byte != b'_'
            || index == 0
            || index + 1 == bytes.len()
            || !bytes[index - 1].is_ascii_digit()
            || !bytes[index + 1].is_ascii_digit()
        {
            return None;
        }
    }
    Some((negative, digits.chars().filter(|ch| *ch != '_').collect()))
}

fn py_int(value: Option<&Value>, default: i64) -> i64 {
    match value {
        Some(Value::Bool(v)) => {
            if *v {
                1
            } else {
                0
            }
        }
        Some(Value::String(text)) => integer_digits(text)
            .map(|(negative, digits)| {
                let sign = if negative { "-" } else { "" };
                format!("{sign}{digits}")
                    .parse::<i64>()
                    .unwrap_or(if negative { i64::MIN } else { i64::MAX })
            })
            .unwrap_or(default),
        Some(Value::Number(number)) => number
            .as_i64()
            .or_else(|| number.as_f64().filter(|n| n.is_finite()).map(|n| n as i64))
            .unwrap_or(default),
        _ => default,
    }
}

/// Preserve n modulo 24 (the least common multiple of the trigram and line
/// cycles), so arbitrary-size Python integers do not overflow in Rust.
fn positive_cycle(value: Option<&Value>, default: i64) -> i64 {
    let raw = match value {
        Some(Value::Bool(_)) => return 1,
        Some(Value::String(text)) => Some(text.clone()),
        Some(Value::Number(number)) => Some(number.to_string()),
        _ => None,
    };
    let Some(raw) = raw else {
        return default;
    };
    if let Some((negative, digits)) = integer_digits(&raw) {
        if negative || digits.bytes().all(|b| b == b'0') {
            return 1;
        }
        let modulo = digits
            .bytes()
            .fold(0i64, |n, d| (n * 10 + i64::from(d - b'0')) % 24);
        return if modulo == 0 { 24 } else { modulo };
    }
    if matches!(value, Some(Value::Number(_))) {
        if let Ok(number) = raw.parse::<f64>() {
            if number.is_finite() {
                let number = number.trunc();
                if number < 1.0 {
                    return 1;
                }
                let modulo = number.rem_euclid(24.0) as i64;
                return if modulo == 0 { 24 } else { modulo };
            }
        }
    }
    default
}

fn xinyi(params: &Value) -> Result<Value, String> {
    let requested = py_text(params.get("method"), "number");
    let method = match requested.as_str() {
        "datetime" | "direction" | "character" => requested.as_str(),
        _ => "number",
    };
    let year = py_int(params.get("year"), 2025);
    let month = py_int(params.get("month"), 1);
    let day = py_int(params.get("day"), 1);
    let hour = py_int(params.get("hour"), 0);
    let error = || "xinyi calculation failed".to_string();
    if matches!(method, "datetime" | "direction") && !(0..=23).contains(&hour) {
        return Err(error());
    }
    if method == "datetime" {
        let year = i32::try_from(year).map_err(|_| error())?;
        let month = u32::try_from(month).map_err(|_| error())?;
        let day = u32::try_from(day).map_err(|_| error())?;
        if !xuanyu_ephe::civil_calendar::ymd_valid(year, month, day) {
            return Err(error());
        }
    }
    let mut options = Map::new();
    options.insert("xinyiMethod".into(), json!(method));
    options.insert(
        "upperNum".into(),
        json!(positive_cycle(params.get("upperNum"), 5)),
    );
    options.insert(
        "lowerNum".into(),
        json!(positive_cycle(params.get("lowerNum"), 10)),
    );
    options.insert(
        "upperStrokes".into(),
        json!(positive_cycle(params.get("upperStrokes"), 5)),
    );
    options.insert(
        "lowerStrokes".into(),
        json!(positive_cycle(params.get("lowerStrokes"), 8)),
    );
    options.insert(
        "objectGua".into(),
        json!(py_text(params.get("objectGua"), "乾")),
    );
    options.insert(
        "direction".into(),
        json!(py_text(params.get("direction"), "北")),
    );
    wangji::reference_xinyi(year, month, day, hour, &options).map_err(|_| error())
}

fn geomancy_catalog(params: &Value) -> Value {
    let profile = params
        .get("tradition")
        .filter(|v| py_truthy(v))
        .or_else(|| params.get("profile"));
    let profile = py_text(profile, "european_classical");
    let zodiac = py_text(params.get("zodiacSystem"), "");
    let number = py_text(params.get("numberSystem"), "");
    let names = py_text(params.get("namesSystem"), "");
    geomancy::reference_catalogue(&profile, &zodiac, &number, &names)
}
