//! 金标 216 例**未含**的口径族交叉验证 —— `acg_extra_families_oracle.json` 由**直接执行未改动**
//! 的原版 `astropy/astrostudy/acg/ACGraph.py`（sha256 `68b31365f50a5649bc051e63b4a74f4e17da990c633bfb43f30840d1043eec96`）
//! 产出，逐路径搬运真实返回值（未重算、未近似）：
//!
//! ```text
//! python scripts 同环境直执行（生成脚本见本仓外临时脚本，逻辑 = 未改动 ACGraph.py 的
//!   ACGraph(params).compute() / .pointReport(...) / findMundaneEvent(...) 逐路径取值）：
//!   cases[*]        = {params, nums/strs/counts/bools/present}（核心路径 + 各族聚焦路径）
//!   pointReports[*] = 迁移落点报告（含高纬 Placidus→Porphyry 回退）
//!   mundane[*]      = findMundaneEvent 的 UTC JD
//! ```
//!
//! 覆盖：vibration / cuspLines(whole+placidus) / stars+starParans / ccg(3 混合口径) / relMode(3 种) /
//! lots(默认与自定义) / ayanamsa(lahiri+kp 别名) / posType(true+j2000) / coord(topo+helio) /
//! nodeType(true) / lilithType(true/intp/body) / lsMode(rhumb) / midpointMode(mundo) /
//! geodetic(流派/变体/自定义零点) / asteroids / harmonic / draconic(true/mean+harmonic) / mode(zodiac) /
//! horizon(apparent) / pointReport / findMundaneEvent。
use crate::acg_engine::{compute, find_mundane_event, point_report};
use serde_json::Value;
use std::sync::OnceLock;

static EXTRA_ORACLE_JSON: &str = include_str!("acg_extra_families_oracle.json");

fn oracle() -> &'static Value {
    static PARSED: OnceLock<Value> = OnceLock::new();
    PARSED.get_or_init(|| serde_json::from_str(EXTRA_ORACLE_JSON).expect("口径族金标 JSON 解析"))
}

/// 路径导航（`a.b.0.c`；数值段即数组下标）。
fn at<'a>(root: &'a Value, path: &str) -> Option<&'a Value> {
    let mut cur = root;
    for part in path.split('.') {
        cur = match cur {
            Value::Array(items) => items.get(part.parse::<usize>().ok()?)?,
            Value::Object(map) => map.get(part)?,
            _ => return None,
        };
    }
    Some(cur)
}

/// 数组长度（路径以 `@n` 结尾）。
fn len_at(root: &Value, path: &str) -> Option<usize> {
    at(root, path.strip_suffix(".@n").unwrap_or(path))?.as_array().map(Vec::len)
}

fn path_of(index: i64) -> &'static str {
    oracle()["paths"]
        .as_array()
        .expect("paths")
        .get(index as usize)
        .and_then(Value::as_str)
        .expect("路径索引")
}

fn check_entries(
    failures: &mut Vec<String>,
    actual: &Value,
    entries: &Value,
    label: &str,
    kind: &str,
) {
    let Some(entries) = entries.as_array() else { return };
    for entry in entries {
        let index = entry[0].as_i64().expect("路径索引");
        let expected = &entry[1];
        let path = path_of(index);
        let ctx = format!("[{label}] {path}");
        match kind {
            "nums" => {
                let actual_value = if path.ends_with(".@n") {
                    len_at(actual, path).map(|value| value as f64)
                } else {
                    at(actual, path).and_then(Value::as_f64)
                };
                let Some(expected_value) = expected.as_f64() else { continue };
                match actual_value {
                    Some(actual_value) => {
                        if (actual_value - expected_value).abs() > 1e-9 {
                            failures.push(format!("{ctx}: 实际 {actual_value} 期望 {expected_value}"));
                        }
                    }
                    None => failures.push(format!("{ctx}: 实际缺失 期望 {expected_value}")),
                }
            }
            "strs" => {
                let actual_value = at(actual, path).and_then(Value::as_str);
                if actual_value != expected.as_str() {
                    failures.push(format!("{ctx}: 实际 {actual_value:?} 期望 {expected}"));
                }
            }
            "counts" => {
                let actual_value = if path.ends_with(".@n") {
                    len_at(actual, path)
                } else {
                    at(actual, path).and_then(Value::as_array).map(Vec::len)
                };
                if actual_value != expected.as_u64().map(|value| value as usize) {
                    failures.push(format!("{ctx}: 实际 {actual_value:?} 期望 {expected}"));
                }
            }
            "bools" => {
                let actual_value = at(actual, path).and_then(Value::as_bool);
                if actual_value != expected.as_bool() {
                    failures.push(format!("{ctx}: 实际 {actual_value:?} 期望 {expected}"));
                }
            }
            "present" => {
                let present = at(actual, path).map(|value| !value.is_null()).unwrap_or(false);
                if present != expected.as_bool().unwrap_or(false) {
                    failures.push(format!("{ctx}: 是否存在 实际 {present} 期望 {expected}"));
                }
            }
            _ => unreachable!(),
        }
    }
}

/// 33 个口径族用例（核心路径 + 族聚焦路径）逐路径比对。
#[test]
fn acg_extra_families_cases_match_direct_original_execution() {
    let cases = oracle()["cases"].as_array().expect("cases");
    let mut failures = Vec::new();
    for case in cases {
        let name = case["name"].as_str().unwrap_or("");
        let params = &case["params"];
        let actual = match compute(params) {
            Ok(value) => value,
            Err(error) => {
                failures.push(format!("[{name}]: 引擎失败 {error}"));
                continue;
            }
        };
        for kind in ["nums", "strs", "counts", "bools", "present"] {
            check_entries(&mut failures, &actual, &case[kind], name, kind);
        }
    }
    if !failures.is_empty() {
        let head: Vec<String> = failures.iter().take(40).cloned().collect();
        panic!("{} 处不符（{} 例）：\n{}", failures.len(), cases.len(), head.join("\n"));
    }
}

/// 迁移落点报告（含高纬宫制回退与敏感点）。
#[test]
fn acg_extra_point_reports_match_direct_original_execution() {
    let reports = oracle()["pointReports"].as_array().expect("pointReports");
    let mut failures = Vec::new();
    for entry in reports {
        let name = entry["name"].as_str().unwrap_or("");
        let params = &entry["params"];
        let actual = match point_report(
            params,
            entry["lat"].as_f64().unwrap(),
            entry["lon"].as_f64().unwrap(),
            entry["orb"].as_f64().unwrap(),
            entry["hsys"].as_str().unwrap(),
        ) {
            Ok(value) => value,
            Err(error) => {
                failures.push(format!("[{name}]: 引擎失败 {error}"));
                continue;
            }
        };
        for kind in ["nums", "strs", "counts"] {
            check_entries(&mut failures, &actual, &entry[kind], name, kind);
        }
    }
    if !failures.is_empty() {
        let head: Vec<String> = failures.iter().take(40).cloned().collect();
        panic!("{} 处不符：\n{}", failures.len(), head.join("\n"));
    }
}

/// `findMundaneEvent`：入座/朔望/日月食的 UTC 时刻（next/prev）。
#[test]
fn acg_extra_mundane_events_match_direct_original_execution() {
    let mundane = oracle()["mundane"].as_array().expect("mundane");
    let mut failures = Vec::new();
    {
        // 会话跨测试共享全局锁：必须在 panic 之前释放，否则会毒化其他并行测试的会话。
        let session = crate::ephemeris::EphemerisSession::new(None).expect("星历会话");
        for entry in mundane {
            let kind = entry["kind"].as_str().unwrap();
            let direction = entry["direction"].as_str().unwrap();
            let jd_from = entry["jdFrom"].as_f64().unwrap();
            let expected = entry["jd"].as_f64();
            let actual = find_mundane_event(&session, kind, jd_from, direction);
            let label = format!("{kind}/{direction}@{jd_from}");
            match (actual, expected) {
                (Some(actual), Some(expected)) => {
                    if (actual - expected).abs() > 1e-6 {
                        failures.push(format!("[{label}] jd: 实际 {actual} 期望 {expected}"));
                    }
                }
                (None, None) => {}
                (actual, expected) => {
                    failures.push(format!("[{label}] jd: 实际 {actual:?} 期望 {expected:?}"))
                }
            }
        }
    }
    if !failures.is_empty() {
        panic!("{} 处不符：\n{}", failures.len(), failures.join("\n"));
    }
}
