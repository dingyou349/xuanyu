//! fendjing（鬼谷分定经）BFF 契约：`webfendjingsrv.py` + `vendor/kinastro/astro/fendjing` 逐字移植。
//!
//! 2026-10-23 自 `crate::shusuan_kinastro` 按技法切出（B 类一技法一文件，落地记录见
//! `docs/parity/2026-10-23-b-split-landed.md`）。
//! 数据表 `TWOGAN` / `TWOGAN_FIELDS` 留在 `crate::shusuan_kinastro`（机械提取，勿手改）。

use crate::shusuan_kinastro::{json_safe, display_text, row, kinastro_source_sections, build_snapshot, gender_cn_java, timezone_to_float, utc_label, split_datetime, next_day_gz, pillar_base, lunar_month_ganzhi, hour_ganzhi, TIANGAN};
use crate::shusuan_kinastro::{TWOGAN};
use crate::{ContractError, Validated};
use serde_json::{ json, Value };

// ════════════════════════════════════════════════════════════════════
// fendjing（鬼谷分定经）— `webfendjingsrv.py` + `vendor/kinastro/astro/fendjing`
// ════════════════════════════════════════════════════════════════════

/// `compute_fendjing_chart(...)`：四柱（sxtwl 语义 + 23 点/晚子时双开关）。
fn compute_fendjing_chart(
    year: i64,
    month: i64,
    day: i64,
    hour: i64,
    minute: i64,
    after23_new_day: bool,
    hour_gan_use_next_day: bool,
) -> Result<(String, String, String, String), ContractError> {
    if !(1..=9999).contains(&year){
        let pillars=xuanyu_bazi::kin_civil_calendar::extreme_pillars(&json!({
            "date":format!("{year:04}-{month:02}-{day:02}"),"time":format!("{hour:02}:{minute:02}:00"),
            "zone":"+08:00","after23NewDay":after23_new_day,"lateZiHourUseNextDay":hour_gan_use_next_day
        })).map_err(ContractError::Engine)?;
        let pick=|key:&str|pillars[key].as_str().unwrap_or("").to_string();
        return Ok((pick("year"),pick("month"),pick("day"),pick("hour")));
    }
    let base = pillar_base(year, month, day, hour, minute)?;
    // Reference obtains all date-derived pillars from the shifted day, which
    // also matters when 23:00 crosses a lunar month or a solar-term day.
    // v3.16.1: advance via historical civil calendar (`next_civil_day`:
    // 1500-02-28 -> 02-29, 1582-10-04 -> 10-15) rather than proleptic Gregorian.
    let selected = if after23_new_day && hour == 23 {
        let (y, m, d) = xuanyu_bazi::kin_civil_calendar::next_civil_day(
            year as i32,
            month as u32,
            day as u32,
        )
        .map_err(ContractError::Engine)?;
        pillar_base(y as i64, m as i64, d as i64, hour, minute)?
    } else {
        pillar_base(year, month, day, hour, minute)?
    };
    let day_gz = selected.day_gz.clone();
    // The reference's late-zi=0 uses the day selected above; late-zi=1
    // always uses the following civil day.
    let hour_anchor = if hour == 23 {
        if hour_gan_use_next_day {
            next_day_gz(&base.day_gz)
        } else {
            selected.day_gz.clone()
        }
    } else {
        base.day_gz.clone()
    };
    let hour_gz = hour_ganzhi(&hour_anchor, hour);
    let month_gz = lunar_month_ganzhi(&selected.year_gz, selected.lunar_month);
    Ok((selected.year_gz, month_gz, day_gz, hour_gz))
}

/// `load_twogan_data()` 的等价物：年干+时干 → 8 段断语（`\u{1}` 分隔字段、`\u{2}` 分隔命格行）。
fn twogan_entry(key: &str) -> Option<Vec<String>> {
    TWOGAN
        .iter()
        .find(|(k, _)| *k == key)
        .map(|(_, packed)| packed.split('\u{1}').map(|part| part.to_string()).collect())
}

/// `len(load_twogan_data())`。
fn twogan_data_size() -> i64 {
    TWOGAN.len() as i64
}

/// `_mingge_name(mingge)`：首行，`display_text`。
fn mingge_name(mingge: &[String]) -> String {
    display_text(mingge.first().map(String::as_str).unwrap_or(""))
}

/// `_mingge_text(mingge)`：除首行外其余非空行 `display_text` 后以 `\n` 连接。
fn mingge_text(mingge: &[String]) -> String {
    mingge
        .iter()
        .skip(1)
        .filter(|item| !item.trim().is_empty())
        .map(|item| display_text(item))
        .collect::<Vec<_>>()
        .join("\n")
}

pub fn fendjing(v: &Validated) -> Result<Value, ContractError> {
    let date = v.params.get("date").and_then(Value::as_str).unwrap_or("");
    let time = v.params.get("time").and_then(Value::as_str).unwrap_or("");
    let (year, month, day, hour, minute, _second) =
        split_datetime(date, time).ok_or(ContractError::InvalidInput)?;
    let zone_text = v.params.get("zone").and_then(Value::as_str).unwrap_or("+08:00");
    let timezone_value = timezone_to_float(zone_text);

    let (after23, late_zi) = crate::shusuan_kinastro::day_boundary(v);
    let (year_gz, month_gz, day_gz, hour_gz) =
        compute_fendjing_chart(year, month, day, hour, minute, after23, late_zi)?;

    let stem_override = v.options.get("stemOverride").and_then(Value::as_bool).unwrap_or(false);
    let auto_year: String = year_gz.chars().take(1).collect();
    let auto_hour: String = hour_gz.chars().take(1).collect();
    let selected = |key: &str, fallback: &str| -> String {
        if stem_override {
            v.options.get(key).and_then(Value::as_str).unwrap_or(fallback).to_string()
        } else { fallback.to_string() }
    };
    let year_stem = selected("yearStem", &auto_year);
    let hour_stem = selected("hourStem", &auto_hour);
    let two_gan_key = format!("{year_stem}{hour_stem}");
    let entry = twogan_entry(&two_gan_key).unwrap_or_else(|| vec![String::new(); 8]);
    let field = |index: usize| entry.get(index).cloned().unwrap_or_default();
    // TWOGAN 字段顺序：判斷 / 命格 / 基業 / 兄弟 / 行藏 / 婚姻 / 子息 / 收成
    let judgment = field(0);
    // 命格恒为 2 项（金标 24 例长度都是 2，b18 庚甲 = 两个空串）：参考
    // two_gan[1].split(\x02) 不做空项过滤，这里同样保留空项。
    let mingge: Vec<String> = field(1).split('\u{2}').map(|item| item.to_string()).collect();
    let foundation = field(2);
    let siblings = field(3);
    let conduct = field(4);
    let marriage = field(5);
    let children = field(6);
    let harvest = field(7);

    let pillars = json!([
        {"key": "year", "label": "年柱", "ganzhi": year_gz},
        {"key": "month", "label": "月柱", "ganzhi": month_gz},
        {"key": "day", "label": "日柱", "ganzhi": day_gz},
        {"key": "hour", "label": "时柱", "ganzhi": hour_gz},
    ]);

    let raw_chart = json!({
        "year_gz": year_gz,
        "month_gz": month_gz,
        "day_gz": day_gz,
        "hour_gz": hour_gz,
        "two_gan_key": two_gan_key,
        "判斷": judgment,
        "命格": mingge,
        "基業": foundation,
        "兄弟": siblings,
        "行藏": conduct,
        "婚姻": marriage,
        "子息": children,
        "收成": harvest,
    });

    let stem_options: Vec<Value> = TIANGAN
        .iter()
        .map(|stem| json!({"value": stem, "label": stem}))
        .collect();

    let mut pan = json!({
        "source": "kinastro",
        "engine": "kinastro-fendjing",
        "technique": "fendjing",
        "title": "鬼谷分定经",
        "dateStr": date,
        "timeStr": time,
        "gender": match v.options.get("fendjingSex").and_then(Value::as_str) {
            Some("female") => "女", Some("male") => "男", _ => gender_cn_java(v, "男"),
        },
        "timezone": timezone_value,
        "timezoneText": utc_label(timezone_value),
        "pillars": pillars,
        "fendjing": {
            "twoGanKey": display_text(&two_gan_key),
            "yearStem": display_text(&year_stem),
            "hourStem": display_text(&hour_stem),
            "stemOverride": stem_override,
            "judgment": display_text(&judgment),
            "minggeName": mingge_name(&mingge),
            "minggeText": mingge_text(&mingge),
            "sections": {
                "foundation": display_text(&foundation),
                "siblings": display_text(&siblings),
                "conduct": display_text(&conduct),
                "marriage": display_text(&marriage),
                "children": display_text(&children),
                "harvest": display_text(&harvest),
            },
            "dataSize": twogan_data_size(),
            "raw": json_safe(raw_chart),
        },
        "classics": kinastro_source_sections(
            "鬼谷分定经",
            "接入 kinastro 的鬼谷分定经两头钳，以出生年干与时干组合调用上游 twogan 数据库，并展示命格、判断与六段古文断语。"
        ),
        "capabilities": {
            "inputs": ["date", "time", "timezone", "gender", "stemOverride", "yearStem", "hourStem"],
            "outputs": ["fourPillars", "twoGan", "mingge", "judgment", "lifeSections"],
            "stemOptions": stem_options,
            "twoGanCombinations": twogan_data_size(),
        },
    });

    crate::mancy_reference_api::apply_display_input(&mut pan, v);
    let sections = fendjing_sections(&pan);
    pan["sections"] = sections;
    crate::shusuan_kinastro::annotate_day_boundary(&mut pan, v);
    pan["snapshot"] = json!(build_snapshot(&pan));
    Ok(pan)
}

/// `webfendjingsrv._build_sections(pan)`。
fn fendjing_sections(pan: &Value) -> Value {
    let fendjing = &pan["fendjing"];
    let pillars = pan["pillars"].as_array().cloned().unwrap_or_default();
    let six = &fendjing["sections"];
    let pillar_rows: Vec<Value> = pillars
        .iter()
        .map(|item| row(item["label"].as_str().unwrap_or(""), &item["ganzhi"]))
        .collect();
    json!([
        {"title": "起盘", "rows": [
            row("起盘时间", &json!(format!(
                "{} {}",
                crate::mancy_reference_api::display_value(&pan["dateStr"]),
                crate::mancy_reference_api::display_value(&pan["timeStr"])
            ).trim())),
            row("性别", &pan["gender"]),
            row("时区", &pan["timezoneText"]),
            row("两头钳来源", &json!(if fendjing["stemOverride"].as_bool().unwrap_or(false) { "手动指定" } else { "年干与时干自动换算" })),
        ]},
        {"title": "四柱", "rows": pillar_rows},
        {"title": "两头钳", "rows": [
            row("两头钳", &fendjing["twoGanKey"]),
            row("年干", &fendjing["yearStem"]),
            row("时干", &fendjing["hourStem"]),
            row("组合库", &fendjing["dataSize"]),
        ]},
        {"title": "命格", "rows": [
            row("格名", &fendjing["minggeName"]),
            row("格文", &fendjing["minggeText"]),
        ]},
        {"title": "判断", "rows": [row("判断", &fendjing["judgment"])]},
        {"title": "六段断语", "rows": [
            row("基业", &six["foundation"]),
            row("兄弟", &six["siblings"]),
            row("行藏", &six["conduct"]),
            row("婚姻", &six["marriage"]),
            row("子息", &six["children"]),
            row("收成", &six["harvest"]),
        ]},
    ])
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    #[test]
    fn fendjing_golden() {
        crate::goldens::assert_kind("fendjing");
    }

    /// Upstream `test_kin_next_civil_day.py::test_julian_leap_day_late_zi_casts`.
    #[test]
    fn fendjing_julian_leap_day_and_reform_late_zi_casts() {
        for date in ["1500-02-28", "1500-02-29", "1582-10-04"] {
            let req = json!({
                "kind": "fendjing",
                "name": "v3161",
                "params": {
                    "date": date, "time": "23:30:00", "zone": "+08:00",
                    "latitude": 39.9, "longitude": 116.4, "gender": "male",
                    "options": {}
                }
            });
            let v = crate::validate(&req).unwrap();
            let res = super::fendjing(&v).unwrap_or_else(|e| panic!("fendjing {date}: {e:?}"));
            assert_eq!(res["pillars"].as_array().unwrap().len(), 4);
        }
    }
}
