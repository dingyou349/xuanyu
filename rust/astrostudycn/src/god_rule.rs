//! 旧 Java `GodRule` 家族（含 4 个子类）与 `GodsHelper.findGods` 的**插入序**还原。
//!
//! 为什么需要它：金标里神煞数组的顺序是 Java `HashSet` 的桶迭代序，而**桶内并列**时按插入序，
//! 插入序由 `GodsHelper.findGods` 的规则遍历 + `GodRule.findGods/findGod` 的逐列逐键命中决定。
//! 全局「规则下标 rank」在数学上不可复原（实测上限 99.79%，残差 97 个数组呈互相矛盾插入史），
//! 因此本模块按源码逐条重放命中，得到每个 (列, 神煞) 的真实插入序号。
//!
//! 逐行对照：
//! - `astrostudy/.../helper/GodsHelper.java:75-211`（特殊 pass、`findGods(fourCols,zhu)`、`findGods(gz,keygz,yearZiIdx)`）
//! - `astrostudy/.../model/godrule/GodRule.java:64-268`（`findGodsByZhu` 系）
//! - `GodRuleByRiZhu.java` / `GodRuleByNaYing.java` / `GodRuleByJiaZi.java` / `GodRuleByPhase.java`
//! - `astrostudy/.../helper/WuXingPhaseHelper.java` + `wuxingphase.json`（`getPhaseZi` 两张表）
//! - `astrostudycn/.../model/BaZiDirect.java:54-73`（`keygz = {年,日}` 逐键调用）
//!
//! 注：本模块只负责**次序**；集合内容仍由共享层 `bazi_analysis` 计算（已逐例验证集合相等）。

use serde_json::Value;
use std::collections::HashMap;
use std::sync::OnceLock;

const GODS_JSON: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../rust/horosa-bazi/resources/bazi/gods.json"
));
const PHASE_JSON: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../rust/horosa-bazi/resources/bazi/wuxingphase.json"
));
const TAISUI_JSON: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../rust/horosa-bazi/resources/bazi/taisui.json"
));

/// `fourZhuMap` 的七柱（顺序与旧 `GodsHelper.Zhus` 概念一致；仅用于遍历，不参与排序）。
const ZHU_NAMES: [&str; 7] = ["年", "月", "日", "时", "胎", "命", "身"];
const ZHU_FIELDS: [&str; 7] = ["year", "month", "day", "time", "tai", "ming", "shen"];
const BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];

/// 旧 `GodsHelper.findGods` 里五个特殊 pass 的调用序（`GodsHelper.java:168-172`）。
const SPECIAL_ORDER: [&str; 5] = ["缺奇", "反吟", "伏吟", "岁殿", "斗杓"];

#[derive(Clone, Copy, PartialEq, Eq)]
enum Kind {
    Base,
    RiZhu,
    NaYing,
    JiaZi,
    Phase,
}

#[allow(dead_code)]
struct Rule {
    name: String,
    jixiong: String,
    key_zhu: Vec<String>,
    key_type: String,
    value_zhu: Vec<String>,
    value_type: String,
    rule: HashMap<String, Vec<String>>,
    kind: Kind,
}

struct Column {
    zhu: String,
    ganzi: String,
    stem: String,
    branch: String,
    naying_element: String,
}

fn rules() -> &'static Vec<Rule> {
    static RULES: OnceLock<Vec<Rule>> = OnceLock::new();
    RULES.get_or_init(|| {
        let list: Value = serde_json::from_str(GODS_JSON).expect("gods.json");
        let mut out = Vec::new();
        let Some(items) = list.as_array() else {
            return out;
        };
        for item in items {
            let get_str = |key: &str| {
                item.get(key)
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string()
            };
            let get_list = |key: &str| -> Vec<String> {
                item.get(key)
                    .and_then(Value::as_array)
                    .map(|a| {
                        a.iter()
                            .filter_map(Value::as_str)
                            .map(str::to_string)
                            .collect()
                    })
                    .unwrap_or_default()
            };
            let mut rule = HashMap::new();
            if let Some(map) = item.get("rule").and_then(Value::as_object) {
                for (k, v) in map {
                    rule.insert(
                        k.clone(),
                        v.as_array()
                            .map(|a| {
                                a.iter()
                                    .filter_map(Value::as_str)
                                    .map(str::to_string)
                                    .collect()
                            })
                            .unwrap_or_default(),
                    );
                }
            }
            let key_type = get_str("keyType");
            let value_type = get_str("valueType");
            // `GodsHelper` 静态初始化里的子类选择顺序（`GodsHelper.java:40-50`）。
            let kind = if key_type == "日柱" {
                Kind::RiZhu
            } else if key_type == "纳音" {
                Kind::NaYing
            } else if key_type == "甲子" {
                Kind::JiaZi
            } else if value_type == "长生" && key_type != "纳音" {
                Kind::Phase
            } else {
                Kind::Base
            };
            out.push(Rule {
                name: get_str("name"),
                jixiong: get_str("jixiong"),
                key_zhu: get_list("keyZhu"),
                key_type,
                value_zhu: get_list("valueZhu"),
                value_type,
                rule,
                kind,
            });
        }
        out
    })
}

fn phase_table() -> &'static Value {
    static T: OnceLock<Value> = OnceLock::new();
    T.get_or_init(|| serde_json::from_str(PHASE_JSON).expect("wuxingphase.json"))
}

/// 旧 `WuXingPhaseHelper.getPhaseZi(phaseType, gan|wx, phase)`：
/// - `gan` 走 `huotutong.ganphase` 的 `"{gan}_{phase}"`；
/// - `wx` 走 `huotutong.wxphase` 的 `"{element}_{phase}"`。
/// （相位类型默认 `HuoTu`，与 `FourColumns.phaseType` 默认值一致；其它类型本 crate 暂未涉及。）
fn phase_zi(key: &str, phase: &str) -> Option<String> {
    let table = phase_table();
    let key_name = format!("{key}_{phase}");
    for field in ["ganphase", "wxphase"] {
        if let Some(value) = table
            .pointer(&format!("/huotutong/{field}/{key_name}"))
            .and_then(Value::as_str)
        {
            return Some(value.to_string());
        }
    }
    None
}

fn columns(four: &Value) -> Vec<Column> {
    let mut out = Vec::new();
    for (index, zhu) in ZHU_NAMES.iter().enumerate() {
        let Some(column) = four.get(ZHU_FIELDS[index]) else {
            continue;
        };
        let text = |path: &[&str]| -> String {
            let mut cur = column;
            for key in path {
                cur = &cur[key];
            }
            cur.as_str().unwrap_or_default().to_string()
        };
        out.push(Column {
            zhu: (*zhu).to_string(),
            ganzi: text(&["ganzi"]),
            stem: text(&["stem", "cell"]),
            branch: text(&["branch", "cell"]),
            naying_element: text(&["nayingElement"]),
        });
    }
    out
}

fn cell_matches(cell_type: &str, cell: &str, target: &Column) -> bool {
    match cell_type {
        "干" => cell == target.stem,
        "支" => cell == target.branch,
        "干支" => cell == target.stem || cell == target.branch,
        _ => false,
    }
}

/// 旧基类 `findGodsByTypeGan/Zi(fourCols, keyZhu, keyGanzi)` 的命中判定（只关心「是否命中」）。
fn base_rule_hits(
    rule: &Rule,
    cols: &[Column],
    key_zhu: &str,
    cols_by_zhu: &HashMap<String, usize>,
) -> bool {
    let Some(&key_index) = cols_by_zhu.get(key_zhu) else {
        return false;
    };
    let key_column = &cols[key_index];
    let mut key_types: Vec<&str> = Vec::new();
    match rule.key_type.as_str() {
        "干" => key_types.push("干"),
        "支" => key_types.push("支"),
        "干支" => {
            // 旧 `findGodsByTypeGanZi`：干表不存在时退化为「支」逻辑。
            if rule.rule.contains_key(&key_column.stem) {
                key_types.push("干");
                key_types.push("支");
            } else {
                key_types.push("支");
            }
        }
        _ => return false,
    }
    for key_type in key_types {
        let key_cell = if key_type == "干" {
            &key_column.stem
        } else {
            &key_column.branch
        };
        let Some(cells) = rule.rule.get(key_cell) else {
            continue;
        };
        for cell in cells {
            if rule.value_zhu.is_empty() {
                for target in cols {
                    // 旧代码：key 列自身在 valueType 与 cell 同型时跳过。
                    let skip = target.zhu == key_zhu
                        && ((rule.value_type == "干" && key_type == "干")
                            || (rule.value_type == "支" && key_type == "支"));
                    if skip {
                        continue;
                    }
                    if cell_matches(&rule.value_type, cell, target) {
                        return true;
                    }
                }
            } else {
                for val_zhu in &rule.value_zhu {
                    let Some(&index) = cols_by_zhu.get(val_zhu) else {
                        continue;
                    };
                    if cell_matches(&rule.value_type, cell, &cols[index]) {
                        return true;
                    }
                }
            }
        }
    }
    false
}

/// 单条规则在某一遍（0=年遍，1=日遍）是否给 `fourColumns` 加了神煞。
/// 有显式 `keyZhu` 的规则与遍无关（两遍都会命中 → 首次插入在年遍）。
fn rule_hits_four(rule: &Rule, cols: &[Column], pass: usize) -> bool {
    let cols_by_zhu: HashMap<String, usize> = cols
        .iter()
        .enumerate()
        .map(|(i, c)| (c.zhu.clone(), i))
        .collect();
    match rule.kind {
        Kind::RiZhu => rule
            .rule
            .get("日柱")
            .map(|set| {
                cols_by_zhu
                    .get("日")
                    .map(|&i| set.iter().any(|z| *z == cols[i].ganzi))
                    .unwrap_or(false)
            })
            .unwrap_or(false),
        Kind::JiaZi => {
            for (zhu_key, field_zhu) in [
                ("年柱", "年"),
                ("月柱", "月"),
                ("日柱", "日"),
                ("时柱", "时"),
            ] {
                let Some(set) = rule.rule.get(zhu_key) else {
                    continue;
                };
                if let Some(&index) = cols_by_zhu.get(field_zhu) {
                    if set.iter().any(|z| *z == cols[index].ganzi) {
                        return true;
                    }
                }
            }
            false
        }
        Kind::NaYing => {
            for zhu in &rule.key_zhu {
                let Some(&key_index) = cols_by_zhu.get(zhu) else {
                    continue;
                };
                let element = cols[key_index].naying_element.clone();
                let Some(phases) = rule.rule.get(&element) else {
                    continue;
                };
                for phase in phases {
                    let Some(zi) = phase_zi(&element, phase) else {
                        continue;
                    };
                    for (i, target) in cols.iter().enumerate() {
                        if i == key_index {
                            continue;
                        }
                        if target.branch == zi {
                            return true;
                        }
                    }
                }
            }
            false
        }
        Kind::Phase => {
            let keys: Vec<&str> = if rule.key_zhu.is_empty() {
                vec![if pass == 0 { "年" } else { "日" }]
            } else {
                rule.key_zhu.iter().map(String::as_str).collect()
            };
            if rule.key_type != "干" {
                return false;
            }
            for key in keys {
                let Some(&key_index) = cols_by_zhu.get(key) else {
                    continue;
                };
                let key_stem = cols[key_index].stem.clone();
                let Some(phases) = rule.rule.get(&key_stem) else {
                    continue;
                };
                for phase in phases {
                    let Some(zi) = phase_zi(&key_stem, phase) else {
                        continue;
                    };
                    if rule.value_zhu.is_empty() {
                        for (i, target) in cols.iter().enumerate() {
                            if i == key_index {
                                continue;
                            }
                            if target.branch == zi {
                                return true;
                            }
                        }
                    } else {
                        for val_zhu in &rule.value_zhu {
                            if let Some(&index) = cols_by_zhu.get(val_zhu) {
                                if cols[index].branch == zi {
                                    return true;
                                }
                            }
                        }
                    }
                }
            }
            false
        }
        Kind::Base => {
            if !rule.key_zhu.is_empty() {
                // 显式 keyZhu：两遍等价，首次插入总在年遍。
                rule.key_zhu
                    .iter()
                    .any(|zhu| base_rule_hits(rule, cols, zhu, &cols_by_zhu))
            } else {
                let zhu = if pass == 0 { "年" } else { "日" };
                base_rule_hits(rule, cols, zhu, &cols_by_zhu)
            }
        }
    }
}

/// `taisui.json` 表序（gods1 → gods2 → gods3）。
fn taisui_table() -> &'static Value {
    static T: OnceLock<Value> = OnceLock::new();
    T.get_or_init(|| serde_json::from_str(TAISUI_JSON).expect("taisui.json"))
}

fn taisui_index(zhu: &str) -> Option<usize> {
    Some(ZHU_NAMES.iter().position(|z| *z == zhu)? as usize)
}

/// 某支相对年支的 `(delta+12)%12`（旧 `findTaiSuiGods`/`findGods(gz,keygz,yearZiIdx)` 共用）。
fn taisui_offset(branch: &str, year_branch: &str) -> usize {
    let b = BRANCHES.iter().position(|z| *z == branch).unwrap_or(0);
    let y = BRANCHES.iter().position(|z| *z == year_branch).unwrap_or(0);
    (b + 12 - y) % 12
}

fn taisui_names(offset: usize, skip_empty: bool) -> Vec<String> {
    let table = taisui_table();
    let mut out = Vec::new();
    for key in ["gods1", "gods2", "gods3"] {
        let name = table
            .get(key)
            .and_then(Value::as_array)
            .and_then(|a| a.get(offset))
            .and_then(Value::as_str)
            .unwrap_or_default();
        if name.is_empty() && skip_empty {
            continue;
        }
        out.push(name.to_string());
    }
    out
}

/// `fourColumns` 的神煞插入序：`列 zhu → 神煞名 → 序号`（越小越先插入）。
/// 序号构成（严格按旧代码调用顺序）：5 个特殊 pass → `findTaiSuiGods` → 规则「年遍/日遍」。
pub fn column_ranks(four: &Value) -> HashMap<String, HashMap<String, usize>> {
    let cols = columns(four);
    let year_branch = cols
        .iter()
        .find(|c| c.zhu == "年")
        .map(|c| c.branch.clone())
        .unwrap_or_default();
    let mut ranks: HashMap<String, HashMap<String, usize>> = HashMap::new();
    let mut push = |zhu: &str, god: &str, rank: usize| {
        ranks
            .entry(zhu.to_string())
            .or_default()
            .entry(god.to_string())
            .or_insert(rank);
    };
    // 特殊 pass：旧 `findGods` 依次调用（只产出 缺奇/反吟/伏吟/岁殿/斗杓）。
    for (i, god) in SPECIAL_ORDER.iter().enumerate() {
        // 目标列由共享层集合给出；此处给所有列一个统一低位序号即可（同一 pass 内同列只出现一次）。
        for column in &cols {
            push(&column.zhu, god, i);
        }
    }
    // `findTaiSuiGods`：年支取 [0]，其余按偏移；分支级数组。
    for column in &cols {
        let offset = if column.zhu == "年" {
            0
        } else {
            taisui_offset(&column.branch, &year_branch)
        };
        for (i, name) in taisui_names(offset, true).into_iter().enumerate() {
            push(&column.zhu, &name, 10 + i);
        }
    }
    // 规则：`for (rule : rules) { findGods(年); findGods(日); }`
    for (index, rule) in rules().iter().enumerate() {
        let pass = if rule_hits_four(rule, &cols, 0) {
            0
        } else if rule_hits_four(rule, &cols, 1) {
            1
        } else {
            continue;
        };
        let _ = taisui_index(&rule.name);
        let rank = 100 + index * 2 + pass;
        for column in &cols {
            push(&column.zhu, &rule.name, rank);
        }
    }
    ranks
}

/// 方向列（`direction[i].mainDirect/subDirect[j]`、`smallDirection`）的神煞插入序。
/// 旧 `BaZiDirect.calculate:64-73` 对 `keygz ∈ {年柱, 日柱}` 逐键调用
/// `GanZi.findGods(keygz, yearZiIdx)` → `GodsHelper.findGods(gz, keygz, yearZiIdx)`：
/// 该重载**只跑基类规则**（四个子类的 `findGod` 都是空实现），每遍末尾追加 taisui。
pub fn direction_ranks(
    four: &Value,
    target_stem: &str,
    target_branch: &str,
    year_branch: &str,
) -> HashMap<String, usize> {
    let cols = columns(four);
    let cols_by_zhu: HashMap<String, usize> = cols
        .iter()
        .enumerate()
        .map(|(i, c)| (c.zhu.clone(), i))
        .collect();
    let mut ranks: HashMap<String, usize> = HashMap::new();
    // 每遍内：先规则（按 rules 序），末尾 taisui。
    // 第 0 遍（年键）规则占 0..999，taisui 占 1000，第 1 遍（日键）规则占 2000..。
    for (pass, key_zhu) in ["年", "日"].iter().enumerate() {
        for (index, rule) in rules().iter().enumerate() {
            if rule.kind != Kind::Base {
                continue;
            }
            let Some(&key_index) = cols_by_zhu.get(*key_zhu) else {
                continue;
            };
            let key_column = &cols[key_index];
            let hit = match rule.key_type.as_str() {
                "干" => direction_hit(rule, &key_column.stem, target_stem, target_branch),
                "支" => direction_hit(rule, &key_column.branch, target_stem, target_branch),
                "干支" => {
                    if rule.rule.contains_key(&key_column.stem) {
                        direction_hit(rule, &key_column.stem, target_stem, target_branch)
                            || direction_hit(rule, &key_column.branch, target_stem, target_branch)
                    } else {
                        direction_hit(rule, &key_column.branch, target_stem, target_branch)
                    }
                }
                _ => false,
            };
            if hit {
                let rank = pass * 2000 + index;
                ranks.entry(rule.name.clone()).or_insert(rank);
            }
        }
        let offset = taisui_offset(target_branch, year_branch);
        for (i, name) in taisui_names(offset, true).into_iter().enumerate() {
            ranks.entry(name).or_insert(pass * 2000 + 1000 + i);
        }
    }
    ranks
}

/// 旧基类 `findGod(gz, keyGanzi)` 的单键命中判定。
fn direction_hit(rule: &Rule, key_cell: &str, target_stem: &str, target_branch: &str) -> bool {
    let Some(cells) = rule.rule.get(key_cell) else {
        return false;
    };
    // 旧 `findGodsByTypeGan/Zi` 在 valueZhu 非空时直接 return。
    if !rule.value_zhu.is_empty() {
        return false;
    }
    for cell in cells {
        match rule.value_type.as_str() {
            "干" => {
                if cell == target_stem {
                    return true;
                }
            }
            "支" => {
                if cell == target_branch {
                    return true;
                }
            }
            "干支" => {
                if cell == target_stem || cell == target_branch {
                    return true;
                }
            }
            _ => {}
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn phase_table_matches_reference_entries() {
        // 金标 b01：日干 丙，丙长生在寅（火土同宫）
        assert_eq!(phase_zi("丙", "长生").as_deref(), Some("寅"));
        // 纳音五行口径
        assert_eq!(phase_zi("木", "长生").as_deref(), Some("亥"));
    }
}
