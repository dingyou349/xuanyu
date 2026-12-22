//! Reference `suanpan_full_structure.py` and `tieban_diviner.py` calculator.
//! Verse database is copied byte-for-byte from the reference release:
//! vendor/kinastro/astro/tieban/data/suanpan_tiaowen_full.json
//! SHA-256 e0574ed217f0ae8f56161cac97d785f9fa8d7ddf7f5f8c18ddab7eaf04076993.
use crate::shusuan_kinastro::{table_str, SHAOZI_NAYIN};
use kintieban::{BRANCHES, STEMS};
use serde_json::{json, Map, Value};
use std::sync::OnceLock;

fn verses() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| {
        serde_json::from_str(xuanyu_ephe::pack_str!(
            "shusuan",
            "suanpan_tiaowen_full.json",
            "suanpan_tiaowen_full.json"
        ))
        .expect("embedded suanpan verse database")
    })
}

fn verse(department: &str, gender: &str, total: i64) -> Value {
    let gender_type = if gender == "女" { "女命" } else { "男命" };
    let Some(table) = verses().get(department).and_then(|d| d.get(gender_type)).and_then(Value::as_object) else {
        return Value::Null;
    };
    let number = total.to_string();
    if let Some(entry) = table.get(&number) { return entry.clone(); }
    if let Some((_, entry)) = table.iter().find(|(key, _)| key.trim_start_matches('0') == number.trim_start_matches('0')) {
        return entry.clone();
    }
    let mut keys: Vec<&str> = table.keys().map(String::as_str).collect();
    keys.sort_unstable();
    if keys.is_empty() { return Value::Null; }
    table.get(keys[total.rem_euclid(keys.len() as i64) as usize]).cloned().unwrap_or(Value::Null)
}

fn stats() -> Value {
    let mut by_department = Map::new();
    let mut total = 0usize;
    let mut departments = Vec::new();
    if let Some(data) = verses().as_object() {
        for (department, groups) in data {
            let mut counts = Map::new();
            if let Some(groups) = groups.as_object() {
                for (gender, entries) in groups {
                    let count = entries.as_object().map_or(0, Map::len);
                    total += count;
                    counts.insert(gender.clone(), json!(count));
                }
            }
            departments.push(json!(department));
            by_department.insert(department.clone(), Value::Object(counts));
        }
    }
    json!({"total":total, "by_department":by_department, "departments":departments})
}

fn compute(pillars: [&str; 4], gender: &str, offset: i64, dayun_age: Option<i64>, step: usize) -> Value {
    // The two engines share the 60 entries except for these source spellings.
    let nayin = table_str(SHAOZI_NAYIN, pillars[0], "").replace("沙中", "砂中").replace("佛燈", "覆燈");
    let department = nayin.chars().last().filter(|c| "水火木金土".contains(*c)).map(|c| c.to_string()).unwrap_or_default();
    let stem_sum: i64 = pillars.iter().map(|gz| {
        let stem = gz.chars().next();
        STEMS.iter().position(|s| s.chars().next() == stem).map_or(0, |i| ((i + 1) % 10) as i64)
    }).sum();
    let branch_sum: i64 = pillars.iter().map(|gz| {
        let branch = gz.chars().nth(1);
        BRANCHES.iter().position(|s| s.chars().next() == branch).map_or(0, |i| (i + 1) as i64)
    }).sum();
    let suijun = match department.as_str() { "水" | "火" => 27, "土" => 50, _ => 0 } + offset;
    let total = 2000 + stem_sum + branch_sum + suijun;
    let steps = vec![
        format!("年柱 {} → 納音：{} → 部：{}", pillars[0], if nayin.is_empty() { "未知" } else { &nayin }, if department.is_empty() { "未知" } else { &department }),
        format!("天干數合計：{stem_sum}"),
        format!("地支數合計：{branch_sum}"),
        format!("歲君加數：{suijun}（部：{department}，大運偏移：{offset}）"),
        format!("算盤總數：2000 + {stem_sum} + {branch_sum} + {suijun} = {total}"),
        format!("定條文鍵：{total}"),
    ];
    let note = match dayun_age {
        Some(age) => format!("大運第 {} 步，起運年齡：{age} 歲", step + 1),
        None => "算盤打數計算完成（金鎖銀匙歌，曹展碩實務版）".to_string(),
    };
    json!({"year_gz":pillars[0], "month_gz":pillars[1], "day_gz":pillars[2], "hour_gz":pillars[3], "gender":gender,
        "nayin":nayin, "department":department, "stem_sum":stem_sum, "branch_sum":branch_sum,
        "suijun_add":suijun, "total_number":total, "tiaowen_key":total.to_string(),
        "tiaowen":verse(&department, gender, total), "dayun_number":dayun_age, "dayun_tiaowen":null,
        "note":note, "calculation_steps":steps})
}

pub(super) fn calculate(pillars: [&str; 4], gender: &str, start_age: i64, count: i64) -> (Value, Value, Value) {
    let natal = compute(pillars, gender, 0, None, 0);
    let dayun: Vec<Value> = (0..count).map(|step| compute(pillars, gender, step * 10, Some(start_age + step * 10), step as usize)).collect();
    (natal, Value::Array(dayun), stats())
}
