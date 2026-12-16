//! 七政四餘神煞 + 八字四柱（原版 `vendor/kinastro/astro/qizheng/shensha.py` 逐字移植）。
//!
//! 数据表由 `scripts/kin-contract-tables/gen-qizheng-tables.py` 从原版源码机械提取，
//! 运行时不依赖 Python / Streamlit。所有条目都来自原版查表，无任何占位或近似。

use crate::qizheng_tables as t;
use serde_json::{json, Map, Value};

pub const HEAVENLY_STEMS: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
pub const EARTHLY_BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];

fn table(pairs: &[(usize, i64)], key: usize) -> i64 {
    pairs
        .iter()
        .find(|(k, _)| *k == key)
        .map(|(_, v)| *v)
        .unwrap_or(0)
}

/// 原版 `gz_index(stem, branch)`。
pub fn gz_index(stem: i64, branch: i64) -> i64 {
    (6 * stem - 5 * branch).rem_euclid(60)
}

/// 原版 `get_year_stem(year)`。
pub fn get_year_stem(year: i64) -> i64 {
    (year - 4).rem_euclid(10)
}

/// 原版 `get_year_branch(year)`。
pub fn get_year_branch(year: i64) -> i64 {
    (year - 4).rem_euclid(12)
}

/// 原版 `get_month_branch(solar_month)`。
pub fn get_month_branch(solar_month: i64) -> i64 {
    (solar_month + 1).rem_euclid(12)
}

/// 原版 `get_day_stem_branch(jd, timezone)`。
pub fn get_day_stem_branch(jd: f64, timezone: f64) -> (i64, i64) {
    let local_jd = jd + timezone / 24.0;
    let day_num = (local_jd + 0.5).trunc() as i64;
    let diff = day_num - 2451911;
    (diff.rem_euclid(10), diff.rem_euclid(12))
}

/// 原版 `get_hour_stem(day_stem, hour_branch)`。
pub fn get_hour_stem(day_stem: i64, hour_branch: i64) -> i64 {
    let base = (day_stem.rem_euclid(5)) * 2;
    (base + hour_branch).rem_euclid(10)
}

fn compute_suidian(year_branch: i64, year_stem: i64) -> i64 {
    (year_branch + year_stem).rem_euclid(12)
}

fn compute_kongwang(gzi: i64) -> (i64, i64) {
    let decade = gzi.div_euclid(10);
    let first = (5 - decade) * 2;
    (first.rem_euclid(12), (first + 1).rem_euclid(12))
}

fn compute_guxu(gzi: i64) -> (i64, i64) {
    let decade = gzi.div_euclid(10);
    let first = (4 - 2 * decade + 12).rem_euclid(12);
    (first, (first + 1).rem_euclid(12))
}

fn get_nayin_element(gzi: i64) -> &'static str {
    t::NAYIN_SEQ[(gzi / 2) as usize]
}

/// 原版 `compute_twelve_life_stages(year_stem, year_branch)`：返回按布列顺序的
/// `(branch_idx, stage_name)`。
fn compute_twelve_life_stages(year_stem: i64, year_branch: i64) -> Vec<(i64, &'static str)> {
    let gzi = gz_index(year_stem, year_branch);
    let nayin = get_nayin_element(gzi);
    let start = t::NAYIN_LIFE_START
        .iter()
        .find(|(k, _)| *k == nayin)
        .map(|(_, v)| *v)
        .unwrap_or(0) as i64;
    (0..12)
        .map(|i| {
            (
                (start + i).rem_euclid(12),
                t::TWELVE_LIFE_STAGES[i as usize],
            )
        })
        .collect()
}

fn is_ji_substar(name: &str) -> bool {
    t::JI_SUBSTARS.contains(&name)
}

/// 原版 `compute_shensha(...)` 的完整结果：`{"items": [...], "branch_map": {...}}`。
pub fn compute_shensha(
    year: i64,
    solar_month: i64,
    julian_day: f64,
    hour_branch: i64,
    timezone: f64,
    _ming_gong_branch: Option<i64>,
) -> Value {
    let year_stem = get_year_stem(year);
    let year_branch = get_year_branch(year);
    let month_branch = get_month_branch(solar_month);
    let (day_stem, _day_branch) = get_day_stem_branch(julian_day, timezone);
    let _ = day_stem;
    let gzi = gz_index(year_stem, year_branch);

    let mut items: Vec<Value> = Vec::new();
    let mut seen: std::collections::HashSet<(String, i64)> = std::collections::HashSet::new();

    fn add(
        items: &mut Vec<Value>,
        seen: &mut std::collections::HashSet<(String, i64)>,
        name: &str,
        branch: i64,
        category: &str,
        source: &str,
    ) {
        let key = (name.to_string(), branch);
        if seen.insert(key) {
            items.push(json!({
                "name": name,
                "branch": branch,
                "category": category,
                "source": source,
            }));
        }
    }

    fn add_with_subs(
        items: &mut Vec<Value>,
        seen: &mut std::collections::HashSet<(String, i64)>,
        name: &str,
        branch: i64,
        category: &str,
        source: &str,
    ) {
        add(items, seen, name, branch, category, source);
        if let Some((_, subs)) = t::STAR_GROUPS.iter().find(|(parent, _)| *parent == name) {
            for sub in subs.iter() {
                let sub_category = if is_ji_substar(sub) { "吉" } else { category };
                add(items, seen, sub, branch, sub_category, source);
            }
        }
    }

    let yb = year_branch as usize;
    let ys = year_stem as usize;
    let mb = month_branch as usize;

    // ==== 地支系（以年支查）====
    add_with_subs(
        &mut items,
        &mut seen,
        "歲駕",
        table(&t::SUIJIA, yb),
        "中",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "紅鸞",
        table(&t::HONGLUAN, yb),
        "吉",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "天喜",
        table(&t::TIANXI, yb),
        "吉",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "卷舌",
        table(&t::JUANSHE, yb),
        "凶",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "死符",
        table(&t::SIFU, yb),
        "凶",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "大耗",
        table(&t::DAHAO, yb),
        "凶",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "三刑",
        table(&t::SANXING, yb),
        "凶",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "六害",
        table(&t::LIUHAI, yb),
        "凶",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "孤辰",
        table(&t::GUCHEN, yb),
        "凶",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "寡宿",
        table(&t::GUASU, yb),
        "凶",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "劫殺",
        table(&t::JIESHA, yb),
        "凶",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "亡神",
        table(&t::WANGSHEN, yb),
        "凶",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "的殺",
        table(&t::DESHA, yb),
        "凶",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "大殺",
        table(&t::DASHA, yb),
        "凶",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "咸池",
        table(&t::XIANCHI, yb),
        "中",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "天雄",
        table(&t::TIANXIONG, yb),
        "凶",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "地雌",
        table(&t::DICI, yb),
        "凶",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "五鬼",
        table(&t::WUGUI, yb),
        "凶",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "貫索",
        table(&t::GUANSUO, yb),
        "凶",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "天空",
        table(&t::TIANKONG, yb),
        "凶",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "天狗",
        table(&t::TIANGOU, yb),
        "凶",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "驀越",
        table(&t::MOYUE, yb),
        "凶",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "天厄",
        table(&t::TIANE, yb),
        "凶",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "天哭",
        table(&t::TIANKU, yb),
        "凶",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "披頭",
        table(&t::PITOU, yb),
        "凶",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "血刃",
        table(&t::XUEREN, yb),
        "凶",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "黃幡",
        table(&t::HUANGFAN, yb),
        "凶",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "豹尾",
        table(&t::BAOWEI, yb),
        "凶",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "驛馬",
        table(&t::YIMA, yb),
        "中",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "華蓋",
        table(&t::HUAGAI, yb),
        "吉",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "地解",
        table(&t::DIJIE, yb),
        "吉",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "將星",
        table(&t::JIANGXING, yb),
        "吉",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "歲合",
        table(&t::SUIHE, yb),
        "吉",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "災殺",
        table(&t::ZAISHA, yb),
        "凶",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "天殺",
        table(&t::TIANSHA, yb),
        "凶",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "地殺",
        table(&t::DISHA, yb),
        "凶",
        "地支",
    );
    add_with_subs(
        &mut items,
        &mut seen,
        "板鞍",
        table(&t::BANAN, yb),
        "凶",
        "地支",
    );
    add(
        &mut items,
        &mut seen,
        "吞陷",
        table(&t::TUNXIAN, yb),
        "凶",
        "地支",
    );

    // ==== 天干系（以年干查）====
    add(
        &mut items,
        &mut seen,
        "祿勳",
        table(&t::LUXUN, ys),
        "吉",
        "天干",
    );
    add(
        &mut items,
        &mut seen,
        "天貴",
        table(&t::TIANGUI, ys),
        "吉",
        "天干",
    );
    add(
        &mut items,
        &mut seen,
        "玉貴",
        table(&t::YUGUI, ys),
        "吉",
        "天干",
    );
    add(
        &mut items,
        &mut seen,
        "天廚",
        table(&t::TIANCHU, ys),
        "吉",
        "天干",
    );
    add(
        &mut items,
        &mut seen,
        "文昌",
        table(&t::WENCHANG, ys),
        "吉",
        "天干",
    );
    if let Some((_, branch)) = t::YANGREN.iter().find(|(k, _)| *k == ys) {
        add(&mut items, &mut seen, "陽刃", *branch, "凶", "天干");
    }
    if let Some((_, branch)) = t::YINREN.iter().find(|(k, _)| *k == ys) {
        add(&mut items, &mut seen, "陰刃", *branch, "凶", "天干");
    }
    let fr_branch = table(&t::FEIREN, ys);
    add(&mut items, &mut seen, "飛刃", fr_branch, "凶", "天干");
    if let Some((_, subs)) = t::FEIREN_SUBSTARS
        .iter()
        .find(|(parent, _)| *parent == "飛刃")
    {
        for sub in subs.iter() {
            add(&mut items, &mut seen, sub, fr_branch, "凶", "天干");
        }
    }
    add(
        &mut items,
        &mut seen,
        "國印",
        table(&t::GUOYIN, ys),
        "吉",
        "天干",
    );
    add(
        &mut items,
        &mut seen,
        "紅豔",
        table(&t::HONGYAN, ys),
        "中",
        "天干",
    );
    add(
        &mut items,
        &mut seen,
        "流霞",
        table(&t::LIUXIA, ys),
        "凶",
        "天干",
    );
    add(
        &mut items,
        &mut seen,
        "學堂",
        table(&t::XUETANG, ys),
        "吉",
        "天干",
    );
    add(
        &mut items,
        &mut seen,
        "福貴",
        table(&t::FUGUI, ys),
        "吉",
        "天干",
    );
    add(
        &mut items,
        &mut seen,
        "官貴",
        table(&t::GUANGUI, ys),
        "吉",
        "天干",
    );

    // ==== 月支系（以月支查）====
    add(
        &mut items,
        &mut seen,
        "月廉",
        table(&t::YUELIAN_M, mb),
        "凶",
        "月支",
    );
    add(
        &mut items,
        &mut seen,
        "月殺",
        table(&t::YUESHA_M, mb),
        "凶",
        "月支",
    );
    add(
        &mut items,
        &mut seen,
        "月符",
        table(&t::YUEFU_M, mb),
        "凶",
        "月支",
    );
    add(
        &mut items,
        &mut seen,
        "天耗",
        table(&t::TIANHAO_M, mb),
        "凶",
        "月支",
    );
    add(
        &mut items,
        &mut seen,
        "地耗",
        table(&t::DIHAO_M, mb),
        "凶",
        "月支",
    );
    add(
        &mut items,
        &mut seen,
        "注受",
        table(&t::ZHUSHOU, mb),
        "中",
        "月支",
    );

    // ==== 干支系（六十甲子查）====
    add(
        &mut items,
        &mut seen,
        "歲殿",
        compute_suidian(year_branch, year_stem),
        "吉",
        "干支",
    );
    add(
        &mut items,
        &mut seen,
        "遊奕",
        table(&t::YOUYI_60, gzi as usize),
        "凶",
        "干支",
    );
    add(
        &mut items,
        &mut seen,
        "擎天",
        table(&t::QINGTIAN_60, gzi as usize),
        "中",
        "干支",
    );
    let (kw1, kw2) = compute_kongwang(gzi);
    add(&mut items, &mut seen, "空亡", kw1, "凶", "干支");
    add(&mut items, &mut seen, "空亡", kw2, "凶", "干支");
    let (gx1, gx2) = compute_guxu(gzi);
    add(&mut items, &mut seen, "孤虛", gx1, "凶", "干支");
    add(&mut items, &mut seen, "孤虛", gx2, "凶", "干支");

    // ==== 月時系（斗杓）====
    let douzhuo = (month_branch + hour_branch + 2).rem_euclid(12);
    add(&mut items, &mut seen, "斗杓", douzhuo, "中", "月時");

    // ==== 十二長生（納音法）====
    for (branch_idx, stage_name) in compute_twelve_life_stages(year_stem, year_branch) {
        add(&mut items, &mut seen, stage_name, branch_idx, "中", "納音");
    }

    // branch_map：按 items 首次出现顺序插入，值保持同序。
    let mut branch_map: Map<String, Value> = Map::new();
    let mut order: Vec<i64> = Vec::new();
    let mut names: std::collections::HashMap<i64, Vec<Value>> = std::collections::HashMap::new();
    for item in &items {
        let branch = item["branch"].as_i64().unwrap_or(0);
        if !names.contains_key(&branch) {
            order.push(branch);
        }
        names.entry(branch).or_default().push(item["name"].clone());
    }
    for branch in order {
        branch_map.insert(
            branch.to_string(),
            Value::Array(names.remove(&branch).unwrap_or_default()),
        );
    }

    json!({ "items": items, "branch_map": branch_map })
}

/// 原版 `get_bazi_stems_branches(...)`。
pub fn get_bazi_stems_branches(
    year: i64,
    solar_month: i64,
    julian_day: f64,
    hour_branch: i64,
    timezone: f64,
) -> Value {
    let ys = get_year_stem(year);
    let yb = get_year_branch(year);
    let mb = get_month_branch(solar_month);
    let yin_stem = (2 * ys.rem_euclid(5) + 2).rem_euclid(10);
    let ms = (yin_stem + (mb - 2 + 12).rem_euclid(12)).rem_euclid(10);
    let (ds, db) = get_day_stem_branch(julian_day, timezone);
    let hs = get_hour_stem(ds, hour_branch);

    json!({
        "year_stem": ys,
        "year_branch": yb,
        "month_stem": ms,
        "month_branch": mb,
        "day_stem": ds,
        "day_branch": db,
        "hour_stem": hs,
        "hour_branch": hour_branch,
        "year_pillar": format!("{}{}", HEAVENLY_STEMS[ys as usize], EARTHLY_BRANCHES[yb as usize]),
        "month_pillar": format!("{}{}", HEAVENLY_STEMS[ms as usize], EARTHLY_BRANCHES[mb as usize]),
        "day_pillar": format!("{}{}", HEAVENLY_STEMS[ds as usize], EARTHLY_BRANCHES[db as usize]),
        "hour_pillar": format!("{}{}", HEAVENLY_STEMS[hs as usize], EARTHLY_BRANCHES[hour_branch as usize]),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn golden_b01_shensha_items_and_order() {
        // 原版金标 b01：1990-01-01 12:00 +08:00（年支午、月支子、日柱丙寅、时支午）。
        let out = compute_shensha(1990, 11, 2447892.6666666665, 6, 8.0, Some(10));
        let items = out["items"].as_array().unwrap();
        assert_eq!(items.len(), 120, "金标 b01 神煞条目数");
        assert_eq!(items[0]["name"], json!("歲駕"));
        assert_eq!(items[0]["branch"], json!(6));
        assert_eq!(items[0]["category"], json!("中"));
        assert_eq!(items[0]["source"], json!("地支"));
        assert_eq!(items[1]["name"], json!("劍鋒"));
        assert_eq!(items[2]["name"], json!("伏屍"));
        assert_eq!(items[3]["name"], json!("太歲"));
        assert_eq!(items[4]["name"], json!("紅鸞"));
        assert_eq!(items[4]["branch"], json!(9));
        // 十二長生（納音）位于末尾且按布列顺序
        let last = &items[items.len() - 3..];
        assert_eq!(last[0]["name"], json!("臨官"));
        assert_eq!(last[0]["branch"], json!(10));
        assert_eq!(last[1]["name"], json!("冠帶"));
        assert_eq!(last[2]["name"], json!("沐浴"));

        // branch_map 与 items 同序、同内容
        let map = out["branch_map"].as_object().unwrap();
        assert_eq!(
            &map["6"].as_array().unwrap()[..4],
            &[json!("歲駕"), json!("劍鋒"), json!("伏屍"), json!("太歲")]
        );
        assert_eq!(map["0"].as_array().unwrap().last().unwrap(), &json!("沐浴"));
    }

    #[test]
    fn golden_b01_bazi_and_hour_pillar_after_23h() {
        // 金标 b01：庚午 / 戊子 / 丙寅 / 甲午
        let day = get_bazi_stems_branches(1990, 11, 2447892.6666666665, 6, 8.0);
        assert_eq!(day["year_pillar"], json!("庚午"));
        assert_eq!(day["month_pillar"], json!("戊子"));
        assert_eq!(day["day_pillar"], json!("丙寅"));
        assert_eq!(day["hour_pillar"], json!("甲午"));
        assert_eq!(day["year_stem"], json!(6));
        assert_eq!(day["hour_stem"], json!(0));

        // 金标 b03：1984-02-04 23:30，after23NewDay/lateZi 默认 1 → 日柱进次日。
        let jd = xuanyu_ephe::julian_day(1984, 2, 4, 23.0 + 30.0 / 60.0 - 8.0, true);
        let bumped = get_bazi_stems_branches(1984, 1, jd + 1.0, 0, 8.0);
        assert_eq!(bumped["day_pillar"], json!("己巳"));
    }
}
