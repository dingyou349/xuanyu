//! `qizhengkin` 契约分支（原版 `astropy/websrv/webqizhengkinsrv.py::QiZhengKinSrv.pan`）。
//!
//! ## 真值来源
//! - chart/bazi/planets/houses/liming：`xuanyu_qizheng::qizheng_natal`（已与
//!   `vendor/kinastro/astro/qizheng/calculator.py::compute_chart` 逐字段对齐；
//!   本文件只做返回体形状适配）。
//! - shensha / 四柱：`xuanyu_qizheng::shensha`（原版 `shensha.py` 逐字移植，
//!   数据表由 `scripts/kin-contract-tables/gen-qizheng-tables.py` 机械提取）。
//! - dasha：`xuanyu_qizheng::dasha`（原版 `qizheng_dasha.py`）。
//! - transit：`xuanyu_qizheng::transit`（原版 `qizheng_transit.py`；默认 `none` → null）。
//! - electional：`xuanyu_qizheng::electional`（原版 `qizheng_electional.py`；
//!   契约层无可选入参，按原版默认 30 天 / `general`）。
//! - zhangguo：`xuanyu_qizheng::zhangguo`（原版 `zhangguo.py` + 随包 JSON 数据）。
//! - mansions/altitude：`xuanyu_qizheng::qizheng_kin`（原版 `_mansion_system_to_dict`
//!   与 `compute_chart` 的 `swe.azalt`）。
//! - 展示层：`display_safe` / `row` / `build_snapshot` / `kinastro_source_sections`
//!   复用 `shusuan_kinastro` 的逐字移植。
//!
//! ## 已知旧核心口径（**如实复刻，勿“修正”**）
//! 1. **旧调用性别恒「男」**：旧 Spring 把 `params.gender` 转成 bool，Python 不识别后
//!    回落男命；未传 `qizhengkinSex` 时保留旧口径，显式传入时按实际性别排盘。
//! 2. **经纬度按「度+分」精度**：旧 Spring 把数值经纬度转成 `39n54`/`116e24` 方向串，
//!    Python `coord_to_float` 再解析 → 秒以下被截断到分钟。金标 b08/b10 的上升点差异
//!    即此精度导致；本文件用 `direction_degrees` 复刻。
//! 3. **命宫解读为空**：原版运行时 `vendor/kinastro/七政.txt` 不存在，
//!    `ming_gong_interp._load_texts()` 返回空表 → `mingGong.items` 恒为空数组。
//!    本文件不伪造解读文本。
//! 4. **流时默认关闭**：模块 options 的 `transitMode` 默认 `none` → `transit: null`
//!    （金标 12/12 输出不变）；`same/now/custom` 走真实 `xuanyu_qizheng::transit`。
//!
//! ## v3.12 civil calendar adapter
//! Historical civil dates are converted to the same Gregorian astronomical day
//! before calling vendor astronomy; election/transit labels are converted back.
//! Signed BCE input, Julian leap day and same/custom transits have independent
//! whole-result source fixtures in tests/release_v312_kinastro_civil.rs.
use crate::shusuan_kinastro::{
    build_snapshot, display_safe, display_text, kinastro_source_sections, row, split_datetime,
    timezone_to_float, utc_label, vendor_greg_ymd, vendor_civil_ymd, vendor_civil_date,
};
use crate::{ContractError, Validated};
use xuanyu_qizheng::{dasha, electional, qizheng_kin, qizheng_natal, shensha, transit, zhangguo};
use serde_json::{json, Map, Value};

const EARTHLY_BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];

/// 原版 `_fmt_degree(value, digits)`。
fn fmt_degree(value: f64, digits: usize) -> String {
    match digits {
        1 => format!("{value:.1}°"),
        2 => format!("{value:.2}°"),
        4 => format!("{value:.4}°"),
        _ => format!("{value}°"),
    }
}

/// 旧 Spring `ModuleArguments` 的数值经纬度 → 方向串 → Python `coord_to_float`：
/// 只保留到**分**（`(abs*60).round()/60`）。
fn direction_degrees(value: f64) -> f64 {
    let sign = if value < 0.0 { -1.0 } else { 1.0 };
    let minutes = (value.abs() * 60.0).round();
    sign * minutes / 60.0
}

fn engine<T>(result: Result<T, String>) -> Result<T, ContractError> {
    result.map_err(ContractError::Engine)
}

// The original Python endpoint accepts aliases and Python truthiness.  Keep
// these rules confined to requests carrying the raw reference-input marker;
// workbench requests continue through their strict option schema unchanged.
fn raw_option<'a>(input: &'a Map<String, Value>, preferred: &str, alias: &str) -> Option<&'a Value> {
    input.get(preferred).filter(|value| crate::cetian_reference_api::truthy(value))
        .or_else(|| input.get(alias))
}

fn raw_text(value: Option<&Value>, fallback: &str) -> String {
    let text = crate::cetian_reference_api::clean_text(value);
    if text.is_empty() { fallback.to_string() } else { text }
}

fn raw_date(value: Option<&Value>, fallback: &str) -> String {
    let text = raw_text(value, "");
    let normalized = text.split(' ').next().unwrap_or("").replace('/', "-");
    let negative = normalized.starts_with('-');
    let mut parts = normalized.trim_start_matches('-').split('-');
    let parsed = (|| {
        let year = parts.next()?.parse::<i32>().ok()?;
        let year = if negative { year.checked_neg()? } else { year };
        let month = parts.next()?.parse::<u32>().ok()?;
        let day = parts.next()?.parse::<u32>().ok()?;
        if !xuanyu_ephe::civil_calendar::ymd_valid(year, month, day) { return None; }
        Some(if year < 0 {
            format!("-{:04}-{month:02}-{day:02}", year.unsigned_abs())
        } else {
            format!("{year:04}-{month:02}-{day:02}")
        })
    })();
    parsed.unwrap_or_else(|| fallback.to_string())
}

fn raw_time(value: Option<&Value>, fallback: &str) -> String {
    let text = raw_text(value, "");
    let parts: Vec<_> = text.split(':').collect();
    let parsed = (|| {
        if !(2..=3).contains(&parts.len()) || parts.iter().any(|part|
            part.is_empty() || part.len() > 2 || !part.bytes().all(|byte| byte.is_ascii_digit())) {
            return None;
        }
        let hour = parts[0].parse::<u32>().ok()?;
        let minute = parts[1].parse::<u32>().ok()?;
        let second = parts.get(2).map_or(Some(0), |part| part.parse::<u32>().ok())?;
        if hour > 23 || minute > 59 || second > 59 { return None; }
        // The reference parser discards seconds when computing the transit.
        Some(format!("{hour:02}:{minute:02}:00"))
    })();
    parsed.unwrap_or_else(|| fallback.to_string())
}

/// `_shensha_to_dict(result)`。
fn shensha_to_dict(raw: &Value) -> Value {
    let mut items: Vec<Value> = Vec::new();
    if let Some(list) = raw["items"].as_array() {
        for item in list {
            let branch = item["branch"].as_i64().unwrap_or(-1);
            let mut map = item.as_object().cloned().unwrap_or_default();
            map.insert(
                "branchName".into(),
                json!(if (0..12).contains(&branch) {
                    EARTHLY_BRANCHES[branch as usize]
                } else {
                    ""
                }),
            );
            items.push(display_safe(Value::Object(map)));
        }
    }
    let mut branch_map: Map<String, Value> = Map::new();
    if let Some(map) = raw["branch_map"].as_object() {
        for (key, names) in map {
            let branch: i64 = key.parse().unwrap_or(-1);
            if (0..12).contains(&branch) {
                branch_map.insert(
                    EARTHLY_BRANCHES[branch as usize].to_string(),
                    display_safe(names.clone()),
                );
            }
        }
    }
    json!({ "items": items, "branchMap": branch_map })
}

/// `_dasha_to_dict(result)`。
fn dasha_to_dict(raw: &Value) -> Value {
    let periods: Vec<Value> = raw["periods"]
        .as_array()
        .map(|items| items.iter().cloned().map(display_safe).collect())
        .unwrap_or_default();
    let current_idx = raw["current_period_idx"].as_i64().unwrap_or(-1);
    let current = if current_idx >= 0 && (current_idx as usize) < periods.len() {
        periods[current_idx as usize].clone()
    } else {
        Value::Null
    };
    let flow_branch = raw["flow_year_branch"].as_i64().unwrap_or(-1);
    let flow_branch_name = if (0..12).contains(&flow_branch) {
        EARTHLY_BRANCHES[flow_branch as usize]
    } else {
        ""
    };
    display_safe(json!({
        "periods": periods,
        "currentIndex": current_idx,
        "current": current,
        "currentAge": raw["current_age"],
        "flowYearBranch": flow_branch,
        "flowYearBranchName": flow_branch_name,
        "flowYearPalace": raw["flow_year_palace"],
    }))
}

/// `_transit_to_dict(result)`（仅在原版 `transitMode != none` 时调用）。
fn transit_to_dict(raw: &Value) -> Value {
    let(y,m,d)=vendor_civil_ymd(raw["year"].as_i64().unwrap_or(0) as i32,raw["month"].as_u64().unwrap_or(1) as u32,raw["day"].as_u64().unwrap_or(1) as u32);
    let planets: Vec<Value> = raw["planets"]
        .as_array()
        .map(|items| items.iter().map(transit_planet_to_dict).collect())
        .unwrap_or_default();
    display_safe(json!({
        "year": y,
        "month": m,
        "day": d,
        "hour": raw["hour"],
        "minute": raw["minute"],
        "timezone": raw["timezone"],
        "julianDay": raw["julian_day"],
        "planets": planets,
    }))
}

/// 原版 `_planet_to_dict`（流时盘字段默认值与 `PlanetPosition` dataclass 一致）。
fn transit_planet_to_dict(planet: &Value) -> Value {
    let name = planet["name"].as_str().unwrap_or("");
    let mansion_name = planet["mansion_name"].as_str().unwrap_or("");
    let mansion_degree = planet["mansion_degree"].as_f64().unwrap_or(0.0);
    let altitude = planet["altitude"].as_f64().unwrap_or(0.0);
    display_safe(json!({
        "name": name,
        "longitude": planet["longitude"],
        "longitudeText": fmt_degree(planet["longitude"].as_f64().unwrap_or(0.0), 2),
        "latitude": planet["latitude"],
        "latitudeText": fmt_degree(planet["latitude"].as_f64().unwrap_or(0.0), 2),
        "signWestern": planet["sign_western"],
        "signChinese": planet["sign_chinese"],
        "signDegree": planet["sign_degree"],
        "signDegreeText": fmt_degree(planet["sign_degree"].as_f64().unwrap_or(0.0), 2),
        "element": planet["element"],
        "retrograde": planet["retrograde"],
        "status": if planet["retrograde"].as_bool().unwrap_or(false) { "逆行" } else { "顺行" },
        "palaceIndex": planet["palace_index"],
        "mansionName": mansion_name,
        "mansionDegree": mansion_degree,
        "mansionText": if mansion_name.is_empty() { "—".to_string() } else { format!("{mansion_name}{}", fmt_degree(mansion_degree, 2)) },
        "signElement": planet["sign_element"],
        "isQidu": planet["is_qidu"],
        "altitude": altitude,
        "altitudeText": fmt_degree(altitude, 2),
    }))
}

/// `_electional_to_dict(result)`。
fn electional_to_dict(raw: &Value) -> Value {
    let criteria = raw["criteria"].as_str().unwrap_or("general");
    let (criteria_cn, _, _) = electional::activity(criteria);
    let rated: Vec<Value> = raw["rated_dates"]
        .as_array()
        .map(|items| {
            items
                .iter()
                .take(30)
                .map(|item| {
                    json!({
                        "date": vendor_civil_date(item["date"].as_str().unwrap_or("")),
                        "weekday": item["weekday"],
                        "stemBranch": item["stem_branch"],
                        "score": item["score"],
                        "auspiciousStars": item["auspicious_stars"],
                        "inauspiciousStars": item["inauspicious_stars"],
                        "suitableFor": item["suitable_for"],
                        "avoid": item["avoid"],
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    display_safe(json!({
        "startDate": vendor_civil_date(raw["start_date"].as_str().unwrap_or("")),
        "endDate": vendor_civil_date(raw["end_date"].as_str().unwrap_or("")),
        "criteria": criteria,
        "criteriaName": criteria_cn,
        "bestDate": vendor_civil_date(raw["best_date"].as_str().unwrap_or("")),
        "ratedDates": rated,
    }))
}

/// `_zhangguo_to_dict(result)`。
fn zhangguo_to_dict(raw: &Value) -> Value {
    let readings = display_safe(raw["matched_readings"].clone());
    let patterns = display_safe(raw["all_patterns"].clone());
    let pattern_count = patterns.as_array().map(Vec::len).unwrap_or(0);
    let mut grouped: Map<String, Value> = Map::new();
    if let Some(items) = patterns.as_array() {
        for item in items {
            let key = item["category"]
                .as_str()
                .map(str::to_string)
                .filter(|text| !text.is_empty())
                .unwrap_or_else(|| "其他".to_string());
            if let Some(Value::Array(list)) = grouped.get_mut(&key) {
                list.push(item.clone());
            } else {
                grouped.insert(key, Value::Array(vec![item.clone()]));
            }
        }
    }
    json!({
        "readings": readings,
        "patternCount": pattern_count,
        "patternsByCategory": grouped,
    })
}

fn format_current_daxian(value: &Value) -> Value {
    let Some(current) = value.as_object() else {
        return value.clone();
    };
    let field = |keys: &[&str]| {
        keys.iter().find_map(|key| {
            let value = current.get(*key)?;
            match value {
                Value::String(text) if !text.is_empty() => Some(text.clone()),
                Value::Number(number) => Some(number.to_string()),
                _ => None,
            }
        })
    };
    let mut parts = Vec::new();
    if let Some(palace) = field(&["palace_name", "palaceName"]) {
        parts.push(match field(&["branch_name", "branchName"]) {
            Some(branch) => format!("{palace}({branch})"),
            None => palace,
        });
    }
    if let Some(lord) = field(&["lord"]) {
        parts.push(format!("限主{lord}"));
    }
    if let (Some(start), Some(end)) = (field(&["start_age", "startAge"]), field(&["end_age", "endAge"])) {
        let years = match (field(&["start_year", "startYear"]), field(&["end_year", "endYear"])) {
            (Some(first), Some(last)) => format!("({first}–{last})"),
            _ => String::new(),
        };
        parts.push(format!("{start}–{end} 岁{years}"));
    }
    Value::String(if parts.is_empty() { "—".into() } else { parts.join(" · ") })
}

/// `_build_sections(pan)`：原版逐段逐行移植。
pub fn build_sections(pan: &Value) -> Vec<Value> {
    let qz = &pan["qizheng"];
    let chart = &qz["chart"];
    let bazi = &qz["bazi"];
    let start_time = format!(
        "{} {}",
        crate::mancy_reference_api::display_value(&pan["dateStr"]),
        crate::mancy_reference_api::display_value(&pan["timeStr"])
    )
    .trim()
    .to_string();
    let mut sections: Vec<Value> = vec![
        json!({
            "title": "起盘",
            "rows": [
                row("起盘时间", &json!(start_time)),
                row("地点", &pan["location"]),
                row("时区", &pan["timezoneText"]),
                row("性别", &pan["gender"]),
                row("经度", &pan["longitudeText"]),
                row("纬度", &pan["latitudeText"]),
                row("节气月", &chart["solarMonth"]),
                row("时辰", &chart["hourBranchName"]),
                row("命宫地支", &chart["mingGongBranchName"]),
                row("上升", &chart["ascendantText"]),
                row("中天", &chart["midheavenText"]),
                row("立命", &chart["limingText"]),
            ],
        }),
        json!({
            "title": "四柱",
            "rows": [
                row("年柱", &bazi["year_pillar"]),
                row("月柱", &bazi["month_pillar"]),
                row("日柱", &bazi["day_pillar"]),
                row("时柱", &bazi["hour_pillar"]),
            ],
        }),
        json!({
            "title": "星曜",
            "rows": qz["planets"].as_array().map(|items| items.iter().map(|item| {
                row(item["name"].as_str().unwrap_or(""), &json!({
                    "星次": item["signChinese"],
                    "西座": item["signWestern"],
                    "星度": item["signDegreeText"],
                    "宿度": item["mansionText"],
                    "黄经": item["longitudeText"],
                    "纬度": item["latitudeText"],
                    "高度": item["altitudeText"],
                    "五行": item["element"],
                    "状态": item["status"],
                    "岐度": if item["isQidu"].as_bool().unwrap_or(false) { "是" } else { "否" },
                }))
            }).collect::<Vec<Value>>()).unwrap_or_default(),
        }),
        json!({
            "title": "十二宫",
            "rows": qz["houses"].as_array().map(|items| items.iter().map(|item| {
                let planet_names: Vec<Value> = item["planets"].as_array().map(|ps|
                    ps.iter().map(|p| p["name"].clone()).collect()).unwrap_or_default();
                let gods: Vec<Value> = item["shensha"].as_array().map(|ss|
                    ss.iter().take(8).cloned().collect()).unwrap_or_default();
                row(item["name"].as_str().unwrap_or(""), &json!({
                    "地支": item["branchName"],
                    "星次": item["signChinese"],
                    "宫头": item["cuspText"],
                    "星曜": planet_names,
                    "神煞": gods,
                }))
            }).collect::<Vec<Value>>()).unwrap_or_default(),
        }),
    ];

    if qz["shensha"]["items"]
        .as_array()
        .map(|items| !items.is_empty())
        .unwrap_or(false)
    {
        let rows: Vec<Value> = qz["shensha"]["branchMap"]
            .as_object()
            .map(|map| {
                map.iter()
                    .map(|(branch, names)| row(branch, names))
                    .collect()
            })
            .unwrap_or_default();
        sections.push(json!({ "title": "神煞", "rows": rows }));
    }

    if qz["dasha"]["periods"]
        .as_array()
        .map(|items| !items.is_empty())
        .unwrap_or(false)
    {
        let mut rows: Vec<Value> = vec![
            row("当前年龄", &qz["dasha"]["currentAge"]),
            row("当前大限", &format_current_daxian(&qz["dasha"]["current"])),
            row(
                "流年",
                &json!(format!(
                    "{}｜{}",
                    qz["dasha"]["flowYearBranchName"].as_str().unwrap_or(""),
                    qz["dasha"]["flowYearPalace"].as_str().unwrap_or("")
                )),
            ),
        ];
        for item in qz["dasha"]["periods"].as_array().into_iter().flatten() {
            let label = item["palace_name"]
                .as_str()
                .or_else(|| item["palaceName"].as_str())
                .unwrap_or("");
            let start = item["start_age"]
                .as_i64()
                .or_else(|| item["startAge"].as_i64());
            let end = item["end_age"].as_i64().or_else(|| item["endAge"].as_i64());
            let value = format!(
                "{}-{}岁｜{}｜{}",
                start.map(|v| v.to_string()).unwrap_or_default(),
                end.map(|v| v.to_string()).unwrap_or_default(),
                item["lord"].as_str().unwrap_or(""),
                item["branch_name"]
                    .as_str()
                    .or_else(|| item["branchName"].as_str())
                    .unwrap_or("")
            );
            rows.push(row(label, &json!(value)));
        }
        sections.push(json!({ "title": "年限", "rows": rows }));
    }

    if qz["transit"].is_object() {
        let transit = &qz["transit"];
        let mut rows: Vec<Value> = vec![row(
            "流时",
            &json!(format!(
                "{}-{}-{} {}:{}",
                transit["year"],
                transit["month"],
                transit["day"],
                transit["hour"],
                transit["minute"]
            )),
        )];
        for item in transit["planets"].as_array().into_iter().flatten() {
            rows.push(row(
                item["name"].as_str().unwrap_or(""),
                &json!({
                    "星次": item["signChinese"],
                    "星度": item["signDegreeText"],
                    "宿度": item["mansionText"],
                    "状态": item["status"],
                }),
            ));
        }
        sections.push(json!({ "title": "流时", "rows": rows }));
    }

    if qz["electional"]["ratedDates"]
        .as_array()
        .map(|items| !items.is_empty())
        .unwrap_or(false)
    {
        let electional = &qz["electional"];
        let mut rows: Vec<Value> = vec![
            row("用途", &electional["criteriaName"]),
            row(
                "日期范围",
                &json!(format!(
                    "{} 至 {}",
                    electional["startDate"].as_str().unwrap_or(""),
                    electional["endDate"].as_str().unwrap_or("")
                )),
            ),
            row("首选日期", &electional["bestDate"]),
        ];
        for item in electional["ratedDates"]
            .as_array()
            .into_iter()
            .flatten()
            .take(12)
        {
            let label = format!(
                "{} {} {}",
                item["date"].as_str().unwrap_or(""),
                item["weekday"].as_str().unwrap_or(""),
                item["stemBranch"].as_str().unwrap_or("")
            );
            rows.push(row(
                &label,
                &json!({
                    "评分": item["score"],
                    "吉星": item["auspiciousStars"],
                    "忌星": item["inauspiciousStars"],
                    "宜": item["suitableFor"],
                    "忌": item["avoid"],
                }),
            ));
        }
        sections.push(json!({ "title": "择日", "rows": rows }));
    }

    if let Some(systems) = qz["mansions"].as_array() {
        for system in systems {
            let boundaries = system["boundaries"]
                .as_array()
                .map(|items| {
                    items
                        .iter()
                        .map(|item| {
                            format!(
                                "{}: {}",
                                item["name"].as_str().unwrap_or(""),
                                item["position"].as_str().unwrap_or("")
                            )
                        })
                        .collect::<Vec<_>>()
                        .join("  ")
                })
                .unwrap_or_default();
            let mut rows: Vec<Value> = vec![row("宿界", &json!(boundaries))];
            for item in system["planets"].as_array().into_iter().flatten() {
                rows.push(row(
                    item["name"].as_str().unwrap_or(""),
                    &json!({
                        "五行": item["element"],
                        "入宿": item["mansion"],
                        "宿元素": item["mansionElement"],
                        "入宿度": item["mansionDegree"],
                        "黄道位置": item["zodiacPosition"],
                        "高度角": item["altitude"],
                        "状态": item["status"],
                    }),
                ));
            }
            sections.push(json!({
                "title": format!("{}宿度", system["label"].as_str().unwrap_or("")),
                "rows": rows,
            }));
        }
    }

    if qz["zhangguo"]["readings"]
        .as_array()
        .map(|items| !items.is_empty())
        .unwrap_or(false)
    {
        let rows: Vec<Value> = qz["zhangguo"]["readings"]
            .as_array()
            .into_iter()
            .flatten()
            .take(24)
            .map(|item| {
                let label = format!(
                    "{}临{}",
                    item["star"].as_str().unwrap_or(""),
                    item["branch"].as_str().unwrap_or("")
                );
                let value = format!(
                    "{}｜{}",
                    item["reading_type"]
                        .as_str()
                        .or_else(|| item["readingType"].as_str())
                        .unwrap_or(""),
                    item["description"].as_str().unwrap_or("")
                );
                row(&label, &json!(value))
            })
            .collect();
        sections.push(json!({ "title": "张果断语", "rows": rows }));
    }

    if qz["mingGong"]["items"]
        .as_array()
        .map(|items| !items.is_empty())
        .unwrap_or(false)
    {
        let rows: Vec<Value> = qz["mingGong"]["items"]
            .as_array()
            .into_iter()
            .flatten()
            .map(|item| row(item["title"].as_str().unwrap_or(""), &item["text"]))
            .collect();
        sections.push(json!({ "title": "命宫解读", "rows": rows }));
    }

    sections
}

/// `QiZhengKinSrv.pan` → 旧 BFF `result` 载荷。
pub fn legacy(v: &Validated, today: (i64, i64, i64)) -> Result<Value, ContractError> {
    let date = v.params["date"]
        .as_str()
        .ok_or_else(|| ContractError::Engine("qizhengkin 缺少 date".into()))?
        .trim()
        .to_string();
    let time = v.params["time"]
        .as_str()
        .ok_or_else(|| ContractError::Engine("qizhengkin 缺少 time".into()))?
        .trim()
        .to_string();
    let zone_text = v.params["zone"].as_str().unwrap_or("+08:00");
    let timezone_value = timezone_to_float(zone_text);
    let exact_coordinates = v.options.get("qizhengkinExactCoordinates").and_then(Value::as_bool).unwrap_or(false)
        || crate::mancy_reference_api::raw_input(v).is_some();
    let coordinate = |value| if exact_coordinates { value } else { direction_degrees(value) };
    let latitude = coordinate(
        v.params["latitude"]
            .as_f64()
            .ok_or_else(|| ContractError::Engine("qizhengkin 缺少 latitude".into()))?,
    );
    let longitude = coordinate(
        v.params["longitude"]
            .as_f64()
            .ok_or_else(|| ContractError::Engine("qizhengkin 缺少 longitude".into()))?,
    );
    let (year, month, day, hour, _minute, _second) = split_datetime(&date, &time)
        .ok_or_else(|| ContractError::Engine("qizhengkin 时间非法".into()))?;

    // Preserve the legacy adapter default while letting the workbench and AI
    // mount explicitly request the reference's real female/male chart.
    let gender = v.options.get("qizhengkinSex").and_then(Value::as_str).unwrap_or("male");
    let(gy,gm,gd)=vendor_greg_ymd(year,month,day,0);
    let natal = engine(qizheng_natal::compute_vendor_gregorian(&json!({
        "date": format!("{gy}-{gm:02}-{gd:02}"),
        "time": time,
        "zone": zone_text,
        "latitude": latitude,
        "longitude": longitude,
        "gender": gender,
    })))?;

    let jd = natal["jd"]
        .as_f64()
        .ok_or_else(|| ContractError::Engine("qizhengkin 儒略日缺失".into()))?;
    let chart_in = &natal["chart"];
    let solar_month = chart_in["solarMonth"]
        .as_i64()
        .ok_or_else(|| ContractError::Engine("qizhengkin 节气月缺失".into()))?;
    let hour_branch = chart_in["hourBranch"]
        .as_i64()
        .ok_or_else(|| ContractError::Engine("qizhengkin 时辰缺失".into()))?;
    let ming_gong_branch = chart_in["mingGongBranch"]
        .as_i64()
        .ok_or_else(|| ContractError::Engine("qizhengkin 命宫缺失".into()))?;

    // Follow webqizhengkinsrv: the day and hour switches are applied only
    // during 23:00. With lateZi=0, the hour follows the selected day pillar.
    let (after23, late_zi) = crate::shusuan_kinastro::day_boundary(v);
    let jd_for_day = jd + if hour == 23 && after23 { 1.0 } else { 0.0 };
    let jd_for_hour = if hour == 23 && late_zi { jd + 1.0 } else { jd_for_day };

    let shensha_raw = shensha::compute_shensha(
        year,
        solar_month,
        jd_for_day,
        hour_branch,
        timezone_value,
        Some(ming_gong_branch),
    );
    let mut bazi = shensha::get_bazi_stems_branches(
        year,
        solar_month,
        jd_for_day,
        hour_branch,
        timezone_value,
    );
    let bazi_hour = shensha::get_bazi_stems_branches(
        year,
        solar_month,
        jd_for_hour,
        hour_branch,
        timezone_value,
    );
    if let Some(obj) = bazi.as_object_mut() {
        obj.insert("hour_stem".into(), bazi_hour["hour_stem"].clone());
        obj.insert("hour_pillar".into(), bazi_hour["hour_pillar"].clone());
    }

    let raw_input = crate::mancy_reference_api::raw_input(v);
    let current_year = if let Some(input) = raw_input {
        crate::cetian_reference_api::integer(raw_option(input, "qizhengKinCurrentYear", "currentYear"))
    } else {
        v.options.get("qizhengKinCurrentYear").and_then(Value::as_i64)
    }.unwrap_or(today.0).max(1);
    let dasha_houses: Vec<dasha::DashaHouse> = natal["houses"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|house| dasha::DashaHouse {
            index: house["index"].as_i64().unwrap_or(0),
            branch: house["branch"].as_i64().unwrap_or(0),
            name: house["name"].as_str().unwrap_or("").to_string(),
        })
        .collect();
    let dasha_raw =
        dasha::compute_dasha(year, ming_gong_branch, gender, &dasha_houses, current_year);

    // 星曜：真实黄经/黄纬 + 真实地平高度角。
    let natal_planets = natal["planets"].as_array().cloned().unwrap_or_default();
    let planet_inputs: Vec<(String, f64, f64, bool)> = natal_planets
        .iter()
        .map(|planet| {
            (
                planet["name"].as_str().unwrap_or("").to_string(),
                planet["longitude"].as_f64().unwrap_or(0.0),
                planet["latitude"].as_f64().unwrap_or(0.0),
                planet["retrograde"].as_bool().unwrap_or(false),
            )
        })
        .collect();
    let kin_planets = engine(qizheng_kin::with_altitudes(
        jd,
        longitude,
        latitude,
        &planet_inputs,
    ))?;

    let mut planets: Vec<Value> = Vec::with_capacity(natal_planets.len());
    for (planet, kin) in natal_planets.iter().zip(kin_planets.iter()) {
        let longitude_value = planet["longitude"].as_f64().unwrap_or(0.0);
        let latitude_value = planet["latitude"].as_f64().unwrap_or(0.0);
        let sign_degree = planet["signDegree"].as_f64().unwrap_or(0.0);
        let mansion_name = planet["mansionNameTraditional"]
            .as_str()
            .unwrap_or_else(|| planet["mansionName"].as_str().unwrap_or(""));
        let mansion_degree = planet["mansionDegree"].as_f64().unwrap_or(0.0);
        let retrograde = planet["retrograde"].as_bool().unwrap_or(false);
        planets.push(display_safe(json!({
            "name": planet["name"],
            "longitude": longitude_value,
            "longitudeText": fmt_degree(longitude_value, 2),
            "latitude": latitude_value,
            "latitudeText": fmt_degree(latitude_value, 2),
            "signWestern": planet["signWestern"],
            "signChinese": planet["signChinese"],
            "signDegree": sign_degree,
            "signDegreeText": fmt_degree(sign_degree, 2),
            "element": planet["element"],
            "retrograde": retrograde,
            "status": if retrograde { "逆行" } else { "顺行" },
            "palaceIndex": planet["palaceIndex"],
            "mansionName": mansion_name,
            "mansionDegree": mansion_degree,
            "mansionText": format!("{mansion_name}{}", fmt_degree(mansion_degree, 2)),
            "signElement": planet["signElement"],
            "isQidu": qizheng_kin::is_qidu(longitude_value, mansion_name, mansion_degree),
            "altitude": kin.altitude,
            "altitudeText": fmt_degree(kin.altitude, 2),
        })));
    }

    let shensha_data = shensha_to_dict(&shensha_raw);
    let mut houses: Vec<Value> = Vec::with_capacity(12);
    for house in natal["houses"].as_array().into_iter().flatten() {
        let index = house["index"].as_i64().unwrap_or(0);
        let branch_name = house["branchName"].as_str().unwrap_or("");
        let house_planets: Vec<Value> = planets
            .iter()
            .filter(|planet| planet["palaceIndex"].as_i64() == Some(index))
            .cloned()
            .collect();
        let gods = shensha_data["branchMap"]
            .get(branch_name)
            .cloned()
            .unwrap_or_else(|| json!([]));
        houses.push(display_safe(json!({
            "index": index,
            "name": house["name"],
            "branch": house["branch"],
            "branchName": branch_name,
            "cusp": house["cusp"],
            "cuspText": house["cuspText"],
            "signWestern": house["signWestern"],
            "signChinese": house["signChinese"],
            "planets": house_planets,
            "shensha": gods,
        })));
    }

    let chart = display_safe(json!({
        "julianDay": jd,
        "ascendant": chart_in["ascendant"],
        "ascendantText": chart_in["ascendantText"],
        "midheaven": chart_in["midheaven"],
        "midheavenText": chart_in["midheavenText"],
        "liming": chart_in["liming"],
        "limingText": chart_in["limingText"],
        "solarMonth": solar_month,
        "hourBranch": hour_branch,
        "hourBranchName": chart_in["hourBranchName"],
        "mingGongBranch": ming_gong_branch,
        "mingGongBranchName": chart_in["mingGongBranchName"],
    }));
    let bazi = display_safe(bazi);

    let electional_days = if let Some(input) = raw_input {
        crate::cetian_reference_api::integer(raw_option(input, "qizhengKinElectionalDays", "electionalDays"))
            .unwrap_or(30).clamp(1, 60)
    } else {
        v.options.get("qizhengKinElectionalDays").and_then(Value::as_i64).unwrap_or(30)
    };
    let electional_criteria = if let Some(input) = raw_input {
        let value = raw_text(raw_option(input, "qizhengKinElectionalCriteria", "electionalCriteria"), "general");
        if electional::ACTIVITY_TYPES.iter().any(|(key, _, _, _)| *key == value) { value } else { "general".to_string() }
    } else {
        v.options.get("qizhengKinElectionalCriteria").and_then(Value::as_str).unwrap_or("general").to_string()
    };
    let electional_start = if let Some(input) = raw_input {
        raw_date(raw_option(input, "qizhengKinElectionalStartDate", "electionalStartDate"), &date)
    } else {
        v.options.get("qizhengKinElectionalStartDate").and_then(Value::as_str).unwrap_or(&date).to_string()
    };
    let (sy, sm, sd, _, _, _) = split_datetime(&electional_start, "00:00:00").ok_or(ContractError::InvalidInput)?;
    let (start_year,start_month,start_day)=vendor_greg_ymd(sy,sm,sd,0);
    let (end_year,end_month,end_day)=vendor_greg_ymd(sy,sm,sd,electional_days-1);
    let electional_raw = electional::find_auspicious_dates(
        start_year,
        start_month,
        start_day,
        end_year,
        end_month,
        end_day,
        timezone_value,
        &electional_criteria,
    );

    // 张果：按星曜所在宫位地支及排盘性别匹配。
    // 张果匹配必须用**原版星名**（太陽/太陰/紫氣…），不能用展示层简化后的名字；
    // palaceIndex 用契约层的宫位结果（与 natal 一致）。
    let planet_pairs: Vec<(String, i64)> = natal_planets
        .iter()
        .zip(planets.iter())
        .map(|(raw, shown)| {
            (
                raw["name"].as_str().unwrap_or("").to_string(),
                shown["palaceIndex"].as_i64().unwrap_or(-1),
            )
        })
        .collect();
    let house_pairs: Vec<(i64, i64)> = natal["houses"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|house| {
            (
                house["index"].as_i64().unwrap_or(0),
                house["branch"].as_i64().unwrap_or(0),
            )
        })
        .collect();
    let zhangguo_raw = zhangguo::compute_zhangguo(&planet_pairs, &house_pairs, gender);

    let ming_branch_name = chart_in["mingGongBranchName"].as_str().unwrap_or("");
    let ming_house = natal["houses"]
        .as_array()
        .into_iter()
        .flatten()
        .find(|house| house["branch"].as_i64() == Some(ming_gong_branch));
    let ming_planets: Vec<Value> = match ming_house {
        Some(house) => {
            let index = house["index"].as_i64().unwrap_or(0);
            planets
                .iter()
                .filter(|planet| planet["palaceIndex"].as_i64() == Some(index))
                .map(|planet| json!(display_text(planet["name"].as_str().unwrap_or(""))))
                .collect()
        }
        None => Vec::new(),
    };
    let ming_gong = json!({
        "branch": ming_branch_name,
        "house": ming_house
            .map(|house| display_text(house["name"].as_str().unwrap_or("")))
            .unwrap_or_default(),
        "planets": ming_planets,
        // 原版运行时缺少 `vendor/kinastro/七政.txt`，`_load_texts()` 为空 → items 恒空。
        "items": [],
    });

    // 流时：options 默认 `none`（与金标一致）；same/now/custom 走真实 Swiss transit。
    // custom 只带 `transitDate`（YYYY-MM-DD），时刻沿用本命时间（原版 transitTime
    // 缺省时同样回退到本命 datetime 的 hour/minute）。
    let transit_mode = if let Some(input) = raw_input {
        raw_text(raw_option(input, "qizhengKinTransitMode", "transitMode"), "none")
    } else {
        v.options.get("qizhengKinTransitMode").or_else(|| v.options.get("transitMode"))
            .and_then(Value::as_str).unwrap_or("none").to_string()
    };
    let transit_value = match transit_mode.as_str() {
        "none" => Value::Null,
        "same" => compute_transit_at(&date, &time, timezone_value)?,
        "now" => {
            let raw = engine(transit::compute_transit_now(timezone_value))?;
            transit_to_dict(&raw)
        }
        "custom" => {
            let (custom_date, custom_time) = if let Some(input) = raw_input {
                (raw_date(raw_option(input, "qizhengKinTransitDate", "transitDate"), &date),
                 raw_time(raw_option(input, "qizhengKinTransitTime", "transitTime"), &time))
            } else {
                (v.options.get("qizhengKinTransitDate").or_else(|| v.options.get("transitDate"))
                    .and_then(Value::as_str).unwrap_or(&date).to_string(),
                 v.options.get("qizhengKinTransitTime").and_then(Value::as_str).unwrap_or(&time).to_string())
            };
            compute_transit_at(&custom_date, &custom_time, timezone_value)?
        }
        _ if raw_input.is_some() => Value::Null,
        other => {
            return Err(ContractError::Engine(format!(
                "未知 transitMode: {other}（可选 none/same/now/custom）"
            )))
        }
    };

    let qizheng = json!({
        "chart": chart,
        "bazi": bazi,
        "planets": planets,
        "houses": houses,
        "shensha": shensha_data,
        "dasha": dasha_to_dict(&dasha_raw),
        "transit": transit_value,
        "electional": electional_to_dict(&electional_raw),
        "zhangguo": zhangguo_to_dict(&zhangguo_raw),
        "mansions": display_safe(qizheng_kin::mansion_systems(&kin_planets)),
        "mingGong": ming_gong,
    });

    let mut pan = json!({
        "source": "kinastro",
        "engine": "kinastro-qizheng",
        "technique": "qizheng",
        "title": "七政四余",
        "dateStr": date,
        "timeStr": time,
        "gender": if gender == "female" { "女" } else { "男" },
        "timezone": timezone_value,
        "timezoneText": utc_label(timezone_value),
        "latitude": latitude,
        "longitude": longitude,
        "latitudeText": fmt_degree(latitude, 4),
        "longitudeText": fmt_degree(longitude, 4),
        "location": "星阙地点",
        "qizheng": qizheng,
        "classics": kinastro_source_sections(
            "七政四余",
            "接入 kentang2017/kinastro 的七政四余天文计算、十二宫、神煞、张果星宗断语、年限大运与命宫解读。",
        ),
        "capabilities": {
            "inputs": [
                "date", "time", "timezone", "latitude", "longitude", "gender", "currentYear",
                "transitMode", "transitDate", "transitTime", "electionalStartDate",
                "electionalCriteria", "electionalDays"
            ],
            "outputs": [
                "sevenGovernors", "fourRemainders", "houses", "fourPillars", "shensha",
                "dasha", "transit", "zhangguoReadings", "mingGongInterpretation",
                "electionalDates", "twentyEightMansions"
            ],
            "transitModes": [
                {"value": "none", "label": "关闭"},
                {"value": "same", "label": "同刻"},
                {"value": "now", "label": "此刻"},
                {"value": "custom", "label": "自定"}
            ],
            "electionalCriteria": electional::ACTIVITY_TYPES
                .iter()
                .map(|(key, cn, _, _)| json!({"value": key, "label": cn}))
                .collect::<Vec<_>>(),
        },
    });
    crate::mancy_reference_api::apply_display_input(&mut pan, v);
    if let Some(input) = raw_input {
        let location = input.get("pos").filter(|value| crate::cetian_reference_api::truthy(value))
            .or_else(|| input.get("locationName").filter(|value| crate::cetian_reference_api::truthy(value)))
            .or_else(|| input.get("location"));
        pan["location"] = json!(raw_text(location, "星阙地点"));
        pan["dateStr"] = json!(raw_text(input.get("date"), &date).replace('/', "-"));
        pan["timeStr"] = json!(raw_text(input.get("time"), &time));
    }
    let sections = build_sections(&pan);
    pan["sections"] = Value::Array(sections);
    crate::shusuan_kinastro::annotate_day_boundary(&mut pan, v);
    pan["snapshot"] = json!(build_snapshot(&pan));
    Ok(pan)
}

/// 任意时刻的流时盘（原版 `compute_transit` + `_transit_to_dict`）。
pub fn compute_transit_at(date: &str, time: &str, timezone: f64) -> Result<Value, ContractError> {
    let (y, m, d, h, min, _) =
        split_datetime(date, time).ok_or_else(|| ContractError::Engine("时间非法".into()))?;
    let(gy,gm,gd)=vendor_greg_ymd(y,m,d,0);
    let raw = engine(transit::compute_transit(
        gy, gm, gd, h, min, timezone,
    ))?;
    Ok(transit_to_dict(&raw))
}

#[cfg(test)]
mod tests {
    #[test]
    fn v315_polar_charts_keep_angles_and_format_the_current_daxian() {
        // Four synthetic inputs replayed on the installed v3.15 Python endpoint.
        let cases = [
            ("1990-01-13", "12:07:00", "+01:00", 69.6492, 18.9553, 1, 299.1727469037364, 296.3622033890289,
             "财帛宫(子) · 限主土星 · 22–43 岁(2012–2033)"),
            ("1995-06-21", "00:30:00", "+02:00", 78.2232, 15.6267, 0, 8.1305270334841, 262.4582372154483,
             "兄弟宫(子) · 限主土星 · 19–40 岁(2014–2035)"),
            ("1990-01-13", "12:07:00", "+01:00", 67.0, 18.9553, 1, 105.29785553560723, 296.3622033890289,
             "财帛宫(午) · 限主太阳 · 25–43 岁(2015–2033)"),
            ("2000-12-21", "06:00:00", "+00:00", -75.0, 0.0, 1, 326.0669874414443, 180.1250637825442,
             "财帛宫(亥) · 限主木星 · 22–33 岁(2022–2033)"),
        ];
        for (date, time, zone, lat, lon, gender, ascendant, midheaven, current) in cases {
            let result = crate::mancy_reference_api::calculate_at("qizhengkin", &serde_json::json!({
                "date":date, "time":time, "zone":zone, "gpsLat":lat, "gpsLon":lon,
                "gender":gender, "qizhengKinCurrentYear":2026
            }), (2026, 11, 24)).expect("polar chart");
            let angles = &result["qizheng"]["chart"];
            for (field, expected) in [("ascendant", ascendant), ("midheaven", midheaven)] {
                assert!((angles[field].as_f64().unwrap() - expected).abs() < 1e-7, "{date}: {field}");
            }
            let year_section = result["sections"].as_array().unwrap().iter().find(|s| s["title"] == "年限").unwrap();
            let row = year_section["rows"].as_array().unwrap().iter().find(|r| r["label"] == "当前大限").unwrap();
            assert_eq!(row["value"], current, "{date} {lat}");
            assert!(result["snapshot"].as_str().unwrap().contains(&format!("当前大限：{current}")));
            assert!(result["qizheng"]["dasha"]["current"].is_object());
        }
    }

    /// 与 `rust/server-rs/tests/goldens/qizhengkin.json.gz` 全量逐字段比对。
    /// `today` 取金标录制年份（2026），原版 `current_year` 只影响大运/流年。
    #[test]
    fn golden_matches_original_bff() {
        crate::goldens::assert_kind("qizhengkin");
    }

    #[test]
    fn explicit_gps_precision_matches_current_qizheng_reference() {
        use serde_json::json;

        let params = json!({"date":"2024-06-21","time":"05:51:00","zone":"+10:00",
            "latitude":-33.87,"longitude":151.21,"gender":"female",
            "options":{"qizhengkinSex":"female","qizhengkinExactCoordinates":true,"qizhengKinCurrentYear":2026}});
        let request = json!({"kind":"qizhengkin","name":"Current Windows GPS","params":params});
        let actual = crate::calculate_legacy_at(&crate::validate(&request).unwrap(), (2026, 12, 3)).unwrap();
        let source = crate::mancy_reference_api::calculate_at("qizhengkin", &json!({
            "date":"2024-06-21","time":"05:51:00","zone":"+10:00","gpsLat":-33.87,"gpsLon":151.21,
            "gender":"female","qizhengKinCurrentYear":2026
        }), (2026, 12, 3)).unwrap();
        assert_eq!(actual["latitude"], -33.87);
        assert_eq!(actual["longitude"], 151.21);
        assert_eq!(actual["qizheng"]["chart"], source["qizheng"]["chart"]);
    }

    /// 契约 dispatch 已接：`calculate_legacy_at("qizhengkin")` 返回完整 11 段盘。
    #[test]
    fn dispatch_branch_returns_full_pan() {
        let validated = crate::validate(&serde_json::json!({
            "kind": "qizhengkin", "name": "t",
            "params": {"date":"1990-01-01","time":"12:00:00","zone":"+08:00",
                "latitude":39.9,"longitude":116.4,"gender":"male"}
        }))
        .expect("valid");
        let result = crate::calculate_legacy_at(&validated, (2026, 10, 19)).expect("pan");
        assert_eq!(result["technique"], serde_json::json!("qizheng"));
        let qz = &result["qizheng"];
        for key in [
            "chart",
            "bazi",
            "planets",
            "houses",
            "shensha",
            "dasha",
            "transit",
            "electional",
            "zhangguo",
            "mansions",
            "mingGong",
        ] {
            assert!(qz.get(key).is_some(), "缺少段 {key}");
        }
        assert_eq!(qz["dasha"]["periods"].as_array().unwrap().len(), 12);
        assert_eq!(qz["electional"]["ratedDates"].as_array().unwrap().len(), 30);
        assert_eq!(qz["zhangguo"]["patternCount"], serde_json::json!(128));
    }

    /// 流时盘真实计算路径（原版 `same` 模式）：同刻 11 曜黄经与本命一致。
    #[test]
    fn transit_same_mode_is_real_swiss() {
        let transit = super::compute_transit_at("1990-01-01", "12:00:00", 8.0).expect("transit");
        assert_eq!(transit["julianDay"], serde_json::json!(2447892.6666666665));
        assert_eq!(transit["planets"].as_array().unwrap().len(), 11);
        assert!(
            (transit["planets"][0]["longitude"].as_f64().unwrap() - 280.47443215639436).abs()
                < 1e-9
        );
    }

    /// 缺省段不得伪造：`transitMode` 默认 `none` → null。
    #[test]
    fn transit_is_null_by_default() {
        let validated = crate::validate(&serde_json::json!({
            "kind": "qizhengkin", "name": "t",
            "params": {"date":"1990-01-01","time":"12:00:00","zone":"+08:00",
                "latitude":39.9,"longitude":116.4,"gender":"male"}
        }))
        .expect("valid");
        let result = super::legacy(&validated, (2026, 10, 19)).expect("pan");
        assert!(result["qizheng"]["transit"].is_null());
        // 命宫解读源文件缺失 → 空数组，不得编造文本。
        assert_eq!(
            result["qizheng"]["mingGong"]["items"],
            serde_json::json!([])
        );
    }

    /// 新增可选 options 被白名单接受，custom 用 `transitDate` 实算（非伪造）。
    #[test]
    fn transit_option_custom_uses_requested_date() {
        let validated = crate::validate(&serde_json::json!({
            "kind": "qizhengkin", "name": "t",
            "params": {"date":"1990-01-01","time":"12:00:00","zone":"+08:00",
                "latitude":39.9,"longitude":116.4,"gender":"male",
                "options":{"transitMode":"custom","transitDate":"2026-10-08"}}
        }))
        .expect("options accepted");
        let result = super::legacy(&validated, (2026, 10, 19)).expect("pan");
        let transit = &result["qizheng"]["transit"];
        assert_eq!(transit["year"], serde_json::json!(2026));
        assert_eq!(transit["month"], serde_json::json!(10));
        assert_eq!(transit["day"], serde_json::json!(8));
        assert_eq!(transit["hour"], serde_json::json!(12));
        assert_eq!(transit["minute"], serde_json::json!(0));
        assert_eq!(transit["planets"].as_array().unwrap().len(), 11);
        let expected = super::compute_transit_at("2026-10-08", "12:00:00", 8.0).expect("real");
        assert_eq!(transit["julianDay"], expected["julianDay"]);
        assert_eq!(
            transit["planets"][0]["longitude"],
            expected["planets"][0]["longitude"]
        );
    }

    /// `same` 用本命同刻，输出 11 曜且与直接 transit 实算一致。
    #[test]
    fn transit_option_same_uses_natal_moment() {
        let validated = crate::validate(&serde_json::json!({
            "kind": "qizhengkin", "name": "t",
            "params": {"date":"1990-01-01","time":"12:00:00","zone":"+08:00",
                "latitude":39.9,"longitude":116.4,"gender":"male",
                "options":{"transitMode":"same"}}
        }))
        .expect("options accepted");
        let result = super::legacy(&validated, (2026, 10, 19)).expect("pan");
        let transit = &result["qizheng"]["transit"];
        assert_eq!(transit["julianDay"], serde_json::json!(2447892.6666666665));
        assert_eq!(transit["planets"].as_array().unwrap().len(), 11);
    }

    /// `now` 用当前真实 Swiss 星历（非固定夹具），返回 11 曜与当代儒略日。
    #[test]
    fn transit_option_now_uses_real_current_ephemeris() {
        let validated = crate::validate(&serde_json::json!({
            "kind": "qizhengkin", "name": "t",
            "params": {"date":"1990-01-01","time":"12:00:00","zone":"+08:00",
                "latitude":39.9,"longitude":116.4,"gender":"male",
                "options":{"transitMode":"now"}}
        }))
        .expect("options accepted");
        let result = super::legacy(&validated, (2026, 10, 19)).expect("pan");
        let transit = &result["qizheng"]["transit"];
        assert_eq!(transit["planets"].as_array().unwrap().len(), 11);
        let jd = transit["julianDay"].as_f64().expect("real julian day");
        assert!(jd > 2_460_000.0, "now 必须是当前真实星历，得到 JD {jd}");
        assert!(transit["year"].as_i64().unwrap() >= 2025);
    }

    /// 未列出的 options 仍按契约白名单拒绝（不静默吞参）。
    #[test]
    fn transit_options_are_whitelisted() {
        let rejected = crate::validate(&serde_json::json!({
            "kind": "qizhengkin", "name": "t",
            "params": {"date":"1990-01-01","time":"12:00:00","zone":"+08:00",
                "latitude":39.9,"longitude":116.4,"gender":"male",
                "options":{"transitMode":"custom","transitDate":"2026-10-08","bogus":1}}
        }));
        assert!(rejected.is_err());
        let bad_mode = crate::validate(&serde_json::json!({
            "kind": "qizhengkin", "name": "t",
            "params": {"date":"1990-01-01","time":"12:00:00","zone":"+08:00",
                "latitude":39.9,"longitude":116.4,"gender":"male",
                "options":{"transitMode":"sometimes"}}
        }));
        assert!(bad_mode.is_err());
    }
}
