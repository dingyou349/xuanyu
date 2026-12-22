//! 策天十八飛星「完整命盤」組裝層。
//!
//! 逐函數移植原版 `astropy/astrostudy/cetian_ziwei.py::compute_cetian_ziwei_chart`
//! 的組裝邏輯，但**不偽造農曆/節氣天文換算**：
//! - 農曆年月日、時辰、性別必須由呼叫方提供已核實真值；
//! - 節氣可由已核實節氣名或太陽黃經輸入（太陽黃經按原版 `_get_solar_term`
//!   的 24 節氣黃經最近距離法判定）；
//! - 未提供的段落在 `missing_sections` 中逐項標記「未取數」，不生成近似盤。
//!
//! 安星、四化、飛化、格局、十二宮、亮度、大限等全部復用
//! `crate::cetian_natal` 中已逐字移植的原版 leaf 函數。
//!
//! 公曆輸入路徑：
//! - 只有 `lunar_year/lunar_month/lunar_day` **三者全缺**時才嘗試；任一 lunar_*
//!   出現即走已核實外部農曆路徑，不與公曆混算。
//! - 公曆日期接受 `year/month/day` 或 `date`（YYYY-MM-DD），時刻接受
//!   `hour/minute` 或 `time`（HH:MM[:SS]），時區接受 `timezone` 或 `zone`，
//!   經緯度接受 `latitude/longitude` 或 `lat/lon`；`date` 優先於年月日，
//!   `timezone` 優先於 `zone`。
//! - 修正農曆在 1900–2050 年使用已對拍的 `compute_ui_calendar`；其餘民用日期
//!   查原版 sxtwl 逐日記錄。kentang 的 classic 選項復現原版朔望月舊法。
//!   節氣優先序為 `solar_term` > `sun_longitude` > Swiss 視黃經最近節氣。
//! - 缺經緯度、非法時區、星歷不可用或換算失敗時保持未取數並寫入 `missing_sections`。

use crate::cetian_natal;
use xuanyu_ephe::{civil_calendar, EphemerisSession, SPEED};
use serde_json::{json, Map, Value};

const EARTHLY_BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];
const HEAVENLY_STEMS: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const LUNAR_MONTH_NAMES: [&str; 12] = [
    "正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月",
    "十二月",
];
const HOUR_BRANCH_NAMES: [&str; 12] = [
    "子時(23-01)",
    "丑時(01-03)",
    "寅時(03-05)",
    "卯時(05-07)",
    "辰時(07-09)",
    "巳時(09-11)",
    "午時(11-13)",
    "未時(13-15)",
    "申時(15-17)",
    "酉時(17-19)",
    "戌時(19-21)",
    "亥時(21-23)",
];
const WU_XING_JU_NAMES: [(i64, &str); 5] = [
    (2, "水二局"),
    (3, "木三局"),
    (4, "金四局"),
    (5, "土五局"),
    (6, "火六局"),
];

/// 原版 CETIAN_SOLAR_TERMS 的插入順序與黃經。
const CETIAN_SOLAR_TERMS: [(&str, f64); 24] = [
    ("立春", 315.0),
    ("雨水", 330.0),
    ("驚蟄", 345.0),
    ("春分", 0.0),
    ("清明", 15.0),
    ("穀雨", 30.0),
    ("立夏", 45.0),
    ("小滿", 60.0),
    ("芒種", 75.0),
    ("夏至", 90.0),
    ("小暑", 105.0),
    ("大暑", 120.0),
    ("立秋", 135.0),
    ("處暑", 150.0),
    ("白露", 165.0),
    ("秋分", 180.0),
    ("寒露", 195.0),
    ("霜降", 210.0),
    ("立冬", 225.0),
    ("小雪", 240.0),
    ("大雪", 255.0),
    ("冬至", 270.0),
    ("小寒", 285.0),
    ("大寒", 300.0),
];

/// 原版 CLASSIC_SOLAR_POEM，僅舊南派嫁接法回顯。
const CLASSIC_SOLAR_POEM: [(&str, &str); 24] = [
    ("立春", "春始，紫微星得令"),
    ("雨水", "水潤，天壽星增輝"),
    ("驚蟄", "雷動，天刑星活躍"),
    ("春分", "晝夜均，諸星平衡"),
    ("清明", "天清，文昌星得力"),
    ("穀雨", "雨生，天福星蔭庇"),
    ("立夏", "夏始，紅鸞星當旺"),
    ("小滿", "陽盛，天貫星通達"),
    ("芒種", "種收，天祿星聚財"),
    ("夏至", "陽極，天貴星顯達"),
    ("小暑", "暑起，天姚星躁動"),
    ("大暑", "暑盛，天空星虛耗"),
    ("立秋", "秋始，天庫星收藏"),
    ("處暑", "暑退，天印星安穩"),
    ("白露", "露凝，天虛星清冷"),
    ("秋分", "晝夜均，諸星平衡"),
    ("寒露", "寒起，天哭星感傷"),
    ("霜降", "霜至，天刃星肅殺"),
    ("立冬", "冬始，天異星潛藏"),
    ("小雪", "雪初，天杖星沉穩"),
    ("大雪", "雪盛，天壽星寧靜"),
    ("冬至", "陰極，紫微星轉運"),
    ("小寒", "寒甚，毛頭星堅守"),
    ("大寒", "極寒，天空星蟄伏"),
];

fn ix(v: i64) -> i64 {
    v.rem_euclid(12)
}

fn int_field(p: &Value, key: &str, min: i64, max: i64) -> Result<Option<i64>, String> {
    match p.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(v) => {
            let n = v
                .as_i64()
                .ok_or_else(|| format!("{key} must be integral"))?;
            if n < min || n > max {
                return Err(format!("{key} must be within {min}..{max}"));
            }
            Ok(Some(n))
        }
    }
}

fn float_field(p: &Value, key: &str, min: f64, max: f64) -> Result<Option<f64>, String> {
    match p.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(v) => {
            let n = v
                .as_f64()
                .ok_or_else(|| format!("{key} must be numeric"))?;
            if !n.is_finite() || n < min || n > max {
                return Err(format!("{key} must be finite within {min}..{max}"));
            }
            Ok(Some(n))
        }
    }
}

fn bool_field(p: &Value, key: &str) -> Result<Option<bool>, String> {
    match p.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(v) => v
            .as_bool()
            .map(Some)
            .ok_or_else(|| format!("{key} must be boolean")),
    }
}

fn option_field<'a>(
    p: &'a Value,
    key: &str,
    default: &'static str,
    allowed: &[&str],
) -> Result<&'a str, String> {
    let value = match p.get(key) {
        None | Some(Value::Null) => default,
        Some(Value::String(s)) => s.as_str(),
        Some(_) => return Err(format!("{key} must be a string")),
    };
    if !allowed.contains(&value) {
        return Err(format!("{key} must be one of {allowed:?}"));
    }
    Ok(value)
}

/// 原版 `_get_hour_branch`，用於呼叫方只提供鐘錶時間時推導時支。
fn hour_branch_from_clock(hour: i64, minute: i64) -> i64 {
    let total = hour * 60 + minute;
    if total < 60 || total >= 23 * 60 {
        0
    } else {
        (total + 60) / 120
    }
}

/// 原版 `swe.julday(year, month, day, decimal_hour)`（GREG_CAL）的等價算式。
fn julian_day(year: i64, month: i64, day: i64, decimal_hour: f64) -> f64 {
    let (mut y, mut m) = (year as f64, month as f64);
    if m <= 2.0 {
        y -= 1.0;
        m += 12.0;
    }
    let a = (y / 100.0).floor();
    let b = 2.0 - a + (a / 4.0).floor();
    (365.25 * (y + 4716.0)).floor() + (30.6001 * (m + 1.0)).floor() + day as f64 + b - 1524.5
        + decimal_hour / 24.0
}

/// 公历输入路径的已验证年域。原版 sxtwl 与 lunar-javascript 的农历换算是两套
/// 独立实现；本模块只在逐日对拍通过的 1900–2050 内启用公历→农历换算。
const GREGORIAN_LUNAR_MIN_YEAR: i64 = 1900;
const GREGORIAN_LUNAR_MAX_YEAR: i64 = 2050;

// Source sxtwl 2.0.7 fromSolar getters, recorded and replayed for every valid
// civil day in 1..=3003; see the companion JSON and recorder for provenance.
fn sxtwl_positive() -> &'static [u8] {
    xuanyu_ephe::pack_bytes!(
        "shusuan",
        "backend-cetian-sxtwl-positive-domain.bin",
        "../resources/backend-cetian-sxtwl-positive-domain.bin"
    )
}

fn sxtwl_positive_date(year: i32, month: u32, day: u32) -> Result<(i64, i64, i64, bool), String> {
    if !(1..=3003).contains(&year) {
        return Err("策天 sxtwl 正年源历表仅覆盖 1–3003 年".into());
    }
    let sxtwl_positive = sxtwl_positive();
    if sxtwl_positive.get(..6) != Some(&b"SXLU\x02\0"[..]) {
        return Err("策天 sxtwl 源历表格式无效".into());
    }
    let read_i32 = |offset: usize| -> Result<i32, String> {
        let bytes = sxtwl_positive.get(offset..offset + 4).ok_or("策天 sxtwl 源历表截断")?;
        Ok(i32::from_le_bytes(bytes.try_into().map_err(|_| "策天 sxtwl 源历表截断")?))
    };
    let count = u32::from_le_bytes(
        sxtwl_positive.get(6..10).ok_or("策天 sxtwl 源历表截断")?
            .try_into().map_err(|_| "策天 sxtwl 源历表截断")?,
    ) as usize;
    if 10usize.checked_add(count.checked_mul(15).ok_or("策天 sxtwl 源历表长度无效")?)
        != Some(sxtwl_positive.len())
    {
        return Err("策天 sxtwl 源历表长度无效".into());
    }
    let target = (civil_calendar::julday_display(year, month, day, 0.0) + 0.5).floor() as i32;
    let (mut low, mut high) = (0, count);
    while low < high {
        let mid = (low + high) / 2;
        if read_i32(10 + mid * 15)? <= target {
            low = mid + 1;
        } else {
            high = mid;
        }
    }
    if low == 0 {
        return Err("策天 sxtwl 源历表缺少日期".into());
    }
    let at = 10 + (low - 1) * 15;
    let start = read_i32(at)?;
    let end = read_i32(at + 4)?;
    if target > end {
        return Err("策天 sxtwl 源历表未覆盖日期".into());
    }
    let lunar_year = i64::from(read_i32(at + 8)?);
    let lunar_month = i64::from(sxtwl_positive[at + 12]);
    let leap = sxtwl_positive[at + 13] != 0;
    let lunar_day = i64::from(sxtwl_positive[at + 14]) + i64::from(target - start);
    // In two source intervals sxtwl reports month 136 and reference pan
    // raises IndexError. Never fabricate a valid month or a successful chart.
    if !(1..=12).contains(&lunar_month) || !(1..=30).contains(&lunar_day) {
        return Err(format!("策天 sxtwl 源返回无效农历月日: {lunar_month}/{lunar_day}"));
    }
    Ok((lunar_year, lunar_month, lunar_day, leap))
}

/// 原版 `_CHINESE_NEW_YEAR`，索引 0 為 1900 年，依序至 2050 年。
/// 它是 classic 朔望月舊法的一部分，不能用修正農曆的新年表代替。
const CLASSIC_CNY: [(i64, i64); 151] = [
    (1, 31), (2, 19), (2, 8), (1, 29), (2, 16), (2, 4), (1, 25), (2, 13), (2, 2), (1, 22),
    (2, 10), (1, 30), (2, 18), (2, 6), (1, 26), (2, 14), (2, 3), (1, 23), (2, 11), (2, 1),
    (2, 20), (2, 8), (1, 28), (2, 16), (2, 5), (1, 25), (2, 13), (2, 2), (1, 23), (2, 10),
    (1, 30), (2, 17), (2, 6), (1, 26), (2, 14), (2, 4), (1, 24), (2, 11), (1, 31), (2, 19),
    (2, 8), (1, 27), (2, 15), (2, 5), (1, 25), (2, 13), (2, 2), (1, 22), (2, 10), (1, 29),
    (2, 17), (2, 6), (1, 27), (2, 14), (2, 3), (1, 24), (2, 12), (1, 31), (2, 18), (2, 8),
    (1, 28), (2, 15), (2, 5), (1, 25), (2, 13), (2, 2), (1, 21), (2, 9), (1, 30), (2, 17),
    (2, 6), (1, 27), (2, 15), (2, 3), (1, 23), (2, 11), (1, 31), (2, 18), (2, 7), (1, 28),
    (2, 16), (2, 5), (1, 25), (2, 13), (2, 2), (2, 20), (2, 9), (1, 29), (2, 17), (2, 6),
    (1, 27), (2, 15), (2, 4), (1, 23), (2, 10), (1, 31), (2, 19), (2, 7), (1, 28), (2, 16),
    (2, 5), (1, 24), (2, 12), (2, 1), (1, 22), (2, 9), (1, 29), (2, 18), (2, 7), (1, 26),
    (2, 14), (2, 3), (1, 23), (2, 10), (1, 31), (2, 19), (2, 8), (1, 28), (2, 16), (2, 5),
    (1, 25), (2, 12), (2, 1), (1, 22), (2, 10), (1, 29), (2, 17), (2, 6), (1, 26), (2, 13),
    (2, 3), (1, 23), (2, 11), (1, 31), (2, 19), (2, 8), (1, 28), (2, 15), (2, 4), (1, 24),
    (2, 12), (2, 1), (1, 22), (2, 10), (1, 30), (2, 17), (2, 6), (1, 26), (2, 14), (2, 2),
    (1, 23),
];

const CLASSIC_SYNODIC_MONTH: f64 = 29.5305891;
// pyswisseph's default SWIEPH|SPEED falls back to Moshier after the
// reference's set_ephe_path(""); flag 4 selects that exact runtime path.
const CLASSIC_MOSHIER: i32 = 4;

fn classic_cny_jd(year: i64) -> f64 {
    if year < 1900 {
        julian_day(1900, 1, 31, 12.0) - (1900 - year) as f64 * 365.2425
    } else if year > 2050 {
        julian_day(2050, 1, 23, 12.0) + (year - 2050) as f64 * 365.2425
    } else {
        let (month, day) = CLASSIC_CNY[(year - 1900) as usize];
        julian_day(year, month, day, 12.0)
    }
}

/// 原版 `_find_new_moon_near`：沿用其视黄经、误差限与 50 次迭代上限。
fn classic_new_moon_near(session: &EphemerisSession, approximate_jd: f64) -> Result<f64, String> {
    let mut jd = approximate_jd;
    for _ in 0..50 {
        let sun = session.planet(jd, 0, CLASSIC_MOSHIER | SPEED)?[0].rem_euclid(360.0);
        let moon = session.planet(jd, 1, CLASSIC_MOSHIER | SPEED)?[0].rem_euclid(360.0);
        let mut diff = moon - sun;
        if diff > 180.0 {
            diff -= 360.0;
        } else if diff < -180.0 {
            diff += 360.0;
        }
        jd -= diff / (360.0 / CLASSIC_SYNODIC_MONTH);
        if diff.abs() < 0.0001 {
            break;
        }
    }
    Ok(jd)
}

/// 原版 `_solar_to_lunar` 的逐朔計數：保留其已知漏閏月和 UTC 中午年界。
fn classic_solar_to_lunar(jd: f64) -> Result<(i64, i64, i64, bool), String> {
    // 原版 swe.revjul(jd, GREG_CAL) 取 UTC 儒略日的年份。
    let utc_year = i64::from(xuanyu_ephe::reverse_julian_day(jd, true).0);
    let current_cny = classic_cny_jd(utc_year);
    let (lunar_year, cny_jd) = if jd < current_cny {
        (utc_year - 1, classic_cny_jd(utc_year - 1))
    } else {
        (utc_year, current_cny)
    };
    let session = EphemerisSession::new(None)?;
    let mut start = classic_new_moon_near(&session, cny_jd)?;
    while start > cny_jd + 1.0 {
        start = classic_new_moon_near(&session, start - CLASSIC_SYNODIC_MONTH)?;
    }
    let mut previous = start;
    let mut next = classic_new_moon_near(&session, start + CLASSIC_SYNODIC_MONTH)?;
    let mut month = 1;
    for m in 0..14 {
        if next > jd {
            month = m + 1;
            break;
        }
        previous = next;
        next = classic_new_moon_near(&session, previous + CLASSIC_SYNODIC_MONTH)?;
    }
    let previous_day = (previous + 8.0 / 24.0 + 0.5).floor() as i64;
    let current_day = (jd + 8.0 / 24.0 + 0.5).floor() as i64;
    let lunar_day = (current_day - previous_day + 1).clamp(1, 30);
    let is_leap_month = month > 12;
    if is_leap_month {
        month -= 12;
    }
    Ok((lunar_year, month, lunar_day, is_leap_month))
}

/// 公历输入成功换算后的中间结果。
struct SolarConverted {
    solar_year: i64,
    solar_month: i64,
    solar_day: i64,
    hour: i64,
    minute: i64,
    timezone: f64,
    latitude: f64,
    longitude: f64,
    lunar_year: i64,
    lunar_month: i64,
    lunar_day: i64,
    is_leap_month: bool,
    engine: &'static str,
}

/// 公历输入路径中单个无法可靠换算的原因。
struct ConversionFailure {
    section: &'static str,
    reason: String,
    required: Vec<&'static str>,
}

impl ConversionFailure {
    fn new(section: &'static str, reason: impl Into<String>, required: Vec<&'static str>) -> Self {
        Self {
            section,
            reason: reason.into(),
            required,
        }
    }

    fn value(self) -> Value {
        missing_section(self.section, &self.reason, &self.required)
    }
}

fn scalar_i64(value: &Value) -> Option<i64> {
    match value {
        Value::Number(number) => number
            .as_i64()
            .or_else(|| number.as_f64().filter(|n| n.fract() == 0.0).map(|n| n as i64)),
        Value::String(text) => text.trim().parse().ok(),
        _ => None,
    }
}

fn scalar_f64(value: &Value) -> Option<f64> {
    match value {
        Value::Number(number) => number.as_f64(),
        Value::String(text) => text.trim().parse().ok(),
        _ => None,
    }
}

/// 有符号历史纪年、`YYYY-MM-DD` / `YYYY/MM/DD`（允许尾随时间）。
fn parse_date_text(raw: &str, ad: i64) -> Result<(i64, i64, i64), String> {
    let text = raw.trim();
    let text = text
        .split([' ', 'T'])
        .next()
        .unwrap_or("");
    let normalized = text.replace('/', "-");
    let year_text = normalized.strip_prefix('-').unwrap_or(&normalized)
        .split('-').next().unwrap_or("");
    if year_text.is_empty() || year_text.len() > 5 || !year_text.bytes().all(|b| b.is_ascii_digit()) {
        return Err(format!("date must have a signed or unsigned year, got {raw:?}"));
    }
    let (astro_year, month, day) = civil_calendar::parse_date(text, ad)?;
    Ok((
        i64::from(civil_calendar::display_year(astro_year)),
        i64::from(month),
        i64::from(day),
    ))
}

/// `HH:MM` / `HH:MM:SS`（秒与原版 `hour + minute / 60` 一致，不参与换算）。
fn parse_time_text(raw: &str) -> Result<(i64, i64), String> {
    let text = raw.trim();
    let parts: Vec<&str> = text.split(':').collect();
    if !(2..=3).contains(&parts.len())
        || parts.iter().any(|part| {
            part.is_empty()
                || part.len() > 2
                || !part.bytes().all(|b| b.is_ascii_digit())
        })
    {
        return Err(format!("time must be HH:MM[:SS], got {raw:?}"));
    }
    let hour: i64 = parts[0].parse().map_err(|_| "invalid time hour")?;
    let minute: i64 = parts[1].parse().map_err(|_| "invalid time minute")?;
    if !(0..=23).contains(&hour) || !(0..=59).contains(&minute) {
        return Err(format!("time out of range: {raw:?}"));
    }
    Ok((hour, minute))
}

/// 时区：数字，或 `Z` / `UTC` / `+08:00` / `-05:30` / `8`。非法值必须 fail-closed，
/// 不能沿用 `compute_ui_calendar` 对未知 zone 默默套用 +8 的宽松口径。
fn parse_zone_value(value: &Value) -> Result<f64, String> {
    let zone = if let Some(number) = value.as_f64() {
        number
    } else if let Some(text) = value.as_str() {
        let text = text.trim();
        if text.eq_ignore_ascii_case("z")
            || text.eq_ignore_ascii_case("utc")
            || text.eq_ignore_ascii_case("gmt")
        {
            0.0
        } else {
            let text = text
                .strip_prefix("UTC")
                .or_else(|| text.strip_prefix("GMT"))
                .unwrap_or(text);
            let (sign, body) = match text.strip_prefix('-') {
                Some(body) => (-1.0, body),
                None => (1.0, text.strip_prefix('+').unwrap_or(text)),
            };
            let mut pieces = body.split(':');
            let hours: f64 = pieces
                .next()
                .filter(|part| !part.is_empty())
                .ok_or_else(|| format!("invalid timezone: {text:?}"))?
                .parse()
                .map_err(|_| format!("invalid timezone: {text:?}"))?;
            let minutes: f64 = match pieces.next() {
                Some(part) => part
                    .parse()
                    .map_err(|_| format!("invalid timezone: {text:?}"))?,
                None => 0.0,
            };
            if pieces.next().is_some()
                || !hours.is_finite()
                || !minutes.is_finite()
                || hours.fract() != 0.0
                || minutes.fract() != 0.0
                || !(0.0..=14.0).contains(&hours)
                || !(0.0..60.0).contains(&minutes)
                || (hours == 14.0 && minutes > 0.0)
            {
                return Err(format!("invalid timezone: {text:?}"));
            }
            sign * (hours + minutes / 60.0)
        }
    } else {
        return Err("timezone/zone must be a number or string".into());
    };
    if !zone.is_finite() || !(-14.0..=14.0).contains(&zone) {
        return Err(format!("timezone out of range -14..14: {zone}"));
    }
    Ok(zone)
}

/// 公历输入路径：仅在 `lunar_year/month/day` 全部缺席、且调用方给出公历生辰时尝试。
///
/// 返回 `None` 表示没有公历输入键（保持旧的“缺农历即未取数”行为）；
/// 返回 `Some(Err(..))` 表示尝试过但无法可靠换算。原版 `_solar_to_lunar_accurate`
/// 用 sxtwl 按**公历日期**取农历（与时刻/时区无关，23:00 也不进日），本实现同样
/// 用 `compute_ui_calendar` 的 `lunar`（公历日对应的农历日）而不启用 bazi 的
/// 23:00 换日选项。
fn convert_solar_input(
    params: &Value,
    is_book: bool,
    lunar_mode: &str,
) -> Option<Result<SolarConverted, Vec<ConversionFailure>>> {
    const PUBLIC_KEYS: [&str; 13] = [
        "year", "month", "day", "date", "hour", "minute", "time", "timezone", "zone", "latitude",
        "longitude", "lat", "lon",
    ];
    if !PUBLIC_KEYS.iter().any(|key| {
        params
            .get(*key)
            .is_some_and(|value| !value.is_null())
    }) {
        return None;
    }

    // 只有外部已核实模式仍须显式提供农历；书法在原版强制 sxtwl。
    if !is_book && lunar_mode == "external-verified" {
        return Some(Err(vec![ConversionFailure::new(
            "lunar_mode",
            format!(
                "lunar_mode={lunar_mode} 需显式传入已核实农历"
            ),
            vec!["lunar_year", "lunar_month", "lunar_day"],
        )]));
    }

    let mut failures = Vec::<ConversionFailure>::new();

    let parsed_date = match params.get("date").filter(|value| !value.is_null()) {
        Some(Value::String(text)) => match parse_date_text(
            text,
            params.get("ad").and_then(scalar_i64).unwrap_or(1),
        ) {
            Ok(date) => Some(date),
            Err(error) => {
                failures.push(ConversionFailure::new(
                    "solar_date",
                    error,
                    vec!["date"],
                ));
                None
            }
        },
        Some(_) => {
            failures.push(ConversionFailure::new(
                "solar_date",
                "date must be a string",
                vec!["date"],
            ));
            None
        }
        None => None,
    };

    let pick_int = |key: &'static str, missing: &mut Vec<ConversionFailure>| -> Option<i64> {
        match params.get(key).filter(|value| !value.is_null()) {
            Some(value) => match scalar_i64(value) {
                Some(number) => Some(number),
                None => {
                    missing.push(ConversionFailure::new(
                        "solar_date",
                        format!("{key} must be an integer"),
                        vec![key],
                    ));
                    None
                }
            },
            None => None,
        }
    };

    let (solar_year, solar_month, solar_day) = match parsed_date {
        Some((year, month, day)) => (Some(year), Some(month), Some(day)),
        None => {
            let year = pick_int("year", &mut failures);
            let month = pick_int("month", &mut failures);
            let day = pick_int("day", &mut failures);
            if year.is_none() {
                failures.push(ConversionFailure::new(
                    "solar_date",
                    "缺少公历年（year 或 date）",
                    vec!["year", "date"],
                ));
            }
            if month.is_none() {
                failures.push(ConversionFailure::new(
                    "solar_date",
                    "缺少公历月（month 或 date）",
                    vec!["month", "date"],
                ));
            }
            if day.is_none() {
                failures.push(ConversionFailure::new(
                    "solar_date",
                    "缺少公历日（day 或 date）",
                    vec!["day", "date"],
                ));
            }
            (year, month, day)
        }
    };

    // 时刻：hour/minute，或 time；原版《23:00 属次日子时》只影响时支/四柱，
    // 不改变 sxtwl 的农历日，故此处按钟表时间取时支。
    let (hour, minute) = if let (Some(hour), Some(minute)) = (
        params.get("hour").filter(|value| !value.is_null()).and_then(scalar_i64),
        params
            .get("minute")
            .filter(|value| !value.is_null())
            .and_then(scalar_i64),
    ) {
        if !(0..=23).contains(&hour) || !(0..=59).contains(&minute) {
            failures.push(ConversionFailure::new(
                "birth_clock",
                format!("hour/minute out of range: {hour}:{minute}"),
                vec!["hour", "minute"],
            ));
        }
        (Some(hour), Some(minute))
    } else if let Some(value) = params.get("time").filter(|value| !value.is_null()) {
        match value {
            Value::String(text) => match parse_time_text(text) {
                Ok((hour, minute)) => (Some(hour), Some(minute)),
                Err(error) => {
                    failures.push(ConversionFailure::new(
                        "birth_clock",
                        error,
                        vec!["time"],
                    ));
                    (None, None)
                }
            },
            _ => {
                failures.push(ConversionFailure::new(
                    "birth_clock",
                    "time must be a string",
                    vec!["time"],
                ));
                (None, None)
            }
        }
    } else {
        failures.push(ConversionFailure::new(
            "birth_clock",
            "缺少出生钟表时间（hour/minute 或 time）",
            vec!["hour", "minute", "time"],
        ));
        (None, None)
    };

    // 时区优先 timezone，其次 zone；非法值不得回退默认 +8。
    let timezone = match params
        .get("timezone")
        .filter(|value| !value.is_null())
        .or_else(|| params.get("zone").filter(|value| !value.is_null()))
    {
        Some(value) => match parse_zone_value(value) {
            Ok(zone) => Some(zone),
            Err(error) => {
                failures.push(ConversionFailure::new(
                    "timezone",
                    error,
                    vec!["timezone", "zone"],
                ));
                None
            }
        },
        None => {
            failures.push(ConversionFailure::new(
                "timezone",
                "缺少时区（timezone 或 zone）；原版需要它换算太阳黄经",
                vec!["timezone", "zone"],
            ));
            None
        }
    };

    let coordinate = |full: &'static str, short: &'static str, limit: f64| match params
        .get(full)
        .filter(|value| !value.is_null())
        .or_else(|| params.get(short).filter(|value| !value.is_null()))
    {
        Some(value) => scalar_f64(value)
            .filter(|number| number.is_finite() && number.abs() <= limit)
            .ok_or(format!("{full}/{short} must be within ±{limit}")),
        None => Err(format!("缺少 {full}（经纬度）")),
    };
    let latitude = match coordinate("latitude", "lat", 90.0) {
        Ok(value) => Some(value),
        Err(error) => {
            failures.push(ConversionFailure::new(
                "coordinates",
                error,
                vec!["latitude", "longitude"],
            ));
            None
        }
    };
    let longitude = match coordinate("longitude", "lon", 180.0) {
        Ok(value) => Some(value),
        Err(error) => {
            failures.push(ConversionFailure::new(
                "coordinates",
                error,
                vec!["latitude", "longitude"],
            ));
            None
        }
    };

    if let (Some(year), Some(month), Some(day)) = (solar_year, solar_month, solar_day) {
        let valid_date = (-10_000..=10_000).contains(&year) && i32::try_from(year).ok().is_some_and(|year| {
            u32::try_from(month).ok().zip(u32::try_from(day).ok())
                .is_some_and(|(month, day)| civil_calendar::ymd_valid(year, month, day))
        });
        if !valid_date {
            failures.push(ConversionFailure::new(
                "solar_date",
                format!("民用日期不存在: {year}-{month:02}-{day:02}"),
                vec!["date"],
            ));
        }
    }

    if !failures.is_empty() {
        return Some(Err(failures));
    }
    let (solar_year, solar_month, solar_day) = (
        solar_year.expect("validated"),
        solar_month.expect("validated"),
        solar_day.expect("validated"),
    );
    let (hour, minute) = (hour.expect("validated"), minute.expect("validated"));
    let (timezone, latitude, longitude) = (
        timezone.expect("validated"),
        latitude.expect("validated"),
        longitude.expect("validated"),
    );

    if !is_book && lunar_mode == "classic" {
        let jd = civil_calendar::julday_display(
            solar_year as i32,
            solar_month as u32,
            solar_day as u32,
            hour as f64 + minute as f64 / 60.0 - timezone,
        );
        let (lunar_year, lunar_month, lunar_day, is_leap_month) =
            match classic_solar_to_lunar(jd) {
                Ok(result) => result,
                Err(error) => {
                    return Some(Err(vec![ConversionFailure::new(
                        "lunar_date",
                        format!("原法朔望月换算失败: {error}"),
                        vec!["lunar_year", "lunar_month", "lunar_day"],
                    )]));
                }
            };
        return Some(Ok(SolarConverted {
            solar_year,
            solar_month,
            solar_day,
            hour,
            minute,
            timezone,
            latitude,
            longitude,
            lunar_year,
            lunar_month,
            lunar_day,
            is_leap_month,
            engine: "cetian_ziwei::_solar_to_lunar (Swiss Moshier new-moon iteration)",
        }));
    }

    if !(GREGORIAN_LUNAR_MIN_YEAR..=GREGORIAN_LUNAR_MAX_YEAR).contains(&solar_year) {
        let result = if solar_year < 0 {
            let astro_year = civil_calendar::astro_year(solar_year as i32);
            xuanyu_bazi::kin_civil_calendar::source_sxtwl_astronomical_bce_date(
                astro_year, solar_month as u32, solar_day as u32,
            ).and_then(|lunar| {
                let year = lunar["year"].as_i64().ok_or("源 sxtwl 缺少年")?;
                let month = lunar["month"].as_i64().ok_or("源 sxtwl 缺少月")?;
                let day = lunar["day"].as_i64().ok_or("源 sxtwl 缺少日")?;
                let leap = lunar["leap"].as_bool().ok_or("源 sxtwl 缺少闰月标记")?;
                if !(1..=12).contains(&month) || !(1..=30).contains(&day) {
                    return Err(format!("源 sxtwl 返回无效农历月日: {month}/{day}"));
                }
                Ok((year, month, day, leap))
            })
        } else {
            sxtwl_positive_date(solar_year as i32, solar_month as u32, solar_day as u32)
        };
        let (lunar_year, lunar_month, lunar_day, is_leap_month) = match result {
            Ok(lunar) => lunar,
            Err(error) => {
                return Some(Err(vec![ConversionFailure::new(
                    "lunar_date",
                    format!("源 sxtwl 农历换算失败: {error}"),
                    vec!["lunar_year", "lunar_month", "lunar_day"],
                )]));
            }
        };
        return Some(Ok(SolarConverted {
            solar_year,
            solar_month,
            solar_day,
            hour,
            minute,
            timezone,
            latitude,
            longitude,
            lunar_year,
            lunar_month,
            lunar_day,
            is_leap_month,
            engine: "sxtwl 2.0.7 source lunar checkpoints",
        }));
    }

    let request = json!({
        "date": format!("{solar_year:04}-{solar_month:02}-{solar_day:02}"),
        "time": format!("{hour:02}:{minute:02}"),
        "zone": timezone,
    });
    let calendar = match xuanyu_bazi::bazi_lunar::compute_ui_calendar(&request) {
        Ok(value) => value,
        Err(error) => {
            return Some(Err(vec![ConversionFailure::new(
                "lunar_date",
                format!("公历→农历换算失败: {error}"),
                vec!["lunar_year", "lunar_month", "lunar_day"],
            )]))
        }
    };
    let lunar = match calendar.get("lunar") {
        Some(value) => value,
        None => {
            return Some(Err(vec![ConversionFailure::new(
                "lunar_date",
                "公历→农历换算结果缺少 lunar 字段",
                vec!["lunar_year", "lunar_month", "lunar_day"],
            )]))
        }
    };
    let lunar_year = lunar.get("year").and_then(Value::as_i64);
    let signed_month = lunar.get("month").and_then(Value::as_i64);
    let lunar_day = lunar.get("day").and_then(Value::as_i64);
    let (Some(lunar_year), Some(signed_month), Some(lunar_day)) =
        (lunar_year, signed_month, lunar_day)
    else {
        return Some(Err(vec![ConversionFailure::new(
            "lunar_date",
            "公历→农历换算结果缺少数值年月日",
            vec!["lunar_year", "lunar_month", "lunar_day"],
        )]));
    };
    let is_leap_month = signed_month < 0;
    let lunar_month = signed_month.abs();
    if !(1..=12).contains(&lunar_month) || !(1..=30).contains(&lunar_day) {
        return Some(Err(vec![ConversionFailure::new(
            "lunar_date",
            format!("公历→农历换算得到非法农历月日: {lunar_month}/{lunar_day}"),
            vec!["lunar_year", "lunar_month", "lunar_day"],
        )]));
    }
    // 防御性交叉校验：nongli 的月日/闰月标记必须与 lunar 数值一致。
    if let Some(nongli) = calendar.get("nongli") {
        let nongli_month = nongli.get("monthNum").and_then(Value::as_i64);
        let nongli_day = nongli.get("dayNum").and_then(Value::as_i64);
        let nongli_leap = nongli.get("leap").and_then(Value::as_bool);
        if nongli_month != Some(lunar_month)
            || nongli_day != Some(lunar_day)
            || nongli_leap != Some(is_leap_month)
        {
            return Some(Err(vec![ConversionFailure::new(
                "lunar_date",
                "公历→农历换算结果的 lunar 与 nongli 不一致",
                vec!["lunar_year", "lunar_month", "lunar_day"],
            )]));
        }
    }

    Some(Ok(SolarConverted {
        solar_year,
        solar_month,
        solar_day,
        hour,
        minute,
        timezone,
        latitude,
        longitude,
        lunar_year,
        lunar_month,
        lunar_day,
        is_leap_month,
        engine: "xuanyu-bazi::bazi_lunar::compute_ui_calendar (lunar-javascript 1.7.7 ShouXing port)",
    }))
}

/// 原版空星历路径回落至 Moshier 的视黄经（含章动，tropical of date）。
fn apparent_sun_longitude(jd: f64) -> Result<f64, String> {
    let session = EphemerisSession::new(None)?;
    let sun = session.planet(jd, 0, CLASSIC_MOSHIER | SPEED)?;
    if !sun[0].is_finite() {
        return Err("Swiss Ephemeris returned a non-finite solar longitude".into());
    }
    Ok(sun[0].rem_euclid(360.0))
}

/// 原版 v3.16.0 `_get_solar_term`：取「最近一個已過的」節氣（立春 315° 起每 15° 一氣）。
fn solar_term_from_longitude(longitude: f64) -> &'static str {
    let lon = longitude.rem_euclid(360.0);
    let mut ordered = CETIAN_SOLAR_TERMS;
    ordered.sort_by(|a, b| {
        (a.1 - 315.0)
            .rem_euclid(360.0)
            .total_cmp(&(b.1 - 315.0).rem_euclid(360.0))
    });
    let idx = (((lon - 315.0).rem_euclid(360.0) / 15.0).floor() as usize) % 24;
    ordered[idx].0
}

fn term_whitelist() -> Vec<&'static str> {
    CETIAN_SOLAR_TERMS.iter().map(|(name, _)| *name).collect()
}

fn poem(term: &str) -> &'static str {
    CLASSIC_SOLAR_POEM
        .iter()
        .find(|(name, _)| *name == term)
        .map(|(_, body)| *body)
        .unwrap_or("")
}

fn lunar_day_chinese(day: i64) -> String {
    let units = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
    if day <= 10 {
        return format!("初{}", units[day as usize]);
    }
    if day < 20 {
        return format!("十{}", units[(day - 10) as usize]);
    }
    if day == 20 {
        return "二十".into();
    }
    if day < 30 {
        return format!("廿{}", units[(day - 20) as usize]);
    }
    "三十".into()
}

fn wu_xing_ju_name(ju: i64) -> &'static str {
    WU_XING_JU_NAMES
        .iter()
        .find(|(value, _)| *value == ju)
        .map(|(_, name)| *name)
        .unwrap_or("")
}

fn missing_section(section: &str, reason: &str, required: &[&str]) -> Value {
    json!({"section": section, "reason": reason, "required": required})
}

/// 缺必要輸入時的結構化未取數結果：不建盤、不補宮位。
fn unavailable(
    method: &str,
    star_order: &str,
    shen_gong_mode: &str,
    daxian_mode: &str,
    brightness_school: &str,
    lunar_mode: &str,
    missing: Vec<Value>,
) -> Value {
    json!({
        "completeCetianAvailable": false,
        "coreChartAvailable": false,
        "fullyCompleteCetianAvailable": false,
        "requiresVerifiedLunarBirthInput": true,
        "lunar_input_source": "verified_external",
        "lunar_conversion_performed": false,
        "method": method,
        "lunar_mode": lunar_mode,
        "star_order": star_order,
        "shen_gong_mode": shen_gong_mode,
        "daxian_mode": daxian_mode,
        "brightness_school": brightness_school,
        "missing_sections": missing,
        "palaces": [],
        "sihua": {},
        "star_flight": {},
        "active_patterns": [],
        "sanhe_groups": [],
        "note": "策天完整命盘未取数：必须提供已核实农历年/月/日、时辰与性别；禁止示例、近似或推算占位。"
    })
}

/// Apply the reference display options after the palace calculation.
pub fn apply_palace_display(palaces: &mut Value, params: &Value, is_book: bool) {
    const MONK_NAMES: [&str; 12] = [
        "命宮", "衣鉢宮", "徒弟宮", "本師宮", "小師宮", "人刀宮",
        "僧道宮", "疾厄宮", "遊行宮", "師號宮", "福德宮", "相品宮",
    ];
    let hide_brightness = params.get("showBrightness").is_some_and(|value| {
        let text = value.as_str().map(str::to_owned).unwrap_or_else(|| value.to_string());
        matches!(text.trim().to_ascii_lowercase().as_str(), "0" | "false" | "no" | "off" | "")
    });
    let monk = is_book && params["palaceNameMode"].as_str()
        .is_some_and(|mode| mode.eq_ignore_ascii_case("monk"));
    for palace in palaces.as_array_mut().into_iter().flatten() {
        if hide_brightness {
            palace["brightness"] = json!({});
        }
        if monk {
            let name = palace["index"].as_u64().and_then(|index| MONK_NAMES.get(index as usize));
            if let Some(name) = name {
                palace["name"] = json!(name);
            }
        }
    }
}

/// 完整命盤組裝。`params` 見 `docs` / 端點 `mingother/cetian/full-chart`。
pub fn compute(params: &Value) -> Result<Value, String> {
    if !params.is_object() {
        return Err("Cetian full chart params must be an object".into());
    }

    let method = option_field(params, "method", "book", &["book", "kentang"])?;
    let star_order = option_field(params, "star_order", "reverse", &["forward", "reverse"])?;
    let shen_gong_mode =
        option_field(params, "shen_gong_mode", "yizheng", &["yizheng", "literal"])?;
    let daxian_mode = option_field(params, "daxian_mode", "yiyu", &["yiyu", "legacy"])?;
    let brightness_school =
        option_field(params, "brightness_school", "yiyu", &["yiyu", "quanji"])?;
    let lunar_mode = option_field(
        params,
        "lunar_mode",
        "sxtwl",
        &["sxtwl", "classic", "external-verified"],
    )?;
    let is_book = method != "kentang";

    // 先收集必要輸入，缺任何一項即結構化未取數（不先驗證其他值）。
    let mut lunar_year = int_field(params, "lunar_year", 1500, 3000)?;
    let mut lunar_month = int_field(params, "lunar_month", 1, 12)?;
    let mut lunar_day = int_field(params, "lunar_day", 1, 30)?;
    let gender = params.get("gender").and_then(Value::as_str);

    // 公曆輸入路徑：只有農曆年月日三者全缺時才嘗試，避免與已核實農曆混用。
    let lunar_fields_absent =
        lunar_year.is_none() && lunar_month.is_none() && lunar_day.is_none();
    // 公历路径下钟表时间交给换算器按 `time` 别名/严格域解析，非法值进入
    // missing_sections 而非整体报错；显式农历路径保持原有校验口径。
    let mut hour = if lunar_fields_absent {
        None
    } else {
        int_field(params, "hour", 0, 23)?
    };
    let mut minute = if lunar_fields_absent {
        None
    } else {
        int_field(params, "minute", 0, 59)?
    };
    let provided_hour_branch = int_field(params, "hour_branch", 0, 11)?;
    let mut solar_conversion: Option<SolarConverted> = None;
    let mut conversion_attempted = false;
    let mut conversion_failures = Vec::<Value>::new();
    if lunar_fields_absent {
        match convert_solar_input(params, is_book, lunar_mode) {
            None => {}
            Some(Ok(converted)) => {
                conversion_attempted = true;
                lunar_year = Some(converted.lunar_year);
                lunar_month = Some(converted.lunar_month);
                lunar_day = Some(converted.lunar_day);
                hour = Some(converted.hour);
                minute = Some(converted.minute);
                solar_conversion = Some(converted);
            }
            Some(Err(failures)) => {
                conversion_attempted = true;
                conversion_failures = failures.into_iter().map(ConversionFailure::value).collect();
            }
        }
    }

    let derived_hour_branch = match (hour, minute) {
        (Some(h), Some(m)) => Some(hour_branch_from_clock(h, m)),
        (Some(h), None) => Some(hour_branch_from_clock(h, 0)),
        _ => None,
    };
    let hour_branch = provided_hour_branch.or(derived_hour_branch);

    let mut missing = Vec::<Value>::new();
    if conversion_attempted {
        // 公历路径的每一处缺失/失败都已在换算器中定位到具体段落。
        missing.extend(conversion_failures);
    } else {
        if lunar_year.is_none() {
            missing.push(missing_section(
                "lunar_date",
                "缺少已核实的农历年",
                &["lunar_year"],
            ));
        }
        if lunar_month.is_none() {
            missing.push(missing_section(
                "lunar_date",
                "缺少已核实的农历月",
                &["lunar_month"],
            ));
        }
        if lunar_day.is_none() {
            missing.push(missing_section(
                "lunar_date",
                "缺少已核实的农历日",
                &["lunar_day"],
            ));
        }
        if hour_branch.is_none() {
            missing.push(missing_section(
                "hour_branch",
                "缺少时辰地支或可核实的钟表时间",
                &["hour_branch", "hour", "minute"],
            ));
        }
    }
    if gender.is_none() {
        missing.push(missing_section(
            "gender",
            "缺少真实性别（男/女），无法确定大限顺逆",
            &["gender"],
        ));
    }
    if !missing.is_empty() {
        let mut result = unavailable(
            method,
            star_order,
            shen_gong_mode,
            daxian_mode,
            brightness_school,
            lunar_mode,
            missing,
        );
        if conversion_attempted {
            let source = if solar_conversion.is_some() {
                "computed_from_gregorian"
            } else {
                "computed_from_gregorian_failed"
            };
            if let Some(object) = result.as_object_mut() {
                object.insert("lunar_input_source".into(), json!(source));
                object.insert("lunar_conversion_attempted".into(), json!(true));
                object.insert("lunar_conversion_performed".into(), json!(false));
            }
        }
        return Ok(result);
    }

    let lunar_year = lunar_year.expect("checked");
    let lunar_month = lunar_month.expect("checked");
    let lunar_day = lunar_day.expect("checked");
    let hour_branch = hour_branch.expect("checked");
    let gender = gender.expect("checked");
    if !["男", "女"].contains(&gender) {
        return Err("Original natal gender 男/女 required".into());
    }
    if let (Some(provided), Some(derived)) = (provided_hour_branch, derived_hour_branch) {
        if provided != derived {
            return Err("hour_branch 与 hour/minute 不一致".into());
        }
    }
    let lunar_conversion_performed = solar_conversion.is_some();
    // 公历路径的闰月由换算结果决定且为权威值，忽略调用方误传的 is_leap_month。
    let is_leap_month = match &solar_conversion {
        Some(converted) => converted.is_leap_month,
        None => bool_field(params, "is_leap_month")?.unwrap_or(false),
    };

    // 公曆/時區僅為原版輸出與節氣元資料；不用于反推農曆。
    let (solar_year, solar_month, solar_day, timezone, latitude, longitude) =
        match &solar_conversion {
            Some(converted) => (
                Some(converted.solar_year),
                Some(converted.solar_month),
                Some(converted.solar_day),
                Some(converted.timezone),
                Some(converted.latitude),
                Some(converted.longitude),
            ),
            None => (
                int_field(params, "year", -10000, 10000)?,
                int_field(params, "month", 1, 12)?,
                int_field(params, "day", 1, 31)?,
                float_field(params, "timezone", -24.0, 24.0)?,
                float_field(params, "latitude", -90.0, 90.0)?,
                float_field(params, "longitude", -180.0, 180.0)?,
            ),
        };
    let location_name = params
        .get("location_name")
        .and_then(Value::as_str)
        .unwrap_or("");

    let computed_jd = match (solar_year, solar_month, solar_day, hour, minute) {
        (Some(y), Some(m), Some(d), Some(h), Some(min)) => Some(civil_calendar::julday_display(
            y as i32,
            m as u32,
            d as u32,
            h as f64 + min as f64 / 60.0 - timezone.unwrap_or(0.0),
        )),
        _ => None,
    };

    // 節氣：只接受已核實節氣名/太陽黃經；公曆輸入路徑由 Swiss 星歷求同一
    // `_get_solar_term` 口徑（最近黃經），不做平均節氣或交節時刻近似。
    let mut solar_term_source = Value::Null;
    let mut sun_longitude_used: Option<f64> = None;
    let mut solar_term_error: Option<String> = None;
    let solar_term = if let Some(raw) = params.get("solar_term").and_then(Value::as_str) {
        let name = raw
            .split(['：', ':'])
            .next()
            .unwrap_or("")
            .trim()
            .to_string();
        if !term_whitelist().contains(&name.as_str()) {
            return Err("solar_term must be one of the original 24 solar terms".into());
        }
        solar_term_source = json!("input");
        Some(name)
    } else if let Some(lon) = params.get("sun_longitude") {
        let lon = lon
            .as_f64()
            .filter(|v| v.is_finite())
            .ok_or("sun_longitude must be a finite number")?;
        solar_term_source = json!("sun_longitude");
        Some(solar_term_from_longitude(lon).to_string())
    } else if solar_conversion.is_some() {
        match computed_jd.map(apparent_sun_longitude) {
            Some(Ok(lon)) => {
                solar_term_source = json!("ephemeris_sun_longitude");
                sun_longitude_used = Some(lon);
                Some(solar_term_from_longitude(lon).to_string())
            }
            Some(Err(error)) => {
                solar_term_error = Some(error);
                None
            }
            None => {
                solar_term_error = Some("公历输入缺少可换算的儒略日".into());
                None
            }
        }
    } else {
        None
    };

    if solar_term.is_none() {
        let reason = match solar_term_error {
            Some(error) => format!("公历输入的节气求取失败: {error}"),
            None => {
                "未提供已核实节气名或太阳黄经；原版需 Swiss 太阳黄经，本端点不做近似推算"
                    .to_string()
            }
        };
        missing.push(missing_section(
            "solar_term",
            &reason,
            &["solar_term", "sun_longitude"],
        ));
    }

    // ── 原版 compute_cetian_ziwei_chart 組裝（逐行對應） ─────────────
    let year_stem = (lunar_year - 4).rem_euclid(10);
    let year_branch = (lunar_year - 4).rem_euclid(12);

    let (ming_gong_branch, shen_gong_branch, wu_xing_ju, ziwei_branch) = if is_book {
        let tian_zhang_branch = ix(1 - lunar_month);
        let ming = ix(tian_zhang_branch + 3 - hour_branch);
        let num = 2 * (lunar_day - 1);
        let offset = if shen_gong_mode == "literal" {
            num / 5
        } else {
            (num + 4) / 5
        };
        let shen = ix(tian_zhang_branch - offset);
        let zi = ix(7 + year_branch);
        (ming, shen, 0_i64, zi)
    } else {
        let ming = ix(1 + lunar_month - hour_branch);
        let shen = ix(1 + lunar_month + hour_branch);
        let mg_stem = cetian_natal::compute(
            "_get_ming_gong_stem",
            &json!({"year_stem": year_stem, "ming_gong_branch": ming}),
        )?
        .as_i64()
        .ok_or("original ming gong stem missing")?;
        let wu = cetian_natal::compute(
            "_get_wu_xing_ju",
            &json!({"ming_gong_stem": mg_stem, "ming_gong_branch": ming}),
        )?
        .as_i64()
        .ok_or("original wu xing ju missing")?;
        let zi = cetian_natal::compute(
            "_get_ziwei_branch",
            &json!({"lunar_day": lunar_day, "wu_xing_ju": wu}),
        )?
        .as_i64()
        .ok_or("original ziwei branch missing")?;
        (ming, shen, wu, zi)
    };

    let eff_reverse = is_book || star_order != "forward";
    // 复用 16 个 leaf 函数中的安星/四化/飞化/格局/排宫。
    let stars_by_branch = cetian_natal::compute(
        "_place_cetian_main_stars",
        &json!({"ziwei_branch": ziwei_branch, "reverse": eff_reverse}),
    )?;
    let aux_by_branch = cetian_natal::compute(
        "_place_cetian_aux_stars",
        &json!({
            "year_branch": year_branch,
            "lunar_month": lunar_month,
            "hour_branch": hour_branch
        }),
    )?;

    let yin_yang = if year_stem % 2 == 0 { "陽" } else { "陰" };
    let is_yang_male_or_yin_female =
        (year_stem % 2 == 0 && gender == "男") || (year_stem % 2 == 1 && gender == "女");

    let (sihua, star_flight, active_patterns) = if is_book {
        (json!({}), json!({}), json!([]))
    } else {
        let sihua = cetian_natal::compute(
            "_compute_cetian_sihua",
            &json!({"year_stem": year_stem}),
        )?;
        let flights = cetian_natal::compute(
            "_compute_star_flights",
            &json!({
                "stars_by_branch": stars_by_branch,
                "aux_by_branch": aux_by_branch
            }),
        )?;
        let patterns = cetian_natal::compute(
            "_detect_patterns",
            &json!({
                "stars_by_branch": stars_by_branch,
                "aux_by_branch": aux_by_branch,
                "ming_gong_branch": ming_gong_branch
            }),
        )?;
        (sihua, flights, patterns)
    };

    let sanhe_groups = cetian_natal::compute(
        "_compute_sanhe_groups",
        &json!({"ming_gong_branch": ming_gong_branch}),
    )?;

    let mut palaces = cetian_natal::compute(
        "_build_cetian_palaces",
        &json!({
            "method": method,
            "ming_gong_branch": ming_gong_branch,
            "shen_gong_branch": shen_gong_branch,
            "year_stem": year_stem,
            "wu_xing_ju": wu_xing_ju,
            "stars_by_branch": stars_by_branch,
            "aux_by_branch": aux_by_branch,
            "sihua": sihua,
            "star_flights": star_flight,
            "active_patterns": active_patterns,
            "is_yang_male_or_yin_female": is_yang_male_or_yin_female,
            "is_yang_year": year_stem % 2 == 0,
            "daxian_mode": daxian_mode,
            "brightness_school": brightness_school
        }),
    )?;
    apply_palace_display(&mut palaces, params, is_book);

    let solar_term_influence = match &solar_term {
        None => Value::Null,
        Some(term) if is_book => json!(term),
        Some(term) => json!(format!("{term}：{}", poem(term))),
    };

    // 原版 CetianChart 全字段（保持 dataclass 順序），再附上完整度/未取數/回顯。
    let mut out = Map::new();
    out.insert("year".into(), json!(solar_year));
    out.insert("month".into(), json!(solar_month));
    out.insert("day".into(), json!(solar_day));
    out.insert("hour".into(), json!(hour));
    out.insert("minute".into(), json!(minute));
    out.insert("timezone".into(), json!(timezone));
    out.insert("latitude".into(), json!(latitude));
    out.insert("longitude".into(), json!(longitude));
    out.insert("location_name".into(), json!(location_name));
    out.insert("julian_day".into(), json!(computed_jd));
    out.insert("gender".into(), json!(gender));
    // Both source converters return astronomical years; the reference chart
    // displays historical BCE years while using astronomical years for 干支.
    let displayed_lunar_year = if lunar_conversion_performed {
        i64::from(civil_calendar::display_year(lunar_year as i32))
    } else {
        lunar_year
    };
    out.insert("lunar_year".into(), json!(displayed_lunar_year));
    out.insert("lunar_month".into(), json!(lunar_month));
    out.insert("lunar_day".into(), json!(lunar_day));
    out.insert("is_leap_month".into(), json!(is_leap_month));
    out.insert("lunar_year_stem".into(), json!(year_stem));
    out.insert("lunar_year_branch".into(), json!(year_branch));
    out.insert("hour_branch".into(), json!(hour_branch));
    out.insert("ming_gong_branch".into(), json!(ming_gong_branch));
    out.insert("shen_gong_branch".into(), json!(shen_gong_branch));
    out.insert("wu_xing_ju".into(), json!(wu_xing_ju));
    out.insert("ziwei_branch".into(), json!(ziwei_branch));
    out.insert("yin_yang".into(), json!(yin_yang));
    out.insert("sihua".into(), sihua);
    out.insert("palaces".into(), palaces);
    out.insert("star_flight".into(), star_flight);
    out.insert("solar_term_influence".into(), solar_term_influence);
    out.insert("sanhe_groups".into(), sanhe_groups);
    out.insert("active_patterns".into(), active_patterns);
    out.insert("method".into(), json!(method));
    // 原版对 book 强制 sxtwl；kentang 选择实际执行的历法。
    out.insert(
        "lunar_mode".into(),
        json!(if lunar_conversion_performed && is_book {
            "sxtwl"
        } else {
            lunar_mode
        }),
    );
    out.insert(
        "star_order".into(),
        json!(if eff_reverse { "reverse" } else { "forward" }),
    );
    out.insert(
        "shen_gong_mode".into(),
        json!(if is_book { shen_gong_mode } else { "yizheng" }),
    );
    out.insert(
        "daxian_mode".into(),
        json!(if is_book { daxian_mode } else { "yiyu" }),
    );
    out.insert(
        "brightness_school".into(),
        json!(if is_book { brightness_school } else { "yiyu" }),
    );

    let core_complete = out
        .get("palaces")
        .and_then(Value::as_array)
        .is_some_and(|p| p.len() == 12);
    // Core chart completeness: all twelve palaces/star assemblies are real.
    // Auxiliary segments (e.g. a caller-supplied solar term) are itemized in
    // `missing_sections`; `fullyCompleteCetianAvailable` is true only when
    // every segment is present.
    let complete = core_complete;
    out.insert("completeCetianAvailable".into(), json!(complete));
    out.insert(
        "fullyCompleteCetianAvailable".into(),
        json!(core_complete && missing.is_empty()),
    );
    out.insert("coreChartAvailable".into(), json!(core_complete));
    out.insert(
        "requiresVerifiedLunarBirthInput".into(),
        json!(!lunar_conversion_performed),
    );
    out.insert(
        "lunar_input_source".into(),
        json!(if lunar_conversion_performed {
            if solar_year.zip(solar_month).zip(solar_day)
                .is_some_and(|((y,m),d)| (y,m,d) < (1582,10,15)) {
                "computed_from_civil"
            } else {
                "computed_from_gregorian"
            }
        } else {
            "verified_external"
        }),
    );
    out.insert(
        "lunar_conversion_performed".into(),
        json!(lunar_conversion_performed),
    );
    if lunar_conversion_performed {
        out.insert(
            "lunar_conversion_engine".into(),
            json!(solar_conversion.as_ref().expect("conversion performed").engine),
        );
        out.insert(
            "lunar_conversion_domain".into(),
            json!(if !is_book && lunar_mode == "classic" {
                "Swiss Moshier Sun/Moon range; source CNY extrapolation outside 1900-2050".to_string()
            } else {
                "sxtwl source checkpoints: historical BCE through 3003 CE; solar term requires Moshier".to_string()
            }),
        );
    }
    out.insert("solar_term_source".into(), solar_term_source);
    if let Some(longitude) = sun_longitude_used {
        out.insert("sun_longitude_used".into(), json!(longitude));
    }
    out.insert("missing_sections".into(), json!(missing));
    out.insert("hour_branch_name".into(), json!(HOUR_BRANCH_NAMES[hour_branch as usize]));
    out.insert(
        "wu_xing_ju_name".into(),
        json!(if wu_xing_ju == 0 {
            "".to_string()
        } else {
            wu_xing_ju_name(wu_xing_ju).to_string()
        }),
    );
    out.insert(
        "lunar_month_name".into(),
        json!(format!(
            "{}{}",
            if is_leap_month { "閏" } else { "" },
            LUNAR_MONTH_NAMES[(lunar_month - 1) as usize]
        )),
    );
    out.insert(
        "lunar_day_name".into(),
        json!(lunar_day_chinese(lunar_day)),
    );
    out.insert(
        "lunar_year_ganzhi".into(),
        json!(format!(
            "{}{}",
            HEAVENLY_STEMS[year_stem as usize], EARTHLY_BRANCHES[year_branch as usize]
        )),
    );
    Ok(Value::Object(out))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> Value {
        json!({
            "lunar_year": 2000,
            "lunar_month": 1,
            "lunar_day": 16,
            "hour_branch": 6,
            "gender": "男",
            "method": "book",
            "star_order": "reverse",
            "shen_gong_mode": "yizheng",
            "daxian_mode": "yiyu",
            "brightness_school": "yiyu",
            "year": 2000,
            "month": 2,
            "day": 20,
            "hour": 12,
            "minute": 0,
            "timezone": 8.0,
            "latitude": 30.0,
            "longitude": 120.0,
            "location_name": "test",
            "solar_term": "立春"
        })
    }

    #[test]
    fn original_display_flags_apply_to_native_full_chart() {
        let mut params = sample();
        params["showBrightness"] = json!(0);
        params["palaceNameMode"] = json!("monk");
        let chart = compute(&params).unwrap();
        assert_eq!(chart["palaces"][1]["name"], "衣鉢宮");
        assert!(chart["palaces"].as_array().unwrap().iter()
            .all(|palace| palace["brightness"] == json!({})));

        params["method"] = json!("kentang");
        params["showBrightness"] = json!(false);
        let chart = compute(&params).unwrap();
        assert_eq!(chart["palaces"][1]["name"], "兄弟宮");
        assert!(chart["palaces"].as_array().unwrap().iter()
            .all(|palace| palace["brightness"] == json!({})));
    }

    #[test]
    fn full_chart_computes_all_twelve_palaces_and_core_fields() {
        let chart = compute(&sample()).unwrap();
        assert_eq!(chart["completeCetianAvailable"], true);
        assert_eq!(chart["coreChartAvailable"], true);
        assert_eq!(chart["palaces"].as_array().unwrap().len(), 12);
        assert_eq!(chart["lunar_year_stem"], 6);
        assert_eq!(chart["lunar_year_branch"], 4);
        assert_eq!(chart["hour_branch"], 6);
        assert_eq!(chart["ming_gong_branch"], 9);
        assert_eq!(chart["shen_gong_branch"], 6);
        assert_eq!(chart["ziwei_branch"], 11);
        assert_eq!(chart["wu_xing_ju"], 0);
        assert_eq!(chart["yin_yang"], "陽");
        assert_eq!(
            chart["solar_term_influence"],
            "立春",
            "book method echoes verified term only"
        );
        assert_eq!(chart["solar_term_source"], "input");
        assert!(chart["missing_sections"].as_array().unwrap().is_empty());
        let palaces = chart["palaces"].as_array().unwrap();
        let branches: std::collections::HashSet<i64> = palaces
            .iter()
            .map(|p| p["branch"].as_i64().unwrap())
            .collect();
        assert_eq!(branches.len(), 12);
        for palace in palaces {
            for key in [
                "index",
                "name",
                "branch",
                "branch_name",
                "stem",
                "stem_name",
                "stars",
                "aux_stars",
                "brightness",
                "sihua",
                "da_xian",
                "da_xian_start",
                "flying_stars",
                "patterns",
            ] {
                assert!(palace.get(key).is_some(), "missing palace field {key}");
            }
        }
    }

    #[test]
    fn kentang_has_sihua_flights_patterns_and_solar_poem() {
        let mut params = sample();
        params["method"] = json!("kentang");
        params["lunar_month"] = json!(2);
        params["lunar_day"] = json!(20);
        params["solar_term"] = json!("雨水");
        let chart = compute(&params).unwrap();
        assert_eq!(chart["method"], "kentang");
        assert!(chart["wu_xing_ju"].as_i64().unwrap() >= 2);
        assert_eq!(chart["sihua"].as_object().unwrap().len(), 4);
        assert!(!chart["star_flight"].as_object().unwrap().is_empty());
        assert_eq!(
            chart["solar_term_influence"],
            "雨水：水潤，天壽星增輝"
        );
    }

    #[test]
    fn missing_lunar_is_structured_unavailable_not_a_fake_chart() {
        let chart = compute(&json!({"gender":"男","method":"book"})).unwrap();
        assert_eq!(chart["completeCetianAvailable"], false);
        assert_eq!(chart["coreChartAvailable"], false);
        assert!(chart["palaces"].as_array().unwrap().is_empty());
        let sections: Vec<&str> = chart["missing_sections"]
            .as_array()
            .unwrap()
            .iter()
            .map(|v| v["section"].as_str().unwrap())
            .collect();
        assert!(sections.contains(&"lunar_date"));
        assert!(sections.contains(&"hour_branch"));
    }

    #[test]
    fn missing_solar_term_is_itemized_but_core_chart_remains_available() {
        let mut params = sample();
        params.as_object_mut().unwrap().remove("solar_term");
        params.as_object_mut().unwrap().remove("sun_longitude");
        let chart = compute(&params).unwrap();
        assert_eq!(chart["coreChartAvailable"], true);
        assert_eq!(chart["completeCetianAvailable"], true);
        assert_eq!(chart["fullyCompleteCetianAvailable"], false);
        assert_eq!(chart["solar_term_influence"], Value::Null);
        assert!(chart["missing_sections"]
            .as_array()
            .unwrap()
            .iter()
            .any(|v| v["section"] == "solar_term"));
    }

    #[test]
    fn solar_term_from_verified_sun_longitude_matches_v316_passed_term_rule() {
        let mut params = sample();
        params.as_object_mut().unwrap().remove("solar_term");
        params["sun_longitude"] = json!(0.0);
        let chart = compute(&params).unwrap();
        assert_eq!(chart["solar_term_influence"], "春分");
        params["sun_longitude"] = json!(314.9);
        let chart = compute(&params).unwrap();
        assert_eq!(chart["solar_term_influence"], "大寒");
        params["sun_longitude"] = json!(315.0);
        let chart = compute(&params).unwrap();
        assert_eq!(chart["solar_term_influence"], "立春");
        params["sun_longitude"] = json!(359.9);
        let chart = compute(&params).unwrap();
        assert_eq!(chart["solar_term_influence"], "驚蟄");
    }

    #[test]
    fn invalid_values_and_domains_fail_closed() {
        let mut params = sample();
        params["lunar_month"] = json!(13);
        assert!(compute(&params).is_err());
        let mut params = sample();
        params["gender"] = json!("unknown");
        assert!(compute(&params).is_err());
        let mut params = sample();
        params["method"] = json!("bogus");
        assert!(compute(&params).is_err());
        let mut params = sample();
        params["solar_term"] = json!("不存在的节气");
        assert!(compute(&params).is_err());
        let mut params = sample();
        params["hour_branch"] = json!(0);
        assert!(compute(&params).is_err(), "hour/minute conflict must fail");
    }

    #[test]
    fn julian_day_matches_swiss_julday_reference() {
        assert!((julian_day(2000, 2, 20, 4.0) - 2451594.6666666665).abs() < 1e-9);
        assert!((julian_day(1900, 1, 1, 0.0) - 2415020.5).abs() < 1e-9);
    }

    #[test]
    fn full_chart_native_rpc_envelope_and_fail_closed() {
        let response =
            crate::universal_backend_rpc("mingother/cetian/full-chart".into(), Some(sample()))
                .unwrap();
        assert_eq!(response["ResultCode"], 0);
        assert_eq!(response["completeCetianAvailable"], true);
        assert_eq!(response["Result"]["palaces"].as_array().unwrap().len(), 12);

        let missing = crate::universal_backend_rpc(
            "mingother/cetian/full-chart".into(),
            Some(json!({"gender":"男","method":"book"})),
        )
        .unwrap();
        assert_eq!(missing["ResultCode"], 0);
        assert_eq!(missing["completeCetianAvailable"], false);
        assert_eq!(missing["Result"]["coreChartAvailable"], false);
        assert!(missing["Result"]["palaces"].as_array().unwrap().is_empty());

        let mut invalid = sample();
        invalid["lunar_day"] = json!(31);
        assert!(crate::universal_backend_rpc(
            "mingother/cetian/full-chart".into(),
            Some(invalid)
        )
        .is_err());
    }

    /// 原版 `compute_cetian_ziwei_chart`（真实 sxtwl 农历 + Swiss 节气）逐字段对拍。
    /// 输入只有公历生辰；期望值由未修改的原版 Python 产出。
    #[test]
    fn original_python_solar_input_oracle_all_fields() {
        let oracle: Value = serde_json::from_str(include_str!(
            "../test-data/cetian-solar-input-oracle.json"
        ))
        .unwrap();
        let cases = oracle["cases"].as_array().unwrap();
        assert!(
            cases.len() >= 120,
            "public-input oracle must cover at least 120 cases"
        );
        let mut methods = std::collections::HashSet::new();
        let mut timezones = std::collections::HashSet::new();
        let mut leap_months = 0;
        let mut late_zi_hours = 0;
        for (index, case) in cases.iter().enumerate() {
            let params = &case["params"];
            let expected = case["expected"].as_object().unwrap();
            methods.insert(expected["lunar_mode"].as_str().unwrap());
            timezones.insert(params["timezone"].as_f64().unwrap() as i64);
            if expected["is_leap_month"].as_bool().unwrap() {
                leap_months += 1;
            }
            if params["hour"].as_i64().unwrap() == 23 {
                late_zi_hours += 1;
            }
            let got = compute(params).unwrap_or_else(|error| panic!("case {index}: {error}"));

            assert_eq!(
                got["lunar_conversion_performed"], true,
                "case {index}: Gregorian input must perform the conversion"
            );
            assert_eq!(
                got["lunar_input_source"], "computed_from_gregorian",
                "case {index}"
            );
            assert_eq!(
                got["requiresVerifiedLunarBirthInput"], false,
                "case {index}"
            );
            assert_eq!(
                got["completeCetianAvailable"], true,
                "case {index}: {got}"
            );
            assert!(
                got["missing_sections"].as_array().unwrap().is_empty(),
                "case {index}: unexpected missing sections {got}"
            );

            // 逐字段比对原版 dataclass 全字段（含十二宫/四化/飞化/格局）。
            for (key, want) in expected {
                let have = got
                    .get(key)
                    .unwrap_or_else(|| panic!("case {index}: missing output field {key}"));
                if key == "julian_day" {
                    let a = have.as_f64().unwrap();
                    let b = want.as_f64().unwrap();
                    assert!(
                        (a - b).abs() < 1e-7,
                        "case {index}: julian_day {a} != {b}"
                    );
                } else {
                    assert_eq!(
                        have, want,
                        "case {index}: original field {key} mismatch\nparams={}\nfull={}",
                        params, got
                    );
                }
            }

            // 独立核对原版 sxtwl 农历（防止两套历法在本样例上凑巧相等而掩盖偏差）。
            let sxtwl = &case["sxtwl"];
            for (key, want) in [
                ("lunar_year", &sxtwl["lunar_year"]),
                ("lunar_month", &sxtwl["lunar_month"]),
                ("lunar_day", &sxtwl["lunar_day"]),
                ("is_leap_month", &sxtwl["is_leap_month"]),
            ] {
                assert_eq!(
                    &got[key], want,
                    "case {index}: converted {key} != sxtwl {key}"
                );
            }
        }
        assert_eq!(
            methods,
            std::collections::HashSet::from(["sxtwl"]),
            "original reports the corrected sxtwl mode for Gregorian input"
        );
        assert!(timezones.len() >= 5, "timezone coverage too narrow");
        assert!(leap_months >= 40, "leap-month coverage too narrow");
        assert!(late_zi_hours >= 10, "23:00 boundary coverage too narrow");
    }

    #[test]
    fn solar_input_accepts_date_time_zone_aliases_and_rejects_bad_zone() {
        let base = json!({
            "date": "2000-02-20",
            "time": "12:00",
            "zone": "+08:00",
            "latitude": 30.0,
            "longitude": 120.0,
            "gender": "男",
            "method": "book"
        });
        let aliased = compute(&base).unwrap();
        let canonical = compute(&json!({
            "year": 2000, "month": 2, "day": 20,
            "hour": 12, "minute": 0, "timezone": 8.0,
            "latitude": 30.0, "longitude": 120.0,
            "gender": "男", "method": "book"
        }))
        .unwrap();
        for key in [
            "lunar_year",
            "lunar_month",
            "lunar_day",
            "is_leap_month",
            "hour_branch",
            "solar_term_influence",
            "ming_gong_branch",
            "shen_gong_branch",
            "ziwei_branch",
            "palaces",
        ] {
            assert_eq!(aliased[key], canonical[key], "alias mismatch for {key}");
        }

        let invalid_zone = compute(&json!({
            "date": "2000-02-20", "time": "12:00", "zone": "not-a-zone",
            "latitude": 30.0, "longitude": 120.0, "gender": "男"
        }))
        .unwrap();
        assert_eq!(invalid_zone["completeCetianAvailable"], false);
        assert_eq!(invalid_zone["coreChartAvailable"], false);
        assert!(invalid_zone["palaces"].as_array().unwrap().is_empty());
        assert!(invalid_zone["missing_sections"]
            .as_array()
            .unwrap()
            .iter()
            .any(|section| section["section"] == "timezone"));
    }

    #[test]
    fn solar_input_fails_closed_outside_source_calendar_and_without_coordinates() {
        for (params, expected_section) in [
            (
                json!({"year": 3004, "month": 1, "day": 1, "hour": 0, "minute": 0,
                       "timezone": 8.0, "latitude": 30.0, "longitude": 120.0, "gender": "男"}),
                "lunar_date",
            ),
            (
                json!({"year": 4000, "month": 1, "day": 1, "hour": 0, "minute": 0,
                       "timezone": 8.0, "latitude": 30.0, "longitude": 120.0, "gender": "男"}),
                "lunar_date",
            ),
            (
                json!({"year": 2000, "month": 2, "day": 20, "hour": 12, "minute": 0,
                       "timezone": 8.0, "gender": "男"}),
                "coordinates",
            ),
            (
                json!({"year": 2000, "month": 2, "day": 30, "hour": 12, "minute": 0,
                       "timezone": 8.0, "latitude": 30.0, "longitude": 120.0, "gender": "男"}),
                "solar_date",
            ),
        ] {
            let chart = compute(&params).unwrap();
            assert_eq!(chart["completeCetianAvailable"], false);
            assert_eq!(chart["lunar_conversion_attempted"], true);
            assert!(chart["palaces"].as_array().unwrap().is_empty());
            assert!(
                chart["missing_sections"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .any(|section| section["section"] == expected_section),
                "expected {expected_section} in {}",
                chart["missing_sections"]
            );
        }

        // `external-verified` still needs an explicitly verified lunar date;
        // only the reference's actual `classic` algorithm can accept solar input.
        let external = compute(&json!({
            "year": 2000, "month": 2, "day": 20, "hour": 12, "minute": 0,
            "timezone": 8.0, "latitude": 30.0, "longitude": 120.0,
            "gender": "男", "method": "kentang", "lunar_mode": "external-verified"
        }))
        .unwrap();
        assert_eq!(external["completeCetianAvailable"], false);
        assert!(external["missing_sections"]
            .as_array()
            .unwrap()
            .iter()
            .any(|section| section["section"] == "lunar_mode"));
    }

    #[test]
    fn solar_input_keeps_civil_lunar_day_at_2300_like_sxtwl() {
        // sxtwl.fromSolar(date) does not advance the lunar day at 23:00; only
        // the hour branch is 子. 2000-02-20 is lunar 2000-01-16.
        for (hour, minute, branch) in [(22, 59, 11), (23, 0, 0), (23, 59, 0)] {
            let chart = compute(&json!({
                "year": 2000, "month": 2, "day": 20,
                "hour": hour, "minute": minute, "timezone": 8.0,
                "latitude": 30.0, "longitude": 120.0, "gender": "男"
            }))
            .unwrap();
            assert_eq!(chart["lunar_year"], 2000);
            assert_eq!(chart["lunar_month"], 1);
            assert_eq!(chart["lunar_day"], 16, "hour {hour}:{minute}");
            assert_eq!(chart["hour_branch"], branch, "hour {hour}:{minute}");
        }
    }

    /// 原版 `compute_cetian_ziwei_chart`（真实 sxtwl 农历 + Swiss 节气）逐字段对拍。
    #[test]
    fn original_python_complete_chart_568_cases_all_fields() {
        let oracle: Value = serde_json::from_str(include_str!(
            "../test-data/cetian-full-chart-oracle.json"
        ))
        .unwrap();
        let cases = oracle["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 568);
        let mut methods = std::collections::HashSet::new();
        for (index, case) in cases.iter().enumerate() {
            let expected = case["expected"].as_object().unwrap();
            methods.insert(expected["method"].as_str().unwrap());
            let got = compute(&case["params"])
                .unwrap_or_else(|error| panic!("case {index}: {error}"));
            for (key, want) in expected {
                let have = got
                    .get(key)
                    .unwrap_or_else(|| panic!("case {index}: missing output field {key}"));
                if key == "julian_day" {
                    let a = have.as_f64().unwrap();
                    let b = want.as_f64().unwrap();
                    assert!(
                        (a - b).abs() < 1e-7,
                        "case {index}: julian_day {a} != {b}"
                    );
                } else {
                    assert_eq!(
                        have, want,
                        "case {index}: original field {key} mismatch\nparams={}\nfull={}",
                        case["params"], got
                    );
                }
            }
        }
        assert_eq!(methods.len(), 2);
    }
}
