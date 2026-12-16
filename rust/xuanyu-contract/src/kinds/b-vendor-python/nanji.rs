//! nanji（南极神数）BFF 契约：`webnanjisrv.py` + `vendor/kinastro/astro/nanji` 逐字移植。
//!
//! 2026-10-23 自 `crate::shusuan_kinastro` 按技法切出（B 类一技法一文件，落地记录见
//! `docs/parity/2026-10-23-b-split-landed.md`）。
//! 数据表 `NANJI_TIAOWEN_JSON` 留在 `crate::shusuan_kinastro`。

use crate::shusuan_kinastro::{ clean_text, display_text, row, kinastro_source_sections, build_snapshot, gender_cn_java, timezone_to_float, utc_label, split_datetime, table_str, value_text, TIANGAN, DIZHI };
use crate::shusuan_kinastro::{NANJI_TIAOWEN_JSON};
use crate::{ContractError, Validated};
use serde_json::{ json, Value };
use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

// ════════════════════════════════════════════════════════════════════
// nanji（南极神数）— `webnanjisrv.py` + `vendor/kinastro/astro/nanji`
// ════════════════════════════════════════════════════════════════════

/// `nanji.constants.JIANCHU`（建除十二辰，繁体）。
static NANJI_JIANCHU: [&str; 12] = [
    "建", "除", "滿", "平", "定", "執", "破", "危", "成", "收", "開", "閉",
];
/// `nanji.constants.XIU28_ORDER`（二十八宿，繁体）。
static NANJI_XIU28: [&str; 28] = [
    "角", "亢", "氏", "房", "心", "尾", "箕", "斗", "牛", "女", "虛", "危", "室", "壁", "奎", "婁",
    "胃", "昴", "畢", "觜", "參", "井", "鬼", "柳", "星", "張", "翼", "軫",
];
/// `nanji.constants.WUHU_DUN`（五虎遁：年干 → 正月月干）。
static NANJI_WUHU_DUN: &[(&str, &str)] = &[
    ("甲", "丙"), ("己", "丙"), ("乙", "戊"), ("庚", "戊"),
    ("丙", "庚"), ("辛", "庚"), ("丁", "壬"), ("壬", "壬"),
    ("戊", "甲"), ("癸", "甲"),
];
/// `nanji.constants.WUSHU_DUN`（五鼠遁：日干 → 子时时干）。
#[allow(dead_code)]
static NANJI_WUSHU_DUN: &[(&str, &str)] = &[
    ("甲", "甲"), ("己", "甲"), ("乙", "丙"), ("庚", "丙"),
    ("丙", "戊"), ("辛", "戊"), ("丁", "庚"), ("壬", "庚"),
    ("戊", "壬"), ("癸", "壬"),
];
/// `nanji.constants.SOLAR_MONTH_ZHI`（节气月序 → 月支）。
#[allow(dead_code)]
static NANJI_SOLAR_MONTH_ZHI: [(&str, i64); 12] = [
    ("寅", 1), ("卯", 2), ("辰", 3), ("巳", 4), ("午", 5), ("未", 6),
    ("申", 7), ("酉", 8), ("戌", 9), ("亥", 10), ("子", 11), ("丑", 12),
];
/// `webnanjisrv.JIANCHU_ALIASES`（简体 → 库内繁体）。
#[allow(dead_code)]
static NANJI_JIANCHU_ALIASES: &[(&str, &str)] = &[
    ("满", "滿"), ("执", "執"), ("开", "開"), ("闭", "閉"),
];
/// `webnanjisrv.XIU_ALIASES`（异体归一到库内字）。
#[allow(dead_code)]
static NANJI_XIU_ALIASES: &[(&str, &str)] = &[
    ("氐", "氏"), ("氏", "氏"), ("虚", "虛"), ("娄", "婁"), ("毕", "畢"), ("参", "參"),
    ("张", "張"), ("翼", "翼"), ("翌", "翼"), ("轸", "軫"), ("嘴", "觜"),
];
/// `webnanjisrv.XIU_LOOKUP_VARIANTS`（查询时同时尝试的宿名变体）。
static NANJI_XIU_VARIANTS: &[(&str, &[&str])] = &[
    ("翼", &["翼", "翌"]),
    ("觜", &["觜", "嘴"]),
    ("婁", &["婁", "娄"]),
    ("畢", &["畢", "毕"]),
    ("張", &["張", "张"]),
    ("軫", &["軫", "轸"]),
    ("虛", &["虛", "虚"]),
    ("氏", &["氏", "氐"]),
    ("參", &["參", "参"]),
];
/// `nanji.constants.PASSWORDS`（13 条手稿密码，插入序）。
static NANJI_PASSWORDS: &[(&str, &str)] = &[
    ("海異山同", "同父異母，東方南方為大運"),
    ("山異海同", "同母異父，上捶下貫為惡運，址支運為地支運"),
    ("將脫這際", "大運不吉，還有幾年可脫災"),
    ("除柳", "破相過遷"),
    ("蕉局", "流年月限不吉"),
    ("財勝局", "流年財運"),
    ("原比", "夫妻屬相相同"),
    ("花牌同乾", "坤造之兄弟人數並且同父異母"),
    ("跳重", "克夫"),
    ("重肘", "克妻"),
    ("則要荊茨", "出生時刻，妻子及其五行"),
    ("天地局", "出生時辰及父母之年命五行"),
    ("陰盛", "妻比夫大"),
];

/// The raw reference endpoint accepts its historical alias and a limited
/// simplified-to-traditional password map. The strict workbench does not.
fn reference_password_code(v: &Validated) -> Option<String> {
    let input = crate::mancy_reference_api::raw_input(v)?;
    let source = input.get("nanjiPasswordCode")
        .filter(|value| crate::cetian_reference_api::truthy(value))
        .or_else(|| input.get("passwordCode"));
    let code = clean_text(source, "");
    if code.is_empty() {
        return Some(NANJI_PASSWORDS[0].0.to_string());
    }
    let canonical: String = code.chars().map(|ch| match ch {
        '异' => '異', '将' => '將', '这' => '這', '际' => '際',
        '财' => '財', '胜' => '勝', '则' => '則', '阴' => '陰', '荆' => '荊',
        other => other,
    }).collect();
    Some(if NANJI_PASSWORDS.iter().any(|(key, _)| *key == canonical.as_str()) { canonical } else { code })
}

/// `TiaowenEntry`。
struct NanjiEntry {
    section: String,
    code: String,
    verse: String,
    comment: String,
}

/// `_normalize_code`：去尾部标点 → 去说明性后缀 → 截 4 字 → strip。
fn nanji_normalize_code(raw: &str) -> String {
    const TRAILING: [char; 6] = ['：', ':', '。', '，', ',', '、'];
    const SUFFIXES: [&str; 6] = ["宮。", "斷。", "格。", "宮", "斷", "格"];
    let mut code = raw.trim_end_matches(TRAILING).to_string();
    for suffix in SUFFIXES {
        if code.ends_with(suffix) && code.chars().count() > 4 {
            let keep = code.chars().count() - suffix.chars().count();
            code = code.chars().take(keep).collect();
        }
    }
    let truncated: String = code.chars().take(4).collect();
    truncated.trim().to_string()
}

/// `TiaowenDatabase`（单例：条目 + (section, code) 索引）。
struct NanjiDb {
    entries: Vec<NanjiEntry>,
    index: HashMap<(String, String), Vec<usize>>,
}

fn nanji_db() -> &'static NanjiDb {
    static DB: OnceLock<NanjiDb> = OnceLock::new();
    DB.get_or_init(|| {
        let raw: Value = serde_json::from_str(NANJI_TIAOWEN_JSON).expect("nanji tiaowen json");
        let mut entries = Vec::new();
        let mut index: HashMap<(String, String), Vec<usize>> = HashMap::new();
        let empty: Vec<Value> = Vec::new();
        for item in raw.as_array().unwrap_or(&empty) {
            let text = |key: &str| -> String {
                item.get(key).and_then(Value::as_str).unwrap_or("").to_string()
            };
            let entry = NanjiEntry {
                section: text("section"),
                code: nanji_normalize_code(&text("code")),
                verse: text("verse"),
                comment: text("comment"),
            };
            let position = entries.len();
            index
                .entry((entry.section.clone(), entry.code.clone()))
                .or_default()
                .push(position);
            entries.push(entry);
        }
        NanjiDb { entries, index }
    })
}

fn nanji_lookup(section: &str, code: &str) -> Vec<&'static NanjiEntry> {
    let db = nanji_db();
    let key = (section.to_string(), nanji_normalize_code(code));
    db.index
        .get(&key)
        .map(|positions| positions.iter().map(|idx| &db.entries[*idx]).collect())
        .unwrap_or_default()
}

fn nanji_by_section(section: &str) -> Vec<&'static NanjiEntry> {
    nanji_db()
        .entries
        .iter()
        .filter(|entry| entry.section == section)
        .collect()
}

/// `_entry_to_dict(entry)`。
fn nanji_entry_json(entry: &NanjiEntry) -> Value {
    json!({
        "section": display_text(&entry.section),
        "rawSection": entry.section,
        "code": display_text(&entry.code),
        "rawCode": entry.code,
        "verse": display_text(&entry.verse),
        "comment": display_text(&entry.comment),
    })
}

/// `calculate_year_pillar(lunar_year, after_lichun)`（构造期用；from_solar 会覆盖）。
#[allow(dead_code)]
fn nanji_year_pillar(lunar_year: i64, after_lichun: bool) -> String {
    let year = if after_lichun { lunar_year } else { lunar_year - 1 };
    let index = (year - 1984).rem_euclid(60);
    format!("{}{}", TIANGAN[(index % 10) as usize], DIZHI[(index % 12) as usize])
}

/// `calculate_month_pillar(year_gan, solar_month)`（五虎遁 + 节气月支）。
#[allow(dead_code)]
fn nanji_month_pillar(year_gan: char, solar_month: i64) -> String {
    let start = table_str(NANJI_WUHU_DUN, &year_gan.to_string(), "丙");
    let start_index = TIANGAN.iter().position(|stem| *stem == start).unwrap_or(2);
    let ganzhi_index = (start_index as i64 + solar_month - 1).rem_euclid(10) as usize;
    let zhi = NANJI_SOLAR_MONTH_ZHI
        .iter()
        .find(|(_, month)| *month == solar_month)
        .map(|(zhi, _)| *zhi)
        .unwrap_or("寅");
    format!("{}{}", TIANGAN[ganzhi_index], zhi)
}

/// `calculate_hour_pillar(day_gan, hour_zhi)`（五鼠遁）。
#[allow(dead_code)]
fn nanji_hour_pillar(day_gan: char, hour_zhi: &str) -> String {
    let start = table_str(NANJI_WUSHU_DUN, &day_gan.to_string(), "甲");
    let start_index = TIANGAN.iter().position(|stem| *stem == start).unwrap_or(0);
    let zhi_index = DIZHI.iter().position(|zhi| *zhi == hour_zhi).unwrap_or(0);
    let gan_index = (start_index + zhi_index) % 10;
    format!("{}{}", TIANGAN[gan_index], hour_zhi)
}

/// `calculate_da_yun(...)`：阳男阴女顺排，其余逆排，每步 10 年。
fn nanji_da_yun(month_pillar: &str, gender: &str, year_yinyang: &str) -> Value {
    let forward = (year_yinyang == "陽" && gender == "男") || (year_yinyang == "陰" && gender == "女");
    let chars: Vec<char> = month_pillar.chars().collect();
    let gan = chars.first().copied().unwrap_or('甲').to_string();
    let zhi = chars.get(1).copied().unwrap_or('子').to_string();
    let gan_index = TIANGAN
        .iter()
        .position(|stem| *stem == gan.as_str())
        .unwrap_or(0) as i64;
    let zhi_index = DIZHI
        .iter()
        .position(|item| *item == zhi.as_str())
        .unwrap_or(0) as i64;
    let step: i64 = if forward { 1 } else { -1 };
    let mut out = Vec::new();
    for index in 1..=8i64 {
        let g = TIANGAN[(gan_index + index * step).rem_euclid(10) as usize];
        let z = DIZHI[(zhi_index + index * step).rem_euclid(12) as usize];
        out.push(json!({
            "ganzhi": format!("{g}{z}"),
            "start_age": 1 + (index - 1) * 10,
            "index": index,
        }));
    }
    Value::Array(out)
}

/// `YINYANG_GAN`（甲丙戊庚壬阳）。
fn nanji_yinyang(stem: char) -> &'static str {
    let key = stem.to_string();
    match TIANGAN.iter().position(|item| *item == key.as_str()) {
        Some(index) if index % 2 == 0 => "陽",
        _ => "陰",
    }
}

/// `interpret_chart_1(palace, xiu, degree)`（`{degree:.1f}` 口径）。
fn nanji_interpret_chart_1(palace: &str, xiu: &str, degree: f64) -> String {
    let round_num = degree.floor().max(1.0) as i64;
    format!(
        "圖一：{palace}宮分{xiu}{degree:.1}度 → {xiu}部第{round_num}輪建張（建張全日表定位出生日期）。 宮分亦可查大運支運。"
    )
}

/// `interpret_chart_6(palace, degree)`。
fn nanji_interpret_chart_6(palace: &str, degree: f64) -> String {
    if ["午", "未", "申", "酉", "戌", "亥"].contains(&palace) {
        format!("圖六：{palace}宮分{degree:.1}度 → 閉軫局，查命主亡月條文。")
    } else {
        format!("圖六：{palace}宮分{degree:.1}度 → 成牛局，兄弟人數及夭折數查條文。")
    }
}

/// `interpret_general(...)`。
fn nanji_interpret_general(
    chart_num: i64,
    palace: &str,
    jianchu: &str,
    xiu: &str,
    degree: f64,
    extra_code: &str,
) -> String {
    let pwd = table_str(NANJI_PASSWORDS, extra_code, "");
    format!(
        "星圖{chart_num} {palace}宮 {jianchu}{xiu}{degree:.1}度。\n密碼解：{}\n手稿提示：圖為體，條文為用。研讀《果老星宗》可深入。",
        if pwd.is_empty() { "請對照手稿圖中密碼位置自行破譯。" } else { pwd }
    )
}

/// `NanJiShenShu.divine(...)`：先查条文，未命中回落到星图解读。
#[allow(clippy::too_many_arguments)]
fn nanji_divine(
    chart: i64,
    palace: &str,
    jianchu: &str,
    xiu: &str,
    degree: f64,
    extra_code: &str,
) -> String {
    let code = format!("{jianchu}{xiu}");
    let entries = nanji_lookup(&format!("{palace}部"), &code);
    if let Some(entry) = entries.first() {
        return format!(
            "【{} · {}】\n{}\n{}",
            entry.section, entry.code, entry.verse, entry.comment
        );
    }
    if chart == 1 {
        return nanji_interpret_chart_1(palace, xiu, degree);
    }
    if chart == 6 {
        return nanji_interpret_chart_6(palace, degree);
    }
    nanji_interpret_general(chart, palace, jianchu, xiu, degree, extra_code)
}

/// `_valid(value, choices, fallback)`。
fn nanji_valid(raw: Option<&Value>, choices: &[&str], fallback: &str) -> String {
    let text = clean_text(raw, "");
    if choices.iter().any(|item| *item == text) {
        text
    } else {
        fallback.to_string()
    }
}

pub fn nanji(v: &Validated) -> Result<Value, ContractError> {
    crate::shusuan_kinastro::with_reference_display(|| calculate(v))
}

fn calculate(v: &Validated) -> Result<Value, ContractError> {
    let date = v.params.get("date").and_then(Value::as_str).unwrap_or("");
    let time = v.params.get("time").and_then(Value::as_str).unwrap_or("");
    let (year, month, day, hour, minute, _second) =
        split_datetime(date, time).ok_or(ContractError::InvalidInput)?;
    let zone_text = v.params.get("zone").and_then(Value::as_str).unwrap_or("+08:00");
    let timezone_value = timezone_to_float(zone_text);
    let gender = match v.options.get("nanjiSex").and_then(Value::as_str) {
        Some("female") => "女", Some("male") => "男", _ => gender_cn_java(v, "男"),
    };
    let (after23, late_zi) = crate::shusuan_kinastro::day_boundary(v);

    // ── NanJiShenShu.from_solar_datetime：sxtwl 本地钟表时口径（与 zone 无关）──
    // Missing switches retain the legacy 1/1 defaults.
    let cal = xuanyu_bazi::kin_civil_calendar::compute_calendar(&json!({
        "date": format!("{year:04}-{month:02}-{day:02}"),
        "time": format!("{hour:02}:{minute:02}:00"),
        "zone": "+08:00",
        "timeAlg": 0,
        "after23NewDay": after23,
        // The reference's sxtwl path uses the selected day for the hour stem
        // after a 23:00 day shift. Its out-of-range calendar path is separate.
        "lateZiHourUseNextDay": late_zi || ((1..=9999).contains(&year) && after23),
    }))
    .map_err(ContractError::Engine)?;
    let pillar = |key: &str| -> Result<String, ContractError> {
        cal["pillars"][key]
            .as_str()
            .map(str::to_string)
            .ok_or_else(|| ContractError::Engine(format!("nanji 四柱 {key} 缺失")))
    };
    let (mut year_gz, mut month_gz) = (pillar("year")?, pillar("month")?);
    // 年/月柱取 sxtwl 日级（参考 `NanJiShenShu.from_solar_datetime` 与 fendjing 同源 sxtwl 日级四柱）：
    // 金标 b13（2024-02-04 16:26，立春日）期望 甲辰/丙寅，连带 太岁部/大运/年阴阳。
    // v3.16.1: 23h 进位按儒略/格里民用历次日（1500-02-28 -> 02-29，1582-10-04 -> 10-15）。
    let (pillar_year, pillar_month, pillar_day) = if (1..=9999).contains(&year) && hour == 23 && after23 {
        let (y, m, d) = xuanyu_bazi::kin_civil_calendar::next_civil_day(
            year as i32,
            month as u32,
            day as u32,
        )
        .map_err(ContractError::Engine)?;
        (y as i64, m as i64, d as i64)
    } else { (year, month, day) };
    if (1..=9999).contains(&year) { if let Some((dy, dm)) = xuanyu_bazi::sxtwl_jieqi::day_level_year_month_pure(&json!({
        "date": format!("{pillar_year:04}-{pillar_month:02}-{pillar_day:02}"),
        "time": format!("{hour:02}:{minute:02}:00"),
        "zone": "+08:00", "timeAlg": 0,
        "after23NewDay": after23, "lateZiHourUseNextDay": late_zi,
    }))
    .map_err(ContractError::Engine)?
    {
        year_gz = dy;
        month_gz = dm;
    }}
    let (mut day_gz, mut hour_gz) = (pillar("day")?, pillar("hour")?);
    let mode = v.options.get("nanjiMode").and_then(Value::as_str).unwrap_or("solar");
    let mut day_pillar_note = String::new();
    if mode == "manual" {
        let lunar_year = v.options.get("nanjiLunarYear").and_then(Value::as_i64)
            .or_else(|| cal["lunar"]["year"].as_i64()).unwrap_or(year);
        let base_month_zhi = month_gz.chars().nth(1).unwrap_or('寅').to_string();
        let solar_month = v.options.get("nanjiSolarMonth").and_then(Value::as_i64)
            .or_else(|| NANJI_SOLAR_MONTH_ZHI.iter().find(|(zhi, _)| *zhi == base_month_zhi).map(|(_, month)| *month))
            .unwrap_or(1);
        let after_lichun = v.options.get("nanjiAfterLichun").and_then(Value::as_bool).unwrap_or(true);
        year_gz = nanji_year_pillar(lunar_year, after_lichun);
        month_gz = nanji_month_pillar(year_gz.chars().next().unwrap_or('甲'), solar_month);

        let base_gan = day_gz.chars().next().unwrap_or('甲').to_string();
        let base_zhi = day_gz.chars().nth(1).unwrap_or('子').to_string();
        let manual_gan = v.options.get("nanjiDayGan").and_then(Value::as_str);
        let selected_gan = manual_gan.unwrap_or(&base_gan);
        let requested_zhi = v.options.get("nanjiDayZhi").and_then(Value::as_str);
        let same_yinyang = |gan: &str, zhi: &str| {
            TIANGAN.iter().position(|item| *item == gan).zip(DIZHI.iter().position(|item| *item == zhi))
                .is_some_and(|(g, z)| g % 2 == z % 2)
        };
        let selected_zhi = match requested_zhi {
            Some(zhi) if same_yinyang(selected_gan, zhi) => Some(zhi),
            Some(zhi) => {
                day_pillar_note = format!("日支「{zhi}」与日干「{selected_gan}」阴阳不合(六十甲子无此柱),未用");
                if manual_gan.is_none() {
                    day_pillar_note.push_str(",按本命日支");
                    Some(base_zhi.as_str())
                } else { None }
            },
            None if same_yinyang(selected_gan, &base_zhi) => Some(base_zhi.as_str()),
            None => {
                day_pillar_note = format!("本命日支「{base_zhi}」与所选日干「{selected_gan}」阴阳不合,日支未定");
                None
            },
        };
        let base_hour_zhi = hour_gz.chars().nth(1).unwrap_or('子').to_string();
        let hour_zhi = v.options.get("nanjiHourZhi").and_then(Value::as_str).unwrap_or(&base_hour_zhi);
        day_gz = format!("{}{}", selected_gan, selected_zhi.unwrap_or("日"));
        hour_gz = nanji_hour_pillar(selected_gan.chars().next().unwrap_or('甲'), hour_zhi);
    }
    let year_zhi = year_gz.chars().nth(1).unwrap_or('子');
    let year_yinyang = nanji_yinyang(year_gz.chars().next().unwrap_or('甲'));

    let palace_section = format!("{year_zhi}部");
    let da_yun_raw = nanji_da_yun(&month_gz, gender, year_yinyang);
    // `_dayun_to_dict`：snake_case 原始字段 → 返回体 camelCase（endAge = startAge + 9）
    let da_yun: Vec<Value> = da_yun_raw
        .as_array()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|item| {
            let start_age = item["start_age"].as_i64().unwrap_or(1);
            json!({
                "index": item["index"],
                "ganzhi": display_text(item["ganzhi"].as_str().unwrap_or("")),
                "startAge": start_age,
                "endAge": start_age + 9,
            })
        })
        .collect();
    let da_yun = Value::Array(da_yun);

    let section = nanji_valid(v.options.get("nanjiSection"), &NANJI_SECTIONS, &palace_section);
    let raw_jianchu = clean_text(v.options.get("nanjiJianchu"), "建");
    let canonical_jianchu = table_str(NANJI_JIANCHU_ALIASES, &raw_jianchu, &raw_jianchu);
    let jianchu = nanji_valid(Some(&json!(canonical_jianchu)), &NANJI_JIANCHU, "建");
    let raw_xiu = clean_text(v.options.get("nanjiXiu"), "角");
    let canonical_xiu = table_str(NANJI_XIU_ALIASES, &raw_xiu, &raw_xiu);
    let xiu = nanji_valid(Some(&json!(canonical_xiu)), &NANJI_XIU28, "角");
    let query_code = format!("{jianchu}{xiu}");
    let variants: Vec<&str> = NANJI_XIU_VARIANTS
        .iter()
        .find(|(name, _)| *name == xiu.as_str())
        .map(|(_, list)| list.to_vec())
        .unwrap_or_else(|| vec![xiu.as_str()]);
    let mut query_entries: Vec<Value> = Vec::new();
    let mut seen: HashSet<(String, String, String)> = HashSet::new();
    for variant in variants {
        let code = format!("{jianchu}{variant}");
        for entry in nanji_lookup(&section, &code) {
            let key = (entry.section.clone(), entry.code.clone(), entry.verse.clone());
            if seen.insert(key) {
                query_entries.push(nanji_entry_json(entry));
            }
        }
    }
    let palace_entries: Vec<Value> = nanji_by_section(&palace_section)
        .iter()
        .map(|entry| nanji_entry_json(entry))
        .collect();

    let reference_password = reference_password_code(v);
    let password_code = reference_password.as_deref().or_else(|| v.options.get("nanjiPasswordCode").and_then(Value::as_str))
        .unwrap_or(NANJI_PASSWORDS[0].0);
    let password_meaning = table_str(NANJI_PASSWORDS, password_code, "此密碼手稿未公開，需自行參悟十八星圖。");
    let all_passwords: Vec<Value> = NANJI_PASSWORDS
        .iter()
        .map(|(code, meaning)| json!({"code": display_text(code), "meaning": display_text(meaning)}))
        .collect();

    let divine_chart = v.options.get("nanjiChart").and_then(Value::as_i64).unwrap_or(1);
    let divine_palace = v.options.get("nanjiPalace").and_then(Value::as_str).map(str::to_string)
        .unwrap_or_else(|| section.chars().next().map(|ch| ch.to_string()).unwrap_or_else(|| "子".into()));
    let divine_degree = v.options.get("nanjiDegree").and_then(Value::as_f64).unwrap_or(1.0);
    let divine_text = display_text(&nanji_divine(
        divine_chart,
        &divine_palace,
        &jianchu,
        &xiu,
        divine_degree,
        password_code,
    ));

    let sample_results: Vec<Value> = nanji_by_section(&palace_section)
        .iter()
        .take(5)
        .map(|entry| nanji_entry_json(entry))
        .collect();
    // `json_safe(result)` 里的 tiaowen_results 是 **dataclass asdict**（原样繁体、无 display_text）
    let raw_entries: Vec<Value> = nanji_by_section(&palace_section)
        .iter()
        .take(5)
        .map(|entry| {
            json!({
                "section": entry.section,
                "code": entry.code,
                "verse": entry.verse,
                "comment": entry.comment,
            })
        })
        .collect();

    let nanji_obj = json!({
        "mode": mode,
        "modeLabel": if mode == "manual" { "手动古法" } else { "公历精算" },
        "dayPillarNote": display_text(&day_pillar_note),
        "palaceSection": display_text(&palace_section),
        "rawPalaceSection": palace_section,
        "fourPillars": {
            "year": display_text(&year_gz),
            "month": display_text(&month_gz),
            "day": display_text(&day_gz),
            "hour": display_text(&hour_gz),
            "yearYinyang": display_text(year_yinyang),
            "gender": display_text(gender),
        },
        "daYun": da_yun,
        "palaceEntries": palace_entries,
        "palaceEntryCount": palace_entries.len(),
        "query": {
            "section": display_text(&section),
            "rawSection": section,
            "jianchu": display_text(&jianchu),
            "rawJianchu": jianchu,
            "xiu": display_text(&xiu),
            "rawXiu": xiu,
            "code": display_text(&query_code),
            "entries": query_entries,
            "count": query_entries.len(),
        },
        "password": {
            "code": display_text(password_code),
            "meaning": display_text(password_meaning),
            "all": all_passwords,
        },
        "divine": {
            "chart": divine_chart,
            "palace": display_text(&divine_palace),
            "degree": divine_degree,
            "extraCode": display_text(password_code),
            "text": divine_text,
        },
        "verseCount": nanji_db().entries.len(),
        "sampleResults": sample_results,
        // `json_safe(result)`：NanJiResult dataclass 的 asdict（snake_case，含四柱/大运/条文样本）
        "raw": {
            "four_pillars": {
                "year": year_gz,
                "month": month_gz,
                "day": day_gz,
                "hour": hour_gz,
                "year_yinyang": year_yinyang,
                "gender": gender,
            },
            "da_yun": da_yun_raw,
            "tiaowen_results": raw_entries,
            "chart_readings": [],
        },
    });

    let mut pan = json!({
        "source": "kinastro",
        "engine": "kinastro-nanji",
        "technique": "nanji",
        "title": "南极神数",
        "dateStr": date,
        "timeStr": time,
        "gender": gender,
        "timezone": timezone_value,
        "timezoneText": utc_label(timezone_value),
        "nanji": nanji_obj,
        "classics": kinastro_source_sections(
            "南极神数",
            "接入 kinastro 的南极神数，以四柱、宫部、建除十二辰、二十八宿和 246 条手稿条文进行查询与推演。"
        ),
        "capabilities": nanji_capabilities(),
    });
    crate::mancy_reference_api::apply_display_input(&mut pan, v);
    let sections = nanji_sections(&pan);
    pan["sections"] = sections;
    crate::shusuan_kinastro::annotate_day_boundary(&mut pan, v);
    pan["snapshot"] = json!(build_snapshot(&pan));
    Ok(pan)
}

/// `SECTIONS`（十二地支部）。
static NANJI_SECTIONS: [&str; 12] = [
    "子部", "丑部", "寅部", "卯部", "辰部", "巳部", "午部", "未部", "申部", "酉部", "戌部", "亥部",
];

/// `webnanjisrv` 的 capabilities 组装。
fn nanji_capabilities() -> Value {
    let options = |items: &[&str]| -> Vec<Value> {
        items
            .iter()
            .map(|item| json!({"value": item, "label": display_text(item)}))
            .collect()
    };
    let mut passwords = Vec::new();
    for (code, _) in NANJI_PASSWORDS {
        passwords.push(json!({"value": code, "label": display_text(code)}));
    }
    json!({
        "inputs": ["date", "time", "timezone", "gender", "mode", "manualPillars", "section", "jianchu", "xiu", "password", "chart", "palace", "degree"],
        "outputs": ["fourPillars", "palaceSection", "daYun", "palaceTiaowen", "queryTiaowen", "password", "divine"],
        "sections": options(&NANJI_SECTIONS),
        "jianchu": options(&NANJI_JIANCHU),
        "xiu": options(&NANJI_XIU28),
        "passwords": passwords,
        "charts": (1..=18).collect::<Vec<i64>>(),
        "palaces": options(&DIZHI),
        "degreeRange": {"min": 0, "max": 30, "step": 0.5},
    })
}

/// `webnanjisrv._build_sections(pan)`。
fn nanji_sections(pan: &Value) -> Value {
    let nanji_obj = &pan["nanji"];
    let fp = &nanji_obj["fourPillars"];
    let query = &nanji_obj["query"];
    let palace_entries = nanji_obj["palaceEntries"].as_array().cloned().unwrap_or_default();
    let query_entries = query["entries"].as_array().cloned().unwrap_or_default();
    let password = &nanji_obj["password"];
    let palace_rows: Vec<Value> = palace_entries
        .iter()
        .take(12)
        .map(|item| {
            row(
                &format!(
                    "{} · {}",
                    value_text(&item["code"]),
                    value_text(&item["section"])
                ),
                &json!(format!(
                    "{}｜{}",
                    value_text(&item["verse"]),
                    value_text(&item["comment"])
                )),
            )
        })
        .collect();
    let query_rows: Vec<Value> = query_entries
        .iter()
        .map(|item| {
            row(
                &format!(
                    "{} · {}",
                    value_text(&item["code"]),
                    value_text(&item["section"])
                ),
                &json!(format!(
                    "{}｜{}",
                    value_text(&item["verse"]),
                    value_text(&item["comment"])
                )),
            )
        })
        .collect();
    let dayun_rows: Vec<Value> = nanji_obj["daYun"]
        .as_array()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|item| {
            row(
                &format!(
                    "第{}运 {}-{}岁",
                    value_text(&item["index"]),
                    value_text(&item["startAge"]),
                    value_text(&item["endAge"])
                ),
                &item["ganzhi"],
            )
        })
        .collect();
    let mut palace_section_rows = vec![
        row("宫部", &nanji_obj["palaceSection"]),
        row("条文数", &nanji_obj["palaceEntryCount"]),
    ];
    palace_section_rows.extend(palace_rows);
    let mut query_section_rows = vec![
        row("宫部", &query["section"]),
        row("密码", &query["code"]),
        row("命中数", &query["count"]),
    ];
    query_section_rows.extend(query_rows);
    let mut pillar_rows = vec![
        row("年柱", &fp["year"]), row("月柱", &fp["month"]),
        row("日柱", &fp["day"]), row("时柱", &fp["hour"]),
    ];
    if nanji_obj["dayPillarNote"].as_str().is_some_and(|note| !note.is_empty()) {
        pillar_rows.push(row("日柱说明", &nanji_obj["dayPillarNote"]));
    }
    json!([
        {"title": "起盘", "rows": [
            row("起盘时间", &json!(format!(
                "{} {}",
                crate::mancy_reference_api::display_value(&pan["dateStr"]),
                crate::mancy_reference_api::display_value(&pan["timeStr"])
            ).trim())),
            row("性别", &pan["gender"]),
            row("时区", &pan["timezoneText"]),
            row("起盘方式", &nanji_obj["modeLabel"]),
            row("宫部", &nanji_obj["palaceSection"]),
            row("年干阴阳", &fp["yearYinyang"]),
        ]},
        {"title": "四柱", "rows": pillar_rows},
        {"title": "宫部条文", "rows": palace_section_rows},
        {"title": "条文查询", "rows": query_section_rows},
        {"title": "大运", "rows": dayun_rows},
        {"title": "密码", "rows": [
            row("密码", &password["code"]),
            row("解义", &password["meaning"]),
        ]},
        {"title": "星图推演", "rows": [
            row("星图", &nanji_obj["divine"]["chart"]),
            row("宫位", &nanji_obj["divine"]["palace"]),
            row("宿度", &nanji_obj["divine"]["degree"]),
            row("密码", &nanji_obj["divine"]["extraCode"]),
            row("断语", &nanji_obj["divine"]["text"]),
        ]},
    ])
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    #[test]
    fn nanji_golden() {
        crate::goldens::assert_kind("nanji");
    }

    /// Upstream `test_kin_next_civil_day.py::test_julian_leap_day_late_zi_casts`.
    #[test]
    fn nanji_julian_leap_day_and_reform_late_zi_casts() {
        for date in ["1500-02-28", "1500-02-29", "1582-10-04"] {
            let req = json!({
                "kind": "nanji",
                "name": "v3161",
                "params": {
                    "date": date, "time": "23:30:00", "zone": "+08:00",
                    "latitude": 39.9, "longitude": 116.4, "gender": "male",
                    "options": {}
                }
            });
            let v = crate::validate(&req).unwrap();
            let res = super::nanji(&v).unwrap_or_else(|e| panic!("nanji {date}: {e:?}"));
            let fp = &res["nanji"]["fourPillars"];
            for key in ["year", "month", "day", "hour"] {
                assert_eq!(
                    fp[key].as_str().unwrap_or("").chars().count(),
                    2,
                    "nanji {date} missing {key}: {fp}"
                );
            }
        }
    }
}
