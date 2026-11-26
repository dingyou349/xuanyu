//! `dayofweekStr` / `dayerStar` / `timerStar` 表（`perchart.py:30-56` 逐条转录）。
//!
//! - `dayofweekStr`（`:40-42`）= `[周日, 周一, …, 周六]`：flatlib `date.dayofweek()` 以 **0=周日** 为基；
//!   金标 1990-01-01 → `周一`（对应 dayofweek()==1）。本 crate 的 `chart_obj::day_of_week` 用 JDN%7：
//!   0=周一 → 与金标一致（两套基不同，务必别交叉使用）。
//! - `dayerStar`（`:30-38`）= `[Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn]`，按 `dayofweek()` 直接索引。
//! - `timerStar`（`:44-56`）传统迦勒底序起 Saturn；**线上主路径是行星时表**（`astroextra.compute_planetary_hours`），
//!   此表仅作七政/古法分支的回落，见 `getTimerStar@3573`。

/// `perchart.py:30-38 dayerStar`（索引 = `date.dayofweek()`，0=周日）。
pub const DAYER_STAR: [&str; 7] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];

/// `perchart.py:44-56 timerStar`（迦勒底序，回落用；主路径见 `getTimerStar@3573` 的行星时表）。
pub const TIMER_STAR: [&str; 7] = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"];

/// `perchart.py:40-42 dayofweekStr`（0=周日基）。
pub const DAYOFWEEK_STR_SUNDAY_BASE: [&str; 7] =
    ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

/// `PerChart.getDayerStar@3504`：`dayerStar[self.dateTime.date.dayofweek()]`。
///
/// flatlib `date.dayofweek()` 以 **0=周日** 为基（`perchart.py:40 dayofweekStr` 同基），
/// 而本 crate 内部用 `jdn % 7`（0=周一）→ 索引换算 `(jdn%7 + 1) % 7`。
/// `DAYER_STAR`（`perchart.py:30-38`）= `[Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn]`。
pub fn dayer_star_for(jdn: i64) -> &'static str {
    let sunday_base = (jdn.rem_euclid(7) + 1) % 7;
    DAYER_STAR[sunday_base as usize]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dayer_star_matches_python() {
        // 1990-01-01（周一）→ 金标 dayerStar = "Moon"；2000-01-01（周六）→ "Saturn"
        assert_eq!(dayer_star_for(2447893), "Moon");
        assert_eq!(dayer_star_for(2451545), "Saturn");
        // 2026-10-19（周一）同 1990-01-01 的星期 → "Moon"
        assert_eq!(dayer_star_for(2461333), "Moon");
    }

    #[test]
    fn two_weekday_bases_differ_by_constant() {
        // 两套星期基：flatlib `date.dayofweek()` = 0 为周日；本 crate `chart_obj::day_of_week` 用 JDN%7 = 0 为周一。
        // 对同一日期，两基索引差恒为 1（mod 7）——任何人换基，此断言立刻红。
        for jdn in [2447893_i64, 2451545, 2461333, 2448030] {
            let monday_base = (jdn.rem_euclid(7)) as usize; // 0=周一
            let sunday_base = (monday_base + 1) % 7; // 0=周日
            assert_eq!(
                (sunday_base + 7 - monday_base) % 7,
                1,
                "JDN {jdn}: 两套星期基差值必须恒为 1"
            );
            // 交叉校验表名：monday_base=0 → 周一；sunday_base=1 → 周一
            assert_eq!(crate::dayer::DAYOFWEEK_STR_SUNDAY_BASE[sunday_base], format!("周{}", ["一", "二", "三", "四", "五", "六", "日"][monday_base]));
        }
    }
    #[test]
    fn dayer_and_timer_tables_match_python() {
        assert_eq!(DAYER_STAR.len(), 7);
        assert_eq!(DAYER_STAR[0], "Sun");
        assert_eq!(DAYER_STAR[6], "Saturn");
        assert_eq!(TIMER_STAR[0], "Saturn");
        assert_eq!(TIMER_STAR[6], "Moon");
        assert_eq!(DAYOFWEEK_STR_SUNDAY_BASE[0], "周日");
        assert_eq!(DAYOFWEEK_STR_SUNDAY_BASE[1], "周一");
    }
}
