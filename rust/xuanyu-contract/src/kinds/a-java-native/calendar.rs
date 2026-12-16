//! `calendar` 契约（A 类 · 旧 Java 原生）：旧 Spring `/calendar/month`，`days`(38) + `prevDays`(6)。
//!
//! 2026-10-23 从 `nongli_calendar.rs` 原样搬移（只 move 不改语义）：逐日仍是 NongLi 记录，
//! 历法引擎与 24 气缓存留在该模块。

use crate::nongli_calendar::{
    chef_table, format_jdn, get_date_num, split_ymd, terms_for, text, NongliBatch,
};
use crate::{java_args, ContractError, Validated};
use serde_json::{json, Value};

/// `/calendar/month`：`days`(38) + `prevDays`(6)，逐日为 NongLi。
pub fn calendar(v: &Validated) -> Result<Value, ContractError> {
    let mut args = Value::Object(java_args(v));
    let date = text(&args, "date").to_string();
    let zone = text(&args, "zone").to_string();
    let (y, m, _d) = split_ymd(&date).ok_or(ContractError::InvalidInput)?;
    // The optimized monthly batch preloads a Swiss table limited to this
    // range. Use the existing Java source path outside the complete window.
    if xuanyu_bazi::traditional_solar_terms::year_of(&json!({"year": y})).is_err() {
        return crate::calendar_reference_api::compute("java_calendar", &args)
            .map_err(crate::calculate_engine_error);
    }
    if let Some(obj) = args.as_object_mut() {
        obj.insert("time".into(), json!("12:00:00"));
        obj.insert("lat".into(), json!("0n00"));
        obj.insert("after23NewDay".into(), json!(false));
        obj.insert("lateZiHourUseNextDay".into(), json!(true));
        obj.insert("timeAlg".into(), json!(0));
        obj.insert("gender".into(), json!(true));
    }
    let ad = args.get("ad").and_then(Value::as_i64).unwrap_or(1);
    // `CalendarHelper.getMonthDays`：`firstdt = yyyy-MM-01 12:00:00` → jdn；+0..37 / -1..-6 逐日。
    let base_jd = get_date_num(&format!("{y:04}-{m:02}-01"), "12:00:00", &zone)
        .ok_or(ContractError::InvalidInput)?;
    let table = chef_table();
    // 24 气（含中气）按年预取：每 case 最多 3 次 Swiss 会话，其后命中 thread-local 缓存，
    // 避免 44 日 × 每日新建 Swiss 会话。
    for warm_year in [y - 1, y, y + 1] {
        let _ = terms_for(warm_year, &zone);
    }
    let mut days = Vec::with_capacity(38);
    let mut batch = NongliBatch::default();
    for i in 0..38 {
        let stamp = format_jdn(base_jd + i as f64, &zone, false);
        let (d, t) = stamp.split_once(' ').unwrap_or((stamp.as_str(), "12:00:00"));
        let mut day_args = args.clone();
        if let Some(obj) = day_args.as_object_mut() {
            obj.insert("date".into(), json!(d));
            obj.insert("time".into(), json!(t));
        }
        days.push(batch.record(&day_args, ad, &table)?);
    }
    let mut prev_days = Vec::with_capacity(6);
    // CalendarHelper calls getNongLiSeries a second time for the reverse list.
    let mut batch = NongliBatch::default();
    for i in 1..7 {
        let stamp = format_jdn(base_jd - i as f64, &zone, false);
        let (d, t) = stamp.split_once(' ').unwrap_or((stamp.as_str(), "12:00:00"));
        let mut day_args = args.clone();
        if let Some(obj) = day_args.as_object_mut() {
            obj.insert("date".into(), json!(d));
            obj.insert("time".into(), json!(t));
        }
        prev_days.push(batch.record(&day_args, ad, &table)?);
    }
    Ok(json!({ "days": days, "prevDays": prev_days }))
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    #[test]
    fn calendar_golden() {
        crate::goldens::assert_kind("calendar");
    }

    #[test]
    fn public_reform_month_retains_original_middle_solar_term() {
        let request = json!({"kind":"calendar","name":"calendar reform","params":{
            "date":"1582-10-01","time":"12:00:00","zone":"+08:00","latitude":0.0,
            "longitude":116.46666666666667,"gender":"male"
        }});
        let result = crate::calculate_legacy(&crate::validate(&request).unwrap()).unwrap();
        let day = &result["days"][13];
        assert_eq!(day["date"], "1582-10-24");
        assert_eq!(day["jieqi"], "霜降");
        assert_eq!(day["jieqiTime"], "1582-10-24 02:57:02");
        assert_eq!(day["jieqiJdn"].as_f64(), Some(2_299_169.289_608_611_3));
    }
}
