//! 契约层 qizhengkin 需要的两段原版后处理：
//! 1. 星曜高度角（原版 `calculator.compute_chart` 的 `swe.azalt(..., ECL2HOR, ...)`）；
//! 2. 两套二十八宿系统字典（原版 `webqizhengkinsrv._mansion_system_to_dict`）。
//!
//! 这里不新增算法：高度角走 Swiss `swe_azalt`，宿界/距星/动物/四象全部来自
//! `qizheng_tables`（机械提取自原版 `constants.py`）。

use crate::qizheng_tables as t;
use horosa_ephe::EphemerisSession;
use serde_json::{json, Value};

const EARTHLY_BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];

const ZODIAC_SIGN_ELEMENTS: [&str; 12] = [
    "火", "金", "水", "月", "日", "水", "金", "火", "木", "土", "土", "木",
];
const SIGN_IDX_TO_BRANCH: [usize; 12] = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 11];

/// 原版 `PlanetPosition` 中本模块关心的字段。
#[derive(Clone)]
pub struct KinPlanet {
    pub name: String,
    pub longitude: f64,
    pub latitude: f64,
    pub retrograde: bool,
    pub altitude: f64,
}

fn norm360(v: f64) -> f64 {
    v.rem_euclid(360.0)
}

/// Python `round(x, 1)`（ties-to-even；Rust 的定点格式同为 ties-to-even）。
fn py_round1(v: f64) -> f64 {
    format!("{v:.1}").parse::<f64>().unwrap_or(v)
}

/// Python `round(x)`（ties-to-even），用于角秒进位。
fn py_round0(v: f64) -> i64 {
    format!("{v:.0}").parse::<i64>().unwrap_or(0)
}

/// 为每个星曜计算真实地平高度角；原版用出生地经纬度与
/// `swe.azalt(jd, ECL2HOR, geopos, 0, 0, (lon, lat, 0))`。
///
/// Swiss `swe_azalt` 本身是几何转换（不做大气折射），horosa-ephe 的
/// `horizontal_qizheng_election` 与其同一 FFI 调用；气压/温度参数不影响返回值
/// （已用原版金标逐星校验）。
pub fn with_altitudes(
    jd: f64,
    geo_longitude: f64,
    geo_latitude: f64,
    planets: &[(String, f64, f64, bool)],
) -> Result<Vec<KinPlanet>, String> {
    let swe = EphemerisSession::new(None)?;
    let mut out = Vec::with_capacity(planets.len());
    for (name, longitude, latitude, retrograde) in planets {
        let horiz = swe.horizontal_qizheng_election(
            jd,
            geo_longitude,
            geo_latitude,
            0.0,
            *longitude,
            *latitude,
        );
        out.push(KinPlanet {
            name: name.clone(),
            longitude: *longitude,
            latitude: *latitude,
            retrograde: *retrograde,
            altitude: py_round1(horiz[1]),
        });
    }
    Ok(out)
}

/// 原版 `_ecl_to_mansion_text(lon)`。
pub fn ecl_to_mansion_text(lon: f64) -> String {
    let lon = norm360(lon);
    let sign_idx = (lon / 30.0).floor() as usize % 12;
    let sign_deg = lon - (sign_idx as f64) * 30.0;
    let branch_idx = SIGN_IDX_TO_BRANCH[sign_idx];
    let branch_name = EARTHLY_BRANCHES[branch_idx];
    let sign_elem = ZODIAC_SIGN_ELEMENTS[sign_idx];
    let mut deg_int = sign_deg.floor() as i64;
    let remaining = (sign_deg - deg_int as f64) * 60.0;
    let mut arc_min = remaining.floor() as i64;
    let mut arc_sec = py_round0((remaining - arc_min as f64) * 60.0);
    if arc_sec == 60 {
        arc_sec = 0;
        arc_min += 1;
    }
    if arc_min == 60 {
        arc_min = 0;
        deg_int += 1;
    }
    if deg_int >= 30 {
        deg_int = 0;
    }
    format!("{deg_int:02}{branch_name}{sign_elem}{arc_min:02}'{arc_sec:02}")
}

/// 原版 `_mansion_for_lon(lon, mansion_list)` → `(宿名, 宿元素, 宿起始, 入宿度)`。
fn mansion_for_lon<'a>(
    lon: f64,
    table: &'a [(&'a str, &'a str, &'a str, &'a str, f64); 28],
) -> (&'a str, &'a str, f64, f64) {
    let lon = norm360(lon);
    let mut ordered: Vec<usize> = (0..table.len()).collect();
    ordered.sort_by(|a, b| {
        norm360(table[*a].4)
            .total_cmp(&norm360(table[*b].4))
            .then_with(|| table[*a].0.cmp(table[*b].0))
    });
    let mut selected = *ordered.last().unwrap();
    for idx in &ordered {
        let start = norm360(table[*idx].4);
        if lon >= start {
            selected = *idx;
        } else {
            break;
        }
    }
    let start_lon = norm360(table[selected].4);
    let degree = if lon < start_lon {
        lon + 360.0 - start_lon
    } else {
        lon - start_lon
    };
    let row = table[selected];
    (row.0, row.1, start_lon, degree)
}

fn mansion_system(
    label: &str,
    table: &[(&str, &str, &str, &str, f64); 28],
    planets: &[KinPlanet],
) -> Value {
    let boundaries: Vec<Value> = table
        .iter()
        .map(|(name, element, animal, group, start_lon)| {
            json!({
                "name": format!("{name}{element}"),
                "animal": animal,
                "group": group,
                "position": ecl_to_mansion_text(*start_lon),
            })
        })
        .collect();
    let rows: Vec<Value> = planets
        .iter()
        .map(|planet| {
            let (mansion, mansion_element, mansion_start, degree) =
                mansion_for_lon(planet.longitude, table);
            json!({
                "name": planet.name,
                "element": element_of(&planet.name),
                "mansion": mansion,
                "mansionElement": mansion_element,
                "mansionDegree": ecl_to_mansion_text(mansion_start + degree),
                "zodiacPosition": ecl_to_mansion_text(planet.longitude),
                "altitude": format!("{:.1}°", planet.altitude),
                "status": if planet.retrograde { "逆行" } else { "顺行" },
            })
        })
        .collect();
    json!({ "label": label, "boundaries": boundaries, "planets": rows })
}

/// 原版 `constants.FIVE_ELEMENTS`。
fn element_of(name: &str) -> &'static str {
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

/// 原版 `_mansions_to_dict(chart)`：今制 + 古制两套。
pub fn mansion_systems(planets: &[KinPlanet]) -> Value {
    Value::Array(vec![
        mansion_system("今制", &t::MANSION_META_LIMING, planets),
        mansion_system("古制", &t::MANSION_META_ANCIENT, planets),
    ])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ecl_text_matches_original_format() {
        // 原版金标 b01：太阳 280.4744° → 10丑土28'28
        assert_eq!(ecl_to_mansion_text(280.47443215639436), "10丑土28'28");
    }

    #[test]
    fn mansion_degree_is_relative_to_static_boundary() {
        let (name, element, _start, degree) =
            mansion_for_lon(280.47443215639436, &t::MANSION_META_BASE);
        assert_eq!((name, element), ("斗", "木"));
        assert!((degree - 0.2969321563943481).abs() < 1e-12);
    }
}

/// 原版 `_check_qidu(sign_degree, mansion_degree, mansion_width)`。
///
/// `qizheng_natal` 对四餘固定 `isQidu=false`，但原版 `compute_chart` 对四餘同样
/// 调用该函数；契约层统一用本函数重算，避免沿用固定值。
pub fn is_qidu(lon: f64, mansion_name: &str, mansion_degree: f64) -> bool {
    const QIDU_THRESHOLD: f64 = 1.5;
    let sign_degree = norm360(lon) % 30.0;
    if sign_degree <= QIDU_THRESHOLD || sign_degree >= 30.0 - QIDU_THRESHOLD {
        return true;
    }
    let Some(index) = t::MANSION_META_BASE
        .iter()
        .position(|(name, _, _, _, _)| *name == mansion_name)
    else {
        return false;
    };
    let start = norm360(t::MANSION_META_BASE[index].4);
    let next = norm360(t::MANSION_META_BASE[(index + 1) % 28].4);
    let width = (next - start).rem_euclid(360.0);
    mansion_degree <= QIDU_THRESHOLD || mansion_degree >= width - QIDU_THRESHOLD
}
