//! Java-compatible Bazi composition (M1), extracted from `metaphysics_engine`.
//!
//! The mobile request option normalization and all layers below are unchanged;
//! `metaphysics_engine` keeps a thin delegate so two callers cannot drift.
use serde_json::{json, Value};

pub const HEAVENLY_STEMS: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
pub const EARTHLY_BRANCHES: [&str; 12] = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

/// Composed Java Bazi layers, retained separately from the original UI basis.
/// The complete legacy birth/direct service envelopes still require migration.
pub fn compute_java_bazi(params: &Value) -> Result<Value, String> {
    compute_java_bazi_with_calendar(params, crate::bazi_calendar::compute_calendar)
}

pub fn compute_java_bazi_with_calendar(
    params: &Value,
    calculate_calendar: impl FnOnce(&Value) -> Result<Value, String>,
) -> Result<Value, String> {
    let mut normalized = xuanyu_ephe::chart_parameters::flatten_options(params)?;
    for (canonical, alias) in [("lat", "latitude"), ("lon", "longitude")] {
        if normalized.get(canonical).is_none() {
            if let Some(value) = normalized.get(alias).cloned() { normalized[canonical] = value; }
        }
    }
    let calendar = calculate_calendar(&normalized)?;
    if normalized.get("daysAfterJie").is_none() {
        let ref_key = if normalized.get("jieqiFrame").and_then(Value::as_str) == Some("absolute") {
            "jd"
        } else {
            "basisJd"
        };
        let ref_jd = calendar[ref_key]
            .as_f64()
            .or_else(|| calendar["jd"].as_f64())
            .ok_or("Missing Bazi reference Julian date")?;
        let previous = calendar["prevJie"]["jd"].as_f64().ok_or("Missing previous Jie Julian date")?;
        normalized["daysAfterJie"] = json!(ref_jd - previous);
    }
    let pair = |name: &str| {
        let pillar = &calendar[name];
        (HEAVENLY_STEMS[pillar["stemIndex"].as_u64().unwrap() as usize],
         EARTHLY_BRANCHES[pillar["branchIndex"].as_u64().unwrap() as usize])
    };
    let (day_stem, _) = pair("day");

    let columns = crate::bazi_columns::compute_four_columns(&calendar, &normalized)?;
    let mut four_columns = crate::bazi_analysis::enrich_four_columns(&columns, &normalized)?;
    let auxiliary = crate::bazi_analysis::compute_column_auxiliary(&four_columns)?;
    for key in ["year", "month", "day", "time", "tai", "ming", "shen"] {
        four_columns[key]["naYin"] = four_columns[key]["naying"].clone();
    }
    let interpretation = crate::bazi_interpretation::compute_bazi_interpretation(&four_columns, &normalized)?;
    let make_col = |stem: &str, branch: &str, charger: bool| -> Result<Value, String> {
        let column = crate::bazi_columns::compute_ganzi(&format!("{stem}{branch}"), day_stem, &normalized)?;
        let mut column = crate::bazi_analysis::enrich_direction_column(&column, &four_columns, &normalized, charger)?;
        column["naYin"] = column["naying"].clone();
        Ok(column)
    };

    // 五行力量分布
    let day_master_el = match day_stem {
        "甲" | "乙" => "木",
        "丙" | "丁" => "火",
        "戊" | "己" => "土",
        "庚" | "辛" => "金",
        _ => "水",
    };

    let res = json!({
        "bazi": {
            "fourColumns": four_columns,
            "dayMaster": {
                "stem": day_stem,
                "element": day_master_el
            },
            "wuxing": interpretation["wuxingStat"],
            "geju": interpretation["gejuYongShen"]["geju"],
            "yongshen": interpretation["gejuYongShen"]["yongshen"],
            // 参考核心标量字段：直接取自历法计算结果（值缺失时为 null，不伪造）。
            "timeOffset": calendar["timeOffset"],
            "timeOffsetJDN": calendar["timeOffsetJDN"],
            "adjustJieqi": calendar["adjustJieqi"],
            "ad": calendar["ad"],
            "season": calendar["season"],
            "tiaohou": calendar["tiaohou"],
            "timezi": calendar["timezi"],
            "nongliMonth": calendar["nongliMonth"],
            "directTimeJdn": calendar["luck"]["directTimeJd"],
            "directAge": calendar["luck"]["directAge"],
            "directTime": calendar["luck"]["directTime"]
        }
    });

    let mut direction = Vec::new();
    let mut dayun_list = Vec::new();
    for item in calendar["luck"]["direction"].as_array().unwrap() {
        let s = HEAVENLY_STEMS[item["pillar"]["stemIndex"].as_u64().unwrap() as usize];
        let b = EARTHLY_BRANCHES[item["pillar"]["branchIndex"].as_u64().unwrap() as usize];
        let main_direct = make_col(s, b, false)?;
        let sub_direct: Vec<Value> = item["subDirect"].as_array().unwrap().iter().map(|sub| -> Result<Value, String> {
            let pillar = &sub["pillar"];
            let s = HEAVENLY_STEMS[pillar["stemIndex"].as_u64().unwrap() as usize];
            let b = EARTHLY_BRANCHES[pillar["branchIndex"].as_u64().unwrap() as usize];
            let mut column = make_col(s, b, true)?;
            column["year"] = sub["year"].clone();
            column["age"] = sub["age"].clone();
            Ok(column)
        }).collect::<Result<_, _>>()?;
        dayun_list.push(json!({
            "age": item["age"],
            "stem": s,
            "branch": b,
            "year": item["startYear"]
        }));
        direction.push(json!({
            "startYear": item["startYear"],
            "startJd": item["startJd"],
            "age": item["age"],
            "mainDirect": main_direct,
            "subDirect": sub_direct
        }));
    }

    let nongli = json!({
        "available": false,
        "birth": calendar["solarTime"],
        "clockTime": calendar["clockTime"],
        "solarTime": calendar["solarTime"],
        "basisTime": calendar["basisTime"]
    });

    let mut full_res = res;
    for (key, value) in auxiliary.as_object().ok_or("Invalid Bazi auxiliary result")? {
        full_res[key] = value.clone();
        full_res["bazi"][key] = value.clone();
    }
    for (key, value) in interpretation.as_object().ok_or("Invalid Bazi interpretation result")? {
        full_res[key] = value.clone();
        full_res["bazi"][key] = value.clone();
    }
    if let Some(bazi_obj) = full_res.get_mut("bazi") {
        if let Some(map) = bazi_obj.as_object_mut() {
            map.insert("direction".to_string(), json!(direction));
            map.insert("dayun".to_string(), json!(dayun_list));
            map.insert("nongli".to_string(), nongli.clone());
        }
    }
    if let Some(root_map) = full_res.as_object_mut() {
        root_map.insert("kind".to_string(), json!("bazi"));
        root_map.insert("fourColumns".to_string(), four_columns);
        root_map.insert("direction".to_string(), json!(direction));
        root_map.insert("dayun".to_string(), json!(dayun_list));
        root_map.insert("nongli".to_string(), nongli);
        for key in ["clockTime", "basisTime", "solarTime", "timeOffset", "timeOffsetJDN", "prevJie", "nextJie"] {
            root_map.insert(key.into(), calendar[key].clone());
        }
        root_map.insert("directAge".into(), calendar["luck"]["directAge"].clone());
        root_map.insert("directTime".into(), calendar["luck"]["directTime"].clone());
        root_map.insert("directTimeJdn".into(), calendar["luck"]["directTimeJd"].clone());
        root_map.insert("calendar".into(), calendar);
    }

    Ok(full_res)
}
