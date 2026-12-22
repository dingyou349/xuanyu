//! 旧 `NongLi.jieqi/jieqiTime/jieqiJdn` 的「出生日恰逢节气」判定。
//!
//! 旧核心在 `NongliHelper.getNongli` 里查 `jieqiYearData.byDate.get(date)`：出生**真太阳时日期**
//! 落在某节气当天就写入 `jieqi/jieqiTime/jieqiJdn`（`NongliHelper.java:661-667`）。
//!
//! 节气时刻统一复用共享层 `xuanyu_bazi::traditional_solar_terms::compute_solar_terms`
//! （Swiss 2.10.03，与本 crate 的 `ephemeris` 同源同版本），**按年取表并缓存**，
//! 避免逐案重建 ephemeris 会话（会话有进程级互斥锁）。
//! 时刻格式化沿用旧 `JdnHelper.getDateFromJdn` 的 `floor` 秒口径（已在 b03 `23:18:44` 逐秒验证）。

use serde_json::Value;
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

/// 时区字符串（`+10:00` / `-05:30`）→ 小时数。
pub fn zone_hours(zone: &str) -> f64 {
    let (sym, rest) = match zone.strip_prefix('-') {
        Some(rest) => (-1.0, rest),
        None => (1.0, zone.strip_prefix('+').unwrap_or(zone)),
    };
    let mut parts = rest.split(':');
    let h: f64 = parts.next().and_then(|v| v.parse().ok()).unwrap_or(0.0);
    let m: f64 = parts.next().and_then(|v| v.parse().ok()).unwrap_or(0.0);
    sym * (h + m / 60.0)
}

/// 儒略日 → (年, 月, 日, 时, 分, 秒)。秒按 **floor**（旧格式化服务为截断，非四舍五入）。
pub fn jd_to_parts(jd: f64) -> (i64, i64, i64, i64, i64, i64) {
    let j = jd + 0.5;
    let mut z = j.floor() as i64;
    let frac = j - z as f64;
    let mut total = (frac * 86400.0).floor() as i64;
    if total >= 86400 {
        total -= 86400;
        z += 1;
    }
    let alpha = ((4 * (z - 1867216) - 1) as f64 / 146097.0).floor() as i64;
    let a = z + 1 + alpha - alpha / 4;
    let b = a + 1524;
    let c = ((b as f64 - 122.1) / 365.25).floor() as i64;
    let d = (365.25 * c as f64).floor() as i64;
    let e = ((b - d) as f64 / 30.6001).floor() as i64;
    let day = b - d - (30.6001 * e as f64).floor() as i64;
    let month = if e < 14 { e - 1 } else { e - 13 };
    let year = if month > 2 { c - 4716 } else { c - 4715 };
    (year, month, day, total / 3600, (total % 3600) / 60, total % 60)
}

/// 一年的 24 节气：(名称, 儒略日)，按 `(year, zone)` 缓存（每年只建一次 ephemeris 会话）。
fn year_terms(year: i32, zone: &str) -> Result<Vec<(String, f64, String)>, String> {
    static CACHE: OnceLock<Mutex<HashMap<(i32, String), Vec<(String, f64, String)>>>> = OnceLock::new();
    let cache = CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    let key = (year, zone.to_string());
    if let Ok(guard) = cache.lock() {
        if let Some(hit) = guard.get(&key) {
            return Ok(hit.clone());
        }
    }
    let params = serde_json::json!({ "year": year, "zone": zone });
    let value: Value = xuanyu_bazi::traditional_solar_terms::compute_solar_terms(&params)?;
    let terms = value
        .pointer("/fenzhi/terms")
        .and_then(Value::as_array)
        .ok_or_else(|| "jieqi: compute_solar_terms 未返回 terms".to_string())?;
    let mut list = Vec::with_capacity(terms.len());
    for term in terms {
        let name = term
            .get("jieqi")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();
        let jd = term.get("jd").and_then(Value::as_f64).unwrap_or(f64::NAN);
        // 共享层给的 `time` 已是「命盘时区 + 半秒进位」的字符串，与旧服务 `getJdnDate` 一致；
        // 直接沿用，避免我方再格式化引入 1 秒差（b08 夏至：金标 06:51:00）。
        let time = term
            .get("time")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();
        if !name.is_empty() && jd.is_finite() {
            list.push((name, jd, time));
        }
    }
    if let Ok(mut guard) = cache.lock() {
        guard.insert(key, list.clone());
    }
    Ok(list)
}

/// 归一化民用历日期串为 `(年, 月, 日)` 数值键，避免公元前或三位年份前导零差异导致查表漏命中。
fn civil_day_key(raw: &str) -> Option<(i64, u32, u32)> {
    let date_part = raw.trim().split_whitespace().next()?;
    let (neg, rest) = match date_part.strip_prefix('-') {
        Some(tail) => (true, tail),
        None => (false, date_part.strip_prefix('+').unwrap_or(date_part)),
    };
    let mut parts = rest.split(|c| c == '-' || c == '/');
    let y: i64 = parts.next()?.parse().ok()?;
    let m: u32 = parts.next()?.parse().ok()?;
    let d: u32 = parts.next()?.parse().ok()?;
    Some((if neg { -y.abs() } else { y }, m, d))
}

/// 找「真太阳时日期 == 节气当地日期」的那一个，返回 `(节气名, "YYYY-MM-DD HH:MM:SS", 儒略日)`。
/// `years` 通常传 `[birth_year-1, birth_year, birth_year+1]` 以覆盖跨年节气。
pub fn term_on_date(years: &[i32], zone: &str, solar_date: &str) -> Option<(String, String, f64)> {
    let target_key = civil_day_key(solar_date);
    for year in years {
        let Ok(terms) = year_terms(*year, zone) else {
            continue;
        };
        for (name, jd, stamp) in terms.iter() {
            let matched = match (target_key, civil_day_key(stamp)) {
                (Some(a), Some(b)) => a == b,
                _ => stamp.get(0..10) == Some(solar_date),
            };
            if !matched {
                continue;
            }
            return Some((name.clone(), stamp.clone(), *jd));
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn jd_parts_truncates_seconds_like_legacy_formatter() {
        // 1984-02-04 23:18:44 (+08:00) 立春：`jd_to_parts` 的输入是「已加时区偏移的儒略日」，
        // 秒为截断（不是四舍五入），与旧 `JdnHelper.getDateFromJdn` 口径一致。
        let jd = crate::shared_bazi::date_num("1984-02-04 23:18:44", "+08:00");
        let (y, m, d, h, mi, s) = jd_to_parts(jd + zone_hours("+08:00") / 24.0);
        assert_eq!((y, m, d, h, mi, s), (1984, 2, 4, 23, 18, 44));
    }

    #[test]
    fn zone_hours_parses_offsets() {
        assert_eq!(zone_hours("+10:00"), 10.0);
        assert_eq!(zone_hours("-05:30"), -5.5);
        assert_eq!(zone_hours("+08:00"), 8.0);
    }

    #[test]
    fn shared_solar_terms_hit_golden_summer_solstice() {
        // 金标 b08（zone +10:00）：2024 夏至当地时刻 2024-06-21 06:51:00，jdn 2460482.368748979
        let got = term_on_date(&[2024], "+10:00", "2024-06-21");
        let (name, stamp, jd) = got.expect("夏至 should be found on 2024-06-21 for +10:00");
        assert_eq!(name, "夏至");
        assert_eq!(stamp, "2024-06-21 06:51:00");
        assert!((jd - 2460482.368748979).abs() < 1e-9, "jd={jd}");
    }
}
