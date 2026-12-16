//! `ziwei` 契约层：旧 Spring BFF `/ziwei/birth`（`ZiWeiController`：`new ZiWeiChart(...)`
//! → `res = { chart, patterns: ZiWeiPattern.detect(chart) }`）。
//!
//! ## 侦察结论（写在这里防止后续重踩）
//! 1. **现有 `xuanyu_core::ziwei_engine::compute_ziwei`（前端 JS 口径）只对 9/12 例**：
//!    b04/b10/b11 的标量全错（根因是 `timeZi` 用了钟表时，金标用 `nongli.time` 真太阳时 →
//!    命宫/五行局/紫微/命主身主/子斗全错位），b05/b12 只差 `ziweiIndex` 一格。
//!    ⇒ 排盘必须自己按 `ZiWeiChart` 重算（见 `src/ziwei_chart.rs`），引擎只作交叉校验。
//! 2. **`chart.bazi` 是"未填充 BaZi"**（来自 `OnlyFourColumns.java`，`ZiWeiChart.java:106`）：
//!    `bazi.<柱>` 20 键齐，但 `goodGods/badGods/neutralGods/taisuiGods` 全空、
//!    `gua64/huGuaUp/huGuaDown/huGua/tongGua/starCharger/zhiStarGod/gua` 全 `null`；
//!    `direct.direction[*].mainDirect/subDirect` 同样未填充（`gua:null` 键仍在、`gong12God` 为 null）；
//!    而 `ming12` 有值（`calculateFourColumn` 填）。`chart.nongli` 只有 28 键（无 `solarTime/clockTime`），
//!    `chart.birth` 是**钟表时**而 `nongli.birth` 是真太阳时。
//! 3. `starsHouseIndex` 的 `Y` 前缀 = 旧 `setupStarsBosi/Jiang/TaiSui` 里的 `put("Y"+名)`；
//!    博士十二神起点是**禄存**、方向按 `isClockwise`（`ZiWeiChart.java:499-520`）。三张表已 vendored。
//! 4. `houses[*].beforeDirection` 金标 144/144 个宫位全为 `[]` —— 旧核心未填充该字段，如实复刻。
//!
//! 数据：`data/ziwei*.json`（jar 提取，见 `data/PROVENANCE-ziwei.md`）。

use crate::shared_bazi::{direct_time_jdn, get, java_nongli, ordered_four_columns};
use crate::ziwei_chart::{chart_core, is_clockwise};
use crate::ziwei_stars::{place_stars, small_direction};
use serde_json::{json, Map, Value};

const GOD_SETS: [&str; 4] = ["goodGods", "badGods", "neutralGods", "taisuiGods"];
const NULL_GUA_FIELDS: [&str; 6] = [
    "gua64",
    "huGuaUp",
    "huGuaDown",
    "huGua",
    "tongGua",
    "starCharger",
];

const SIHUA_STEMS: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];

pub fn valid_sihua_overrides(table: &Value) -> bool {
    let Some(rows) = table.as_object() else { return false; };
    rows.iter().all(|(stem, value)| {
        SIHUA_STEMS.contains(&stem.as_str()) && value.as_array().is_some_and(|row| {
            row.len() == 4 && row.iter().all(|star| star.as_str().is_some_and(|name| {
                !name.trim().is_empty() && name.chars().count() <= 32 && !name.chars().any(char::is_control)
            }))
        })
    })
}

/// The legacy host expects a complete table. The Java endpoint accepts
/// per-stem overrides and merges them into the original defaults.
pub fn valid_sihua(table: &Value) -> bool {
    table.as_object().is_some_and(|rows| rows.len() == SIHUA_STEMS.len()) && valid_sihua_overrides(table)
}

/// 旧 `OnlyFourColumns` 的"未填充"口径（实测金标 b01 逐字段确认）：
/// - 清空：各级 `goodGods/badGods/neutralGods/taisuiGods`；列级 `gua64/huGuaUp/huGuaDown/huGua/
///   tongGua/starCharger`；单元格 `gua`；
/// - 保留：`ganzi/naying/nayingElement/ganziPhase/nayingPhase/zhu/xunEmpty`、
///   `stem/branch/stemInBranch` 的基础字段、`zhiStarGod`（但**去掉其 `gua` 键**）、
///   `ming12`（含 `gua`）、`guolaoGods`（含其 gods 与 taisuiGods）。
fn unfill_column(column: &mut Value) {
    unfill_node(column, false);
}

fn unfill_node(node: &mut Value, inside_guolao: bool) {
    match node {
        Value::Object(map) => {
            // 单元格（GanZiCell：有 `cell` 与 `polar`）的 `gua` 为 null；`ming12`/`zhiStarGod` 保留。
            let is_cell = map.contains_key("cell") && map.contains_key("polar");
            for (key, child) in map.iter_mut() {
                let now_guolao = inside_guolao || key == "guolaoGods";
                if GOD_SETS.contains(&key.as_str()) && !now_guolao {
                    *child = Value::Array(vec![]);
                    continue;
                }
                if key == "gua" && is_cell {
                    *child = Value::Null;
                    continue;
                }
                if NULL_GUA_FIELDS.contains(&key.as_str()) {
                    *child = Value::Null;
                    continue;
                }
                unfill_node(child, now_guolao);
            }
        }
        Value::Array(list) => {
            for item in list.iter_mut() {
                unfill_node(item, inside_guolao);
            }
        }
        _ => {}
    }
}

/// `chart.bazi` = 未填充 fourColumns + `direct`（`OnlyFourColumns.getNongli()`）。
fn chart_bazi(args: &Value, core: &Value, nongli: &Value) -> Result<Value, String> {
    let base = get(core, "bazi");
    let mut four = ordered_four_columns(&base);
    unfill_column(&mut four);

    let dtj = direct_time_jdn(core, args);
    let mut direction = Vec::new();
    if let Some(list) = get(&base, "direction").as_array() {
        for item in list {
            let mut main = item.get("mainDirect").cloned().unwrap_or(Value::Null);
            if let Some(obj) = main.as_object_mut() {
                obj.remove("naYin");
            }
            unfill_column(&mut main);
            let main = crate::shared_bazi::strip_na_yin(&main);
            let subs: Vec<Value> = item
                .get("subDirect")
                .and_then(Value::as_array)
                .map(|subs| {
                    subs.iter()
                        .map(|sub| {
                            let mut column = crate::shared_bazi::strip_na_yin(sub);
                            if let Some(obj) = column.as_object_mut() {
                                obj.remove("year");
                                obj.remove("age");
                                obj.remove("naYin");
                            }
                            unfill_column(&mut column);
                            column
                        })
                        .collect()
                })
                .unwrap_or_default();
            direction.push(json!({
                "age": get(item, "age"),
                "startYear": get(item, "startYear"),
                "mainDirect": main,
                "subDirect": subs,
                "gong12God": Value::Array(vec![Value::Null; 10]),
                "gong12GodDirect": Value::Null,
            }));
        }
    }

    let mut out = Map::new();
    if let Some(map) = nongli.as_object() {
        for (key, value) in map {
            // 注意：`chart.bazi` 与 `chart.nongli` 不同——它**保留** `solarTime/clockTime`
            // （金标 b01 `chart.bazi.solarTime="1990-01-01 11:42:14"`、`clockTime="1990-01-01 12:00:00"`）。
            out.insert(key.clone(), value.clone());
        }
    }
    out.insert("bazi".into(), four);
    out.insert(
        "direct".into(),
        json!({
            "direction": Value::Array(direction),
            "directAge": get(&base, "directAge"),
            "directTime": get(&base, "directTime"),
            "directTimeJdn": dtj,
        }),
    );
    Ok(Value::Object(out))
}

/// `ziwei` 契约入口：返回旧 BFF `result`（`{patterns, chart}`）。
pub fn legacy(args: &Value) -> Result<Value, String> {
    build_legacy(args, false)
}

/// Java accepts a partial per-stem four-transformations table and ignores
/// nested workbench options. Keep those rules at this protocol boundary.
pub fn reference_birth(params: &Value) -> Result<Value, String> {
    let mut args = crate::bazi_birth::normalized(params)?;
    args["adjustJieqi"] = json!(false);
    args["southMonth"] = json!("none");
    args["timeAlg"] = json!(i32::from(args["timeAlg"].as_i64() == Some(1)
        && crate::bazi_birth::java_int(params.get("timeAlg"), 0) == 1));
    if let Some(table) = params.get("sihua") {
        // ZiWeiChart.initSihuaGan clones the default ten-stem table, then
        // replaces only the supplied stems before building its reverse index.
        let mut defaults: Value = serde_json::from_str(include_str!("../data/ziweisihua.json"))
            .expect("bundled ZiWei four-transformations resource");
        let merged = defaults["gan"].as_object_mut().unwrap();
        let custom = table.as_object().ok_or("ziwei: 无效四化表")?;
        for (stem, row) in custom { merged.insert(stem.clone(), row.clone()); }
        args["sihua"] = Value::Object(merged.clone());
    }
    build_legacy(&args, true)
}

fn build_legacy(args: &Value, source_protocol: bool) -> Result<Value, String> {
    let sihua = args.get("sihua");
    if !source_protocol && sihua.is_some_and(|table| !valid_sihua(table)) {
        return Err("ziwei: 无效四化表".into());
    }
    let core = xuanyu_bazi::metaphysics::compute_java_bazi(args)?;
    let nongli = if source_protocol && args["timeAlg"].as_i64() == Some(1) {
        let mut calendar = core["calendar"].clone();
        // Direct ZiWei uses clock time for its lunar result and birth display.
        calendar["solarTime"] = calendar["basisTime"].clone();
        java_nongli(args, &json!({"calendar":calendar}))?
    } else { java_nongli(args, &core)? };
    // ZiWeiChart resolves its own clock-based NongLi, then constructs a
    // separate OnlyFourColumns whose birth/solarTime retain true solar time.
    let bazi_nongli = if source_protocol && args["timeAlg"].as_i64() == Some(1) {
        crate::bazi_birth::aligned_nongli(args, &core["calendar"])?
    } else { nongli.clone() };
    let gender_male = args
        .get("gender")
        .and_then(Value::as_bool)
        .unwrap_or(true);
    let scalars = chart_core(args, &nongli, gender_male)?;
    let clock_birth = format!(
        "{} {}",
        args.get("date").and_then(Value::as_str).unwrap_or_default(),
        args.get("time").and_then(Value::as_str).unwrap_or_default()
    );

    let year_gan = scalars["yearGan"].as_str().unwrap_or_default().to_string();
    let year_zi = scalars["yearZi"].as_str().unwrap_or_default().to_string();
    let time_zi = scalars["timeZi"].as_str().unwrap_or_default().to_string();
    let life_index = scalars["lifeHouseIndex"].as_u64().unwrap_or(0) as usize;
    let body_index = scalars["bodyHouseIndex"].as_u64().unwrap_or(0) as usize;
    let ziwei_index = scalars["ziweiIndex"].as_i64().unwrap_or(0);
    let wuxing_ju = scalars["wuxingJu"].as_i64().unwrap_or(2);
    let clockwise = is_clockwise(
        gender_male,
        scalars["yearPolar"].as_str() == Some("Positive"),
    );
    let house_ganzi: Vec<String> = scalars["houseGanzi"]
        .as_array()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|v| v.as_str().unwrap_or_default().to_string())
        .collect();

    let placement = place_stars(
        &nongli,
        &year_gan,
        &year_zi,
        &time_zi,
        life_index,
        body_index,
        ziwei_index,
        wuxing_ju,
        clockwise,
        &house_ganzi,
        gender_male,
    );

    let mut small_dirs: Vec<Vec<u64>> = vec![Vec::new(); 12];
    for age in 0..100usize {
        let idx = small_direction(0, age, &year_zi, gender_male) % 12;
        small_dirs[idx].push((age + 1) as u64);
    }

    let mut houses = Vec::with_capacity(12);
    for i in 0..12usize {
        let cats = &placement.categories[i];
        houses.push(json!({
            "isLife": i == life_index,
            "isBody": i == body_index,
            "name": scalars["houseName"][i],
            "ganzi": scalars["houseGanzi"][i],
            "phase": scalars["housePhase"][i],
            "starsMain": cats[0],
            "starsAssist": cats[1],
            "starsEvil": cats[2],
            "starsOthersGood": cats[3],
            "starsOthersBad": cats[4],
            "starsSmall": cats[5],
            "direction": scalars["houseDirection"][i],
            "smallDirection": small_dirs[i],
            "beforeDirection": Value::Array(vec![]),
        }));
    }
    if let Some(table) = sihua {
        crate::ziwei_stars::apply_sihua_table(&mut houses, &year_gan, table);
    }

    let mut index = Map::new();
    // 注意：`placement.index` 后面 `patterns` 还要用 → 这里只 clone，不 move。
    let mut pairs: Vec<(String, usize)> = placement
        .index
        .iter()
        .map(|(name, house)| (name.clone(), *house))
        .collect();
    pairs.sort_by(|a, b| a.0.cmp(&b.0));
    for (name, house) in pairs {
        index.insert(name, json!(house));
    }

    let mut chart_nongli = nongli.clone();
    if let Some(map) = chart_nongli.as_object_mut() {
        map.remove("solarTime");
        map.remove("clockTime");
    }

    let chart = json!({
        "nongli": chart_nongli,
        "houses": Value::Array(houses),
        "lifeHouseIndex": scalars["lifeHouseIndex"],
        "bodyHouseIndex": scalars["bodyHouseIndex"],
        "wuxingJu": scalars["wuxingJu"],
        "wuxingJuText": scalars["wuxingJuText"],
        "ziweiIndex": scalars["ziweiIndex"],
        "gender": if gender_male { json!("Male") } else { json!("Female") },
        "yearGan": scalars["yearGan"],
        "yearZi": scalars["yearZi"],
        "yearPolar": scalars["yearPolar"],
        "timeZi": scalars["timeZi"],
        "lifeMaster": scalars["lifeMaster"],
        "bodyMaster": scalars["bodyMaster"],
        "zidou": scalars["zidou"],
        "doujun": scalars["doujun"],
        "starsHouseIndex": Value::Object(index),
        "birth": clock_birth,
        "zone": args.get("zone").cloned().unwrap_or(Value::Null),
        "lon": args.get("lon").cloned().unwrap_or(Value::Null),
        "lat": args.get("lat").cloned().unwrap_or(Value::Null),
        "ad": core["calendar"].get("ad").cloned().unwrap_or(json!(1)),
        "timeAlg": if source_protocol { args["timeAlg"].clone() } else { json!(0) },
        "bazi": chart_bazi(args, &core, &bazi_nongli)?,
    });

    // `patterns` = 旧 `ZiWeiPattern.detect(chart)`（规则 `ziweige.json` 51 条，输出顺序 = HashMap 桶序）。
    let house_branches: Vec<String> = house_ganzi
        .iter()
        .map(|g| g.chars().nth(1).map(|c| c.to_string()).unwrap_or_default())
        .collect();
    let stars_main_at_life_empty = placement.categories[life_index][0].is_empty();
    let patterns = crate::ziwei_patterns::detect_with_houses(
        life_index,
        body_index,
        &placement.index,
        Some(&placement.categories),
        &house_branches,
        &year_gan,
        gender_male,
        stars_main_at_life_empty,
        sihua,
    );
    Ok(json!({ "patterns": patterns, "chart": chart }))
}
