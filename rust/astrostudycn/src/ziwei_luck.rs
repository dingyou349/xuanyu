//! Java `/ziwei/luck`: `ZiWeiLuck.build` and its six target layers.
//!
//! Natal star positions and lunar dates use the existing Java-compatible
//! ZiWei and BaZi engines. The JSON tables are reference resources (see
//! `data/PROVENANCE-ziwei.md`).

use crate::shared_bazi::java_nongli;
use crate::ziwei_chart::{branch_index, chart_core, is_clockwise};
use crate::ziwei_stars::{place_stars, small_direction};
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::sync::OnceLock;

const STEMS: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const BRANCHES: [&str; 12] = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const HUA: [&str; 4] = ["禄", "权", "科", "忌"];

macro_rules! table {
    ($name:ident, $path:literal) => {
        fn $name() -> &'static Value {
            static VALUE: OnceLock<Value> = OnceLock::new();
            VALUE.get_or_init(|| serde_json::from_str(include_str!($path)).expect($path))
        }
    };
}
table!(sihua_table, "../data/ziweisihua.json");
table!(year_gan_table, "../data/ziweiyeargan.json");
table!(year_zi_table, "../data/ziweiyearzi.json");
table!(chang_qu_table, "../data/ziweiliuchangqu.json");

// ConvertUtility.getValueAsInt accepts booleans, numbers and numeric strings;
// its caller supplies a default when conversion fails.
fn integer(value: Option<&Value>, default: i32) -> i32 {
    let number = match value {
        Some(Value::Bool(v)) => Some(if *v { 1.0 } else { 0.0 }),
        Some(Value::Number(v)) => v.as_f64(),
        Some(Value::String(v)) => v.trim().parse::<f64>().ok(),
        _ => None,
    };
    match number {
        Some(n) if n.is_finite() && n >= i32::MIN as f64 && n <= i32::MAX as f64 => n.trunc() as i32,
        _ => default,
    }
}

fn male(value: Option<&Value>) -> Result<bool, String> {
    Ok(crate::bazi_birth::java_bool(value, true))
}

fn normalized_args(args: &Value) -> Result<Value, String> {
    let mut params = args.as_object().cloned().ok_or("ziwei luck: expected request object")?;
    if let Some(options) = params.remove("options") {
        let options = options.as_object().ok_or("ziwei luck: invalid options")?;
        for (key, value) in options { params.insert(key.clone(), value.clone()); }
    }
    for (key, alias) in [("lat", "latitude"), ("lon", "longitude")] {
        if !params.contains_key(key) {
            if let Some(value) = params.get(alias).cloned() { params.insert(key.into(), value); }
        }
    }
    let gender = male(params.get("gender"))?;
    params.insert("gender".into(), json!(gender));
    let time_alg = i32::from(integer(params.get("timeAlg"), 0) == 1);
    params.insert("timeAlg".into(), json!(time_alg));
    for key in ["after23NewDay", "lateZiHourUseNextDay"] {
        let enabled = integer(params.get(key), 1) == 1;
        params.insert(key.into(), json!(enabled));
    }
    // ZiWeiController constructs the chart with adjustJieqi=false and maps
    // every non-direct time algorithm to true solar time.
    params.insert("adjustJieqi".into(), json!(false));
    params.insert("southMonth".into(), json!("none"));
    if let Some(table) = params.get("sihua") {
        let rows = table.as_object().ok_or("ziwei luck: invalid sihua table")?;
        if rows.iter().any(|(stem, row)| {
            !STEMS.contains(&stem.as_str()) || row.as_array().map_or(true, |stars| {
                stars.len() != 4 || stars.iter().any(|star| {
                    star.as_str().map_or(true, |s| s.trim().is_empty() || s.chars().count() > 32 || s.chars().any(char::is_control))
                })
            })
        }) {
            return Err("ziwei luck: invalid sihua table".into());
        }
    }
    Ok(Value::Object(params))
}

/// `NongliHelper.getNongLi` calculates its lunar date from the selected
/// clock/true-solar basis. `java_nongli` consumes `solarTime`, so pass it the
/// already selected basis explicitly, including for direct clock time.
fn nongli(params: &Value) -> Result<Value, String> {
    let mut calendar = horosa_bazi::bazi_calendar::compute_calendar(params)?;
    let basis = calendar.get("basisTime").cloned().ok_or("ziwei luck: missing calendar basis")?;
    calendar["solarTime"] = basis;
    java_nongli(params, &json!({ "calendar": calendar }))
}

struct Chart {
    house_ganzi: Vec<String>,
    house_direction: Vec<Value>,
    stars: HashMap<String, usize>,
    zidou: usize,
    year_zi: String,
    gender_male: bool,
}

impl Chart {
    fn from_args(args: &Value) -> Result<Self, String> {
        let birth = nongli(args)?;
        let gender_male = male(args.get("gender"))?;
        let core = chart_core(args, &birth, gender_male)?;
        let string = |key: &str| -> Result<&str, String> {
            core.get(key).and_then(Value::as_str).ok_or_else(|| format!("ziwei luck: missing {key}"))
        };
        let number = |key: &str| -> Result<i64, String> {
            core.get(key).and_then(Value::as_i64).ok_or_else(|| format!("ziwei luck: missing {key}"))
        };
        let house_ganzi: Vec<String> = core["houseGanzi"].as_array().ok_or("ziwei luck: missing houses")?
            .iter().map(|v| v.as_str().unwrap_or_default().to_owned()).collect();
        let house_direction = core["houseDirection"].as_array().cloned().ok_or("ziwei luck: missing directions")?;
        if house_ganzi.len() != 12 || house_direction.len() != 12 {
            return Err("ziwei luck: invalid natal houses".into());
        }
        let year_gan = string("yearGan")?;
        let year_zi = string("yearZi")?;
        let time_zi = string("timeZi")?;
        let life = number("lifeHouseIndex")? as usize;
        let body = number("bodyHouseIndex")? as usize;
        let placement = place_stars(&birth, year_gan, year_zi, time_zi, life, body,
            number("ziweiIndex")?, number("wuxingJu")?,
            is_clockwise(gender_male, string("yearPolar")? == "Positive"), &house_ganzi, gender_male);
        let zidou = branch_index(string("zidou")?).ok_or("ziwei luck: invalid 子斗")?;
        Ok(Self { house_ganzi, house_direction, stars: placement.index, zidou,
            year_zi: year_zi.to_owned(), gender_male })
    }

    fn layer(&self, ganzi: &str, ming: usize) -> Result<Map<String, Value>, String> {
        let gan = ganzi.chars().next().ok_or("ziwei luck: missing stem")?.to_string();
        // The reference uses the global GanSihuaStars here, even when the
        // request supplies a per-chart table. Natal placement is unaffected.
        let stars = sihua_table()["gan"].get(&gan).and_then(Value::as_array)
            .ok_or("ziwei luck: invalid four transformations")?;
        let sihua: Vec<Value> = stars.iter().zip(HUA).map(|(star, hua)| {
            let name = star.as_str().unwrap_or_default();
            let pos = self.stars.get(name).map(|i| *i as i64).unwrap_or(-1);
            json!({"star": name, "hua": hua, "zhiIndex": pos})
        }).collect();
        let mut result = Map::new();
        result.insert("ganzi".into(), json!(ganzi));
        result.insert("gan".into(), json!(gan));
        result.insert("mingZhiIndex".into(), json!(ming));
        result.insert("sihua".into(), json!(sihua));
        Ok(result)
    }
    fn doujun(&self, year_zi: &str) -> Result<usize, String> {
        let index = branch_index(year_zi).ok_or("ziwei luck: invalid year branch")?;
        Ok((self.zidou + index) % 12)
    }
}

fn year_ganzi(year: i32) -> String {
    // Java's BC remainder tables omit historical year zero.
    let year = year as i64 + i64::from(year < 0);
    let cycle = (year - 4).rem_euclid(60) as usize;
    format!("{}{}", STEMS[cycle % 10], BRANCHES[cycle % 12])
}

fn parts(ganzi: &str) -> Result<(String, String), String> {
    let mut chars = ganzi.chars();
    match (chars.next(), chars.next(), chars.next()) {
        (Some(gan), Some(zi), None) => Ok((gan.to_string(), zi.to_string())),
        _ => Err("ziwei luck: invalid ganzhi".into()),
    }
}

fn month_ganzi(year_gan: &str, month: usize) -> Result<String, String> {
    let stem = STEMS.iter().position(|s| *s == year_gan).ok_or("ziwei luck: invalid year stem")?;
    Ok(format!("{}{}", STEMS[(stem % 5 * 2 + 2 + month - 1) % 10], BRANCHES[(month + 1) % 12]))
}

fn hour_ganzi(day_gan: &str, zi: &str, after23: bool, late: bool) -> Result<String, String> {
    let mut stem = STEMS.iter().position(|s| *s == day_gan).ok_or("ziwei luck: invalid day stem")?;
    let branch = branch_index(zi).ok_or("ziwei luck: invalid hour branch")?;
    // ZiWeiLuck calls getTimeGanZi with the requested branch, independent of
    // the actual clock hour, so this adjustment also applies to a noon target.
    if branch == 0 && !after23 && late { stem = (stem + 1) % 10; }
    if branch == 0 && after23 && !late { stem = (stem + 9) % 10; }
    Ok(format!("{}{}", STEMS[(stem % 5 * 2 + branch) % 10], zi))
}

fn flow_stars(gan: &str, zi: &str) -> Vec<Value> {
    let mut result = Vec::new();
    for (name, star) in [("流禄", "禄存"), ("流羊", "擎羊"), ("流陀", "陀罗"), ("流魁", "天魁"), ("流钺", "天钺")] {
        if let Some(index) = year_gan_table().get(star).and_then(|s| s.get("pos"))
            .and_then(|p| p.get(gan)).and_then(Value::as_str).and_then(branch_index) {
            result.push(json!({"name": name, "zhiIndex": index}));
        }
    }
    if let Some(index) = year_zi_table().get("年马").and_then(|s| s.get("pos"))
        .and_then(|p| p.get(zi)).and_then(Value::as_str).and_then(branch_index) {
        result.push(json!({"name": "流马", "zhiIndex": index}));
    }
    for name in ["流昌", "流曲"] {
        if let Some(index) = chang_qu_table().get(name).and_then(|p| p.get(gan))
            .and_then(Value::as_str).and_then(branch_index) {
            result.push(json!({"name": name, "zhiIndex": index}));
        }
    }
    result
}

fn target_nongli(args: &Value, date: &str) -> Result<Value, String> {
    let mut pieces = date.split_whitespace();
    let day = pieces.next().ok_or("ziwei luck: missing target date")?;
    let time = pieces.next().unwrap_or("12:00:00");
    if pieces.next().is_some() { return Err("ziwei luck: invalid target date".into()); }
    let mut params = args.as_object().cloned().ok_or("ziwei luck: invalid request")?;
    params.insert("date".into(), json!(day));
    params.insert("time".into(), json!(time));
    // riShi chooses the target era from gregDate, not the natal era.
    params.insert("ad".into(), json!(if day.starts_with('-') { -1 } else { 1 }));
    nongli(&Value::Object(params))
}

/// `args` contains the natal request (Java fields or latitude/longitude aliases);
/// `target` is the optional original target object. Returns `{ "layers": ... }`.
pub fn legacy(args: &Value, target: Option<&Value>) -> Result<Value, String> {
    let args = normalized_args(args)?;
    let chart = Chart::from_args(&args)?;
    let target = match target.filter(|v| !v.is_null()) {
        None => return Ok(json!({"layers": {}})),
        Some(value) => value.as_object().ok_or("ziwei luck: invalid target")?,
    };
    let mut layers = Map::new();
    let index = integer(target.get("daxianIndex"), -1);
    if (0..12).contains(&index) {
        let index = index as usize;
        let mut layer = chart.layer(&chart.house_ganzi[index], index)?;
        layer.insert("ageRange".into(), chart.house_direction[index].clone());
        layers.insert("daxian".into(), Value::Object(layer));
    }
    let year = integer(target.get("year"), 0);
    if year != 0 {
        let ganzi = year_ganzi(year);
        let (gan, zi) = parts(&ganzi)?;
        let ming = branch_index(&zi).ok_or("ziwei luck: invalid year branch")?;
        let doujun = chart.doujun(&zi)?;
        let mut layer = chart.layer(&ganzi, ming)?;
        layer.insert("year".into(), json!(year));
        layer.insert("flowStars".into(), json!(flow_stars(&gan, &zi)));
        layer.insert("doujunIndex".into(), json!(doujun));
        layers.insert("liunian".into(), Value::Object(layer));
        let month = integer(target.get("lunarMonth"), 0);
        if (1..=12).contains(&month) {
            let month = month as usize;
            let mut layer = chart.layer(&month_ganzi(&gan, month)?, (doujun + month - 1) % 12)?;
            layer.insert("lunarMonth".into(), json!(month));
            layers.insert("liuyue".into(), Value::Object(layer));
        }
    }
    if let Some(value) = target.get("gregDate").filter(|v| !v.is_null()) {
        let date = value.as_str().ok_or("ziwei luck: invalid target date")?;
        let nl = target_nongli(&args, date)?;
        let (_, year_zi) = parts(nl["year"].as_str().ok_or("ziwei luck: missing lunar year")?)?;
        let month = nl["monthInt"].as_u64().filter(|v| (1..=12).contains(v)).ok_or("ziwei luck: invalid lunar month")? as usize;
        let day = nl["dayInt"].as_u64().filter(|v| (1..=30).contains(v)).ok_or("ziwei luck: invalid lunar day")? as usize;
        let ming = (chart.doujun(&year_zi)? + month - 1 + day - 1) % 12;
        let day_ganzi = nl["dayGanZi"].as_str().ok_or("ziwei luck: missing day ganzhi")?;
        let (day_gan, _) = parts(day_ganzi)?;
        let mut layer = chart.layer(day_ganzi, ming)?;
        layer.insert("lunarMonth".into(), json!(month));
        layer.insert("lunarDay".into(), json!(day));
        layers.insert("liuri".into(), Value::Object(layer));
        if let Some(zi) = target.get("hourBranch").and_then(Value::as_str) {
            if let Some(index) = branch_index(zi) {
                let ganzi = hour_ganzi(&day_gan, zi, args["after23NewDay"] == json!(true), args["lateZiHourUseNextDay"] == json!(true))?;
                let mut layer = chart.layer(&ganzi, (ming + index) % 12)?;
                layer.insert("hourBranch".into(), json!(zi));
                layers.insert("liushi".into(), Value::Object(layer));
            }
        }
    }
    let age = integer(target.get("xiaoxianAge"), 0);
    if age >= 1 {
        let index = small_direction(0, (age - 1) as usize, &chart.year_zi, chart.gender_male);
        let mut layer = chart.layer(&chart.house_ganzi[index], index)?;
        layer.insert("age".into(), json!(age));
        layers.insert("xiaoxian".into(), Value::Object(layer));
    }
    Ok(json!({"layers": Value::Object(layers)}))
}
