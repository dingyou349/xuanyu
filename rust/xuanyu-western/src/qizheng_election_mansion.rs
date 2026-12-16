//! Original perchart.py IAU precession and seven-body scanner dynamic mansion
//! mapping. All 28 star source records and base longitudes come from original
//! Python constants. Swiss inputs (true obliquity, user sidereal ayanamsha)
//! supplied at runtime separately. No frozen star/ayanamsha approximations.
use serde_json::{json, Value};
use std::sync::OnceLock;
fn source() -> &'static Value {
    static TABLE: OnceLock<Value> = OnceLock::new();
    TABLE.get_or_init(|| {
        serde_json::from_str(include_str!(
            "../resources/qizheng-election-mansion-original-tables.json"
        ))
        .expect("original star table readable")
    })
}
fn number(p: &Value, key: &str) -> Result<f64, String> {
    let x = p[key]
        .as_f64()
        .ok_or_else(|| format!("{key}: numeric value required"))?;
    if !x.is_finite() {
        return Err(format!("{key}: finite value required"));
    }
    Ok(x)
}
fn records() -> Result<&'static Vec<Value>, String> {
    source()["MOIRA_DISTAR_J2000"]
        .as_array()
        .ok_or("original 28 source stars missing".into())
}
fn single(rec: &Value, jd: f64, obliquity: f64) -> Result<(String, f64), String> {
    let rec = rec
        .as_array()
        .filter(|v| v.len() == 10)
        .ok_or("original J2000 star record malformed")?;
    let f = |i: usize| -> Result<f64, String> {
        rec[i]
            .as_f64()
            .ok_or_else(|| format!("original star record[{i}] not numeric"))
    };
    let name = rec[0]
        .as_str()
        .ok_or("original star name missing")?
        .to_string();
    let mut ra = (f(1)? + f(2)? / 60. + f(3)? / 3600.) * 15.;
    let mut dec = f(4)? * (f(5)? + f(6)? / 60. + f(7)? / 3600.);
    let yr = (jd - 2451545.) / 365.25;
    ra += f(8)? * 0.01 * 15. * yr / 3600.;
    dec += f(9)? * 0.01 * yr / 3600.;
    let t = (jd - 2451545.) / 36525.;
    let zeta = (2306.2181 * t + 0.30188 * t * t + 0.017998 * t.powi(3)) / 3600.;
    let z = (2306.2181 * t + 1.09468 * t * t + 0.018203 * t.powi(3)) / 3600.;
    let th = (2004.3109 * t - 0.42665 * t * t - 0.041833 * t.powi(3)) / 3600.;
    let rr = ra.to_radians();
    let dr = dec.to_radians();
    let zz = zeta.to_radians();
    let z = z.to_radians();
    let theta = th.to_radians();
    let a = dr.cos() * (rr + zz).sin();
    let b = theta.cos() * dr.cos() * (rr + zz).cos() - theta.sin() * dr.sin();
    let c = theta.sin() * dr.cos() * (rr + zz).cos() + theta.cos() * dr.sin();
    // z was already converted from degrees into radians above: do not convert twice.
    let ra_d = a.atan2(b) + z;
    let dec_d = c.asin();
    let eps = obliquity.to_radians();
    let lon = (ra_d.sin() * eps.cos() + dec_d.tan() * eps.sin())
        .atan2(ra_d.cos())
        .to_degrees()
        .rem_euclid(360.);
    Ok((name, lon))
}
pub fn distars(jd: f64, obliquity: f64) -> Result<Vec<(String, f64)>, String> {
    if !jd.is_finite() || !obliquity.is_finite() || obliquity.abs() > 45. {
        return Err("invalid original Swiss ecliptic obliquity".into());
    }
    records()?
        .iter()
        .map(|r| single(r, jd, obliquity))
        .collect()
}
pub fn bounds(
    mode: i64,
    jd: f64,
    obliquity: f64,
    ayanamsha: f64,
) -> Result<Vec<(f64, String)>, String> {
    if !jd.is_finite() || !ayanamsha.is_finite() || !obliquity.is_finite() {
        return Err("nonfinite original 28 xiu arguments".into());
    }
    let mut pairs = match mode {
        2 => distars(jd, obliquity)?
            .into_iter()
            .map(|(n, lon)| (lon, n))
            .collect::<Vec<_>>(),
        3 => source()["MOIRA_KAIXI_STELLAR_DEGREES"]
            .as_array()
            .ok_or("Kaixi source degrees missing")?
            .iter()
            .enumerate()
            .map(|(i, lon)| -> Result<(f64, String), String> {
                Ok((
                    (lon.as_f64().ok_or("Kaixi source numeric degrees missing")? + ayanamsha)
                        .rem_euclid(360.),
                    source()["MOIRA_STELLAR_ORDER"][i]
                        .as_str()
                        .ok_or("Kaixi star sequence missing")?
                        .to_string(),
                ))
            })
            .collect::<Result<Vec<_>, _>>()?,
        _ => {
            return Err(format!(
                "seven-body scan su28Mode {mode} source supports only 2 or 3"
            ))
        }
    };
    pairs.sort_by(|a, b| a.0.total_cmp(&b.0).then_with(|| a.1.cmp(&b.1)));
    if pairs.len() != 28 {
        return Err("original 28 mansion boundary count invalid".into());
    }
    Ok(pairs)
}
pub fn mansion(boundaries: &[(f64, String)], lon: f64) -> Result<String, String> {
    if !lon.is_finite() || boundaries.len() != 28 {
        return Err("invalid original 28 mansion boundaries or body longitude".into());
    }
    let lon = lon.rem_euclid(360.);
    let mut selected = boundaries.last().ok_or("no mansion boundaries")?.1.as_str();
    for (bound, name) in boundaries {
        if lon >= *bound {
            selected = name.as_str()
        } else {
            break;
        }
    }
    Ok(selected.to_string())
}
pub fn degree_lord(xiu: &str) -> Result<String, String> {
    let su = source()["SU28"]
        .as_array()
        .ok_or("original Chinese 28 su missing")?;
    let idx = su
        .iter()
        .position(|x| x.as_str() == Some(xiu))
        .ok_or_else(|| format!("unknown source mansion name {xiu}"))?;
    source()["SU28_DEGREE_LORD"][idx]
        .as_str()
        .map(str::to_string)
        .ok_or("missing source degree lord".into())
}
pub fn hua_lu(stem: &str) -> Result<String, String> {
    source()["HUAYAO_A"][stem]
        .as_str()
        .map(str::to_string)
        .ok_or("source HUA-YAO heavenly stem missing".into())
}
pub fn compute(op: &str, p: &Value) -> Result<Value, String> {
    let jd = if op == "degree_lord" || op == "hua_lu" {
        0.
    } else {
        number(p, "jd")?
    };
    let ob = if op == "distar_single" || op == "distar_lons" || op == "xiu_bounds" || op == "xiu_of"
    {
        number(p, "obliquity")?
    } else {
        0.
    };
    let ay = if op == "xiu_bounds" || op == "xiu_of" {
        number(p, "ayanamsha")?
    } else {
        0.
    };
    match op {
        "distar_single" => {
            let star = p["star"].as_str().ok_or("original star name required")?;
            let rec = records()?
                .iter()
                .find(|r| r[0].as_str() == Some(star))
                .ok_or("missing source record")?;
            let (n, lon) = single(rec, jd, ob)?;
            Ok(json!([n, lon]))
        }
        "distar_lons" => {
            let map: serde_json::Map<String, Value> = distars(jd, ob)?
                .into_iter()
                .map(|(n, l)| (n, json!(l)))
                .collect();
            Ok(Value::Object(map))
        }
        "xiu_bounds" | "xiu_of" => {
            let mode = p["mode"]
                .as_i64()
                .ok_or("source 2 or 3 su28Mode required")?;
            let pairs = bounds(mode, jd, ob, ay)?;
            if op == "xiu_bounds" {
                Ok(json!(pairs))
            } else {
                Ok(json!(mansion(&pairs, number(p, "lon")?)?))
            }
        }
        "degree_lord" => Ok(json!(degree_lord(p["xiu"].as_str().ok_or("xiu missing")?)?)),
        "hua_lu" => Ok(json!(hua_lu(p["stem"].as_str().ok_or("stem missing")?)?)),
        _ => Err(format!("unknown original source mansion op {op}")),
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn original_python_28_mansion_source_geometry_all_9567() {
        let cases: Value = serde_json::from_str(include_str!(
            "../test-data/qizheng-election-mansion-original-source-oracle.json"
        ))
        .unwrap();
        let arr = cases["cases"].as_array().unwrap();
        assert_eq!(arr.len(), 9567);
        let mut ops = std::collections::HashSet::new();
        for (i, case) in arr.iter().enumerate() {
            let op = case["op"].as_str().unwrap();
            ops.insert(op);
            let result = compute(op, case).unwrap_or_else(|e| panic!("{i} {op} {e}"));
            if op == "distar_single" {
                assert_eq!(result[0], case["expected"][0], "{i} name");
                let a = result[1].as_f64().unwrap();
                let b = case["expected"][1].as_f64().unwrap();
                assert!((a - b).abs() < 2e-8, "{i} {op} {a} vs {b}");
            } else if op == "distar_lons" {
                for (name, b) in case["expected"].as_object().unwrap() {
                    let a = result[name].as_f64().unwrap();
                    let b = b.as_f64().unwrap();
                    assert!((a - b).abs() < 2e-8, "{i} {op} {name} {a} vs {b}");
                }
            } else if op == "xiu_bounds" {
                let a = result.as_array().unwrap();
                let b = case["expected"].as_array().unwrap();
                assert_eq!(a.len(), b.len());
                for (j, (a, b)) in a.iter().zip(b).enumerate() {
                    assert_eq!(a[1], b[1], "{i} star {j}");
                    assert!(
                        (a[0].as_f64().unwrap() - b[0].as_f64().unwrap()).abs() < 2e-8,
                        "{i} xiu {j}"
                    );
                }
            } else {
                assert_eq!(result, case["expected"], "source case {i} {op}")
            }
        }
        assert_eq!(ops.len(), 5);
    }
    #[test]
    fn true_source_mansion_degree_lord_and_hua_mapping_reject_invalid() {
        for (g, star) in [
            ("甲", "火"),
            ("乙", "月孛"),
            ("己", "太阴"),
            ("辛", "紫炁"),
            ("癸", "罗睺"),
        ] {
            assert_eq!(hua_lu(g).unwrap(), star)
        }
        assert!(compute(
            "xiu_of",
            &json!({"mode":4,"jd":2451545.,"lon":0.,"obliquity":23.4,"ayanamsha":4.})
        )
        .is_err());
        assert!(degree_lord("不存在").is_err());
        assert!(hua_lu("不存在").is_err());
        assert!(mansion(&[], 180.).is_err());
    }
}
