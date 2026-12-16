//! Civil-label carrier for Qimen day/term arithmetic. Historical years have no
//! year zero; ordinals stay continuous across the Julian/Gregorian reform.
use chrono::Duration;
use xuanyu_ephe::civil_calendar as civil;
use std::ops::{Add, AddAssign, Sub};
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Date(i64);
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct DateTime(i64);
impl Date {
    pub fn parse(text: &str) -> Option<Self> {
        let normalized = if text.contains('/') || text.trim_start_matches('-').contains('-') {
            text.to_string()
        } else {
            if text.len() < 5
                || !text
                    .trim_start_matches('-')
                    .bytes()
                    .all(|b| b.is_ascii_digit())
            {
                return None;
            }
            let p = text.len() - 4;
            format!("{}-{}-{}", &text[..p], &text[p..p + 2], &text[p + 2..])
        };
        let (ay, m, d) = civil::parse_date(&normalized, 1).ok()?;
        let y = civil::display_year(ay);
        civil::ymd_valid(y, m, d).then(|| Self((civil::julday(ay, m, d, 0.) + 0.5).floor() as i64))
    }
    pub fn year(self) -> i32 {
        civil::display_year(civil::revjul(self.0 as f64 - 0.5).0)
    }
    pub fn month(self) -> u32 {
        civil::revjul(self.0 as f64 - 0.5).1
    }
    pub fn num_days_from_ce(self) -> i64 {
        self.0
    }
    pub fn text(self) -> String {
        let (y, m, d, _) = civil::revjul(self.0 as f64 - 0.5);
        civil::format_display_date(civil::display_year(y), m, d, '-')
    }
}
impl DateTime {
    pub fn parse(text: &str) -> Option<Self> {
        let mut p = text.split_whitespace();
        let date = Date::parse(p.next()?)?;
        let t = p
            .next()?
            .split(':')
            .map(str::parse::<i64>)
            .collect::<Result<Vec<_>, _>>()
            .ok()?;
        let (h, m, s) = (*t.first()?, *t.get(1)?, *t.get(2).unwrap_or(&0));
        if !(0..24).contains(&h) || !(0..60).contains(&m) || !(0..60).contains(&s) {
            return None;
        }
        Some(Self(date.0 * 86400 + h * 3600 + m * 60 + s))
    }
    pub fn year(self) -> i32 {
        self.date().year()
    }
    pub fn hour(self) -> u32 {
        (self.0.rem_euclid(86400) / 3600) as u32
    }
    pub fn minute(self) -> u32 {
        (self.0.rem_euclid(3600) / 60) as u32
    }
    pub fn start_of_minute(self) -> Self {
        Self(self.0 - self.0.rem_euclid(60))
    }
    pub fn date(self) -> Date {
        Date(self.0.div_euclid(86400))
    }
}
impl Add<Duration> for Date {
    type Output = Self;
    fn add(self, d: Duration) -> Self {
        Self(self.0 + d.num_days())
    }
}
impl Sub<Duration> for Date {
    type Output = Self;
    fn sub(self, d: Duration) -> Self {
        Self(self.0 - d.num_days())
    }
}
impl AddAssign<Duration> for Date {
    fn add_assign(&mut self, d: Duration) {
        self.0 += d.num_days();
    }
}
impl Sub for DateTime {
    type Output = Duration;
    fn sub(self, r: Self) -> Duration {
        Duration::seconds(self.0 - r.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn continuous_civil_arithmetic_skips_reform_gap_and_year_zero() {
        assert_eq!(
            (Date::parse("1582-10-04").unwrap() + Duration::days(1)).text(),
            "1582-10-15"
        );
        assert_eq!(
            (Date::parse("-0001-12-31").unwrap() + Duration::days(1)).text(),
            "0001-01-01"
        );
        assert_eq!(
            (DateTime::parse("1582-10-15 12:00:00").unwrap()
                - DateTime::parse("1582-10-04 12:00:00").unwrap())
            .num_days(),
            1
        );
    }
    #[test]
    fn compact_source_keys_and_invalid_native_dates_are_checked() {
        assert_eq!(Date::parse("15000229"), Date::parse("1500-02-29"));
        assert_eq!(Date::parse("-00440315"), Date::parse("-0044-03-15"));
        for bad in ["你好", "2026ab29", "0000-01-01", "1582-10-10", "1900-02-29"] {
            assert_eq!(Date::parse(bad), None, "{bad}")
        }
    }
}
