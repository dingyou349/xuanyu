//! 旧 `Gong12Helper`（十二宫神煞）的 Rust 还原 —— 供 `bazi` 契约的 `direction.gong12God` /
//! `gong12GodDirect` 与 `smallDirection` 使用。
//!
//! 逐行对照：`astrostudy/src/main/java/spacex/astrostudy/helper/Gong12Helper.java:25-118`。
//! 数据表：旧核心以 classpath 加载 `spacex/astrostudy/helper/gong12Su.json`（`ganTongZi` + `stars`），
//! 本 crate 直接复用本仓引擎同一份资源文件（`rust/horosa-bazi/resources/bazi/gong12Su.json`，
//! 由 `bazi_analysis` 的同名资源使用，口径单源）。

use serde_json::{json, Value};
use std::sync::OnceLock;

// 数据源与全仓引擎同一份文件（`horosa_bazi::bazi_analysis` 也用它）；路径按 CARGO_MANIFEST_DIR
// 解析（= `rust/astrostudycn`，`/../..` = 仓库根），避免相对本文件的层级写错。
const GONG12_SU: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../rust/horosa-bazi/resources/bazi/gong12Su.json"
));
const BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];

fn su() -> &'static Value {
    static G: OnceLock<Value> = OnceLock::new();
    G.get_or_init(|| serde_json::from_str(GONG12_SU).expect("gong12Su.json"))
}

/// 地支 0 基索引（子=0，与 `StemBranch.Branches` 顺序一致）。
pub fn branch_index(zhi: &str) -> Option<usize> {
    BRANCHES.iter().position(|b| *b == zhi)
}

/// 旧 `StemBranch.deltaBranch`：`n2>=n1 ? n2-n1 : 12-n1+n2`。
pub fn delta_branch(zi1: &str, zi2: &str) -> Option<usize> {
    let n1 = branch_index(zi1)?;
    let n2 = branch_index(zi2)?;
    Some(if n2 >= n1 { n2 - n1 } else { 12 - n1 + n2 })
}

/// `gong12Su.json` 的 `ganTongZi`：天干 → 寄宫地支。
fn gan_tong_zi(gan: &str) -> Option<&'static str> {
    su().get("ganTongZi")?.get(gan)?.as_str()
}

/// `starSu[idx]`（0 基）。
fn star_su(idx: usize) -> Value {
    su()
        .get("stars")
        .and_then(Value::as_array)
        .and_then(|a| a.get(idx % 12))
        .cloned()
        .unwrap_or(Value::Null)
}

/// 旧 `Gong12Helper.getLiuNianGong12(yearZi, gan, zi)` → `{干: starSu[…], 支: starSu[…]}`
/// （`Gong12Helper.java:106-118`）。
pub fn liunian_one(year_zi: &str, gan: &str, zi: &str) -> Value {
    let gan_idx = gan_tong_zi(gan)
        .and_then(|tong| delta_branch(year_zi, tong))
        .unwrap_or(0);
    let zi_idx = delta_branch(year_zi, zi).unwrap_or(0);
    json!({ "干": star_su(gan_idx), "支": star_su(zi_idx) })
}

fn cell(column: &Value, key: &str) -> String {
    column
        .get(key)
        .and_then(|v| v.get("cell"))
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string()
}

/// 旧 `Gong12Helper.getLiuNianGong12(yearZi, dayun, FourColumns)`（`Gong12Helper.java:83-104`）：
/// 年/月/日/时/胎/命/身/运 八宫各算一次；`运` 用大运干支（`dayun` 形如 "乙亥"）。
pub fn liunian_columns(year_zi: &str, dayun: &str, four: &Value) -> Value {
    let names = ["year", "month", "day", "time", "tai", "ming", "shen"];
    let zh: [&str; 7] = ["年", "月", "日", "时", "胎", "命", "身"];
    let mut out = serde_json::Map::new();
    for (i, key) in names.iter().enumerate() {
        let column = four.get(key).cloned().unwrap_or(Value::Null);
        out.insert(
            zh[i].to_string(),
            liunian_one(year_zi, &cell(&column, "stem"), &cell(&column, "branch")),
        );
    }
    let gan: String = dayun.chars().take(1).collect();
    let zi: String = dayun.chars().skip(1).take(1).collect();
    out.insert("运".to_string(), liunian_one(year_zi, &gan, &zi));
    Value::Object(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn delta_branch_matches_java() {
        assert_eq!(delta_branch("子", "子"), Some(0));
        assert_eq!(delta_branch("酉", "巳"), Some(8));
        assert_eq!(delta_branch("亥", "子"), Some(1));
        assert_eq!(delta_branch("子", "亥"), Some(11));
    }

    #[test]
    fn liunian_one_shape_and_values() {
        // 金标 b01 direction[0].gong12GodDirect["运"]：dayun=乙亥，yearZi=亥（mainDirect.branch）
        let got = liunian_one("亥", "乙", "亥");
        assert_eq!(got["干"]["name"], json!("官符土"));
        assert_eq!(got["支"]["name"], json!("太岁土"));
    }
}
