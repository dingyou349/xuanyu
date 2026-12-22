//! Actual original UI Bazi result assembler. Separate from the Java Bazi path.
use serde_json::Value;
use std::sync::OnceLock;

#[path = "bazi_lunar_core.rs"]
mod core;
#[path = "bazi_ui_flows.rs"]
mod flows;
#[path = "bazi_ui_gods.rs"]
mod gods;
#[path = "bazi_ui_metadata.rs"]
mod metadata;
#[path = "bazi_lunar_shouxing.rs"]
mod shouxing;

use crate::bazi_lunar::{BRANCHES, STEMS};
fn text(value: &Value) -> &str {
    value.as_str().unwrap_or("")
}
fn array(value: &Value) -> &[Value] {
    value.as_array().map(Vec::as_slice).unwrap_or(&[])
}
fn integer(value: &Value) -> i32 {
    value.as_i64().unwrap_or(0) as i32
}
fn tables() -> &'static Value {
    static TABLES: OnceLock<Value> = OnceLock::new();
    TABLES.get_or_init(|| {
        serde_json::from_str(include_str!("../resources/bazi-ui/source-tables.json"))
            .expect("bundled original UI Bazi source tables")
    })
}
fn merge(mut target: Value, source: Value) -> Value {
    target
        .as_object_mut()
        .unwrap()
        .extend(source.as_object().unwrap().clone());
    target
}
fn js_string(value: &Value) -> String {
    match value {
        Value::Null => "null".into(),
        Value::Bool(value) => value.to_string(),
        Value::Number(value) => {
            let value = value.as_f64().unwrap();
            if value == 0.0 {
                "0".into()
            } else {
                value.to_string()
            }
        }
        Value::String(value) => value.clone(),
        Value::Array(value) => value
            .iter()
            .map(|value| {
                if value.is_null() {
                    String::new()
                } else {
                    js_string(value)
                }
            })
            .collect::<Vec<_>>()
            .join(","),
        Value::Object(_) => "[object Object]".into(),
    }
}

pub fn compute_ui_four_columns(calendar: &Value, params: &Value) -> Result<Value, String> {
    metadata::four_columns(calendar, params)
}

pub fn compute_bazi_ui(params: &Value) -> Result<Value, String> {
    compute_bazi_ui_at_year(params, xuanyu_ephe::runtime_clock::local_year())
}

/// Web and desktop chart forms use decimal coordinates and named genders.
/// The reference frontend assembler takes the original coordinate aliases and gender bits.
pub fn compute_bazi_workbench(params: &Value) -> Result<Value, String> {
    compute_bazi_workbench_at_year(params, xuanyu_ephe::runtime_clock::local_year())
}

pub fn compute_bazi_workbench_at_year(params: &Value, current_year: i32) -> Result<Value, String> {
    let mut normalized = xuanyu_ephe::chart_parameters::flatten_options(params)?;
    for (canonical, alias) in [("lat", "latitude"), ("lon", "longitude")] {
        if normalized.get(canonical).is_none() {
            if let Some(value) = normalized.get(alias).cloned() {
                normalized[canonical] = value;
            }
        }
    }
    if let Some(gender) = normalized.get("gender").and_then(Value::as_str) {
        let gender = gender.trim();
        if gender.eq_ignore_ascii_case("female") || gender.eq_ignore_ascii_case("f") || matches!(gender, "女" | "坤造") {
            normalized["gender"] = Value::from(0);
        } else if gender.eq_ignore_ascii_case("male") || gender.eq_ignore_ascii_case("m") || matches!(gender, "男" | "乾造") {
            normalized["gender"] = Value::from(1);
        }
    }
    compute_bazi_ui_at_year(&normalized, current_year)
}

pub fn build_flow_days(year: i32, month: i32, day_gan: &str) -> Value {
    flows::flow_days(year, month, day_gan)
}
pub fn build_flow_hours(year: i32, month: i32, day: i32, day_gan: &str) -> Value {
    flows::flow_hours(year, month, day, day_gan)
}
pub fn build_flow_months_by_year(
    year: i32,
    birth_parts: Option<&Value>,
    day_gan: &str,
) -> Result<Value, String> {
    let birth = birth_parts.map(flows::solar_from_parts).transpose()?;
    flows::flow_months(year, birth, day_gan)
}
pub fn build_star_charger_for_year(year: i32, birth_month: i32, birth_day: i32) -> Value {
    flows::star_charger(year, birth_month, birth_day)
}

pub fn build_flow_gods(four: &Value, gan: &str, zhi: &str) -> Value {
    gods::flow_gods(four, gan, zhi)
}


/// 农历月名 -> 数字（正月=1；闰月按原版仍取月数）。
fn nongli_month_number(name: &str) -> serde_json::Value {
    let s = name.trim_start_matches('闰').trim_end_matches('月');
    let n = match s {
        "正" => 1, "一" => 1, "二" => 2, "三" => 3, "四" => 4, "五" => 5, "六" => 6,
        "七" => 7, "八" => 8, "九" => 9, "十" => 10, "十一" => 11, "十二" => 12,
        "冬" => 11, "腊" => 12, "臘" => 12,
        other => other.parse::<u8>().unwrap_or(0),
    };
    if n == 0 { serde_json::Value::Null } else { serde_json::json!(n) }
}

/// 时支序号（子=0）。
fn hour_branch_index(branch: &str) -> Option<serde_json::Value> {
    let c = branch.chars().next()?;
    BRANCHES.iter().position(|b| b.chars().next() == Some(c)).map(|i| serde_json::json!(i))
}


/// "YYYY-MM-DD HH:MM:SS" -> 秒数（公历），用于真太阳时偏移换算。
fn clock_seconds(text: &str) -> Option<i64> {
    let (date, time) = text.split_once(' ')?;
    let mut d = date.split('-');
    let y: i64 = d.next()?.trim().parse().ok()?;
    let m: i64 = d.next()?.trim().parse().ok()?;
    let day: i64 = d.next()?.trim().parse().ok()?;
    let mut t = time.split(':');
    let hh: i64 = t.next()?.trim().parse().ok()?;
    let mm: i64 = t.next().unwrap_or("0").trim().parse().ok()?;
    let ss: i64 = t.next().unwrap_or("0").trim().parse().ok()?;
    // days_from_civil (Howard Hinnant)
    let y2 = y - if m <= 2 { 1 } else { 0 };
    let era = if y2 >= 0 { y2 } else { y2 - 399 } / 400;
    let yoe = y2 - era * 400;
    let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146097 + doe - 719468;
    Some(days * 86400 + hh * 3600 + mm * 60 + ss)
}

/// 真太阳时偏移（秒）= solarTime − clockTime。
fn time_offset_seconds(clock: &str, solar: &str) -> Option<i64> {
    match (clock_seconds(clock), clock_seconds(solar)) {
        (Some(c), Some(s)) => Some(s - c),
        _ => None,
    }
}


/// 单角色神煞：`{干: god_of_stem(干), 支: god_entry(支)}`。
fn gong12_role(base_branch: &str, gz: &str) -> serde_json::Value {
    let stem: String = gz.chars().next().map(|c| c.to_string()).unwrap_or_default();
    let branch: String = gz.chars().nth(1).map(|c| c.to_string()).unwrap_or_default();
    let sb = crate::auxiliary_gong12::stem_branch(&stem).unwrap_or(branch.clone());
    let gan = crate::auxiliary_gong12::god_relative(base_branch, &sb).unwrap_or(serde_json::Value::Null);
    let zhi = crate::auxiliary_gong12::god_relative(base_branch, &branch).unwrap_or(serde_json::Value::Null);
    serde_json::json!({"干": gan, "支": zhi})
}

pub fn compute_bazi_ui_at_year(params: &Value, current_year: i32) -> Result<Value, String> {
    use serde_json::json;
    // The original assembler reads params.date before its date-domain guard.
    // Keep that boundary distinct from the reusable calendar API validation.
    if params.is_null() {
        return Err("Cannot read properties of null (reading 'date')".into());
    }
    if !params.is_object() {
        return Err("invalid bazi date".into());
    }
    // The original page supplies the user's settings. A direct workbench
    // invocation without a choice uses the original factory defaults.
    let mut normalized = params.clone();
    for key in ["after23NewDay", "lateZiHourUseNextDay"] {
        let value = &params[key];
        let off = value.as_f64() == Some(0.0)
            || value.as_str() == Some("0")
            || value.as_bool() == Some(false);
        normalized[key] = json!(if off { 0 } else { 1 });
    }
    let params = &normalized;
    let calendar = crate::bazi_lunar::compute_ui_calendar(params)?;
    let four = compute_ui_four_columns(&calendar, params)?;
    let interpretation = crate::bazi_interpretation::compute_bazi_interpretation(
        &four,
        &json!({
            "daysAfterJie":calendar["daysAfterJie"],
            "cangVersion":if params["cangVersion"]=="fenye"{"fenye"}else{"common"},
            "fenyeVersion":if params["fenyeVersion"]=="fajue"{"fajue"}else{"common"},
            "luRenGe":if params["luRenGe"]=="benqi"{"benqi"}else{"luren"},
        }),
    )?;
    let day_gan = text(&four["day"]["stem"]["cell"]);
    let (mut direction, main, small) = if crate::bazi_lunar::truthy(&params["withoutLuck"]) {
        (json!([]), json!([]), json!([]))
    } else {
        flows::directions(&calendar, current_year, day_gan)?
    };
    // 大运十年流年神煞（direction[i].gong12God）：8 角色 × {干,支} × {name,event,mind}。
    if let Some(arr) = direction.as_array_mut() {
        let text_of = |v: &serde_json::Value| -> Option<String> {
            if let Some(s) = v.as_str() {
                return Some(s.to_string());
            }
            if let Some(s) = v["cell"].as_str() {
                return Some(s.to_string());
            }
            if let Some(s) = v["ganzi"].as_str() {
                return Some(s.to_string());
            }
            None
        };
        let natal = |k: &str| -> Option<String> {
            if let Some(g) = text_of(&four[k]["ganzi"]) {
                return Some(g);
            }
            let s = text_of(&four[k]["stem"])?;
            let b = text_of(&four[k]["branch"])?;
            Some(format!("{s}{b}"))
        };
        let (natal_day, natal_time, natal_month) = (natal("day"), natal("time"), natal("month"));
        let natal_year = natal("year");
        let (ming_gz, shen_gz, tai_gz) = (
            four["ming"]["ganzi"].as_str().map(str::to_string),
            four["shen"]["ganzi"].as_str().map(str::to_string),
            four["tai"]["ganzi"].as_str().map(str::to_string),
        );
        for item in arr.iter_mut() {
            let yun_gz = item["mainDirect"]["ganzi"].as_str().map(str::to_string);
            let years: Vec<String> = item["subDirect"]
                .as_array()
                .map(|sd| sd.iter().filter_map(|y| text_of(&y["ganzi"]).or_else(|| {
                    let s = text_of(&y["stem"])?;
                    let b = text_of(&y["branch"])?;
                    Some(format!("{s}{b}"))
                })).collect())
                .unwrap_or_default();
            let mut list: Vec<serde_json::Value> = Vec::new();
            for year_gz in years.iter() {
                let mut roles = serde_json::Map::new();
                // 参考 FateDirect：基准 = 该流年地支（subDirect[i].branch）。
                let base = year_gz.chars().nth(1).map(|c| c.to_string()).unwrap_or_default();
                let put = |roles: &mut serde_json::Map<String, serde_json::Value>, name: &str, gz: Option<&String>| {
                    if let Some(g) = gz {
                        roles.insert(name.to_string(), gong12_role(&base, g));
                    }
                };
                put(&mut roles, "运", yun_gz.as_ref());
                put(&mut roles, "年", natal_year.as_ref());
                put(&mut roles, "日", natal_day.as_ref());
                put(&mut roles, "时", natal_time.as_ref());
                put(&mut roles, "月", natal_month.as_ref());
                put(&mut roles, "身", shen_gz.as_ref());
                put(&mut roles, "命", ming_gz.as_ref());
                put(&mut roles, "胎", tai_gz.as_ref());
                list.push(serde_json::Value::Object(roles));
            }
            if let Some(map) = item.as_object_mut() {
                map.insert("gong12God".to_string(), serde_json::Value::Array(list));
            }
        }
    }

    Ok(
        json!({"bazi":{"gender":calendar["gender"],"nongli":calendar["nongli"],"fourColumns":four,
        "wuxingStat":interpretation["wuxingStat"],"gejuYongShen":interpretation["gejuYongShen"],"fenYe":interpretation["fenYe"],"mangpai":gods::mangpai(&four),
        "gong12God":{},"direction":direction,"mainDirection":main,"smallDirection":small,"directTime":calendar["yun"]["startSolar"],"directInfo":calendar["yun"]["directInfo"],
        "tiaohou":interpretation["gejuYongShen"]["tiaohou"]["yong"].as_array().cloned().unwrap_or_default(),
        "timeOffset":time_offset_seconds(calendar["nongli"]["clockTime"].as_str().unwrap_or(""), calendar["nongli"]["solarTime"].as_str().unwrap_or("")).map(serde_json::Value::from).unwrap_or(serde_json::Value::Null),
        "timeOffsetJDN":time_offset_seconds(calendar["nongli"]["clockTime"].as_str().unwrap_or(""), calendar["nongli"]["solarTime"].as_str().unwrap_or("")).map(|v| serde_json::json!(v as f64 / 86400.0)).unwrap_or(serde_json::Value::Null),
        "nongliMonth":nongli_month_number(calendar["nongli"]["month"].as_str().unwrap_or("")),
        "timezi":hour_branch_index(four["time"]["branch"]["cell"].as_str().or_else(|| four["time"]["branch"].as_str()).unwrap_or("")),"ad":if calendar["nongli"]["ad"].is_null(){serde_json::json!(1)}else{calendar["nongli"]["ad"].clone()},
        "adjustJieqi":if params["adjustJieqi"].is_null(){serde_json::json!(false)}else{params["adjustJieqi"].clone()},
        "season":crate::bazi_interpretation::season_states(&four),
        "directTimeJdn":calendar["yun"]["startJd"],"directAge":calendar["yun"]["directions"][0]["startAge"],
        "source":"lunar-local"},"gender":calendar["gender"],"local":true}),
    )
}

#[cfg(test)]
mod workbench_tests {
    use super::compute_bazi_workbench_at_year;
    use serde_json::json;

    #[test]
    fn bazi_workbench_preserves_explicit_day_boundary_and_defaults_to_after_23() {
        let mut params = json!({
            "date": "1990-05-18", "time": "23:30:00", "zone": "+08:00",
            "timeAlg": 1, "gender": 1, "withoutLuck": true
        });
        let default = compute_bazi_workbench_at_year(&params, 2026).unwrap();
        assert_eq!(default["bazi"]["fourColumns"]["day"]["ganzi"], "甲申");

        params["options"] = json!({"after23NewDay": false});
        let civil = compute_bazi_workbench_at_year(&params, 2026).unwrap();
        assert_eq!(civil["bazi"]["fourColumns"]["day"]["ganzi"], "癸未");
    }

    #[test]
    fn bazi_workbench_without_luck_keeps_the_birth_chart() {
        let mut params = json!({
            "date": "1990-05-18", "time": "23:30:00", "zone": "+08:00",
            "latitude": 31.2, "longitude": 121.5, "gender": "female",
            "options": {"timeAlg": 1, "withoutLuck": true}
        });
        let no_luck = compute_bazi_workbench_at_year(&params, 2026).unwrap();
        params["options"]["withoutLuck"] = json!(false);
        let full = compute_bazi_workbench_at_year(&params, 2026).unwrap();
        for key in ["direction", "mainDirection", "smallDirection"] {
            assert_eq!(no_luck["bazi"][key], json!([]), "{key}");
            assert!(!full["bazi"][key].as_array().unwrap().is_empty(), "{key}");
        }
        for key in ["fourColumns", "nongli", "gejuYongShen", "directTime", "directInfo", "directAge"] {
            assert_eq!(no_luck["bazi"][key], full["bazi"][key], "{key}");
        }
    }
}
