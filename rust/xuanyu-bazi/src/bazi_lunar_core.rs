#![allow(dead_code)]
//! Original lunar-javascript Solar/LunarYear/Lunar calendar arithmetic.
use super::shouxing;
use serde_json::{json, Value};

const J2000: f64 = 2451545.0;
use crate::bazi_lunar::{BRANCHES, STEMS};

pub(super) fn js_number_text(number: f64) -> String {
    if number == 0.0 {
        return "0".into();
    }
    if number.is_finite() && (number.abs() >= 1e21 || number.abs() < 1e-6) {
        let scientific = format!("{number:e}");
        let (mantissa, exponent) = scientific.split_once('e').unwrap();
        let exponent: i32 = exponent.parse().unwrap();
        format!(
            "{mantissa}e{}{exponent}",
            if exponent >= 0 { "+" } else { "" }
        )
    } else {
        number.to_string()
    }
}

#[derive(Clone, Copy, Debug, PartialEq, PartialOrd)]
pub(super) struct Solar {
    pub year: i32,
    pub month: i32,
    pub day: i32,
    pub hour: f64,
    pub minute: f64,
    pub second: f64,
}
impl Solar {
    pub fn new(
        year: i32,
        month: i32,
        day: i32,
        hour: f64,
        minute: f64,
        second: f64,
    ) -> Result<Self, String> {
        if year == 1582 && month == 10 && day > 4 && day < 15 {
            return Err(format!("wrong solar year {year} month {month} day {day}"));
        }
        if !(1..=12).contains(&month) {
            return Err(format!("wrong month {month}"));
        }
        if !(1..=31).contains(&day) {
            return Err(format!("wrong day {day}"));
        }
        if !(0.0..=23.0).contains(&hour) {
            return Err(format!("wrong hour {}", js_number_text(hour)));
        }
        if !(0.0..=59.0).contains(&minute) {
            return Err(format!("wrong minute {}", js_number_text(minute)));
        }
        if !(0.0..=59.0).contains(&second) {
            return Err(format!("wrong second {}", js_number_text(second)));
        }
        Ok(Self {
            year,
            month,
            day,
            hour,
            minute,
            second,
        })
    }
    pub fn parts(self) -> Value {
        json!({"year":self.year,"month":self.month,"day":self.day,"hour":self.hour,"minute":self.minute,"second":self.second})
    }
    fn clock_number(n: f64) -> String {
        format!("{}{}", if n < 10.0 { "0" } else { "" }, js_number_text(n))
    }
    pub fn hm(self) -> String {
        format!(
            "{}:{}",
            Self::clock_number(self.hour),
            Self::clock_number(self.minute)
        )
    }
    pub fn text(self) -> String {
        format!(
            "{} {}:{}",
            self.ymd(),
            self.hm(),
            Self::clock_number(self.second)
        )
    }
    pub fn ymd(self) -> String {
        let year = self.year.to_string();
        format!(
            "{}{}-{:02}-{:02}",
            "0".repeat(4usize.saturating_sub(year.len())),
            year,
            self.month,
            self.day
        )
    }
    pub fn date(self) -> Self {
        Self {
            hour: 0.0,
            minute: 0.0,
            second: 0.0,
            ..self
        }
    }
    pub fn jd(self) -> f64 {
        let mut y = self.year as f64;
        let mut m = self.month as f64;
        let d = self.day as f64 + ((self.second / 60.0 + self.minute) / 60.0 + self.hour) / 24.0;
        let g = y * 372.0 + m * 31.0 + d.floor() >= 588829.0;
        if m <= 2.0 {
            m += 12.0;
            y -= 1.0;
        }
        let n = if g {
            let c = (y / 100.0).floor();
            2.0 - c + (c / 4.0).floor()
        } else {
            0.0
        };
        (365.25 * (y + 4716.0)).floor() + (30.6001 * (m + 1.0)).floor() + d + n - 1524.5
    }
    pub fn from_jd(jd: f64) -> Result<Self, String> {
        let mut d = (jd + 0.5).floor();
        let mut f = jd + 0.5 - d;
        if d >= 2299161.0 {
            let c = ((d - 1867216.25) / 36524.25).floor();
            d += 1.0 + c - (c / 4.0).floor();
        }
        d += 1524.0;
        let mut year = ((d - 122.1) / 365.25).floor() as i32;
        d -= (365.25 * year as f64).floor();
        let mut month = (d / 30.601).floor() as i32;
        d -= (30.601 * month as f64).floor();
        let mut day = d as i32;
        if month > 13 {
            month -= 13;
            year -= 4715;
        } else {
            month -= 1;
            year -= 4716;
        }
        f *= 24.0;
        let mut hour = f.floor() as i32;
        f -= hour as f64;
        f *= 60.0;
        let mut minute = f.floor() as i32;
        f -= minute as f64;
        f *= 60.0;
        let mut second = (f + 0.5).floor() as i32;
        if second > 59 {
            second -= 60;
            minute += 1;
        }
        if minute > 59 {
            minute -= 60;
            hour += 1;
        }
        if hour > 23 {
            hour -= 24;
            day += 1;
        }
        Self::new(year, month, day, hour as f64, minute as f64, second as f64)
    }
    pub fn next(self, days: i32) -> Result<Self, String> {
        let (mut y, mut m, mut d) = (self.year, self.month, self.day);
        if y == 1582 && m == 10 && d > 4 {
            d -= 10;
        }
        if days > 0 {
            d += days;
            while d > days_of_month(y, m) {
                d -= days_of_month(y, m);
                m += 1;
                if m > 12 {
                    m = 1;
                    y += 1;
                }
            }
        } else if days < 0 {
            while d + days <= 0 {
                m -= 1;
                if m < 1 {
                    m = 12;
                    y -= 1;
                }
                d += days_of_month(y, m);
            }
            d += days;
        }
        if y == 1582 && m == 10 && d > 4 {
            d += 10;
        }
        Self::new(y, m, d, self.hour, self.minute, self.second)
    }
    pub fn shift_minutes(self, minutes: i32) -> Result<Self, String> {
        self.shift_seconds(i64::from(minutes) * 60)
    }
    pub fn shift_seconds(self, delta_seconds: i64) -> Result<Self, String> {
        let seconds = self.hour * 3600.0 + self.minute * 60.0 + self.second + delta_seconds as f64;
        let day_shift = (seconds / 86400.0).floor() as i32;
        let secs = seconds - day_shift as f64 * 86400.0;
        let date = if day_shift == 0 {
            self
        } else {
            self.next(day_shift)?
        };
        Self::new(
            date.year,
            date.month,
            date.day,
            (secs / 3600.0).floor(),
            (secs % 3600.0 / 60.0).floor(),
            secs % 60.0,
        )
    }
    pub fn next_year(self, years: i32) -> Result<Self, String> {
        let y = self.year + years;
        let mut d = self.day;
        if y == 1582 && self.month == 10 && d > 4 && d < 15 {
            d += 10;
        } else if self.month == 2 && d > 28 && !leap(y) {
            d = 28;
        }
        Self::new(y, self.month, d, self.hour, self.minute, self.second)
    }
    pub fn next_month(self, months: i32) -> Result<Self, String> {
        let total = self.month - 1 + months;
        let y = self.year + total.div_euclid(12);
        let m = total.rem_euclid(12) + 1;
        let mut d = self.day;
        if y == 1582 && m == 10 {
            if d > 4 && d < 15 {
                d += 10;
            }
        } else {
            d = d.min(days_of_month(y, m));
        }
        Self::new(y, m, d, self.hour, self.minute, self.second)
    }
    pub fn next_hour(self, hours: i32) -> Result<Self, String> {
        let h = self.hour + hours as f64;
        let n = if h < 0.0 { -1.0 } else { 1.0 };
        let mut hour = h.abs();
        let mut days = ((hour / 24.0).floor() * n) as i32;
        hour = (hour % 24.0) * n;
        if hour < 0.0 {
            hour += 24.0;
            days -= 1;
        }
        let date = self.next(days)?;
        Self::new(
            date.year,
            date.month,
            date.day,
            hour,
            date.minute,
            date.second,
        )
    }
    pub fn subtract(self, earlier: Self) -> i32 {
        let ordinal = |s: Self| {
            let mut days = s.day;
            for month in 1..s.month {
                days += days_of_month(s.year, month);
            }
            if s.year == 1582 && s.month == 10 && s.day >= 15 {
                days -= 10;
            }
            days
        };
        let (a, b, sign) = if self.year >= earlier.year {
            (earlier, self, 1)
        } else {
            (self, earlier, -1)
        };
        let mut days = ordinal(b) - ordinal(a);
        for year in a.year..b.year {
            days += if year == 1582 {
                355
            } else if leap(year) {
                366
            } else {
                365
            };
        }
        days * sign
    }
}
fn leap(year: i32) -> bool {
    if year < 1600 {
        year % 4 == 0
    } else {
        year % 4 == 0 && year % 100 != 0 || year % 400 == 0
    }
}
fn days_of_month(year: i32, month: i32) -> i32 {
    if year == 1582 && month == 10 {
        return 21;
    }
    match month {
        2 => {
            if leap(year) {
                29
            } else {
                28
            }
        }
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    }
}

#[derive(Clone)]
pub(super) struct Month {
    pub year: i32,
    pub month: i32,
    pub day_count: i32,
    pub first_jd: f64,
    pub index: i32,
}
impl Month {
    fn value(&self, first_instant: f64) -> Value {
        json!({"year":self.year,"month":self.month,"dayCount":self.day_count,"firstJd":self.first_jd,"firstInstant":first_instant,"index":self.index})
    }
}
#[cfg(test)]
thread_local! {
    pub(super) static LUNAR_YEAR_CONSTRUCTIONS: std::cell::RefCell<Vec<i32>> = const { std::cell::RefCell::new(Vec::new()) };
}

#[derive(Clone)]
pub(super) struct LunarYear {
    pub year: i32,
    pub months: Vec<Month>,
    pub term_jds: Vec<f64>,
}
impl LunarYear {
    pub fn new(year: i32) -> Self {
        #[cfg(test)]
        LUNAR_YEAR_CONSTRUCTIONS.with(|years| years.borrow_mut().push(year));
        let t = shouxing::tables();
        let mut jd = ((year as f64 - 2000.0) * 365.2422 + 180.0).floor();
        let mut w = ((jd - 355.0 + 183.0) / 365.2422).floor() * 365.2422 + 355.0;
        if shouxing::calc_qi(w) > jd {
            w -= 365.2422;
        }
        let jq: Vec<f64> = (0..26)
            .map(|i| shouxing::calc_qi(w + 15.2184 * i as f64))
            .collect();
        let mut term_jds = Vec::with_capacity(t.terms.len());
        for i in 0..t.terms.len() {
            jd = if i == 0 {
                shouxing::qi_accurate2(jq[0] - 15.2184)
            } else if i <= 26 {
                shouxing::qi_accurate2(jq[i - 1])
            } else {
                shouxing::qi_accurate2(jq[25] + 15.2184 * (i - 26) as f64)
            };
            term_jds.push(jd + J2000);
        }
        w = shouxing::calc_shuo(jq[0]);
        if w > jq[0] {
            w -= 29.53;
        }
        let hs: Vec<f64> = (0..16)
            .map(|i| shouxing::calc_shuo(w + 29.5306 * i as f64))
            .collect();
        let leap_index = if t.leap_11.contains(&year) {
            13
        } else if t.leap_12.contains(&year) {
            14
        } else if hs[13] <= jq[24] {
            let mut i = 1;
            while hs[i + 1] > jq[2 * i] && i < 13 {
                i += 1;
            }
            i
        } else {
            16
        };
        let ymc = [11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
        let mut fm = -1;
        let mut index = -1;
        let mut y = year - 1;
        let mut months = Vec::with_capacity(15);
        for i in 0..15 {
            let dm = hs[i] + J2000;
            let v2 = i - usize::from(i >= leap_index);
            let mut mc = ymc[v2 % 12];
            if (1724360.0..1729794.0).contains(&dm) || (1807724.0..1808699.0).contains(&dm) {
                mc = ymc[(v2 + 1) % 12];
            } else if dm == 1729794.0 || dm == 1808699.0 {
                mc = 12;
            }
            if fm == -1 {
                fm = mc;
                index = mc;
            }
            if mc < fm {
                y += 1;
                index = 1;
            }
            fm = mc;
            if i == leap_index {
                mc = -mc;
            } else if dm == 1729794.0 || dm == 1808699.0 {
                mc = -11;
            }
            months.push(Month {
                year: y,
                month: mc,
                day_count: (hs[i + 1] - hs[i]).floor() as i32,
                first_jd: dm,
                index,
            });
            index += 1;
        }
        Self { year, months, term_jds }
    }

    pub fn value(&self) -> Value {
        // 农历月表需要按 astropy NongLi.compute 的东八区种子链返回合朔瞬时。
        // 盘面推算和流年仅用月首日期，在序列化农历月表时才计算这组瞬时。
        let instants = shouxing::new_moon_series(self.year, 8.0);
        // 对齐：两个序列都按时间升序，取使「firstInstant 距 firstJd-0.5（当地零点附近）最近」的
        // 整体偏移 k，再按下标对位（逐个最近邻会因个别 firstJd 差一天而错位）。
        let mut best_offset = 0usize;
        let mut best_cost = f64::INFINITY;
        if instants.len() >= self.months.len() {
            for offset in 0..=(instants.len() - self.months.len()) {
                let mut cost = 0.0;
                for (position, month) in self.months.iter().enumerate() {
                    cost += (instants[position + offset] - (month.first_jd - 0.5)).abs();
                }
                if cost < best_cost {
                    best_cost = cost;
                    best_offset = offset;
                }
            }
        }
        let months: Vec<_> = self.months.iter().enumerate().map(|(position, month)| {
            month.value(instants.get(position + best_offset).copied().unwrap_or(0.0))
        }).collect();
        json!({"year":self.year,"months":months,"jieQiJd":self.term_jds})
    }
}

#[derive(Clone)]
pub(super) struct Term {
    pub index: usize,
    pub solar: Solar,
}
impl Term {
    pub fn name(&self) -> &str {
        match self.index {
            0 => "大雪",
            25 => "冬至",
            26 => "小寒",
            27 => "大寒",
            28 => "立春",
            29 => "雨水",
            30 => "惊蛰",
            _ => &shouxing::tables().terms[self.index],
        }
    }
    pub fn jie(&self) -> bool {
        self.index % 2 == 0
    }
    pub fn value(&self) -> Value {
        json!({"name":self.name(),"jd":self.solar.jd(),"time":self.solar.text(),"jie":self.jie(),"qi":!self.jie()})
    }
    pub fn shifted(&self, minutes: i32) -> Result<Self, String> {
        self.shifted_seconds(i64::from(minutes) * 60)
    }
    pub fn shifted_seconds(&self, seconds: i64) -> Result<Self, String> {
        Ok(Self {
            index: self.index,
            solar: self.solar.shift_seconds(seconds)?,
        })
    }
}

#[derive(Clone)]
pub(super) struct Lunar {
    pub year: i32,
    pub month: i32,
    pub day: i32,
    pub month_info: Month,
    pub solar: Solar,
    pub terms: Vec<Term>,
    pub year_cycle: i32,
    pub year_lichun_cycle: i32,
    pub year_exact_cycle: i32,
    pub month_exact_cycle: i32,
    pub day_cycle: i32,
    pub day_exact_cycle: i32,
    pub time_cycle: i32,
}
pub(super) fn ganzi(index: i32) -> String {
    let index = index.rem_euclid(60) as usize;
    format!("{}{}", STEMS[index % 10], BRANCHES[index % 12])
}
pub(super) fn pillar(stem: i32, branch: i32) -> i32 {
    (0..60)
        .find(|i| i % 10 == stem.rem_euclid(10) && i % 12 == branch.rem_euclid(12))
        .expect("source legal GanZi pair")
}
pub(super) fn time_zhi_text(hm: &str) -> i32 {
    let hm = &hm[..hm.len().min(5)];
    for (index, hour) in (1..22).step_by(2).enumerate() {
        if hm >= format!("{hour:02}:00").as_str() && hm <= format!("{:02}:59", hour + 1).as_str() {
            return index as i32 + 1;
        }
    }
    0
}
impl Lunar {
    pub fn new(solar: Solar) -> Result<Self, String> {
        let ly = LunarYear::new(solar.year);
        Self::with_year(solar, &ly)
    }

    pub(super) fn with_year(solar: Solar, ly: &LunarYear) -> Result<Self, String> {
        debug_assert_eq!(solar.year, ly.year);
        let mut found = None;
        for m in &ly.months {
            let days = solar.subtract(Solar::from_jd(m.first_jd)?);
            if days < m.day_count {
                found = Some((m.clone(), days + 1));
                break;
            }
        }
        let (month_info, day) = found.ok_or("Lunar month does not contain birth")?;
        let year = month_info.year;
        let month = month_info.month;
        let terms: Vec<Term> = ly
            .term_jds
            .iter()
            .enumerate()
            .map(|(index, jd)| {
                Ok(Term {
                    index,
                    solar: Solar::from_jd(*jd)?,
                })
            })
            .collect::<Result<_, String>>()?;
        let year_cycle = (year - 4).rem_euclid(60);
        let lichun = if terms[4].solar.year == solar.year {
            &terms[4]
        } else {
            &terms[28]
        };
        let adjustment = |day_only: bool| {
            // Original library compares padded date strings. Its 9999→10000
            // boundary behavior must remain explicit in the UI compatibility
            // layer; tuple chronology is different at that boundary.
            let before = if day_only {
                solar.ymd() < lichun.solar.ymd()
            } else {
                solar.text() < lichun.solar.text()
            };
            if year == solar.year && before {
                -1
            } else if year < solar.year && !before {
                1
            } else {
                0
            }
        };
        let year_lichun_cycle = (year_cycle + adjustment(true)).rem_euclid(60);
        let year_exact_cycle = (year_cycle + adjustment(false)).rem_euclid(60);
        let month_pillar = |day_only: bool, year_index: i32| {
            let mut start: Option<String> = None;
            let mut index = -3;
            for i in (0..terms.len()).step_by(2) {
                let time = if day_only { solar.ymd() } else { solar.text() };
                let end = if day_only {
                    terms[i].solar.ymd()
                } else {
                    terms[i].solar.text()
                };
                let stime = start.unwrap_or_else(|| time.clone());
                if time >= stime && time < end {
                    break;
                }
                start = Some(end);
                index += 1;
            }
            let offset = (((year_index % 10 + i32::from(index < 0)) % 5 + 1) * 2) % 10;
            pillar(
                ((if index < 0 { index + 10 } else { index }) + offset) % 10,
                ((if index < 0 { index + 12 } else { index }) + 2) % 12,
            )
        };
        let month_exact_cycle = month_pillar(false, year_exact_cycle);
        let noon = Solar {
            hour: 12.0,
            minute: 0.0,
            second: 0.0,
            ..solar
        };
        let offset = noon.jd().floor() as i32 - 11;
        let day_cycle = offset.rem_euclid(60);
        let hm = solar.hm();
        let day_exact_cycle = (day_cycle
            + i32::from(hm.as_str() >= "23:00" && hm.as_str() <= "23:59"))
        .rem_euclid(60);
        let time_zhi = time_zhi_text(&hm);
        let time_cycle = pillar(day_exact_cycle % 5 * 2 + time_zhi, time_zhi);
        Ok(Self {
            year,
            month,
            day,
            month_info,
            solar,
            terms,
            year_cycle,
            year_lichun_cycle,
            year_exact_cycle,
            month_exact_cycle,
            day_cycle,
            day_exact_cycle,
            time_cycle,
        })
    }
    pub fn near(&self, forward: bool, jie_only: bool, whole_day: bool) -> Option<Term> {
        let today = if whole_day {
            self.solar.ymd()
        } else {
            self.solar.text()
        };
        self.terms
            .iter()
            .filter(|t| !jie_only || t.jie())
            .filter(|t| {
                let time = if whole_day {
                    t.solar.ymd()
                } else {
                    t.solar.text()
                };
                if forward {
                    time > today
                } else {
                    time <= today
                }
            })
            .min_by(|a, b| {
                let (a, b) = if whole_day {
                    (a.solar.ymd(), b.solar.ymd())
                } else {
                    (a.solar.text(), b.solar.text())
                };
                let ordering = a.cmp(&b);
                if forward {
                    ordering
                } else {
                    ordering.reverse()
                }
            })
            .cloned()
    }
    pub fn value(&self) -> Value {
        json!({"year":self.year,"month":self.month,"day":self.day})
    }
}
