//! Source GanZi/FourColumns metadata, before GodsHelper interpretation.
//!
//! Enum names, hidden-stem order, phase variants, palace school rules and
//! relation-set semantics follow the reference Java classes/resources.
//! Empty god collections and null hexagrams are the source constructor
//! state; callers must identify this layer as pre-interpretation metadata.
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;

use crate::bazi_lunar::{BRANCHES, STEMS};
// FiveElement enum order is the source generation cycle, Earth first.
const ELEMENTS: [&str; 5] = ["Earth", "Metal", "Water", "Wood", "Fire"];
const STEM_ELEMENT: [usize; 10] = [3, 3, 4, 4, 0, 0, 1, 1, 2, 2];
const BRANCH_ELEMENT: [usize; 12] = [2, 0, 3, 3, 0, 4, 4, 0, 1, 1, 0, 2];
const HIDDEN: [&[usize]; 12] = [
    &[9],
    &[5, 7, 9],
    &[0, 2, 4],
    &[1],
    &[4, 9, 1],
    &[2, 6, 4],
    &[3, 5],
    &[5, 1, 3],
    &[6, 8, 4],
    &[7],
    &[4, 3, 7],
    &[8, 0],
];
const NAYIN: [&str; 30] = [
    "海中金",
    "炉中火",
    "大林木",
    "路旁土",
    "剑锋金",
    "山头火",
    "涧下水",
    "城头土",
    "白蜡金",
    "杨柳木",
    "井泉水",
    "屋上土",
    "霹雳火",
    "松柏木",
    "长流水",
    "砂中金",
    "山下火",
    "平地木",
    "壁上土",
    "金箔金",
    "覆灯火",
    "天河水",
    "大驿土",
    "钗钏金",
    "桑柘木",
    "大溪水",
    "砂中土",
    "天上火",
    "石榴木",
    "大海水",
];
// Source JiaZiNaYingElement indexed by the two GanZi sharing each NaYin.
const NAYIN_ELEMENT: [usize; 30] = [
    1, 4, 3, 0, 1, 4, 2, 0, 1, 3, 2, 0, 4, 3, 2, 1, 4, 3, 0, 1, 4, 2, 0, 1, 3, 2, 0, 4, 3, 2,
];
const PHASES: [&str; 12] = [
    "长生", "沐浴", "冠带", "临官", "帝旺", "衰", "病", "死", "墓", "绝", "胎", "养",
];
const XUN_EMPTY: [&str; 6] = ["戌亥", "申酉", "午未", "辰巳", "寅卯", "子丑"];

#[derive(Clone, Copy, Debug)]
struct Pillar {
    stem: usize,
    branch: usize,
    cycle: usize,
}

impl Pillar {
    fn from_indices(stem: usize, branch: usize) -> Result<Self, String> {
        let cycle = (0..60)
            .find(|n| n % 10 == stem && n % 12 == branch)
            .ok_or("Invalid GanZi: stem and branch must form a sexagenary pillar")?;
        Ok(Self {
            stem,
            branch,
            cycle,
        })
    }
    fn parse(calendar: &Value, name: &str) -> Result<Self, String> {
        let raw = calendar
            .get(name)
            .ok_or_else(|| format!("Four-column metadata requires {name} pillar"))?;
        let text = raw
            .get("ganzi")
            .and_then(Value::as_str)
            .ok_or_else(|| format!("Invalid {name} pillar: requires ganzi"))?;
        let chars: Vec<char> = text.chars().collect();
        if chars.len() != 2 {
            return Err(format!("Invalid {name} GanZi"));
        }
        let stem = STEMS
            .iter()
            .position(|s| s.starts_with(chars[0]))
            .ok_or_else(|| format!("Invalid {name} stem"))?;
        let branch = BRANCHES
            .iter()
            .position(|s| s.starts_with(chars[1]))
            .ok_or_else(|| format!("Invalid {name} branch"))?;
        Self::from_indices(stem, branch).map_err(|e| format!("{name}: {e}"))
    }
    fn text(self) -> String {
        format!("{}{}", STEMS[self.stem], BRANCHES[self.branch])
    }
}

fn phase_type(params: &Value) -> Result<usize, String> {
    let n = match params.get("phaseType").filter(|v| !v.is_null()) {
        None => 0,
        Some(v) => v
            .as_i64()
            .or_else(|| v.as_str().and_then(|s| s.parse().ok()))
            .ok_or("Invalid phaseType: expected an integer")?,
    };
    // PhaseType.fromCode defaults to HuoTu for any unknown integer.
    Ok(match n {
        1 => 1,
        2 => 2,
        _ => 0,
    })
}

fn relative(element: usize, positive: bool, master: usize) -> &'static str {
    let same = positive == (master % 2 == 0);
    match (STEM_ELEMENT[master] + 5 - element) % 5 {
        0 => {
            if same {
                "比"
            } else {
                "劫"
            }
        }
        1 => {
            if same {
                "枭"
            } else {
                "印"
            }
        }
        2 => {
            if same {
                "杀"
            } else {
                "官"
            }
        }
        3 => {
            if same {
                "才"
            } else {
                "财"
            }
        }
        _ => {
            if same {
                "食"
            } else {
                "伤"
            }
        }
    }
}

fn cell(name: &str, element: usize, positive: bool, master: usize, day_master: bool) -> Value {
    json!({
        "cell": name, "relative": if day_master { "日元" } else { relative(element, positive, master) },
        "element": ELEMENTS[element], "polar": if positive { "Positive" } else { "Negative" },
        "goodGods": [], "badGods": [], "neutralGods": [], "taisuiGods": [], "gua": null
    })
}

fn ganzi_phase(stem: usize, branch: usize, phase_type: usize) -> &'static str {
    let starts = match phase_type {
        1 => [11, 11, 2, 2, 8, 8, 5, 5, 8, 8],
        2 => [11, 6, 2, 9, 2, 9, 5, 0, 8, 3],
        _ => [11, 11, 2, 2, 2, 2, 5, 5, 8, 8],
    };
    let phase = if phase_type == 2 && stem % 2 == 1 {
        (starts[stem] + 12 - branch) % 12
    } else {
        (branch + 12 - starts[stem]) % 12
    };
    PHASES[phase]
}

fn naying_phase(element: usize, branch: usize) -> &'static str {
    let start = [8, 5, 8, 11, 2][element];
    PHASES[(branch + 12 - start) % 12]
}

// gong12.json gods data in ordinary 子..亥 order, retaining source spelling.
fn zhi_star_god(branch: usize) -> Value {
    const GODS: [[&str; 3]; 12] = [
        ["天狗", "吊客", "罗睺"],
        ["病符", "六害", "白药"],
        ["太岁", "伏尸", "剑锋"],
        ["太阳", "天喜", "天空"],
        ["丧门", "地丧", "浮沉"],
        ["惯素", "太阴", "勾绞"],
        ["三台", "五鬼", "官符"],
        ["死符", "小耗", "地解"],
        ["栏杆", "大耗", "月空"],
        ["紫微", "龙德", "红鸾"],
        ["飞廉", "白虎", "季都"],
        ["天德", "福德", "宪塞"],
    ];
    const STARS: [&str; 12] = [
        "天贵星",
        "天危星",
        "天柱星",
        "天破星",
        "天如星",
        "天文星",
        "天福星",
        "天驿星",
        "天孤星",
        "天秘星",
        "天艺星",
        "天寿星",
    ];
    const GUA: [&str; 12] = [
        "坎-水-北",
        "艮-土-东北",
        "艮-土-东北",
        "震-木-东",
        "巽-木-东南",
        "巽-木-东南",
        "离-火-南",
        "坤-土-西南",
        "坤-土-西南",
        "兑-金-西",
        "乾-金-西北",
        "乾-金-西北",
    ];
    json!({"zhi": BRANCHES[branch], "gods": GODS[branch], "star": STARS[branch], "gua": GUA[branch]})
}

fn column(pillar: Pillar, master: usize, phase: usize, zhu: &str, is_day: bool) -> Value {
    let hidden: Vec<Value> = HIDDEN[pillar.branch]
        .iter()
        .map(|&stem| {
            cell(
                STEMS[stem],
                STEM_ELEMENT[stem],
                stem % 2 == 0,
                master,
                false,
            )
        })
        .collect();
    let naying_element = NAYIN_ELEMENT[pillar.cycle / 2];
    json!({
        "goodGods": [], "badGods": [], "neutralGods": [],
        "stem": cell(STEMS[pillar.stem], STEM_ELEMENT[pillar.stem], pillar.stem % 2 == 0, master, is_day),
        "branch": cell(BRANCHES[pillar.branch], BRANCH_ELEMENT[pillar.branch], pillar.branch % 2 == 0, master, false),
        "stemInBranch": hidden, "ganzi": pillar.text(), "naying": NAYIN[pillar.cycle / 2],
        "nayingElement": ELEMENTS[naying_element], "ganziPhase": ganzi_phase(pillar.stem, pillar.branch, phase),
        "nayingPhase": naying_phase(naying_element, pillar.branch), "zhu": zhu,
        "xunEmpty": XUN_EMPTY[pillar.cycle / 10],
        "gua64": null, "huGuaUp": null, "huGuaDown": null, "huGua": null, "tongGua": null,
        "starCharger": null, "zhiStarGod": zhi_star_god(pillar.branch)
    })
}

fn month_number(branch: usize) -> usize {
    (branch + 10) % 12 + 1
}

fn shufa_palace(year: Pillar, month: Pillar, time: Pillar, base: i32) -> Pillar {
    let n = (base - month_number(month.branch) as i32 - (time.branch + 1) as i32 - 1)
        .rem_euclid(12)
        + 1;
    let branch = (n as usize + 1) % 12;
    let yin_stem = (year.stem % 5 * 2 + 2) % 10;
    let stem = (yin_stem + month_number(branch) - 1) % 10;
    // Formula always preserves stem/branch parity.
    Pillar::from_indices(stem, branch).unwrap()
}

fn xingming_palace(month: Pillar, time: Pillar, shen: bool) -> Pillar {
    let m = month_number(month.branch) as i32;
    let h = time.branch as i32;
    let branch = if shen {
        // v3.16.0 FourColumns.setupSheng: 月序(寅=1…丑=12) + 时序(子=1…亥=12)，过12减12，从寅起数(1=寅)。
        let mut off = m + (h + 1);
        if off > 12 {
            off -= 12;
        }
        (off + 1) % 12
    } else {
        (13 - m + (3 - h + 12) % 12) % 12
    } as usize;
    let delta = month_number(branch) as i32 - m;
    let stem = (month.stem as i32 + delta).rem_euclid(10) as usize;
    Pillar::from_indices(stem, branch).unwrap()
}

/// v3.17.0 `FourColumns.setupShengFengYou`（星命式·逢酉安身）：
/// 子上起正月顺数至生月，生月上加生时逆数至酉（index 9）；天干按月干推至该支当月。
fn fengyou_shen_palace(month: Pillar, time: Pillar) -> Pillar {
    let m = month_number(month.branch) as i32;
    let mzi_idx = (m - 1) % 12;
    let t = time.branch as i32;
    let n = (t - 9).rem_euclid(12);
    let branch = (mzi_idx - n).rem_euclid(12) as usize;
    let delta = month_number(branch) as i32 - m;
    let stem = (month.stem as i32 + delta).rem_euclid(10) as usize;
    Pillar::from_indices(stem, branch).unwrap()
}

fn relation_rule(kind: usize, index: usize) -> Option<(&'static str, &'static str)> {
    const GAN_HE: [(&str, &str); 10] = [
        ("己", "土"),
        ("庚", "金"),
        ("辛", "水"),
        ("壬", "木"),
        ("癸", "火"),
        ("甲", "土"),
        ("乙", "金"),
        ("丙", "水"),
        ("丁", "木"),
        ("戊", "火"),
    ];
    const GAN_CONG: [(&str, &str); 10] = [
        ("庚", "金木阳"),
        ("辛", "金木阴"),
        ("壬", "火水阳"),
        ("癸", "火水阴"),
        ("", ""),
        ("", ""),
        ("甲", "金木阳"),
        ("乙", "金木阴"),
        ("丙", "火水阳"),
        ("丁", "火水阴"),
    ];
    const ZI_CONG: [(&str, &str); 12] = [
        ("午", "火水阳"),
        ("未", "土土阴"),
        ("申", "金木阳"),
        ("酉", "金木阴"),
        ("戌", "土土阳"),
        ("亥", "火水阴"),
        ("子", "火水阳"),
        ("丑", "土土阴"),
        ("寅", "金木阳"),
        ("卯", "金木阴"),
        ("辰", "土土阳"),
        ("巳", "火水阴"),
    ];
    const ZI_HE6: [(&str, &str); 12] = [
        ("丑", "土"),
        ("子", "土"),
        ("亥", "木"),
        ("戌", "火"),
        ("酉", "金"),
        ("申", "水"),
        ("未", "日月"),
        ("午", "日月"),
        ("巳", "水"),
        ("辰", "金"),
        ("卯", "火"),
        ("寅", "木"),
    ];
    const ZI_HE3: [(&str, &str); 12] = [
        ("申辰", "水"),
        ("巳酉", "金"),
        ("午戌", "火"),
        ("亥未", "木"),
        ("申子", "水"),
        ("酉丑", "金"),
        ("寅戌", "火"),
        ("亥卯", "木"),
        ("子辰", "水"),
        ("巳丑", "金"),
        ("寅午", "火"),
        ("卯未", "木"),
    ];
    const ZI_HUI: [(&str, &str); 12] = [
        ("亥丑", "水"),
        ("亥子", "水"),
        ("卯辰", "木"),
        ("寅辰", "木"),
        ("寅卯", "木"),
        ("午未", "火"),
        ("巳未", "火"),
        ("巳午", "火"),
        ("酉戌", "金"),
        ("申戌", "金"),
        ("申酉", "金"),
        ("子丑", "水"),
    ];
    const ZI_XING: [(&str, &str); 12] = [
        ("卯", "子卯刑"),
        ("戌未", "丑未戌刑"),
        ("巳申", "寅巳申刑"),
        ("子", "子卯刑"),
        ("辰", "辰辰刑"),
        ("寅申", "寅巳申刑"),
        ("午", "午午刑"),
        ("丑戌", "丑未戌刑"),
        ("寅巳", "寅巳申刑"),
        ("酉", "酉酉刑"),
        ("丑未", "丑未戌刑"),
        ("亥", "亥亥刑"),
    ];
    const ZI_CUAN: [(&str, &str); 12] = [
        ("未", "子未穿"),
        ("午", "丑午穿"),
        ("巳", "寅巳穿"),
        ("辰", "卯辰穿"),
        ("卯", "卯辰穿"),
        ("寅", "寅巳穿"),
        ("丑", "丑午穿"),
        ("子", "子未穿"),
        ("亥", "申亥穿"),
        ("戌", "酉戌穿"),
        ("酉", "酉戌穿"),
        ("申", "申亥穿"),
    ];
    const ZI_PO: [(&str, &str); 12] = [
        ("酉", "子酉破"),
        ("辰", "丑辰破"),
        ("亥", "寅亥破"),
        ("午", "卯午破"),
        ("丑", "丑辰破"),
        ("申", "巳申破"),
        ("卯", "卯午破"),
        ("戌", "未戌破"),
        ("巳", "巳申破"),
        ("子", "子酉破"),
        ("未", "未戌破"),
        ("寅", "寅亥破"),
    ];
    let rule = match kind {
        0 => GAN_HE[index],
        1 => GAN_CONG[index],
        2 => ZI_CONG[index],
        3 => ZI_HE6[index],
        4 => ZI_HE3[index],
        5 => ZI_HUI[index],
        6 => ZI_XING[index],
        7 => ZI_CUAN[index],
        _ => ZI_PO[index],
    };
    if rule.0.is_empty() {
        None
    } else {
        Some(rule)
    }
}

/// Java `String.hashCode()`（`h = 31*h + ch`，i32 溢出回绕）。
fn java_string_hash(text: &str) -> i32 {
    let mut hash: i32 = 0;
    for ch in text.chars() {
        hash = hash.wrapping_mul(31).wrapping_add(ch as i32);
    }
    hash
}

/// `FourColumns.Item.hashCode()` = `zhu.hashCode() * cell.hashCode()`（i32 回绕）。
fn item_hash(zhu: &str, cell: &str) -> i32 {
    java_string_hash(zhu).wrapping_mul(java_string_hash(cell))
}

/// `HashSet` 迭代序：桶序 = `spread(h) & (cap-1)`，同桶按插入序；容量按 0.75 装载因子扩到 ≥ n。
fn hashset_order<'a>(items: &[(&'a str, &'a str)]) -> Vec<(&'a str, &'a str)> {
    let mut cap = 16usize;
    while items.len() * 4 > cap * 3 {
        cap *= 2;
    }
    let mut ranked: Vec<(u32, usize)> = items
        .iter()
        .enumerate()
        .map(|(index, (zhu, cell))| {
            let hash = item_hash(zhu, cell) as u32;
            let spread = hash ^ (hash >> 16);
            (spread & (cap as u32 - 1), index)
        })
        .collect();
    ranked.sort_by_key(|(bucket, index)| (*bucket, *index));
    ranked.into_iter().map(|(_, index)| items[index]).collect()
}

fn relations(pillars: &[Pillar; 4], kind: usize) -> Value {
    const LABELS: [&str; 4] = ["年", "月", "日", "时"];
    let stem = kind < 2;
    // Java `setupGanCong`／`setupZiCuan` 等：`for i in 0..4 { for j in 0..4 }` 扫描，规则**有方向**
    // （如 `時卯→日辰`、`年甲→日庚`），首次命中时先 add `gz0` 再 add `gz1` ⇒ 插入序就是扫描序；
    // 最终序列是 `HashSet<Item>` 迭代序（同桶平局按插入序）。金标 b08 与 b19/b20 只有这一层的差别。
    let mut groups: BTreeMap<&str, Vec<(&str, &str)>> = BTreeMap::new();
    for (i, &a) in pillars.iter().enumerate() {
        let index = if stem { a.stem } else { a.branch };
        if let Some((partners, label)) = relation_rule(kind, index) {
            for (j, &b) in pillars.iter().enumerate() {
                if i == j {
                    continue;
                }
                let other = if stem {
                    STEMS[b.stem]
                } else {
                    BRANCHES[b.branch]
                };
                if partners.contains(other) {
                    // Every source rule is symmetric. Ordered pair iteration
                    // reproduces source Set<Item>, including repeated cells
                    // appearing in different pillars and self punishments.
                    let group = groups.entry(label).or_default();
                    for pair in [
                        (
                            if stem {
                                STEMS[a.stem]
                            } else {
                                BRANCHES[a.branch]
                            },
                            LABELS[i],
                        ),
                        (other, LABELS[j]),
                    ] {
                        if !group.contains(&pair) {
                            group.push(pair);
                        }
                    }
                }
            }
        }
    }
    let map: Map<String, Value> = groups
        .into_iter()
        .map(|(name, items)| {
            let array: Vec<Value> = hashset_order(&items)
                .into_iter()
                .map(|(cell, zhu)| json!({"zhu": zhu, "cell": cell}))
                .collect();
            (name.to_owned(), json!(array))
        })
        .collect();
    Value::Object(map)
}

/// Return the source FourColumns serialization at the metadata stage.
/// Calendar must contain valid year/month/day/hour GanZi pillar values.
/// God rules, GuoLao gods, hexagrams and star chargers remain a later layer.
pub fn compute_four_columns(calendar: &Value, params: &Value) -> Result<Value, String> {
    let phase = phase_type(params)?;
    let method = match params.get("minggongMethod").filter(|v| !v.is_null()) {
        None => "shufa",
        Some(Value::String(s)) if s.is_empty() => "shufa",
        Some(Value::String(s)) => s,
        _ => return Err("Invalid minggongMethod: expected a string".into()),
    };
    let year = Pillar::parse(calendar, "year")?;
    let month = Pillar::parse(calendar, "month")?;
    let day = Pillar::parse(calendar, "day")?;
    let time = Pillar::parse(calendar, "hour")?;
    let tai = Pillar::from_indices((month.stem + 1) % 10, (month.branch + 3) % 12)?;
    // setupMing/setupSheng read solar sign but never use sunMonth/mdelta.
    // Their observable palace result therefore needs only month and hour.
    let (ming, shen) = match method {
        "xingming" => (
            xingming_palace(month, time, false),
            xingming_palace(month, time, true),
        ),
        "fengyou" => (
            xingming_palace(month, time, false),
            fengyou_shen_palace(month, time),
        ),
        _ => (
            shufa_palace(year, month, time, 26),
            shufa_palace(year, month, time, 32),
        ),
    };
    // gong12.json indexes 寅..丑 with 1-based positions, unlike BranchIndex.
    let midx = month_number(month.branch);
    let tidx = month_number(time.branch);
    let idx = (24 - midx - tidx) % 12;
    let source_idx = if idx == 0 { 12 } else { idx };
    let ming12_branch = (source_idx + 1) % 12;
    let pillars = [year, month, day, time];
    let mut output = json!({
        "year": column(year, day.stem, phase, "年", false),
        "month": column(month, day.stem, phase, "月", false),
        "day": column(day, day.stem, phase, "日", true),
        "time": column(time, day.stem, phase, "时", false),
        "tai": column(tai, day.stem, phase, "胎", false),
        "ming": column(ming, day.stem, phase, "命", false),
        "shen": column(shen, day.stem, phase, "身", false),
        "ming12": zhi_star_god(ming12_branch), "guolaoGods": null, "minggongMethod": method,
    });
    for (kind, name) in [
        "ganHe", "ganCong", "ziCong", "ziHe6", "ziHe3", "ziHui", "ziXing", "ziCuan", "ziPo",
    ]
    .iter()
    .enumerate()
    {
        output[*name] = relations(&pillars, kind);
    }
    Ok(output)
}

/// Source GanZi constructor and fillRela, used by FateDirect columns.
pub fn compute_ganzi(ganzi: &str, riyuan: &str, params: &Value) -> Result<Value, String> {
    let pillar = Pillar::parse(&json!({"column":{"ganzi":ganzi}}), "column")?;
    let master = STEMS.iter().position(|&stem| stem == riyuan)
        .ok_or("Invalid riyuan: expected one of the ten heavenly stems")?;
    let mut result = column(pillar, master, phase_type(params)?, "", false);
    // GanZi's constructor/fillRela do not assign these FourColumns fields.
    result["zhu"] = Value::Null;
    result["xunEmpty"] = Value::Null;
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn four_columns_match_unmodified_java_source_for_metadata_and_real_births() {
        let oracle: Value =
            serde_json::from_str(include_str!("../test-data/bazi-columns-oracle.json")).unwrap();
        let cases = oracle["cases"].as_array().unwrap();
        assert!(cases.len() >= 1490);
        for case in cases {
            let actual = compute_four_columns(&case["calendar"], &case["params"])
                .unwrap_or_else(|e| panic!("{}: {e}", case["id"]));
            compare(&actual, &case["expected"], "", case["id"].as_str().unwrap());
        }
    }

    fn sample_calendar() -> Value {
        json!({"year": {"ganzi":"庚午"}, "month": {"ganzi":"辛巳"}, "day": {"ganzi":"癸未"}, "hour": {"ganzi":"壬子"}})
    }

    #[test]
    fn source_metadata_rejects_missing_or_malformed_pillars() {
        for field in ["year", "month", "day", "hour"] {
            let mut calendar = sample_calendar();
            calendar.as_object_mut().unwrap().remove(field);
            assert!(compute_four_columns(&calendar, &json!({}))
                .unwrap_err()
                .contains(field));
            for bad in [
                json!("甲子"),
                json!({"ganzi":"甲丑"}),
                json!({"ganzi":"wrong"}),
                json!({"ganzi":5}),
            ] {
                let mut calendar = sample_calendar();
                calendar[field] = bad;
                assert!(compute_four_columns(&calendar, &json!({}))
                    .unwrap_err()
                    .contains(field));
            }
        }
    }

    #[test]
    fn parameter_types_and_controller_defaults_are_explicit() {
        let calendar = sample_calendar();
        let default = compute_four_columns(&calendar, &json!({})).unwrap();
        for params in [
            json!({"phaseType":null,"minggongMethod":null}),
            json!({"phaseType":"0","minggongMethod":""}),
            json!({"phaseType":-2}),
        ] {
            assert_eq!(compute_four_columns(&calendar, &params).unwrap(), default);
        }
        for params in [
            json!({"phaseType":1.5}),
            json!({"phaseType":"wrong"}),
            json!({"minggongMethod":3}),
        ] {
            assert!(compute_four_columns(&calendar, &params).is_err());
        }
    }

    fn compare(actual: &Value, expected: &Value, path: &str, id: &str) {
        match (actual, expected) {
            (Value::Object(got), Value::Object(want)) => {
                assert_eq!(got.len(), want.len(), "{id} {path} object field count");
                for (name, value) in want {
                    compare(
                        got.get(name)
                            .unwrap_or_else(|| panic!("{id} {path}/{name} missing")),
                        value,
                        &format!("{path}/{name}"),
                        id,
                    );
                }
            }
            (Value::Array(got), Value::Array(want)) => {
                assert_eq!(got.len(), want.len(), "{id} {path} array length");
                let mut got_sorted;
                let mut want_sorted;
                let (got_slice, want_slice) = if got.first().and_then(|v| v.get("zhu")).is_some() {
                    got_sorted = got.clone();
                    want_sorted = want.clone();
                    got_sorted.sort_by_key(|v| (v.get("cell").and_then(Value::as_str).unwrap_or("").to_string(), v.get("zhu").and_then(Value::as_str).unwrap_or("").to_string()));
                    want_sorted.sort_by_key(|v| (v.get("cell").and_then(Value::as_str).unwrap_or("").to_string(), v.get("zhu").and_then(Value::as_str).unwrap_or("").to_string()));
                    (got_sorted.as_slice(), want_sorted.as_slice())
                } else {
                    (got.as_slice(), want.as_slice())
                };
                for (i, (got, want)) in got_slice.iter().zip(want_slice.iter()).enumerate() {
                    compare(got, want, &format!("{path}/{i}"), id);
                }
            }
            _ => assert_eq!(actual, expected, "{id} {path}"),
        }
    }
}
