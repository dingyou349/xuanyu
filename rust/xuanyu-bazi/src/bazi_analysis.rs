//! Port of the original Java GodsHelper/GodRule and BaZi.setupGua layer.
//! Imported source rule and text resources are parsed once; test-oracle outputs
//! are never used to calculate a chart. GanZi constructor metadata comes from
//! bazi_columns, while this layer fills the original interpretation fields.
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;
use std::sync::OnceLock;

use crate::bazi_lunar::{BRANCHES, STEMS};
const NAMES: [&str; 7] = ["year", "month", "day", "time", "tai", "ming", "shen"];
const ZHUS: [&str; 7] = ["年", "月", "日", "时", "胎", "命", "身"];
const TRIGRAMS: &[(&str, &str)] = &[
    ("000", include_str!("../resources/bazi/meihuayi/000.json")),
    ("001", include_str!("../resources/bazi/meihuayi/001.json")),
    ("010", include_str!("../resources/bazi/meihuayi/010.json")),
    ("011", include_str!("../resources/bazi/meihuayi/011.json")),
    ("100", include_str!("../resources/bazi/meihuayi/100.json")),
    ("101", include_str!("../resources/bazi/meihuayi/101.json")),
    ("110", include_str!("../resources/bazi/meihuayi/110.json")),
    ("111", include_str!("../resources/bazi/meihuayi/111.json")),
];
pub const HEXAGRAMS: &[(&str, &str)] = &[
    (
        "000000",
        include_str!("../resources/bazi/gua64/000000.json"),
    ),
    (
        "000001",
        include_str!("../resources/bazi/gua64/000001.json"),
    ),
    (
        "000010",
        include_str!("../resources/bazi/gua64/000010.json"),
    ),
    (
        "000011",
        include_str!("../resources/bazi/gua64/000011.json"),
    ),
    (
        "000100",
        include_str!("../resources/bazi/gua64/000100.json"),
    ),
    (
        "000101",
        include_str!("../resources/bazi/gua64/000101.json"),
    ),
    (
        "000110",
        include_str!("../resources/bazi/gua64/000110.json"),
    ),
    (
        "000111",
        include_str!("../resources/bazi/gua64/000111.json"),
    ),
    (
        "001000",
        include_str!("../resources/bazi/gua64/001000.json"),
    ),
    (
        "001001",
        include_str!("../resources/bazi/gua64/001001.json"),
    ),
    (
        "001010",
        include_str!("../resources/bazi/gua64/001010.json"),
    ),
    (
        "001011",
        include_str!("../resources/bazi/gua64/001011.json"),
    ),
    (
        "001100",
        include_str!("../resources/bazi/gua64/001100.json"),
    ),
    (
        "001101",
        include_str!("../resources/bazi/gua64/001101.json"),
    ),
    (
        "001110",
        include_str!("../resources/bazi/gua64/001110.json"),
    ),
    (
        "001111",
        include_str!("../resources/bazi/gua64/001111.json"),
    ),
    (
        "010000",
        include_str!("../resources/bazi/gua64/010000.json"),
    ),
    (
        "010001",
        include_str!("../resources/bazi/gua64/010001.json"),
    ),
    (
        "010010",
        include_str!("../resources/bazi/gua64/010010.json"),
    ),
    (
        "010011",
        include_str!("../resources/bazi/gua64/010011.json"),
    ),
    (
        "010100",
        include_str!("../resources/bazi/gua64/010100.json"),
    ),
    (
        "010101",
        include_str!("../resources/bazi/gua64/010101.json"),
    ),
    (
        "010110",
        include_str!("../resources/bazi/gua64/010110.json"),
    ),
    (
        "010111",
        include_str!("../resources/bazi/gua64/010111.json"),
    ),
    (
        "011000",
        include_str!("../resources/bazi/gua64/011000.json"),
    ),
    (
        "011001",
        include_str!("../resources/bazi/gua64/011001.json"),
    ),
    (
        "011010",
        include_str!("../resources/bazi/gua64/011010.json"),
    ),
    (
        "011011",
        include_str!("../resources/bazi/gua64/011011.json"),
    ),
    (
        "011100",
        include_str!("../resources/bazi/gua64/011100.json"),
    ),
    (
        "011101",
        include_str!("../resources/bazi/gua64/011101.json"),
    ),
    (
        "011110",
        include_str!("../resources/bazi/gua64/011110.json"),
    ),
    (
        "011111",
        include_str!("../resources/bazi/gua64/011111.json"),
    ),
    (
        "100000",
        include_str!("../resources/bazi/gua64/100000.json"),
    ),
    (
        "100001",
        include_str!("../resources/bazi/gua64/100001.json"),
    ),
    (
        "100010",
        include_str!("../resources/bazi/gua64/100010.json"),
    ),
    (
        "100011",
        include_str!("../resources/bazi/gua64/100011.json"),
    ),
    (
        "100100",
        include_str!("../resources/bazi/gua64/100100.json"),
    ),
    (
        "100101",
        include_str!("../resources/bazi/gua64/100101.json"),
    ),
    (
        "100110",
        include_str!("../resources/bazi/gua64/100110.json"),
    ),
    (
        "100111",
        include_str!("../resources/bazi/gua64/100111.json"),
    ),
    (
        "101000",
        include_str!("../resources/bazi/gua64/101000.json"),
    ),
    (
        "101001",
        include_str!("../resources/bazi/gua64/101001.json"),
    ),
    (
        "101010",
        include_str!("../resources/bazi/gua64/101010.json"),
    ),
    (
        "101011",
        include_str!("../resources/bazi/gua64/101011.json"),
    ),
    (
        "101100",
        include_str!("../resources/bazi/gua64/101100.json"),
    ),
    (
        "101101",
        include_str!("../resources/bazi/gua64/101101.json"),
    ),
    (
        "101110",
        include_str!("../resources/bazi/gua64/101110.json"),
    ),
    (
        "101111",
        include_str!("../resources/bazi/gua64/101111.json"),
    ),
    (
        "110000",
        include_str!("../resources/bazi/gua64/110000.json"),
    ),
    (
        "110001",
        include_str!("../resources/bazi/gua64/110001.json"),
    ),
    (
        "110010",
        include_str!("../resources/bazi/gua64/110010.json"),
    ),
    (
        "110011",
        include_str!("../resources/bazi/gua64/110011.json"),
    ),
    (
        "110100",
        include_str!("../resources/bazi/gua64/110100.json"),
    ),
    (
        "110101",
        include_str!("../resources/bazi/gua64/110101.json"),
    ),
    (
        "110110",
        include_str!("../resources/bazi/gua64/110110.json"),
    ),
    (
        "110111",
        include_str!("../resources/bazi/gua64/110111.json"),
    ),
    (
        "111000",
        include_str!("../resources/bazi/gua64/111000.json"),
    ),
    (
        "111001",
        include_str!("../resources/bazi/gua64/111001.json"),
    ),
    (
        "111010",
        include_str!("../resources/bazi/gua64/111010.json"),
    ),
    (
        "111011",
        include_str!("../resources/bazi/gua64/111011.json"),
    ),
    (
        "111100",
        include_str!("../resources/bazi/gua64/111100.json"),
    ),
    (
        "111101",
        include_str!("../resources/bazi/gua64/111101.json"),
    ),
    (
        "111110",
        include_str!("../resources/bazi/gua64/111110.json"),
    ),
    (
        "111111",
        include_str!("../resources/bazi/gua64/111111.json"),
    ),
];

struct SourceData {
    rules: Vec<Rule>,
    taisui: Value,
    phase: Value,
    relations: Value,
    gong: Value,
    su: Value,
    season: Value,
    tiaohou: Value,
    ganzi_gua: Value,
    ganzi_gua_fangwei: Value,
    trigrams: BTreeMap<String, Value>,
    hexagrams: BTreeMap<String, Value>,
}
struct Rule {
    name: String,
    classification: String,
    key_type: String,
    value_type: String,
    key_columns: Vec<usize>,
    value_columns: Vec<usize>,
    table: BTreeMap<String, Vec<String>>,
}
fn parse_resource(raw: &str, name: &str) -> Result<Value, String> {
    serde_json::from_str(raw)
        .map_err(|e| format!("Invalid embedded Bazi source resource {name}: {e}"))
}
fn field<'a>(value: &'a Value, name: &str) -> Result<&'a Value, String> {
    value
        .get(name)
        .ok_or_else(|| format!("Missing Bazi source field {name}"))
}
fn text<'a>(value: &'a Value, name: &str) -> Result<&'a str, String> {
    field(value, name)?
        .as_str()
        .ok_or_else(|| format!("Invalid Bazi source field {name}"))
}
fn string_array(value: &Value, name: &str) -> Result<Vec<String>, String> {
    value
        .as_array()
        .ok_or_else(|| format!("Invalid Bazi source array {name}"))?
        .iter()
        .map(|v| {
            v.as_str()
                .map(str::to_owned)
                .ok_or_else(|| format!("Invalid string in {name}"))
        })
        .collect()
}
fn zhu_index(raw: &str) -> Result<usize, String> {
    ZHUS.iter()
        .position(|x| *x == raw)
        .ok_or_else(|| format!("Invalid godKeyPos pillar {raw}"))
}
impl Rule {
    fn parse(value: &Value) -> Result<Self, String> {
        let mut table = BTreeMap::new();
        for (key, values) in field(value, "rule")?
            .as_object()
            .ok_or("Invalid god rule table")?
        {
            table.insert(key.clone(), string_array(values, key)?);
        }
        let columns = |name| {
            string_array(field(value, name)?, name)?
                .iter()
                .map(|z| zhu_index(z))
                .collect::<Result<Vec<_>, String>>()
        };
        Ok(Self {
            name: text(value, "name")?.into(),
            classification: text(value, "jixiong")?.into(),
            key_type: text(value, "keyType")?.into(),
            value_type: text(value, "valueType")?.into(),
            key_columns: columns("keyZhu")?,
            value_columns: columns("valueZhu")?,
            table,
        })
    }
    fn set_name(&self) -> &'static str {
        match self.classification.as_str() {
            "吉" => "goodGods",
            "凶" => "badGods",
            _ => "neutralGods",
        }
    }
}
fn load_gua(entries: &[(&str, &str)], hex: bool) -> Result<BTreeMap<String, Value>, String> {
    let mut map = BTreeMap::new();
    for (binary, raw) in entries {
        let value = parse_resource(raw, binary)?;
        for field_name in if hex {
            &["name", "abrname", "guaname"][..]
        } else {
            &["name", "abrname"][..]
        } {
            // Some unchanged hexagram resources omit guaname; Java stores
            // their absent alias under a null map key, never queried here.
            if let Some(alias) = value.get(*field_name).and_then(Value::as_str) {
                map.insert(alias.into(), value.clone());
            }
        }
        map.insert((*binary).into(), value);
    }
    Ok(map)
}
fn source() -> Result<&'static SourceData, String> {
    static CACHE: OnceLock<Result<SourceData, String>> = OnceLock::new();
    CACHE
        .get_or_init(|| {
            let rules = parse_resource(include_str!("../resources/bazi/gods.json"), "gods")?;
            let rules = rules
                .as_array()
                .ok_or("Invalid gods array")?
                .iter()
                .map(Rule::parse)
                .collect::<Result<Vec<_>, _>>()?;
            Ok(SourceData {
                rules,
                taisui: parse_resource(include_str!("../resources/bazi/taisui.json"), "taisui")?,
                phase: parse_resource(
                    include_str!("../resources/bazi/wuxingphase.json"),
                    "wuxingphase",
                )?,
                relations: parse_resource(
                    include_str!("../resources/bazi/ganzirelative.json"),
                    "ganzirelative",
                )?,
                gong: parse_resource(include_str!("../resources/bazi/gong12.json"), "gong12")?,
                su: parse_resource(include_str!("../resources/bazi/gong12Su.json"), "gong12Su")?,
                season: parse_resource(include_str!("../resources/bazi/season.json"), "season")?,
                tiaohou: parse_resource(include_str!("../resources/bazi/tiaohou.json"), "tiaohou")?,
                ganzi_gua: parse_resource(include_str!("../resources/bazi/gua.json"), "gua")?
                    ["干支"]
                    .clone(),
                ganzi_gua_fangwei: parse_resource(include_str!("../resources/bazi/gua.json"), "gua")?
                    ["干支方位"]
                    .clone(),
                trigrams: load_gua(TRIGRAMS, false)?,
                hexagrams: load_gua(HEXAGRAMS, true)?,
            })
        })
        .as_ref()
        .map_err(Clone::clone)
}

#[derive(Clone)]
struct Pillar {
    stem: String,
    branch: String,
    ganzi: String,
    stem_index: usize,
    branch_index: usize,
    cycle: usize,
    element: String,
}
impl Pillar {
    fn parse(column: &Value) -> Result<Self, String> {
        let stem = text(field(column, "stem")?, "cell")?;
        let branch = text(field(column, "branch")?, "cell")?;
        let stem_index = STEMS
            .iter()
            .position(|s| *s == stem)
            .ok_or("Invalid Bazi stem")?;
        let branch_index = BRANCHES
            .iter()
            .position(|s| *s == branch)
            .ok_or("Invalid Bazi branch")?;
        let ganzi = text(column, "ganzi")?;
        if ganzi != format!("{stem}{branch}") {
            return Err("Invalid Bazi ganzi does not match stem and branch".into());
        }
        let cycle = (0..60)
            .find(|n| n % 10 == stem_index && n % 12 == branch_index)
            .ok_or("Invalid sexagenary Bazi pillar")?;
        let element = match text(column, "nayingElement")? {
            "Earth" | "土" => "土",
            "Metal" | "金" => "金",
            "Water" | "水" => "水",
            "Wood" | "木" => "木",
            "Fire" | "火" => "火",
            _ => return Err("Invalid Bazi nayingElement".into()),
        };
        for part in [column, &column["stem"], &column["branch"]] {
            for field_name in ["goodGods", "badGods", "neutralGods"] {
                string_array(field(part, field_name)?, field_name)?;
            }
        }
        string_array(field(&column["branch"], "taisuiGods")?, "taisuiGods")?;
        Ok(Self {
            stem: stem.into(),
            branch: branch.into(),
            ganzi: ganzi.into(),
            stem_index,
            branch_index,
            cycle,
            element: element.into(),
        })
    }
}
fn parse_columns(columns: &Value) -> Result<Vec<Pillar>, String> {
    NAMES
        .iter()
        .map(|name| Pillar::parse(field(columns, name)?).map_err(|e| format!("{name}: {e}")))
        .collect()
}
fn add_god(value: &mut Value, set_name: &str, name: &str) -> Result<(), String> {
    let gods = value
        .get_mut(set_name)
        .and_then(Value::as_array_mut)
        .ok_or_else(|| format!("Missing Bazi {set_name} set"))?;
    let name = json!(name);
    if !gods.contains(&name) {
        gods.push(name);
        gods.sort_by(|a, b| a.as_str().cmp(&b.as_str()));
    }
    Ok(())
}
fn add_taisui(
    column: &mut Value,
    data: &SourceData,
    year: usize,
    branch: usize,
) -> Result<(), String> {
    for key in ["gods1", "gods2", "gods3"] {
        let god = data.taisui[key][(branch + 12 - year) % 12]
            .as_str()
            .ok_or("Invalid embedded taisui resource")?;
        if !god.is_empty() {
            add_god(&mut column["branch"], "taisuiGods", god)?;
        }
    }
    Ok(())
}
fn phase_name(params: &Value) -> Result<&'static str, String> {
    let n = match params.get("phaseType").filter(|v| !v.is_null()) {
        None => 0,
        Some(v) => v
            .as_i64()
            .or_else(|| v.as_str().and_then(|s| s.parse().ok()))
            .ok_or("Invalid phaseType: expected an integer")?,
    };
    Ok(match n {
        1 => "suitutong",
        2 => "yingyang",
        _ => "huotutong",
    })
}
fn god_keys(params: &Value, natal: bool) -> Result<Vec<usize>, String> {
    let raw = match params.get("godKeyPos").filter(|v| !v.is_null()) {
        None => "年日".into(),
        Some(Value::String(s)) => s.clone(),
        Some(Value::Number(n)) => n.to_string(),
        _ => return Err("Invalid godKeyPos: expected pillar label".into()),
    };
    if raw == "年日" {
        return Ok(vec![0, 2]);
    }
    if let Ok(idx) = zhu_index(&raw) {
        return Ok(vec![idx]);
    }
    // Only natal GodsHelper interprets numeric labels. Source isNumeric permits
    // decimal text, then BigDecimal.intValue truncates it before table lookup.
    if natal {
        let trimmed = raw.trim_matches(|ch: char| ch <= '\u{20}');
        let unsigned = trimmed.strip_prefix(['+', '-']).unwrap_or(trimmed);
        let digit = |ch: char| -> Option<u32> {
            // Java's UTF-16 char overload accepts decimal digits in BMP blocks.
            const ZEROS: &[u32] = &[0x30,0x660,0x6f0,0x7c0,0x966,0x9e6,0xa66,0xae6,0xb66,0xbe6,
                0xc66,0xce6,0xd66,0xde6,0xe50,0xed0,0xf20,0x1040,0x1090,0x17e0,0x1810,0x1946,
                0x19d0,0x1a80,0x1a90,0x1b50,0x1bb0,0x1c40,0x1c50,0xa620,0xa8d0,0xa900,
                0xa9d0,0xa9f0,0xaa50,0xabf0,0xff10];
            let cp = ch as u32;
            ZEROS.iter().find(|zero| cp >= **zero && cp < **zero+10).map(|zero| cp-*zero)
        };
        let characters: Vec<_> = trimmed.chars().collect();
        let mut point = false;
        let numeric = raw.encode_utf16().count() <= 20 && characters.iter().enumerate().all(|(i,ch)| {
            match *ch {
                '.' => { let valid = !point && i != 0 && i+1 != characters.len(); point = true; valid },
                '+' | '-' => i == 0 && characters.len() > 1,
                ch => digit(ch).is_some(),
            }
        });
        if numeric {
            // ConvertUtility BigDecimal does not accept surrounding whitespace;
            // it returns its default zero in that case.
            // Java BigDecimal.intValue truncates fractions and keeps the low
            // 32 bits. Parse decimal digits directly to avoid f64 rounding.
            let mut n = if raw == trimmed {
                unsigned.split('.').next().unwrap_or("").chars()
                    .fold(0u32, |n, ch| n.wrapping_mul(10).wrapping_add(digit(ch).unwrap()))
            } else {
                0
            };
            if trimmed.starts_with('-') {
                n = n.wrapping_neg();
            }
            let n = n as i32;
            return match n {
                0 => Ok(vec![0]),
                1 => Ok(vec![2]),
                n if n >= 3 => Ok(vec![0]),
                _ => Err(format!(
                    "Invalid godKeyPos {raw}: source numeric pillar is undefined"
                )),
            };
        }
    }
    Err(format!("Invalid godKeyPos {raw}"))
}
fn rule_target(
    column: &mut Value,
    pillar: &Pillar,
    rule: &Rule,
    value: &str,
) -> Result<(), String> {
    if (rule.value_type == "干" || rule.value_type == "干支") && value == pillar.stem {
        add_god(&mut column["stem"], rule.set_name(), &rule.name)?;
    } else if (rule.value_type == "支" || rule.value_type == "干支") && value == pillar.branch {
        add_god(&mut column["branch"], rule.set_name(), &rule.name)?;
    }
    Ok(())
}
fn generic_keys<'a>(rule: &Rule, pillar: &'a Pillar) -> Vec<(&'a str, bool)> {
    match rule.key_type.as_str() {
        "干" => vec![(&pillar.stem, true)],
        "支" => vec![(&pillar.branch, false)],
        "干支" if rule.table.contains_key(&pillar.stem) => {
            vec![(&pillar.stem, true), (&pillar.branch, false)]
        }
        "干支" => vec![(&pillar.branch, false)],
        _ => vec![],
    }
}
fn apply_natal_rule(
    out: &mut Value,
    pillars: &[Pillar],
    data: &SourceData,
    phase: &str,
    caller: usize,
    rule: &Rule,
) -> Result<(), String> {
    if rule.key_type == "甲子" || rule.key_type == "日柱" {
        for (i, key) in ["年柱", "月柱", "日柱", "时柱"].iter().enumerate() {
            if rule.key_type == "日柱" && i != 2 {
                continue;
            }
            if rule
                .table
                .get(*key)
                .is_some_and(|values| values.contains(&pillars[i].ganzi))
            {
                add_god(&mut out[NAMES[i]], rule.set_name(), &rule.name)?;
            }
        }
        return Ok(());
    }
    let keys = if rule.key_columns.is_empty() {
        vec![caller]
    } else {
        rule.key_columns.clone()
    };
    if rule.key_type == "纳音" {
        // This subclass only iterates explicitly configured keyZhu and ignores
        // caller/valueZhu, exactly as the original implementation.
        for key in &rule.key_columns {
            if let Some(phases) = rule.table.get(&pillars[*key].element) {
                for p in phases {
                    let name = format!("{}_{}", pillars[*key].element, p);
                    let branch = data.phase[phase]["wxphase"][&name]
                        .as_str()
                        .ok_or("Missing source NaYin phase branch")?;
                    for (i, pillar) in pillars.iter().enumerate() {
                        if i != *key && pillar.branch == branch {
                            add_god(&mut out[NAMES[i]]["branch"], rule.set_name(), &rule.name)?;
                        }
                    }
                }
            }
        }
        return Ok(());
    }
    for key in keys {
        if rule.value_type == "长生" {
            if rule.key_type != "干" {
                continue;
            }
            if let Some(phases) = rule.table.get(&pillars[key].stem) {
                for p in phases {
                    let name = format!("{}_{}", pillars[key].stem, p);
                    let branch = data.phase[phase]["ganphase"][&name]
                        .as_str()
                        .ok_or("Missing source stem phase branch")?;
                    let targets: Vec<_> = if rule.value_columns.is_empty() {
                        (0..7).filter(|i| *i != key).collect()
                    } else {
                        rule.value_columns.clone()
                    };
                    if targets.iter().any(|i| pillars[*i].branch == branch) {
                        add_god(&mut out[NAMES[key]], rule.set_name(), &rule.name)?;
                    }
                }
            }
            continue;
        }
        for (key_cell, stem_key) in generic_keys(rule, &pillars[key]) {
            if let Some(values) = rule.table.get(key_cell) {
                let targets: Vec<_> = if rule.value_columns.is_empty() {
                    (0..7).collect()
                } else {
                    rule.value_columns.clone()
                };
                for i in targets {
                    if rule.value_columns.is_empty()
                        && i == key
                        && ((stem_key && rule.value_type == "干")
                            || (!stem_key && rule.value_type == "支"))
                    {
                        continue;
                    }
                    for value in values {
                        rule_target(&mut out[NAMES[i]], &pillars[i], rule, value)?;
                    }
                }
            }
        }
    }
    Ok(())
}
fn guolao(pillars: &[Pillar], data: &SourceData) -> Result<Value, String> {
    let mut branches = Map::new();
    let year = &pillars[0];
    for (i, branch) in BRANCHES.iter().enumerate() {
        let mut gods = json!({"zi": branch, "goodGods": [], "badGods": [], "neutralGods": [], "taisuiGods": ["", "", ""]});
        for (j, key) in ["gods1", "gods2", "gods3"].iter().enumerate() {
            gods["taisuiGods"][j] = data.taisui[*key][(i + 12 - year.branch_index) % 12].clone();
        }
        branches.insert((*branch).into(), gods);
    }
    let mut result = json!({"ziGods": branches});
    for rule in &data.rules {
        if rule.value_type != "支" || rule.name.contains("子平文昌") {
            continue;
        }
        let key = match rule.key_type.as_str() {
            "干" => &year.stem,
            "支" => &year.branch,
            _ => continue,
        };
        if let Some(values) = rule.table.get(key) {
            if values.len() == 1 {
                let name = match rule.name.as_str() {
                    "果老文昌" => "文昌",
                    "干墓(水土同)" => "干墓",
                    "长生(水土同)" => "长生",
                    _ => &rule.name,
                };
                add_god(&mut result["ziGods"][&values[0]], rule.set_name(), name)?;
            }
        }
    }
    let kong = if year.cycle < 10 {
        Some(if year.cycle % 2 == 0 { "戌" } else { "亥" })
    } else if year.cycle <= 18 && year.cycle % 2 == 0 {
        Some("申")
    } else {
        None
    };
    if let Some(branch) = kong {
        add_god(&mut result["ziGods"][branch], "badGods", "空亡")?;
    }
    let sui = BRANCHES[(year.stem_index + year.branch_index) % 12];
    add_god(&mut result["ziGods"][sui], "neutralGods", "岁殿")?;
    let dou = BRANCHES[(pillars[1].branch_index + pillars[3].branch_index + 2) % 12];
    add_god(&mut result["ziGods"][dou], "goodGods", "斗杓")?;
    Ok(result)
}
fn gua<'a>(map: &'a BTreeMap<String, Value>, name: &str) -> Result<&'a Value, String> {
    map.get(name)
        .ok_or_else(|| format!("Missing embedded source gua {name}"))
}
fn yao(value: &Value, i: usize) -> Result<i64, String> {
    value["yao"][i]
        .as_i64()
        .ok_or_else(|| format!("Invalid embedded gua yao {i}"))
}
fn setup_gua(
    out: &mut Value,
    pillars: &[Pillar],
    data: &SourceData,
    gua_scheme: &str,
) -> Result<(), String> {
    let fangwei = gua_scheme == "fangwei";
    let month_branch = &pillars[1].branch;
    for (i, pillar) in pillars.iter().enumerate() {
        // v3.17.0: 缺省天干按纳甲(gua.json「干支」)；guaScheme="fangwei" 时天干按方位(gua.json「干支方位」)，
        // 戊己按月令寄四维（胎元 i == 4 看胎元自身地支）；地支两法同表。
        let up_name = if fangwei {
            let key = if pillar.stem == "戊" || pillar.stem == "己" {
                let season_branch = if i == 4 { &pillar.branch } else { month_branch };
                format!("{}{}", pillar.stem, season_branch)
            } else {
                pillar.stem.clone()
            };
            data.ganzi_gua_fangwei[&key]
                .as_str()
                .ok_or("Missing source fangwei stem gua")?
        } else {
            data.ganzi_gua[&pillar.stem]
                .as_str()
                .ok_or("Missing source stem gua")?
        };
        let down_name = data.ganzi_gua[&pillar.branch]
            .as_str()
            .ok_or("Missing source branch gua")?;
        let up = gua(&data.trigrams, up_name)?;
        let down = gua(&data.trigrams, down_name)?;
        let combined = format!("{}{}", text(up, "name")?, text(down, "name")?);
        let full = gua(&data.hexagrams, &combined)?;
        let opposite = (0..6)
            .map(|n| yao(full, n).map(|n| if n == 0 { "1" } else { "0" }))
            .collect::<Result<String, String>>()?;
        let hu_up = format!("{}{}{}", yao(down, 2)?, yao(up, 0)?, yao(up, 1)?);
        let hu_down = format!("{}{}{}", yao(down, 1)?, yao(down, 2)?, yao(up, 0)?);
        let column = &mut out[NAMES[i]];
        column["stem"]["gua"] = up.clone();
        column["branch"]["gua"] = down.clone();
        column["gua64"] = full.clone();
        column["tongGua"] = gua(&data.hexagrams, &opposite)?.clone();
        column["huGuaUp"] = gua(&data.trigrams, &hu_up)?.clone();
        column["huGuaDown"] = gua(&data.trigrams, &hu_down)?.clone();
        column["huGua"] = gua(&data.hexagrams, &(hu_down + &hu_up))?.clone();
    }
    Ok(())
}
fn conflicts(table: &Value, key: &str, value: &str) -> bool {
    table[key].as_array().is_some_and(|array| {
        array
            .iter()
            .take(array.len().saturating_sub(1))
            .any(|v| v.as_str() == Some(value))
    })
}

/// Add original natal gods, GuoLao twelve-branch gods and all gua fields.
/// The source natal GanZi.starCharger remains its null constructor value.
pub fn enrich_four_columns(columns: &Value, params: &Value) -> Result<Value, String> {
    let data = source()?;
    let pillars = parse_columns(columns)?;
    let phase = phase_name(params)?;
    let keys = god_keys(params, true)?;
    let mut out = columns.clone();
    if pillars[0].stem == "己" && !pillars[..4].iter().all(|p| p.stem == "己") {
        add_god(&mut out["year"], "badGods", "缺奇")?;
    }
    for i in 0..3 {
        for j in i + 1..4 {
            if conflicts(
                &data.relations["ganchong"],
                &pillars[i].stem,
                &pillars[j].stem,
            ) {
                let name = if conflicts(
                    &data.relations["zichong"],
                    &pillars[i].branch,
                    &pillars[j].branch,
                ) {
                    Some("反吟")
                } else if pillars[i].branch == pillars[j].branch {
                    Some("伏吟")
                } else {
                    None
                };
                if let Some(name) = name {
                    add_god(&mut out[NAMES[i]], "badGods", name)?;
                    add_god(&mut out[NAMES[j]], "badGods", name)?;
                }
            }
        }
    }
    let sui = (pillars[0].stem_index + pillars[0].branch_index) % 12;
    let dou = (pillars[1].branch_index + pillars[3].branch_index + 2) % 12;
    for i in 0..7 {
        if (1..4).contains(&i) {
            if pillars[i].branch_index == sui {
                add_god(&mut out[NAMES[i]]["branch"], "neutralGods", "岁殿")?;
            }
            if pillars[i].branch_index == dou {
                add_god(&mut out[NAMES[i]]["branch"], "goodGods", "斗杓")?;
            }
        }
        add_taisui(
            &mut out[NAMES[i]],
            data,
            pillars[0].branch_index,
            pillars[i].branch_index,
        )?;
    }
    for rule in &data.rules {
        for key in &keys {
            apply_natal_rule(&mut out, &pillars, data, phase, *key, rule)?;
        }
    }
    out["guolaoGods"] = guolao(&pillars, data)?;
    let gua_scheme = params
        .get("guaScheme")
        .and_then(Value::as_str)
        .filter(|s| *s == "fangwei")
        .unwrap_or("najia");
    setup_gua(&mut out, &pillars, data, gua_scheme)?;
    Ok(out)
}

/// Original FourColumns.setupGong12, SeasonHelper and TiaoHouHelper results.
pub fn compute_column_auxiliary(columns: &Value) -> Result<Value, String> {
    let data = source()?;
    let pillars = parse_columns(columns)?;
    let anchor = data.su["ganTongZi"][&pillars[2].stem]
        .as_str()
        .ok_or("Missing source day-stem ganTongZi")?;
    let anchor = BRANCHES
        .iter()
        .position(|b| *b == anchor)
        .ok_or("Invalid source ganTongZi branch")?;
    let mut gong = Map::new();
    for (i, pillar) in pillars.iter().enumerate() {
        let stem_branch = data.su["ganTongZi"][&pillar.stem]
            .as_str()
            .ok_or("Missing source ganTongZi")?;
        let stem_branch = BRANCHES
            .iter()
            .position(|b| *b == stem_branch)
            .ok_or("Invalid source stem branch")?;
        gong.insert(ZHUS[i].into(), json!({"干": data.su["stars"][(stem_branch + 12 - anchor) % 12], "支": data.su["stars"][(pillar.branch_index + 12 - anchor) % 12]}));
    }
    let mut season = Map::new();
    for element in ["土", "金", "水", "木", "火"] {
        let key = format!("{element}_{}", pillars[1].branch);
        season.insert(element.into(), field(&data.season, &key)?.clone());
    }
    Ok(
        json!({"gong12God": gong, "season": season, "tiaohou": data.tiaohou[&pillars[2].stem][&pillars[1].branch]}),
    )
}
/// Original Gong12Helper.getYearCharger (palace order starts at 寅).
pub fn star_charger(year_branch: &str, ming_branch: &str) -> Result<Value, String> {
    let data = source()?;
    let gods = data.gong["gods"]
        .as_array()
        .ok_or("Invalid source gong12 gods")?;
    let y = gods
        .iter()
        .position(|g| g["zhi"].as_str() == Some(year_branch))
        .ok_or("Invalid starCharger year branch")?;
    let m = gods
        .iter()
        .position(|g| g["zhi"].as_str() == Some(ming_branch))
        .ok_or("Invalid starCharger ming branch")?;
    Ok(data.gong["stars"][(m + 12 - y) % 12].clone())
}
/// Original directional GodsHelper.findGods; keyZhu restrictions are ignored,
/// but rules with a nonempty valueZhu or subclass rules add no directional god.
pub fn enrich_direction_column(
    column: &Value,
    columns: &Value,
    params: &Value,
    charger: bool,
) -> Result<Value, String> {
    let data = source()?;
    let pillars = parse_columns(columns)?;
    let target = Pillar::parse(column)?;
    let keys = god_keys(params, false)?;
    let mut out = column.clone();
    for key in keys {
        for rule in &data.rules {
            if !rule.value_columns.is_empty() || rule.value_type == "长生" {
                continue;
            }
            for (key_cell, _) in generic_keys(rule, &pillars[key]) {
                if let Some(values) = rule.table.get(key_cell) {
                    for value in values {
                        rule_target(&mut out, &target, rule, value)?;
                    }
                }
            }
        }
        add_taisui(&mut out, data, pillars[0].branch_index, target.branch_index)?;
    }
    if charger {
        out["starCharger"] = star_charger(&target.branch, text(field(columns, "ming12")?, "zhi")?)?;
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bazi_columns;

    fn oracle() -> Value {
        serde_json::from_str(include_str!("../test-data/bazi-analysis-oracle.json")).unwrap()
    }

    fn expand(value: &Value, objects: &Value) -> Value {
        if let Some(id) = value.get("$object").and_then(Value::as_str) {
            return objects[id].clone();
        }
        match value {
            Value::Object(map) => Value::Object(
                map.iter()
                    .map(|(k, v)| (k.clone(), expand(v, objects)))
                    .collect(),
            ),
            Value::Array(array) => Value::Array(array.iter().map(|v| expand(v, objects)).collect()),
            _ => value.clone(),
        }
    }

    fn compare(actual: &Value, expected: &Value, path: &str, id: &str) {
        match (actual, expected) {
            (Value::Object(got), Value::Object(want)) => {
                assert_eq!(got.len(), want.len(), "{id} {path} object field count");
                for (name, value) in want {
                    compare(
                        got.get(name)
                            .unwrap_or_else(|| panic!("{id} {path}/{name} missing")),
                        value,
                        &format!("{path}/{name}"),
                        id,
                    );
                }
            }
            (Value::Array(got), Value::Array(want)) => {
                assert_eq!(got.len(), want.len(), "{id} {path} array length");
                let mut got_sorted;
                let mut want_sorted;
                let (got_slice, want_slice) = if got.first().and_then(|v| v.get("zhu")).is_some() {
                    got_sorted = got.clone();
                    want_sorted = want.clone();
                    got_sorted.sort_by_key(|v| (v.get("cell").and_then(Value::as_str).unwrap_or("").to_string(), v.get("zhu").and_then(Value::as_str).unwrap_or("").to_string()));
                    want_sorted.sort_by_key(|v| (v.get("cell").and_then(Value::as_str).unwrap_or("").to_string(), v.get("zhu").and_then(Value::as_str).unwrap_or("").to_string()));
                    (got_sorted.as_slice(), want_sorted.as_slice())
                } else {
                    (got.as_slice(), want.as_slice())
                };
                for (i, (got, want)) in got_slice.iter().zip(want_slice.iter()).enumerate() {
                    compare(got, want, &format!("{path}/{i}"), id);
                }
            }
            _ => assert_eq!(actual, expected, "{id} {path}"),
        }
    }

    fn verify(op: &str) {
        let data = oracle();
        let mut count = 0;
        for case in data["cases"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|c| c["op"] == op)
        {
            count += 1;
            let params = &case["params"];
            let actual = match op {
                "ganzi" => {
                    json!({"column": bazi_columns::compute_ganzi(case["ganzi"].as_str().unwrap(), case["master"].as_str().unwrap(), params).unwrap()})
                }
                "charger" => {
                    json!({"starCharger": star_charger(case["yearBranch"].as_str().unwrap(), case["mingBranch"].as_str().unwrap()).unwrap()})
                }
                "direction" => {
                    let columns =
                        bazi_columns::compute_four_columns(&case["calendar"], params).unwrap();
                    let column = bazi_columns::compute_ganzi(
                        case["ganzi"].as_str().unwrap(),
                        columns["day"]["stem"]["cell"].as_str().unwrap(),
                        params,
                    )
                    .unwrap();
                    json!({"column": enrich_direction_column(&column, &columns, params, case["charger"].as_bool().unwrap()).unwrap()})
                }
                _ => {
                    let columns =
                        bazi_columns::compute_four_columns(&case["calendar"], params).unwrap();
                    let mut actual = compute_column_auxiliary(&columns).unwrap();
                    actual["fourColumns"] = enrich_four_columns(&columns, params).unwrap();
                    actual
                }
            };
            compare(
                &actual,
                &expand(&case["expected"], &data["objects"]),
                "",
                case["id"].as_str().unwrap(),
            );
        }
        assert!(
            count >= if op == "charger" { 144 } else { 1000 },
            "op={op} count={count}"
        );
    }

    #[test]
    fn ganzi_constructor_matches_source_for_1800_cycle_master_phase_cases() {
        verify("ganzi");
    }
    #[test]
    fn natal_auxiliary_matches_all_source_god_gua_and_gong12_fields() {
        verify("aux");
    }
    #[test]
    fn star_charger_matches_all_144_source_palace_pairs() {
        verify("charger");
    }
    #[test]
    fn directional_gods_match_source_year_day_phase_and_charger_options() {
        verify("direction");
    }

    fn sample_columns() -> Value {
        bazi_columns::compute_four_columns(&json!({"year":{"ganzi":"己巳"},"month":{"ganzi":"壬申"},"day":{"ganzi":"甲子"},"hour":{"ganzi":"庚午"}}), &json!({})).unwrap()
    }

    #[test]
    fn analysis_rejects_invalid_selectors_pillars_and_phase_inputs() {
        let columns = sample_columns();
        for key in [
            json!("unknown"),
            json!(2),
            json!(-1),
            json!(true),
            json!("2147483648"),
        ] {
            let result = enrich_four_columns(&columns, &json!({"godKeyPos":key}));
            assert!(result.is_err(), "expected invalid godKeyPos {key}");
            let error = result.err().unwrap();
            assert!(error.contains("godKeyPos"), "{error}");
        }
        for phase in [json!(1.5), json!("bad"), json!([])] {
            let error = enrich_four_columns(&columns, &json!({"phaseType":phase})).unwrap_err();
            assert!(error.contains("phaseType"), "{error}");
        }
        for name in NAMES {
            let mut invalid = columns.clone();
            invalid.as_object_mut().unwrap().remove(name);
            assert!(enrich_four_columns(&invalid, &json!({})).is_err());
            assert!(compute_column_auxiliary(&invalid).is_err());
        }
        let direction = bazi_columns::compute_ganzi("乙丑", "甲", &json!({})).unwrap();
        for key in ["0", "1", "2", "unknown"] {
            let error =
                enrich_direction_column(&direction, &columns, &json!({"godKeyPos":key}), false)
                    .unwrap_err();
            assert!(error.contains("godKeyPos"));
        }
        assert!(star_charger("not-a-branch", "子").is_err());
        assert!(star_charger("子", "not-a-branch").is_err());
    }
}
