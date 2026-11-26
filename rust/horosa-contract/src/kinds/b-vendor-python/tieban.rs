//! `tieban`（铁板神数）BFF 契约：`/tieban/pan` 旧 Python 端点逐字移植。
//!
//! ## 旧源码 provenance（唯一真源，逐行对照）
//!
//! 根：`.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/project/`
//!
//! - `astropy/websrv/webtiebansrv.py`（整个文件，15471B）——本文件逐段对应：
//!   - 常量区 `METHOD_OPTIONS` / `GANZHI_STEMS` / `GANZHI_BRANCHES` / `PALACE_ORDER`
//!   - `_normalize_ganzhi` / `_ganzhi_obj` / `_method_label` / `_year_dt` / `_verse_text`
//!   - `_palace_rows` / `_palace_map_rows` / `_verse_meta_rows` / `_db_info_rows` / `_dayun_rows`
//!   - `_build_sections`（10 段的构造顺序与文案）
//!   - 端点函数 `pan`（`dateStr`/`timeStr`/`gender`/`method`/`startAge`/`dayunSteps`/
//!     `pillarOverride`/`pillars`/`tieban`/`classics`/`capabilities`/`sections`/`snapshot` 键序）
//! - `astropy/websrv/kentang/kinastro_common.py`：`clean_text` / `row` / `display_text` /
//!   `build_snapshot` / `kinastro_source_sections` / `gender_cn` / `parse_datetime`
//!   （这些已由 [`super::shusuan_kinastro`] 逐字移植，此处直接复用，不重写）
//! - 算法本体在独立 crate `kintieban`（`rust/kintieban/src/lib.rs` 头部列了 tieban_calculator.py
//!   / kunji_full_structure.py / tieban_diviner.py 的行号 provenance）。
//!
//! ## 旧缺陷保真（金标已锁死，不得"修好"）
//!
//! - 未显式提供 `tiebanSex` 的旧 Java 契约沿用 `gender_cn_java` 的默认值；
//!   工作台和 AI 挂载传 `tiebanSex` 时按真实性别起盘。
//! - `_palace_rows` 的 `meta` 用 `clean_text`（**不转简体**）拼接，且对 list 取 Python `str()`
//!   表示 → `兄弟、['十人']`；宫位主值才走 `display_text`（简繁体混合输出）。
//! - `result.verse_data` 被十二宫循环覆盖成「父母宮」那条（循环内变量复用），`verse` 取覆盖前值。
//! - `tiaowen_text` 只取 `tiaowen_data["text"]`（`is_blank` 不影响展示）。
//!
use crate::shusuan_kinastro::{
    authoritative_pillars, build_snapshot, clean_text, display_text, gender_cn_java,
    kinastro_source_sections, row,
};
use crate::{ContractError, Validated};
use kintieban::{BirthInput, Gz, BRANCHES, STEMS};
use serde_json::{json, Map, Value};
use std::collections::HashMap;

#[path = "tieban_suanpan.rs"]
mod suanpan;

/// `METHOD_OPTIONS`（webtiebansrv.py 常量区）
const METHOD_OPTIONS: [(&str, &str); 2] = [("kunji", "扣入法"), ("suanpan", "算盘打数")];
/// `PALACE_ORDER`（简体「宫」，展示层用；算法层用繁体「宮」，见 kintieban::PALACE_NAMES）
const PALACE_ORDER: [&str; 12] = [
    "命宫", "兄弟宫", "夫妻宫", "子女宫", "财帛宫", "疾厄宫", "迁移宫", "交友宫", "官禄宫", "田宅宫",
    "福德宫", "父母宫",
];
/// `CLASSICS_DESCRIPTION`（端点内联文案，逐字）
const CLASSICS_DESCRIPTION: &str =
    "接入 kinastro 的铁板神数扣入法与算盘打数，两法均保留四柱、条文、大运与六亲佐证输入。";
/// `capabilities.inputs` / `capabilities.outputs`（端点内联，逐字）
const CAP_INPUTS: [&str; 17] = [
    "date",
    "time",
    "gender",
    "method",
    "startAge",
    "dayunSteps",
    "yearGz",
    "monthGz",
    "dayGz",
    "hourGz",
    "fatherBirthYear",
    "fatherDeathYear",
    "motherBirthYear",
    "motherDeathYear",
    "siblingsInfo",
    "maritalStatus",
    "childrenInfo",
];
const CAP_OUTPUTS: [&str; 7] = [
    "fourPillars",
    "kunji",
    "suanpan",
    "tiaowen",
    "palaceVerses",
    "dayun",
    "witness",
];

/// `to_int(value, default)`（kinastro_common）：bool 视为整数、字符串去空白后解析。
fn to_int(value: Option<&Value>, default: i64) -> i64 {
    match value {
        None | Some(Value::Null) => default,
        Some(Value::Bool(b)) => i64::from(*b),
        Some(Value::Number(n)) => n.as_i64().unwrap_or_else(|| n.as_f64().map(|f| f as i64).unwrap_or(default)),
        Some(Value::String(s)) => s.trim().parse::<i64>().unwrap_or(default),
        Some(_) => default,
    }
}

/// Python 真值语义（用于 `_verse_meta_rows` / `_palace_rows` 的 `if value:` 判据）。
fn truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64().unwrap_or(0.0) != 0.0,
        Value::String(s) => !s.is_empty(),
        Value::Array(items) => !items.is_empty(),
        Value::Object(map) => !map.is_empty(),
    }
}

/// Python `str(value)`（只覆盖本端点会用到的标量与 list；用于复刻旧缺陷 `['十人']`）。
fn py_str(value: &Value) -> String {
    match value {
        Value::String(s) => s.clone(),
        Value::Array(items) => {
            let body: Vec<String> = items
                .iter()
                .map(|item| match item {
                    Value::String(s) => format!("'{}'", s.replace('\\', "\\\\").replace('\'', "\\'")),
                    other => other.to_string(),
                })
                .collect();
            format!("[{}]", body.join(", "))
        }
        Value::Null => "None".to_string(),
        Value::Bool(true) => "True".to_string(),
        Value::Bool(false) => "False".to_string(),
        other => other.to_string(),
    }
}

/// `clean_text` 的 str() 变体：非字符串走 [`py_str`]（Python `str(value).strip()`）。
fn clean_text_py(value: Option<&Value>, default: &str) -> String {
    match value {
        None | Some(Value::Null) => default.to_string(),
        Some(v) => {
            let text = py_str(v);
            let trimmed = text.trim();
            if trimmed.is_empty() {
                default.to_string()
            } else {
                trimmed.to_string()
            }
        }
    }
}

/// `parse_datetime(data)`（kinastro_common）：date/time 文本优先，失败退回数值栏并夹取。
fn parse_datetime(params: &Value) -> (i64, i64, i64, i64, i64, i64) {
    let date_text = clean_text(params.get("date"), "").replace('/', "-");
    let time_text = clean_text(params.get("time"), "");
    if let Some(parts)=crate::shusuan_kinastro::split_datetime(&date_text,&time_text){return parts;}
    let mut hms = (0i64, 0i64, 0i64);
    let time_parts: Vec<&str> = time_text.split(':').collect();
    if time_parts.len() >= 2 {
        let h = time_parts[0].trim().parse::<i64>().unwrap_or(0);
        let mi = time_parts[1].trim().parse::<i64>().unwrap_or(0);
        let s = time_parts
            .get(2)
            .and_then(|x| x.trim().parse::<i64>().ok())
            .unwrap_or(0);
        hms = (h, mi, s);
    }
    if !date_text.is_empty() {
        let date_parts: Vec<&str> = date_text.split('-').collect();
        if date_parts.len() == 3 {
            let parsed = (
                date_parts[0].trim().parse::<i64>(),
                date_parts[1].trim().parse::<i64>(),
                date_parts[2].trim().parse::<i64>(),
            );
            if let (Ok(y), Ok(m), Ok(d)) = parsed {
                if (1..=12).contains(&m) && (1..=31).contains(&d) && (0..=23).contains(&hms.0) {
                    return (y, m, d, hms.0, hms.1, hms.2);
                }
            }
        }
    }
    // 数值栏回退：year 缺省 2025，其余夹到合法区间
    let year = to_int(params.get("year"), 2025);
    let month = to_int(params.get("month"), 1).clamp(1, 12);
    let day = to_int(params.get("day"), 1).clamp(1, 31);
    let hour = to_int(params.get("hour"), 0).clamp(0, 23);
    let minute = to_int(params.get("minute"), 0).clamp(0, 59);
    let second = to_int(params.get("second"), 0).clamp(0, 59);
    (year, month, day, hour, minute, second)
}

/// `_normalize_ganzhi(value, fallback)`：两字且干支表命中才采用，否则回退。
fn normalize_ganzhi(value: Option<&Value>, fallback: &str) -> String {
    let text = clean_text(value, "");
    let chars: Vec<char> = text.chars().collect();
    if chars.len() == 2 {
        let stem_ok = STEMS.iter().any(|s| s.chars().next() == Some(chars[0]));
        let branch_ok = BRANCHES.iter().any(|b| b.chars().next() == Some(chars[1]));
        if stem_ok && branch_ok {
            return text;
        }
    }
    fallback.to_string()
}

/// 干支文本 → [`Gz`]（`_ganzhi_obj`：取前两字，且已由 [`normalize_ganzhi`] 校验）。
fn ganzhi_obj(text: &str) -> Gz {
    let chars: Vec<char> = text.chars().collect();
    let stem = STEMS
        .iter()
        .position(|s| s.chars().next() == Some(*chars.first().unwrap_or(&'甲')))
        .unwrap_or(0);
    let branch = BRANCHES
        .iter()
        .position(|b| b.chars().next() == Some(*chars.get(1).unwrap_or(&'子')))
        .unwrap_or(0);
    Gz::new(stem, branch)
}

/// `_method_label(method)`
fn method_label(method: &str) -> &'static str {
    METHOD_OPTIONS
        .iter()
        .find(|(value, _)| *value == method)
        .map(|(_, label)| *label)
        .unwrap_or("扣入法")
}

/// `_year_dt(value)`：超出 Python `datetime` 年份范围时返回 `None`，佐证仍回显原值。
fn year_param(params: &Value, key: &str) -> Option<i64> {
    let year = to_int(params.get(key), 0);
    (1..=9999).contains(&year).then_some(year)
}

/// `_verse_text(value)`：dict 取 `text`/`verse`/`content`/`raw_key` 首个非空，否则 str()。
fn verse_text(value: &Value) -> String {
    if !truthy(value) {
        return String::new();
    }
    if let Some(obj) = value.as_object() {
        for key in ["text", "verse", "content", "raw_key"] {
            if let Some(v) = obj.get(key) {
                if truthy(v) {
                    return clean_text(Some(v), "");
                }
            }
        }
        return clean_text(None, "");
    }
    clean_text(Some(value), "")
}

/// 取字段的 Python `str()`（缺省 `""`），用于 `f"{raw.get('branch','')}｜…"`。
fn field_str(obj: &Value, key: &str) -> String {
    match obj.get(key) {
        Some(Value::Null) | None => String::new(),
        Some(v) => py_str(v),
    }
}

/// `_palace_rows(palace_verses)`：十二宫条文行（含旧缺陷 `meta`）
fn palace_rows(palace_verses: &Value) -> Vec<Value> {
    let empty = json!({});
    let source = palace_verses.as_object();
    let normalized: HashMap<String, Value> = source
        .map(|map| {
            map.iter()
                .map(|(key, value)| (display_text(key), value.clone()))
                .collect()
        })
        .unwrap_or_default();
    let mut rows = Vec::new();
    for palace in PALACE_ORDER {
        let raw = source
            .and_then(|map| map.get(palace))
            .filter(|v| truthy(v))
            .or_else(|| {
                let traditional = palace.replace('宫', "宮");
                source
                    .and_then(|map| map.get(&traditional))
                    .filter(|v| truthy(v))
            })
            .or_else(|| normalized.get(palace).filter(|v| truthy(v)))
            .cloned()
            .unwrap_or_else(|| empty.clone());
        if !truthy(&raw) {
            continue;
        }
        // meta 收集：category / tags 原值真值才收，join 用 clean_text（不转简体）
        let mut meta: Vec<String> = Vec::new();
        for key in ["category", "tags"] {
            if let Some(v) = raw.get(key) {
                if truthy(v) {
                    meta.push(clean_text_py(Some(v), ""));
                }
            }
        }
        let meta_text = meta
            .iter()
            .filter(|item| !item.is_empty())
            .cloned()
            .collect::<Vec<_>>()
            .join("、");
        let text = format!(
            "{}｜{}｜{}",
            field_str(&raw, "branch"),
            field_str(&raw, "number"),
            field_str(&raw, "verse")
        );
        let mut entry = row(palace, &json!(text));
        if let Value::Object(map) = &mut entry {
            map.insert("meta".to_string(), json!(meta_text));
        }
        rows.push(entry);
    }
    rows
}

/// `_palace_map_rows(palaces)`：十二宫地支行
fn palace_map_rows(palaces: &Value) -> Vec<Value> {
    let source = palaces.as_object();
    let normalized: HashMap<String, Value> = source
        .map(|map| {
            map.iter()
                .map(|(key, value)| (display_text(key), value.clone()))
                .collect()
        })
        .unwrap_or_default();
    let mut rows = Vec::new();
    for palace in PALACE_ORDER {
        let raw = source
            .and_then(|map| map.get(palace))
            .filter(|v| truthy(v))
            .or_else(|| {
                let traditional = palace.replace('宫', "宮");
                source
                    .and_then(|map| map.get(&traditional))
                    .filter(|v| truthy(v))
            })
            .or_else(|| normalized.get(palace).filter(|v| truthy(v)))
            .cloned()
            .unwrap_or(Value::Null);
        if truthy(&raw) {
            rows.push(row(palace, &raw));
        }
    }
    rows
}

/// `_verse_meta_rows(title, verse_data)`：编号 / 分类 / 标签（原值真值才出行）
fn verse_meta_rows(title: &str, verse_data: &Value) -> Vec<Value> {
    let Some(obj) = verse_data.as_object() else {
        return Vec::new();
    };
    let mut rows = Vec::new();
    for (suffix, key) in [("编号", "number"), ("分类", "category"), ("标签", "tags")] {
        if let Some(value) = obj.get(key) {
            if truthy(value) {
                rows.push(row(&format!("{title}{suffix}"), value));
            }
        }
    }
    rows
}

/// `_db_info_rows(stats)`
fn db_info_rows(stats: &Value) -> Vec<Value> {
    let Some(obj) = stats.as_object() else {
        return Vec::new();
    };
    if obj.is_empty() {
        return Vec::new();
    }
    let mut rows = Vec::new();
    if let Some(total) = obj.get("total") {
        if !total.is_null() {
            rows.push(row("条文总数", total));
        }
    }
    for (label, key) in [
        ("数据文件", "data_file"),
        ("五部", "departments"),
        ("五部分布", "by_department"),
    ] {
        if let Some(value) = obj.get(key) {
            if truthy(value) {
                rows.push(row(label, value));
            }
        }
    }
    rows
}

/// `_dayun_rows(dayun)`：`{age}岁 → 条文 {条文号}｜{条文文本}`
fn dayun_rows(dayun: &Value) -> Vec<Value> {
    let Some(items) = dayun.as_array() else {
        return Vec::new();
    };
    let mut rows = Vec::new();
    for item in items {
        if item.is_object() {
            let age_key = if item.get("age").is_some_and(|v| !v.is_null()) { "age" } else { "dayun_number" };
            let number_key = if item.get("tiaowen_number").is_some_and(|v| !v.is_null()) { "tiaowen_number" } else { "total_number" };
            let label = format!("{}岁", field_str(item, age_key));
            let number = field_str(item, number_key);
            let verse = verse_text(item.get("tiaowen").unwrap_or(&Value::Null));
            let text = if number.trim().is_empty() {
                verse
            } else {
                format!("条文 {}｜{verse}", number.trim())
            };
            rows.push(row(&label, &json!(text)));
        }
    }
    rows
}

fn section(title: &str, rows: Vec<Value>) -> Value {
    json!({ "title": title, "rows": rows })
}

/// `_build_sections(pan)`（webtiebansrv.py）：10 段的构造顺序与文案逐字。
fn build_sections(pan: &Value) -> Vec<Value> {
    let tieban = &pan["tieban"];
    let kunji = &tieban["kunji"];
    let date_str = crate::mancy_reference_api::display_value(&pan["dateStr"]);
    let time_str = crate::mancy_reference_api::display_value(&pan["timeStr"]);
    let mut sections = Vec::new();

    // ① 起盘
    sections.push(section(
        "起盘",
        vec![
            row("起盘时间", &json!(format!("{date_str} {time_str}").trim())),
            row("性别", &pan["gender"]),
            row("算法", &tieban["methodLabel"]),
            row(
                "四柱来源",
                &json!(if pan["pillarOverride"].as_bool().unwrap_or(false) {
                    "手动覆写"
                } else {
                    "自动换算"
                }),
            ),
            row("起运年龄", &pan["startAge"]),
            row("大运步数", &pan["dayunSteps"]),
        ],
    ));

    // ② 四柱
    let mut pillar_rows = Vec::new();
    if let Some(items) = pan["pillars"].as_array() {
        for item in items {
            pillar_rows.push(row(item["label"].as_str().unwrap_or(""), &item["ganzhi"]));
        }
    }
    sections.push(section("四柱", pillar_rows));

    if tieban["method"] == "suanpan" {
        let suanpan = &tieban["suanpan"];
        sections.push(section("算盘定部", vec![
            row("纳音", &suanpan["nayin"]), row("五部", &suanpan["department"]),
            row("天干合计", &suanpan["stem_sum"]), row("地支合计", &suanpan["branch_sum"]),
            row("岁君加数", &suanpan["suijun_add"]), row("算盘总数", &suanpan["total_number"]),
        ]));
        sections.push(section("条文", vec![
            row("条文编号", &suanpan["tiaowen_key"]),
            row("条文", &json!(verse_text(&suanpan["tiaowen"]))),
            row("原始键", &suanpan["tiaowen"]["raw_key"]), row("备注", &suanpan["note"]),
        ]));
        let steps = suanpan["calculation_steps"].as_array().map(|steps| steps.iter().enumerate()
            .map(|(i, value)| row(&format!("步骤 {}", i + 1), value)).collect()).unwrap_or_default();
        sections.push(section("计算摘要", steps));
    } else {
        // ③④⑤ 扣入法（kunji）分支
        sections.push(section(
            "命身刻分",
            vec![
                row("命宫", &json!(display_text(kunji["ming_palace"].as_str().unwrap_or("")))),
                row("身宫", &json!(display_text(kunji["shen_palace"].as_str().unwrap_or("")))),
                row("五行局", &kunji["wuxing_ju"]),
                row(
                    "刻",
                    &json!(format!(
                        "{}（{}）",
                        kunji["ke_label"].as_str().unwrap_or(""),
                        kunji["ke"]
                    )),
                ),
                row("分", &kunji["fen"]),
                row("河洛数", &kunji["he_luo_number"]),
            ],
        ));
        sections.push(section(
            "神数号码",
            vec![
                row("铁板号码", &kunji["tieban_number"]),
                row("坤集条文号", &kunji["tiaowen_number"]),
                row("扣入天干", &kunji["kunji_tiangan"]),
                row("密码映射", &kunji["secret_code"]),
            ],
        ));
        let mut verse_rows = vec![row("主条文", &kunji["verse"])];
        verse_rows.extend(verse_meta_rows("主条文", &kunji["verse_data"]));
        let tiaowen_data = &kunji["tiaowen_data"];
        verse_rows.push(row("足本条文", &json!(verse_text(tiaowen_data))));
        // 源码 213-214：两行无条件输出（非 dict 时补空串）。
        let td_note = if tiaowen_data.is_object() {
            tiaowen_data["note"].clone()
        } else {
            json!("")
        };
        verse_rows.push(row("足本备注", &td_note));
        let td_tiangan = if tiaowen_data.is_object() {
            tiaowen_data["tiangan"].clone()
        } else {
            json!("")
        };
        verse_rows.push(row("扣入天干序", &td_tiangan));
        verse_rows.push(row("九十六刻", &kunji["bake_fuqin_info"]));
        verse_rows.push(row("六亲刻分", &kunji["six_qin_qizi_info"]));
        sections.push(section("条文", verse_rows));

        // ⑥ 十二宫 / ⑦ 十二宫条文 / ⑧ 紫微安星
        sections.push(section("十二宫", palace_map_rows(&kunji["palaces"])));
        sections.push(section("十二宫条文", palace_rows(&kunji["palace_verses"])));
        let mut star_rows = Vec::new();
        if let Some(stars) = kunji["ziwei_stars"].as_object() {
            for (name, branch) in stars {
                star_rows.push(row(name, branch));
            }
        }
        sections.push(section("紫微安星", star_rows));
    }

    // ⑨ 条文库（有内容才追加）
    let info_rows = db_info_rows(&tieban["dbInfo"]);
    if !info_rows.is_empty() {
        sections.push(section("条文库", info_rows));
    }

    // ⑩ 大运
    sections.push(section("大运", dayun_rows(&tieban["dayun"])));

    // 六亲佐证：全空串时不出现（契约路径恒如此）
    let witness = &tieban["witness"];
    let any_witness = witness
        .as_object()
        .map(|map| map.values().any(truthy))
        .unwrap_or(false);
    if any_witness {
        sections.push(section(
            "六亲佐证",
            vec![
                row("父亲生年", &witness["fatherBirthYear"]),
                row("父亲卒年", &witness["fatherDeathYear"]),
                row("母亲生年", &witness["motherBirthYear"]),
                row("母亲卒年", &witness["motherDeathYear"]),
                row("兄弟信息", &witness["siblingsInfo"]),
                row("婚姻状况", &witness["maritalStatus"]),
                row("子女信息", &witness["childrenInfo"]),
            ],
        ));
    }

    sections
}

/// `/tieban/pan` 的契约入口。
pub fn legacy(v: &Validated) -> Result<Value, ContractError> {
    let gender = match v.options.get("tiebanSex").and_then(Value::as_str) {
        Some("female") => "女", Some("male") => "男", _ => gender_cn_java(v, "男"),
    };
    legacy_with_gender(v, gender)
}

/// 扣入法原生入口：仅接收已验证的出生数据、可选四柱和父母年份。
pub fn tieban_native(params: &Value) -> Result<Value, ContractError> {
    crate::only_fields(params, &[
        "date", "time", "zone", "gender", "yearGz", "monthGz", "dayGz", "hourGz",
        "fatherBirthYear", "fatherDeathYear", "motherBirthYear", "motherDeathYear",
    ])?;
    crate::check_date(params, "date")?;
    crate::check_time(params, "time")?;
    crate::check_zone(params, "zone")?;
    let gender = match params.get("gender").and_then(Value::as_str) {
        Some("male") => "男",
        Some("female") => "女",
        _ => return Err(ContractError::InvalidInput),
    };
    for key in ["fatherBirthYear", "fatherDeathYear", "motherBirthYear", "motherDeathYear"] {
        if params.get(key).is_some() {
            crate::req_int(params, key, 1, crate::TIEBAN_WITNESS_YEAR_MAX)?;
        }
    }
    for key in ["yearGz", "monthGz", "dayGz", "hourGz"] {
        if let Some(value) = params.get(key) {
            let text = value.as_str().ok_or(ContractError::InvalidInput)?;
            let valid = (0..60).any(|i| format!("{}{}", STEMS[i % 10], BRANCHES[i % 12]) == text);
            if !valid { return Err(ContractError::InvalidInput); }
        }
    }
    let v = Validated {
        module: crate::find_module("tieban").ok_or(ContractError::InvalidInput)?,
        params: params.clone(),
        options: Map::new(),
    };
    let mut pan = legacy_with_gender(&v, gender)?;
    pan["capabilities"]["inputs"] = json!([
        "date", "time", "zone", "gender", "yearGz", "monthGz", "dayGz", "hourGz",
        "fatherBirthYear", "fatherDeathYear", "motherBirthYear", "motherDeathYear"
    ]);
    pan["capabilities"]["methodOptions"] = json!([{"value":"kunji","label":"扣入法"}]);
    Ok(pan)
}

fn legacy_with_gender(v: &Validated, gender_cn: &str) -> Result<Value, ContractError> {
    let mut effective_params = v.params.clone();
    if let Some(params) = effective_params.as_object_mut() {
        params.extend(v.options.clone());
    }
    let params = &effective_params;
    let (year, month, day, hour, minute, second) = parse_datetime(params);

    // The caller selects either the legacy Java default or an explicit sex.
    let gender = gender_cn.to_string();
    let method = {
        let text = clean_text(v.options.get("method").or_else(|| params.get("method")), "kunji");
        if METHOD_OPTIONS.iter().any(|(value, _)| *value == text) {
            text
        } else {
            "kunji".to_string()
        }
    };
    let method_label = method_label(&method).to_string();
    let start_age = to_int(v.options.get("startAge").or_else(|| params.get("startAge")), 0).clamp(0, 120);
    let dayun_steps = to_int(v.options.get("dayunSteps").or_else(|| params.get("dayunSteps")), 8).clamp(1, 12);

    // The authoritative calculation applies both requested day-boundary switches.
    let pillars = authoritative_pillars(v, year, month, day, hour, minute)?;
    let (auth_year, auth_month, auth_day, auth_hour) = (
        pillars.0.clone(),
        pillars.1.clone(),
        pillars.2.clone(),
        pillars.3.clone(),
    );
    let pillar_override = ["yearGz", "monthGz", "dayGz", "hourGz"]
        .iter()
        .any(|key| !clean_text(params.get(key), "").is_empty());
    let year_gz = normalize_ganzhi(params.get("yearGz"), &auth_year);
    let month_gz = normalize_ganzhi(params.get("monthGz"), &auth_month);
    let day_gz = normalize_ganzhi(params.get("dayGz"), &auth_day);
    let hour_gz = normalize_ganzhi(params.get("hourGz"), &auth_hour);

    // witness 七字段（契约路径恒空串 → 段不出现）
    let witness = {
        let mut map = Map::new();
        for (json_key, param_key) in [
            ("fatherBirthYear", "fatherBirthYear"),
            ("fatherDeathYear", "fatherDeathYear"),
            ("motherBirthYear", "motherBirthYear"),
            ("motherDeathYear", "motherDeathYear"),
            ("siblingsInfo", "siblingsInfo"),
            ("maritalStatus", "maritalStatus"),
            ("childrenInfo", "childrenInfo"),
        ] {
            map.insert(
                json_key.to_string(),
                json!(clean_text(params.get(param_key), "")),
            );
        }
        Value::Object(map)
    };

    let birth = BirthInput {
        year: year as i32,
        month: month as u32,
        day: day as u32,
        hour: hour as u32,
        minute: minute as u32,
        second: second as u32,
        year_gz: ganzhi_obj(&year_gz),
        month_gz: ganzhi_obj(&month_gz),
        day_gz: ganzhi_obj(&day_gz),
        hour_gz: ganzhi_obj(&hour_gz),
        gender: gender.clone(),
        father_birth: year_param(params, "fatherBirthYear"),
        father_death: year_param(params, "fatherDeathYear"),
        mother_birth: year_param(params, "motherBirthYear"),
        mother_death: year_param(params, "motherDeathYear"),
        siblings_info: clean_text(params.get("siblingsInfo"), ""),
        marital_status: clean_text(params.get("maritalStatus"), ""),
        children_info: clean_text(params.get("childrenInfo"), ""),
    };

    let (raw, dayun, db_info) = if method == "suanpan" {
        suanpan::calculate([&year_gz, &month_gz, &day_gz, &hour_gz], &gender, start_age, dayun_steps)
    } else {
        let kunji = kintieban::calculate(&birth);
        let dayun = Value::Array(kintieban::dayun(kunji.tiaowen_number, start_age, dayun_steps));
        (kunji.raw, dayun, kintieban::db_info())
    };

    // pan 键序（webtiebansrv.pan 的 dict 字面量顺序）
    let date_str = match params.get("date") {
        Some(Value::String(text)) => text.clone(),
        _ => format!("{year:04}-{month:02}-{day:02}"),
    };
    let time_str = match params.get("time") {
        Some(Value::String(text)) => text.clone(),
        _ => format!("{hour:02}:{minute:02}:{second:02}"),
    };

    let mut tieban = Map::new();
    tieban.insert("method".to_string(), json!(method));
    tieban.insert("methodLabel".to_string(), json!(method_label));
    tieban.insert("witness".to_string(), witness);
    tieban.insert("dayun".to_string(), dayun);
    tieban.insert("dbInfo".to_string(), db_info.clone());
    tieban.insert("raw".to_string(), raw.clone());
    tieban.insert(method.clone(), raw);

    let mut pillar_list = Vec::new();
    for (key, label, ganzhi) in [
        ("year", "年柱", &year_gz),
        ("month", "月柱", &month_gz),
        ("day", "日柱", &day_gz),
        ("hour", "时柱", &hour_gz),
    ] {
        pillar_list.push(json!({ "key": key, "label": label, "ganzhi": ganzhi }));
    }

    let mut pan = Map::new();
    pan.insert("source".to_string(), json!("kinastro"));
    pan.insert("engine".to_string(), json!("kinastro-tieban"));
    pan.insert("technique".to_string(), json!("tieban"));
    pan.insert("title".to_string(), json!("铁板神数"));
    pan.insert("dateStr".to_string(), json!(date_str));
    pan.insert("timeStr".to_string(), json!(time_str));
    pan.insert("gender".to_string(), json!(gender));
    pan.insert("startAge".to_string(), json!(start_age));
    pan.insert("dayunSteps".to_string(), json!(dayun_steps));
    pan.insert("pillarOverride".to_string(), json!(pillar_override));
    pan.insert("pillars".to_string(), Value::Array(pillar_list));
    pan.insert("tieban".to_string(), Value::Object(tieban));
    pan.insert(
        "classics".to_string(),
        kinastro_source_sections("铁板神数", CLASSICS_DESCRIPTION),
    );
    pan.insert(
        "capabilities".to_string(),
        json!({
            "inputs": CAP_INPUTS,
            "outputs": CAP_OUTPUTS,
            "database": db_info,
            "methodOptions": METHOD_OPTIONS
                .iter()
                .map(|(value, label)| json!({ "value": value, "label": label }))
                .collect::<Vec<_>>(),
        }),
    );

    let mut pan = Value::Object(pan);
    crate::mancy_reference_api::apply_display_input(&mut pan, v);
    let sections = build_sections(&pan);
    pan["sections"] = Value::Array(sections);
    crate::shusuan_kinastro::annotate_day_boundary(&mut pan, v);
    let snapshot = build_snapshot(&pan);
    pan["snapshot"] = json!(snapshot);
    Ok(pan)
}

#[cfg(test)]
mod tests {
    #[test]
    fn tieban_existing_source_golden() { crate::goldens::assert_kind("tieban"); }
}
