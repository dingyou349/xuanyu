//! 旧 `ZiWeiChart.setupStars*` 星曜落宫 + `ZiWeiStar` 四字段 enrichment。
//!
//! 逐行对照（`astrostudycn/model/ZiWeiChart.java`）：
//! - `:322-351 setupStarsMain`（`ziweistarsmain.json` 南北斗步长；天府定位公式）
//! - `:353-405 setupStarsByYear`（`ziweiyeargan.json` / `ziweiyearzi.json`；「正/副」按宫支阴阳）
//! - `:297-320 setupTianCouCai`（天才=命宫+年支、天寿=身宫+年支）
//! - `:407-420 setupStarsByMonth`（`ziweimonth.json`，键=农历月名）
//! - `:422-435 setupStarsByTimeZi`（`ziweitimezi.json`，键=时支）
//! - `:437-449 setupStarsHuoLin`（`ziweihuolin.json` 按年支三合局 → 火星/铃星 × 时支）
//! - `:451-479 setupStarsByDays`（三台/八座/恩光/天贵，基于左辅/右弼/文昌/文曲 + 农历日）
//! - `:481-497 setupStarsXunEmpty`（年干支旬空两支；与年干阴阳不同 → `副旬空`）
//! - `:499-520 setupStarsBosi`（博士十二神，**起点=禄存**，方向按 isClockwise，索引键 `Y`+名）
//! - `:548-558 setupStarsJiang`（将前十二神，`ziweijiang.json` 按年支三合局，键 `Y`+名）
//! - `:522-532 setupStarsTaiSui`（岁前十二神，按宫位倒推，键 `Y`+名）
//! - `:534-546 setupStarsTianShangShi`（天伤=命前7、天使=命前5）
//! - `:560-565 setupSmallDirection`（小限 100 岁，`ziweixiaoxian.json` 起点 + 男女顺逆）
//! - `ZiWeiStar.java`：`sihuaGan` = 四化反查表；`sihua` = 年干四化；`sihuaStarlight` =
//!   `getStarLight(sihua, zi)`（sihua 为「禄/权/科/忌」，不在星曜表内 → 恒 null）；
//!   `starlight` = `getStarLight(name, zi)`。

use crate::ziwei_chart::branch_index;
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::sync::OnceLock;

#[allow(dead_code)]
use xuanyu_core::shared_primitives::STEMS;

macro_rules! table {
    ($fn_name:ident, $file:literal) => {
        fn $fn_name() -> &'static Value {
            static T: OnceLock<Value> = OnceLock::new();
            T.get_or_init(|| serde_json::from_str(include_str!($file)).expect($file))
        }
    };
}

table!(starlight, "../data/ziweistarlight.json");
table!(sihua, "../data/ziweisihua.json");
table!(years_main, "../data/ziweistarsmain.json");
table!(year_gan, "../data/ziweiyeargan.json");
table!(year_zi, "../data/ziweiyearzi.json");
table!(month_stars, "../data/ziweimonth.json");
table!(time_stars, "../data/ziweitimezi.json");
table!(huo_lin, "../data/ziweihuolin.json");
table!(jiang_stars, "../data/ziweijiang.json");
table!(small_stars, "../data/ziweismallstars.json");
table!(xiao_xian, "../data/ziweixiaoxian.json");

fn strings(value: &Value, key: &str) -> Vec<String> {
    value
        .get(key)
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default()
}

fn is_yang_branch(branch: &str) -> bool {
    branch_index(branch).map(|i| i % 2 == 0).unwrap_or(false)
}

fn is_yang_stem(stem: &str) -> bool {
    STEMS.iter().position(|s| *s == stem).map(|i| i % 2 == 0).unwrap_or(false)
}

fn sanhe_key(branch: &str) -> &'static str {
    match branch {
        "寅" | "午" | "戌" => "寅午戌",
        "申" | "子" | "辰" => "申子辰",
        "巳" | "酉" | "丑" => "巳酉丑",
        _ => "亥卯未",
    }
}

/// 四化反查：星 → {禄: [干…], 权: […], …}（旧 `initSihua` 的 `StarSihuaGan`）。
/// `ziweisihua.json` 结构：`{hua:[禄,权,科,忌], gan:{甲:[禄星,权星,科星,忌星], …}}`；
/// 干之间按 Java `HashMap` 迭代序（`java_hashset` 桶序）——金标 `sihuaGan` 数组顺序即此序。
fn sihua_gan_map() -> &'static Map<String, Value> {
    static T: OnceLock<Map<String, Value>> = OnceLock::new();
    T.get_or_init(|| {
        let table = sihua();
        let hua = strings(table, "hua");
        let gan_map = table.get("gan").and_then(Value::as_object).cloned().unwrap_or_default();
        let gans = crate::java_hashset::hashset_order(&gan_map.keys().cloned().collect::<Vec<_>>());
        let mut out: HashMap<String, Map<String, Value>> = HashMap::new();
        for gan in gans {
            let Some(list) = gan_map.get(&gan).and_then(Value::as_array) else {
                continue;
            };
            for (i, star) in list.iter().filter_map(Value::as_str).enumerate() {
                let Some(hua_name) = hua.get(i) else { continue };
                let slot = out.entry(star.to_string()).or_default();
                let entry = slot
                    .entry(hua_name.clone())
                    .or_insert_with(|| Value::Array(vec![]));
                if let Some(arr) = entry.as_array_mut() {
                    arr.push(json!(gan));
                }
            }
        }
        let mut ordered = Map::new();
        for (star, value) in out {
            ordered.insert(star, Value::Object(value));
        }
        ordered
    })
}

/// 年干四化：星 → 禄/权/科/忌（旧 `StarSihua[gan]`；`gan` 表是**四个星名按禄权科忌排序**）。
fn year_sihua(year_gan: &str, star: &str) -> Option<String> {
    let list = sihua().get("gan")?.get(year_gan)?.as_array()?.clone();
    let index = list.iter().position(|v| v.as_str() == Some(star))?;
    strings(sihua(), "hua").get(index).cloned()
}

/// 星曜亮度：`StarLight[star][zi]`。
fn star_light(star: &str, zi: &str) -> Value {
    starlight()
        .get(star)
        .and_then(|m| m.get(zi))
        .cloned()
        .unwrap_or(Value::Null)
}


/// 旧 `ZiWeiHelper` 的星表都是 `HashMap`：迭代序 = Java HashMap 桶序（键为中文星名）。
/// 本仓表文件按原 JSON 顺序装载，故插入序 = 文件序，用 `java_hashset` 还原桶序。
fn ordered_entries(map: &Map<String, Value>) -> Vec<(String, Value)> {
    let keys: Vec<String> = map.keys().cloned().collect();
    let ordered = crate::java_hashset::hashset_order(&keys);
    ordered
        .into_iter()
        .filter_map(|key| map.get(&key).map(|value| (key, value.clone())))
        .collect()
}

/// 单颗星的序列化对象（`ZiWeiStar` 四个字段）。
fn star_object(name: &str, year_gan: &str, zi: &str) -> Value {
    let sihua_value = year_sihua(year_gan, name);
    let sihua_val = sihua_value.map(|v| json!(v)).unwrap_or(Value::Null);
    // `sihuaStarlight` = `getStarLight(sihua, zi)`：sihua 是「禄/权/科/忌」不在星曜表 → null。
    let sihua_starlight = sihua_val
        .as_str()
        .map(|s| star_light(s, zi))
        .unwrap_or(Value::Null);
    let sihua_gan = sihua_gan_map()
        .get(name)
        .cloned()
        .unwrap_or(Value::Null);
    json!({
        "name": name,
        "starlight": star_light(name, zi),
        "sihua": sihua_val,
        "sihuaStarlight": sihua_starlight,
        "sihuaGan": sihua_gan,
    })
}

/// Reapply a validated per-chart table to the Java-shaped star objects.
/// This leaves the placement intact while keeping star labels and reverse
/// indices consistent with the table used by pattern detection.
pub fn apply_sihua_table(houses: &mut [Value], year_gan: &str, table: &Value) {
    let Some(gans) = table.as_object() else { return; };
    let names = ["禄", "权", "科", "忌"];
    let order = crate::java_hashset::hashset_order(&gans.keys().cloned().collect::<Vec<_>>());
    let mut reverse: HashMap<String, Map<String, Value>> = HashMap::new();
    for gan in order {
        if let Some(row) = gans.get(&gan).and_then(Value::as_array) {
            for (index, star) in row.iter().enumerate() {
                if let (Some(name), Some(hua)) = (star.as_str(), names.get(index)) {
                    let slot = reverse.entry(name.to_string()).or_default();
                    slot.entry((*hua).to_string()).or_insert_with(|| json!([])).as_array_mut().unwrap().push(json!(gan));
                }
            }
        }
    }
    let row = table.get(year_gan).and_then(Value::as_array);
    for house in houses {
        let branch = house["ganzi"].as_str().and_then(|gz| gz.chars().nth(1)).unwrap_or(' ')
            .to_string();
        for key in ["starsMain", "starsAssist", "starsEvil", "starsOthersGood", "starsOthersBad", "starsSmall"] {
            let Some(stars) = house[key].as_array_mut() else { continue; };
            for star in stars {
                let Some(name) = star["name"].as_str().map(str::to_string) else { continue; };
                let hua = row.and_then(|values| values.iter().position(|value| value.as_str() == Some(&name)))
                    .and_then(|index| names.get(index)).copied();
                star["sihua"] = hua.map_or(Value::Null, |value| json!(value));
                star["sihuaStarlight"] = hua.map_or(Value::Null, |value| star_light(value, &branch));
                // Java starts from its static reverse index and replaces entries
                // for stars occurring in the supplied table; absent stars keep
                // their original reverse mapping.
                star["sihuaGan"] = reverse.get(&name).cloned().map(Value::Object)
                    .or_else(|| sihua_gan_map().get(&name).cloned()).unwrap_or(Value::Null);
            }
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Category {
    Main = 0,
    Assist = 1,
    Evil = 2,
    OtherGood = 3,
    OtherBad = 4,
    Small = 5,
}

impl Category {
    fn from_code(code: i64) -> Category {
        match code {
            0 => Category::Main,
            1 => Category::Assist,
            2 => Category::Evil,
            3 => Category::OtherGood,
            4 => Category::OtherBad,
            _ => Category::Small,
        }
    }
}

/// 星曜落宫结果：`houses[i]` 六类星数组 + `starsHouseIndex`。
pub struct StarPlacement {
    pub categories: Vec<[Vec<Value>; 6]>,
    pub index: HashMap<String, usize>,
}

impl StarPlacement {
    fn new() -> StarPlacement {
        StarPlacement {
            categories: vec![
                [
                    Vec::new(),
                    Vec::new(),
                    Vec::new(),
                    Vec::new(),
                    Vec::new(),
                    Vec::new()
                ];
                12
            ],
            index: HashMap::new(),
        }
    }

    fn add(
        &mut self,
        house: usize,
        name: &str,
        year_gan: &str,
        house_zi: &str,
        category: Category,
        index_key: Option<&str>,
    ) {
        let star = star_object(name, year_gan, house_zi);
        self.categories[house][category as usize].push(star);
        if let Some(key) = index_key {
            self.index.insert(key.to_string(), house);
        }
    }
}

/// 旬空两支（旧 `StemBranch.getXunEmptySet(ganzi)`：旬首起第 10、11 支）。
fn xun_empty(year_ganzi: &str) -> Vec<String> {
    let Some(index) = crate::shared_bazi::jiazi_index(year_ganzi) else {
        return vec![];
    };
    // 旧 `StemBranch.XunEmptyStr`（`StemBranch.java:73-80`）：旬序 → 空亡两支。
    const XUN_EMPTY: [(&str, &str); 6] = [
        ("戌", "亥"),
        ("申", "酉"),
        ("午", "未"),
        ("辰", "巳"),
        ("寅", "卯"),
        ("子", "丑"),
    ];
    let xun = index / 10;
    let (first, second) = XUN_EMPTY.get(xun).copied().unwrap_or(("子", "丑"));
    vec![first.to_string(), second.to_string()]
}

/// 全部星曜落宫（`setupStars*` 全序列）。
pub fn place_stars(
    nongli: &Value,
    year_gan: &str,
    year_zi: &str,
    time_zi: &str,
    life_index: usize,
    body_index: usize,
    ziwei_index: i64,
    wuxing_ju: i64,
    clockwise: bool,
    house_ganzi: &[String],
    gender_male: bool,
) -> StarPlacement {
    let year_polar_yang = is_yang_stem(year_gan);
    let mut out = StarPlacement::new();
    let house_zi = |i: usize| -> String {
        house_ganzi
            .get(i)
            .and_then(|g| g.chars().nth(1))
            .map(|c| c.to_string())
            .unwrap_or_default()
    };

    // setupStarsMain
    let ziwei_idx = ziwei_index.rem_euclid(12) as usize;
    let tianfu_idx = if (2..=8).contains(&ziwei_index) {
        let delta = ziwei_index - 2;
        ((2 - delta + 24) % 12) as usize
    } else {
        let delta = ziwei_index - 8;
        ((8 - delta + 24) % 12) as usize
    };
    if let Some(north) = years_main().get("north").and_then(Value::as_object) {
        for (star, step) in ordered_entries(north) {
            let step = step.as_i64().unwrap_or(0);
            let idx = ((ziwei_idx as i64 + step + 24) % 12) as usize;
            out.add(idx, &star, year_gan, &house_zi(idx), Category::Main, Some(&star));
        }
    }
    if let Some(south) = years_main().get("south").and_then(Value::as_object) {
        for (star, step) in ordered_entries(south) {
            let step = step.as_i64().unwrap_or(0);
            let idx = ((tianfu_idx as i64 + step + 24) % 12) as usize;
            out.add(idx, &star, year_gan, &house_zi(idx), Category::Main, Some(&star));
        }
    }

    // setupStarsByYear（年干组）
    if let Some(stars) = year_gan_table() {
        for (name, spec) in ordered_entries(stars) {
            let category = Category::from_code(spec.get("type").and_then(Value::as_i64).unwrap_or(5));
            let Some(zi) = spec.get("pos").and_then(|p| p.get(year_gan)).and_then(Value::as_str) else {
                continue;
            };
            if zi.chars().count() == 2 {
                for (offset, branch) in zi.chars().enumerate() {
                    let branch = branch.to_string();
                    let Some(idx) = branch_index(&branch) else { continue };
                    let sname = if is_yang_branch(&branch) == year_polar_yang {
                        name.clone()
                    } else {
                        format!("副{name}")
                    };
                    out.add(idx, &sname, year_gan, &branch, category, Some(&name));
                    let _ = offset;
                }
            } else if let Some(idx) = branch_index(zi) {
                out.add(idx, &name, year_gan, zi, category, Some(&name));
            }
        }
    }

    // setupStarsByYear（年支组）
    if let Some(stars) = year_zi_table() {
        for (name, spec) in ordered_entries(stars) {
            // v3.16.0: 「年马」与按生年支起的天马逐支同位，只出天马（见 setupStarsByMonth 之后）。
            if name == "年马" {
                continue;
            }
            let category = Category::from_code(spec.get("type").and_then(Value::as_i64).unwrap_or(5));
            if let Some(zi) = spec.get("pos").and_then(|p| p.get(year_zi)).and_then(Value::as_str) {
                if let Some(idx) = branch_index(zi) {
                    out.add(idx, &name, year_gan, zi, category, Some(&name));
                }
            }
        }
    }

    // setupTianCouCai：天才=命宫+年支；天寿=身宫+年支
    if let Some(year_zi_idx) = branch_index(year_zi) {
        let cai = (life_index + year_zi_idx + 24) % 12;
        out.add(cai, "天才", year_gan, &house_zi(cai), Category::OtherGood, Some("天才"));
        let shou = (body_index + year_zi_idx + 24) % 12;
        out.add(shou, "天寿", year_gan, &house_zi(shou), Category::OtherGood, Some("天寿"));
    }

    // setupStarsByMonth（v3.16.0: 闰月十六起归下月，键 = starMonthName()；天马按生年支起，跳过生月天马）
    let month_name = crate::ziwei_chart::resolved_month_name(nongli);
    if let Some(stars) = month_stars().as_object() {
        for (name, spec) in ordered_entries(stars) {
            if name == "天马" {
                continue;
            }
            let category = Category::from_code(spec.get("type").and_then(Value::as_i64).unwrap_or(5));
            if let Some(zi) = spec.get("pos").and_then(|p| p.get(month_name)).and_then(Value::as_str) {
                if let Some(idx) = branch_index(zi) {
                    out.add(idx, &name, year_gan, zi, category, Some(&name));
                }
            }
        }
    }
    // v3.16.0: 天马按生年支起（《紫微斗数全书》卷二「安天马星诀 论本生年支」），位置表取年支系「年马」。
    if let Some(horse) = year_zi_table().and_then(|t| t.get("年马")) {
        let category = Category::from_code(horse.get("type").and_then(Value::as_i64).unwrap_or(5));
        if let Some(hzi) = horse.get("pos").and_then(|p| p.get(year_zi)).and_then(Value::as_str) {
            if let Some(hidx) = branch_index(hzi) {
                out.add(hidx, "天马", year_gan, hzi, category, Some("天马"));
            }
        }
    }

    // setupStarsByTimeZi
    if let Some(stars) = time_stars().as_object() {
        for (name, spec) in ordered_entries(stars) {
            let category = Category::from_code(spec.get("type").and_then(Value::as_i64).unwrap_or(5));
            if let Some(zi) = spec.get("pos").and_then(|p| p.get(time_zi)).and_then(Value::as_str) {
                if let Some(idx) = branch_index(zi) {
                    out.add(idx, &name, year_gan, zi, category, Some(&name));
                }
            }
        }
    }

    // setupStarsHuoLin（年支三合局 → 火星/铃星 × 时支）
    if let Some(group) = huo_lin().get(sanhe_key(year_zi)).and_then(Value::as_object) {
        for (name, pos) in ordered_entries(group) {
            if let Some(zi) = pos.get(time_zi).and_then(Value::as_str) {
                if let Some(idx) = branch_index(zi) {
                    out.add(idx, &name, year_gan, zi, Category::Evil, Some(&name));
                }
            }
        }
    }

    // setupStarsByDays（三台/八座/恩光/天贵）
    let day_int = nongli.get("dayInt").and_then(Value::as_i64).unwrap_or(0);
    // `:451-464`：三台=(左辅+dayInt+11)%12；八座=(右弼−dayInt+37)%12（八座是**减** dayInt）。
    for (name, anchor, delta, minus) in [("三台", "左辅", 11, false), ("八座", "右弼", 37, true)] {
        if let Some(base) = out.index.get(anchor).copied() {
            let step = if minus { -day_int } else { day_int };
            let idx = ((base as i64 + step + delta) % 12) as usize;
            out.add(idx, name, year_gan, &house_zi(idx), Category::OtherGood, Some(name));
        }
    }
    for (name, anchor, delta) in [("恩光", "文昌", 10), ("天贵", "文曲", 10)] {
        if let Some(base) = out.index.get(anchor).copied() {
            let idx = ((base as i64 + day_int + delta) % 12) as usize;
            out.add(idx, name, year_gan, &house_zi(idx), Category::OtherGood, Some(name));
        }
    }

    // setupStarsXunEmpty（旬空/副旬空，按宫支阴阳）
    if let Some(year_ganzi) = nongli.get("year").and_then(Value::as_str) {
        let empty = xun_empty(year_ganzi);
        for i in 0..12usize {
            let zi = house_zi(i);
            if !empty.iter().any(|e| *e == zi) {
                continue;
            }
            let sname = if is_yang_branch(&zi) == year_polar_yang {
                "旬空".to_string()
            } else {
                "副旬空".to_string()
            };
            out.add(i, &sname, year_gan, &zi, Category::OtherBad, Some(&sname));
        }
    }

    // setupStarsBosi（起点=禄存，方向按 isClockwise，索引键 "Y"+名）
    let bosi = strings(small_stars(), "bosi");
    if let Some(lucun) = out.index.get("禄存").copied() {
        for (i, name) in bosi.iter().enumerate() {
            let idx = if clockwise {
                (lucun + i) % 12
            } else {
                (lucun + 24 - i) % 12
            };
            let key = format!("Y{name}");
            out.add(idx, name, year_gan, &house_zi(idx), Category::Small, Some(&key));
        }
    }

    // setupStarsJiang（将前十二神，按年支三合局）
    if let Some(group) = jiang_stars().get(sanhe_key(year_zi)).and_then(Value::as_object) {
        for (name, branch) in ordered_entries(group) {
            if let Some(zi) = branch.as_str() {
                if let Some(idx) = branch_index(zi) {
                    let key = format!("Y{name}");
                    out.add(idx, &name, year_gan, zi, Category::Small, Some(&key));
                }
            }
        }
    }

    // setupStarsTaiSui（岁前十二神：宫 i 取 StarsTaiSui[(i - 年支) % 12]）
    let taisui = strings(small_stars(), "taisui");
    if let Some(year_idx) = branch_index(year_zi) {
        for i in 0..12usize {
            let idx = (i + 24 - year_idx) % 12;
            if let Some(name) = taisui.get(idx) {
                let key = format!("Y{name}");
                out.add(i, name, year_gan, &house_zi(i), Category::Small, Some(&key));
            }
        }
    }

    // setupStarsTianShangShi（天伤=命前7、天使=命前5，杂凶）
    let friend = (life_index + 12 - 7) % 12;
    out.add(friend, "天伤", year_gan, &house_zi(friend), Category::OtherBad, Some("天伤"));
    let ill = (life_index + 12 - 5) % 12;
    out.add(ill, "天使", year_gan, &house_zi(ill), Category::OtherBad, Some("天使"));

    let _ = (wuxing_ju, gender_male);
    out
}

fn year_gan_table() -> Option<&'static Map<String, Value>> {
    year_gan().as_object()
}
fn year_zi_table() -> Option<&'static Map<String, Value>> {
    year_zi().as_object()
}

/// 小限落宫（`getSmallDirectioinHouse`）：`ziweixiaoxian[年支]` 起点，男顺女逆。
pub fn small_direction(_house: usize, age: usize, year_zi: &str, gender_male: bool) -> usize {
    // `ziweixiaoxian.json` 的键是三合局（寅午戌/申子辰/巳酉丑/亥卯未），不是单个地支。
    let start = xiao_xian()
        .get(sanhe_key(year_zi))
        .and_then(Value::as_str)
        .and_then(branch_index)
        .unwrap_or(0);
    let idx = age % 12;
    if gender_male {
        (idx + start) % 12
    } else {
        (start + 12 - idx) % 12
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn xun_empty_matches_jiazi_cycle() {
        assert_eq!(xun_empty("甲子"), vec!["戌".to_string(), "亥".to_string()]);
        assert_eq!(xun_empty("己巳"), vec!["戌".to_string(), "亥".to_string()]);
        assert_eq!(xun_empty("丙寅"), vec!["戌".to_string(), "亥".to_string()]);
        assert_eq!(xun_empty("甲戌"), vec!["申".to_string(), "酉".to_string()]);
    }

    #[test]
    fn sihua_reverse_index_matches_golden_sample() {
        // 金标 b01：破军 sihuaGan = {"权":["甲"],"禄":["癸"]}
        let map = sihua_gan_map();
        let pojun = map.get("破军").and_then(Value::as_object).unwrap();
        let quan = pojun.get("权").and_then(Value::as_array).unwrap();
        let lu = pojun.get("禄").and_then(Value::as_array).unwrap();
        assert!(quan.iter().any(|v| v.as_str() == Some("甲")));
        assert!(lu.iter().any(|v| v.as_str() == Some("癸")));
    }

    #[test]
    fn star_light_known_entries() {
        assert_eq!(star_light("破军", "子"), json!("庙"));
        assert_eq!(star_light("紫微", "子"), json!("平"));
    }
}
