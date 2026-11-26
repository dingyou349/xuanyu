//! 七政四餘流時盤（原版 `vendor/kinastro/astro/qizheng/qizheng_transit.py` 逐字移植）。
//!
//! 与原版一致：七政用 `calc_ut` 默认星历（Swiss），四餘為計都=MEAN_NODE、
//! 羅睺=計都+180°、月孛=MEAN_APOG、紫氣=OSCU_APOG。流時盤**不計算**宿度/高度，
//! 因此这些字段保持原版 dataclass 默认值（空串 / 0 / -1 / false），由契约层
//! 原样输出，不补造数值。

use horosa_ephe::{reverse_julian_day, EphemerisSession, SPEED, SWIEPH};
use serde_json::{json, Value};

/// 原版 `constants.TWELVE_SIGNS_WESTERN`。
const TWELVE_SIGNS_WESTERN: [&str; 12] = [
    "白羊", "金牛", "雙子", "巨蟹", "獅子", "處女", "天秤", "天蠍", "射手", "摩羯", "水瓶", "雙魚",
];

/// 原版 `constants.TWELVE_SIGNS_CHINESE`。
const TWELVE_SIGNS_CHINESE: [&str; 12] = [
    "戌宮(降婁)",
    "酉宮(大梁)",
    "申宮(實沈)",
    "未宮(鶉首)",
    "午宮(鶉火)",
    "巳宮(鶉尾)",
    "辰宮(壽星)",
    "卯宮(大火)",
    "寅宮(析木)",
    "丑宮(星紀)",
    "子宮(玄枵)",
    "亥宮(娵訾)",
];

/// 原版 `constants.FIVE_ELEMENTS`（含四餘）。
fn five_element(name: &str) -> &'static str {
    match name {
        "太陽" => "日",
        "太陰" => "月",
        "水星" => "水",
        "金星" => "金",
        "火星" => "火",
        "木星" => "木",
        "土星" => "土",
        "羅睺" => "火",
        "計都" => "土",
        "月孛" => "水",
        "紫氣" => "木",
        _ => "",
    }
}

fn norm360(v: f64) -> f64 {
    v.rem_euclid(360.0)
}

fn sign_index(lon: f64) -> usize {
    (norm360(lon) / 30.0).floor() as usize % 12
}

/// 原版 `PlanetPosition` 的（未 display 的）字段集合；默认值与原版 dataclass 一致。
fn planet(name: &str, lon: f64, lat: f64, retrograde: bool) -> Value {
    let lon = norm360(lon);
    json!({
        "name": name,
        "longitude": lon,
        "latitude": lat,
        "sign_western": TWELVE_SIGNS_WESTERN[sign_index(lon)],
        "sign_chinese": TWELVE_SIGNS_CHINESE[sign_index(lon)],
        "sign_degree": norm360(lon) % 30.0,
        "element": five_element(name),
        "retrograde": retrograde,
        "palace_index": -1,
        "mansion_name": "",
        "mansion_degree": 0.0,
        "sign_element": "",
        "is_qidu": false,
        "altitude": 0.0,
    })
}

/// 原版 `compute_transit(year, month, day, hour, minute, timezone)`。
pub fn compute_transit(
    year: i32,
    month: u32,
    day: u32,
    hour: i64,
    minute: i64,
    timezone: f64,
) -> Result<Value, String> {
    let decimal_hour = hour as f64 + minute as f64 / 60.0 - timezone;
    let jd = horosa_ephe::julian_day(year, month, day, decimal_hour, true);
    let swe = EphemerisSession::new(None)?;

    let mut planets: Vec<Value> = Vec::with_capacity(11);
    for (name, body) in [
        ("太陽", 0),
        ("太陰", 1),
        ("水星", 2),
        ("金星", 3),
        ("火星", 4),
        ("木星", 5),
        ("土星", 6),
    ] {
        let raw = swe.planet(jd, body, SWIEPH | SPEED)?;
        planets.push(planet(name, raw[0], raw[1], raw[3] < 0.0));
    }
    let ketu = swe.planet(jd, 10, SWIEPH | SPEED)?;
    let ketu_lon = norm360(ketu[0]);
    planets.push(planet("羅睺", ketu_lon + 180.0, -ketu[1], false));
    planets.push(planet("計都", ketu_lon, ketu[1], false));
    let yuebei = swe.planet(jd, 12, SWIEPH | SPEED)?;
    planets.push(planet("月孛", yuebei[0], yuebei[1], false));
    let ziqi = swe.planet(jd, 13, SWIEPH | SPEED)?;
    planets.push(planet("紫氣", ziqi[0], ziqi[1], false));

    Ok(json!({
        "year": year,
        "month": month,
        "day": day,
        "hour": hour,
        "minute": minute,
        "timezone": timezone,
        "julian_day": jd,
        "planets": planets,
    }))
}

/// 原版 `compute_transit_now(timezone)`：UTC 当前时刻换算到给定时区。
pub fn compute_transit_now(timezone: f64) -> Result<Value, String> {
    let seconds = horosa_ephe::runtime_clock::unix_now()
        .map_err(|e| format!("系统时间不可用: {e}"))?
        .as_secs_f64();
    let jd_ut = 2440587.5 + seconds / 86400.0;
    let local_jd = jd_ut + timezone / 24.0;
    let (year, month, day, hour_f) = reverse_julian_day(local_jd, true);
    let hour = hour_f.floor() as i64;
    let minute = ((hour_f - hour as f64) * 60.0).floor() as i64;
    compute_transit(year, month, day, hour, minute, timezone)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn golden_b01_transit_matches_natal_longitudes() {
        // 同一时刻的流时盘必须与本命黄经一致（同 Swiss 调用口径）。
        let out = compute_transit(1990, 1, 1, 12, 0, 8.0).expect("real transit");
        assert_eq!(out["julian_day"], json!(2447892.6666666665));
        let planets = out["planets"].as_array().unwrap();
        assert_eq!(planets.len(), 11);
        assert_eq!(planets[0]["name"], json!("太陽"));
        assert!((planets[0]["longitude"].as_f64().unwrap() - 280.47443215639436).abs() < 1e-9);
        assert_eq!(planets[7]["name"], json!("羅睺"));
        assert_eq!(planets[8]["name"], json!("計都"));
        // 四餘的宿度字段保持原版默认（未计算），不得补造
        assert_eq!(planets[8]["mansion_name"], json!(""));
        assert_eq!(planets[8]["mansion_degree"], json!(0.0));
    }
}
