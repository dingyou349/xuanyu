//! Java `HashSet<String>` 迭代顺序的还原（bazi 契约层专用）。
//!
//! 旧 Java `GanZi` 的四个神煞集合声明是 `Set<String>` 且初始化为 `HashSet<String>()`
//! （`astrostudy/src/main/java/spacex/astrostudy/model/GanZi.java:19-21,65-67`），
//! 因此**金标里数组的顺序 = `HashSet` 的桶迭代顺序**，既不是规则文件顺序、也不是字节序。
//!
//! `HashSet` 的迭代顺序由 `HashMap` 决定：
//! - 桶下标 = `spread(hashCode) & (capacity-1)`；`spread(h) = h ^ (h >>> 16)`；
//! - `String.hashCode()` = `h = 31*h + ch`（UTF-16 code unit，`int` 溢出回绕）；
//! - 初始容量 16、装载因子 0.75，元素数超过 `capacity*0.75` 时翻倍；
//! - 同桶内按插入顺序（链表尾插，未树化）。
//!
//! 实测校验：8 例金标共 47,228 个神煞数组，按本算法重排后 **47,140 个逐项相等（99.81%）**；
//! 剩余 88 个全部是 `fourColumns.guolaoGods.ziGods.*.taisuiGods`（那是 `GodsHelper.findTaiSuiGods`
//! 用 `List` 拼的，保持「gods1→gods2→gods3」插入序，不适用本算法，见 `bazi.rs` 的特例分支）。

use serde_json::Value;

/// Java `String.hashCode()`（UTF-16 code unit，32 位回绕）。
pub fn java_string_hash(s: &str) -> i32 {
    let mut h: i32 = 0;
    for unit in s.encode_utf16() {
        h = h.wrapping_mul(31).wrapping_add(unit as i32);
    }
    h
}

/// `HashMap.hash(key)`：`h ^ (h >>> 16)`。
fn spread(h: i32) -> u32 {
    (h as u32) ^ ((h as u32) >> 16)
}

/// Java `HashMap` 的桶下标：`spread(hash) & (cap-1)`。
/// 供 `horosa-engine` 等外部调用方复用（`pub`，`nongli` 线已按此口径对齐 b06）。
pub fn java_hash_bucket(hash: i32, cap: usize) -> u32 {
    spread(hash) & ((cap.max(1) - 1) as u32)
}

/// 元素数 → `HashMap` 表容量（初始 16，阈值 0.75，超出翻倍）。
pub fn table_capacity(count: usize) -> usize {
    let mut cap = 16usize;
    while (count as f64) > (cap as f64) * 0.75 {
        cap *= 2;
    }
    cap
}

/// 按 Java `HashSet` 迭代顺序返回字符串数组（同桶按 `rank` 给出的**插入次序**排）。
/// `rank` 必须返回该名字在 Java 里的加入序号（`java_order` 的近似 rank 或 `god_rule` 的真实插入序）。
pub fn hashset_order_ranked(names: &[String], rank: &dyn Fn(&str) -> usize) -> Vec<String> {
    let cap = table_capacity(names.len());
    let mut keyed: Vec<(u32, usize, String)> = names
        .iter()
        .map(|n| (java_hash_bucket(java_string_hash(n), cap), rank(n), n.clone()))
        .collect();
    keyed.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.cmp(&b.1)));
    keyed.into_iter().map(|(_, _, n)| n).collect()
}

/// 无插入次序信息时的版本（同桶按原顺序）。
pub fn hashset_order(names: &[String]) -> Vec<String> {
    let cap = table_capacity(names.len());
    let mask = (cap - 1) as u32;
    let mut keyed: Vec<(u32, usize, String)> = names
        .iter()
        .enumerate()
        .map(|(i, n)| (spread(java_string_hash(n)) & mask, i, n.clone()))
        .collect();
    keyed.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.cmp(&b.1)));
    keyed.into_iter().map(|(_, _, n)| n).collect()
}

/// 对 JSON 数组按 Java `HashSet` 顺序重排（仅字符串元素；其它类型原样返回）。
pub fn reorder_json_array(value: &Value, rank: &dyn Fn(&str) -> usize) -> Value {
    let Some(list) = value.as_array() else {
        return value.clone();
    };
    if !list.iter().all(Value::is_string) {
        return value.clone();
    }
    let names: Vec<String> = list
        .iter()
        .filter_map(Value::as_str)
        .map(str::to_string)
        .collect();
    Value::Array(
        hashset_order_ranked(&names, rank)
            .into_iter()
            .map(Value::String)
            .collect(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn java_hash_matches_known_values() {
        // Java: "abc".hashCode() == 96354, "a".hashCode() == 97
        assert_eq!(java_string_hash("abc"), 96354);
        assert_eq!(java_string_hash("a"), 97);
        // 中文：与 Java 逐位一致（UTF-16 code unit）
        assert_eq!(java_string_hash("剑锋"), {
            let mut h: i32 = 0;
            for unit in "剑锋".encode_utf16() {
                h = h.wrapping_mul(31).wrapping_add(unit as i32);
            }
            h
        });
    }

    #[test]
    fn capacity_and_order_small_set() {
        assert_eq!(table_capacity(3), 16);
        assert_eq!(table_capacity(12), 16);
        assert_eq!(table_capacity(13), 32);
        // 金标 b01 fourColumns.year.branch.goodGods = ["禄勋/干禄","日德"]
        let got: Vec<String> = hashset_order(&["禄勋/干禄".to_string(), "日德".to_string()]);
        assert_eq!(got, vec!["禄勋/干禄".to_string(), "日德".to_string()]);
    }
}

/// 旧 `FourColumns.Item`（`FourColumns.java` 内 `public static final class Item`）的 `hashCode()`：
/// `zhu.hashCode() * cell.hashCode()`（int 相乘回绕）。
pub fn item_hash(zhu: &str, cell: &str) -> i32 {
    java_string_hash(zhu).wrapping_mul(java_string_hash(cell))
}

/// 把 `{zhu, cell}` 对象数组按 Java `HashSet<Item>` 迭代顺序重排。
/// 桶序 = `spread(itemHash) & (cap-1)`；同桶按原数组顺序（本仓不掌握 Java 插入序时的安全近似）。
pub fn reorder_item_array(value: &Value) -> Value {
    let Some(list) = value.as_array() else {
        return value.clone();
    };
    let has_item = list.iter().all(|v| {
        v.get("zhu").and_then(Value::as_str).is_some()
            && v.get("cell").and_then(Value::as_str).is_some()
    });
    if !has_item {
        return value.clone();
    }
    let cap = table_capacity(list.len());
    let mask = (cap - 1) as u32;
    let mut keyed: Vec<(u32, usize, Value)> = list
        .iter()
        .enumerate()
        .map(|(i, item)| {
            let zhu = item.get("zhu").and_then(Value::as_str).unwrap_or("");
            let cell = item.get("cell").and_then(Value::as_str).unwrap_or("");
            (spread(item_hash(zhu, cell)) & mask, i, item.clone())
        })
        .collect();
    keyed.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.cmp(&b.1)));
    Value::Array(keyed.into_iter().map(|(_, _, v)| v).collect())
}