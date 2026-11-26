//! 十二串宫（辅助菜单）——原版 Java `Gong12Helper` 的 Rust 移植。
//!
//! 原版实现是服务端 Java：`astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/Gong12Helper.java`，
//! 表数据是同目录下的 `gong12.json`（宫位神煞/星曜/卦位）与 `gong12Su.json`（苏国圣串宫星、
//! 星类、干通支）。两张表已随包到 `resources/bazi/`，与原版文件逐字节一致。
//!
//! 逐函数对应关系：
//!   `Gong12Helper.getGong12`      -> [`gong12_query`]
//!   `Gong12Helper.getStars/…`     -> [`gong12_catalog`]
//!   `Gong12Helper.getMing`        -> [`ming_palace`]
//!   `Gong12Helper.getGod`         -> [`god_of_branch`]
//!   `Gong12Helper.getYearCharger` -> `crate::bazi_analysis::star_charger`（既有实现，本模块测试一并核销）
//!
//! 金标由 `scripts/generate-gong12-original-source-oracle.cjs` 用真实 JDK 执行**未改动**的原版
//! Java 代码导出（`test-data/gong12-oracle.json`），本模块测试逐条比对。

use serde_json::{json, Value};
use std::sync::OnceLock;

/// 原版 `StemBranch.Branches`（子起）。
const BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];
/// 原版 `StemBranch.Stems`。
const STEMS: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];

struct Source {
    gong: Value,
    su: Value,
}

fn source() -> Result<&'static Source, String> {
    static SOURCE: OnceLock<Result<Source, String>> = OnceLock::new();
    SOURCE
        .get_or_init(|| {
            Ok(Source {
                gong: serde_json::from_str(include_str!("../resources/bazi/gong12.json"))
                    .map_err(|e| format!("gong12.json 解析失败: {e}"))?,
                su: serde_json::from_str(include_str!("../resources/bazi/gong12Su.json"))
                    .map_err(|e| format!("gong12Su.json 解析失败: {e}"))?,
            })
        })
        .as_ref()
        .map_err(Clone::clone)
}

/// 原版 `gong12.json::gods`（按 寅..丑 排列的十二宫）。
fn gods(source: &Source) -> Result<&Vec<Value>, String> {
    source.gong["gods"]
        .as_array()
        .ok_or_else(|| "gong12.json 缺少 gods 数组".to_string())
}

/// 原版 `gong12.json::stars`（子..亥 顺序）。
fn stars(source: &Source) -> Result<&Vec<Value>, String> {
    source.gong["stars"]
        .as_array()
        .ok_or_else(|| "gong12.json 缺少 stars 数组".to_string())
}

/// 原版 `gong12Su.json::stars`（子..亥 顺序）。
fn stars_su(source: &Source) -> Result<&Vec<Value>, String> {
    source.su["stars"]
        .as_array()
        .ok_or_else(|| "gong12Su.json 缺少 stars 数组".to_string())
}

/// 原版 `StemBranch.BranchIndex`（子=0）。
fn branch_index(branch: &str) -> Option<usize> {
    BRANCHES.iter().position(|b| *b == branch)
}

/// 原版 `StemBranch.deltaBranch`。
fn delta_branch(base: &str, target: &str) -> Option<usize> {
    let n1 = branch_index(base)?;
    let n2 = branch_index(target)?;
    Some(if n2 >= n1 { n2 - n1 } else { 12 - n1 + n2 })
}

/// 原版 `Gong12Helper.zhiIndex`：gong12.json 的宫位序号，寅=1 … 丑=12。
fn palace_index(branch: &str) -> Option<usize> {
    BRANCHES
        .iter()
        .position(|b| *b == branch)
        .map(|idx| (idx + 10) % 12 + 1)
}

/// 原版 `Gong12Helper.ganTongZi`（天干寄支）。
fn gan_tong_zi(source: &Source, gan: &str) -> Result<String, String> {
    source.su["ganTongZi"][gan]
        .as_str()
        .map(str::to_string)
        .ok_or_else(|| format!("gong12Su.json 缺少 {gan} 的干通支"))
}

/// 原版 `Gong12Helper.getGong12`：以干或支为基点，返回十二支与十干两列串宫。
///
/// 与原版一致：入参既非地支也非天干时按原版抛错口径返回错误。
pub fn gong12_query(gz: &str) -> Result<Value, String> {
    let source = source()?;
    let base = if branch_index(gz).is_some() {
        gz.to_string()
    } else if STEMS.contains(&gz) {
        gan_tong_zi(source, gz)?
    } else {
        return Err("干或支错误".into());
    };

    let stars = stars(source)?;
    let stars_su = stars_su(source)?;

    let mut zhi = Vec::with_capacity(12);
    let mut zhi_su = Vec::with_capacity(12);
    for item in BRANCHES.iter() {
        let idx = delta_branch(&base, item).ok_or("地支超出行序")?;
        zhi.push(stars[idx].clone());
        zhi_su.push(stars_su[idx].clone());
    }
    let mut gan = Vec::with_capacity(10);
    let mut gan_su = Vec::with_capacity(10);
    for item in STEMS.iter() {
        let item_zi = gan_tong_zi(source, item)?;
        let idx = delta_branch(&base, &item_zi).ok_or("干通支超出行序")?;
        gan.push(stars[idx].clone());
        gan_su.push(stars_su[idx].clone());
    }

    Ok(json!({
        "basis": base,
        "干": gan,
        "支": zhi,
        "干苏": gan_su,
        "支苏": zhi_su,
    }))
}

/// 原版 `/common/gong12gods`（`Gong12Helper.getStars/getStarSu/getStarType`）。
pub fn gong12_catalog() -> Result<Value, String> {
    let source = source()?;
    Ok(json!({
        "stars": stars(source)?,
        "starSu": stars_su(source)?,
        "starTypeSu": source.su["type"].clone(),
        "gods": gods(source)?,
        "ganTongZi": source.su["ganTongZi"].clone(),
    }))
}

/// 原版 `Gong12Helper.getMing`：以月支、时支定串宫命宫（宫位序号寅起）。
///
/// 原版在八字排盘链路里使用（`bazi_columns.rs` 的 ming12 即此口径）；辅助菜单的
/// 十二串宫说明页也引用同一张 gods 表，故这里保留完整移植以便交叉核销。
#[allow(dead_code)]
pub fn ming_palace(month_branch: &str, time_branch: &str) -> Result<Value, String> {
    let source = source()?;
    let midx = palace_index(month_branch).ok_or("命宫月支非法")? as i64;
    let tidx = palace_index(time_branch).ok_or("命宫时支非法")? as i64;
    let n = midx + tidx;
    let mut idx = (24 - n) % 12;
    if idx == 0 {
        idx = 12;
    }
    gods(source)?
        .get((idx - 1) as usize)
        .cloned()
        .ok_or_else(|| "命宫宫位越界".to_string())
}

/// 原版 `Gong12Helper.getGod(branch)`：地支 → 神煞详情 `{name,event,mind}`
/// （数据源：Java 导出金标 `resources/bazi/gong12Gods.json`，与 test-data/gong12-oracle.json 同源）。
pub fn god_entry(branch: &str) -> Result<Value, String> {
    static GODS: OnceLock<Result<Value, String>> = OnceLock::new();
    let doc = GODS
        .get_or_init(|| {
            serde_json::from_str(include_str!("../resources/bazi/gong12Gods.json"))
                .map_err(|e| format!("gong12Gods.json 解析失败: {e}"))
        })
        .as_ref()
        .map_err(|e| e.clone())?;
    let idx = doc["god"][branch]
        .as_u64()
        .ok_or_else(|| format!("神煞索引缺失 {branch}"))? as usize;
    doc["gods"]
        .get(idx)
        .cloned()
        .ok_or_else(|| "神煞条目越界".to_string())
}

/// 原版 `Gong12Helper.getGod(stem)`：天干经 `ganTongZi` 寄支后取神煞详情。
pub fn god_of_stem(stem: &str) -> Result<Value, String> {
    let source = source()?;
    let branch = gan_tong_zi(source, stem)?;
    god_entry(&branch)
}

/// 天干 → 寄支（原版 `Gong12Helper.ganTongZi` 的公开入口）。
pub fn stem_branch(stem: &str) -> Result<String, String> {
    let source = source()?;
    gan_tong_zi(source, stem)
}

/// 基准相对取神煞：`starSu[delta_branch(base, target)]`（参考 direction.gong12God 的算法）。
pub fn god_relative(base: &str, target: &str) -> Result<Value, String> {
    static SU: OnceLock<Result<Value, String>> = OnceLock::new();
    let doc = SU
        .get_or_init(|| {
            serde_json::from_str(include_str!("../resources/bazi/gong12Gods.json"))
                .map_err(|e| format!("gong12Gods.json 解析失败: {e}"))
        })
        .as_ref()
        .map_err(|e| e.clone())?;
    let idx = delta_branch(base, target).ok_or_else(|| format!("相对支非法 {base}->{target}"))?;
    doc["gods"]
        .get(idx)
        .cloned()
        .ok_or_else(|| "神煞条目越界".to_string())
}

/// 原版 `Gong12Helper.getGod`：地支直取本宫神煞/星曜/卦位。
#[allow(dead_code)]
pub fn god_of_branch(branch: &str) -> Result<Value, String> {
    let source = source()?;
    let idx = palace_index(branch).ok_or("地支非法")?;
    gods(source)?
        .get(idx - 1)
        .cloned()
        .ok_or_else(|| "宫位越界".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn oracle() -> &'static Value {
        static ORACLE: OnceLock<Value> = OnceLock::new();
        ORACLE.get_or_init(|| {
            serde_json::from_str(include_str!("../test-data/gong12-oracle.json"))
                .expect("gong12 原版金标应可解析")
        })
    }

    fn index_in(list: &[Value], item: &Value) -> usize {
        list.iter()
            .position(|v| v == item)
            .unwrap_or_else(|| panic!("金标出现表中不存在的条目: {item}"))
    }

    /// 两张原版表（宫位神煞、串宫星、星类、干通支）必须与金标逐字段一致。
    #[test]
    fn gong12_tables_match_original_java_tables() {
        let expect = &oracle()["tables"];
        let catalog = gong12_catalog().unwrap();
        assert_eq!(&catalog["stars"], &expect["stars"], "金镖门串宫星表不一致");
        assert_eq!(&catalog["starSu"], &expect["starSu"], "苏国圣串宫星表不一致");
        assert_eq!(
            &catalog["starTypeSu"], &expect["starType"],
            "串宫星类表不一致"
        );
        assert_eq!(&catalog["gods"], &expect["gods"], "宫位神煞表不一致");
        assert_eq!(
            &catalog["ganTongZi"], &expect["ganTongZi"],
            "干通支表不一致"
        );
    }

    /// 22 个合法入参（12 支 + 10 干）的四列串宫，必须与金标索引逐个吻合。
    #[test]
    fn gong12_query_matches_original_java_for_all_22_inputs() {
        let expect = &oracle()["query"];
        let catalog = gong12_catalog().unwrap();
        let stars = catalog["stars"].as_array().unwrap();
        let stars_su = catalog["starSu"].as_array().unwrap();

        let mut checked = 0;
        for (gz, want) in expect.as_object().unwrap() {
            let got = gong12_query(gz).unwrap_or_else(|e| panic!("{gz}: {e}"));
            for (key, table) in [("干", stars), ("支", stars), ("干苏", stars_su), ("支苏", stars_su)] {
                let got_idx: Vec<usize> = got[key]
                    .as_array()
                    .unwrap()
                    .iter()
                    .map(|v| index_in(table, v))
                    .collect();
                let want_idx: Vec<usize> = want[key]
                    .as_array()
                    .unwrap()
                    .iter()
                    .map(|v| v.as_u64().unwrap() as usize)
                    .collect();
                assert_eq!(got_idx, want_idx, "{gz} 的「{key}」列与原版不符");
                checked += 1;
            }
        }
        assert_eq!(checked, 22 * 4, "应覆盖 22 个入参的四列");
    }

    /// 入参既非天干也非地支时，按原版口径拒绝（原版抛 "干或支错误"）。
    #[test]
    fn gong12_query_rejects_invalid_input_like_original() {
        for bad in ["", "甲子", "寅卯", "a", "12"] {
            let err = gong12_query(bad).unwrap_err();
            assert!(err.contains("干或支错误"), "{bad} 应被拒绝，实际 {err}");
        }
    }

    /// 命宫（144 组月支×时支）必须与金标一致。
    #[test]
    fn gong12_ming_palace_matches_original_java() {
        let expect = &oracle()["ming"];
        let catalog = gong12_catalog().unwrap();
        let gods = catalog["gods"].as_array().unwrap();
        for (key, want) in expect.as_object().unwrap() {
            let (month, time) = key.split_at(key.char_indices().nth(1).unwrap().0);
            let got = ming_palace(month, time).unwrap();
            assert_eq!(
                index_in(gods, &got),
                want.as_u64().unwrap() as usize,
                "命宫 {key} 与原版不符"
            );
        }
    }

    /// 串宫星（贵人星起法）与地支直取，必须与金标一致；串宫星同时核销既有
    /// `bazi_analysis::star_charger` 的原版口径。
    #[test]
    fn gong12_star_charger_and_god_match_original_java() {
        let expect = &oracle()["yearCharger"];
        let catalog = gong12_catalog().unwrap();
        let stars = catalog["stars"].as_array().unwrap();
        for (key, want) in expect.as_object().unwrap() {
            let (year, ming) = key.split_at(key.char_indices().nth(1).unwrap().0);
            let got = crate::bazi_analysis::star_charger(year, ming).unwrap();
            assert_eq!(
                index_in(stars, &got),
                want.as_u64().unwrap() as usize,
                "串宫星 {key} 与原版不符"
            );
        }

        let expect = &oracle()["god"];
        let gods = catalog["gods"].as_array().unwrap();
        for (zhi, want) in expect.as_object().unwrap() {
            let got = god_of_branch(zhi).unwrap();
            assert_eq!(
                index_in(gods, &got),
                want.as_u64().unwrap() as usize,
                "本宫神煞 {zhi} 与原版不符"
            );
        }

        let expect = &oracle()["ganTongZi"];
        for (gan, want) in expect.as_object().unwrap() {
            assert_eq!(
                gan_tong_zi(source().unwrap(), gan).unwrap(),
                want.as_str().unwrap(),
                "{gan} 的干通支与原版不符"
            );
        }
    }
}
