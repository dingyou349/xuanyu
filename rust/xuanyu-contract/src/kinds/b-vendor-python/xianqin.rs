//! xianqin（万化仙禽）BFF 契约：`webxianqinsrv.py` + `vendor/kinastro/astro/chinstar` 逐字移植。
//!
//! 2026-10-23 自 `crate::shusuan_kinastro` 按技法切出（B 类一技法一文件，落地记录见
//! `docs/parity/2026-10-23-b-split-landed.md`）。
//! 数据表 `CHINSTAR_CONSTS_JSON` / `GUI_JIAN_GE_JSON` / `XIANGTAI_FU_JSON` 留在 `crate::shusuan_kinastro`。

use crate::shusuan_kinastro::{row, kinastro_source_sections, build_snapshot, clean_text, gender_cn_java, timezone_to_float, split_datetime, value_text};
use crate::shusuan_kinastro::{CHINSTAR_CONSTS_JSON, GUI_JIAN_GE_JSON, XIANGTAI_FU_JSON};
use crate::{ContractError, Validated};
use serde_json::{json, Map, Value};
use std::sync::OnceLock;

// ════════════════════════════════════════════════════════════════════
// xianqin（万化仙禽）— `webxianqinsrv.py` + `vendor/kinastro/astro/chinstar`
// ════════════════════════════════════════════════════════════════════

fn chinstar() -> &'static Value {
    static CONSTS: OnceLock<Value> = OnceLock::new();
    CONSTS.get_or_init(|| serde_json::from_str(CHINSTAR_CONSTS_JSON).expect("chinstar consts"))
}

fn chin_str_list(key: &str) -> Vec<&'static str> {
    chinstar()[key]
        .as_array()
        .map(|items| items.iter().filter_map(Value::as_str).collect())
        .unwrap_or_default()
}

fn chin_str(key: &str) -> &'static str {
    chinstar()[key].as_str().unwrap_or("")
}

fn chin_map_str(key: &str, lookup: &str) -> &'static str {
    chinstar()[key].get(lookup).and_then(Value::as_str).unwrap_or("")
}

fn chin_qin_index(qin: &str) -> usize {
    chin_str_list("QIN_NAMES")
        .iter()
        .position(|item| *item == qin)
        .unwrap_or(0)
}

fn chin_qin_at(index: usize) -> &'static str {
    let list = chin_str_list("QIN_NAMES");
    list[index % list.len()]
}

fn chin_host_to_qin(host: &str) -> &'static str {
    let hosts = chin_str_list("HOSTS");
    match hosts.iter().position(|item| *item == host) {
        Some(index) => chin_qin_at(index),
        None => chin_qin_at(0),
    }
}

fn chin_qin_to_host(qin: &str) -> &'static str {
    let hosts = chin_str_list("HOSTS");
    hosts[chin_qin_index(qin) % hosts.len()]
}

fn chin_hour_branch_idx(hour: i64) -> i64 {
    ((hour + 1) / 2).rem_euclid(12)
}

fn chin_branch_idx(year: i64) -> i64 {
    (year - 4).rem_euclid(12)
}

fn chin_is_day_birth(hour: i64) -> bool {
    (5..19).contains(&hour)
}

fn chin_season(month: i64) -> &'static str {
    match month {
        1..=3 => "春",
        4..=6 => "夏",
        7..=9 => "秋",
        _ => "冬",
    }
}

fn chin_san_yuan(year: i64) -> &'static str {
    let cycle = (year - 3).rem_euclid(180);
    if cycle < 60 {
        "上元"
    } else if cycle < 120 {
        "中元"
    } else {
        "下元"
    }
}

fn chin_tai_gong_idx(year: i64, month: i64, day: i64, hour: i64) -> i64 {
    let mut pos = chin_branch_idx(year);
    pos = (pos + month - 1).rem_euclid(12);
    pos = (pos + day - 1).rem_euclid(12);
    (pos + chin_hour_branch_idx(hour)).rem_euclid(12)
}

fn chin_tai_xing(san_yuan: &str, birth_day: i64, gender: &str) -> &'static str {
    let table = chinstar()["SAN_YUAN_TABLE"][san_yuan]
        .as_array()
        .cloned()
        .unwrap_or_default();
    let start_host = table.first().and_then(Value::as_str).unwrap_or("箕");
    let hosts = chin_str_list("HOSTS");
    let start_idx = hosts.iter().position(|item| *item == start_host).unwrap_or(0);
    let mut idx = (start_idx as i64 + birth_day - 1).rem_euclid(28);
    let host = hosts[idx as usize];
    if gender.to_uppercase() == "M" && host == "牛" {
        idx = (idx + 1).rem_euclid(28);
    } else if gender.to_uppercase() == "F" && host == "女" {
        idx = (idx + 1).rem_euclid(28);
    }
    chin_qin_at(idx as usize)
}

fn chin_ming_gong_idx(month: i64, hour: i64) -> i64 {
    let sun_palace = (13 - month).rem_euclid(12);
    let hour_idx = chin_hour_branch_idx(hour);
    (sun_palace + (3 - hour_idx)).rem_euclid(12)
}

fn chin_shen_gong_idx(month: i64, day: i64) -> i64 {
    (day - 1 + month * 2).rem_euclid(12)
}

fn chin_palace_branch(ming_gong_idx: i64, palace_idx: i64) -> i64 {
    (ming_gong_idx - palace_idx).rem_euclid(12)
}

fn chin_paired_host(qin: &str) -> &'static str {
    let host = chin_qin_to_host(qin);
    match chinstar()["PAIRING_TABLE"].get(host).and_then(Value::as_str) {
        Some(paired) => chin_host_to_qin(paired),
        // 兜底返回「该禽自身」的静态引用，避免把入参借用带出函数。
        None => chin_qin_at(chin_qin_index(qin)),
    }
}

fn chin_generating_host(qin: &str) -> String {
    let elem = chin_map_str("QIN_ELEMENT", qin);
    let target = chin_map_str("SHENG_WO_MAP", elem);
    let idx = chin_qin_index(qin) as i64;
    for offset in 1..28i64 {
        let candidate = chin_qin_at((idx - offset).rem_euclid(28) as usize);
        if chin_map_str("QIN_ELEMENT", candidate) == target {
            return candidate.to_string();
        }
    }
    qin.to_string()
}

fn chin_overcoming_host(qin: &str) -> String {
    let elem = chin_map_str("QIN_ELEMENT", qin);
    let target = chin_map_str("KE_WO_MAP", elem);
    let idx = chin_qin_index(qin) as i64;
    for offset in 1..28i64 {
        let candidate = chin_qin_at((idx - offset).rem_euclid(28) as usize);
        if chin_map_str("QIN_ELEMENT", candidate) == target {
            return candidate.to_string();
        }
    }
    qin.to_string()
}

fn chin_overcome_by_tai(qin: &str) -> String {
    let elem = chin_map_str("QIN_ELEMENT", qin);
    let target = chin_map_str("KE_MAP", elem);
    let idx = chin_qin_index(qin) as i64;
    for offset in 1..28i64 {
        let candidate = chin_qin_at((idx + offset).rem_euclid(28) as usize);
        if chin_map_str("QIN_ELEMENT", candidate) == target {
            return candidate.to_string();
        }
    }
    qin.to_string()
}

fn chin_same_day_type(qin: &str) -> String {
    let day_type: String = qin.chars().nth(1).map(|ch| ch.to_string()).unwrap_or_default();
    let idx = chin_qin_index(qin) as i64;
    for offset in 1..28i64 {
        let candidate = chin_qin_at((idx + offset).rem_euclid(28) as usize);
        let candidate_type: String = candidate
            .chars()
            .nth(1)
            .map(|ch| ch.to_string())
            .unwrap_or_default();
        if candidate_type == day_type {
            return candidate.to_string();
        }
    }
    qin.to_string()
}

fn chin_evolve(start_qin: &str, target_branch_idx: i64) -> &'static str {
    let start_idx = chin_qin_index(start_qin) as i64;
    chin_qin_at((start_idx + target_branch_idx).rem_euclid(28) as usize)
}

fn chin_ming_xing(tai_xing: &str, ming_gong_idx: i64) -> &'static str {
    chin_evolve(chin_paired_host(tai_xing), ming_gong_idx)
}

fn chin_shen_xing(ming_xing: &str, shen_gong_idx: i64) -> &'static str {
    chin_evolve(chin_paired_host(ming_xing), shen_gong_idx)
}

/// `calc_derived_stars(...)`：13 颗衍生星，顺序与参考实现逐字一致（影响 JSON 键序与吞啖分析顺序）。
fn chin_derived_stars(
    tai_xing: &str,
    _tai_gong_idx: i64,
    ming_gong_idx: i64,
    _shen_gong_idx: i64,
    gender: &str,
    birth_month: i64,
) -> Vec<(&'static str, &'static str)> {
    let pb = |idx: i64| chin_palace_branch(ming_gong_idx, idx);
    let mut stars: Vec<(&'static str, &'static str)> = Vec::new();

    let gen_qin = chin_generating_host(tai_xing);
    stars.push(("田宅星", chin_evolve(&gen_qin, pb(3))));
    stars.push(("福德星", chin_evolve(&gen_qin, pb(10))));

    let over_qin = chin_overcoming_host(tai_xing);
    stars.push(("遷移星", chin_evolve(&over_qin, pb(8))));
    stars.push(("疾厄星", chin_evolve(&over_qin, pb(7))));
    stars.push(("官祿星", chin_evolve(&over_qin, pb(9))));

    let ke_qin = chin_overcome_by_tai(tai_xing);
    stars.push(("財帛星", chin_evolve(&ke_qin, pb(1))));
    stars.push(("奴僕星", chin_evolve(&ke_qin, pb(5))));
    stars.push(("妻妾星", chin_evolve(&ke_qin, pb(6))));

    let same_qin = chin_same_day_type(tai_xing);
    stars.push(("兄弟星", chin_evolve(&same_qin, pb(2))));

    let wife_star = stars
        .iter()
        .find(|(label, _)| *label == "妻妾星")
        .map(|(_, value)| *value)
        .unwrap_or(tai_xing);
    let wife_gen = chin_generating_host(wife_star);
    stars.push(("子息星", chin_evolve(&wife_gen, pb(4))));

    let paired = chin_paired_host(tai_xing);
    stars.push(("相貌星", chin_evolve(paired, pb(11))));

    let month_host = chinstar()["MONTH_STAR_START"][birth_month.to_string()]
        .as_str()
        .unwrap_or("角");
    let month_qin = chin_host_to_qin(month_host);
    stars.push(("科名星", chin_evolve(month_qin, pb(6))));

    let shou_gong = if gender.to_uppercase() == "M" {
        (ming_gong_idx + 1).rem_euclid(12)
    } else {
        (ming_gong_idx - 1).rem_euclid(12)
    };
    let ming_xing = chin_ming_xing(tai_xing, ming_gong_idx);
    stars.push(("壽星", chin_evolve(ming_xing, shou_gong)));

    stars
}

fn chin_yuanchen_xing(ming_xing: &str, ming_gong_idx: i64) -> &'static str {
    chin_evolve(ming_xing, (ming_gong_idx + 6).rem_euclid(12))
}

fn chin_palace_stem(year: i64, branch_idx: i64) -> &'static str {
    let stems = chin_str_list("STEMS");
    let year_stem = stems[((year - 4).rem_euclid(10)) as usize];
    let yin_stem = chin_map_str("WUHU_YIN", year_stem);
    let yin_idx = stems.iter().position(|item| *item == yin_stem).unwrap_or(0) as i64;
    let offset = (branch_idx - 2).rem_euclid(12);
    stems[((yin_idx + offset).rem_euclid(10)) as usize]
}

/// `calc_dayun(...)`：起运虚岁按命星曜、方向按命宫天干阴阳（男阳顺阴逆、女反之）。
fn chin_dayun(year: i64, ming_gong_idx: i64, ming_xing: &str, gender: &str) -> Value {
    let yao: String = ming_xing.chars().nth(1).map(|ch| ch.to_string()).unwrap_or_else(|| "水".into());
    let start_age = chinstar()["QIN_YAO_START_AGE"]
        .get(yao.as_str())
        .and_then(Value::as_i64)
        .unwrap_or(1);
    let gong_stem = chin_palace_stem(year, ming_gong_idx);
    let yang = chin_str_list("YANG_STEMS").contains(&gong_stem);
    let forward = if gender.to_uppercase() == "M" { yang } else { !yang };
    let branches = chin_str_list("BRANCHES");
    let mut limits = Vec::new();
    let mut age = start_age;
    for index in 0..12i64 {
        let step = if forward { index } else { -index };
        let gong = (ming_gong_idx + step).rem_euclid(12);
        limits.push(json!({
            "palace_branch": branches[gong as usize],
            "age_start": age,
            "age_end": age + 9,
        }));
        age += 10;
    }
    json!({
        "start_age": start_age,
        "forward": forward,
        "palace_stem": gong_stem,
        "note": "萬化仙禽:命星宮天干陰陽定順逆(男陽順陰逆、女反);三僚作男女皆順·待校",
        "limits": limits,
    })
}

/// `calc_liunian(tai_xing, up_to=60)`。
fn chin_liunian(tai_xing: &str, up_to: i64) -> Value {
    let start = chin_qin_index(tai_xing) as i64;
    let items: Vec<Value> = (1..=up_to)
        .map(|age| {
            json!({
                "age": age,
                "qin": chin_qin_at((start + age - 1).rem_euclid(28) as usize),
            })
        })
        .collect();
    Value::Array(items)
}

/// `calc_guchen_guasu(year)`。
fn chin_guchen_guasu(year: i64) -> Value {
    let branches = chin_str_list("BRANCHES");
    let zhi = branches[chin_branch_idx(year) as usize];
    let pair = chinstar()["GUCHEN_GUASU"][zhi]
        .as_array()
        .cloned()
        .unwrap_or_default();
    let pick = |index: usize| -> String {
        pair.get(index)
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string()
    };
    json!({"year_branch": zhi, "guchen": pick(0), "guasu": pick(1)})
}

/// `judge_swallow(qin1, qin2)`：吞/啗/合/戰/無。
fn chin_judge_swallow(qin1: &str, qin2: &str) -> &'static str {
    if qin1 == qin2 {
        return "合";
    }
    if let Some(rule) = chinstar()["SWALLOW_RULES"].get(qin1) {
        if let Some(value) = rule.get(qin2).and_then(Value::as_str) {
            return match value {
                "吞" => "吞",
                "啗" => "啗",
                "合" => "合",
                _ => "戰",
            };
        }
    }
    if let Some(rule) = chinstar()["SWALLOW_RULES"].get(qin2) {
        if let Some(value) = rule.get(qin1).and_then(Value::as_str) {
            return match value {
                "吞" | "啗" => "戰",
                "合" => "合",
                _ => "戰",
            };
        }
    }
    let e1 = chin_map_str("QIN_ELEMENT", qin1);
    let e2 = chin_map_str("QIN_ELEMENT", qin2);
    if e1 == e2 {
        return "合";
    }
    if chin_map_str("SHENG_MAP", e1) == e2 || chin_map_str("SHENG_MAP", e2) == e1 {
        return "合";
    }
    if chin_map_str("KE_MAP", e1) == e2 {
        return "啗";
    }
    if chin_map_str("KE_MAP", e2) == e1 {
        return "戰";
    }
    "無"
}

/// `judge_pattern(...)`：得时/得地/日夜配合 → 上/中/下格。
fn chin_judge_pattern(tai_xing: &str, ming_gong_idx: i64, birth_month: i64, hour: i64) -> Value {
    let season = chin_season(birth_month);
    let is_day = chin_is_day_birth(hour);
    let mut reasons: Vec<String> = Vec::new();
    let season_list = chinstar()["SEASON_QIN"][season]
        .as_array()
        .cloned()
        .unwrap_or_default();
    let in_season = season_list
        .iter()
        .any(|item| item.as_str() == Some(tai_xing));
    if in_season {
        reasons.push(format!("{tai_xing}於{season}季得時"));
    }
    let branches = chin_str_list("BRANCHES");
    let ming_elem = chinstar()["BRANCH_ELEMENT"][ming_gong_idx.to_string()]
        .as_str()
        .unwrap_or("");
    let qin_elem = chin_map_str("QIN_ELEMENT", tai_xing);
    let in_place = ming_elem == qin_elem || chin_map_str("SHENG_MAP", ming_elem) == qin_elem;
    if in_place {
        reasons.push(format!(
            "命宮{}({ming_elem})生/助{tai_xing}({qin_elem})，得地",
            branches[ming_gong_idx as usize]
        ));
    }
    let day_type: String = tai_xing.chars().nth(1).map(|ch| ch.to_string()).unwrap_or_default();
    let mut day_match = false;
    if (day_type == "日" || day_type == "火") && is_day {
        day_match = true;
        reasons.push("日/火禽日生，得氣".into());
    } else if (day_type == "月" || day_type == "水") && !is_day {
        day_match = true;
        reasons.push("月/水禽夜生，得氣".into());
    }
    let score = [in_season, in_place, day_match].iter().filter(|flag| **flag).count();
    let (grade, head) = if score >= 2 {
        ("上格", "福祿上格：得時得地")
    } else if score == 1 {
        ("中格", "中格：部分得時得地")
    } else {
        ("下格", "貧賤下格：失時失地")
    };
    reasons.insert(0, head.to_string());
    json!({"grade": grade, "reason": reasons.join("；")})
}

/// `lookup_xiangtai(zhu, tai)`：命中返回条目，否则 null。
fn chin_lookup_xiangtai(zhu: &str, tai: &str) -> Value {
    static XIANG: OnceLock<Value> = OnceLock::new();
    let data = XIANG.get_or_init(|| serde_json::from_str(XIANGTAI_FU_JSON).expect("xiangtai json"));
    let empty: Vec<Value> = Vec::new();
    for entry in data.as_array().unwrap_or(&empty) {
        if entry["zhu"].as_str() == Some(zhu) && entry["tai"].as_str() == Some(tai) {
            return entry.clone();
        }
    }
    Value::Null
}

fn chin_gui_jian() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| serde_json::from_str(GUI_JIAN_GE_JSON).expect("gui jian json"))
}

/// `lookup_gui_ge / lookup_jian_ge`（按 `貴格`/`賤格` 取该禽列表）。
fn chin_lookup_ge(section: &str, qin: &str) -> Vec<Value> {
    chin_gui_jian()[section]
        .get(qin)
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
}

/// `lookup_fulu_patterns / lookup_pinjian_patterns`（`stars` 字段包含该禽即命中）。
fn chin_lookup_patterns(section: &str, qin: &str) -> Vec<Value> {
    let empty: Vec<Value> = Vec::new();
    chin_gui_jian()[section]
        .as_array()
        .cloned()
        .unwrap_or(empty)
        .into_iter()
        .filter(|pattern| {
            pattern["stars"]
                .as_str()
                .map(|stars| stars.contains(qin))
                .unwrap_or(false)
        })
        .collect()
}

/// `WanHuaXianQin.build_chart(year, month, day, hour, gender)`。
fn chin_build_chart(year: i64, month: i64, day: i64, hour: i64, gender: &str) -> Value {
    let san_yuan = chin_san_yuan(year);
    let tai_gong_idx = chin_tai_gong_idx(year, month, day, hour);
    let tai_xing = chin_tai_xing(san_yuan, day, gender);
    let ming_gong_idx = chin_ming_gong_idx(month, hour);
    let shen_gong_idx = chin_shen_gong_idx(month, day);
    let is_day = chin_is_day_birth(hour);
    let branches = chin_str_list("BRANCHES");
    let palace_names = chin_str_list("PALACE_NAMES");

    let ming_xing = chin_ming_xing(tai_xing, ming_gong_idx);
    let shen_xing = chin_shen_xing(ming_xing, shen_gong_idx);
    let derived = chin_derived_stars(tai_xing, tai_gong_idx, ming_gong_idx, shen_gong_idx, gender, month);

    let mut twelve = Map::new();
    for (index, name) in palace_names.iter().enumerate() {
        let br = chin_palace_branch(ming_gong_idx, index as i64);
        twelve.insert((*name).to_string(), json!(branches[br as usize]));
    }

    // 吞啖分析：胎星 vs 命星/身星/各衍生星（保持插入序）
    let mut swallow = Map::new();
    let mut key_stars: Vec<(&str, &str)> = vec![("命星", ming_xing), ("身星", shen_xing)];
    key_stars.extend(derived.iter().copied());
    for (label, qin) in key_stars {
        if qin != tai_xing {
            swallow.insert(
                format!("胎星({tai_xing}) vs {label}({qin})"),
                json!(chin_judge_swallow(tai_xing, qin)),
            );
        }
    }

    let personality_tai = chin_map_str_owned("PERSONALITY_DICT", tai_xing, "無對應情性賦");
    let personality_ming = chin_map_str_owned("PERSONALITY_DICT", ming_xing, "無對應情性賦");
    let pattern = chin_judge_pattern(tai_xing, ming_gong_idx, month, hour);
    let yuanchen_xing = chin_yuanchen_xing(ming_xing, ming_gong_idx);
    let dayun = chin_dayun(year, ming_gong_idx, ming_xing, gender);
    let liunian = chin_liunian(tai_xing, 60);
    let shensha = chin_guchen_guasu(year);

    let mut derived_map = Map::new();
    for (label, qin) in &derived {
        derived_map.insert((*label).to_string(), json!(qin));
    }

    json!({
        "basic_info": {
            "year": year,
            "month": month,
            "day": day,
            "hour": hour,
            "gender": if gender.to_uppercase() == "M" { "男" } else { "女" },
            "san_yuan": san_yuan,
            "day_night": if is_day { "日生" } else { "夜生" },
            "season": chin_season(month),
        },
        "palaces": {
            "tai_gong": {"name": "胎宮", "branch": branches[tai_gong_idx as usize]},
            "ming_gong": {"name": "命宮", "branch": branches[ming_gong_idx as usize]},
            "shen_gong": {"name": "身宮", "branch": branches[shen_gong_idx as usize]},
            "twelve": twelve,
        },
        "stars": {
            "tai_xing": tai_xing,
            "ming_xing": ming_xing,
            "shen_xing": shen_xing,
            "yuanchen_xing": yuanchen_xing,
            "derived": derived_map,
        },
        "dayun": dayun,
        "liunian": liunian,
        "shensha": shensha,
        "swallow_analysis": swallow,
        "personality": {
            "tai_xing": format!("{tai_xing}：{personality_tai}"),
            "ming_xing": format!("{ming_xing}：{personality_ming}"),
        },
        "pattern": pattern,
    })
}

fn chin_map_str_owned(table: &str, lookup: &str, default: &str) -> String {
    chinstar()[table]
        .get(lookup)
        .and_then(Value::as_str)
        .unwrap_or(default)
        .to_string()
}

/// `_build_palace_cards(chart)`。
fn xianqin_palace_cards(chart: &Value) -> Value {
    let twelve = chart["palaces"]["twelve"].as_object().cloned().unwrap_or_default();
    let stars = &chart["stars"];
    let derived = &stars["derived"];
    let star_map: Vec<(Vec<&str>, &str, Value)> = vec![
        (vec!["命"], "命星", stars["ming_xing"].clone()),
        (vec!["財帛", "财帛"], "财帛星", derived["財帛星"].clone()),
        (vec!["兄弟"], "兄弟星", derived["兄弟星"].clone()),
        (vec!["田宅"], "田宅星", derived["田宅星"].clone()),
        (vec!["子女", "子息"], "子息星", derived["子息星"].clone()),
        (vec!["奴僕", "奴仆"], "奴仆星", derived["奴僕星"].clone()),
        (vec!["夫妻", "妻妾"], "妻妾星", derived["妻妾星"].clone()),
        (vec!["疾厄"], "疾厄星", derived["疾厄星"].clone()),
        (vec!["遷移", "迁移"], "迁移星", derived["遷移星"].clone()),
        (vec!["官祿", "官禄"], "官禄星", derived["官祿星"].clone()),
        (vec!["福德"], "福德星", derived["福德星"].clone()),
        (vec!["相貌"], "相貌星", derived["相貌星"].clone()),
    ];
    let normalize = |value: &str| -> String {
        value
            .replace('宮', "宫")
            .replace('財', "财")
            .replace('僕', "仆")
            .replace('遷', "迁")
            .replace('祿', "禄")
            .replace('妾', "妻")
            .replace('宫', "")
    };
    let mut cards: Vec<Value> = Vec::new();
    for (index, (name, branch)) in twelve.iter().enumerate() {
        let normalized_name = normalize(name);
        let mut matched: Vec<String> = Vec::new();
        for (names, label, qin) in &star_map {
            if qin.is_null() {
                continue;
            }
            let qin_text = qin.as_str().unwrap_or("");
            if qin_text.is_empty() {
                continue;
            }
            if names.iter().any(|item| normalized_name.contains(&normalize(item))) {
                matched.push(format!("{label}：{qin_text}"));
                break;
            }
        }
        cards.push(json!({
            "key": format!("{index}_{name}"),
            "name": name,
            "branch": branch,
            "stars": matched,
        }));
    }
    Value::Array(cards)
}

/// `xianqin.status` 的农历换算：`_solar_to_lunar_accurate` 的等价物。
/// 返回 `(lunar_year, lunar_month, lunar_day, is_leap)`；精度依赖引擎的农历月序与闰月标记。
fn xianqin_lunar(date: &str, year: i64, month: i64, day: i64) -> Result<(i64, i64, i64, bool), ContractError> {
    let cal = xuanyu_bazi::kin_civil_calendar::compute_calendar(&json!({
        "date": date,
        "time": "12:00:00",
        "zone": "+08:00",
        "timeAlg": 0,
        "after23NewDay": 0,
        "lateZiHourUseNextDay": 0,
    }))
    .map_err(ContractError::Engine)?;
    let lunar_month = cal["nongli"]["monthNum"].as_i64().unwrap_or(1);
    let lunar_day = cal["nongli"]["dayNum"].as_i64().unwrap_or(1);
    let is_leap = cal["nongli"]["leap"].as_bool().unwrap_or(false);
    // 农历年界＝春节：农历 11/12 月若落在公历 1–2 月属上一农历年；落在公历 12 月仍属当年。
    let astronomical_year=xuanyu_ephe::civil_calendar::astro_year(year as i32) as i64;
    let lunar_year = astronomical_year - i64::from(month <= 2 && lunar_month >= 11);
    let _ = day;
    Ok((lunar_year, lunar_month, lunar_day, is_leap))
}

pub fn xianqin(v: &Validated) -> Result<Value, ContractError> {
    let gender = if let Some(sex) = v.options.get("xianqinSex").and_then(Value::as_str) {
        if sex == "female" { "女" } else { "男" }
    } else if crate::mancy_reference_api::raw_input(v).is_some() {
        if v.params["gender"] == "female" { "女" } else { "男" }
    } else { gender_cn_java(v, "男") };
    xianqin_with_gender(v, gender)
}

/// 主命盘原生入口：支持参考端的自动、手动农历及公历数字入式。
/// 旧 Java 兼容入口的性别语义保持不变，避免影响历史金标。
pub fn xianqin_native(params: &Value) -> Result<Value, ContractError> {
    crate::only_fields(params, &["date", "time", "zone", "gender", "calendarMode", "lunarYear", "lunarMonth", "lunarDay"])?;
    crate::check_date(params, "date")?;
    crate::check_time(params, "time")?;
    crate::check_zone(params, "zone")?;
    let gender = match params.get("gender").and_then(Value::as_str) {
        Some("male") => "男",
        Some("female") => "女",
        _ => return Err(ContractError::InvalidInput),
    };
    let v = Validated {
        module: crate::find_module("xianqin").ok_or(ContractError::InvalidInput)?,
        params: params.clone(),
        options: Map::new(),
    };
    let mut pan = xianqin_with_gender(&v, gender)?;
    pan["capabilities"]["inputs"] = json!(["date", "time", "zone", "gender", "calendarMode", "lunarYear", "lunarMonth", "lunarDay"]);
    Ok(pan)
}

/// Manual anchors accept numeric form fields; empty values follow the computed lunar date.
fn lunar_anchor(params: &Value, key: &str) -> Result<Option<i64>, ContractError> {
    match params.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(value)) if value.trim().is_empty() => Ok(None),
        Some(Value::String(value)) => value.trim().parse::<i64>().map(Some).map_err(|_| ContractError::InvalidInput),
        Some(value) => value.as_i64().map(Some).ok_or(ContractError::InvalidInput),
    }
}

fn xianqin_with_gender(v: &Validated, gender_cn: &str) -> Result<Value, ContractError> {
    let date = v.params.get("date").and_then(Value::as_str).unwrap_or("");
    let time = v.params.get("time").and_then(Value::as_str).unwrap_or("");
    let (year, month, day, hour, _minute, _second) =
        split_datetime(date, time).ok_or(ContractError::InvalidInput)?;
    let zone_text = v.params.get("zone").and_then(Value::as_str).unwrap_or("+08:00");
    let timezone_value = timezone_to_float(zone_text);
    let (mode, mode_label) = match v.params.get("calendarMode").and_then(Value::as_str).unwrap_or("") {
        "" | "autoLunar" => ("autoLunar", "自动换算农历"),
        "manualLunar" => ("manualLunar", "手动农历"),
        "solarAsLunar" => ("solarAsLunar", "公历数值入式"),
        _ => return Err(ContractError::InvalidInput),
    };
    let male = gender_cn == "男";
    let gender = if male { "M" } else { "F" };

    let (lunar_year, lunar_month, lunar_day, is_leap) = match mode {
        "solarAsLunar" => (xuanyu_ephe::civil_calendar::astro_year(year as i32) as i64, month, day.min(30), false),
        "manualLunar" => {
            let (auto_year, auto_month, auto_day, auto_leap) = xianqin_lunar(date, year, month, day)?;
            let chosen_year = lunar_anchor(&v.params, "lunarYear")?;
            let chosen_month = lunar_anchor(&v.params, "lunarMonth")?;
            let chosen_day = lunar_anchor(&v.params, "lunarDay")?;
            let lunar_year = match chosen_year {
                Some(value) if value != 0 && (-99999..=99999).contains(&value) => xuanyu_ephe::civil_calendar::astro_year(value as i32) as i64,
                Some(_) => return Err(ContractError::InvalidInput),
                None => auto_year,
            };
            (lunar_year, chosen_month.unwrap_or(auto_month).clamp(1, 12), chosen_day.unwrap_or(auto_day).clamp(1, 30),
             chosen_year.is_none() && chosen_month.is_none() && chosen_day.is_none() && auto_leap)
        }
        _ => xianqin_lunar(date, year, month, day)?,
    };
    let chart = chin_build_chart(lunar_year, lunar_month, lunar_day, hour, gender);

    let stars = &chart["stars"];
    let tai_xing = stars["tai_xing"].as_str().unwrap_or("");
    let ming_xing = stars["ming_xing"].as_str().unwrap_or("");
    // `lookup_gui_ge(tai) + lookup_gui_ge(ming)`：Python 是 list 拼接，故此处显式 extend。
    let mut gui = chin_lookup_ge("貴格", tai_xing);
    gui.extend(chin_lookup_ge("貴格", ming_xing));
    let mut jian = chin_lookup_ge("賤格", tai_xing);
    jian.extend(chin_lookup_ge("賤格", ming_xing));
    let mut fulu = chin_lookup_patterns("福祿上格", tai_xing);
    fulu.extend(chin_lookup_patterns("福祿上格", ming_xing));
    let mut pinjian = chin_lookup_patterns("貧賤下命", tai_xing);
    pinjian.extend(chin_lookup_patterns("貧賤下命", ming_xing));
    let literature = json!({
        "xiangtai": chin_lookup_xiangtai(ming_xing, tai_xing),
        "gui": gui,
        "jian": jian,
        "fulu": fulu,
        "pinjian": pinjian,
    });

    let hosts = chin_str_list("HOSTS");
    let qin_names = chin_str_list("QIN_NAMES");
    let palette: Vec<Value> = hosts
        .iter()
        .zip(qin_names.iter())
        .map(|(host, qin)| {
            json!({
                "host": host,
                "qin": qin,
                "element": chin_map_str("QIN_ELEMENT", qin),
            })
        })
        .collect();

    let rules = json!({
        "palaceNames": chinstar()["PALACE_NAMES"],
        "sanYuanTable": chinstar()["SAN_YUAN_TABLE"],
        "pairingTable": chinstar()["PAIRING_TABLE"],
        "monthStarStart": chinstar()["MONTH_STAR_START"],
        "seasonQin": chinstar()["SEASON_QIN"],
        "personality": chinstar()["PERSONALITY_DICT"],
        "zhengXiang": chinstar()["ZHENG_XIANG_DICT"],
        "swallowRules": chinstar()["SWALLOW_RULES"],
    });

    let mut pan = json!({
        "source": "kinastro",
        "engine": "kinastro-xianqin",
        "technique": "xianqin",
        "title": "万化仙禽",
        "dateStr": date,
        "timeStr": time,
        "calendarMode": mode,
        "calendarModeLabel": mode_label,
        "timezone": timezone_value,
        "lunar": {
            "year": xuanyu_ephe::civil_calendar::display_year(lunar_year as i32),
            "month": lunar_month,
            "day": lunar_day,
            "isLeap": is_leap,
        },
        "gender": gender_cn,
        "xianqin": chart,
        "palaceCards": xianqin_palace_cards(&chart),
        "palette": palette,
        "literature": literature,
        "rules": rules,
        "classics": kinastro_source_sections(
            "万化仙禽",
            "二十八宿禽星、十二宫、吞啖合战、相胎赋与贵贱格。"
        ),
        "capabilities": {
            "inputs": ["date", "time", "gender", "calendarMode", "lunarYear", "lunarMonth", "lunarDay"],
            "outputs": ["sanYuan", "taiGong", "mingGong", "shenGong", "taiMingShenStars", "derivedStars", "swallow", "personality", "patterns", "xiangtai", "guijian", "palaceRules", "pairing", "seasonRules", "zhengXiang"],
            "calendarModes": [
                {"key": "autoLunar", "label": "自动换算农历"},
                {"key": "manualLunar", "label": "手动农历"},
                {"key": "solarAsLunar", "label": "公历数值入式"},
            ],
        },
    });
    crate::mancy_reference_api::apply_display_input(&mut pan, v);
    let sections = xianqin_sections(&pan);
    pan["sections"] = sections;
    pan["snapshot"] = json!(build_snapshot(&pan));
    Ok(pan)
}

/// 星阙 v3.15.0 `webxianqinsrv._fmt_ge_entries` 的格局条目正文。
fn literature_pattern_text(entries: &Value) -> Value {
    let lines: Vec<String> = entries.as_array().into_iter().flatten().filter_map(|entry| {
        let Some(fields) = entry.as_object() else {
            let text = clean_text(Some(entry), "");
            return (!text.is_empty()).then_some(text);
        };
        let mut name = clean_text(fields.get("name"), "");
        if name.is_empty() {
            return None;
        }
        for (key, open, close) in [
            ("ganzhi", "(", ")"),
            ("stars", "〔", "〕"),
            ("condition", ":", ""),
        ] {
            let text = clean_text(fields.get(key), "");
            if !text.is_empty() {
                name.push_str(open);
                name.push_str(&text);
                name.push_str(close);
            }
        }
        Some(name)
    }).collect();
    Value::String(lines.join("、"))
}

/// `webxianqinsrv._build_sections(pan)`。
fn xianqin_sections(pan: &Value) -> Value {
    let chart = &pan["xianqin"];
    let basic = &chart["basic_info"];
    let palaces = &chart["palaces"];
    let stars = &chart["stars"];
    let pattern = &chart["pattern"];
    let literature = &pan["literature"];
    let dayun = &chart["dayun"];
    let liunian = chart["liunian"].as_array().cloned().unwrap_or_default();
    let shensha = &chart["shensha"];
    let limits: Vec<Value> = dayun["limits"]
        .as_array()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|item| {
            row(
                &format!("{}-{}岁", value_text(&item["age_start"]), value_text(&item["age_end"])),
                &json!(format!("{}宫", value_text(&item["palace_branch"]))),
            )
        })
        .collect();
    let mut dayun_rows = vec![
        row("起运虚岁", &dayun["start_age"]),
        row("行限方向", &json!(if dayun["forward"].as_bool().unwrap_or(false) { "顺行" } else { "逆行" })),
        row("命宫天干", &dayun["palace_stem"]),
    ];
    dayun_rows.extend(limits);
    dayun_rows.push(row("方向说明", &dayun["note"]));
    let mut liunian_rows = vec![row("起法", &json!("胎星起一岁,逐年一宿往前演(胎斗→一岁斗、二岁牛…)"))];
    for item in liunian.iter().take(12) {
        liunian_rows.push(row(&format!("{}岁", value_text(&item["age"])), &item["qin"]));
    }
    let guchen = value_text(&shensha["guchen"]);
    let guasu = value_text(&shensha["guasu"]);
    let derived_rows: Vec<Value> = stars["derived"]
        .as_object()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|(key, value)| row(key, value))
        .collect();
    let palace_rows: Vec<Value> = palaces["twelve"]
        .as_object()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|(key, value)| row(key, value))
        .collect();
    let swallow_rows: Vec<Value> = chart["swallow_analysis"]
        .as_object()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|(key, value)| row(key, value))
        .collect();
    let palette_rows: Vec<Value> = pan["palette"]
        .as_array()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|item| {
            row(
                &value_text(&item["host"]),
                &json!(format!("{} · {}", value_text(&item["qin"]), value_text(&item["element"]))),
            )
        })
        .collect();
    let palace_order_rows: Vec<Value> = chin_str_list("PALACE_NAMES")
        .iter()
        .enumerate()
        .map(|(index, name)| row(&(index + 1).to_string(), &json!(name)))
        .collect();
    let san_yuan_rows: Vec<Value> = pan["rules"]["sanYuanTable"]
        .as_object()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|(key, value)| row(key, value))
        .collect();
    let pairing_rows: Vec<Value> = pan["rules"]["pairingTable"]
        .as_object()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|(key, value)| row(key, value))
        .collect();
    let month_star_rows: Vec<Value> = pan["rules"]["monthStarStart"]
        .as_object()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|(key, value)| row(&format!("{key}月"), value))
        .collect();
    let season_rows: Vec<Value> = pan["rules"]["seasonQin"]
        .as_object()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|(key, value)| row(key, value))
        .collect();
    let personality_rows: Vec<Value> = pan["rules"]["personality"]
        .as_object()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|(key, value)| row(key, value))
        .collect();
    let zheng_xiang_rows: Vec<Value> = pan["rules"]["zhengXiang"]
        .as_object()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|(key, value)| row(key, value))
        .collect();
    let swallow_rule_rows: Vec<Value> = pan["rules"]["swallowRules"]
        .as_object()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|(key, value)| row(key, value))
        .collect();
    json!([
        {"title": "起盘", "rows": [
            row("起盘时间", &json!(format!(
                "{} {}",
                crate::mancy_reference_api::display_value(&pan["dateStr"]),
                crate::mancy_reference_api::display_value(&pan["timeStr"])
            ).trim())),
            row("入式历法", &pan["calendarModeLabel"]),
            row("农历年", &pan["lunar"]["year"]),
            row("农历月", &basic["month"]),
            row("农历日", &basic["day"]),
            row("小时", &basic["hour"]),
            row("性别", &basic["gender"]),
            row("三元", &basic["san_yuan"]),
            row("昼夜", &basic["day_night"]),
            row("季令", &basic["season"]),
        ]},
        {"title": "三宫", "rows": [
            row("胎宫", &palaces["tai_gong"]["branch"]),
            row("命宫", &palaces["ming_gong"]["branch"]),
            row("身宫", &palaces["shen_gong"]["branch"]),
        ]},
        {"title": "三星·元辰", "rows": [
            row("胎星", &stars["tai_xing"]),
            row("命星", &stars["ming_xing"]),
            row("身星", &stars["shen_xing"]),
            row("元辰禽", &stars["yuanchen_xing"]),
        ]},
        {"title": "大限", "rows": dayun_rows},
        {"title": "流年小限", "rows": liunian_rows},
        {"title": "神煞·待校", "rows": [
            row("孤辰", &json!(if guchen.is_empty() { String::new() } else { format!("{guchen}宫") })),
            row("寡宿", &json!(if guasu.is_empty() { String::new() } else { format!("{guasu}宫") })),
            row("鉴形赋", &json!("开篇:三才奠位,五行化生。主旨:颜回仁学早岁夭亡,盗跖凶顽年高矍铄(论穷达寿夭)。中段逐字待纸本核。")),
            row("三世相", &json!("体系B(前世/今生/来世·三世书):以生年尾数配农历生月查财禄/田园/婚姻表。三世书表逐字待纸本核,本期未算。")),
        ]},
        {"title": "衍生星", "rows": derived_rows},
        {"title": "十二宫", "rows": palace_rows},
        {"title": "吞啖合战", "rows": swallow_rows},
        {"title": "情性与格局", "rows": [
            row("胎星情性", &chart["personality"]["tai_xing"]),
            row("命星情性", &chart["personality"]["ming_xing"]),
            row("格局", &pattern["grade"]),
            row("判语", &pattern["reason"]),
            row("相胎赋", &literature["xiangtai"]),
            row("贵格", &literature_pattern_text(&literature["gui"])),
            row("贱格", &literature_pattern_text(&literature["jian"])),
            row("福禄上格", &literature_pattern_text(&literature["fulu"])),
            row("贫贱下命", &literature_pattern_text(&literature["pinjian"])),
        ]},
        {"title": "二十八宿禽", "rows": palette_rows},
        {"title": "十二宫顺序", "rows": palace_order_rows},
        {"title": "三元起宿", "rows": san_yuan_rows},
        {"title": "合宿表", "rows": pairing_rows},
        {"title": "科名月宿", "rows": month_star_rows},
        {"title": "四季得时", "rows": season_rows},
        {"title": "情性赋全表", "rows": personality_rows},
        {"title": "二十八宿正像", "rows": zheng_xiang_rows},
        {"title": "吞啖合战规则", "rows": swallow_rule_rows},
        {"title": "贵贱赋摘要", "rows": [
            row("古人贵赋", &json!(chin_str("NOBLE_DESC"))),
            row("古人贱赋", &json!(chin_str("POOR_DESC"))),
        ]},
    ])
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    #[test]
    fn xianqin_explicit_gender_matches_current_reference_path() {
        let mut request = json!({"kind":"xianqin","name":"current Windows","params":{
            "date":"1990-05-18","time":"16:30:25","zone":"+08:00","latitude":39.9,"longitude":116.4,"gender":"female"
        }});
        let legacy = crate::calculate_legacy(&crate::validate(&request).unwrap()).unwrap();
        assert_eq!(legacy["gender"], "男");
        request["params"]["options"] = json!({"xianqinSex":"female"});
        let result = crate::calculate_legacy(&crate::validate(&request).unwrap()).unwrap();
        let raw = crate::mancy_reference_api::calculate("xianqin", &json!({
            "date":"1990-05-18","time":"16:30:25","zone":"+08:00","gender":"female"
        })).unwrap();
        assert_eq!(result, raw);
        assert_eq!(result["gender"], "女");
    }

    #[test]
    fn xianqin_golden() {
        crate::goldens::assert_kind("xianqin");
    }
}
