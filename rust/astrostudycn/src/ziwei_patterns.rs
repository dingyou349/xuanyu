//! 旧 `ZiWeiPattern.detect`（`astrostudycn/model/ZiWeiPattern.java`，319 行）逐行移植。
//!
//! 规则数据：`data/ziweige.json`（jar 提取，51 条；`{name: {category, source_ref, duanyi, logic,
//! conditions:[…], breakers:[…]}}`）。**输出顺序 = `HashMap` 迭代序**（旧 `RULES` 是 HashMap，
//! 桶序由规则名 hashCode 决定），故用 `java_hashset::hashset_order` 还原。
//!
//! 三方四正 = `{命, 财帛(命−4), 官禄(命+4), 迁移(命+6)}`（与 `ZWHouseSangHe.drawSangheLine` 同偏移）。
//! 生年四化星取 `ziweisihua.json` 的 `gan[年干] = [禄星, 权星, 科星, 忌星]`。
//!
//! 17+ 个 op 语义（`:101-242`）：and/or、inMing、inTrine、inTrineAny、same、sameAnyOf、mingZhi、
//! inZhi、sandwichMing、sandwichStarMix、bright、mingNoMainStar、huaMing、huaTrineAll、huaWithStar、
//! breakBy、inOpp、sandwichHua、noneInTrine、notInMing。

use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

const ZIWEIGE: &str = include_str!("../data/ziweige.json");
const ZIWEISIHUA: &str = include_str!("../data/ziweisihua.json");
const ZIWEISTARLIGHT: &str = include_str!("../data/ziweistarlight.json");
#[allow(dead_code)]
const ZIWEISTARSMAIN: &str = include_str!("../data/ziweistarsmain.json");

fn rules_table() -> &'static Map<String, Value> {
    static T: OnceLock<Map<String, Value>> = OnceLock::new();
    T.get_or_init(|| {
        let value: Value = serde_json::from_str(ZIWEIGE).expect("ziweige.json");
        value.as_object().cloned().unwrap_or_default()
    })
}

fn sihua_table() -> &'static Value {
    static T: OnceLock<Value> = OnceLock::new();
    T.get_or_init(|| serde_json::from_str(ZIWEISIHUA).expect("ziweisihua.json"))
}

fn starlight_table() -> &'static Value {
    static T: OnceLock<Value> = OnceLock::new();
    T.get_or_init(|| serde_json::from_str(ZIWEISTARLIGHT).expect("ziweistarlight.json"))
}

#[allow(dead_code)]
#[derive(Clone, Copy, PartialEq, Eq)]
enum Hua {
    Lu,
    Quan,
    Ke,
    Ji,
}

fn hua_index(hua: &str) -> Option<usize> {
    match hua {
        "禄" => Some(0),
        "权" => Some(1),
        "科" => Some(2),
        "忌" => Some(3),
        _ => None,
    }
}

#[allow(dead_code)]
fn hua_name(index: usize) -> &'static str {
    ["禄", "权", "科", "忌"].get(index).copied().unwrap_or("禄")
}

/// `Ctx`：旧 `ZiWeiPattern.Ctx`（`ZiWeiPattern.java:266-318`）。
struct Ctx<'a> {
    life: usize,
    body: usize,
    trine: HashSet<usize>,
    stars: &'a HashMap<String, usize>,
    star_houses: HashMap<String, HashSet<usize>>,
    house_branches: &'a [String],
    year_gan: &'a str,
    gender_male: bool,
    stars_main_at_life_empty: bool,
    sihua: Option<&'a Value>,
}

impl<'a> Ctx<'a> {
    fn idx(&self, star: &str) -> Option<usize> {
        self.stars.get(star).copied()
    }

    /// v3.16.0 ZiWeiPattern.Ctx.houses: 某星落的全部宫（名去「副」前缀；截空/旬空正副两支都在内）。
    fn houses(&self, star: &str) -> HashSet<usize> {
        if let Some(set) = self.star_houses.get(star) {
            return set.clone();
        }
        let mut out = HashSet::new();
        if let Some(i) = self.idx(star) {
            out.insert(i);
        }
        out
    }

    fn zhi_of(&self, house: usize) -> Option<&str> {
        self.house_branches.get(house).map(String::as_str)
    }

    fn sandwich(&self, center: usize, a: &str, b: &str) -> bool {
        let left = (center + 11) % 12;
        let right = (center + 1) % 12;
        let (Some(ia), Some(ib)) = (self.idx(a), self.idx(b)) else {
            return false;
        };
        (ia == left && ib == right) || (ia == right && ib == left)
    }

    /// `huaHouse(hua)`：生年四化星所落宫，优先使用随盘表，未提供时使用默认表。
    fn hua_house(&self, hua: &str) -> Option<usize> {
        let index = hua_index(hua)?;
        let table = self.sihua.unwrap_or_else(|| sihua_table().get("gan").expect("sihua.gan"));
        let stars = table.get(self.year_gan)?.as_array()?;
        let star = stars.get(index)?.as_str()?;
        self.idx(star)
    }
}

fn as_map(value: &Value) -> Option<&Map<String, Value>> {
    value.as_object()
}

fn condition_strings(cond: &Map<String, Value>, key: &str) -> Vec<String> {
    cond.get(key)
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default()
}

fn all_true(conds: Option<&Value>, ctx: &Ctx) -> bool {
    let Some(list) = conds.and_then(Value::as_array) else {
        return false;
    };
    list.iter()
        .filter_map(as_map)
        .all(|cond| eval(cond, ctx))
}

fn any_true(conds: Option<&Value>, ctx: &Ctx) -> bool {
    let Some(list) = conds.and_then(Value::as_array) else {
        return false;
    };
    list.iter().filter_map(as_map).any(|cond| eval(cond, ctx))
}

fn eval(cond: &Map<String, Value>, ctx: &Ctx) -> bool {
    let op = cond.get("op").and_then(Value::as_str).unwrap_or_default();
    let star = || cond.get("star").and_then(Value::as_str).unwrap_or_default();
    match op {
        "and" => all_true(cond.get("conditions"), ctx),
        "or" => any_true(cond.get("conditions"), ctx),
        "inMing" => ctx.idx(star()) == Some(ctx.life),
        "inBody" => ctx.idx(star()) == Some(ctx.body),
        "inTrine" => ctx
            .idx(star())
            .map(|i| ctx.trine.contains(&i))
            .unwrap_or(false),
        "inTrineAny" => {
            let need = cond.get("atLeast").and_then(Value::as_i64).unwrap_or(1);
            let count = condition_strings(cond, "stars")
                .iter()
                .filter(|s| ctx.idx(s).map(|i| ctx.trine.contains(&i)).unwrap_or(false))
                .count();
            count as i64 >= need
        }
        "same" => {
            let mut first: Option<usize> = None;
            for s in condition_strings(cond, "stars") {
                let Some(i) = ctx.idx(&s) else {
                    return false;
                };
                match first {
                    None => first = Some(i),
                    Some(f) if f != i => return false,
                    _ => {}
                }
            }
            first.is_some()
        }
        "sameAnyOf" => {
            // v3.16.0: 按「星落宫的集合」求交（截空/旬空正副两支皆算）。
            let base = ctx.houses(star());
            if base.is_empty() {
                return false;
            }
            condition_strings(cond, "others")
                .iter()
                .any(|s| ctx.houses(s).iter().any(|h| base.contains(h)))
        }
        "mingZhi" => ctx
            .zhi_of(ctx.life)
            .map(|zhi| condition_strings(cond, "branches").iter().any(|b| b == zhi))
            .unwrap_or(false),
        "inZhi" => {
            let Some(i) = ctx.idx(star()) else {
                return false;
            };
            ctx.zhi_of(i)
                .map(|zhi| condition_strings(cond, "branches").iter().any(|b| b == zhi))
                .unwrap_or(false)
        }
        "sandwichMing" => {
            let stars = condition_strings(cond, "stars");
            stars.len() == 2 && ctx.sandwich(ctx.life, &stars[0], &stars[1])
        }
        "sandwichStarMix" => {
            let Some(target) = ctx.idx(cond.get("target").and_then(Value::as_str).unwrap_or_default())
            else {
                return false;
            };
            let left = (target + 11) % 12;
            let right = (target + 1) % 12;
            let si = ctx.idx(star());
            let hi = ctx.hua_house(cond.get("hua").and_then(Value::as_str).unwrap_or_default());
            matches!((si, hi), (Some(s), Some(h)) if (s == left && h == right) || (s == right && h == left))
        }
        "bright" => {
            let Some(i) = ctx.idx(star()) else {
                return false;
            };
            let Some(zhi) = ctx.zhi_of(i) else {
                return false;
            };
            let light = starlight_table()
                .get(star())
                .and_then(|m| m.get(zhi))
                .and_then(Value::as_str);
            match light {
                Some(level) => condition_strings(cond, "levels").iter().any(|l| l == level),
                None => false,
            }
        }
        "mingNoMainStar" => ctx.stars_main_at_life_empty,
        "huaMing" => {
            ctx.hua_house(cond.get("hua").and_then(Value::as_str).unwrap_or_default())
                == Some(ctx.life)
        }
        "huaTrineAll" => condition_strings(cond, "huas").iter().all(|hua| {
            ctx.hua_house(hua)
                .map(|i| ctx.trine.contains(&i))
                .unwrap_or(false)
        }),
        "huaWithStar" => {
            let Some(i) = ctx.idx(star()) else {
                return false;
            };
            i == ctx
                .hua_house(cond.get("hua").and_then(Value::as_str).unwrap_or_default())
                .unwrap_or(usize::MAX)
        }
        "breakBy" => {
            let qian = (ctx.life + 6) % 12;
            condition_strings(cond, "stars")
                .iter()
                .any(|s| matches!(ctx.idx(s), Some(i) if i == ctx.life || i == qian))
        }
        "inOpp" => {
            let opp = (ctx.life + 6) % 12;
            condition_strings(cond, "stars")
                .iter()
                .any(|s| ctx.idx(s) == Some(opp))
        }
        "sandwichHua" => {
            let left = (ctx.life + 11) % 12;
            let right = (ctx.life + 1) % 12;
            matches!(
                ctx.hua_house(cond.get("hua").and_then(Value::as_str).unwrap_or_default()),
                Some(hi) if hi == left || hi == right
            )
        }
        "noneInTrine" => condition_strings(cond, "stars")
            .iter()
            .all(|s| !ctx.idx(s).map(|i| ctx.trine.contains(&i)).unwrap_or(false)),
        "notInMing" => ctx.idx(star()) != Some(ctx.life),
        "yearGan" => condition_strings(cond, "gans").iter().any(|g| g == ctx.year_gan),
        "female" => !ctx.gender_male,
        _ => false,
    }
}

/// 旧 `ZiWeiPattern.detect(chart)`。
pub fn detect(
    life: usize,
    stars: &HashMap<String, usize>,
    house_branches: &[String],
    year_gan: &str,
    gender_male: bool,
    stars_main_at_life_empty: bool,
) -> Value {
    detect_with_sihua(life, stars, house_branches, year_gan, gender_male, stars_main_at_life_empty, None)
}

pub fn detect_with_sihua(
    life: usize,
    stars: &HashMap<String, usize>,
    house_branches: &[String],
    year_gan: &str,
    gender_male: bool,
    stars_main_at_life_empty: bool,
    sihua: Option<&Value>,
) -> Value {
    detect_with_houses(
        life,
        usize::MAX,
        stars,
        None,
        house_branches,
        year_gan,
        gender_male,
        stars_main_at_life_empty,
        sihua,
    )
}

#[allow(clippy::too_many_arguments)]
pub fn detect_with_houses(
    life: usize,
    body: usize,
    stars: &HashMap<String, usize>,
    categories: Option<&[[Vec<Value>; 6]]>,
    house_branches: &[String],
    year_gan: &str,
    gender_male: bool,
    stars_main_at_life_empty: bool,
    sihua: Option<&Value>,
) -> Value {
    let mut trine = HashSet::new();
    trine.insert(life);
    trine.insert((life + 12 - 4) % 12);
    trine.insert((life + 4) % 12);
    trine.insert((life + 6) % 12);
    let mut star_houses: HashMap<String, HashSet<usize>> = HashMap::new();
    if let Some(cats) = categories {
        for (h, groups) in cats.iter().enumerate() {
            for group in groups {
                for st in group {
                    if let Some(raw_name) = st.get("name").and_then(Value::as_str) {
                        let name = raw_name.strip_prefix('副').unwrap_or(raw_name);
                        star_houses.entry(name.to_string()).or_default().insert(h);
                    }
                }
            }
        }
    }
    let ctx = Ctx {
        life,
        body,
        trine,
        stars,
        star_houses,
        house_branches,
        year_gan,
        gender_male,
        stars_main_at_life_empty,
        sihua,
    };

    let table = rules_table();
    // 旧 `JsonUtility.toDictionary` 返回 **LinkedHashMap**（插入序 = 文件序）：
    // 实测金标 b01 的命中顺序 = 规则文件下标升序（铃贪格@20、马落空亡@32、日月藏辉@49），
    // 不是 HashMap 桶序。本 crate 的 serde_json 开 preserve_order，故直接取文件序。
    let names: Vec<String> = table.keys().cloned().collect();
    let mut out = Vec::new();
    for name in names {
        let Some(rule) = table.get(&name).and_then(Value::as_object) else {
            continue;
        };
        let logic = rule
            .get("logic")
            .and_then(Value::as_str)
            .unwrap_or("AND");
        let hit = if logic.eq_ignore_ascii_case("OR") {
            any_true(rule.get("conditions"), &ctx)
        } else {
            all_true(rule.get("conditions"), &ctx)
        };
        if !hit {
            continue;
        }
        let mut broken = false;
        if let Some(breakers) = rule.get("breakers").and_then(Value::as_array) {
            for breaker in breakers.iter().filter_map(as_map) {
                if eval(breaker, &ctx) {
                    broken = true;
                    break;
                }
            }
        }
        out.push(json!({
            "name": name,
            "category": rule.get("category"),
            "duanyi": rule.get("duanyi"),
            "source_ref": rule.get("source_ref"),
            "broken": broken,
            "logic": logic,
            "conditions": rule.get("conditions"),
            "breakers": rule.get("breakers"),
        }));
    }
    Value::Array(out)
}

/// 供调用方：年干 → `[禄星,权星,科星,忌星]`（本 crate 其它模块也可复用）。
pub fn year_sihua_stars(year_gan: &str) -> Vec<String> {
    sihua_table()
        .get("gan")
        .and_then(|g| g.get(year_gan))
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hua_index_and_names() {
        assert_eq!(hua_index("禄"), Some(0));
        assert_eq!(hua_index("忌"), Some(3));
        assert_eq!(hua_name(2), "科");
        assert_eq!(hua_index("x"), None);
    }

    #[test]
    fn rules_table_has_fifty_three_rules() {
        assert_eq!(rules_table().len(), 53);
    }

    #[test]
    fn starsmain_table_is_small() {
        // 占位：`ziweistarsmain.json` 已在 crate 内（供主星定位），此处只验证可解析。
        let value: Value = serde_json::from_str(ZIWEISTARSMAIN).unwrap();
        assert!(value.get("north").is_some());
        let hua: Hua = Hua::Lu;
        assert_eq!(hua as u8, 0);
    }
}

#[cfg(test)]
mod v3132_pattern_tests {
    use super::*;

    #[test]
    fn juji_mao_with_yi_year_is_wealth_not_pogge() {
        let stars = HashMap::from([("天机".to_string(), 3), ("巨门".to_string(), 3)]);
        let branches: Vec<String> = "子丑寅卯辰巳午未申酉戌亥".chars().map(|c| c.to_string()).collect();
        let result = detect(3, &stars, &branches, "乙", true, false);
        let names: Vec<&str> = result.as_array().unwrap().iter().filter_map(|p| p["name"].as_str()).collect();
        assert!(names.contains(&"巨机同临"), "{names:?}");
        assert!(!names.contains(&"巨机卯酉"));
        let female = detect(3, &stars, &branches, "乙", false, false);
        assert!(female.as_array().unwrap().iter().any(|p| p["name"] == "巨机破荡(女命)"));
        assert!(!result.as_array().unwrap().iter().any(|p| p["name"] == "巨机破荡(女命)"));
        let ordinary = detect(3, &stars, &branches, "甲", true, false);
        assert!(!ordinary.as_array().unwrap().iter().any(|p| p["name"] == "巨机同临"));
        let you_stars = HashMap::from([("天机".to_string(), 9), ("巨门".to_string(), 9)]);
        let you = detect(9, &you_stars, &branches, "乙", true, false);
        assert!(you.as_array().unwrap().iter().any(|p| p["name"] == "巨机居酉"));
    }
}
