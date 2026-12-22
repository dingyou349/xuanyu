//! AI-friendly compact view & byte-budget guard for chart and knowledge payloads.
//!
//! Keeps every authoritative astrological/metaphysical fact while pruning bulky
//! UI rendering metadata or deep repetitive sub-tables so LLM context windows
//! never blow up. Every returned value is guaranteed to be valid JSON.

use serde_json::{json, Map, Value};

pub const DEFAULT_COMPACT_MAX_BYTES: usize = 24 * 1024;
pub const DEFAULT_FULL_MAX_BYTES: usize = 96 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DetailMode {
    Compact,
    Full,
}

impl DetailMode {
    pub fn from_arg(value: Option<&str>) -> Self {
        match value.map(str::trim).map(str::to_ascii_lowercase).as_deref() {
            Some("full") => Self::Full,
            _ => Self::Compact,
        }
    }

    pub fn byte_budget(self) -> usize {
        match self {
            Self::Compact => DEFAULT_COMPACT_MAX_BYTES,
            Self::Full => DEFAULT_FULL_MAX_BYTES,
        }
    }
}

pub fn shape_chart_result(kind: &str, result: Value, detail: DetailMode) -> Value {
    let shaped = match detail {
        DetailMode::Full => result,
        DetailMode::Compact => compact_by_kind(kind, result),
    };
    enforce_byte_budget(shaped, detail.byte_budget())
}

fn compact_by_kind(kind: &str, result: Value) -> Value {
    match kind {
        "bazi" => compact_bazi(result),
        "ziwei" => compact_ziwei(result),
        "astrology" | "synastry" | "composite" | "solarreturn" | "lunarreturn" | "profection"
        | "solararc" | "planetaryarc" | "secondary" | "harmonic" | "draconic" | "relocation" => {
            compact_western(result)
        }
        "qimen" => compact_qimen(result),
        "india" => compact_india(result),
        _ => prune_generic(&result, 0, 6, 32, 600),
    }
}

fn compact_bazi(result: Value) -> Value {
    let Some(obj) = result.as_object() else {
        return result;
    };
    // Support both legacy `{bazi: {...}}` and direct workbench envelopes.
    let core = obj.get("bazi").unwrap_or(&result);
    let mut out = Map::new();
    for key in [
        "nongli",
        "fourColumns",
        "fourPillars",
        "pillars",
        "ming",
        "shen",
        "taiyuan",
        "dayMaster",
        "wuxing",
        "fiveElements",
        "tenGods",
        "shishen",
        "shensha",
        "xiyong",
        "pattern",
        "summary",
        "gender",
    ] {
        if let Some(v) = core.get(key) {
            out.insert(key.into(), prune_generic(v, 0, 5, 24, 400));
        }
    }
    // Compact luck cycles (大运): keep key pillar/year/age fields, drop deep daily arrays.
    if let Some(luck) = core.get("luck").or_else(|| core.get("dayun")) {
        out.insert("luck".into(), compact_bazi_luck(luck));
    }
    if out.is_empty() {
        return prune_generic(&result, 0, 5, 24, 400);
    }
    out.insert("_view".into(), json!("compact"));
    Value::Object(out)
}

fn compact_bazi_luck(luck: &Value) -> Value {
    match luck {
        Value::Object(map) => {
            let mut out = Map::new();
            for (k, v) in map {
                if matches!(k.as_str(), "liuri" | "days" | "hours" | "months") {
                    continue;
                }
                if k == "decades" || k == "dayun" || k == "list" || k == "steps" {
                    if let Some(arr) = v.as_array() {
                        let items: Vec<Value> = arr
                            .iter()
                            .take(12)
                            .map(|item| {
                                let Some(o) = item.as_object() else {
                                    return item.clone();
                                };
                                let mut m = Map::new();
                                for fk in [
                                    "ganzi", "ganzhi", "pillar", "age", "startAge", "endAge",
                                    "year", "startYear", "endYear", "tenGod", "shishen", "nayin",
                                    "xunkong",
                                ] {
                                    if let Some(fv) = o.get(fk) {
                                        m.insert(fk.into(), fv.clone());
                                    }
                                }
                                if m.is_empty() {
                                    prune_generic(item, 0, 3, 12, 200)
                                } else {
                                    Value::Object(m)
                                }
                            })
                            .collect();
                        out.insert(k.clone(), Value::Array(items));
                        continue;
                    }
                }
                out.insert(k.clone(), prune_generic(v, 0, 4, 16, 300));
            }
            Value::Object(out)
        }
        Value::Array(arr) => Value::Array(
            arr.iter()
                .take(12)
                .map(|x| prune_generic(x, 0, 3, 12, 240))
                .collect(),
        ),
        _ => luck.clone(),
    }
}

fn compact_ziwei(result: Value) -> Value {
    let Some(obj) = result.as_object() else {
        return result;
    };
    let core = obj.get("ziwei").unwrap_or(&result);
    let mut out = Map::new();
    for key in [
        "nongli",
        "gender",
        "fiveElementsClass",
        "wuxingju",
        "bureau",
        "mingzhu",
        "shenzhu",
        "soul",
        "body",
        "laiyin",
        "sihua",
        "fourColumns",
        "summary",
    ] {
        if let Some(v) = core.get(key) {
            out.insert(key.into(), prune_generic(v, 0, 4, 16, 300));
        }
    }
    if let Some(houses) = core.get("houses").or_else(|| core.get("palaces")) {
        if let Some(arr) = houses.as_array() {
            let compacted: Vec<Value> = arr
                .iter()
                .take(12)
                .map(|h| prune_generic(h, 0, 4, 20, 240))
                .collect();
            out.insert("houses".into(), Value::Array(compacted));
        }
    }
    if out.is_empty() {
        return prune_generic(&result, 0, 5, 20, 350);
    }
    out.insert("_view".into(), json!("compact"));
    Value::Object(out)
}

fn compact_western(result: Value) -> Value {
    let Some(obj) = result.as_object() else {
        return result;
    };
    let chart = obj.get("chart").unwrap_or(&result);
    let mut out = Map::new();
    for key in ["params", "isDiurnal", "diurnal", "summary", "patterns", "dignities"] {
        if let Some(v) = obj.get(key).or_else(|| chart.get(key)) {
            out.insert(key.into(), prune_generic(v, 0, 4, 24, 300));
        }
    }
    if let Some(objects) = chart.get("objects").and_then(Value::as_array) {
        let planets: Vec<Value> = objects
            .iter()
            .take(30)
            .map(|p| {
                let Some(po) = p.as_object() else {
                    return p.clone();
                };
                let mut m = Map::new();
                for fk in [
                    "id", "name", "sign", "signlon", "lon", "lat", "lonspeed", "house",
                    "retrograde", "dignity",
                ] {
                    if let Some(v) = po.get(fk) {
                        m.insert(fk.into(), v.clone());
                    }
                }
                if m.is_empty() {
                    prune_generic(p, 0, 3, 12, 200)
                } else {
                    Value::Object(m)
                }
            })
            .collect();
        out.insert("objects".into(), Value::Array(planets));
    }
    if let Some(houses) = chart.get("houses").and_then(Value::as_array) {
        let cusps: Vec<Value> = houses
            .iter()
            .take(12)
            .map(|h| {
                let Some(ho) = h.as_object() else {
                    return h.clone();
                };
                let mut m = Map::new();
                for fk in ["id", "sign", "signlon", "lon", "size"] {
                    if let Some(v) = ho.get(fk) {
                        m.insert(fk.into(), v.clone());
                    }
                }
                if m.is_empty() {
                    prune_generic(h, 0, 3, 12, 200)
                } else {
                    Value::Object(m)
                }
            })
            .collect();
        out.insert("houses".into(), Value::Array(cusps));
    }
    if let Some(aspects) = chart
        .get("aspects")
        .or_else(|| obj.get("aspects"))
    {
        out.insert("aspects".into(), prune_generic(aspects, 0, 4, 36, 200));
    }
    // Keep outer / inner if synastry or composite
    for sub in ["inner", "outer", "natal", "transit", "dirChart", "returnChart"] {
        if let Some(v) = obj.get(sub) {
            out.insert(sub.into(), compact_western(v.clone()));
        }
    }
    if out.is_empty() {
        return prune_generic(&result, 0, 5, 24, 320);
    }
    out.insert("_view".into(), json!("compact"));
    Value::Object(out)
}

fn compact_qimen(result: Value) -> Value {
    let Some(obj) = result.as_object() else {
        return result;
    };
    let mut out = Map::new();
    for (k, v) in obj {
        if matches!(k.as_str(), "svg" | "rawHtml" | "debug" | "renderMeta") {
            continue;
        }
        out.insert(k.clone(), prune_generic(v, 0, 5, 24, 450));
    }
    out.insert("_view".into(), json!("compact"));
    Value::Object(out)
}

fn compact_india(result: Value) -> Value {
    let Some(obj) = result.as_object() else {
        return result;
    };
    let mut out = Map::new();
    for key in [
        "params", "ayanamsa", "lagna", "ascendant", "planets", "houses", "dasha",
        "vimshottari", "vargas", "navamsa", "jyotish", "summary",
    ] {
        if let Some(v) = obj.get(key) {
            out.insert(key.into(), prune_generic(v, 0, 5, 24, 360));
        }
    }
    if out.is_empty() {
        return prune_generic(&result, 0, 5, 24, 360);
    }
    out.insert("_view".into(), json!("compact"));
    Value::Object(out)
}

pub fn prune_generic(
    value: &Value,
    depth: usize,
    max_depth: usize,
    max_array: usize,
    max_str_chars: usize,
) -> Value {
    match value {
        Value::Null | Value::Bool(_) | Value::Number(_) => value.clone(),
        Value::String(s) => {
            if s.chars().count() <= max_str_chars {
                Value::String(s.clone())
            } else {
                let head: String = s.chars().take(max_str_chars).collect();
                Value::String(format!("{head}…[已截断，总长{}字]", s.chars().count()))
            }
        }
        Value::Array(arr) => {
            if depth >= max_depth {
                return json!(format!("[数组共 {} 项，已折叠]", arr.len()));
            }
            let mut out: Vec<Value> = arr
                .iter()
                .take(max_array)
                .map(|v| prune_generic(v, depth + 1, max_depth, max_array, max_str_chars))
                .collect();
            if arr.len() > max_array {
                out.push(json!({
                    "_omittedItems": arr.len() - max_array,
                    "_totalItems": arr.len()
                }));
            }
            Value::Array(out)
        }
        Value::Object(map) => {
            if depth >= max_depth {
                return json!(format!("{{对象共 {} 个字段，已折叠}}", map.len()));
            }
            let mut out = Map::new();
            for (k, v) in map {
                if matches!(k.as_str(), "svg" | "base64" | "imageData" | "rawImage") {
                    continue;
                }
                out.insert(
                    k.clone(),
                    prune_generic(v, depth + 1, max_depth, max_array, max_str_chars),
                );
            }
            Value::Object(out)
        }
    }
}

/// Ensure JSON byte length stays strictly within `max_bytes`, progressively
/// tightening depth/array/string bounds while keeping 100% valid JSON.
pub fn enforce_byte_budget(value: Value, max_bytes: usize) -> Value {
    let bytes = serde_json::to_vec(&value).map(|b| b.len()).unwrap_or(usize::MAX);
    if bytes <= max_bytes {
        return value;
    }

    for (depth, arr, chars) in [
        (5, 20, 400),
        (4, 14, 240),
        (3, 10, 160),
        (2, 8, 100),
    ] {
        let mut candidate = prune_generic(&value, 0, depth, arr, chars);
        if let Some(obj) = candidate.as_object_mut() {
            obj.insert("_truncated".into(), json!(true));
            obj.insert("_originalBytes".into(), json!(bytes));
            obj.insert(
                "_hint".into(),
                json!("内容较大已自动精简；如需完整细节可缩小查询范围或传 detail=\"full\""),
            );
        }
        let size = serde_json::to_vec(&candidate).map(|b| b.len()).unwrap_or(usize::MAX);
        if size <= max_bytes {
            return candidate;
        }
    }

    // Final guaranteed-under-budget summary
    let top_keys: Vec<String> = value
        .as_object()
        .map(|o| o.keys().take(30).cloned().collect())
        .unwrap_or_default();
    json!({
        "_truncated": true,
        "_originalBytes": bytes,
        "_topKeys": top_keys,
        "_hint": "结果体积远超上限，已仅保留顶层键摘要；请改用更具体的查询参数"
    })
}
