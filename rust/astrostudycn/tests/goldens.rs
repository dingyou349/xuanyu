//! 金标验收：`rust/server-rs/tests/goldens/{bazi,ziwei}.json.gz` 逐字段比对。
//!
//! 判定与 `rust/xuanyu-engine/src/contract/goldens.rs` 完全一致（不许放宽）：
//! - 对象键集合相同、数组长度与元素相同；
//! - 数值按 f64 **精确**相等（不设容差；`1` 与 `1.0` 视为相等，`-0.0` 与 `0.0` 相等）；
//! - 字符串精确相等；
//! - 递归忽略 `calculatedAt` / `coreVersion`；
//! - 非 200 用例比对错误类别（本文件当前只覆盖 200 用例，非 200 会显式报出）。
//!
//! 跑法（crate 目录下）：
//! ```text
//! $env:PATH="C:\Users\mi\.cargo\bin;$env:PATH"
//! $env:CARGO_TARGET_DIR="$env:TEMP\xuanyu-engine-target2"; $env:CARGO_INCREMENTAL="0"
//! cargo test --offline -- --nocapture
//! ```
//!
//! 差异输出格式：`case b01 .bazi.nongli.jdn expect=2447892.654328704 got=2447892.654329`。
//! 出现数值差异一律按「移植写法差异」定位根因（例如角度归一 `(x+180)%360-180` 的 1 ULP），
//! 不得用容差掩盖。

use flate2::read::GzDecoder;
use serde_json::Value;
use std::io::Read;

const IGNORED_KEYS: [&str; 2] = ["calculatedAt", "coreVersion"];
const MAX_DIFFS: usize = 4000;

fn load_gz(path: &str) -> Value {
    let bytes = std::fs::read(path).unwrap_or_else(|e| panic!("read {path}: {e}"));
    let mut text = String::new();
    GzDecoder::new(&bytes[..]).read_to_string(&mut text).expect("gunzip");
    serde_json::from_str(&text).expect("json")
}

fn goldens(kind: &str) -> Vec<Value> {
    let path = format!("../server-rs/tests/goldens/{kind}.json.gz");
    let data = load_gz(&path);
    let mut cases = data
        .get("cases")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_else(|| panic!("{path}: missing cases"));
    let overlay = load_gz("../xuanyu-contract/test-data/backend-bff-v3161-source.json.gz");
    assert_eq!(overlay["referenceCommit"], "3ce47211ae9a433cc4a621d9c0496c980a8a4750");
    if let Some(items) = overlay["kinds"][kind]["cases"].as_array() {
        for item in items {
            let id = item["id"].as_str().expect("v3.16.1 overlay id");
            let target = cases
                .iter_mut()
                .find(|c| c["id"].as_str() == Some(id))
                .unwrap_or_else(|| panic!("{kind}/{id}: missing archived case"));
            let mut req_diffs = Vec::new();
            diff(&target["request"], &item["request"], "request", &mut req_diffs);
            assert!(req_diffs.is_empty(), "{kind}/{id}: request drift: {req_diffs:?}");
            target["response"]["result"] = item["result"].clone();
        }
    }
    cases
}

fn short(value: &Value) -> String {
    let text = value.to_string();
    if text.chars().count() <= 110 {
        return text;
    }
    let mut out: String = text.chars().take(110).collect();
    out.push('…');
    out
}

/// 逐叶比较。`path` 用于输出定位；差异写入 `out`（最多 MAX_DIFFS 条）。
fn diff(expected: &Value, actual: &Value, path: &str, out: &mut Vec<String>) {
    if out.len() >= MAX_DIFFS {
        return;
    }
    match (expected, actual) {
        (Value::Object(e), Value::Object(a)) => {
            for key in e.keys() {
                if IGNORED_KEYS.contains(&key.as_str()) {
                    continue;
                }
                match a.get(key) {
                    Some(av) => diff(&e[key], av, &format!("{path}.{key}"), out),
                    None => out.push(format!("{path}.{key} expect={} got=<missing>", short(&e[key]))),
                }
            }
            for key in a.keys() {
                if IGNORED_KEYS.contains(&key.as_str()) {
                    continue;
                }
                if !e.contains_key(key) {
                    out.push(format!("{path}.{key} expect=<missing> got={}", short(&a[key])));
                }
            }
        }
        (Value::Array(e), Value::Array(a)) => {
            if e.len() != a.len() {
                out.push(format!("{path} len expect={} got={}", e.len(), a.len()));
                return;
            }
            for (i, (ev, av)) in e.iter().zip(a.iter()).enumerate() {
                diff(ev, av, &format!("{path}[{i}]"), out);
            }
        }
        (Value::Number(e), Value::Number(a)) => {
            if e.as_f64() != a.as_f64() {
                out.push(format!("{path} expect={} got={}", e, a));
            }
        }
        _ => {
            if expected != actual {
                out.push(format!("{path} expect={} got={}", short(expected), short(actual)));
            }
        }
    }
}

struct Report {
    matched: usize,
    total: usize,
    lines: Vec<String>,
}

fn run(kind: &str) -> Report {
    let cases = goldens(kind);
    let mut report = Report { matched: 0, total: 0, lines: vec![] };
    for case in &cases {
        let id = case.get("id").and_then(Value::as_str).unwrap_or("?").to_string();
        let status = case.get("status").and_then(Value::as_i64).unwrap_or(0);
        report.total += 1;
        if status != 200 {
            report.lines.push(format!("case {id} status={status}（非 200 用例尚未覆盖）"));
            continue;
        }
        let expected = case
            .get("response")
            .and_then(|r| r.get("result"))
            .cloned()
            .unwrap_or(Value::Null);
        let params = case
            .get("request")
            .and_then(|r| r.get("params"))
            .cloned()
            .unwrap_or(Value::Null);
        match astrostudycn::legacy(kind, &params) {
            Ok(got) => {
                let mut diffs = vec![];
                diff(&expected, &got, &format!("case {id}"), &mut diffs);
                if diffs.is_empty() {
                    report.matched += 1;
                } else {
                    report
                        .lines
                        .push(format!("case {id}: {} 处差异", diffs.len()));
                    report.lines.extend(diffs);
                }
            }
            Err(err) => report.lines.push(format!("case {id}: Err({err})")),
        }
    }
    report
}

fn print(report: &Report, kind: &str) {
    println!("{kind} {}/{} 例逐字段一致", report.matched, report.total);
    for line in &report.lines {
        println!("  {line}");
    }
}

#[test]
fn bazi_goldens() {
    let report = run("bazi");
    print(&report, "bazi");
    assert_eq!(report.matched, report.total, "bazi 金标未全绿（见上方差异）");
}

#[test]
fn ziwei_goldens() {
    let report = run("ziwei");
    print(&report, "ziwei");
    assert_eq!(report.matched, report.total, "ziwei 金标未全绿（见上方差异）");
}

