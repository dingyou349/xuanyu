//! 本命 objects 的 Python 富化段（profection/solararc 等「非 chart 段」与 `chart_obj` 共用）。
//!
//! 本模块实现 `PerChart.setupPlanets` 里与「度数/宿/月站/方位/得时」相关的 12 个键，外加
//! `su` / `mansion` 的 Python 表口径（Windows 引擎的旧表不同源，必须重算）。provenance：
//!
//! - `astrostudy/classical_tables.py:68-217`：
//!   `MASCULINE_DEGREES`/`degree_gender`、`SIGNS_ORDER`/`CHALDEAN_ORDER`/`SIGN_RULERS`、
//!   `monomoiria_ruler`(`:112`)、`ninth_part_sign`(`:120`)、`darijan_ruler`(`:129`)、
//!   `DEGREE_QUALITY`/`degree_quality`(`:146-178`)、`PITTED_DEGREES`/`AZEMENE_DEGREES`/
//!   `FORTUNE_DEGREES`/`special_degree`(`:182-217`)、`LUNAR_MANSIONS`/`mansion_of`(`:12-63`)。
//! - `astrostudy/perchart.py:1371-1388 setupOutOfBounds`：`eps = round(ECL_NUT[0], 4)`；
//!   `outOfBounds = |decl| > eps`；`oobDelta = round(|decl| - eps, 3)`。
//! - `astrostudy/perchart.py:1552 _stationState`：`stationMarking` 默认 off → 恒 `None`。
//! - `astrostudy/perchart.py:3080-3118 isAboveHorizon / hayyiz`：
//!   `dist = |closestdistance(mcRA, ra)|`，`dArc = 180 + 2*ascdiff(decl, lat)`，
//!   `above = dist <= dArc/2 + 0.0003`；`hayyiz` 依 sect/宫位奇偶/行星派系给出
//!   `Hayyiz / DemiHayyiz / InWrongPos / None`。
//! - `flatlib/props.py object.meanMotion`（`meanSpeed`）、`object.faction`（派系）。
//! - `flatlib/utils.py ascdiff/dnarcs/isAboveHorizon`。
//! - `flatlib/object.py:95-107 antiscia/cantiscia`：`norm(360 - lon + 180)` / `norm(360 - lon)`。
//!
//! 注意（profection 现象）：本函数以**输入 objects 自身的 `lon`** 计算 `su`/`mansion`/`antiscia`。
//! profection 金标的 `chart.objects` 是「已旋转后的 lon + 本命 su/antiscia」——因为 Python 在
//! `setupPlanets` 阶段（旋转前）就已算好这些派生值。契约层应先富化、再旋转（顺序不可反）。
use serde_json::{json, Map, Value};

/// `classical_tables.MASCULINE_DEGREES`（1 基闭区间）。
const MASCULINE_DEGREES: [&[(u32, u32)]; 12] = [
    &[(1, 7), (16, 22), (30, 30)],
    &[(8, 22)],
    &[(7, 17), (24, 27)],
    &[(1, 2), (8, 10), (22, 26), (30, 30)],
    &[(1, 5), (8, 13), (24, 30)],
    &[(8, 12), (21, 30)],
    &[(1, 5), (11, 21), (29, 30)],
    &[(1, 4), (11, 14), (24, 30)],
    &[(1, 2), (6, 12), (25, 30)],
    &[(1, 11), (20, 30)],
    &[(1, 5), (13, 18), (26, 30)],
    &[(1, 10), (21, 23), (29, 30)],
];

/// `classical_tables.DEGREE_QUALITY`（run-length，每宫和 30）。
const DEGREE_QUALITY: [&[(char, u32)]; 12] = [
    &[('D', 3), ('B', 5), ('D', 8), ('B', 4), ('E', 4), ('B', 5), ('E', 1)],
    &[('D', 3), ('B', 7), ('E', 2), ('B', 8), ('D', 5), ('B', 3), ('E', 2)],
    &[('B', 7), ('D', 3), ('B', 5), ('E', 2), ('B', 6), ('D', 5), ('E', 2)],
    &[('B', 12), ('D', 2), ('E', 4), ('S', 2), ('B', 8), ('E', 2)],
    &[('D', 10), ('S', 6), ('E', 5), ('B', 9)],
    &[('D', 6), ('B', 3), ('E', 2), ('B', 6), ('S', 4), ('E', 5), ('D', 4)],
    &[('B', 5), ('D', 5), ('B', 8), ('D', 3), ('B', 6), ('E', 3)],
    &[('D', 3), ('B', 5), ('E', 6), ('B', 6), ('S', 2), ('E', 5), ('D', 3)],
    &[('B', 9), ('D', 3), ('B', 7), ('S', 4), ('B', 7)],
    &[('D', 7), ('B', 3), ('S', 5), ('B', 4), ('D', 2), ('E', 4), ('D', 5)],
    &[('S', 4), ('B', 5), ('D', 4), ('B', 8), ('E', 4), ('B', 5)],
    &[('D', 6), ('B', 6), ('D', 6), ('B', 4), ('E', 3), ('B', 3), ('D', 2)],
];

const PITTED_DEGREES: [&[u32]; 12] = [
    &[6, 9, 11, 17, 24, 29],
    &[5, 13, 18, 24, 25, 29],
    &[2, 12, 17, 26, 30],
    &[12, 17, 23, 26, 30],
    &[6, 13, 15, 22, 23, 28],
    &[8, 13, 16, 21, 25],
    &[1, 7, 20, 30],
    &[9, 10, 22, 23, 27],
    &[7, 12, 15, 24, 27, 30],
    &[2, 7, 17, 22, 24, 28],
    &[1, 12, 17, 23, 29],
    &[4, 9, 24, 27, 28],
];
const AZEMENE_DEGREES: [&[u32]; 12] = [
    &[],
    &[6, 7, 8, 10],
    &[],
    &[9, 10, 11, 12, 13, 14, 15],
    &[18, 27, 28],
    &[],
    &[],
    &[19, 29],
    &[1, 7, 8, 18, 19],
    &[26, 27, 28, 29],
    &[10, 18, 19],
    &[],
];
const FORTUNE_DEGREES: [&[u32]; 12] = [
    &[19],
    &[3, 15, 27],
    &[11],
    &[1, 2, 3, 14, 15],
    &[3, 5, 7, 17],
    &[3, 12, 20],
    &[3, 5, 21],
    &[7, 12, 20],
    &[13, 20],
    &[12, 13, 14, 20],
    &[7, 17, 20],
    &[13, 20],
];

const CHALDEAN_ORDER: [&str; 7] = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"];
const SIGN_RULERS: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Saturn", "Jupiter",
];

/// `props.object.meanMotion`（`meanSpeed`）。
pub fn mean_speed(id: &str) -> Option<f64> {
    Some(match id {
        "Sun" | "Mercury" | "Venus" => 0.9833,
        "Moon" => 13.1833,
        "Mars" => 0.5166,
        "Jupiter" => 0.0833,
        "Saturn" => 0.0333,
        "Uranus" => 0.001,
        "Neptune" => 0.0001,
        "Pluto" | "Chiron" | "Pholus" | "Ceres" | "Pallas" | "Juno" | "Vesta" | "Intp_Apog"
        | "Intp_Perg" | "MoonSun" | "SaturnMars" | "JupiterVenus" => 0.00001,
        "North Node" | "South Node" | "Dark Moon" => 13.1833,
        "Purple Clouds" => 0.0357,
        "Syzygy" => 0.0,
        _ => return None,
    })
}

/// `props.object.faction`：`Diurnal`/`Nocturnal`/`Neutral`。
pub fn faction(id: &str) -> &'static str {
    match id {
        "Saturn" | "Jupiter" | "Sun" => "Diurnal",
        "Mars" | "Venus" | "Moon" => "Nocturnal",
        _ => "Neutral",
    }
}

fn sign_index(sign: &str) -> Option<usize> {
    crate::dignities::SIGN_LIST.iter().position(|s| *s == sign)
}

/// `classical_tables.degree_gender`：阳性度 → `masculine`，否则 `feminine`。
pub fn degree_gender(sign: &str, signlon: f64) -> Option<&'static str> {
    let idx = sign_index(sign)?;
    let deg = signlon as i64 as u32 + 1;
    for (lo, hi) in MASCULINE_DEGREES[idx] {
        if *lo <= deg && deg <= *hi {
            return Some("masculine");
        }
    }
    Some("feminine")
}

/// `classical_tables.degree_quality`：返回 `B/D/E/S`。
pub fn degree_quality(sign: &str, signlon: f64) -> Option<&'static str> {
    let idx = sign_index(sign)?;
    let mut s = signlon;
    if s < 0.0 {
        s = 0.0;
    }
    if s >= 30.0 {
        s = 29.999;
    }
    let mut acc = 0.0;
    for (q, len) in DEGREE_QUALITY[idx] {
        acc += *len as f64;
        if s < acc {
            return Some(match q {
                'B' => "B",
                'D' => "D",
                'E' => "E",
                _ => "S",
            });
        }
    }
    DEGREE_QUALITY[idx].last().map(|(q, _)| match q {
        'B' => "B",
        'D' => "D",
        'E' => "E",
        _ => "S",
    })
}

/// `classical_tables.special_degree`：命中才置键，全不命中 → `null`。
pub fn special_degree(sign: &str, signlon: f64) -> Value {
    let Some(idx) = sign_index(sign) else { return Value::Null };
    let mut deg = signlon as i64 + 1;
    if deg < 1 {
        deg = 1;
    }
    if deg > 30 {
        deg = 30;
    }
    let deg = deg as u32;
    let mut out = Map::new();
    if PITTED_DEGREES[idx].contains(&deg) {
        out.insert("pitted".into(), json!(true));
    }
    if AZEMENE_DEGREES[idx].contains(&deg) {
        out.insert("azemene".into(), json!(true));
    }
    if FORTUNE_DEGREES[idx].contains(&deg) {
        out.insert("fortune".into(), json!(true));
    }
    if out.is_empty() {
        Value::Null
    } else {
        Value::Object(out)
    }
}

/// `classical_tables.monomoiria_ruler`：连续迦勒底序，`floor(lon) % 7`。
pub fn monomoiria_ruler(lon: f64) -> Option<&'static str> {
    Some(CHALDEAN_ORDER[(lon as i64).rem_euclid(7) as usize])
}

/// `classical_tables.ninth_part_sign`：`floor(lon / (10/3)) % 12`。
pub fn ninth_part_sign(lon: f64) -> Option<&'static str> {
    Some(crate::dignities::SIGN_LIST[((lon / (10.0 / 3.0)) as i64).rem_euclid(12) as usize])
}

/// `classical_tables.darijan_ruler`：0–10° 本座庙主 / 10–20° 第 5 座 / 20–30° 第 9 座庙主。
pub fn darijan_ruler(sign: &str, signlon: f64) -> Option<&'static str> {
    let idx = sign_index(sign)?;
    let decan = if signlon < 0.0 {
        0
    } else {
        ((signlon / 10.0) as usize).min(2)
    };
    let target = (idx + decan * 4) % 12;
    Some(SIGN_RULERS[target])
}

/// `flatlib/utils.ascdiff`。
fn ascdiff(decl: f64, lat: f64) -> f64 {
    let x = decl.to_radians().tan() * lat.to_radians().tan();
    if x >= 1.0 {
        return 90.0;
    }
    if x <= -1.0 {
        return -90.0;
    }
    x.asin().to_degrees()
}

/// `flatlib/utils.dnarcs` → 昼弧 `dArc = 180 + 2*ascdiff`。
pub fn diurnal_arc(decl: f64, lat: f64) -> f64 {
    180.0 + 2.0 * ascdiff(decl, lat)
}

/// `flatlib/utils.py:91 eqCoords(lon, lat)` 的 RA 分量：`cotrans(..., -23.44)`。
/// 赤纬用固定 23.44°（Python 常量 `ECLI2EQ_OBLIQUITY = -23.44`），而 RA 与 ε 符号无关，
/// 故 `atan2(sinλ·cosε, cosλ)` 即精确等价（黄纬按 0 处理，同 `eqCoords(mc.lon, 0)`）。
pub fn eq_coords_ra(lon: f64) -> f64 {
    let lambda = lon.to_radians();
    let eps = 23.44_f64.to_radians();
    lambda
        .sin()
        .mul_add(eps.cos(), 0.0)
        .atan2(lambda.cos())
        .to_degrees()
        .rem_euclid(360.0)
}

/// `flatlib/utils.isAboveHorizon(ra, decl, mcRA, lat)`。
pub fn is_above_horizon(ra: f64, decl: f64, mc_ra: f64, lat: f64) -> bool {
    let d_arc = diurnal_arc(decl, lat);
    let dist = crate::aspects::closest_distance(mc_ra, ra).abs();
    dist <= d_arc / 2.0 + 0.0003
}

/// `PerChart.hayyiz`（`perchart.py:3089-3118`）。
pub fn hayyiz(id: &str, sign: &str, above_horizon: bool, is_diurnal: bool) -> &'static str {
    const SEVEN: [&str; 7] = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
    if !SEVEN.contains(&id) || !above_horizon {
        return "None";
    }
    let fact = faction(id);
    let Some(sigidx) = sign_index(sign) else { return "None" };
    let even = sigidx % 2 == 0;
    if is_diurnal && fact == "Diurnal" {
        if even {
            return "Hayyiz";
        }
        return "None";
    }
    if !is_diurnal && fact == "Diurnal" && !even {
        return "InWrongPos";
    }
    if !is_diurnal && fact == "Nocturnal" {
        if id == "Mars" {
            return if even { "Hayyiz" } else { "DemiHayyiz" };
        }
        if !even {
            return "Hayyiz";
        }
        return "None";
    }
    if is_diurnal && fact == "Nocturnal" && even {
        return "InWrongPos";
    }
    "None"
}

/// Python `round(x, 3)`（半偶）。
fn round3(v: f64) -> f64 {
    let scaled = v * 1000.0;
    let floor = scaled.floor();
    let diff = scaled - floor;
    let rounded = if (diff - 0.5).abs() < 1e-9 {
        if (floor as i64) % 2 == 0 {
            floor
        } else {
            floor + 1.0
        }
    } else {
        scaled.round()
    };
    rounded / 1000.0
}

/// Python `round(x, 4)`（半偶）。
pub(crate) fn round4(v: f64) -> f64 {
    let scaled = v * 10000.0;
    let floor = scaled.floor();
    let diff = scaled - floor;
    let rounded = if (diff - 0.5).abs() < 1e-9 {
        if (floor as i64) % 2 == 0 {
            floor
        } else {
            floor + 1.0
        }
    } else {
        scaled.round()
    };
    rounded / 10000.0
}

/// 富化单个 object（21 键基础 → 33 键，`su`/`mansion` 用 Python 表重算）。
///
/// `is_angle` 为真时走角度序列化器（16 键，无 12 富化键、无速度）。
pub fn enriched_object(
    obj: &Value,
    mc_ra: f64,
    lat: f64,
    eps: f64,
    is_diurnal: bool,
    natal_lon: Option<f64>,
    via_combusta: crate::chinese::ViaCombusta,
) -> Value {
    let id = obj["id"].as_str().unwrap_or("");
    let kind = obj["type"].as_str().unwrap_or("Generic");
    if kind == "Generic" && ["Asc", "Desc", "MC", "IC"].contains(&id) {
        return crate::chinese::serialize_angle(obj, natal_lon, via_combusta);
    }
    let Some(lon) = obj["lon"].as_f64() else { return obj.clone() };
    let sign = obj["sign"].as_str().unwrap_or("");
    let signlon = obj["signlon"].as_f64().unwrap_or(0.0);
    let decl = obj["decl"].as_f64().unwrap_or(0.0);
    let ra = obj["ra"].as_f64().unwrap_or(0.0);
    let mut out = obj.as_object().cloned().unwrap_or_default();
    // 28 宿（Python TERM_SU27）与阿拉伯月站（classical_tables），覆盖引擎旧表。
    out.insert("su".into(), json!(crate::chinese::su_of(sign, signlon).unwrap_or("")));
    out.insert("mansion".into(), crate::chinese::mansion_of(lon));
    // outOfBounds / oobDelta（perchart.py:1371-1388）
    out.insert("outOfBounds".into(), json!(decl.abs() > eps));
    out.insert("oobDelta".into(), json!(round3(decl.abs() - eps)));
    // WI-09/05 度数派生
    out.insert("degreeGender".into(), json!(degree_gender(sign, signlon)));
    out.insert("degreeQuality".into(), json!(degree_quality(sign, signlon)));
    out.insert("specialDegree".into(), special_degree(sign, signlon));
    out.insert("monomoiria".into(), json!(monomoiria_ruler(lon)));
    out.insert("ninthPart".into(), json!(ninth_part_sign(lon)));
    out.insert("darijan".into(), json!(darijan_ruler(sign, signlon)));
    // 留驻判定默认 off → None（perchart.py:1552-1558）
    out.insert("stationState".into(), Value::Null);
    // meanSpeed / aboveHorizon / hayyiz
    out.insert("meanSpeed".into(), json!(mean_speed(id)));
    let above = is_above_horizon(ra, decl, mc_ra, lat);
    out.insert("aboveHorizon".into(), json!(above));
    out.insert("hayyiz".into(), json!(hayyiz(id, sign, above, is_diurnal)));
    // antiscia / cantiscia：Python `obj.relocate(360 - lon + 180)` / `(360 - lon)`
    let anti_lon = (360.0 - lon + 180.0).rem_euclid(360.0);
    let canti_lon = (360.0 - lon).rem_euclid(360.0);
    out.insert("antisciaPoint".into(), point_of(anti_lon));
    out.insert("cantisciaPoint".into(), point_of(canti_lon));
    let _ = round4;
    Value::Object(out)
}

fn point_of(lon: f64) -> Value {
    let idx = ((lon / 30.0).floor() as usize).min(11);
    json!({
        "sign": crate::dignities::SIGN_LIST[idx],
        "signlon": lon % 30.0,
        "lon": lon,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn degree_helpers_match_python() {
        // 金标 profection b01 Sun(Aquarius 3.0012)：degreeGender masculine? 金标为 feminine 场景见下
        assert_eq!(degree_gender("Aries", 0.0), Some("masculine"));
        assert_eq!(degree_gender("Aries", 8.0), Some("feminine"));
        // 度数性质：白羊 0-3 暗 → D
        assert_eq!(degree_quality("Aries", 0.0), Some("D"));
        assert_eq!(degree_quality("Aries", 4.0), Some("B"));
        // 特殊度数：白羊 6 度为陷度
        assert_eq!(special_degree("Aries", 5.0)["pitted"], json!(true));
        assert_eq!(special_degree("Aries", 0.0), Value::Null);
        // 单度主星：0° 白羊第 1 度 = 土星
        assert_eq!(monomoiria_ruler(0.0), Some("Saturn"));
        assert_eq!(monomoiria_ruler(7.0), Some("Saturn"));
        // 九分：0-3.333 → Aries
        assert_eq!(ninth_part_sign(0.0), Some("Aries"));
        assert_eq!(ninth_part_sign(3.34), Some("Taurus"));
        // Darijan：白羊 0-10° → 白羊庙主 Mars；10-20° → Leo 庙主 Sun
        assert_eq!(darijan_ruler("Aries", 0.0), Some("Mars"));
        assert_eq!(darijan_ruler("Aries", 12.0), Some("Sun"));
    }

    #[test]
    fn horizon_and_hayyiz_match_python() {
        // 北京 lat 39.9，Sun ra 281.393 decl -23.029 mcRA 275.415 → 金标 aboveHorizon true
        assert!(is_above_horizon(281.39309719654113, -23.02900126910559, 275.4152544219179, 39.9));
        // 日盘 + 昼派 + 偶数宫位（Aquarius idx 10）→ Hayyiz
        assert_eq!(hayyiz("Sun", "Aquarius", true, true), "Hayyiz");
        // 日盘 + 昼派 + 奇数宫位（Taurus idx 1）→ None
        assert_eq!(hayyiz("Sun", "Taurus", true, true), "None");
        // 夜盘 + 昼派 + 奇数宫位（Taurus idx 1）→ InWrongPos
        assert_eq!(hayyiz("Sun", "Taurus", true, false), "InWrongPos");
        // 夜盘 + 夜派火星 + 偶数 → Hayyiz / 奇数 → DemiHayyiz
        assert_eq!(hayyiz("Mars", "Aries", true, false), "Hayyiz");
        assert_eq!(hayyiz("Mars", "Taurus", true, false), "DemiHayyiz");
        // 水星中性 → None
        assert_eq!(hayyiz("Mercury", "Aries", true, true), "None");
    }
}
