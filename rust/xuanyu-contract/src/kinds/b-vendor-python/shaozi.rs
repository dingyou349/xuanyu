//! shaozi（邵子神数）BFF 契约：`webshaozisrv.py` + `vendor/kinastro/astro/shaozi` 逐字移植。
//!
//! 2026-10-23 自 `crate::shusuan_kinastro` 按技法切出（B 类一技法一文件，落地记录见
//! `docs/parity/2026-10-23-b-split-landed.md`）。
//! 数据表 `SHAOZI_*` 留在 `crate::shusuan_kinastro`；共享件 `authoritative_pillars` / `table_str` 也已上提到该模块。

use crate::shusuan_kinastro::{ row, kinastro_source_sections, build_snapshot, gender_cn_java, split_datetime, table_str, authoritative_pillars, value_text };
use crate::shusuan_kinastro::{SHAOZI_NAYIN, SHAOZI_TIANGAN_COLLECTION, SHAOZI_TIANGAN_PEIGUA, SHAOZI_GUA_INDEX, SHAOZI_STEM_ELEMENT, SHAOZI_HELUO_TIANGAN, SHAOZI_64_KEYS_JSON, SHAOZI_TIAOWEN_CSV};
use crate::{ContractError, Validated};
use serde_json::{json, Map, Value};
use std::collections::{HashMap};
use std::sync::OnceLock;

// ════════════════════════════════════════════════════════════════════
// shaozi（邵子神数）— `webshaozisrv.py` + `vendor/kinastro/astro/shaozi`
// ════════════════════════════════════════════════════════════════════

/// `webshaozisrv.KE_OPTIONS`：刻数选项（原样）。
static SHAOZI_KE_OPTIONS: [&str; 8] = [
    "初刻", "二刻", "三刻", "四刻", "五刻", "六刻", "七刻", "八刻",
];
/// `KE_TO_KEY_GROUP`：页面刻数 → 64 钥匙时辰档（初/三/五/七）。
static SHAOZI_KE_GROUPS: &[(&str, &str)] = &[
    ("初刻", "初"),
    ("二刻", "初"),
    ("三刻", "三"),
    ("四刻", "三"),
    ("五刻", "五"),
    ("六刻", "五"),
    ("七刻", "七"),
    ("八刻", "七"),
];
/// `shaozi_full_structure.TIANGAN_QISHU`（天干起数）。
static SHAOZI_TIANGAN_QISHU: &[(&str, i64)] = &[
    ("戊", 1), ("乙", 2), ("癸", 2), ("庚", 3), ("辛", 4),
    ("壬", 6), ("甲", 6), ("丁", 7), ("丙", 8), ("己", 9),
];
/// `shaozi_full_structure.DIZHI_QISHU`（地支起数）。
static SHAOZI_DIZHI_QISHU: &[(&str, i64)] = &[
    ("亥", 1), ("子", 1), ("寅", 3), ("卯", 3),
    ("巳", 2), ("午", 2), ("申", 4), ("酉", 4),
    ("辰", 5), ("戌", 5), ("丑", 5), ("未", 5),
];
/// `shaozi_full_structure.DIZHI_PEIGUA`（地支起数 → 卦，index 1..9）。
static SHAOZI_DIZHI_PEIGUA_BY_NUM: &[(i64, &str)] = &[
    (1, "坎"), (2, "坤"), (3, "震"), (4, "巽"), (5, "中宮"),
    (6, "乾"), (7, "兌"), (8, "艮"), (9, "離"),
];
/// `shaozi_full_structure.HELUO_SHU`（天干/地支河洛数，键为两字组合）。
static SHAOZI_HELUO_SHU: &[(&str, i64)] = &[
    ("甲己", 9), ("子午", 9), ("乙庚", 8), ("丑未", 8),
    ("丙辛", 7), ("寅申", 7), ("丁壬", 6), ("卯酉", 6),
    ("戊癸", 5), ("辰戌", 5), ("巳亥", 4),
];

#[inline]
fn table_i64(table: &[(&str, i64)], key: &str, default: i64) -> i64 {
    table
        .iter()
        .find(|(name, _)| *name == key)
        .map(|(_, value)| *value)
        .unwrap_or(default)
}


/// `ShaoziTiaowenDatabase`：CSV → `id → (卦, 條文)`（首次访问时解析一次）。
fn shaozi_tiaowen() -> &'static HashMap<&'static str, (&'static str, &'static str)> {
    static MAP: OnceLock<HashMap<&'static str, (&'static str, &'static str)>> = OnceLock::new();
    MAP.get_or_init(|| {
        let mut map = HashMap::new();
        for line in SHAOZI_TIAOWEN_CSV.split('\n') {
            let mut parts = line.split('\t');
            let (Some(id), Some(gua), Some(text)) = (parts.next(), parts.next(), parts.next()) else {
                continue;
            };
            if id.is_empty() {
                continue;
            }
            map.insert(id, (gua, text));
        }
        map
    })
}

/// `ke_key_for(hour_gz, ke)`：页面刻数 → 64 钥匙时辰键（时支 + 初/三/五/七）。
fn ke_key_for(hour_gz: &str, ke: &str) -> String {
    let branch: String = hour_gz.chars().last().map(|ch| ch.to_string()).unwrap_or_default();
    let group = table_str(SHAOZI_KE_GROUPS, ke, "初");
    if branch.is_empty() {
        ke.to_string()
    } else {
        format!("{branch}{group}")
    }
}

/// `SHAOZI_64_KEYS`（JSON 逐字：数字 → {名稱, 說明, 時辰, 運限, 流年, 特殊, 命格指標}）。
fn shaozi_keys() -> &'static Value {
    static KEYS: OnceLock<Value> = OnceLock::new();
    KEYS.get_or_init(|| serde_json::from_str(SHAOZI_64_KEYS_JSON).expect("shaozi 64 keys json"))
}

/// `get_key_info(number, ke, category)`（含「X三」缺档回落「X初」与两种占位文案）。
fn shaozi_key_info(number: i64, ke: &str, category: &str) -> Value {
    let keys = shaozi_keys();
    let Some(data) = keys.get(number.to_string()) else {
        return json!(format!("第{number}數 資料尚未結構化"));
    };
    if category == "特殊" {
        return data.get("特殊").cloned().unwrap_or_else(|| json!([]));
    }
    match data.get(category) {
        Some(Value::Object(map)) => {
            if let Some(value) = map.get(ke) {
                return value.clone();
            }
            // [Q-262①] 表内多数只有「X初 / X三」两档；缺档回落同支「X初」，仍无 → 占位
            if ke.chars().count() >= 2 {
                let branch: String = ke.chars().take(1).collect();
                if let Some(value) = map.get(&format!("{branch}初")) {
                    return value.clone();
                }
            }
            json!("無此項目資料")
        }
        Some(other) => other.clone(),
        None => json!("查無此類別資料"),
    }
}

/// `YuanHuiYunShi.get_cycle_info()` / `get_life_stage()` / `get_era_description()`。
fn shaozi_yuanhui(birth_year: i64) -> Value {
    const BASE_YEAR: i64 = 1008;
    const YUAN_YEARS: i64 = 129_600;
    const HUI_YEARS: i64 = 10_800;
    const YUN_YEARS: i64 = 360;
    const SHI_YEARS: i64 = 30;
    let since = birth_year - BASE_YEAR;
    let yuan = since.div_euclid(YUAN_YEARS) + 1;
    let mut remaining = since.rem_euclid(YUAN_YEARS);
    let hui = remaining.div_euclid(HUI_YEARS) + 1;
    remaining = remaining.rem_euclid(HUI_YEARS);
    let yun = remaining.div_euclid(YUN_YEARS) + 1;
    remaining = remaining.rem_euclid(YUN_YEARS);
    let shi = remaining.div_euclid(SHI_YEARS) + 1;
    // 注意：yuanhui 文案在参考源码里就是**繁体字面量**（`shaozi_yuanhui.py`），
    // 且 `full.yuanhui` 只经 `json_safe`（无 display_text），故此处必须逐字保留繁体。
    let life_stage = if shi <= 3 {
        "早年（奠基期） - 學習、成長、建立基礎"
    } else if shi <= 6 {
        "中年前期（發展期） - 事業、家庭、社會角色建立"
    } else if shi <= 9 {
        "中晚年（收穫期） - 成果展現、社會地位穩固"
    } else {
        "晚年（傳承期） - 智慧傳承、回顧總結、留名後世"
    };
    let era_stage = if yun <= 4 {
        "上升發展期"
    } else if yun <= 8 {
        "穩定成熟期"
    } else {
        "轉型調整期"
    };
    json!({
        "birth_year": birth_year,
        "cycles": {
            "birth_year": birth_year,
            "元": yuan,
            "會": hui,
            "運": yun,
            "世": shi,
            "對應年數": {"元": YUAN_YEARS, "會": HUI_YEARS, "運": YUN_YEARS, "世": SHI_YEARS},
            "累計年數": {
                "元": (yuan - 1) * YUAN_YEARS,
                "會": (hui - 1) * HUI_YEARS,
                "運": (yun - 1) * YUN_YEARS,
                "世": (shi - 1) * SHI_YEARS,
            },
        },
        "life_stage": life_stage,
        "era_stage": era_stage,
    })
}

/// `webshaozisrv._yuanhui_birth_year`，从公历出生年附近匹配实际使用的年柱。
fn shaozi_yuanhui_birth_year(year: i64, year_pillar: &str) -> i64 {
    [year, year - 1, year + 1].into_iter()
        .find(|candidate| kinjinkou::JIAZI[(candidate - 4).rem_euclid(60) as usize] == year_pillar)
        .unwrap_or(year)
}

/// `calculate_tiangan_number`。
fn shaozi_gan_number(stem: char) -> i64 {
    let key = stem.to_string();
    table_i64(SHAOZI_TIANGAN_QISHU, &key, 5)
}

/// `calculate_dizhi_number`。
fn shaozi_zhi_number(branch: char) -> i64 {
    let key = branch.to_string();
    table_i64(SHAOZI_DIZHI_QISHU, &key, 5)
}

/// `calculate_he_luo(tg, dz)`：先查 `tg+dz`，再查 `dz+tg`，回落 5。
fn shaozi_he_luo(stem: char, branch: char) -> i64 {
    let key1 = format!("{stem}{branch}");
    let key2 = format!("{branch}{stem}");
    table_i64(
        SHAOZI_HELUO_SHU,
        &key1,
        table_i64(SHAOZI_HELUO_SHU, &key2, 5),
    )
}

/// `get_peigua(tg, dz)`：天干卦 + 地支起数对应卦。
fn shaozi_peigua(stem: char, branch: char) -> String {
    let tg_key = stem.to_string();
    let tg_gua = table_str(SHAOZI_TIANGAN_PEIGUA, &tg_key, "中宮");
    let dz_num = shaozi_zhi_number(branch);
    let dz_gua = SHAOZI_DIZHI_PEIGUA_BY_NUM
        .iter()
        .find(|(num, _)| *num == dz_num)
        .map(|(_, gua)| *gua)
        .unwrap_or("中宮");
    format!("{tg_gua}{dz_gua}")
}

/// `tian_shu_cheng_gua(tian_total)`（逐字，含 `or 5` 语义）。
fn shaozi_tian_gua(total: i64) -> i64 {
    if total == 25 {
        5
    } else if total < 25 {
        total
    } else {
        let remainder = (total - 25) % 10;
        if remainder == 0 { 5 } else { remainder }
    }
}

/// `di_shu_cheng_gua(di_total)`（逐字，含 `or 3` 语义）。
fn shaozi_di_gua(total: i64) -> i64 {
    if total == 30 {
        3
    } else if total < 30 {
        total
    } else {
        let remainder = (total - 30) % 10;
        if remainder == 0 { 3 } else { remainder }
    }
}

/// `ba_gua_jia_ze(base)`：`(base+30)%64`，0 → 64。
fn shaozi_ba_gua_jia_ze(base: i64) -> i64 {
    let result = (base + 30) % 64;
    if result == 0 { 64 } else { result }
}


pub fn shaozi(v: &Validated) -> Result<Value, ContractError> {
    let date = v.params.get("date").and_then(Value::as_str).unwrap_or("");
    let time = v.params.get("time").and_then(Value::as_str).unwrap_or("");
    let (year, month, day, hour, minute, second) =
        split_datetime(date, time).ok_or(ContractError::InvalidInput)?;
    // 结果工作台显式传入刻数和钥匙开关；旧调用仍沿用原版默认值。
    let ke = v.options.get("ke").and_then(Value::as_str).unwrap_or(SHAOZI_KE_OPTIONS[0]);
    let use_key = v.options.get("useKey").and_then(Value::as_bool).unwrap_or(true);
    let automatic = authoritative_pillars(v, year, month, day, hour, minute)?;
    let override_pillar = |key: &str, fallback: &str| -> String {
        let text = v.options.get(key).or_else(|| v.params.get(key)).and_then(Value::as_str).unwrap_or("").trim();
        let chars: Vec<char> = text.chars().collect();
        if chars.len() == 2 && "甲乙丙丁戊己庚辛壬癸".contains(chars[0]) && "子丑寅卯辰巳午未申酉戌亥".contains(chars[1]) {
            text.to_string()
        } else { fallback.to_string() }
    };
    let pillar_override = ["yearGz", "monthGz", "dayGz", "hourGz"].iter().any(|key|
        v.options.get(*key).or_else(|| v.params.get(*key)).and_then(Value::as_str).is_some_and(|s| !s.trim().is_empty()));
    let (year_gz, month_gz, day_gz, hour_gz) = (
        override_pillar("yearGz", &automatic.0), override_pillar("monthGz", &automatic.1),
        override_pillar("dayGz", &automatic.2), override_pillar("hourGz", &automatic.3),
    );
    let gender = match v.options.get("shaoziSex").and_then(Value::as_str) {
        Some("female") => "女", Some("male") => "男", _ => gender_cn_java(v, "男"),
    };

    let chars = |gz: &str| -> (char, char) {
        let mut it = gz.chars();
        (it.next().unwrap_or('甲'), it.next().unwrap_or('子'))
    };
    let (y_stem, y_branch) = chars(&year_gz);
    let (m_stem, m_branch) = chars(&month_gz);
    let (d_stem, d_branch) = chars(&day_gz);
    let (h_stem, h_branch) = chars(&hour_gz);

    // ── ShaoziShenShu.calculate ──
    let y_digit = table_i64(SHAOZI_TIANGAN_COLLECTION, &y_stem.to_string(), 5);
    let gua_digit = |stem: char| -> i64 {
        let pei = table_str(SHAOZI_TIANGAN_PEIGUA, &stem.to_string(), "中宮");
        table_i64(SHAOZI_GUA_INDEX, pei, 5)
    };
    let m_digit = gua_digit(m_stem);
    let d_digit = gua_digit(d_stem);
    let h_digit = gua_digit(h_stem);
    let tiaowen_id = format!("{y_digit}{m_digit}{d_digit}{h_digit}");
    let gua_of = |stem: char| -> String {
        table_str(SHAOZI_TIANGAN_PEIGUA, &stem.to_string(), "中宮").to_string()
    };
    let (gua_year, gua_month, gua_day, gua_hour) =
        (gua_of(y_stem), gua_of(m_stem), gua_of(d_stem), gua_of(h_stem));
    let he_luo_year = table_i64(SHAOZI_HELUO_TIANGAN, &y_stem.to_string(), 5);
    let he_luo_day = table_i64(SHAOZI_HELUO_TIANGAN, &d_stem.to_string(), 5);
    let nayin_year = table_str(SHAOZI_NAYIN, &year_gz, "");
    let nayin_day = table_str(SHAOZI_NAYIN, &day_gz, "");
    let day_element = table_str(SHAOZI_STEM_ELEMENT, &d_stem.to_string(), "");
    let entry = shaozi_tiaowen().get(tiaowen_id.as_str()).copied();
    let (gua_name, tiaowen_text) = match entry {
        Some((gua, text)) => (gua, text),
        None => ("", "【條文待補充，請查閱原典】"),
    };
    let collection = match y_digit {
        1 => "子集".to_string(),
        2 => "丑集".to_string(),
        3 => "寅集".to_string(),
        4 => "卯集".to_string(),
        5 => "辰集".to_string(),
        6 => "巳集".to_string(),
        7 => "午集".to_string(),
        8 => "未集".to_string(),
        9 => "申集".to_string(),
        other => format!("{other}集"),
    };
    let note = format!(
        "年位={y_digit}（{gua_year}） 月位={m_digit}（{gua_month}） 日位={d_digit}（{gua_day}） 時位={h_digit}（{gua_hour}）"
    );

    // ── ShaoziFullShenShu.cast_plate ──
    let tg_sum = shaozi_gan_number(y_stem)
        + shaozi_gan_number(m_stem)
        + shaozi_gan_number(d_stem)
        + shaozi_gan_number(h_stem);
    let dz_sum = shaozi_zhi_number(y_branch)
        + shaozi_zhi_number(m_branch)
        + shaozi_zhi_number(d_branch)
        + shaozi_zhi_number(h_branch);
    let he_luo_num = shaozi_he_luo(d_stem, d_branch);
    let tian_gua = shaozi_tian_gua(tg_sum);
    let di_gua = shaozi_di_gua(dz_sum);
    let base_number = shaozi_ba_gua_jia_ze(tian_gua + di_gua);
    let full_tiaowen_id = format!("{:04}", 1000 + base_number);
    // 参考实现的 `data/shaozi_tiaowen_6144.json` 在旧核心里**不存在** → `tiaowen_db` 为空，
    // 故 full.tiaowen_text 恒为源码默认「【條文待補充】」（金标同）。
    let full_tiaowen_text = "【條文待補充】";

    let ke_key = ke_key_for(&hour_gz, ke);
    let mut key_obj = Map::new();
    if use_key {
        if let Some(data) = shaozi_keys().get(base_number.to_string()) {
            let special = data.get("特殊").cloned().unwrap_or_else(|| json!([]));
            let has = |item: &str| -> bool {
                special
                    .as_array()
                    .map(|items| items.iter().any(|value| value.as_str() == Some(item)))
                    .unwrap_or(false)
            };
            key_obj.insert("number".into(), json!(base_number));
            key_obj.insert("名稱".into(), data.get("名稱").cloned().unwrap_or_else(|| json!("")));
            key_obj.insert("說明".into(), data.get("說明").cloned().unwrap_or_else(|| json!("")));
            key_obj.insert("特殊事項".into(), special.clone());
            key_obj.insert("時辰資訊".into(), shaozi_key_info(base_number, &ke_key, "時辰"));
            key_obj.insert("運限資訊".into(), shaozi_key_info(base_number, &ke_key, "運限"));
            if let Some(mingge) = data.get("命格指標") {
                key_obj.insert("命格指標".into(), mingge.clone());
            }
            key_obj.insert("has_克妻".into(), json!(has("克妻")));
            key_obj.insert("has_過房".into(), json!(has("過房")));
            key_obj.insert("has_填房".into(), json!(has("填房")));
            key_obj.insert("has_貴子".into(), json!(has("貴子")));
            key_obj.insert("has_孤".into(), json!(has("孤")));
            key_obj.insert("has_泰".into(), json!(has("泰")));
            key_obj.insert("has_否".into(), json!(has("否")));
        }
    }

    let mut full = Map::new();
    full.insert(
        "input".into(),
        json!({"year": year_gz, "month": month_gz, "day": day_gz, "hour": hour_gz, "ke": ke_key}),
    );
    full.insert("base_number".into(), json!(base_number));
    full.insert("tiaowen_id".into(), json!(full_tiaowen_id));
    full.insert("tiaowen_text".into(), json!(full_tiaowen_text));
    full.insert("gua".into(), json!(shaozi_peigua(d_stem, d_branch)));
    full.insert(
        "calculation".into(),
        json!({
            "天干總數": tg_sum,
            "地支總數": dz_sum,
            "河洛數": he_luo_num,
            "天數成卦": tian_gua,
            "地數成卦": di_gua,
        }),
    );
    if !key_obj.is_empty() {
        full.insert("key".into(), Value::Object(key_obj));
    }
    full.insert("yuanhui".into(), shaozi_yuanhui(shaozi_yuanhui_birth_year(year, &year_gz)));
    let full = Value::Object(full);

    let birth_date=xuanyu_ephe::civil_calendar::format_display_date(year as i32,month as u32,day as u32,'-');
    let birth_dt = format!("{birth_date}T{hour:02}:{minute:02}:{second:02}");
    let basic = json!({
        "birth_data": {
            "birth_dt": birth_dt,
            "year_gz": year_gz,
            "month_gz": month_gz,
            "day_gz": day_gz,
            "hour_gz": hour_gz,
            "gender": gender,
        },
        "year_gz": year_gz,
        "month_gz": month_gz,
        "day_gz": day_gz,
        "hour_gz": hour_gz,
        "year_digit": y_digit,
        "month_digit": m_digit,
        "day_digit": d_digit,
        "hour_digit": h_digit,
        "tiaowen_id": tiaowen_id,
        "gua_name": gua_name,
        "tiaowen_text": tiaowen_text,
        "collection": collection,
        "gua_year": gua_year,
        "gua_month": gua_month,
        "gua_day": gua_day,
        "gua_hour": gua_hour,
        "he_luo_year": he_luo_year,
        "he_luo_day": he_luo_day,
        "nayin_year": nayin_year,
        "nayin_day": nayin_day,
        "day_element": day_element,
        "note": note,
    });

    let shaozi_obj = json!({
        "yearDigit": y_digit,
        "monthDigit": m_digit,
        "dayDigit": d_digit,
        "hourDigit": h_digit,
        "tiaowenId": tiaowen_id,
        "guaName": gua_name,
        "tiaowenText": tiaowen_text,
        "collection": collection,
        "guaYear": gua_year,
        "guaMonth": gua_month,
        "guaDay": gua_day,
        "guaHour": gua_hour,
        "heLuoYear": he_luo_year,
        "heLuoDay": he_luo_day,
        "nayinYear": nayin_year,
        "nayinDay": nayin_day,
        "dayElement": day_element,
        "note": note,
    });

    let mut pan = json!({
        "source": "kinastro",
        "engine": "kinastro-shaozi",
        "technique": "shaozi",
        "title": "邵子神数",
        "dateStr": date,
        "timeStr": time,
        "gender": gender,
        "ke": ke,
        "useKey": use_key,
        "pillarOverride": pillar_override,
        "pillars": [
            {"key": "year", "label": "年柱", "ganzhi": year_gz},
            {"key": "month", "label": "月柱", "ganzhi": month_gz},
            {"key": "day", "label": "日柱", "ganzhi": day_gz},
            {"key": "hour", "label": "时柱", "ganzhi": hour_gz},
        ],
        "basic": basic,
        "shaozi": shaozi_obj,
        "full": full,
        "classics": kinastro_source_sections(
            "邵子神数",
            "洛书九宫起集、后天八卦配卦、四位条文号与 64 钥匙细调。"
        ),
        "capabilities": {
            "inputs": ["date", "time", "gender", "ke", "useKey", "yearGz", "monthGz", "dayGz", "hourGz"],
            "outputs": ["fourPillars", "fourDigits", "tiaowen", "helu", "nayin", "fullStructure", "64Keys", "yuanhui"],
            "keOptions": SHAOZI_KE_OPTIONS,
        },
    });
    crate::mancy_reference_api::apply_display_input(&mut pan, v);
    let sections = shaozi_sections(&pan);
    pan["sections"] = sections;
    crate::shusuan_kinastro::annotate_day_boundary(&mut pan, v);
    pan["snapshot"] = json!(build_snapshot(&pan));
    Ok(pan)
}

/// `webshaozisrv._build_sections(pan)`。
fn shaozi_sections(pan: &Value) -> Value {
    let shaozi = &pan["shaozi"];
    let full = &pan["full"];
    let key = &full["key"];
    let yuanhui = &full["yuanhui"];
    let cycles = &yuanhui["cycles"];
    let cycle_summary = format!(
        "第{}元 · 第{}会 · 第{}运 · 第{}世",
        cycles["元"], cycles["會"], cycles["運"], cycles["世"],
    );
    let pillars = pan["pillars"].as_array().cloned().unwrap_or_default();
    let pillar_rows: Vec<Value> = pillars
        .iter()
        .map(|item| row(item["label"].as_str().unwrap_or(""), &item["ganzhi"]))
        .collect();
    let pair = |left: &str, right: &str| -> Value {
        json!(format!(
            "{}（{}）",
            value_text(&shaozi[left]),
            value_text(&shaozi[right])
        ))
    };
    json!([
        {"title": "起盘", "rows": [
            row("起盘时间", &json!(format!(
                "{} {}",
                crate::mancy_reference_api::display_value(&pan["dateStr"]),
                crate::mancy_reference_api::display_value(&pan["timeStr"])
            ).trim())),
            row("性别", &pan["gender"]),
            row("刻数", &pan["ke"]),
            row("64钥匙细调", &json!(if pan["useKey"].as_bool().unwrap_or(false) { "启用" } else { "关闭" })),
            row("四柱来源", &json!(if pan["pillarOverride"].as_bool().unwrap_or(false) { "手动覆写" } else { "自动换算" })),
        ]},
        {"title": "四柱", "rows": pillar_rows},
        {"title": "四位起数", "rows": [
            row("年位", &pair("yearDigit", "guaYear")),
            row("月位", &pair("monthDigit", "guaMonth")),
            row("日位", &pair("dayDigit", "guaDay")),
            row("时位", &pair("hourDigit", "guaHour")),
            row("条文号", &shaozi["tiaowenId"]),
            row("集", &shaozi["collection"]),
            row("卦名", &shaozi["guaName"]),
        ]},
        {"title": "河洛纳音", "rows": [
            row("年河洛", &shaozi["heLuoYear"]),
            row("日河洛", &shaozi["heLuoDay"]),
            row("年纳音", &shaozi["nayinYear"]),
            row("日纳音", &shaozi["nayinDay"]),
            row("日主五行", &shaozi["dayElement"]),
        ]},
        {"title": "完整结构", "rows": [
            row("基础数", &full["base_number"]),
            row("条文编号", &full["tiaowen_id"]),
            row("卦象", &full["gua"]),
            row("天干总数", &full["calculation"]["天干總數"]),
            row("地支总数", &full["calculation"]["地支總數"]),
            row("河洛数", &full["calculation"]["河洛數"]),
            row("天数成卦", &full["calculation"]["天數成卦"]),
            row("地数成卦", &full["calculation"]["地數成卦"]),
        ]},
        {"title": "64钥匙", "rows": [
            row("钥匙名", &key["名稱"]),
            row("说明", &key["說明"]),
            row("特殊事项", &key["特殊事項"]),
            row("时辰信息", &key["時辰資訊"]),
            row("运限信息", &key["運限資訊"]),
            row("命格指标", &key["命格指標"]),
            row("常用标记", &json!({
                "克妻": key["has_克妻"],
                "过房": key["has_過房"],
                "填房": key["has_填房"],
                "贵子": key["has_貴子"],
                "孤": key["has_孤"],
                "泰": key["has_泰"],
                "否": key["has_否"],
            })),
        ]},
        {"title": "元会运世", "rows": [
            row("出生年", &yuanhui["birth_year"]),
            row("元会运世", &json!(cycle_summary)),
            row("人生阶段", &yuanhui["life_stage"]),
            row("时代阶段", &yuanhui["era_stage"]),
        ]},
        {"title": "条文", "rows": [
            row("基础条文", &shaozi["tiaowenText"]),
            row("完整条文", &full["tiaowen_text"]),
        ]},
    ])
}

#[cfg(test)]
mod tests {
    #[test]
    fn shaozi_golden() {
        crate::goldens::assert_kind("shaozi");
    }
}
