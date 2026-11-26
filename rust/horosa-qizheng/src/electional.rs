//! 七政四餘择日（原版 `vendor/kinastro/astro/qizheng/qizheng_electional.py` 逐字移植）。
//!
//! 计分规则、吉凶星名、工作日与日期换算全部来自原版；本模块不引入额外“推荐”规则。
//! 输出为原版 dataclass 形状（snake_case），由契约层 `_electional_to_dict` 适配。

use serde_json::{json, Value};

const HEAVENLY_STEMS: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const EARTHLY_BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];
const WEEKDAY_CN: [&str; 7] = ["一", "二", "三", "四", "五", "六", "日"];

/// 原版 `ACTIVITY_TYPES`（保持 dict 插入顺序；契约层用它生成 capabilities 与 criteriaName）。
pub const ACTIVITY_TYPES: [(&str, &str, &[&str], &[&str]); 5] = [
    (
        "marriage",
        "嫁娶",
        &["天德", "月德", "天喜"],
        &["天刑", "白虎"],
    ),
    ("travel", "出行", &["驛馬", "天德"], &["五鬼", "死門"]),
    ("business", "開市", &["天財", "祿神"], &["劫煞", "歲破"]),
    ("moving", "搬遷", &["天德", "月德"], &["五黃", "三煞"]),
    (
        "general",
        "通用",
        &["天德", "月德", "天喜", "祿神"],
        &["天刑", "白虎", "五鬼"],
    ),
];

pub fn activity(
    criteria: &str,
) -> (
    &'static str,
    &'static [&'static str],
    &'static [&'static str],
) {
    ACTIVITY_TYPES
        .iter()
        .find(|(key, _, _, _)| *key == criteria)
        .map(|(_, cn, good, bad)| (*cn, *good, *bad))
        .unwrap_or_else(|| {
            let (_, cn, good, bad) = ACTIVITY_TYPES[4];
            (cn, good, bad)
        })
}

/// 原版 `_day_stem_branch(jd)`。
fn day_stem_branch(jd: f64) -> (usize, usize) {
    const REF_JD: f64 = 2451911.0;
    let day_num = (jd + 0.5).trunc() as i64 - (REF_JD + 0.5).trunc() as i64;
    (
        day_num.rem_euclid(10) as usize,
        day_num.rem_euclid(12) as usize,
    )
}

/// 原版 `find_auspicious_dates(...)`。
#[allow(clippy::too_many_arguments)]
pub fn find_auspicious_dates(
    start_year: i32,
    start_month: u32,
    start_day: u32,
    end_year: i32,
    end_month: u32,
    end_day: u32,
    timezone: f64,
    criteria: &str,
) -> Value {
    let (activity_cn, _good_stars, bad_stars) = activity(criteria);
    let start_jd =
        horosa_ephe::julian_day(start_year, start_month, start_day, 12.0 - timezone, true);
    let end_jd = horosa_ephe::julian_day(end_year, end_month, end_day, 12.0 - timezone, true);
    let max_days = (((end_jd - start_jd) as i64) + 1).min(60).max(0);

    let mut rated: Vec<Value> = Vec::with_capacity(max_days as usize);
    for d in 0..max_days {
        let jd = start_jd + d as f64;
        let (stem_idx, branch_idx) = day_stem_branch(jd);
        let (y, m, day, _hour) = horosa_ephe::reverse_julian_day(jd + timezone / 24.0, true);
        let date_str = format!("{y:04}-{m:02}-{day:02}");
        let wd_idx = ((jd + 1.5).trunc() as i64).rem_euclid(7) as usize;
        let weekday = format!("週{}", WEEKDAY_CN[wd_idx]);
        let stem_branch = format!(
            "{}{}",
            HEAVENLY_STEMS[stem_idx], EARTHLY_BRANCHES[branch_idx]
        );

        let mut score: i64 = 50;
        let mut good: Vec<&str> = Vec::new();
        let mut bad: Vec<&str> = Vec::new();

        if matches!(stem_idx, 0 | 2 | 4) {
            score += 10;
            good.push("天德");
        }
        if matches!(branch_idx, 2 | 6 | 10) {
            score += 10;
            good.push("月德");
        }
        if (stem_idx + branch_idx) % 6 == 0 {
            score += 5;
            good.push("天喜");
        }
        if matches!(branch_idx, 3 | 9) {
            score -= 15;
            bad.push("破日");
        }
        if stem_idx == 6 && branch_idx == 7 {
            score -= 10;
            bad.push("天刑");
        }
        score = score.clamp(0, 100);

        let mut suitable: Vec<&str> = Vec::new();
        let mut avoid: Vec<&str> = Vec::new();
        if score >= 60 {
            suitable.push(activity_cn);
        }
        if bad.iter().any(|name| bad_stars.contains(name)) {
            avoid.push(activity_cn);
        }

        rated.push(json!({
            "date": date_str,
            "weekday": weekday,
            "stem_branch": stem_branch,
            "score": score,
            "auspicious_stars": good,
            "inauspicious_stars": bad,
            "suitable_for": suitable,
            "avoid": avoid,
        }));
    }

    // Python sorted(..., reverse=True) 是稳定排序：同分保持日期升序。
    rated.sort_by(|a, b| {
        b["score"]
            .as_i64()
            .unwrap_or(0)
            .cmp(&a["score"].as_i64().unwrap_or(0))
    });
    let best_date = rated
        .first()
        .and_then(|item| item["date"].as_str())
        .unwrap_or("")
        .to_string();

    json!({
        "start_date": format!("{start_year:04}-{start_month:02}-{start_day:02}"),
        "end_date": format!("{end_year:04}-{end_month:02}-{end_day:02}"),
        "criteria": criteria,
        "rated_dates": rated,
        "best_date": best_date,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn golden_b01_electional_30_days() {
        // 原版金标 b01：1990-01-01 起 30 天，general。
        let out = find_auspicious_dates(1990, 1, 1, 1990, 1, 30, 8.0, "general");
        assert_eq!(out["start_date"], json!("1990-01-01"));
        assert_eq!(out["end_date"], json!("1990-01-30"));
        assert_eq!(out["criteria"], json!("general"));
        assert_eq!(out["best_date"], json!("1990-01-13"));
        let rated = out["rated_dates"].as_array().unwrap();
        assert_eq!(rated.len(), 30);
        assert_eq!(rated[0]["date"], json!("1990-01-13"));
        assert_eq!(rated[0]["weekday"], json!("週日"));
        assert_eq!(rated[0]["stem_branch"], json!("戊寅"));
        assert_eq!(rated[0]["score"], json!(75));
        assert_eq!(
            rated[0]["auspicious_stars"],
            json!(["天德", "月德", "天喜"])
        );
        assert_eq!(rated[0]["suitable_for"], json!(["通用"]));
        // 同分稳定排序：75 分依次 01-13 / 01-21 / 01-29
        assert_eq!(rated[1]["date"], json!("1990-01-21"));
        assert_eq!(rated[2]["date"], json!("1990-01-29"));
    }
}
