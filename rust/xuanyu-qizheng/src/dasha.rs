//! 七政四餘年限大運（原版 `vendor/kinastro/astro/qizheng/qizheng_dasha.py` 逐字移植）。
//!
//! 行限年限固定表来自原版 `PLANET_PERIOD_YEARS` / `BRANCH_LORD`；本模块只做真实查表，
//! 不引入任何近似或示例值。输出字段名保持原版 dataclass（snake_case），
//! 由契约层 `_dasha_to_dict` 负责 camelCase/display 适配。

use serde_json::{json, Value};

const EARTHLY_BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];

/// 原版 `BRANCH_LORD`（地支 → 宫主星）。
fn branch_lord(branch: usize) -> &'static str {
    match branch % 12 {
        10 => "火星",
        9 => "金星",
        8 => "水星",
        7 => "太陰",
        6 => "太陽",
        5 => "水星",
        4 => "金星",
        3 => "火星",
        2 => "木星",
        1 => "土星",
        0 => "土星",
        _ => "木星",
    }
}

/// 原版 `PLANET_PERIOD_YEARS`。
fn period_years(lord: &str) -> i64 {
    match lord {
        "太陽" => 19,
        "太陰" => 25,
        "火星" => 7,
        "水星" => 20,
        "木星" => 12,
        "金星" => 15,
        "土星" => 22,
        _ => 0,
    }
}

/// 大運计算的宫位输入（原版 `HouseData` 的 `index/branch/name`）。
pub struct DashaHouse {
    pub index: i64,
    pub branch: i64,
    pub name: String,
}

/// `compute_dasha(birth_year, ming_gong_branch, gender, houses, current_year)` 逐字移植。
pub fn compute_dasha(
    birth_year: i64,
    ming_gong_branch: i64,
    gender: &str,
    houses: &[DashaHouse],
    current_year: i64,
) -> Value {
    let mut branch_to_house: std::collections::HashMap<i64, &DashaHouse> =
        std::collections::HashMap::new();
    for house in houses {
        branch_to_house.insert(house.branch, house);
    }

    let direction: i64 = if gender == "male" { -1 } else { 1 };
    let mut periods: Vec<Value> = Vec::with_capacity(12);
    let mut age: i64 = 0;
    for i in 0..12i64 {
        let branch = (ming_gong_branch + direction * i).rem_euclid(12) as usize;
        let lord = branch_lord(branch);
        let years = period_years(lord);
        let house = branch_to_house.get(&(branch as i64));
        let palace_name = house.map(|h| h.name.clone()).unwrap_or_default();
        let palace_index = house.map(|h| h.index).unwrap_or(i);
        periods.push(json!({
            "palace_index": palace_index,
            "branch": branch as i64,
            "branch_name": EARTHLY_BRANCHES[branch],
            "palace_name": palace_name,
            "lord": lord,
            "years": years,
            "start_age": age,
            "end_age": age + years - 1,
            "start_year": birth_year + age,
            "end_year": birth_year + age + years - 1,
        }));
        age += years;
    }

    let current_age = if current_year != 0 {
        current_year - birth_year
    } else {
        0
    };
    let mut current_period_idx: i64 = -1;
    for (idx, period) in periods.iter().enumerate() {
        let start = period["start_age"].as_i64().unwrap_or(0);
        let end = period["end_age"].as_i64().unwrap_or(0);
        if start <= current_age && current_age <= end {
            current_period_idx = idx as i64;
            break;
        }
    }

    let flow_year_branch = if current_year != 0 {
        (current_year - 4).rem_euclid(12)
    } else {
        -1
    };
    let flow_year_palace = if flow_year_branch >= 0 {
        branch_to_house
            .get(&flow_year_branch)
            .map(|h| h.name.clone())
            .unwrap_or_default()
    } else {
        String::new()
    };

    json!({
        "periods": periods,
        "current_period_idx": current_period_idx,
        "current_age": current_age,
        "flow_year_branch": flow_year_branch,
        "flow_year_palace": flow_year_palace,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn golden_b01_houses() -> Vec<DashaHouse> {
        // 1990-01-01 12:00 +08:00，男命（旧 BFF 恒男）：命宫戌(10)，地支递减。
        let branches = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 11];
        let names = [
            "命宮",
            "財帛宮",
            "兄弟宮",
            "田宅宮",
            "男女宮",
            "奴僕宮",
            "夫妻宮",
            "疾厄宮",
            "遷移宮",
            "官祿宮",
            "福德宮",
            "相貌宮",
        ];
        branches
            .iter()
            .enumerate()
            .map(|(index, branch)| DashaHouse {
                index: index as i64,
                branch: *branch,
                name: names[index].to_string(),
            })
            .collect()
    }

    #[test]
    fn golden_b01_periods_and_current_flow() {
        // 原版金标 b01：current_year=2026 → age 36，当前第 3 限（22-41 岁）。
        let out = compute_dasha(1990, 10, "male", &golden_b01_houses(), 2026);
        let periods = out["periods"].as_array().unwrap();
        assert_eq!(periods.len(), 12);
        assert_eq!(periods[0]["branch"], json!(10));
        assert_eq!(periods[0]["branch_name"], json!("戌"));
        assert_eq!(periods[0]["palace_name"], json!("命宮"));
        assert_eq!(periods[0]["lord"], json!("火星"));
        assert_eq!(periods[0]["years"], json!(7));
        assert_eq!(periods[0]["start_age"], json!(0));
        assert_eq!(periods[0]["end_age"], json!(6));
        assert_eq!(periods[0]["start_year"], json!(1990));
        assert_eq!(periods[0]["end_year"], json!(1996));

        assert_eq!(out["current_age"], json!(36));
        assert_eq!(out["current_period_idx"], json!(2));
        assert_eq!(out["current_period_idx"], json!(2));
        assert_eq!(periods[2]["start_age"], json!(22));
        assert_eq!(periods[2]["end_age"], json!(41));
        assert_eq!(out["flow_year_branch"], json!(6));
        assert_eq!(out["flow_year_palace"], json!("男女宮"));
    }
}
