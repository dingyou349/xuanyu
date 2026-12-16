//! 真太阳时偏移（`astrostudy/jieqi/realsuntime.py` 逐行移植）。
//!
//! provenance：`.runtime/core/<sha>/project/astropy/astrostudy/jieqi/realsuntime.py`
//! - `days` @4-52 / `offsets` @54-142：按月日的均时差表（366 项，含 02-29），单位**秒**。
//!   表值直接照抄参考源码的算术表达式求值结果（如 `-3 * 60 - 9` = -189）。
//! - `initOffsetMap` @146-152 → 本文件的 `offset_seconds`。
//! - `getOffset` @154-164：`lonTmDelta = (gpsLon - baseLon) * 240`；
//!   `off` → 0、`mean` → `int(lonTmDelta)`、`true` → `int(lonTmDelta + realsun)`。
//! - `getBaseLonByZone` @170-197：数值时区直接 ×15；`±HH:MM` 取 `(h + m/60) * 15`，符号决定正负。
//! - `getOffsetByDate` @199-213：`birth` 剥负号与时刻后取 `MM-DD`，`lon` 走
//!   `convertLonStrToDegree`（`helper.py:117-139`）。
//!
//! ## 为什么必须有这张表（不要用解析式替代）
//! 参考实现用的是**固化均时差表**（按月日 366 项，逐年不变），不是天文算法算出的当日均时差。
//! `xuanyu_bazi::bazi_calendar::equation_of_time_minutes`（Meeus 解析式）与这张表在 2000-01-01
//! 差 1 秒级：表值 -189 秒 vs 解析式 -191 秒 —— 足以把 `timerStar` 的行星时序号挪一格。
//! 两个口径分别服务于不同参考实现（Java `RealSunTimeOffset` vs Python `realsuntime`），
//! **不可互换**。
use serde_json::Value;

/// 每月首日的表索引（`days` 数组按 01-01..12-31 顺序、含 02-29）。
const MONTH_START: [usize; 13] = [0, 0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];

/// `realsuntime.py:54-142 offsets`（366 项，单位秒；正 = 日晷快于平太阳）。
const OFFSETS: [i64; 366] = [
    -189, -218, -246, -273, -301, -327, -354, -380, -405, -430, -455, -479,
    -502, -525, -547, -568, -589, -609, -628, -647, -665, -682, -698, -714,
    -728, -742, -755, -779, -790, -799, -817, -824, -830, -836, -841, -845,
    -849, -851, -853, -854, -855, -854, -853, -851, -848, -845, -841, -836,
    -831, -824, -818, -810, -802, -793, -784, -774, -763, -752, -741, -728,
    -716, -703, -689, -675, -661, -647, -632, -616, -601, -585, -568, -552,
    -535, -518, -501, -484, -466, -449, -431, -413, -395, -377, -358, -340,
    -322, -304, -285, -267, -249, -231, -213, -196, -178, -161, -144, -127,
    -110, -93, -77, -61, -46, -30, -16, -1, 13, 27, 41, 54,
    66, 79, 91, 102, 113, 124, 134, 143, 153, 161, 169, 177,
    184, 190, 196, 201, 206, 210, 217, 216, 219, 220, 222, 222,
    222, 222, 221, 219, 217, 214, 211, 207, 203, 198, 193, 187,
    181, 174, 167, 159, 151, 142, 133, 124, 114, 104, 94, 83,
    72, 60, 48, 36, 24, 12, 1, -14, -39, -52, -65, -78,
    -91, -105, -117, -130, -143, -156, -168, -181, -193, -205, -217, -229,
    -240, -251, -262, -273, -283, -293, -302, -311, -320, -328, -336, -343,
    -350, -356, -362, -368, -372, -376, -380, -383, -385, -387, -389, -389,
    -389, -389, -388, -386, -384, -381, -377, -373, -368, -363, -357, -351,
    -344, -336, -328, -319, -310, -300, -290, -279, -267, -255, -242, -229,
    -216, -201, -187, -171, -156, -140, -123, -107, -89, -72, -54, -35,
    -17, -2, 21, 41, 60, 80, 100, 121, 141, 162, 183, 183,
    204, 225, 246, 267, 288, 310, 331, 353, 374, 395, 417, 438,
    459, 480, 501, 522, 542, 562, 582, 602, 621, 640, 659, 678,
    696, 696, 713, 731, 748, 764, 780, 796, 796, 811, 825, 839,
    853, 866, 878, 890, 901, 912, 921, 931, 940, 948, 955, 961,
    967, 972, 976, 980, 982, 984, 985, 984, 984, 983, 981, 977,
    973, 969, 963, 956, 949, 941, 932, 922, 911, 900, 887, 877,
    860, 846, 830, 814, 797, 779, 760, 741, 721, 700, 678, 656,
    633, 609, 585, 561, 535, 509, 483, 456, 429, 402, 374, 346,
    317, 288, 259, 230, 201, 171, 142, 112, 82, 52, 23, -7,
    -37, -66, -96, -125, -154, -183,
];

/// `realsuntime.py:146-152 initOffsetMap` 的 `offsetMap[MM-DD]` 取值。
fn offset_seconds(month: usize, day: usize) -> Result<i64, String> {
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return Err(format!("realsuntime: 非法月日 {month}-{day}"));
    }
    let index = MONTH_START[month] + day - 1;
    OFFSETS
        .get(index)
        .copied()
        .ok_or_else(|| format!("realsuntime: 月日 {month}-{day} 越出 366 项表"))
}

/// `helper.py:117-139 convertLonStrToDegree`：数值原样；无 e/w 字母按浮点容错；
/// 否则 `(deg + min/60) * 正负号`（`min` 解析失败按 0）。
pub fn convert_lon_str_to_degree(lon: &Value) -> f64 {
    convert_direction_str(lon, 'e', 'w')
}

/// `helper.py:90-114 convertLatStrToDegree`：与经度版同一规则，方向字母换成 n/s。
pub fn convert_lat_str_to_degree(lat: &Value) -> f64 {
    convert_direction_str(lat, 'n', 's')
}

/// 经/纬串公共解析：方向字母 → 正负号，`deg + min/60`。
fn convert_direction_str(value: &Value, positive: char, negative: char) -> f64 {
    let text = match value {
        Value::Number(number) => return number.as_f64().unwrap_or(0.0),
        Value::String(text) => text.trim().to_lowercase(),
        _ => return 0.0,
    };
    if !text.contains(positive) && !text.contains(negative) {
        return text.parse::<f64>().unwrap_or(0.0);
    }
    let (body, sign) = match text.split_once(positive) {
        Some((head, tail)) => (format!("{head} {tail}"), 1.0),
        None => match text.split_once(negative) {
            Some((head, tail)) => (format!("{head} {tail}"), -1.0),
            None => (text.clone(), 1.0),
        },
    };
    let mut parts = body.split_whitespace();
    let deg = parts.next().and_then(|p| p.parse::<f64>().ok()).unwrap_or(0.0);
    // Python：`int(parts[1]) if parts[1] else 0`，ValueError 时也按 0
    //（`"119e19:30"` 这类带冒号的串在参考侧同样落到 0）。
    let minute = parts
        .next()
        .map(|p| p.trim().parse::<i64>().unwrap_or(0))
        .unwrap_or(0);
    (deg + minute as f64 / 60.0) * sign
}

/// `realsuntime.py:170-197 getBaseLonByZone`：时区串 → 基准经度（度）。
pub fn base_lon_by_zone(zone: &Value) -> f64 {
    if let Some(number) = zone.as_f64() {
        return number * 15.0;
    }
    let text = zone.as_str().unwrap_or("").trim().to_string();
    if text.is_empty() {
        return 0.0;
    }
    let head = text.chars().next().unwrap_or('+');
    if head != '+' && head != '-' && !text.contains(':') {
        return text.parse::<f64>().map(|v| v * 15.0).unwrap_or(0.0);
    }
    let negative = head == '-';
    let rest: String = text.chars().skip(1).collect();
    let mut parts = rest.split(':');
    let hours = parts
        .next()
        .map(|p| p.trim().parse::<f64>().unwrap_or(0.0))
        .unwrap_or(0.0);
    let minutes = parts
        .next()
        .filter(|p| !p.trim().is_empty())
        .map(|p| p.trim().parse::<f64>().unwrap_or(0.0))
        .unwrap_or(0.0);
    let lon = (hours + minutes / 60.0) * 15.0;
    if negative {
        -lon
    } else {
        lon
    }
}

/// `realsuntime.py:154-164 getOffset`（mode ∈ `true`/`mean`/`off`，其余按 `true`）。
pub fn get_offset(month: usize, day: usize, gps_lon: f64, base_lon: f64, mode: &str) -> Result<i64, String> {
    let lon_tm_delta = (gps_lon - base_lon) * 240.0;
    match mode {
        "off" => Ok(0),
        "mean" => Ok(lon_tm_delta.trunc() as i64),
        _ => {
            let realsun = offset_seconds(month, day)? as f64;
            // Python `int()` 向零截断（不是 floor），负值区间务必保持。
            Ok((lon_tm_delta + realsun).trunc() as i64)
        }
    }
}

/// `realsuntime.py:199-213 getOffsetByDate`：`birth` = `YYYY-MM-DD` → 偏移秒。
pub fn offset_by_date(birth: &str, zone: &Value, lon: &Value, mode: &str) -> Result<i64, String> {
    let text = birth.trim();
    let unsigned = text.strip_prefix('-').unwrap_or(text);
    let date_part = unsigned.split(' ').next().unwrap_or(unsigned);
    let parts: Vec<&str> = date_part.split('-').collect();
    if parts.len() < 3 {
        return Err(format!("realsuntime: 无法从 birth={birth} 取月日"));
    }
    let month: usize = parts[parts.len() - 2]
        .parse()
        .map_err(|_| format!("realsuntime: birth={birth} 月非法"))?;
    let day: usize = parts[parts.len() - 1]
        .parse()
        .map_err(|_| format!("realsuntime: birth={birth} 日非法"))?;
    let base_lon = base_lon_by_zone(zone);
    let gps_lon = convert_lon_str_to_degree(lon);
    get_offset(month, day, gps_lon, base_lon, mode)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn table_matches_reference_entries() {
        // 抽查参考源码里带转录修正注释的三处：01-01、04-10、12-25。
        assert_eq!(offset_seconds(1, 1).unwrap(), -189);
        assert_eq!(offset_seconds(4, 10).unwrap(), -46);
        assert_eq!(offset_seconds(12, 25).unwrap(), -7);
        // 02-29 在表内（days 数组含 29 日），索引 59。
        assert_eq!(offset_seconds(2, 29).unwrap(), OFFSETS[59]);
        assert_eq!(offset_seconds(12, 31).unwrap(), OFFSETS[365]);
    }

    #[test]
    fn base_lon_matches_reference_examples() {
        assert!((base_lon_by_zone(&json!("+08:00")) - 120.0).abs() < 1e-12);
        assert!((base_lon_by_zone(&json!("+05:45")) - 86.25).abs() < 1e-12);
        assert!((base_lon_by_zone(&json!("-04:30")) + 67.5).abs() < 1e-12);
        assert!((base_lon_by_zone(&json!("+19:59")) - 299.75).abs() < 1e-12);
        assert!((base_lon_by_zone(&json!(8)) - 120.0).abs() < 1e-12);
    }

    #[test]
    fn convert_geo_str_to_degree_matches_flatlib_rule() {
        assert!((convert_lon_str_to_degree(&json!("119e19")) - 119.316_666_666_666_66).abs() < 1e-12);
        assert!((convert_lat_str_to_degree(&json!("26n04")) - 26.066_666_666_666_666).abs() < 1e-12);
        assert!((convert_lat_str_to_degree(&json!("33s52")) + 33.866_666_666_666_666).abs() < 1e-12);
        // `int("23:45")` 在参考侧抛 ValueError → min 按 0（整串只取度数部分）。
        assert!((convert_lon_str_to_degree(&json!("116e23:45")) - 116.0).abs() < 1e-12);
        assert!((convert_lon_str_to_degree(&json!(119.5)) - 119.5).abs() < 1e-12);
    }

    #[test]
    fn offset_by_date_matches_reference_probe() {
        // 参考实测（固定核心 Python，2000-01-01 +08:00 lat 26n04 lon 119e19）→ -353 秒。
        let value = offset_by_date("2000-01-01", &json!("+08:00"), &json!("119e19"), "true").unwrap();
        assert_eq!(value, -353);
        // mean 档只看经度差：(119.3166…-120)*240 = -164.0 → int → -164。
        let mean = offset_by_date("2000-01-01", &json!("+08:00"), &json!("119e19"), "mean").unwrap();
        assert_eq!(mean, -164);
        // off 档恒 0。
        let off = offset_by_date("2000-01-01", &json!("+08:00"), &json!("119e19"), "off").unwrap();
        assert_eq!(off, 0);
    }
}
