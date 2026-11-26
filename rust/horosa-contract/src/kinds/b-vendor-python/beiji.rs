//! beiji（北极神数）BFF 契约：`webbeijisrv.py` + `vendor/kinastro/astro/beiji` 逐字移植。
//!
//! 2026-10-23 自 `crate::shusuan_kinastro` 按技法切出（B 类一技法一文件，落地记录见
//! `docs/parity/2026-10-23-b-split-landed.md`）。
//! 数据表 `BEIJI_CONSTS_JSON` / `BEIJI_VERSES_CSV` 留在 `crate::shusuan_kinastro`。

use crate::shusuan_kinastro::{ display_text, row, kinastro_source_sections, build_snapshot, gender_cn_java, timezone_to_float, utc_label, split_datetime, value_text, TIANGAN, DIZHI };
use crate::shusuan_kinastro::{BEIJI_CONSTS_JSON, BEIJI_VERSES_CSV};
use crate::{ContractError, Validated};
use serde_json::{ json, Map, Value };
use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

// ════════════════════════════════════════════════════════════════════
// beiji（北极神数）— `webbeijisrv.py` + `vendor/kinastro/astro/beiji`
// ════════════════════════════════════════════════════════════════════

fn beiji_consts() -> &'static Value {
    static CONSTS: OnceLock<Value> = OnceLock::new();
    CONSTS.get_or_init(|| serde_json::from_str(BEIJI_CONSTS_JSON).expect("beiji consts json"))
}

/// `TiaowenDatabase`：`代码 → 正文`（首次访问解析一次）。
fn beiji_verses() -> &'static HashMap<&'static str, &'static str> {
    static MAP: OnceLock<HashMap<&'static str, &'static str>> = OnceLock::new();
    MAP.get_or_init(|| {
        let mut map = HashMap::new();
        for line in BEIJI_VERSES_CSV.split('\n') {
            let mut parts = line.split('\t');
            let (Some(code), Some(text)) = (parts.next(), parts.next()) else {
                continue;
            };
            if code.is_empty() {
                continue;
            }
            map.insert(code, text);
        }
        map
    })
}

/// `TiaowenDatabase.get(code)`：命中返回正文，否则两种提示（相近代码用 Python list repr）。
fn beiji_db_get(code: &str) -> String {
    let verses = beiji_verses();
    let padded = format!("{:0>4}", code);
    if let Some(text) = verses.get(padded.as_str()) {
        return text.to_string();
    }
    let prefix: String = padded.chars().take(2).collect();
    let similar: Vec<&str> = BEIJI_VERSES_CSV
        .split('\n')
        .filter_map(|line| line.split('\t').next())
        .filter(|item| item.len() >= 2 && item.starts_with(&prefix))
        .take(3)
        .collect();
    if !similar.is_empty() {
        let repr = format!(
            "[{}]",
            similar
                .iter()
                .map(|item| format!("'{item}'"))
                .collect::<Vec<_>>()
                .join(", ")
        );
        return format!("【未找到代碼 {padded}】相近代碼示例：{repr}（請核對起盤計算）");
    }
    format!("【未找到代碼 {padded}】請確認條文庫是否完整或起盤是否正確。")
}

/// `get_hour_branch(hour)`。
fn beiji_hour_branch(hour: i64) -> String {
    let key = (hour.rem_euclid(24)).to_string();
    beiji_consts()["HOUR_TO_DIZHI"]
        .get(key)
        .and_then(Value::as_str)
        .unwrap_or("子")
        .to_string()
}

/// `compute_ke(hour, minute)`：时辰 8 刻，每刻 15 分。
fn beiji_compute_ke(hour: i64, minute: i64) -> i64 {
    let offset = if hour == 23 || hour % 2 == 1 {
        minute
    } else {
        60 + minute
    };
    (offset / 15 + 1).clamp(1, 8)
}

/// `get_year_ganzhi(year, month, day)`：**sxtwl `getYearGZ()` 口径**。
///
/// 反推自参考实现 + 金标 12 例钉死的两条性质：
/// 1. 年界是**立春**（b10 1912-02-12 在春节 02-18 之前，金标仍是壬子）；
/// 2. 立春按**日粒度**（b03 1984-02-04 的立春在当日 23:19，金标已是甲子）。
///
/// 因此实现为：`有效年 = 公历日 >= 当年立春日 ? 公历年 : 公历年-1`，再按 `(有效年-1984) mod 60`
/// 起干支（与参考实现 fallback 公式同源；立春日取自引擎的节气表，避免自算漂移）。
fn beiji_year_ganzhi(year: i64, month: i64, day: i64) -> (String, String) {
    let date = format!("{year:04}-{month:02}-{day:02}");
    let cal = horosa_bazi::bazi_lunar::compute_ui_calendar(&json!({
        "date": date,
        "time": "12:00:00",
        "zone": "+08:00",
        "timeAlg": 0,
        "after23NewDay": 0,
        "lateZiHourUseNextDay": 0,
    }))
    .ok();
    let lichun_day = cal
        .as_ref()
        .and_then(|value| value["jieQiTable"]["立春"].as_str())
        .map(|text| text.chars().take(10).collect::<String>());
    let effective_year = match lichun_day {
        Some(lichun) if date.as_str() < lichun.as_str() => year - 1,
        Some(_) => year,
        // 节气表缺失：退回引擎年柱（立春界、时刻粒度），保证不 panic。
        None => {
            return match cal
                .as_ref()
                .and_then(|value| value["pillars"]["year"].as_str())
                .map(|pillar| pillar.chars().collect::<Vec<char>>())
            {
                Some(chars) if chars.len() == 2 => {
                    (chars[0].to_string(), chars[1].to_string())
                }
                _ => {
                    let offset = (year - 1984).rem_euclid(60);
                    (
                        TIANGAN[(offset % 10) as usize].to_string(),
                        DIZHI[(offset % 12) as usize].to_string(),
                    )
                }
            };
        }
    };
    let offset = (effective_year - 1984).rem_euclid(60);
    (
        TIANGAN[(offset % 10) as usize].to_string(),
        DIZHI[(offset % 12) as usize].to_string(),
    )
}

/// `BeijiShenshu._get_col_index`：(月 + 日 + 时支索引 + 刻) % 8。
fn beiji_col_index(month: i64, day: i64, hour: i64, ke: i64) -> i64 {
    let branch = beiji_hour_branch(hour);
    let hour_idx = DIZHI
        .iter()
        .position(|item| *item == branch.as_str())
        .unwrap_or(0) as i64;
    (month + day + hour_idx + ke).rem_euclid(8)
}

/// `BeijiShenshu._make_code(palace, table, row_col)`。
fn beiji_make_code(palace: i64, table: i64, row_col: i64) -> String {
    format!("{palace}{table}{row_col:02}")
}

/// `BeijiShenshu._build_query_result(...)` → `_query_to_dict`。
/// 返回 `(展示版, asdict 原始版)`：原始版是 `json_safe(result)` 里的 dataclass 字段
/// （snake_case、繁体原样、`surname` 缺失为 null）。
fn beiji_query(
    query_type: &str,
    query_label: &str,
    palace: i64,
    table: i64,
    row_col: i64,
    surname: Option<&str>,
    extra: Value,
) -> (Value, Value) {
    let code = beiji_make_code(palace, table, row_col);
    let verse = beiji_db_get(&code);
    let palace_name = beiji_consts()["PALACE_INFO"][palace.to_string()]["name"]
        .as_str()
        .unwrap_or("")
        .to_string();
    let display = json!({
        "type": query_type,
        "label": display_text(query_label),
        "palaceCode": palace,
        "palaceName": display_text(&palace_name),
        "code": code,
        "verse": display_text(&verse),
        "surname": display_text(surname.unwrap_or("")),
        "extra": extra,
    });
    let raw = json!({
        "query_type": query_type,
        "query_label": query_label,
        "palace_code": palace,
        "palace_name": palace_name,
        "code": code,
        "verse": verse,
        "surname": match surname {
            Some(value) => json!(value),
            None => Value::Null,
        },
        "extra": extra,
    });
    (display, raw)
}

/// 查表：`TABLE[branch][col_idx]`（字符串表）。
fn beiji_table_str(table: &str, branch: &str, col: i64) -> String {
    beiji_consts()[table]
        .get(branch)
        .and_then(Value::as_array)
        .and_then(|items| items.get(col as usize))
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string()
}

/// 查表：`TABLE[branch][col_idx]`（数值表）。
fn beiji_table_i64(table: &str, branch: &str, col: i64) -> i64 {
    beiji_consts()[table]
        .get(branch)
        .and_then(Value::as_array)
        .and_then(|items| items.get(col as usize))
        .and_then(Value::as_i64)
        .unwrap_or(0)
}

pub fn beiji(v: &Validated) -> Result<Value, ContractError> {
    let date = v.params.get("date").and_then(Value::as_str).unwrap_or("");
    let time = v.params.get("time").and_then(Value::as_str).unwrap_or("");
    let (year, month, day, hour, minute, _second) =
        split_datetime(date, time).ok_or(ContractError::InvalidInput)?;
    let zone_text = v.params.get("zone").and_then(Value::as_str).unwrap_or("+08:00");
    let timezone_value = timezone_to_float(zone_text);
    let gender = match v.options.get("beijiSex").and_then(Value::as_str) {
        Some("female") => "女",
        Some("male") => "男",
        _ => gender_cn_java(v, "男"),
    };

    let auto_ke = beiji_compute_ke(hour, minute);
    let manual = v.options.get("beijiKeMode").and_then(Value::as_str) == Some("manual");
    let selected_ke = if manual { v.options.get("beijiKe").and_then(Value::as_i64).unwrap_or(auto_ke) } else { auto_ke };
    let ke_labels = beiji_consts()["KE_LABELS"].as_array().cloned().unwrap_or_default();
    let ke_label = ke_labels
        .get((selected_ke - 1).min(7) as usize)
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let auto_ke_label = ke_labels
        .get((auto_ke - 1).min(7) as usize)
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();

    let (year_stem, year_branch) = beiji_year_ganzhi(year, month, day);
    let year_shengxiao = beiji_consts()["DIZHI_SHENGXIAO"]
        .get(year_branch.as_str())
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let hour_branch = beiji_hour_branch(hour);
    let col_idx = beiji_col_index(month, day, hour, selected_ke);
    let year_idx = DIZHI
        .iter()
        .position(|item| *item == year_branch.as_str())
        .unwrap_or(0) as i64;
    let row = (year_idx % 8) + 1;
    let row_col = row * 10 + col_idx + 1;

    // calculate_all：9 个查询（顺序逐字）
    let mut queries: Vec<Value> = Vec::new();
    let mut raw_queries: Vec<Value> = Vec::new();
    macro_rules! push_query {
        ($call:expr) => {{
            let (display, raw) = $call;
            queries.push(display);
            raw_queries.push(raw);
        }};
    }
    // parents（乾宫表一，行=时支）
    push_query!(beiji_query(
        "parents",
        "父母屬相壽亡",
        1,
        1,
        beiji_table_i64("PARENTS_DIZHI_TABLE", &hour_branch, col_idx),
        None,
        json!({
            "hour_branch": hour_branch,
            "col_index": col_idx + 1,
            "year_stem": year_stem,
            "year_branch": year_branch,
            "shengxiao": year_shengxiao,
        }),
    ));
    // character（离宫表一）
    push_query!(beiji_query(
        "character",
        "性格特點",
        3,
        1,
        beiji_table_i64("CHARACTER_DIZHI_TABLE", &hour_branch, col_idx),
        None,
        json!({"hour_branch": hour_branch, "col_index": col_idx + 1}),
    ));
    // siblings（震宫表一，行=年支）
    let siblings_desc = beiji_table_str("SIBLINGS_COUNT_TABLE", &year_branch, col_idx);
    push_query!(beiji_query(
        "siblings",
        "兄弟姐妹人數",
        4,
        1,
        row_col,
        None,
        json!({
            "year_branch": year_branch,
            "siblings_desc": siblings_desc,
            "col_index": col_idx + 1,
        }),
    ));
    // first_wife（兑宫表六）
    let first_wife = beiji_table_str("FIRST_WIFE_TABLE", &year_branch, col_idx);
    push_query!(beiji_query(
        "first_wife_surname",
        "元配妻之姓氏",
        2,
        6,
        row_col,
        Some(&first_wife),
        json!({"year_branch": year_branch, "surname": first_wife}),
    ));
    // remarriage（离宫表八）
    let remarriage = beiji_table_str("REMARRIAGE_WIFE_TABLE", &year_branch, col_idx);
    push_query!(beiji_query(
        "remarriage_wife_surname",
        "再婚後妻姓氏",
        3,
        8,
        row_col,
        Some(&remarriage),
        json!({"year_branch": year_branch, "surname": remarriage}),
    ));
    // wealth（巽宫表一）
    push_query!(beiji_query(
        "wealth",
        "財運",
        5,
        1,
        row_col,
        None,
        json!({"year_branch": year_branch, "col_index": col_idx + 1}),
    ));
    // career（震宫表二）
    push_query!(beiji_query(
        "career",
        "官運仕途",
        4,
        2,
        row_col,
        None,
        json!({"year_branch": year_branch, "col_index": col_idx + 1}),
    ));
    // children（乾宫表五）
    push_query!(beiji_query(
        "children",
        "子息",
        1,
        5,
        row_col,
        None,
        json!({"year_branch": year_branch, "col_index": col_idx + 1}),
    ));
    // health（震宫表三）
    push_query!(beiji_query(
        "health",
        "健康疾病",
        4,
        3,
        row_col,
        None,
        json!({"year_branch": year_branch, "col_index": col_idx + 1}),
    ));

    // calculate_dayun：8 步
    let yinyang = beiji_consts()["TIANGAN_YINYANG"]
        .get(year_stem.as_str())
        .and_then(Value::as_str)
        .unwrap_or("陽");
    let forward = (yinyang == "陽" && gender == "男") || (yinyang == "陰" && gender == "女");
    let direction = if forward { "順" } else { "逆" };
    let stem_idx = TIANGAN
        .iter()
        .position(|item| *item == year_stem.as_str())
        .unwrap_or(0) as i64;
    let branch_idx = DIZHI
        .iter()
        .position(|item| *item == year_branch.as_str())
        .unwrap_or(0) as i64;
    let mut dayun: Vec<Value> = Vec::new();
    for step in 0..8i64 {
        let ds_idx = if forward {
            (stem_idx + step + 1).rem_euclid(10)
        } else {
            (stem_idx - step - 1).rem_euclid(10)
        };
        let db_idx = if forward {
            (branch_idx + step + 1).rem_euclid(12)
        } else {
            (branch_idx - step - 1).rem_euclid(12)
        };
        let stem_branch = format!(
            "{}{}",
            TIANGAN[ds_idx as usize],
            DIZHI[db_idx as usize]
        );
        let start_age = step * 10 + 1;
        let end_age = start_age + 9;
        let dayun_row_col = (step + 1) * 10 + col_idx + 1;
        let code = beiji_make_code(1, 2, dayun_row_col);
        let verse = beiji_db_get(&code);
        dayun.push(json!({
            "index": step + 1,
            "stemBranch": display_text(&stem_branch),
            "direction": display_text(direction),
            "startAge": start_age,
            "endAge": end_age,
            "palace": 1,
            "code": code,
            "verse": display_text(&verse),
        }));
    }

    let col_indices: Vec<i64> = queries
        .iter()
        .filter_map(|item| item["extra"]["col_index"].as_i64())
        .collect();
    let family_types = ["parents", "siblings", "first_wife_surname", "remarriage_wife_surname", "children"];
    let fortune_types = ["character", "wealth", "career", "health"];
    let family: Vec<Value> = queries
        .iter()
        .filter(|item| family_types.contains(&item["type"].as_str().unwrap_or("")))
        .cloned()
        .collect();
    let fortune: Vec<Value> = queries
        .iter()
        .filter(|item| fortune_types.contains(&item["type"].as_str().unwrap_or("")))
        .cloned()
        .collect();

    let mut search = Map::new();
    let lookup: String = v.options.get("beijiLookupCode").and_then(Value::as_str).unwrap_or("")
        .chars().filter(char::is_ascii_digit).take(4).collect();
    if lookup.len() == 4 {
        search.insert("lookup".into(), json!({"code":lookup,"verse":display_text(&beiji_db_get(&lookup))}));
    }
    let keyword = v.options.get("beijiKeyword").and_then(Value::as_str).unwrap_or("").trim();
    if keyword.chars().count() >= 2 {
        let display_keyword = display_text(keyword);
        let mut seen = HashSet::new();
        let matches: Vec<Value> = BEIJI_VERSES_CSV.lines().filter_map(|line| {
            let (code, _) = line.split_once('\t')?;
            if !seen.insert(code) { return None; }
            let verse = *beiji_verses().get(code)?;
            let shown = display_text(verse);
            if verse.contains(keyword) {
                Some(json!({"code":code,"verse":shown}))
            } else { None }
        }).collect();
        let count = matches.len();
        search.insert("keyword".into(), json!(display_keyword));
        search.insert("count".into(), json!(count));
        search.insert("results".into(), json!(matches.into_iter().take(20).collect::<Vec<_>>()));
        search.insert("truncated".into(), json!(count > 20));
    }

    let beiji_obj = json!({
        "yearStem": display_text(&year_stem),
        "yearBranch": display_text(&year_branch),
        "yearShengxiao": display_text(&year_shengxiao),
        "hourBranch": display_text(&hour_branch),
        "keValue": selected_ke,
        "keLabel": display_text(&ke_label),
        "keMode": if manual { "manual" } else { "auto" },
        "keModeLabel": if manual { "手动指定" } else { "自动换算" },
        "autoKeValue": auto_ke,
        "autoKeLabel": display_text(&auto_ke_label),
        "colIndex": col_indices.first().copied().map(|value| json!(value)).unwrap_or_else(|| json!("")),
        "queries": queries,
        "queryGroups": {"family": family, "fortune": fortune},
        "dayun": dayun,
        "search": search,
        "verseCount": beiji_verses().len(),
    });

    let mut pan = json!({
        "source": "kinastro",
        "engine": "kinastro-beiji",
        "technique": "beiji",
        "title": "北极神数",
        "dateStr": date,
        "timeStr": time,
        "gender": gender,
        "timezone": timezone_value,
        "timezoneText": utc_label(timezone_value),
        "beiji": beiji_obj,
        "classics": kinastro_source_sections(
            "北极神数",
            "接入 kinastro 的北极神数，以出生年、月、日、时、刻与性别推定年干支、时辰、九项条文查询与八步大运。"
        ),
        "capabilities": beiji_capabilities(),
    });
    // `raw` 是 BeijiResult dataclass 的 asdict（含 birth_input / year_stem / queries / …）
    pan["beiji"]["raw"] = json!({
        "birth_input": {
            "year": year,
            "month": month,
            "day": day,
            "hour": hour,
            "minute": minute,
            "gender": gender,
            "ke": selected_ke,
        },
        "year_stem": year_stem,
        "year_branch": year_branch,
        "year_shengxiao": year_shengxiao,
        "hour_branch": hour_branch,
        "ke_label": ke_label,
        "ke_value": selected_ke,
        "queries": raw_queries,
    });
    crate::mancy_reference_api::apply_display_input(&mut pan, v);
    let sections = beiji_sections(&pan);
    pan["sections"] = sections;
    pan["snapshot"] = json!(build_snapshot(&pan));
    Ok(pan)
}

/// `webbeijisrv` 的 capabilities 组装。
fn beiji_capabilities() -> Value {
    let ke_options: Vec<Value> = beiji_consts()["KE_LABELS"]
        .as_array()
        .cloned()
        .unwrap_or_default()
        .iter()
        .enumerate()
        .map(|(index, label)| {
            json!({
                "value": (index + 1).to_string(),
                "label": display_text(label.as_str().unwrap_or("")),
            })
        })
        .collect();
    json!({
        "inputs": ["date", "time", "timezone", "gender", "keMode", "ke", "lookupCode", "keyword"],
        "outputs": ["yearStemBranch", "hourBranch", "ke", "queryResults", "dayun", "verseLibrary", "lookup", "search"],
        "keOptions": ke_options,
    })
}

/// `webbeijisrv._build_sections(pan)`。
fn beiji_sections(pan: &Value) -> Value {
    let beiji_obj = &pan["beiji"];
    let queries = beiji_obj["queries"].as_array().cloned().unwrap_or_default();
    let dayun = beiji_obj["dayun"].as_array().cloned().unwrap_or_default();
    let family_types = ["parents", "siblings", "first_wife_surname", "remarriage_wife_surname", "children"];
    let fortune_types = ["character", "wealth", "career", "health"];
    let query_rows = |items: &[Value]| -> Vec<Value> {
        let mut rows: Vec<Value> = Vec::new();
        for item in items {
            let detail = [
                format!("{}宫", value_text(&item["palaceName"])),
                format!("码 {}", value_text(&item["code"])),
                if value_text(&item["surname"]).is_empty() {
                    String::new()
                } else {
                    format!("姓 {}", value_text(&item["surname"]))
                },
            ];
            let joined = detail
                .iter()
                .filter(|part| !part.is_empty())
                .cloned()
                .collect::<Vec<_>>()
                .join(" · ");
            rows.push(row(&value_text(&item["label"]), &json!(joined)));
            rows.push(row(
                &format!("{}断语", value_text(&item["label"])),
                &item["verse"],
            ));
        }
        rows
    };
    let family: Vec<Value> = queries
        .iter()
        .filter(|item| family_types.contains(&item["type"].as_str().unwrap_or("")))
        .cloned()
        .collect();
    let fortune: Vec<Value> = queries
        .iter()
        .filter(|item| fortune_types.contains(&item["type"].as_str().unwrap_or("")))
        .cloned()
        .collect();
    let dayun_rows: Vec<Value> = dayun
        .iter()
        .map(|item| {
            row(
                &format!(
                    "第{}运 {}-{}岁",
                    value_text(&item["index"]),
                    value_text(&item["startAge"]),
                    value_text(&item["endAge"])
                ),
                &json!(format!(
                    "{} · {}行 · 码 {} · {}",
                    value_text(&item["stemBranch"]),
                    value_text(&item["direction"]),
                    value_text(&item["code"]),
                    value_text(&item["verse"])
                )),
            )
        })
        .collect();
    let mut sections = json!([
        {"title": "起盘", "rows": [
            row("起盘时间", &json!(format!(
                "{} {}",
                crate::mancy_reference_api::display_value(&pan["dateStr"]),
                crate::mancy_reference_api::display_value(&pan["timeStr"])
            ).trim())),
            row("性别", &pan["gender"]),
            row("时区", &pan["timezoneText"]),
            row("刻法", &beiji_obj["keModeLabel"]),
            row("刻", &json!(format!(
                "{}（{}）",
                value_text(&beiji_obj["keValue"]),
                value_text(&beiji_obj["keLabel"])
            ))),
        ]},
        {"title": "年时", "rows": [
            row("年干", &beiji_obj["yearStem"]),
            row("年支", &beiji_obj["yearBranch"]),
            row("生肖", &beiji_obj["yearShengxiao"]),
            row("时辰", &json!(format!("{}时", value_text(&beiji_obj["hourBranch"])))),
        ]},
        {"title": "条文索引", "rows": [
            row("条文库", &beiji_obj["verseCount"]),
            row("查询数", &json!(queries.len())),
            row("大运数", &json!(dayun.len())),
            row("列号", &beiji_obj["colIndex"]),
        ]},
        {"title": "家亲", "rows": query_rows(&family)},
        {"title": "财官性情", "rows": query_rows(&fortune)},
        {"title": "大运", "rows": dayun_rows},
        {"title": "完整条文", "rows": query_rows(&queries)},
    ]);
    let items = sections.as_array_mut().expect("sections array");
    if beiji_obj["keMode"] == "manual" {
        items[0]["rows"].as_array_mut().expect("rows array").push(row("自动刻", &json!(format!(
            "{}（{}）", value_text(&beiji_obj["autoKeValue"]), value_text(&beiji_obj["autoKeLabel"])
        ))));
    }
    let search = &beiji_obj["search"];
    let mut search_rows = Vec::new();
    if let Some(lookup) = search.get("lookup") {
        search_rows.push(row(&format!("代碼 {}", value_text(&lookup["code"])), &lookup["verse"]));
    }
    if let Some(keyword) = search.get("keyword") {
        search_rows.push(row("关键词", keyword));
        search_rows.push(row("命中数", &search["count"]));
        for item in search["results"].as_array().into_iter().flatten() {
            search_rows.push(row(&format!("码 {}", value_text(&item["code"])), &item["verse"]));
        }
    }
    if !search_rows.is_empty() {
        items.insert(4, json!({"title":"条文检索","rows":search_rows}));
    }
    sections
}

#[cfg(test)]
mod tests {
    #[test]
    fn beiji_golden() {
        crate::goldens::assert_kind("beiji");
    }
}
