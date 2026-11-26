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
    if let Some(obj) = args.as_object_mut() {
        obj.insert("time".into(), json!("12:00:00"));
        obj.insert("lat".into(), json!("0n00"));
        obj.insert("after23NewDay".into(), json!(false));
        obj.insert("lateZiHourUseNextDay".into(), json!(true));
        obj.insert("timeAlg".into(), json!(0));
        obj.insert("gender".into(), json!(true));
    }
    let ad = args.get("ad").and_then(Value::as_i64).unwrap_or(1);
    let (y, m, _d) = split_ymd(&date).ok_or(ContractError::InvalidInput)?;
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
    #[test]
    fn calendar_golden() {
        crate::goldens::assert_kind("calendar");
    }
}
