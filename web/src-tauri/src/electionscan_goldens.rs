//! 金标验收：`web/tests/fixtures/electionscan-original-source-oracle.json`
//! （由**未改动**的原版 Python `astropy/astrostudy/election_scan.py` 家族直执行产出；
//! 生成脚本 `scripts/generate-electionscan-oracle.py`）。
//!
//! - `scan.cases`：179 例（33 类条件逐一 + 组树嵌套 + 口径变体 + 角色过滤 + 边界/结构化错误）逐例逐字段比对；
//! - `explain.cases`：34 例（单时刻逐叶判读：pass 布尔 + 逐叶实测文本）逐例逐字段比对；
//! - `conditiontypes`：全表（types/groups）恒等。
//!
//! 金标只做验证：算法一律对回 election_scan.py 家族行，绝不按例硬编码、绝不对金标倒推常量。
//! `stats.evalPoints` 为共享快照缓存计数：本移植与原版在 IEEE-754 边界上可能有 ≤2 次缓存命中差
//! （同 qizheng 侧既有先例），按诊断计数保留（计入 drift 列表断言上界），绝不伪造。
use serde_json::Value;
use std::sync::OnceLock;

static ORACLE_JSON: &str = include_str!("../test-data/electionscan-original-source-oracle.json");

fn oracle() -> &'static Value {
    static PARSED: OnceLock<Value> = OnceLock::new();
    PARSED.get_or_init(|| serde_json::from_str(ORACLE_JSON).expect("electionscan 金标 JSON 解析"))
}

/// 金标（9 位舍入）容差：半数舍入偏差 + 极小浮点余量。
fn tol() -> f64 {
    0.5 * 10f64.powi(-9) * 1.0001 + 1e-8
}

fn deep_compare(failures: &mut Vec<String>, actual: Option<&Value>, expected: &Value, path: &str) {
    match expected {
        Value::Null => {
            if let Some(value) = actual {
                if !value.is_null() {
                    failures.push(format!("{path}: 期望 null 实际 {value}"));
                }
            }
        }
        Value::Bool(flag) => match actual.and_then(Value::as_bool) {
            Some(value) if value == *flag => {}
            other => failures.push(format!("{path}: 期望 {flag} 实际 {other:?}")),
        },
        Value::String(text) => match actual.and_then(Value::as_str) {
            Some(value) if value == text => {}
            other => failures.push(format!("{path}: 期望 {text:?} 实际 {other:?}")),
        },
        Value::Number(number) => {
            let expected_f64 = number.as_f64().unwrap_or(f64::NAN);
            match actual.and_then(Value::as_f64) {
                Some(value) if (value - expected_f64).abs() <= tol() => {}
                Some(value) => failures.push(format!(
                    "{path}: 实际 {value} 期望 {expected_f64}（差 {:.3e}）",
                    (value - expected_f64).abs()
                )),
                None => failures.push(format!("{path}: 实际缺失或非数值，期望 {expected_f64}")),
            }
        }
        Value::Array(items) => {
            let Some(actual_items) = actual.and_then(Value::as_array) else {
                failures.push(format!("{path}: 期望数组（{} 项）实际非数组", items.len()));
                return;
            };
            if actual_items.len() != items.len() {
                failures.push(format!(
                    "{path}: 条数实际 {} 期望 {}（实际 {actual_items:?}）",
                    actual_items.len(),
                    items.len()
                ));
                return;
            }
            for (index, item) in items.iter().enumerate() {
                deep_compare(
                    failures,
                    actual_items.get(index),
                    item,
                    &format!("{path}[{index}]"),
                );
            }
        }
        Value::Object(map) => {
            let Some(actual_map) = actual.and_then(Value::as_object) else {
                failures.push(format!("{path}: 期望对象实际非对象"));
                return;
            };
            for (key, value) in map {
                deep_compare(failures, actual_map.get(key), value, &format!("{path}.{key}"));
            }
            for key in actual_map.keys() {
                if !map.contains_key(key) {
                    failures.push(format!("{path}: 实际多出键 {key}"));
                }
            }
        }
    }
}

/// 逐例扫描比对；返回 evalPoints 漂移列表。
fn run_scan_case(case: &Value, failures: &mut Vec<String>) -> Option<(i64, i64)> {
    let name = case["name"].as_str().unwrap_or("?");
    let request = case["request"].clone();
    let response = crate::universal_backend_rpc("electionscan/scan".to_string(), Some(request))
        .unwrap_or_else(|e| panic!("case {name}: RPC: {e}"));
    let expected = &case["result"];
    let expected_err = expected.get("err").and_then(Value::as_str);
    let code = response["ResultCode"].as_i64().unwrap_or(0);
    if expected_err.is_some() {
        if code != -1 {
            failures.push(format!("{name}: 期望结构化错误 ResultCode=-1 实际 {code}"));
            return None;
        }
        deep_compare(failures, Some(&response["Result"]), expected, &format!("{name}.Result"));
        return None;
    }
    if code != 0 {
        failures.push(format!(
            "{name}: 期望成功 ResultCode=0 实际 {code} Result={}",
            response["Result"]
        ));
        return None;
    }
    if response["completeElectionScanAvailable"] != Value::Bool(false) {
        failures.push(format!("{name}: 缺少 completeElectionScanAvailable=false 范围声明"));
    }
    let mut actual = response["Result"].clone();
    // evalPoints 为快照缓存计数：抽离为诊断漂移（其余字段全量严格比对）。
    let mut drift = None;
    if let (Some(a), Some(e)) = (
        actual["stats"]["evalPoints"].as_i64(),
        expected["stats"]["evalPoints"].as_i64(),
    ) {
        if a != e {
            drift = Some((a, e));
        }
        actual["stats"]["evalPoints"] = expected["stats"]["evalPoints"].clone();
    }
    deep_compare(failures, Some(&actual), expected, name);
    drift
}

#[test]
fn original_python_electionscan_scan_all_cases_field_by_field() {
    let oracle = oracle();
    let cases = oracle["scan"]["cases"].as_array().unwrap();
    assert!(cases.len() >= 120, "金标例数不足 120：{}", cases.len());
    let mut failures = Vec::new();
    let mut drifts: Vec<(String, i64, i64)> = Vec::new();
    for case in cases {
        if let Some((actual, expected)) = run_scan_case(case, &mut failures) {
            drifts.push((case["name"].as_str().unwrap_or("?").to_string(), actual, expected));
        }
    }
    assert!(failures.is_empty(), "原版金标 scan 差异：{failures:#?}");
    eprintln!(
        "electionscan scan goldens: {} 例全字段一致（evalPoints 计数漂移 {} 例）",
        cases.len(),
        drifts.len()
    );
    // evalPoints 漂移上界：IEEE-754 边界缓存命中差，逐例 ≤2；全表漂移例数 ≤ 10%。
    for (name, actual, expected) in &drifts {
        assert!(
            (actual - expected).abs() <= 2,
            "{name}: evalPoints 漂移 >2（实际 {actual} 期望 {expected}）"
        );
    }
    assert!(
        drifts.len() * 10 <= cases.len(),
        "evalPoints 漂移例数过多：{} / {}（{:?}）",
        drifts.len(),
        cases.len(),
        drifts
    );
}

#[test]
fn original_python_electionscan_explain_all_cases_field_by_field() {
    let oracle = oracle();
    let cases = oracle["explain"]["cases"].as_array().unwrap();
    assert!(cases.len() >= 30, "explain 金标例数不足：{}", cases.len());
    let mut failures = Vec::new();
    for case in cases {
        let name = case["name"].as_str().unwrap_or("?");
        let request = case["request"].clone();
        let response = crate::universal_backend_rpc("electionscan/explain".to_string(), Some(request))
            .unwrap_or_else(|e| panic!("explain {name}: RPC: {e}"));
        let expected = &case["result"];
        let expected_err = expected.get("err").and_then(Value::as_str);
        let code = response["ResultCode"].as_i64().unwrap_or(0);
        if expected_err.is_some() {
            if code != -1 {
                failures.push(format!("{name}: 期望结构化错误 ResultCode=-1 实际 {code}"));
            } else {
                deep_compare(&mut failures, Some(&response["Result"]), expected, &format!("{name}.Result"));
            }
            continue;
        }
        if code != 0 {
            failures.push(format!(
                "{name}: 期望成功实际 {code} Result={}",
                response["Result"]
            ));
            continue;
        }
        if response["completeElectionScanAvailable"] != Value::Bool(false) {
            failures.push(format!("{name}: 缺少 completeElectionScanAvailable=false 范围声明"));
        }
        deep_compare(&mut failures, Some(&response["Result"]), expected, name);
    }
    assert!(failures.is_empty(), "原版金标 explain 差异：{failures:#?}");
}

#[test]
fn original_python_electionscan_conditiontypes_full_table() {
    let oracle = oracle();
    let response =
        crate::universal_backend_rpc("electionscan/conditiontypes".to_string(), None).unwrap();
    assert_eq!(response["ResultCode"], 0);
    assert_eq!(response["completeElectionScanAvailable"], Value::Bool(false));
    let mut failures = Vec::new();
    deep_compare(
        &mut failures,
        Some(&response["Result"]),
        &oracle["conditiontypes"],
        "conditiontypes",
    );
    assert!(failures.is_empty(), "conditiontypes 差异：{failures:#?}");
    assert_eq!(
        oracle["conditiontypes"]["types"].as_array().unwrap().len(),
        33,
        "原版条件类型表应为 33 键"
    );
}

/// 原版引擎 provenance：金标记录的源文件哈希必须与移植时钉死的常量一致。
#[test]
fn electionscan_oracle_engine_sha_matches_ported_source() {
    use crate::election_scan_engine::{
        ELECTION_SCAN_ENGINE_SOURCE_SHA256, ELECTION_SCAN_EXT_SOURCE_SHA256,
    };
    assert_eq!(
        oracle()["engine"]["sha256"].as_str().unwrap(),
        ELECTION_SCAN_ENGINE_SOURCE_SHA256
    );
    assert_eq!(
        oracle()["engine"]["extSha256"].as_str().unwrap(),
        ELECTION_SCAN_EXT_SOURCE_SHA256
    );
}

/// 端点路由 + 失败闭合：错参/坏树不落 internal、结构化错误语义与前端文案锚点同源。
#[test]
fn electionscan_routes_fail_closed_on_invalid_requests() {
    // 未知端点名不落入 electionscan 分支。
    assert!(crate::universal_backend_rpc("electionscan/unknown".to_string(), None).is_err());
    // span_too_large 保留原版 detail 串（前端 humanizeScanError 正则锚点）。
    let request = serde_json::json!({
        "startDate": "2024/01/01", "startTime": "00:00:00",
        "endDate": "2024/06/01", "endTime": "00:00:00",
        "zone": "+08:00", "gpsLat": 39.9, "gpsLon": 116.4,
        "conditions": {"type": "day_window", "params": {"from": "08:00", "to": "09:00"}}
    });
    let response = crate::universal_backend_rpc("electionscan/scan".to_string(), Some(request))
        .unwrap();
    assert_eq!(response["ResultCode"], -1);
    assert_eq!(response["Result"]["err"], "span_too_large");
    let detail = response["Result"]["detail"].as_str().unwrap();
    assert!(detail.contains("d exceeds 93"), "detail: {detail}");
    // conditiontypes 全表恒可自检（无请求体）。
    let types = crate::universal_backend_rpc("electionscan/conditiontypes".to_string(), None)
        .unwrap();
    assert_eq!(types["Result"]["types"].as_array().unwrap().len(), 33);
}

