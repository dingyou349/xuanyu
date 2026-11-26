//! Guolao ancient methods. Runtime uses only source-extracted constants, never goldens.
use serde_json::{json, Value};
use std::sync::OnceLock;
const YEAR: f64 = 365.2575;
const METHODS: [&str; 12] = [
    "jiyuanTable",
    "jintuiTable",
    "huiyuanTable",
    "jiyuanLongitude",
    "jintuiLongitude",
    "huiyuanLongitude",
    "palaceBoundaries",
    "palaceIndex",
    "wuhuStem",
    "lifePalaceStem",
    "dignity",
    "signStatuses",
];
fn tables() -> &'static Value {
    static T: OnceLock<Value> = OnceLock::new();
    T.get_or_init(|| {
        serde_json::from_str(include_str!(
            "../resources/qizheng-ancient-source-tables.json"
        ))
        .unwrap()
    })
}
fn num(v: &Value, k: &str) -> Result<f64, String> {
    let n = v[k]
        .as_f64()
        .ok_or_else(|| format!("invalid or absent {k}"))?;
    if !n.is_finite() || n.abs() > 1e12 {
        Err(format!("invalid {k}"))
    } else {
        Ok(n)
    }
}
fn opt(v: &Value, k: &str, d: f64) -> Result<f64, String> {
    if v.get(k).is_some() {
        num(v, k)
    } else {
        Ok(d)
    }
}
fn int(v: &Value, k: &str) -> Result<i64, String> {
    v[k].as_i64()
        .ok_or_else(|| format!("invalid or absent {k}"))
}
fn text<'a>(v: &'a Value, k: &str) -> Result<&'a str, String> {
    v[k].as_str()
        .ok_or_else(|| format!("invalid or absent {k}"))
}
fn cumulative() -> Vec<f64> {
    let mut acc = vec![0.];
    for n in tables()["equatorialSu"].as_array().unwrap() {
        acc.push(acc.last().unwrap() + n.as_f64().unwrap());
    }
    acc
}
fn cf(c: &[f64]) -> f64 {
    c[13] + 6.
} // 壁: index 13 in original fixed 28-mansion ordering
fn difference(c: f64, method: &str, ob: f64) -> f64 {
    let q = YEAR / 4.;
    let v = c.rem_euclid(YEAR);
    let i = (v / q).floor() as i32;
    let phase = v - (i as f64) * q;
    let r = if phase <= q / 2. { phase } else { q - phase };
    let value = match method {
        "jintui" => {
            let d = [
                0.,
                12. / 24.,
                23. / 24.,
                1. + 9. / 24.,
                1. + 18. / 24.,
                2. + 2. / 24.,
                2. + 9. / 24.,
                2. + 15. / 24.,
                2. + 20. / 24.,
                3.,
            ];
            if r <= 0. {
                0.
            } else if r >= 45. {
                3.
            } else {
                let idx = (r / 5.).floor() as usize;
                d[idx] + (r - 5. * (idx as f64)) / 5. * (d[idx + 1] - d[idx])
            }
        }
        "huiyuan" => {
            r.to_radians()
                .tan()
                .atan2(ob.to_radians().cos())
                .to_degrees()
                - r
        }
        _ => r / 1000. * (101. - r),
    };
    if i % 2 == 0 {
        value
    } else {
        -value
    }
}
fn longitude(ra: f64, method: &str, ob: f64, c: &[f64]) -> f64 {
    let value = (ra - cf(c)).rem_euclid(YEAR);
    value + difference(value, method, ob)
}
fn old_table(method: &str, ob: f64) -> Value {
    let c = cumulative();
    let a = (0..28)
        .map(|i| {
            let start = longitude(c[i], method, ob, &c);
            let end = longitude(c[i + 1], method, ob, &c);
            ((end - start).rem_euclid(YEAR) * 10000.).round() / 10000.
        })
        .collect::<Vec<_>>();
    json!(a)
}
fn boundaries(zh: f64) -> Result<Value, String> {
    if zh <= 0. {
        return Err("zhoutian must be positive".into());
    }
    let c = cumulative();
    let names = tables()["su28Names"].as_array().unwrap();
    let mut result = Vec::<(Value, Value, f64)>::new();
    for row in tables()["palaceRaw"].as_array().unwrap() {
        let a = row.as_array().unwrap();
        let i = names
            .iter()
            .position(|n| n == &a[2])
            .ok_or("mansion missing")?;
        result.push((
            a[0].clone(),
            a[1].clone(),
            ((c[i] + a[3].as_f64().unwrap()) * (zh / YEAR)).rem_euclid(zh),
        ));
    }
    result.sort_by(|a, b| a.2.total_cmp(&b.2));
    Ok(json!(result
        .iter()
        .map(|(a, b, n)| json!([a, b, n]))
        .collect::<Vec<_>>()))
}
fn palace_index(lon: f64, bounds: Option<&Value>) -> Result<Value, String> {
    let l = lon.rem_euclid(360.);
    let Some(bounds) = bounds else {
        return Ok(json!((l / 30.).trunc() as usize % 12));
    };
    let items = bounds.as_array().ok_or("invalid palace boundaries")?;
    if items.is_empty() {
        return Err("empty palace boundaries".into());
    }
    let mut starts = vec![];
    for item in items {
        let angle = if let Some(row) = item.as_array() {
            row.get(2).ok_or("boundary missing")?
        } else {
            item
        };
        let n = angle.as_f64().ok_or("invalid boundary angle")?;
        if !n.is_finite() {
            return Err("nonfinite boundary angle".into());
        }
        starts.push(n);
    }
    let mut idx = starts.len() - 1;
    for i in 0..starts.len() {
        let lo = starts[i];
        let next = starts[(i + 1) % starts.len()];
        let hi = if next > lo { next } else { next + 360. };
        let x = if l >= lo { l } else { l + 360. };
        if lo <= x && x < hi {
            idx = i;
            break;
        }
    }
    Ok(json!(idx))
}
pub fn compute(method: &str, p: &Value) -> Result<Value, String> {
    if !METHODS.contains(&method) {
        return Err(format!("unknown Guolao technique {method}"));
    }
    if method.ends_with("Table") {
        return Ok(old_table(
            &method[..method.len() - 5],
            opt(p, "obliquity", 23.9)?,
        ));
    }
    if method.ends_with("Longitude") {
        let m = &method[..method.len() - 9];
        return Ok(json!(longitude(
            num(p, "ra")?.rem_euclid(YEAR),
            m,
            opt(p, "obliquity", 23.9)?,
            &cumulative()
        )));
    }
    match method {
        "palaceBoundaries" => boundaries(opt(p, "zhoutian", 360.)?),
        "palaceIndex" => palace_index(num(p, "lon")?, p.get("boundaries").filter(|v| !v.is_null())),
        "wuhuStem" => Ok(json!((int(p, "yearStemIndex")? * 2 + 2).rem_euclid(10))),
        "lifePalaceStem" => {
            let yin = (int(p, "yearStemIndex")? * 2 + 2).rem_euclid(10);
            Ok(json!((yin
                + (int(p, "lifeBranchIndex")? - 2 + 12).rem_euclid(12))
            .rem_euclid(10)))
        }
        "dignity" => {
            let star = text(p, "star")?;
            let branch = text(p, "branch")?;
            let Some(row) = tables()["dignity"].get(star).and_then(Value::as_array) else {
                return Ok(json!("平"));
            };
            let i = tables()["branches"]
                .as_array()
                .unwrap()
                .iter()
                .position(|a| a.as_str() == Some(branch))
                .ok_or("invalid branch")?;
            Ok(row[i].clone())
        }
        "signStatuses" => {
            let star = text(p, "star")?;
            let branch = text(p, "branch")?;
            let raw = tables()["signStatus"]
                .get(star)
                .and_then(Value::as_str)
                .unwrap_or("");
            let mut out = Vec::<&str>::new();
            for pair in raw.split(',') {
                if let Some((b, s)) = pair.split_once(':') {
                    if b == branch && !out.contains(&s) {
                        out.push(s);
                    }
                }
            }
            Ok(json!(out))
        }
        _ => Err("unknown Guolao method".into()),
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn compare(a: &Value, b: &Value, p: &str) {
        match b {
            Value::Array(entries) => {
                let got = a.as_array().unwrap_or_else(|| panic!("{p} array missing"));
                assert_eq!(got.len(), entries.len(), "{p} array length");
                for (i, item) in entries.iter().enumerate() {
                    compare(&got[i], item, &format!("{p}[{i}]"));
                }
            }
            Value::Number(n) => {
                let got = a.as_f64().unwrap_or(f64::NAN);
                let want = n.as_f64().unwrap();
                assert!(
                    (got - want).abs() < 1e-8,
                    "{p} actual={got} expected={want}"
                );
            }
            _ => assert_eq!(a, b, "{p}"),
        }
    }
    fn fixture() -> Value {
        serde_json::from_str(include_str!(
            "../test-data/qizheng-guolao-original-source-oracle.json"
        ))
        .unwrap()
    }
    #[test]
    fn original_python_goldens_cover_twelve_guolao_methods() {
        let f = fixture();
        let cases = f["cases"].as_array().unwrap();
        assert!(cases.len() > 450);
        let mut methods = std::collections::BTreeSet::new();
        for c in cases {
            let method = c["method"].as_str().unwrap();
            methods.insert(method);
            compare(
                &compute(method, &c["params"]).unwrap(),
                &c["expected"],
                method,
            );
        }
        assert_eq!(methods.len(), METHODS.len());
    }
    #[test]
    fn missing_or_unknown_input_rejected() {
        assert!(compute("dummy", &json!({})).is_err());
        assert!(compute("jiyuanLongitude", &json!({})).is_err());
        assert!(compute("palaceIndex", &json!({"lon":8,"boundaries":[]})).is_err());
        assert!(compute("dignity", &json!({"star":"月"})).is_err());
    }
}
