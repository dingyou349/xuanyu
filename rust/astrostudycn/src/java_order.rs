//! 旧 Java 神煞集合的**插入顺序**（用于 `HashSet` 桶内并列时的次序）。
//!
//! 旧 `GodsHelper.findGods(FourColumns, zhu)`（`GodsHelper.java:167-192`）的加入次序：
//! 1. 五个特殊 pass（按源码调用序）：`findQiQue`(缺奇) → `findFangYin`(反吟) → `findFuYin`(伏吟)
//!    → `findSuiDian`(岁殿) → `findDouShao`(斗杓)；
//! 2. `findTaiSuiGods`（`taisui.json` 的 gods1/gods2/gods3，按 idx 取）；
//! 3. 规则按 `gods.json` 数组顺序，`zhu==年日` 时先「年」遍再「日」遍（同名重复加入被 `Set` 去重）。
//!
//! `HashSet` 迭代 = 桶序 + 桶内插入序，故并列时必须用本文件给出的插入次序。

use serde_json::Value;
use std::sync::OnceLock;

/// `gods.json`（本仓与旧 Java 同一份数据文件）。
const GODS_JSON: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../rust/horosa-bazi/resources/bazi/gods.json"
));

/// 特殊 pass 加入的神煞（插入序）。
const SPECIAL_GODS: [&str; 5] = ["缺奇", "反吟", "伏吟", "岁殿", "斗杓"];

fn gods_table() -> &'static Vec<Value> {
    static T: OnceLock<Vec<Value>> = OnceLock::new();
    T.get_or_init(|| {
        let value: Value = serde_json::from_str(GODS_JSON).expect("gods.json");
        value.as_array().cloned().unwrap_or_default()
    })
}

/// 神煞名 → 规则数组下标（`name` 内用 `/` 分隔的别名都映射到同一条）。
pub fn rule_index(name: &str) -> Option<usize> {
    gods_table().iter().position(|rule| {
        rule.get("name")
            .and_then(Value::as_str)
            .map(|n| n == name || n.split('/').any(|alias| alias == name))
            .unwrap_or(false)
    })
}

/// 该规则在 `findGods(fourCols, 年日)` 里属于第几遍：`keyZhu` 为空或含「年」→ 第 0 遍（年），否则第 1 遍（日）。
fn rule_pass(index: usize) -> usize {
    let key_zhu = gods_table()
        .get(index)
        .and_then(|r| r.get("keyZhu"))
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let has = |z: &str| key_zhu.iter().any(|v| v.as_str() == Some(z));
    if key_zhu.is_empty() || has("年") {
        0
    } else {
        1
    }
}

/// 插入次序（越小越先加入）：
/// 1. 特殊 pass（`缺奇/反吟/伏吟/岁殿/斗杓`，见 `GodsHelper.findGods` 的调用序）；
/// 2. 规则按「年遍 → 日遍」两遍、遍内按 `gods.json` 数组顺序
///    （`GodsHelper.java:175-180`：`for (rule : rules) { findGods(年); findGods(日); }`）。
/// 未在表内的名字回落到一个较大的固定序号。
pub fn insertion_rank(name: &str) -> usize {
    if let Some(pos) = SPECIAL_GODS.iter().position(|g| *g == name) {
        return pos;
    }
    match rule_index(name) {
        Some(index) => 100 + rule_pass(index) * 1000 + index,
        None => usize::MAX / 2,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rule_index_matches_golden_order_constraints() {
        // 金标 b01：day.branch.goodGods = ["词馆","游都","国印"]（词馆/游都同桶，按规则序）
        assert!(rule_index("词馆") < rule_index("游都"));
        // 金标 b01：year.branch.goodGods 中 禄勋/干禄 先于 日德
        assert!(rule_index("禄勋/干禄") < rule_index("日德"));
        // 别名映射：'禄勋' 与 '禄勋/干禄' 同一条规则
        assert_eq!(rule_index("禄勋"), rule_index("禄勋/干禄"));
    }

    #[test]
    fn special_gods_come_first() {
        assert_eq!(insertion_rank("缺奇"), 0);
        assert_eq!(insertion_rank("斗杓"), 4);
        assert!(insertion_rank("斗杓") < insertion_rank("词馆"));
    }
}

/// `taisui.json` 表序（gods1 → gods2 → gods3）：旧 `findTaiSuiGods`/`findGods(gz,keygz,yearZiIdx)`
/// 对某支的加入顺序恒为 `gods1[idx] → gods2[idx] → gods3[idx]`。
const TAISUI_JSON: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../rust/horosa-bazi/resources/bazi/taisui.json"
));

pub fn taisui_rank(name: &str) -> usize {
    static T: OnceLock<Value> = OnceLock::new();
    let table = T.get_or_init(|| serde_json::from_str(TAISUI_JSON).unwrap_or(Value::Null));
    for (i, key) in ["gods1", "gods2", "gods3"].iter().enumerate() {
        if table
            .get(*key)
            .and_then(Value::as_array)
            .map(|a| a.iter().any(|v| v.as_str() == Some(name)))
            .unwrap_or(false)
        {
            return i;
        }
    }
    usize::MAX / 2
}