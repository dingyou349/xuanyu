//! 金标读取与比较工具（复制自 `horosa-engine/src/contract/goldens.rs` 的比较规则；
//! 该文件是 `#![cfg(test)]`，外部 crate 不可用，故此处自带一份）。
use std::io::Read;

use serde_json::Value;

/// 读 `rust/server-rs/tests/goldens/<kind>.json.gz` 的 `cases` 数组。
pub fn cases(kind: &str) -> Vec<Value> {
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .expect("crate dir")
        .join("server-rs")
        .join("tests")
        .join("goldens")
        .join(format!("{kind}.json.gz"));
    let file = std::fs::File::open(&path).unwrap_or_else(|e| panic!("open {}: {e}", path.display()));
    let mut gz = flate2::read::GzDecoder::new(file);
    let mut text = String::new();
    gz.read_to_string(&mut text).expect("gunzip goldens");
    let v: Value = serde_json::from_str(&text).expect("parse goldens");
    let mut cases = v["cases"].as_array().cloned().unwrap_or_default();
    let overlay_path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .expect("crate dir")
        .join("xuanyu-contract")
        .join("test-data")
        .join("backend-bff-v3161-source.json.gz");
    let mut overlay_text = String::new();
    flate2::read::GzDecoder::new(std::fs::File::open(&overlay_path).expect("open v3.16.1 overlay"))
        .read_to_string(&mut overlay_text)
        .expect("gunzip v3.16.1 overlay");
    let overlay: Value = serde_json::from_str(&overlay_text).expect("parse v3.16.1 overlay");
    assert_eq!(overlay["referenceCommit"], "3ce47211ae9a433cc4a621d9c0496c980a8a4750");
    if let Some(items) = overlay["kinds"][kind]["cases"].as_array() {
        for item in items {
            let id = item["id"].as_str().expect("v3.16.1 overlay id");
            let target = cases
                .iter_mut()
                .find(|c| c["id"].as_str() == Some(id))
                .unwrap_or_else(|| panic!("{kind}/{id}: missing archived case"));
            let mut req_diffs = Vec::new();
            diff("request", &target["request"], &item["request"], &mut req_diffs);
            assert!(req_diffs.is_empty(), "{kind}/{id}: request drift: {req_diffs:?}");
            target["response"]["result"] = item["result"].clone();
        }
    }
    cases
}

fn ignore(key: &str) -> bool {
    matches!(key, "calculatedAt" | "coreVersion")
}

/// 递归比较：键集相等、数组长度与元素相等、数值按 f64 精确比较、字符串精确。
pub fn diff(path: &str, expect: &Value, actual: &Value, out: &mut Vec<String>) {
    match (expect, actual) {
        (Value::Object(e), Value::Object(a)) => {
            for (k, v) in e {
                if ignore(k) {
                    continue;
                }
                match a.get(k) {
                    Some(av) => diff(&format!("{path}.{k}"), v, av, out),
                    None => out.push(format!("{path}.{k}: 缺失（期望 {}）", brief(v))),
                }
            }
            for k in a.keys() {
                if ignore(k) {
                    continue;
                }
                if !e.contains_key(k) {
                    out.push(format!("{path}.{k}: 多余（实际 {}）", brief(&a[k])));
                }
            }
        }
        (Value::Array(e), Value::Array(a)) => {
            if e.len() != a.len() {
                out.push(format!("{path}: 长度 {} != {}", e.len(), a.len()));
            }
            for (i, (ev, av)) in e.iter().zip(a.iter()).enumerate() {
                diff(&format!("{path}[{i}]"), ev, av, out);
            }
        }
        (Value::Number(e), Value::Number(a)) => {
            let (x, y) = (e.as_f64().unwrap_or(f64::NAN), a.as_f64().unwrap_or(f64::NAN));
            if !(x == y || (x.is_nan() && y.is_nan())) {
                out.push(format!("{path}: {e} != {a}"));
            }
        }
        _ => {
            if expect != actual {
                out.push(format!("{path}: 期望 {} 实际 {}", brief(expect), brief(actual)));
            }
        }
    }
}

fn brief(v: &Value) -> String {
    let s = v.to_string();
    if s.chars().count() > 80 {
        format!("{}…", s.chars().take(80).collect::<String>())
    } else {
        s
    }
}

/// 把失败清单写盘（便于用 read 工具看，避免 PowerShell 控制台 CJK 乱码）。
pub fn dump(tag: &str, lines: &[String]) {
    let path = std::env::temp_dir().join(format!("wz_{tag}.txt"));
    let mut text = format!("{} failures\n", lines.len());
    for l in lines {
        text.push_str(l);
        text.push('\n');
    }
    let _ = std::fs::write(&path, text);
    println!("dumped {} failures to {}", lines.len(), path.display());
}
