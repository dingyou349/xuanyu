//! Independent source-output assertions, compiled in test configurations only.
use serde_json::Value;
pub fn exact(a: &Value, b: &Value, path: &str) {
    match b {
        Value::Number(n) => assert!((a.as_f64().unwrap_or(f64::NAN) - n.as_f64().unwrap()).abs() <= 1e-8, "{path}: {a} != {b}"),
        Value::Array(rows) => {
            assert_eq!(a.as_array().map(Vec::len), Some(rows.len()), "{path}: {a} != {b}");
            for (i, v) in rows.iter().enumerate() { exact(&a[i], v, &format!("{path}[{i}]")); }
        }
        Value::Object(fields) => {
            assert_eq!(a.as_object().map(|v| v.len()), Some(fields.len()), "{path}: {a}");
            for (k, v) in fields { exact(&a[k], v, &format!("{path}.{k}")); }
        }
        _ => assert_eq!(a, b, "{path}"),
    }
}
pub fn oracle(file: &str) -> Value {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    let _ = xuanyu_ephe::set_data_path(root.join("../../web/src-tauri/resources/ephe"));
    serde_json::from_slice(&std::fs::read(root.join("test-data").join(file)).unwrap()).unwrap()
}
pub fn callback(p: &Value, jd: f64) -> Option<f64> {
    let kind=p["kind"].as_str().unwrap();
    let center=p["center"].as_f64().unwrap();
    if kind=="missing" || (kind=="gap" && (jd-center).abs()<0.0001) { return None; }
    Some(((jd-center)*p["rate"].as_f64().unwrap_or(360.)+p["offset"].as_f64().unwrap_or(0.)).rem_euclid(360.))
}
