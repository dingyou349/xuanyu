//! 張果星宗斷語（原版 `vendor/kinastro/astro/qizheng/zhangguo.py` 逐字移植）。
//!
//! 数据文件逐字节随包：`data/zhangguo_star_in_branch.json`（429 条）与
//! `data/zhangguo_patterns.json`（128 条），来源为上游 kinastro 仓库同路径文件。
//! 匹配规则与原版一致：星名/地支精确匹配，gender 为 `both` 时通配。

use serde_json::{json, Value};
use std::sync::OnceLock;

const EARTHLY_BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];

/// 原版 `PLANET_TO_ZHANGGUO`。
fn zhangguo_name(planet: &str) -> Option<&'static str> {
    Some(match planet {
        "太陽" => "日",
        "太陰" => "月",
        "水星" => "水星",
        "金星" => "金星",
        "火星" => "火星",
        "木星" => "木星",
        "土星" => "土星",
        "羅睺" => "羅",
        "計都" => "計",
        "月孛" => "孛",
        "紫氣" => "氣",
        _ => return None,
    })
}

fn star_entries() -> &'static Vec<Value> {
    static ENTRIES: OnceLock<Vec<Value>> = OnceLock::new();
    ENTRIES.get_or_init(|| {
        let data: Value =
            serde_json::from_str(include_str!("../data/zhangguo_star_in_branch.json"))
                .expect("zhangguo_star_in_branch.json 必须随包且合法");
        data["entries"].as_array().cloned().unwrap_or_default()
    })
}

fn pattern_entries() -> &'static Vec<Value> {
    static PATTERNS: OnceLock<Vec<Value>> = OnceLock::new();
    PATTERNS.get_or_init(|| {
        let data: Value = serde_json::from_str(include_str!("../data/zhangguo_patterns.json"))
            .expect("zhangguo_patterns.json 必须随包且合法");
        data["patterns"].as_array().cloned().unwrap_or_default()
    })
}

/// 原版 `lookup_star_in_branch(star, branch, gender)`。
fn lookup_star_in_branch(star: &str, branch: &str, gender: &str) -> Vec<Value> {
    let mut results = Vec::new();
    for entry in star_entries() {
        if entry["star"].as_str() != Some(star) || entry["branch"].as_str() != Some(branch) {
            continue;
        }
        let entry_gender = entry["gender"].as_str().unwrap_or("both");
        if entry_gender != "both" && entry_gender != gender && gender != "both" {
            continue;
        }
        results.push(json!({
            "entry_id": entry["id"].as_i64().unwrap_or(0),
            "star": entry["star"].clone(),
            "branch": entry["branch"].clone(),
            "gender": entry_gender,
            "reading_type": entry["type"].clone(),
            "description": entry["description"].clone(),
            "note": entry["note"].clone(),
        }));
    }
    results
}

/// 原版 `compute_zhangguo(planets, houses, gender)`。
///
/// `planets` 为 `(原版星名, palace_index)`，`houses` 为 `(index, branch)`。
pub fn compute_zhangguo(planets: &[(String, i64)], houses: &[(i64, i64)], gender: &str) -> Value {
    use std::collections::HashMap;
    let palace_to_branch: HashMap<i64, i64> = houses.iter().copied().collect();

    let mut readings: Vec<Value> = Vec::new();
    for (name, palace_index) in planets {
        let Some(zg_name) = zhangguo_name(name) else {
            continue;
        };
        let Some(branch_idx) = palace_to_branch.get(palace_index).copied() else {
            continue;
        };
        if !(0..12).contains(&branch_idx) {
            continue;
        }
        let branch_name = EARTHLY_BRANCHES[branch_idx as usize];
        readings.extend(lookup_star_in_branch(zg_name, branch_name, gender));
    }

    let patterns: Vec<Value> = pattern_entries()
        .iter()
        .map(|entry| {
            json!({
                "pattern_id": entry["id"].as_i64().unwrap_or(0),
                "name": entry["name"].clone(),
                "pattern_type": entry["type"].clone(),
                "category": entry["category"].clone(),
                "condition": entry["condition"].clone(),
                "note": entry["note"].clone(),
            })
        })
        .collect();

    json!({
        "matched_readings": readings,
        "all_patterns": patterns,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn golden_b01_matches_real_readings() {
        // 金标 b01 的星曜 → 宫位（原版星名, palace_index）。
        let planets = vec![
            ("太陽".to_string(), 9),
            ("太陰".to_string(), 10),
            ("水星".to_string(), 9),
            ("金星".to_string(), 10),
            ("火星".to_string(), 8),
            ("木星".to_string(), 3),
            ("土星".to_string(), 9),
            ("羅睺".to_string(), 4),
            ("計都".to_string(), 10),
            ("月孛".to_string(), 7),
            ("紫氣".to_string(), 7),
        ];
        let houses: Vec<(i64, i64)> = vec![
            (0, 10),
            (1, 9),
            (2, 8),
            (3, 7),
            (4, 6),
            (5, 5),
            (6, 4),
            (7, 3),
            (8, 2),
            (9, 1),
            (10, 0),
            (11, 11),
        ];
        let out = compute_zhangguo(&planets, &houses, "male");
        let readings = out["matched_readings"].as_array().unwrap();
        assert_eq!(readings.len(), 25, "金标 b01 断语条数");
        assert_eq!(readings[0]["entry_id"], json!(396));
        assert_eq!(readings[0]["star"], json!("月"));
        assert_eq!(readings[0]["branch"], json!("子"));
        assert_eq!(readings[0]["reading_type"], json!("合格"));
        assert_eq!(
            readings[0]["description"],
            json!("月在子宮，月明斗府，主文章冠世，官居翰苑。")
        );
        assert_eq!(readings[0]["note"], json!("補遺格局"));
        assert_eq!(
            out["all_patterns"].as_array().unwrap().len(),
            128,
            "原版 128 条张果格局"
        );
    }
}
