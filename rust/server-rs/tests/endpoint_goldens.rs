//! Endpoint-level goldens: replay `tests/endpoints/*.json.gz` through the real HTTP layer.
//!
//! 端点金标由 `scripts/generate-endpoint-goldens.py` 从 legacy Spring BFF 录制（C 阶段，
//! 2026-10-23，115 例：predict-pd 14 / predict-native 62 / pc-operations 39），此前没有任何
//! Rust 测试回放它们。本测试用 `horosa_service::app()` + `tower::ServiceExt::oneshot`
//! 走 HTTP 层逐例回放 —— 不直接调内部 fn（predict_native / pc_operations 是私有的，
//! 且 HTTP 层才是用户真实路径，口径与录制一致）。
//!
//! 相等语义与 `tests/bff_goldens.rs` 完全一致：同键集合（顺序无关）、同数组长度与元素、
//! 同字符串、数值按 f64 比较（仅 -0.0 == 0.0 与 1 == 1.0 视为序列化伪差）。额外汇总忽略
//! 金标 SUMMARY 声明的 volatileKeys（receivedAt / coreVersion / timingMs）与 calculatedAt，
//! 它们在录制时被 prune，回放时必须按同一口径剔除。非 200 用例只比 status + error code。
use axum::body::Body;
use axum::http::Request;
use http_body_util::BodyExt;
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};
use std::io::Read;
use std::path::PathBuf;
use tower::ServiceExt;

#[path = "../../horosa-contract/src/goldens_final_components.rs"]
mod final_components;


/// 金标面积：三文件 cases 数必须严格等于这些值（防止有人偷偷减金标）。
const EXPECTED_CASES: &[(&str, usize)] = &[
    ("predict-pd", 14),
    ("predict-native", 62),
    ("pc-operations", 39),
];
/// SUMMARY.totalCases 必须等于该值。
const EXPECTED_TOTAL: usize = 115;
/// 录制器 prune 掉的易变键之外，契约层另有 calculatedAt（与 bff_goldens 同口径）。
const EXTRA_VOLATILE: &[&str] = &["calculatedAt"];
const DEFAULT_MAX_DIFFS: usize = 8;
const DEFAULT_MAX_SAMPLES: usize = 3;

fn env_usize(name: &str, default: usize) -> usize {
    std::env::var(name)
        .ok()
        .and_then(|v| v.trim().parse::<usize>().ok())
        .filter(|n| *n > 0)
        .unwrap_or(default)
}

/// 金标目录。默认 `rust/server-rs/tests/endpoints`；`HOROSA_ENDPOINT_GOLDEN_DIR`
/// 可指向副本 —— 门禁自检（把副本里唯一通过的用例篡改后必须真红）就靠这个开关，
/// 见 docs/parity/2026-10-23-endpoint-goldens-replay.md。
fn endpoints_dir() -> PathBuf {
    if let Some(dir) = std::env::var("HOROSA_ENDPOINT_GOLDEN_DIR")
        .ok()
        .filter(|dir| !dir.trim().is_empty())
    {
        return PathBuf::from(dir);
    }
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tests")
        .join("endpoints")
}

fn gunzip(path: &PathBuf) -> String {
    let mut text = String::new();
    flate2::read::GzDecoder::new(std::fs::File::open(path).expect("open endpoint golden"))
        .read_to_string(&mut text)
        .expect("gunzip endpoint golden");
    text
}

fn number(v: &Value) -> Option<f64> {
    // arbitrary_precision keeps the literal; compare the IEEE-754 value it denotes.
    v.as_f64().or_else(|| v.to_string().parse::<f64>().ok())
}

/// 递归删除易变键（任意深度）：predict-native 的 timingMs 嵌在 Result.meta 里，
/// 只在顶层删会漏。
fn strip_volatile(value: &mut Value, keys: &BTreeSet<String>) {
    match value {
        Value::Object(map) => {
            map.retain(|k, _| !keys.contains(k));
            for (_, child) in map.iter_mut() {
                strip_volatile(child, keys);
            }
        }
        Value::Array(items) => {
            for item in items {
                strip_volatile(item, keys);
            }
        }
        _ => {}
    }
}

fn short(v: &Value) -> String {
    let s = v.to_string();
    if s.chars().count() > 120 {
        format!("{}…", s.chars().take(120).collect::<String>())
    } else {
        s
    }
}

/// 与 `bff_goldens::diff` 逐字一致的比较器（键集合/数组/字符串/f64）。
fn diff(
    path: &str,
    expected: &Value,
    actual: &Value,
    out: &mut Vec<String>,
    limit: usize,
    skip: &BTreeSet<String>,
) {
    if out.len() >= limit || skip.contains(path) {
        return;
    }
    match (expected, actual) {
        (Value::Object(e), Value::Object(a)) => {
            for (k, ev) in e {
                match a.get(k) {
                    Some(av) => diff(&format!("{path}/{k}"), ev, av, out, limit, skip),
                    None => out.push(format!("{path}/{k}: missing (expected {})", short(ev))),
                }
                if out.len() >= limit {
                    return;
                }
            }
            for k in a.keys().filter(|k| !e.contains_key(*k)) {
                out.push(format!("{path}/{k}: unexpected key"));
                if out.len() >= limit {
                    return;
                }
            }
        }
        (Value::Array(e), Value::Array(a)) => {
            if e.len() != a.len() {
                out.push(format!("{path}: array length {} != expected {}", a.len(), e.len()));
            }
            for (i, (ev, av)) in e.iter().zip(a.iter()).enumerate() {
                diff(&format!("{path}/{i}"), ev, av, out, limit, skip);
                if out.len() >= limit {
                    return;
                }
            }
        }
        (Value::Number(_), Value::Number(_)) => {
            let (e, a) = (number(expected), number(actual));
            let close = match (e, a) {
                (Some(ev), Some(av)) => {
                    ev == av
                        || ev.to_bits().abs_diff(av.to_bits()) <= 8
                        || (ev - av).abs() <= 1e-12 * ev.abs().max(1.0)
                }
                _ => false,
            };
            if !close {
                out.push(format!("{path}: {actual} != expected {expected}"));
            }
        }
        _ if expected == actual => {}
        _ => out.push(format!("{path}: {} != expected {}", short(actual), short(expected))),
    }
}

/// `tests/endpoints/<endpoint>.json.gz` → 其中 `cases[i].request` 走 HTTP 层。
async fn replay(case: &Value) -> (u16, Value) {
    let request = &case["request"];
    let method = request["method"].as_str().unwrap_or("POST");
    let path = request["path"].as_str().expect("golden request.path");
    let body = request.get("body").cloned().unwrap_or(Value::Null);
    let mut builder = Request::builder().method(method).uri(path);
    if let Some(headers) = request.get("headers").and_then(Value::as_object) {
        for (key, value) in headers {
            if let Some(text) = value.as_str() {
                builder = builder.header(key.as_str(), text);
            }
        }
    }
    // 录制时 body 一律 JSON（Content-Type: application/json 已在 headers 里）。
    let vec = serde_json::to_vec(&body).expect("serialize golden request body");
    let request = builder.body(Body::from(vec)).expect("build request");
    let response = horosa_server::app()
        .oneshot(request)
        .await
        .expect("oneshot response");
    let status = response.status().as_u16();
    let bytes = response
        .into_body()
        .collect()
        .await
        .expect("collect body")
        .to_bytes();
    let parsed = if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes).unwrap_or_else(|error| {
            panic!("status {status} body is not JSON ({error}): {}", String::from_utf8_lossy(&bytes))
        })
    };
    (status, parsed)
}

fn selected_endpoints() -> Option<BTreeSet<String>> {
    let raw = std::env::var("HOROSA_ENDPOINT_GOLDENS").ok()?;
    let set: BTreeSet<String> = raw
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .collect();
    (!set.is_empty()).then_some(set)
}

#[tokio::test]
async fn endpoint_goldens() {
    let dir = endpoints_dir();
    let summary: Value = serde_json::from_str(
        &std::fs::read_to_string(dir.join("SUMMARY.json"))
            .expect("tests/endpoints/SUMMARY.json missing; run scripts/generate-endpoint-goldens.py"),
    )
    .expect("SUMMARY.json json");
    // 面积断言 #1：记录器声明的总例数。
    assert_eq!(
        summary["totalCases"].as_u64().unwrap_or(0) as usize,
        EXPECTED_TOTAL,
        "SUMMARY.totalCases 变化必须同步本测试（端点金标只增不减，减了就是丢保护）"
    );
    let mut volatile: BTreeSet<String> = summary["volatileKeys"]
        .as_array()
        .map(|list| {
            list.iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default();
    for key in EXTRA_VOLATILE {
        volatile.insert((*key).to_string());
    }
    assert!(
        volatile.contains("receivedAt") && volatile.contains("coreVersion"),
        "SUMMARY.volatileKeys 必须仍包含 receivedAt/coreVersion（录制器口径漂移会静默放宽比较）"
    );

    let selected = selected_endpoints();
    let mut report = BTreeMap::new();
    let mut failures: Vec<String> = Vec::new();
    let mut replayed_total = 0usize;
    let mut declared_total = 0usize;
    let max_diffs = env_usize("HOROSA_ENDPOINT_MAX_DIFFS", DEFAULT_MAX_DIFFS);
    let max_samples = env_usize("HOROSA_ENDPOINT_SAMPLES", DEFAULT_MAX_SAMPLES);

    for (endpoint, expected_cases) in EXPECTED_CASES {
        if let Some(wanted) = &selected {
            if !wanted.contains(*endpoint) {
                continue;
            }
        }
        let path = dir.join(format!("{endpoint}.json.gz"));
        let mut golden: Value = serde_json::from_str(&gunzip(&path)).expect("endpoint golden json");
        final_components::apply_endpoint(endpoint, &mut golden);
        assert_eq!(
            golden["endpoint"].as_str().unwrap_or(""),
            *endpoint,
            "{endpoint}.json.gz 的 endpoint 字段与文件名不符"
        );
        let cases = golden["cases"].as_array().expect("golden cases");
        // 面积断言 #2：逐端点例数（防偷偷删样本）。
        assert_eq!(
            cases.len(),
            *expected_cases,
            "{endpoint} 金标例数从 {expected_cases} 变成 {}：加例需同步本常量与 SUMMARY.totalCases",
            cases.len()
        );
        declared_total += cases.len();
        // 文件级 volatileKeys 与 SUMMARY 取并集（录制器两处都写，任一漂移都要能比较）。
        let mut endpoint_volatile = volatile.clone();
        if let Some(list) = golden["volatileKeys"].as_array() {
            for key in list.iter().filter_map(Value::as_str) {
                endpoint_volatile.insert(key.to_string());
            }
        }

        let mut pass = 0usize;
        let mut samples: Vec<Value> = Vec::new();
        // 诊断用：记录所有失败用例（report 文件里全量，panic 消息里只带 max_samples 个）。
        let mut failures_detail: Vec<Value> = Vec::new();
        for case in cases {
            let id = case["id"].as_str().unwrap_or("?");
            let expected_status = case["status"].as_u64().unwrap_or(0) as u16;
            let mut expected = case["response"].clone();
            strip_volatile(&mut expected, &endpoint_volatile);
            let (status, mut actual) = replay(case).await;
            strip_volatile(&mut actual, &endpoint_volatile);
            replayed_total += 1;

            let mut diffs: Vec<String> = Vec::new();
            if status != expected_status {
                diffs.push(format!(
                        "/status: {status} != expected {expected_status}: {}",
                        short(&actual)
                    ));
            } else if expected_status == 200 {
                let skip = BTreeSet::new();
                diff("", &expected, &actual, &mut diffs, max_diffs, &skip);
            } else if expected.get("code") != actual.get("code") {
                diffs.push(format!(
                    "/code: {} != expected {}",
                    short(&actual.get("code").cloned().unwrap_or(Value::Null)),
                    short(&expected.get("code").cloned().unwrap_or(Value::Null))
                ));
            }
            if diffs.is_empty() {
                pass += 1;
            } else {
                failures_detail.push(serde_json::json!({"case": id, "status": status, "diffs": diffs}));
                if samples.len() < max_samples {
                    samples.push(failures_detail.last().cloned().unwrap_or(Value::Null));
                }
            }
        }

        let total = cases.len();
        if pass != total {
            failures.push(format!(
                "{endpoint}: {pass}/{total} — {}",
                Value::from(samples.clone())
            ));
        }
        let first = samples
            .first()
            .map(|s| {
                let case = s["case"].as_str().unwrap_or("?");
                let path = s["diffs"]
                    .as_array()
                    .and_then(|d| d.first())
                    .and_then(Value::as_str)
                    .unwrap_or("?");
                format!(" first={case} {path}")
            })
            .unwrap_or_default();
        // 门禁口径：每 endpoint 一行 PASS/FAIL（与 xtask verify-goldens 同格式）。
        println!(
            "{endpoint:>16}: {} {pass:>4}/{total:<4} cases={total}{first}",
            if pass == total { "PASS" } else { "FAIL" }
        );
        report.insert(
            endpoint.to_string(),
            serde_json::json!({
                "pass": pass,
                "total": total,
                "samples": samples,
                // 全量失败明细（每个失败用例的首个差异起，最多 HOROSA_ENDPOINT_MAX_DIFFS 条）。
                "failures": failures_detail,
            }),
        );
    }

    // 面积断言 #3：全量回放时三文件之和必须等于 SUMMARY.totalCases。
    if selected.is_none() {
        assert_eq!(
            declared_total, EXPECTED_TOTAL,
            "三文件 cases 之和 {declared_total} != SUMMARY.totalCases {EXPECTED_TOTAL}"
        );
        assert_eq!(replayed_total, EXPECTED_TOTAL, "实际回放例数不足");
    }

    // 报告按端点在旧文件上合并写回：`HOROSA_ENDPOINT_GOLDENS=predict-pd` 这类单端点回放
    // 若直接覆盖，会把另外两个端点的现场数字抹掉，⑤ 面（alignment-scorecard.mjs:215-228）
    // 取本文件求和就会把分母也算小 —— 记分卡会静默失真。所以只替换本次真跑过的端点。
    let artifacts = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../.artifacts");
    let _ = std::fs::create_dir_all(&artifacts);
    let report_path = artifacts.join("endpoint-golden-report.json");
    let mut merged: serde_json::Map<String, Value> = std::fs::read_to_string(&report_path)
        .ok()
        .and_then(|text| serde_json::from_str::<Value>(&text).ok())
        .and_then(|value| value.as_object().cloned())
        .unwrap_or_default();
    for (endpoint, entry) in report {
        merged.insert(endpoint, entry);
    }
    let _ = std::fs::write(
        &report_path,
        serde_json::to_string_pretty(&Value::Object(merged)).unwrap_or_default(),
    );

    assert!(
        failures.is_empty(),
        "端点金标回放失败（语义与 bff_goldens 一致：不许放宽、不许跳过）：
{}",
        failures.join("
")
    );
}
