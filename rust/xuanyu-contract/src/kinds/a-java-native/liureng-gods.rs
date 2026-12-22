//! `liureng-gods` 契约：旧 Java `/liureng/gods`（`LiuRengController.gods()` →
//! `new LiuReng(...)` → `bz.calculate(PhaseType.ShuiTu)` → `{"liureng": <LiuReng 序列化>}`）。
//!
//! 逐行对照的真源（仓内 Java 源码，`.data/pc-core-build-spike/source/`）：
//! - `astrostudycn/.../controller/LiuRengController.java:29-65`（入参默认值）
//! - `astrostudycn/.../model/LiuReng.java:56-99`（`calculate`/`fillXun`/`fillGods`）
//! - `astrostudy/.../model/BaZi.java:358-391`（`calculateFourColumn`：与 `bazi` 契约共用）
//! - `astrostudy/.../helper/GodsHelper.java:214-250`（`findTaiSuiGods` / `findGods(key,names)`）
//! - `astrostudy/.../constants/StemBranch.java`（`JiaZi`/`JiaZiIndex`/`StemIndex`/`XunEmptyStr`）
//!
//! 复用策略（口径单源，不重复实现）：
//! 1. `LiuReng extends BaZi`，`super.calculateFourColumn(ShuiTu)` 之后的 11 个继承顶层字段
//!    与 `fourColumns` 的骨架（干支/纳音/旺衰/十二宫/果老神煞/合冲刑破…）**与 `bazi` 契约逐字段相同**
//!    （12 例金标实测：只差下面两处结构性差异），因此复用 `astrostudycn` 的
//!    四柱投影再按 Java 语义裁剪，而不是重写一遍历法/四柱；
//! 2. 两处结构性差异（Java 真值，非容差）：
//!    - `LiuReng.calculate` **不调用** `BaZi.calculate` 的 `setupGua()` 与
//!      `GodsHelper.findGods(fourColumns, godKeyPos)` → 七柱的 `gua64/huGuaUp/huGuaDown/huGua/
//!      tongGua`、`stem.gua`/`branch.gua` 恒为 `null`，柱级与 cell 级的
//!      `goodGods/badGods/neutralGods/taisuiGods` 恒为 `[]`；
//!    - `ganziPhase = WuXingPhaseHelper.getPhase(ShuiTu, stem, branch)`（`GanZi.java:62` 用
//!      `LiuReng` 传入的 `PhaseType.ShuiTu`），故按 `wuxingphase.json` 的 **suitutong.ganzi**
//!      重算（`bazi` 契约是 `HuoTu` 口径）。
//! 3. 本模块新增移植：`fillXun()`（旬丁/遁丁/旬空/旬首/旬尾）与 `fillGods()` 的五个神煞分区
//!    （`gods`/`godsZi`/`godsGan`/`godsMonth`/`godsYear`），以及在月将和昼夜
//!    同时给出时计算 `LiuRengHelper.calcKeCuang` 的天地盘、天将和四课。
//!
//! 数据表全部 `include_str!` 自本仓同一份资源（与 `bazi` 契约同一文件，机械提取、无手抄）。

use crate::{calculate_engine_error as engine_err, engine_params, ContractError, Validated};
use astrostudycn::java_hashset::hashset_order;
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::sync::OnceLock;

const GODS_JSON: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../rust/xuanyu-bazi/resources/bazi/gods.json"
));
const TAISUI_JSON: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../rust/xuanyu-bazi/resources/bazi/taisui.json"
));
const PHASE_JSON: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../rust/xuanyu-bazi/resources/bazi/wuxingphase.json"
));
const LIURENG_JSON: &str = include_str!("../../data/liureng.json");

use xuanyu_core::shared_primitives::{BRANCHES, STEMS};
/// 七柱（旧 `FourColumns.fourZhuMap` 的键序）。
const COLUMN_FIELDS: [&str; 7] = ["year", "month", "day", "time", "tai", "ming", "shen"];
/// `StemBranch.XunEmptyStr`（旬序 0..5 → 空亡两支连写）。
const XUN_EMPTY_STR: [&str; 6] = ["戌亥", "申酉", "午未", "辰巳", "寅卯", "子丑"];
const TIAN_JIANG: [&str; 12] = [
    "贵人", "螣蛇", "朱雀", "六合", "勾陈", "青龙", "天空", "白虎", "太常", "玄武", "太阴", "天后",
];

// ---------------------------------------------------------------- 神煞规则表

struct GodTable {
    /// `gods.json` 原始条目（保序）。
    list: Vec<Value>,
    /// 旧 `GodsHelper.rulesMap`：全名 **与** `name.split('/')` 的每个短名都指向同一条规则
    /// （`GodsHelper.java:51-56`，后写覆盖先写）。
    by_name: HashMap<String, usize>,
}

fn god_table() -> &'static GodTable {
    static TABLE: OnceLock<GodTable> = OnceLock::new();
    TABLE.get_or_init(|| {
        let list: Vec<Value> = serde_json::from_str::<Value>(GODS_JSON)
            .expect("gods.json")
            .as_array()
            .cloned()
            .unwrap_or_default();
        let mut by_name = HashMap::new();
        for (index, item) in list.iter().enumerate() {
            let Some(name) = item.get("name").and_then(Value::as_str) else {
                continue;
            };
            let mut names: Vec<String> = vec![name.to_string()];
            names.extend(name.split('/').map(str::to_string));
            for key in names {
                if !key.is_empty() {
                    by_name.insert(key, index);
                }
            }
        }
        GodTable { list, by_name }
    })
}

/// 旧 `GodsHelper.findGods(String key, String[] names)`（`GodsHelper.java:241-250`）：
/// 逐名取 `rule.rule.get(key)`；命中则为 `HashSet<String>` 的桶迭代序数组，未命中为 `null`。
fn find_gods(key: &str, names: &[&str]) -> Value {
    let table = god_table();
    let mut out = Map::new();
    for name in names {
        let value = match table.by_name.get(*name) {
            Some(&index) => match table.list[index].get("rule").and_then(|r| r.get(key)) {
                Some(Value::Array(cells)) => {
                    let cells: Vec<String> = cells
                        .iter()
                        .filter_map(Value::as_str)
                        .map(str::to_string)
                        .collect();
                    json!(hashset_order(&cells))
                }
                _ => Value::Null,
            },
            None => Value::Null,
        };
        out.insert((*name).to_string(), value);
    }
    Value::Object(out)
}

fn branch_index(zi: &str) -> Option<usize> {
    BRANCHES.iter().position(|b| *b == zi)
}

fn taisui_table() -> &'static Value {
    static TABLE: OnceLock<Value> = OnceLock::new();
    TABLE.get_or_init(|| serde_json::from_str(TAISUI_JSON).expect("taisui.json"))
}

fn taisui_names(key: &str) -> Vec<String> {
    taisui_table()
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

/// 旧 `GodsHelper.findTaiSuiGods(String yearzi)`（`GodsHelper.java:214-239`）：
/// 返回 `{taisui1:{神:支}, taisui2:{…}, taisui3:{…}}`（值为**单支**，不是数组）。
fn find_taisui_gods(year_zi: &str) -> Value {
    let year_idx = branch_index(year_zi).unwrap_or(0);
    let mut maps: Vec<Map<String, Value>> = (0..3).map(|_| Map::new()).collect();
    for (slot, key) in ["gods1", "gods2", "gods3"].iter().enumerate() {
        let names = taisui_names(key);
        for (i, zi) in BRANCHES.iter().enumerate() {
            let idx = (i + 12 - year_idx) % 12;
            let Some(name) = names.get(idx) else {
                continue;
            };
            if name.is_empty() {
                continue;
            }
            maps[slot].insert(name.clone(), json!(zi));
        }
    }
    json!({
        "taisui1": Value::Object(maps.remove(0)),
        "taisui2": Value::Object(maps.remove(0)),
        "taisui3": Value::Object(maps.remove(0)),
    })
}

// ---------------------------------------------------------------- 旬日（fillXun）

fn jiazi() -> &'static Vec<String> {
    static LIST: OnceLock<Vec<String>> = OnceLock::new();
    LIST.get_or_init(|| {
        (0..60)
            .map(|i| format!("{}{}", STEMS[i % 10], BRANCHES[i % 12]))
            .collect()
    })
}

fn jiazi_index(ganzi: &str) -> Option<usize> {
    jiazi().iter().position(|gz| gz == ganzi)
}

fn stem_index(stem: &str) -> Option<usize> {
    STEMS.iter().position(|s| *s == stem)
}

/// 参考 `LiuRengHelper.calcKeCuang`（v3.17.0 `zi.equals(guizi)` 口径），以时支、月将和昼夜贵人布天地盘与天将，再排四课。
fn calc_ke_cuang(
    yue: &str,
    day_stem: &str,
    day_branch: &str,
    time_branch: &str,
    is_diurnal: bool,
) -> Result<Value, ContractError> {
    static TABLE: OnceLock<Value> = OnceLock::new();
    let table = TABLE.get_or_init(|| serde_json::from_str(LIURENG_JSON).expect("liureng.json"));
    let yue_index = branch_index(yue).ok_or_else(|| {
        ContractError::Engine(format!("liureng-gods: invalid yue {yue}"))
    })?;
    let time_index = branch_index(time_branch).ok_or_else(|| {
        ContractError::Engine(format!("liureng-gods: invalid time branch {time_branch}"))
    })?;
    let gan_ji_zi = table
        .get("GanJiZi")
        .and_then(|m| m.get(day_stem))
        .and_then(Value::as_str)
        .ok_or_else(|| ContractError::Engine(format!("liureng-gods: invalid day stem {day_stem}")))?;
    let gan_index = branch_index(gan_ji_zi)
        .ok_or_else(|| ContractError::Engine("liureng-gods: invalid GanJiZi table".into()))?;
    let day_index = branch_index(day_branch).ok_or_else(|| {
        ContractError::Engine(format!("liureng-gods: invalid day branch {day_branch}"))
    })?;

    let indices: Vec<usize> = (0..12)
        .map(|index| (index + yue_index + 12 - time_index) % 12)
        .collect();
    let up_zi: Vec<&str> = indices.iter().map(|&index| BRANCHES[index]).collect();

    // v3.17.0 LiuRengHelper.genHouseTianJiang: use value equality `zi.equals(guizi)`
    // instead of Java reference `==`, then lay TianJiang clockwise/counter-clockwise
    // based on whether the house branch falls in SummerZiList (巳午未申酉戌).
    let gui_key = if is_diurnal { "DayGui" } else { "NightGui" };
    let guizi = table
        .get(gui_key)
        .and_then(|m| m.get(day_stem))
        .and_then(Value::as_str)
        .unwrap_or("");
    let house_idx = indices
        .iter()
        .position(|&idx| BRANCHES[idx] == guizi)
        .unwrap_or(0);
    let house_zi = BRANCHES[house_idx];
    let is_summer = table
        .get("SummerZiList")
        .and_then(Value::as_array)
        .map(|arr| arr.iter().any(|v| v.as_str() == Some(house_zi)))
        .unwrap_or(false);
    let mut house_tian_jiang = [""; 12];
    if is_summer {
        for i in 0..12 {
            let idx = (house_idx + 12 - i) % 12;
            house_tian_jiang[i] = TIAN_JIANG[idx];
        }
    } else {
        for i in 0..12 {
            let idx = (i + 12 - house_idx) % 12;
            house_tian_jiang[i] = TIAN_JIANG[idx];
        }
    }

    let first_upper = indices[gan_index];
    let third_upper = indices[day_index];
    let ke = [
        [house_tian_jiang[gan_index], up_zi[gan_index], day_stem],
        [house_tian_jiang[first_upper], up_zi[first_upper], up_zi[gan_index]],
        [house_tian_jiang[day_index], up_zi[day_index], day_branch],
        [house_tian_jiang[third_upper], up_zi[third_upper], up_zi[day_index]],
    ];
    Ok(json!({
        "downZi": BRANCHES,
        "upZi": up_zi,
        "yueIndexs": indices,
        "houseTianJiang": house_tian_jiang,
        "ke": ke,
    }))
}

/// 旧 `LiuReng.fillXun()`（`LiuReng.java:79-99`）。
fn fill_xun(day_ganzi: &str) -> Result<Value, ContractError> {
    let ganzi = jiazi();
    let stem = day_ganzi.chars().next().map(|c| c.to_string()).unwrap_or_default();
    let gan_idx = stem_index(&stem)
        .ok_or_else(|| ContractError::Engine(format!("liureng-gods: bad day stem {day_ganzi}")))?;
    // 旧 `StemBranch.STEM_DING` 的干序（甲=0）。
    let ding_idx = stem_index("丁").unwrap_or(3);
    let delta = ding_idx as i32 - gan_idx as i32;
    let idx = jiazi_index(day_ganzi)
        .ok_or_else(|| ContractError::Engine(format!("liureng-gods: bad day ganzi {day_ganzi}")))?;
    let xun_idx = idx / 10;
    let ding_idx = idx as i32 + delta;
    if !(0..60).contains(&ding_idx) {
        return Err(ContractError::Engine(format!(
            "liureng-gods: 旬丁 索引越界 {day_ganzi} -> {ding_idx}"
        )));
    }
    let ding_gz = ganzi[ding_idx as usize].clone();
    let mut xun = Map::new();
    xun.insert("旬丁".into(), json!(ding_gz));
    // `dinggz.substring(1)` —— 去掉干，只留支。
    xun.insert("遁丁".into(), json!(ding_gz.chars().skip(1).collect::<String>()));
    xun.insert(
        "旬空".into(),
        json!(XUN_EMPTY_STR.get(xun_idx).copied().unwrap_or("")),
    );
    xun.insert("旬首".into(), json!(ganzi[xun_idx * 10]));
    xun.insert("旬尾".into(), json!(ganzi[xun_idx * 10 + 9]));
    Ok(Value::Object(xun))
}

// ---------------------------------------------------------------- fourColumns 裁剪

/// 旧 `WuXingPhaseHelper.getPhase(PhaseType.ShuiTu, gan, zi)`：`suitutong.ganzi["{gan}_{zi}"]`。
fn shuitu_phase(stem: &str, branch: &str) -> Option<String> {
    static TABLE: OnceLock<Value> = OnceLock::new();
    let table = TABLE.get_or_init(|| serde_json::from_str(PHASE_JSON).expect("wuxingphase.json"));
    let key = format!("{stem}_{branch}");
    table
        .pointer("/suitutong/ganzi")
        .and_then(|m| m.get(&key))
        .and_then(Value::as_str)
        .map(str::to_string)
}

/// `GanZiCell` 层：`setupGua` 未执行 + 神煞集合保持空。
fn clear_cell(cell: &mut Map<String, Value>) {
    cell.insert("gua".into(), Value::Null);
    for key in ["goodGods", "badGods", "neutralGods", "taisuiGods"] {
        cell.insert(key.into(), json!([]));
    }
}

/// `bazi` 的 `fourColumns` → `LiuReng.calculateFourColumn(ShuiTu)` 的 `fourColumns`。
fn liureng_four_columns(bazi_four: &Value) -> Value {
    let mut four = bazi_four.clone();
    let Some(obj) = four.as_object_mut() else {
        return four;
    };
    for field in COLUMN_FIELDS {
        let Some(column) = obj.get_mut(field).and_then(Value::as_object_mut) else {
            continue;
        };
        for key in ["goodGods", "badGods", "neutralGods"] {
            column.insert(key.into(), json!([]));
        }
        for key in ["gua64", "huGuaUp", "huGuaDown", "huGua", "tongGua"] {
            column.insert(key.into(), Value::Null);
        }
        let text = |column: &Map<String, Value>, path: [&str; 2]| -> String {
            column
                .get(path[0])
                .and_then(|v| v.get(path[1]))
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string()
        };
        let stem = text(column, ["stem", "cell"]);
        let branch = text(column, ["branch", "cell"]);
        if let Some(phase) = shuitu_phase(&stem, &branch) {
            column.insert("ganziPhase".into(), json!(phase));
        }
        for key in ["stem", "branch"] {
            if let Some(cell) = column.get_mut(key).and_then(Value::as_object_mut) {
                clear_cell(cell);
            }
        }
        if let Some(cells) = column.get_mut("stemInBranch").and_then(Value::as_array_mut) {
            for cell in cells.iter_mut() {
                if let Some(cell) = cell.as_object_mut() {
                    clear_cell(cell);
                }
            }
        }
    }
    four
}

// ---------------------------------------------------------------- 契约入口

/// 旧 `LiuRengController.gods()` 的 `result.liureng`。
pub fn legacy(v: &Validated) -> Result<Value, ContractError> {
    let params = engine_params(v);
    // 共享段（`BaZi.calculateFourColumn` 的产物）：与 `bazi` 契约同一份实现。
    // LiuReng uses the BaZi base fields but never calculates BaZiDirect's
    // small-direction array. That separate operation validates the time stem
    // and can reject a valid late-Zi switch combination accepted by LiuReng.
    let bazi = astrostudycn::bazi::liureng_projection(&astrostudycn::to_legacy_args(&params))
        .map_err(engine_err)?;
    let base = bazi.get("bazi").cloned().unwrap_or(Value::Null);
    if !base.is_object() {
        return Err(ContractError::Engine(
            "liureng-gods: bazi 基线未返回对象".into(),
        ));
    }
    let four = base.get("fourColumns").cloned().unwrap_or(Value::Null);
    let cell = |field: &str, part: &str| -> String {
        four.get(field)
            .and_then(|c| c.get(part))
            .and_then(|p| p.get("cell"))
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string()
    };
    let day_ganzi = four
        .get("day")
        .and_then(|c| c.get("ganzi"))
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    if day_ganzi.is_empty() {
        return Err(ContractError::Engine("liureng-gods: 日柱缺失".into()));
    }
    let day_stem = cell("day", "stem");
    let day_branch = cell("day", "branch");
    let time_branch = cell("time", "branch");
    let month_branch = cell("month", "branch");
    let year_branch = cell("year", "branch");

    let mut out = Map::new();
    for key in [
        "timeOffset",
        "timeOffsetJDN",
        "nongliMonth",
        "timezi",
        "ad",
        "adjustJieqi",
        "nongli",
        "season",
    ] {
        out.insert(key.to_string(), base.get(key).cloned().unwrap_or(Value::Null));
    }
    out.insert("fourColumns".into(), liureng_four_columns(&four));
    for key in ["tiaohou", "gong12God"] {
        out.insert(key.to_string(), base.get(key).cloned().unwrap_or(Value::Null));
    }

    // `fillGods()`（`LiuReng.java:68-77`）。
    let mut gods = find_gods(&day_stem, &["日德", "禄勋"]);
    if let (Some(target), Value::Object(source)) =
        (gods.as_object_mut(), find_gods(&day_branch, &["驿马"]))
    {
        for (key, value) in source {
            target.insert(key, value);
        }
    }
    out.insert("gods".into(), gods);
    out.insert(
        "godsZi".into(),
        find_gods(
            &day_branch,
            &["金神", "亡神", "劫煞", "咸池", "华盖", "支将", "日破"],
        ),
    );
    out.insert(
        "godsGan".into(),
        find_gods(&day_stem, &["长生(水土同)", "干墓(水土同)", "游都"]),
    );
    out.insert(
        "godsMonth".into(),
        find_gods(&month_branch, &["天德", "月德", "月破"]),
    );
    out.insert("godsYear".into(), find_taisui_gods(&year_branch));
    // `fillXun()`。
    out.insert("xun".into(), fill_xun(&day_ganzi)?);
    // The original controller uses the additional constructor only when
    // yue is nonempty and isDiurnal is present and non-null. In particular,
    // a lone invalid yue is ignored rather than evaluated.
    let yue = v.options.get("yue").and_then(Value::as_str).unwrap_or("");
    let diurnal = v.options.get("isDiurnal").and_then(Value::as_bool);
    let ke_cuang = if !yue.is_empty() {
        if let Some(is_diurnal) = diurnal {
            calc_ke_cuang(yue, &day_stem, &day_branch, &time_branch, is_diurnal)?
        } else {
            Value::Null
        }
    } else {
        Value::Null
    };
    out.insert("keCuang".into(), ke_cuang);

    Ok(json!({ "liureng": Value::Object(out) }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn jiazi_table_and_xun_empty() {
        assert_eq!(jiazi()[0], "甲子");
        assert_eq!(jiazi()[59], "癸亥");
        assert_eq!(jiazi_index("丙寅"), Some(2));
        assert_eq!(jiazi_index("癸未"), Some(19));
    }

    #[test]
    fn fill_xun_matches_reference_cases() {
        // 金标 b01：日柱 丙寅 → 旬丁 丁卯 / 遁丁 卯 / 旬空 戌亥 / 旬首 甲子 / 旬尾 癸酉
        let xun = fill_xun("丙寅").unwrap();
        assert_eq!(xun["旬丁"], json!("丁卯"));
        assert_eq!(xun["遁丁"], json!("卯"));
        assert_eq!(xun["旬空"], json!("戌亥"));
        assert_eq!(xun["旬首"], json!("甲子"));
        assert_eq!(xun["旬尾"], json!("癸酉"));
        // 金标 b02：日柱 癸未 → 旬丁 丁丑 / 旬空 申酉 / 旬首 甲戌 / 旬尾 癸未
        let xun = fill_xun("癸未").unwrap();
        assert_eq!(xun["旬丁"], json!("丁丑"));
        assert_eq!(xun["旬空"], json!("申酉"));
        assert_eq!(xun["旬首"], json!("甲戌"));
        assert_eq!(xun["旬尾"], json!("癸未"));
    }

    #[test]
    fn taisui_gods_cover_reference_year_branches() {
        // 金标 b01：年柱 己巳（年支 巳）→ taisui1 十二项、taisui2 十一项、taisui3 六项。
        let year = find_taisui_gods("巳");
        assert_eq!(year["taisui1"].as_object().unwrap().len(), 12);
        assert_eq!(year["taisui2"].as_object().unwrap().len(), 11);
        assert_eq!(year["taisui3"].as_object().unwrap().len(), 6);
        assert_eq!(year["taisui1"]["岁驾"], json!("巳"));
        assert_eq!(year["taisui1"]["天德"], json!("寅"));
        assert_eq!(year["taisui3"]["月德"], json!("戌"));
    }

    #[test]
    fn shuitu_phase_is_not_huotu() {
        // 金标 b01：年柱 己巳，liureng（水土同）= 绝，bazi（火土同）= 临官。
        assert_eq!(shuitu_phase("己", "巳").as_deref(), Some("绝"));
        assert_eq!(shuitu_phase("甲", "亥").as_deref(), Some("长生"));
    }

    #[test]
    fn find_gods_uses_short_names_and_singleton_sets() {
        // 金标 b01：日干 丙 → 日德 巳；日支 寅 → 驿马 申 / 咸池 卯 / 金神 酉。
        assert_eq!(find_gods("丙", &["日德"])["日德"], json!(["巳"]));
        assert_eq!(find_gods("寅", &["驿马"])["驿马"], json!(["申"]));
        assert_eq!(find_gods("寅", &["咸池"])["咸池"], json!(["卯"]));
        assert_eq!(find_gods("寅", &["金神"])["金神"], json!(["酉"]));
        // 月支 子 → 天德 巳 / 月德 壬 / 月破 午。
        let month = find_gods("子", &["天德", "月德", "月破"]);
        assert_eq!(month["天德"], json!(["巳"]));
        assert_eq!(month["月德"], json!(["壬"]));
        assert_eq!(month["月破"], json!(["午"]));
    }
}
