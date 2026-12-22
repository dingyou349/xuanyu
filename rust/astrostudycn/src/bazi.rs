//! `bazi` 契约层：旧 Spring `/bazi/direct`（`BaZiBirthController` → `PaiBaZiController`：
//! `new BaZiDirect(...)` → `calculate(phaseType)` → `{"bazi": <BaZiDirect 序列化>}`）的 Rust 还原。
//!
//! 数值来源分两层（与全仓口径一致，不重复实现）：
//! 1. `xuanyu_bazi::metaphysics::compute_java_bazi` —— 历法/四柱/神煞/十神/大运等
//!    「参考 Java」移植（`bazi_calendar/bazi_columns/bazi_analysis/bazi_interpretation`）；
//! 2. 本模块 —— 旧 `BaZi`/`BaZiDirect` 的**序列化形状**与几处 Java 特有口径：
//!    - `nongli`：旧 `NongLi.toMap()` 的 30 字段（农历月日名/纳音/人元司令/节气序）；
//!    - `gender`：`BaZiDirect.gender` 的 `BaZiGender` 枚举名（`"Male"`/`"Female"`）；
//!    - `directTimeJdn`：旧 `BaZiDirect` 的 JD 累加（**循环内累加后**的值，见下方注释）；
//!    - `fourColumns`：去掉 UI 路径专属的 `naYin` 别名（legacy 契约里没有该键）；
//!    - `direction`/`smallDirection`：旧 `FateDirect`/`SmallFateDirect` 的字段形状。
//!
//! provenance（逐行对照的旧 Java 源）：
//! - `astrostudycn/src/main/java/spacex/astrostudycn/model/BaZiDirect.java`
//! - `astrostudycn/src/main/java/spacex/astrostudycn/model/FateDirect.java`
//! - `astrostudycn/src/main/java/spacex/astrostudycn/model/SmallFateDirect.java`
//! - `astrostudy/src/main/java/spacex/astrostudy/helper/NongliHelper.java`（`getNongLi` / `getNongli`）
//! - `astrostudy/src/main/java/spacex/astrostudy/model/NongLi.java`（字段与默认值）
//! - `astrostudy/src/main/java/spacex/astrostudy/helper/Gong12Helper.java`（见 `src/gong12.rs`）
//! - `boundless/src/main/java/boundless/utility/DateTimeUtility.java`（`getDateNum`/`getDayOfWeek`）

use crate::shared_bazi::{
    column_cell, direct_time_jdn, direction_column_ranks, get, jiazi, java_nongli,
    ordered_four_columns, reorder_column_gods, reshape_direction, strip_na_yin,
};
use serde_json::{json, Map, Value};

/// 旧 `SmallFateDirect[91]`（`BaZiDirect.java:99-116` / `:155-171`）：
/// - `age` = 0..90，`year` = 出生年 + age；
/// - `direct` 干支按时柱甲子序 ±1 逐步走；`yearGanzi` 按年柱甲子序逐步走；
/// - `direct` 是纯 GanZi（`starCharger` 为空），`yearGanzi` 需 `setupStarCharger(ming12)`；
/// - `gong12GodDirect` 用 `direct.支`，`gong12God` 用 `yearGanzi.支`，`dayun` 一律取 `direct.干支`。
fn build_small_direction(args: &Value, core: &Value, four: &Value) -> Result<Value, String> {
    let calendar = get(core, "calendar");
    let jiazi = jiazi();
    let time_index = calendar
        .get("hour")
        .and_then(|p| p.get("cycleIndex"))
        .and_then(Value::as_u64)
        .unwrap_or(0) as usize;
    let forward = calendar
        .get("luck")
        .and_then(|l| l.get("forward"))
        .and_then(Value::as_bool)
        .unwrap_or(true);
    let riyuan = calendar
        .get("day")
        .and_then(|p| p.get("stem"))
        .and_then(Value::as_str)
        .unwrap_or("甲")
        .to_string();
    let jieqi_by_clock = args.get("jieqiFrame").and_then(Value::as_str) == Some("absolute");
    let birth_year = calendar
        .get(if jieqi_by_clock { "clockTime" } else { "basisTime" })
        .or_else(|| calendar.get("clockTime"))
        .and_then(Value::as_str)
        .and_then(|t| t.split(' ').next())
        .and_then(|date| date.rsplit_once('-').map(|(ym,_)|ym))
        .and_then(|ym| ym.rsplit_once('-').map(|(year,_)|year))
        .and_then(|y| y.parse::<i64>().ok())
        .unwrap_or(1970);
    let mut tmidx = if forward {
        (time_index + 1) % 60
    } else {
        (time_index + 59) % 60
    };
    let step: usize = if forward { 1 } else { 59 };
    let mut out: Vec<Value> = Vec::with_capacity(91);
    for age in 0..=90i64 {
        let year = birth_year + age + i64::from(birth_year < 0 && birth_year + age >= 0);
        // Both Ganzhi indices return to the same pair after 60 steps. The
        // enriched columns and twelve-palace rows depend on that pair and
        // the birth chart. Only age and the civil year advance after that.
        if age >= 60 {
            let mut repeated = out[(age - 60) as usize].clone();
            repeated["age"] = json!(age);
            repeated["year"] = json!(year);
            out.push(repeated);
            continue;
        }
        // v3.16.0 BaZiDirect: 小运每一格的流年 = 该钟表年的年干支（BaZiHelper.getYearGanzi(y)），
        // 不再用年柱序号 + i（立春前出生此前整列流年差一年）。
        let source_year = if year == 0 { 1 } else { year };
        let astro = if source_year < 0 { source_year + 1 } else { source_year };
        let year_idx = (astro - 4).rem_euclid(60) as usize;
        let ganzi = &jiazi[tmidx];
        let mut direct = xuanyu_bazi::bazi_columns::compute_ganzi(ganzi, &riyuan, args)?;
        direct = strip_na_yin(&xuanyu_bazi::bazi_analysis::enrich_direction_column(
            &direct, four, args, false,
        )?);
        let year_ganzi_str = &jiazi[year_idx];
        let mut year_column =
            xuanyu_bazi::bazi_columns::compute_ganzi(year_ganzi_str, &riyuan, args)?;
        year_column = strip_na_yin(&xuanyu_bazi::bazi_analysis::enrich_direction_column(
            &year_column, four, args, true,
        )?);
        let direct_ganzi = direct
            .get("ganzi")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();
        let direct_stem = column_cell(&direct, "stem");
        let direct_zi = direct
            .get("branch")
            .and_then(|b| b.get("cell"))
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();
        let year_zi = year_column
            .get("branch")
            .and_then(|b| b.get("cell"))
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();
        {
            // 两条 GanZi 列各自按「年/日逐键」重放得到的神煞插入序重排（与 direction 同口径）。
            let ranks = direction_column_ranks(four, &direct_stem, &direct_zi);
            reorder_column_gods(&mut direct, &ranks);
            let year_stem = column_cell(&year_column, "stem");
            let ranks = direction_column_ranks(four, &year_stem, &year_zi);
            reorder_column_gods(&mut year_column, &ranks);
        }
        out.push(json!({
            "age": age,
            "year": year,
            "direct": direct,
            "yearGanzi": year_column,
            "gong12God": crate::gong12::liunian_columns(&year_zi, &direct_ganzi, four),
            "gong12GodDirect": crate::gong12::liunian_columns(&direct_zi, &direct_ganzi, four),
        }));
        tmidx = (tmidx + step) % 60;
    }
    Ok(Value::Array(out))
}

/// `BaZiHelper.validate`（大运链）的时干自洽校验：日柱进位而时干仍按前一日时
/// 组合会抛 `timegan.error`（`BaZiHelper.java:847`）。规则与 `TimeGanStart` 一致。
pub(crate) fn validate_time_gan(base: &Value) -> Result<(), String> {
    use xuanyu_core::shared_primitives::{BRANCHES, STEMS};
    let cell = |pillar: &str, part: &str| -> String {
        base.pointer(&format!("/fourColumns/{pillar}/{part}/cell"))
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string()
    };
    let day_gan = cell("day", "stem");
    let time_gan = cell("time", "stem");
    let time_zhi = cell("time", "branch");
    let start = match day_gan.as_str() {
        "甲" | "己" => "甲",
        "乙" | "庚" => "丙",
        "丙" | "辛" => "戊",
        "丁" | "壬" => "庚",
        "戊" | "癸" => "壬",
        _ => return Err("timegan.error".into()),
    };
    let start_idx = STEMS.iter().position(|s| *s == start).unwrap_or(0);
    if time_zhi == "子" {
        if time_gan == start {
            return Ok(());
        }
        if time_gan == STEMS[(start_idx + 2) % 10] {
            return Ok(());
        }
    }
    let zhi_idx = BRANCHES.iter().position(|z| *z == time_zhi).unwrap_or(0);
    if time_gan == STEMS[(start_idx + zhi_idx) % 10] {
        Ok(())
    } else {
        Err("timegan.error".into())
    }
}

/// `bazi` 契约入口：返回旧 BFF `result`（`{"bazi": {...}}`）。
pub fn legacy(args: &Value) -> Result<Value, String> {
    build_legacy(args, true, false)
}

/// The direct Java controller converts and filters its own root parameters.
pub fn reference_direct(params: &Value) -> Result<Value, String> {
    let mut args = crate::bazi_birth::normalized(params)?;
    args["useZodicalLon"] = json!(crate::bazi_birth::java_bool(params.get("byLon"), false));
    let date = args["date"].as_str().ok_or("Invalid birth date")?;
    if args["ad"].as_i64().unwrap_or(1) != 1 && !date.starts_with('-') {
        args["date"] = json!(format!("-{date}"));
    } else if params.get("ad").is_none() && date.starts_with('-') {
        args["ad"] = json!(-1);
    }
    build_legacy(&args, true, true)
}

/// BaZi fields used by the astrology chart's nongli projection. The chart does
/// not invoke the full BaZi luck-direction validation or consume smallDirection.
pub fn astrology_projection(args: &Value) -> Result<Value, String> {
    build_legacy(args, false, false)
}

/// LiuReng uses the BaZi columns and the lunar calendar at the selected clock.
pub fn liureng_projection(args: &Value) -> Result<Value, String> {
    let mut args = args.clone();
    if args["timeAlg"] == 2 {
        args["timeAlg"] = json!(1);
    }
    let use_selected_clock = matches!(args["timeAlg"].as_i64(), Some(1 | 3));
    build_legacy(&args, false, use_selected_clock)
}

fn build_legacy(args: &Value, include_small_direction: bool, source_calendar: bool) -> Result<Value, String> {
    let core = xuanyu_bazi::metaphysics::compute_java_bazi(args)?;
    project_legacy(&core, args, include_small_direction, source_calendar)
}

/// Project the four-column model already calculated for a Java chart.
pub fn astrology_projection_from_core(args: &Value, core: &Value) -> Result<Value, String> {
    project_legacy(core, args, false, false)
}

fn project_legacy(core: &Value, args: &Value, include_small_direction: bool, source_calendar: bool) -> Result<Value, String> {
    let base = get(core, "bazi");
    if !base.is_object() {
        return Err("bazi: compute_java_bazi 未返回 bazi 对象".into());
    }
    if include_small_direction {
        validate_time_gan(&base)?;
    }
    let _calendar = get(core, "calendar");
    if source_calendar { crate::bazi_birth::validate_jieqi_window(&_calendar)?; }

    let direct_time_jdn = direct_time_jdn(core, args);

    let gender = if args.get("gender").and_then(Value::as_bool).unwrap_or(true) {
        "Male"
    } else {
        "Female"
    };

    let four = ordered_four_columns(&base);
    let mut bazi = Map::new();
    bazi.insert("timeOffset".into(), get(&base, "timeOffset"));
    bazi.insert("timeOffsetJDN".into(), get(&base, "timeOffsetJDN"));
    bazi.insert("nongliMonth".into(), get(&base, "nongliMonth"));
    bazi.insert("timezi".into(), get(&base, "timezi"));
    bazi.insert("ad".into(), get(&base, "ad"));
    bazi.insert("adjustJieqi".into(), get(&base, "adjustJieqi"));
    bazi.insert("nongli".into(), if source_calendar {
        crate::bazi_birth::aligned_nongli(args, &_calendar)?
    } else { java_nongli(args, core)? });
    bazi.insert("season".into(), get(&base, "season"));
    bazi.insert(
        "fourColumns".into(),
        four.clone(),
    );
    bazi.insert("tiaohou".into(), get(&base, "tiaohou"));
    bazi.insert("gong12God".into(), get(&base, "gong12God"));
    bazi.insert("gender".into(), json!(gender));
    bazi.insert("directTimeJdn".into(), direct_time_jdn);
    bazi.insert("directTime".into(), get(&base, "directTime"));
    bazi.insert("directAge".into(), get(&base, "directAge"));
    bazi.insert(
        "direction".into(),
        reshape_direction(&get(&base, "direction"), &four),
    );
    if include_small_direction {
        // 旧 `SmallFateDirect[91]`（`BaZiDirect.java:99-116`）。
        bazi.insert("smallDirection".into(), build_small_direction(args, core, &four)?);
    }

    Ok(json!({ "bazi": Value::Object(bazi) }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::shared_bazi::{day_of_week, nayin_of, stem_element, JIEQI_CHEF_JSON};

    #[test]
    fn java_nayin_table_matches_reference() {
        assert_eq!(nayin_of("己巳"), Some(("大林木", "木")));
        assert_eq!(nayin_of("丙寅"), Some(("炉中火", "火")));
        assert_eq!(nayin_of("甲子"), Some(("海中金", "金")));
        assert_eq!(nayin_of("癸亥"), Some(("大海水", "水")));
    }

    #[test]
    fn java_day_of_week_formula() {
        // 金标 b01/b03/b04/b05/b06/b07/b08 的 (jdn, dayOfWeek) 实测值。
        assert_eq!(day_of_week(2447892.654328704), 1);
        assert_eq!(day_of_week(2445735.140324074), 0);
        assert_eq!(day_of_week(2433190.788726852), 6);
        assert_eq!(day_of_week(2451603.152199074), 2);
        assert_eq!(day_of_week(2442987.311365741), 3);
        assert_eq!(day_of_week(2454686.9916782407), 5);
        assert_eq!(day_of_week(2460482.329224537), 5);
    }

    #[test]
    fn jieqi_chef_segments_pick_reference_gan() {
        // 金标 b01：大雪后第 26 天 → 大雪段 [壬10, 癸20] → 癸 → 癸水用事。
        let table: Value = serde_json::from_str(JIEQI_CHEF_JSON).unwrap();
        let segs = table["大雪"].as_array().unwrap();
        let mut cnt = 0i64;
        let mut picked = String::new();
        for seg in segs {
            if let Some((g, days)) = seg.as_object().unwrap().iter().next() {
                picked = g.clone();
                cnt += days.as_i64().unwrap();
                if 25 < cnt {
                    break;
                }
            }
        }
        assert_eq!(picked, "癸");
        assert_eq!(stem_element(&picked), "水");
    }
}
