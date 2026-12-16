//! 太乙流派五轴应用 —— 原版 `web/src/platform/taiyi/taiyiSchool.js` v3.16.1 逐字移植。
//!
//! 移除 `shijiCoord`（始击恒按《太乙局》由计神与文昌推），补齐 `seFrom`、`deriveShiji`、
//! `setCal` / 三将三参重算、`pruneUnchanged`、`buildPalaceMarks` 重建及 `patchSchoolSections`。
#![allow(dead_code)]
use std::collections::HashSet;

use serde_json::{json, Map, Value};

use crate::taiyi_duanfa::suan_from;
use crate::taiyi_engine::{build_palace_marks, derive_shiji};
use crate::taiyi_geju::{compute_geju, generals_fa, situation_text};

const DIZHI: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];
const RING16: [&str; 16] = [
    "子", "丑", "艮", "寅", "卯", "辰", "巽", "巳", "午", "未", "坤", "申", "酉", "戌", "乾", "亥",
];
const EPOCH: [i64; 4] = [10_153_917, 1_936_557, 10_154_193, 10_153_917];
const SCHOOL_AXES: [&str; 5] = ["jishen", "wenchang", "keJianChen", "sanji", "youshen"];

fn num_to_palace(n: i64) -> &'static str {
    match n {
        1 => "乾",
        2 => "午",
        3 => "艮",
        4 => "卯",
        5 => "中",
        6 => "酉",
        7 => "坤",
        8 => "子",
        9 => "巽",
        _ => "",
    }
}

fn gong_name(num: i64) -> String {
    match num {
        1 => "乾",
        2 => "午",
        3 => "艮",
        4 => "卯",
        6 => "酉",
        7 => "坤",
        8 => "子",
        9 => "巽",
        _ => "",
    }
    .to_string()
}

fn idx_of(table: &[&str], needle: &str) -> i64 {
    match table.iter().position(|item| *item == needle) {
        Some(i) => i as i64,
        None => -1,
    }
}

fn js_truthy(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(_) => v.as_f64().is_some_and(|f| f != 0.0 && !f.is_nan()),
        Value::String(s) => !s.is_empty(),
        Value::Array(_) | Value::Object(_) => true,
    }
}

fn js_string(v: &Value) -> String {
    match v {
        Value::Null => "null".to_string(),
        Value::Bool(b) => b.to_string(),
        Value::Number(_) => v.to_string(),
        Value::String(s) => s.clone(),
        Value::Array(items) => items
            .iter()
            .map(|item| match item {
                Value::Null => String::new(),
                other => js_string(other),
            })
            .collect::<Vec<String>>()
            .join(","),
        Value::Object(_) => "[object Object]".to_string(),
    }
}

fn js_parse_number(text: &str) -> f64 {
    let t = text.trim();
    if t.is_empty() {
        return 0.0;
    }
    if let Some(hex) = t.strip_prefix("0x").or_else(|| t.strip_prefix("0X")) {
        return i64::from_str_radix(hex, 16).map(|v| v as f64).unwrap_or(f64::NAN);
    }
    if t == "Infinity" || t == "+Infinity" {
        return f64::INFINITY;
    }
    if t == "-Infinity" {
        return f64::NEG_INFINITY;
    }
    t.parse::<f64>().unwrap_or(f64::NAN)
}

fn js_number(v: &Value) -> f64 {
    match v {
        Value::Null => 0.0,
        Value::Bool(b) => if *b { 1.0 } else { 0.0 },
        Value::Number(_) => v.as_f64().unwrap_or(f64::NAN),
        Value::String(s) => js_parse_number(s),
        _ => f64::NAN,
    }
}

fn char_at(text: &str, i: usize) -> String {
    text.chars().nth(i).map(|c| c.to_string()).unwrap_or_default()
}

fn axis_is_default(school: &Value, key: &str) -> bool {
    matches!(school.get(key), Some(Value::String(v)) if v == "default")
}

fn axis_is(school: &Value, key: &str, val: &str) -> bool {
    matches!(school.get(key), Some(Value::String(v)) if v == val)
}

fn axis_str<'a>(school: &'a Value, key: &str) -> &'a str {
    school.get(key).and_then(Value::as_str).unwrap_or("")
}

fn insert_str(obj: &mut Map<String, Value>, key: &str, value: &str) {
    obj.insert(key.to_string(), Value::String(value.to_string()));
}

fn str_field<'a>(obj: &'a Map<String, Value>, key: &str) -> &'a str {
    obj.get(key).and_then(Value::as_str).unwrap_or("")
}

fn parse_date_parts(v: &Value) -> Option<(i64, i64, i64)> {
    if v.is_null() {
        return None;
    }
    let raw = js_string(v);
    let head = raw.trim().split(' ').next().unwrap_or("").replace('/', "-");
    let (negative, rest) = match head.strip_prefix('-') {
        Some(tail) => (true, tail),
        None => (false, head.as_str()),
    };
    let parts: Vec<&str> = rest.split('-').collect();
    if parts.len() != 3 {
        return None;
    }
    let limits = [5usize, 2, 2];
    for (i, part) in parts.iter().enumerate() {
        if part.is_empty() || part.len() > limits[i] || !part.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
    }
    let year_abs = parts[0].parse::<i64>().ok()?;
    let month = parts[1].parse::<i64>().ok()?;
    let day = parts[2].parse::<i64>().ok()?;
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return None;
    }
    Some((if negative { -year_abs } else { year_abs }, month, day))
}

fn se_from(skyeyes: &str, hegod: &str, taishui: &str) -> String {
    let h = idx_of(&RING16, hegod);
    let t = idx_of(&RING16, taishui);
    let w = idx_of(&RING16, skyeyes);
    if h < 0 || t < 0 || w < 0 {
        return String::new();
    }
    let idx = (w + ((t - h).rem_euclid(16))) % 16;
    RING16[idx as usize].to_string()
}

fn jishen_zhi(base_zhi: &str, dir: &str, dun: &str) -> Option<&'static str> {
    let z = idx_of(&DIZHI, base_zhi);
    if z < 0 {
        return None;
    }
    let start: i64 = if dun == "阴" { 8 } else { 2 };
    let idx = if dir == "顺" {
        (start + z) % 12
    } else {
        (start - z).rem_euclid(12)
    };
    Some(DIZHI[idx as usize])
}

pub fn jishen_base_zhi(pan: &Value) -> String {
    let gz = match pan.get("ganzhi") {
        Some(v) if js_truthy(v) => v,
        _ => &Value::Null,
    };
    let style = pan.get("options").and_then(|options| options.get("style"));
    let st = match style {
        None | Some(Value::Null) => 3.0,
        Some(v) => js_number(v),
    };
    let pillar: Option<&Value> = if st == 0.0 {
        gz.get("year")
    } else if st == 1.0 {
        gz.get("month")
    } else if st == 2.0 {
        gz.get("day")
    } else if st == 4.0 {
        match gz.get("minute") {
            Some(v) if js_truthy(v) => Some(v),
            _ => gz.get("time"),
        }
    } else {
        gz.get("time")
    };
    let pick = match pillar {
        Some(v) if js_truthy(v) => char_at(&js_string(v), 1),
        _ => String::new(),
    };
    if !pick.is_empty() && idx_of(&DIZHI, &pick) >= 0 {
        return pick;
    }
    match gz.get("year") {
        Some(v) if js_truthy(v) => char_at(&js_string(v), 1),
        _ => String::new(),
    }
}

fn wenchang_index(ju: f64, dun: &str, with_double: bool) -> i64 {
    let mut r = ju % 18.0;
    if r == 0.0 {
        r = 18.0;
    }
    let target = (r as i64) - 1;
    if target < 0 {
        return -1;
    }
    let start = if dun == "阳" {
        idx_of(&RING16, "申")
    } else {
        idx_of(&RING16, "寅")
    };
    let mut dbl: Vec<i64> = Vec::new();
    if with_double {
        if dun == "阳" {
            dbl.push(idx_of(&RING16, "乾"));
            dbl.push(idx_of(&RING16, "坤"));
        } else {
            dbl.push(idx_of(&RING16, "艮"));
            dbl.push(idx_of(&RING16, "巽"));
        }
    }
    let mut seq: Vec<i64> = Vec::with_capacity(18);
    let mut i = start;
    while seq.len() < 18 {
        seq.push(i);
        if dbl.contains(&i) {
            seq.push(i);
        }
        i = (i + 1) % 16;
    }
    seq.get(target as usize).copied().unwrap_or(-1)
}

fn epoch_of(tn: f64) -> i64 {
    if tn.is_finite() && tn.fract() == 0.0 && (0.0..4.0).contains(&tn) {
        return EPOCH[tn as usize];
    }
    EPOCH[0]
}

fn jinian_of_pan(pan: &Value) -> Option<i64> {
    let tn = pan.get("tn").map(js_number).unwrap_or(0.0);
    let ep = epoch_of(tn);
    let year = pan
        .get("dateStr")
        .filter(|v| js_truthy(v))
        .and_then(parse_date_parts)
        .map(|(year, _, _)| year);
    year.map(|year| ep + year)
}

fn you_gong(jinian: i64, big: bool, dir: &str) -> i64 {
    let seq: [i64; 8] = if big {
        [7, 8, 9, 1, 2, 3, 4, 6]
    } else {
        [1, 2, 3, 4, 6, 7, 8, 9]
    };
    let period: i64 = if big { 288 } else { 24 };
    let per: i64 = if big { 36 } else { 3 };
    let mut k = jinian.rem_euclid(period) / per;
    if dir == "逆" {
        let len = seq.len() as i64;
        k = (len - k) % len;
    }
    seq[k as usize]
}

pub fn is_default_school(school: &Value) -> bool {
    let n = normalize_taiyi_school(school);
    SCHOOL_AXES.iter().all(|key| axis_is_default(&n, key))
}

fn school_result(pan: Value, geo_suan: bool) -> Value {
    json!({
        "pan": pan,
        "overrides": {},
        "geoSuan": geo_suan,
    })
}

/// 原版 `DEFAULT_TAIYI_SCHOOL`：五轴全 default（v3.16.1 已移除 `shijiCoord`）。
pub fn default_taiyi_school() -> Value {
    let mut school = Map::new();
    for key in SCHOOL_AXES {
        school.insert(key.to_string(), Value::String("default".to_string()));
    }
    Value::Object(school)
}

/// 原版 `TAIYI_SCHOOL_OPTIONS`（五轴选项表）。
pub fn taiyi_school_options() -> Value {
    fn options(items: &[(&str, &str)]) -> Value {
        Value::Array(
            items
                .iter()
                .map(|(value, label)| json!({"value": value, "label": label}))
                .collect(),
        )
    }
    let mut table = Map::new();
    table.insert(
        "jishen".to_string(),
        options(&[("default", "默认(从盘)"), ("逆", "逆行·古法"), ("顺", "顺行·今本")]),
    );
    table.insert(
        "wenchang".to_string(),
        options(&[("default", "默认(从盘)"), ("重留", "乾坤/艮巽重留"), ("无重留", "不重留")]),
    );
    table.insert(
        "keJianChen".to_string(),
        options(&[("default", "默认(从盘)"), ("加一", "间辰加一"), ("无加一", "间辰不加")]),
    );
    table.insert(
        "sanji".to_string(),
        options(&[
            ("default", "默认(从盘)"),
            ("淘金歌", "淘金歌(君臣午·民戌)"),
            ("金镜", "金镜(三基皆戌)"),
        ]),
    );
    table.insert(
        "youshen".to_string(),
        options(&[("default", "默认(从盘)"), ("顺", "金镜顺行"), ("逆", "淘金歌逆行")]),
    );
    Value::Object(table)
}

/// 原版 `normalizeTaiyiSchool(s)`：只认现行五轴、且值在该轴选项里的；旧存案里的 `shijiCoord` 或非法值一律回默认。
pub fn normalize_taiyi_school(school: &Value) -> Value {
    let opts = taiyi_school_options();
    let mut out = match default_taiyi_school() {
        Value::Object(map) => map,
        _ => Map::new(),
    };
    if let Value::Object(src) = school {
        for key in SCHOOL_AXES {
            if let Some(val) = src.get(key).and_then(Value::as_str) {
                let allowed = opts
                    .get(key)
                    .and_then(Value::as_array)
                    .is_some_and(|arr| {
                        arr.iter()
                            .any(|item| item.get("value").and_then(Value::as_str) == Some(val))
                    });
                if allowed {
                    out.insert(key.to_string(), Value::String(val.to_string()));
                }
            }
        }
    }
    Value::Object(out)
}

/// 原版 `dunOfKook(pan)`：返回 '阳'/'阴'（无法判定时返回 `""`）。
pub fn dun_of_kook(pan: &Value) -> String {
    let kook = pan.get("kook").cloned().unwrap_or(Value::Null);
    let text = if js_truthy(pan) && js_truthy(&kook) {
        match kook.get("text") {
            Some(v) if js_truthy(v) => js_string(v),
            _ => String::new(),
        }
    } else {
        String::new()
    };
    if text.contains('阴') || text.contains('陰') {
        return "阴".to_string();
    }
    if text.contains('阳') || text.contains('陽') {
        return "阳".to_string();
    }
    String::new()
}

const DEP_ORDER: [(&str, &str); 14] = [
    ("skyeyes", "文昌"),
    ("sf", "始击"),
    ("jigod", "计神"),
    ("se", "定目"),
    ("kingbase", "君基"),
    ("officerbase", "臣基"),
    ("bigyoNum", "大游"),
    ("smyoNum", "小游"),
    ("homeCal", "主算"),
    ("awayCal", "客算"),
    ("setCal", "定算"),
    ("homeGeneral", "主将"),
    ("awayGeneral", "客将"),
    ("setGeneral", "定将"),
];

const SITUATION_DEPS: [&str; 4] = ["skyeyes", "sf", "homeGeneral", "awayGeneral"];

fn section_deps(key: &str) -> Option<&'static [&'static str]> {
    match key {
        "始擊二十八宿" | "始擊值宿斷事" | "十天干歲始擊落宮預測" => Some(&["sf"]),
        "推主客相闗法" => Some(&["homeGeneral", "sf", "skyeyes"]),
        "推陰陽以占厄會" | "推孤單以占成敗" => Some(&["homeCal", "awayCal"]),
        "明天子巡狩之期術" => Some(&["skyeyes"]),
        "明君基太乙所主術" | "明五福太乙所主術" => Some(&["kingbase", "officerbase", "bigyoNum", "smyoNum"]),
        "明臣基太乙所主術" => Some(&["officerbase", "bigyoNum", "smyoNum"]),
        "明民基太乙所主術" | "明天乙太乙所主術" | "明地乙太乙所主術" | "明值符太乙所主術" => {
            Some(&["bigyoNum", "smyoNum"])
        }
        "明五福吉算所主術" => Some(&["homeCal"]),
        "推多少以占勝負" => Some(&["homeCal", "awayCal", "homeGeneral", "awayGeneral"]),
        "推太乙風雲飛鳥助戰法" => Some(&["homeGeneral", "awayGeneral", "sf", "skyeyes"]),
        "推白雲捲空" => Some(&["homeGeneral"]),
        "推回軍無言" => Some(&["awayGeneral"]),
        "運籌博弈分析" => Some(&["*"]),
        _ => None,
    }
}

const MING_KEYS: [&str; 7] = [
    "明君基太乙所主術",
    "明臣基太乙所主術",
    "明民基太乙所主術",
    "明五福太乙所主術",
    "明天乙太乙所主術",
    "明地乙太乙所主術",
    "明值符太乙所主術",
];

fn moved_of(deps: &[&str], overrides: &HashSet<String>) -> Vec<&'static str> {
    let all = deps.contains(&"*");
    DEP_ORDER
        .iter()
        .filter(|(k, _)| (all || deps.contains(k)) && overrides.contains(*k))
        .map(|(k, _)| *k)
        .collect()
}

fn moved_text(keys: &[&str]) -> String {
    keys.iter()
        .map(|k| {
            DEP_ORDER
                .iter()
                .find(|(dk, _)| dk == k)
                .map(|(_, lbl)| *lbl)
                .unwrap_or(*k)
        })
        .collect::<Vec<_>>()
        .join("、")
}

fn palace_text(pan: &Value, p_key: &str, n_key: &str) -> String {
    let p = pan.get(p_key).and_then(Value::as_str).unwrap_or("");
    let n = pan.get(n_key);
    if !p.is_empty() && n.is_some_and(|v| !v.is_null()) {
        format!("{p}宫（{}）", js_string(n.unwrap()))
    } else {
        String::new()
    }
}

fn section_from_pan(key: &str, pan: &Value, overrides: &HashSet<String>) -> Option<String> {
    let val = match key {
        "文昌" if overrides.contains("skyeyes") => pan.get("skyeyes").and_then(Value::as_str).unwrap_or("").to_string(),
        "始擊" if overrides.contains("sf") => pan.get("sf").and_then(Value::as_str).unwrap_or("").to_string(),
        "計神" if overrides.contains("jigod") => pan.get("jigod").and_then(Value::as_str).unwrap_or("").to_string(),
        "定目" if overrides.contains("se") => pan.get("se").and_then(Value::as_str).unwrap_or("").to_string(),
        "君基" if overrides.contains("kingbase") => pan.get("kingbase").and_then(Value::as_str).unwrap_or("").to_string(),
        "臣基" if overrides.contains("officerbase") => pan.get("officerbase").and_then(Value::as_str).unwrap_or("").to_string(),
        "大游" if overrides.contains("bigyoNum") => palace_text(pan, "bigyoPalace", "bigyoNum"),
        "小游" if overrides.contains("smyoNum") => palace_text(pan, "smyoPalace", "smyoNum"),
        "主將" if overrides.contains("homeGeneral") => palace_text(pan, "homeGeneralPalace", "homeGeneral"),
        "主參" if overrides.contains("homeGeneral") => palace_text(pan, "homeVGenPalace", "homeVGen"),
        "客將" if overrides.contains("awayGeneral") => palace_text(pan, "awayGeneralPalace", "awayGeneral"),
        "客參" if overrides.contains("awayGeneral") => palace_text(pan, "awayVGenPalace", "awayVGen"),
        _ => return None,
    };
    if val.is_empty() { None } else { Some(val) }
}

/// 原版 `patchSchoolSections(sections, pan, overrides)`：同步改写底盘分段行。
pub fn patch_school_sections(sections: &Value, pan: &Value, overrides: &HashSet<String>) -> Value {
    let Some(sec_arr) = sections.as_array() else {
        return sections.clone();
    };
    let situ_moved = !moved_of(&SITUATION_DEPS, overrides).is_empty();
    let out: Vec<Value> = sec_arr
        .iter()
        .map(|sec| {
            let mut sec_obj = sec.as_object().cloned().unwrap_or_default();
            let title = sec_obj.get("title").and_then(Value::as_str).unwrap_or("").to_string();
            let mut rows: Vec<Value> = sec_obj
                .get("rows")
                .and_then(Value::as_array)
                .map(|arr| {
                    arr.iter()
                        .map(|row| {
                            let mut r = row.as_object().cloned().unwrap_or_default();
                            let key = r.get("sourceKey").and_then(Value::as_str).unwrap_or("").to_string();
                            if key == "處境" && situ_moved {
                                let txt = situation_text(&compute_geju(pan));
                                r.insert("value".into(), json!(if txt.is_empty() { "无".to_string() } else { txt }));
                                r.insert("schoolOverride".into(), json!(true));
                                return Value::Object(r);
                            }
                            if key == "推五將發不發" && situ_moved {
                                let fa = generals_fa(pan, None);
                                r.insert("value".into(), fa["text"].clone());
                                r.insert("schoolOverride".into(), json!(true));
                                return Value::Object(r);
                            }
                            if key == "文昌"
                                && situ_moved
                                && r.get("value").and_then(Value::as_str).is_some_and(|v| v.find('、').is_some_and(|i| i > 0))
                            {
                                let wc = pan.get("skyeyes").and_then(Value::as_str).unwrap_or("");
                                let sit = situation_text(&compute_geju(pan));
                                let joined = [wc, sit.as_str()]
                                    .into_iter()
                                    .filter(|s| !s.is_empty())
                                    .collect::<Vec<_>>()
                                    .join("、");
                                r.insert("value".into(), json!(joined));
                                r.insert("schoolOverride".into(), json!(true));
                                return Value::Object(r);
                            }
                            if let Some(v) = section_from_pan(&key, pan, overrides) {
                                r.insert("value".into(), json!(v));
                                r.insert("schoolOverride".into(), json!(true));
                                return Value::Object(r);
                            }
                            for (ok, sk) in [("homeCal", "主算"), ("awayCal", "客算"), ("setCal", "定算")] {
                                if key == sk && overrides.contains(ok) {
                                    let cv = pan.get(ok).map(js_string).unwrap_or_default();
                                    r.insert("value".into(), json!(format!("{cv}（按所选流派重算）")));
                                    r.insert("schoolOverride".into(), json!(true));
                                    return Value::Object(r);
                                }
                            }
                            if let Some(deps) = section_deps(&key) {
                                let moved = moved_of(deps, overrides);
                                if !moved.is_empty() {
                                    let old_v = r.get("value").map(js_string).unwrap_or_default();
                                    r.insert(
                                        "value".into(),
                                        json!(format!("{old_v}〔按底盘推出；所选流派改了{}，此条未重推〕", moved_text(&moved))),
                                    );
                                    r.insert("schoolOverride".into(), json!(true));
                                    return Value::Object(r);
                                }
                            }
                            Value::Object(r)
                        })
                        .collect()
                })
                .unwrap_or_default();

            if title == "断法" {
                let missing: Vec<&str> = MING_KEYS
                    .iter()
                    .copied()
                    .filter(|&k| {
                        let present = rows
                            .iter()
                            .any(|r| r.get("sourceKey").and_then(Value::as_str) == Some(k));
                        !present && section_deps(k).is_some_and(|d| !moved_of(d, overrides).is_empty())
                    })
                    .collect();
                if !missing.is_empty() {
                    let mut all_deps: Vec<&str> = Vec::new();
                    for k in &missing {
                        if let Some(d) = section_deps(k) {
                            all_deps.extend_from_slice(d);
                        }
                    }
                    let moved = moved_of(&all_deps, overrides);
                    let names: Vec<String> = missing
                        .iter()
                        .map(|k| k.trim_end_matches("太乙所主術").to_string())
                        .collect();
                    rows.push(json!({
                        "label": "流派说明",
                        "value": format!(
                            "所选流派改了{}；底盘「{}」各条没有断语，换宫后可能应有，此处未补推",
                            moved_text(&moved),
                            names.join("、")
                        ),
                        "sourceKey": "流派说明",
                        "schoolOverride": true,
                    }));
                }
            }
            sec_obj.insert("rows".into(), Value::Array(rows));
            Value::Object(sec_obj)
        })
        .collect();
    Value::Array(out)
}

/// 原版 `applyTaiyiSchool(basePan, school)` → `{ pan, overrides, geoSuan }`。
pub fn apply_taiyi_school(pan: &Value, school: &Value) -> Value {
    let s = normalize_taiyi_school(school);
    if !js_truthy(pan) || is_default_school(&s) {
        return school_result(pan.clone(), false);
    }
    let mut out_pan: Map<String, Value> = match pan.as_object() {
        Some(map) => map.clone(),
        None => Map::new(),
    };
    let mut overrides: HashSet<String> = HashSet::new();
    let dun = {
        let detected = dun_of_kook(pan);
        if detected.is_empty() { "阳".to_string() } else { detected }
    };
    let ju: f64 = match pan.get("kook") {
        Some(kook) if js_truthy(kook) => js_number(kook.get("num").unwrap_or(&Value::Null)),
        _ => 0.0,
    };
    let taiyi_pos = pan.get("taiyiPalace").cloned().unwrap_or(Value::Null);

    // 1) 文昌重留 → 文昌落点 + 定目随文昌
    if !axis_is_default(&s, "wenchang") && ju != 0.0 && !ju.is_nan() {
        let wc_idx = wenchang_index(ju, &dun, axis_is(&s, "wenchang", "重留"));
        if wc_idx >= 0 {
            insert_str(&mut out_pan, "skyeyes", RING16[wc_idx as usize]);
            overrides.insert("skyeyes".into());
        }
        let se = se_from(
            str_field(&out_pan, "skyeyes"),
            str_field(&out_pan, "hegod"),
            str_field(&out_pan, "taishui"),
        );
        if !se.is_empty() && se != str_field(&out_pan, "se") {
            insert_str(&mut out_pan, "se", &se);
            overrides.insert("se".into());
        }
    }
    // 2) 计神方向 → 计神
    let jishen_base = jishen_base_zhi(pan);
    if !axis_is_default(&s, "jishen") && !jishen_base.is_empty() {
        if let Some(js) = jishen_zhi(&jishen_base, axis_str(&s, "jishen"), &dun) {
            insert_str(&mut out_pan, "jigod", js);
            overrides.insert("jigod".into());
        }
    }
    // 2.5) 始击随文昌、计神
    if !axis_is_default(&s, "wenchang") || !axis_is_default(&s, "jishen") {
        let sf = derive_shiji(str_field(&out_pan, "skyeyes"), str_field(&out_pan, "jigod"));
        if !sf.is_empty() {
            insert_str(&mut out_pan, "sf", &sf);
            overrides.insert("sf".into());
        }
    }
    // 3) 主客定算几何重算
    let geo_suan = !axis_is_default(&s, "wenchang")
        || !axis_is_default(&s, "jishen")
        || !axis_is_default(&s, "keJianChen");
    if geo_suan && js_truthy(&taiyi_pos) {
        let jian_chen = !axis_is(&s, "keJianChen", "无加一");
        if let Some(home) = suan_from(out_pan.get("skyeyes"), Some(&taiyi_pos), true) {
            out_pan.insert("homeCal".to_string(), Value::from(home));
            overrides.insert("homeCal".into());
        }
        if let Some(away) = suan_from(out_pan.get("sf"), Some(&taiyi_pos), jian_chen) {
            out_pan.insert("awayCal".to_string(), Value::from(away));
            overrides.insert("awayCal".into());
        }
        if out_pan.get("se").is_some_and(js_truthy) {
            if let Some(setv) = suan_from(out_pan.get("se"), Some(&taiyi_pos), true) {
                if out_pan.get("setCal").and_then(Value::as_i64) != Some(setv) {
                    out_pan.insert("setCal".to_string(), Value::from(setv));
                    overrides.insert("setCal".into());
                }
            }
        }
    }
    // 4) 三基起宫
    if !axis_is_default(&s, "sanji") {
        if let Some(jinian) = jinian_of_pan(pan) {
            let start_zhi = if axis_is(&s, "sanji", "金镜") { "戌" } else { "午" };
            let start_idx = idx_of(&DIZHI, start_zhi);
            let king = (start_idx + (jinian.rem_euclid(360) / 30)) % 12;
            insert_str(&mut out_pan, "kingbase", DIZHI[king as usize]);
            overrides.insert("kingbase".into());
            let officer = (start_idx + ((jinian.rem_euclid(360) / 3) % 12)) % 12;
            insert_str(&mut out_pan, "officerbase", DIZHI[officer as usize]);
            overrides.insert("officerbase".into());
        }
    }
    // 5) 游神方向
    if !axis_is_default(&s, "youshen") {
        if let Some(jinian) = jinian_of_pan(pan) {
            let dir = axis_str(&s, "youshen");
            let big = you_gong(jinian, true, dir);
            out_pan.insert("bigyoNum".to_string(), Value::from(big));
            let big_palace = gong_name(big);
            if !big_palace.is_empty() {
                insert_str(&mut out_pan, "bigyoPalace", &big_palace);
            }
            overrides.insert("bigyoNum".into());
            let small = you_gong(jinian, false, dir);
            out_pan.insert("smyoNum".to_string(), Value::from(small));
            let small_palace = gong_name(small);
            if !small_palace.is_empty() {
                insert_str(&mut out_pan, "smyoPalace", &small_palace);
            }
            overrides.insert("smyoNum".into());
        }
    }

    let prune_unchanged = |ov: &mut HashSet<String>, out_p: &Map<String, Value>| {
        let keys: Vec<String> = ov.iter().cloned().collect();
        for k in keys {
            let fields: &[&str] = match k.as_str() {
                "homeGeneral" => &["homeGeneral", "homeVGen"],
                "awayGeneral" => &["awayGeneral", "awayVGen"],
                "setGeneral" => &["setGeneral", "setVGen"],
                "bigyoNum" => &["bigyoNum", "bigyoPalace"],
                "smyoNum" => &["smyoNum", "smyoPalace"],
                _ => &[],
            };
            let unchanged = if fields.is_empty() {
                js_string(out_p.get(&k).unwrap_or(&Value::Null))
                    == js_string(pan.get(&k).unwrap_or(&Value::Null))
            } else {
                fields.iter().all(|f| {
                    js_string(out_p.get(*f).unwrap_or(&Value::Null))
                        == js_string(pan.get(*f).unwrap_or(&Value::Null))
                })
            };
            if unchanged {
                ov.remove(&k);
            }
        }
    };
    prune_unchanged(&mut overrides, &out_pan);

    // 6) 三将随三算
    for (cal_key, prefix, zero) in [("homeCal", "home", 1i64), ("awayCal", "away", 5), ("setCal", "set", 5)] {
        if !overrides.contains(cal_key) {
            continue;
        }
        let val = out_pan.get(cal_key).map(js_number).unwrap_or(f64::NAN);
        if !val.is_finite() {
            continue;
        }
        let t = (val as i64).rem_euclid(10);
        let g = if t == 0 { zero } else { t };
        let vg = {
            let v = (g * 3).rem_euclid(10);
            if v == 0 { 5 } else { v }
        };
        out_pan.insert(format!("{prefix}General"), Value::from(g));
        out_pan.insert(format!("{prefix}VGen"), Value::from(vg));
        let gp = num_to_palace(g);
        if !gp.is_empty() {
            insert_str(&mut out_pan, &format!("{prefix}GeneralPalace"), gp);
        }
        let vgp = num_to_palace(vg);
        if !vgp.is_empty() {
            insert_str(&mut out_pan, &format!("{prefix}VGenPalace"), vgp);
        }
        overrides.insert(format!("{prefix}General"));
    }
    prune_unchanged(&mut overrides, &out_pan);

    // 7) 有覆盖就同源重建布神表
    if !overrides.is_empty() {
        let pan_val = Value::Object(out_pan.clone());
        let mk = build_palace_marks(&pan_val);
        out_pan.insert("palaceMarks".into(), mk["marks"].clone());
        out_pan.insert("palace16".into(), mk["palace16"].clone());
        out_pan.insert("branch12".into(), mk["branch12"].clone());
        if let Some(base_palaces) = pan.get("palaces").and_then(Value::as_array) {
            let mut by_palace: Map<String, Value> = Map::new();
            if let Some(p16) = mk["palace16"].as_array() {
                for it in p16 {
                    if let Some(p) = it.get("palace").and_then(Value::as_str) {
                        by_palace.insert(
                            p.to_string(),
                            it.get("items").cloned().unwrap_or_else(|| json!([])),
                        );
                    }
                }
            }
            let rebuilt: Vec<Value> = base_palaces
                .iter()
                .map(|p| {
                    let mut po = p.as_object().cloned().unwrap_or_default();
                    let name = po.get("palace").and_then(Value::as_str).unwrap_or("");
                    let items = by_palace.get(name).cloned().unwrap_or_else(|| json!([]));
                    po.insert("items".into(), items);
                    Value::Object(po)
                })
                .collect();
            out_pan.insert("palaces".into(), Value::Array(rebuilt));
        }
    }

    // 8) 底盘分段同步改写
    if !overrides.is_empty() {
        if let Some(base_sections) = pan.get("sections").filter(|v| v.is_array()) {
            let pan_val = Value::Object(out_pan.clone());
            let patched = patch_school_sections(base_sections, &pan_val, &overrides);
            out_pan.insert("sections".into(), patched);
        }
    }

    const NOTE_LABELS: [(&str, &str); 5] = [
        ("jishen", "计神"),
        ("wenchang", "文昌重留"),
        ("keJianChen", "客算间辰"),
        ("sanji", "三基起宫"),
        ("youshen", "游神"),
    ];
    let mut notes: Vec<String> = Vec::new();
    for (key, label) in NOTE_LABELS {
        if !axis_is_default(&s, key) {
            notes.push(format!("{label}={}", js_string(s.get(key).unwrap_or(&Value::Null))));
        }
    }
    if !notes.is_empty() {
        let mut note = notes.join("、");
        if geo_suan {
            note.push_str("(主客算:古法几何)");
        }
        out_pan.insert("_schoolNote".to_string(), Value::String(note));
        out_pan.insert("_geoSuan".to_string(), Value::Bool(geo_suan));
    }
    school_result(Value::Object(out_pan), geo_suan)
}
