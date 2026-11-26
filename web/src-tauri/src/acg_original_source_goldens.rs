//! 金标验收：`web/tests/fixtures/acg-original-source-oracle.json` 的 `acgBackend` 段
//! （由**未改动**的原版 Python `astropy/astrostudy/acg/ACGraph.py` 直执行产出；
//! 生成脚本 `scripts/generate-acg-oracle.py`）。
//!
//! - `cases`：216 例（12 出生时刻 × 6 经纬度 × {base, zodiac, extra 轮换}）逐例逐字段比对；
//! - `full`：3 个完整例逐曲线（升落/本地空间）、parans、midpoints、meta 全字段比对。
//!
//! 金标只做验证：算法一律对回 `ACGraph.py` 行，绝不按例硬编码、绝不对金标倒推常量。
use crate::acg_engine::{compute, hsys_code, norm180, norm360, py_float_repr, py_round};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::sync::OnceLock;

static ORACLE_JSON: &str = include_str!("../test-data/acg-original-source-oracle.json");

fn oracle() -> &'static Value {
    static PARSED: OnceLock<Value> = OnceLock::new();
    PARSED.get_or_init(|| serde_json::from_str(ORACLE_JSON).expect("ACG 金标 JSON 解析"))
}

fn backend() -> &'static Value {
    &oracle()["acgBackend"]
}

fn sha256_hex(text: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(text.as_bytes());
    let mut out = String::with_capacity(64);
    for byte in hasher.finalize() {
        out.push_str(&format!("{byte:02x}"));
    }
    out
}

/// 按金标 JSON 位数取容差（round(x, digits) 的最大偏差 + 极小浮点余量）。
fn tol_for(digits: i32) -> f64 {
    0.5 * 10f64.powi(-digits) * 1.0001 + 1e-9
}

/// 生成脚本 `sample_curve`：完整曲线（6 位舍入 + Python repr 的稠密 JSON）sha256
/// + 每 8 点采样（4 位）+ 首末点。
fn sample_curve(points: &[(f64, f64)]) -> Value {
    let n = points.len();
    let dense = format!(
        "[{}]",
        points
            .iter()
            .map(|(lat, lon)| format!(
                "[{},{}]",
                py_float_repr(py_round(*lat, 6)),
                py_float_repr(py_round(*lon, 6))
            ))
            .collect::<Vec<_>>()
            .join(",")
    );
    let mut idxs: Vec<usize> = if n == 0 { Vec::new() } else { (0..n).step_by(8).collect() };
    if n > 0 && idxs.last() != Some(&(n - 1)) {
        idxs.push(n - 1);
    }
    let mut flat: Vec<f64> = Vec::new();
    for index in idxs {
        flat.push(py_round(points[index].0, 4));
        flat.push(py_round(points[index].1, 4));
    }
    json!({"n": n, "step": 8, "sha": sha256_hex(&dense), "pts": flat})
}

fn curve_points(value: &Value) -> Vec<(f64, f64)> {
    value
        .as_array()
        .expect("曲线必须是数组")
        .iter()
        .map(|point| {
            (
                point["lat"].as_f64().expect("点 lat"),
                point["lon"].as_f64().expect("点 lon"),
            )
        })
        .collect()
}

fn check_close(failures: &mut Vec<String>, actual: f64, expected: f64, digits: i32, ctx: &str) {
    if (actual - expected).abs() > tol_for(digits) {
        failures.push(format!("{ctx}: 实际 {actual} 期望 {expected}（容差级 1e-{digits}）"));
    }
}

fn check_value(
    failures: &mut Vec<String>,
    actual: Option<f64>,
    expected: &Value,
    digits: i32,
    ctx: &str,
) {
    match expected {
        Value::Null => {
            if actual.is_some() {
                failures.push(format!("{ctx}: 期望 null 实际 {actual:?}"));
            }
        }
        other => {
            let Some(expected) = other.as_f64() else {
                failures.push(format!("{ctx}: 金标不是数值 {other}"));
                return;
            };
            match actual {
                Some(actual) => check_close(failures, actual, expected, digits, ctx),
                None => failures.push(format!("{ctx}: 实际缺失 期望 {expected}")),
            }
        }
    }
}

fn check_curve_sampled(failures: &mut Vec<String>, actual: &Value, expected: &Value, ctx: &str) {
    let points = curve_points(actual);
    let expected_n = expected["n"].as_u64().expect("n") as usize;
    if points.len() != expected_n {
        failures.push(format!("{ctx}: 点数实际 {} 期望 {expected_n}", points.len()));
        return;
    }
    let sampled = sample_curve(&points);
    if sampled["sha"] != expected["sha"] {
        failures.push(format!(
            "{ctx}: 曲线 sha 不符 实际 {} 期望 {}",
            sampled["sha"], expected["sha"]
        ));
    }
    let actual_pts = sampled["pts"].as_array().expect("pts");
    let expected_pts = expected["pts"].as_array().expect("pts");
    if actual_pts.len() != expected_pts.len() {
        failures.push(format!(
            "{ctx}: 采样点数实际 {} 期望 {}",
            actual_pts.len(),
            expected_pts.len()
        ));
        return;
    }
    for (index, (a, e)) in actual_pts.iter().zip(expected_pts.iter()).enumerate() {
        let (a, e) = (a.as_f64().unwrap(), e.as_f64().unwrap());
        if (a - e).abs() > tol_for(4) {
            failures.push(format!("{ctx}: 采样点[{index}] 实际 {a} 期望 {e}"));
            break;
        }
    }
}

/// 逐例计算（只算一次，多个测试共享；用例同生成脚本的 params 组装）。
fn case_outputs() -> &'static Vec<Value> {
    static CACHE: OnceLock<Vec<Value>> = OnceLock::new();
    CACHE.get_or_init(|| {
        let cases = backend()["cases"].as_array().expect("cases");
        cases
            .iter()
            .map(|case| {
                let mut params = case["input"].as_object().expect("input").clone();
                for (key, value) in case["variant"].as_object().expect("variant") {
                    if key == "name" {
                        continue;
                    }
                    params.insert(key.clone(), value.clone());
                }
                compute(&Value::Object(params))
                    .unwrap_or_else(|error| json!({"__engineError": error}))
            })
            .collect()
    })
}

fn case_label(case: &Value) -> String {
    format!(
        "[{} {} {} {} {} {}]",
        case["input"]["date"].as_str().unwrap_or(""),
        case["input"]["time"].as_str().unwrap_or(""),
        case["input"]["zone"].as_str().unwrap_or(""),
        case["input"]["lat"].as_str().unwrap_or(""),
        case["input"]["lon"].as_str().unwrap_or(""),
        case["variant"]
    )
}

fn report(failures: Vec<String>, total: usize) -> Option<String> {
    if failures.is_empty() {
        return None;
    }
    let head: Vec<String> = failures.iter().take(40).cloned().collect();
    Some(format!(
        "{} 处不符（共 {} 例）：\n{}",
        failures.len(),
        total,
        head.join("\n")
    ))
}

/// 第一层：meta（gmst/obliquity/jd/birth/口径）+ 天体位置 + MC/IC 子午线。
#[test]
fn acg_oracle_cases_meta_and_planet_positions_match() {
    let cases = backend()["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 216, "金标例数");
    let outputs = case_outputs();
    let mut failures = Vec::new();
    for (case, actual) in cases.iter().zip(outputs.iter()) {
        let label = case_label(case);
        if let Some(error) = actual.get("__engineError") {
            failures.push(format!("{label}: 引擎失败 {error}"));
            continue;
        }
        let expected_meta = &case["meta"];
        let actual_meta = &actual["meta"];
        check_value(&mut failures, actual_meta["gmst"].as_f64(), &expected_meta["gmst"], 6, &format!("{label} meta.gmst"));
        check_value(&mut failures, actual_meta["obliquity"].as_f64(), &expected_meta["obliquity"], 6, &format!("{label} meta.obliquity"));
        check_value(&mut failures, actual_meta["jd"].as_f64(), &expected_meta["jd"], 6, &format!("{label} meta.jd"));
        check_value(&mut failures, actual_meta["birth"]["lat"].as_f64(), &expected_meta["birth"]["lat"], 9, &format!("{label} meta.birth.lat"));
        check_value(&mut failures, actual_meta["birth"]["lon"].as_f64(), &expected_meta["birth"]["lon"], 9, &format!("{label} meta.birth.lon"));
        for key in [
            "mode", "coord", "posType", "horizon", "lsMode", "geodetic", "geodeticVar", "nodeType", "lilithType",
        ] {
            if actual_meta[key] != expected_meta[key] {
                failures.push(format!("{label} meta.{key}: 实际 {} 期望 {}", actual_meta[key], expected_meta[key]));
            }
        }
        for key in ["draconic", "harmonic", "ayanamsa", "ayanVal", "relMode"] {
            let actual_value = actual_meta.get(key).cloned().unwrap_or(Value::Null);
            if actual_value != expected_meta[key] {
                failures.push(format!("{label} meta.{key}: 实际 {actual_value} 期望 {}", expected_meta[key]));
            }
        }
        let actual_planets = actual["planets"].as_object().expect("planets");
        let expected_planets = case["planets"].as_object().expect("planets");
        let mut actual_ids: Vec<&String> = actual_planets.keys().collect();
        let mut expected_ids: Vec<&String> = expected_planets.keys().collect();
        actual_ids.sort();
        expected_ids.sort();
        if actual_ids != expected_ids {
            failures.push(format!("{label} 天体集合: 实际 {actual_ids:?} 期望 {expected_ids:?}"));
            continue;
        }
        for (id, expected) in expected_planets {
            let actual = &actual_planets[id];
            for key in ["ra", "decl", "lon", "lat"] {
                check_value(&mut failures, actual[key].as_f64(), &expected[key], 6, &format!("{label} {id}.{key}"));
            }
            check_value(&mut failures, actual["sidLon"].as_f64(), &expected["sidLon"], 4, &format!("{label} {id}.sidLon"));
            if actual["oob"].as_bool() != expected["oob"].as_bool() {
                failures.push(format!("{label} {id}.oob: 实际 {} 期望 {}", actual["oob"], expected["oob"]));
            }
            check_value(
                &mut failures,
                actual["lines"]["mc"]["lon"].as_f64(),
                &expected["lines"]["mc"]["lon"],
                6,
                &format!("{label} {id}.lines.mc.lon"),
            );
            check_value(
                &mut failures,
                actual["lines"]["ic"]["lon"].as_f64(),
                &expected["lines"]["ic"]["lon"],
                6,
                &format!("{label} {id}.lines.ic.lon"),
            );
        }
    }
    if let Some(message) = report(failures, cases.len()) {
        panic!("{message}");
    }
}

/// 第二层：升/降曲线（sha + 采样点）+ 地理参考线 + 交映计数。
#[test]
fn acg_oracle_cases_curves_geo_and_parans_match() {
    let cases = backend()["cases"].as_array().unwrap();
    let outputs = case_outputs();
    let mut failures = Vec::new();
    for (case, actual) in cases.iter().zip(outputs.iter()) {
        let label = case_label(case);
        if actual.get("__engineError").is_some() {
            continue; // 第一层已报
        }
        let actual_planets = actual["planets"].as_object().expect("planets");
        for (id, expected) in case["planets"].as_object().unwrap() {
            let Some(actual_planet) = actual_planets.get(id) else { continue };
            for key in ["asc", "desc"] {
                check_curve_sampled(
                    &mut failures,
                    &actual_planet["lines"][key],
                    &expected["lines"][key],
                    &format!("{label} {id}.{key}"),
                );
            }
        }
        for key in ["equator", "ecliptic", "tropicN", "tropicS"] {
            let actual_points = curve_points(&actual["geo"][key]);
            let expected_points = curve_points(&case["geo"][key]);
            if actual_points.len() != expected_points.len() {
                failures.push(format!(
                    "{label} geo.{key}: 点数实际 {} 期望 {}",
                    actual_points.len(),
                    expected_points.len()
                ));
                continue;
            }
            for (index, ((alat, alon), (elat, elon))) in
                actual_points.iter().zip(expected_points.iter()).enumerate()
            {
                if (alat - elat).abs() > tol_for(4) || (alon - elon).abs() > tol_for(4) {
                    failures.push(format!(
                        "{label} geo.{key}[{index}]: 实际 ({alat},{alon}) 期望 ({elat},{elon})"
                    ));
                    break;
                }
            }
        }
        let actual_parans = actual["parans"].as_array().expect("parans").len() as u64;
        if actual_parans != case["paransCount"].as_u64().unwrap() {
            failures.push(format!(
                "{label} paransCount: 实际 {actual_parans} 期望 {}",
                case["paransCount"]
            ));
        }
    }
    if let Some(message) = report(failures, cases.len()) {
        panic!("{message}");
    }
}

/// 第三层：3 个完整例 —— 曲线逐点、parans、midpoints、meta 全字段。
#[test]
fn acg_oracle_full_cases_match_complete_output() {
    let full = backend()["full"].as_array().unwrap();
    assert_eq!(full.len(), 3, "完整例数");
    let mut failures = Vec::new();
    for entry in full {
        let params = entry["input"].as_object().unwrap().clone();
        let label = format!("full {}", entry["input"]);
        let actual = match compute(&Value::Object(params)) {
            Ok(value) => value,
            Err(error) => {
                failures.push(format!("{label}: 引擎失败 {error}"));
                continue;
            }
        };
        let expected = &entry["data"];
        let actual_meta = &actual["meta"];
        for (key, value) in expected["meta"].as_object().unwrap() {
            let actual_value = actual_meta.get(key).cloned().unwrap_or(Value::Null);
            match value {
                Value::Number(_) => check_value(&mut failures, actual_value.as_f64(), value, 9, &format!("{label} meta.{key}")),
                other => {
                    if &actual_value != other {
                        failures.push(format!("{label} meta.{key}: 实际 {actual_value} 期望 {other}"));
                    }
                }
            }
        }
        let actual_planets = actual["planets"].as_object().unwrap();
        for (id, planet) in expected["planets"].as_object().unwrap() {
            let Some(actual_planet) = actual_planets.get(id) else {
                failures.push(format!("{label} 缺天体 {id}"));
                continue;
            };
            for key in ["ra", "decl", "lon", "lat"] {
                check_value(&mut failures, actual_planet[key].as_f64(), &planet[key], 9, &format!("{label} {id}.{key}"));
            }
            check_value(&mut failures, actual_planet["sidLon"].as_f64(), &planet["sidLon"], 4, &format!("{label} {id}.sidLon"));
            if actual_planet["oob"].as_bool() != planet["oob"].as_bool() {
                failures.push(format!("{label} {id}.oob 不符"));
            }
            check_value(&mut failures, actual_planet["zenith"]["lat"].as_f64(), &planet["zenith"]["lat"], 9, &format!("{label} {id}.zenith.lat"));
            check_value(&mut failures, actual_planet["zenith"]["lon"].as_f64(), &planet["zenith"]["lon"], 9, &format!("{label} {id}.zenith.lon"));
            for key in ["mc", "ic"] {
                check_value(
                    &mut failures,
                    actual_planet["lines"][key]["lon"].as_f64(),
                    &planet["lines"][key]["lon"],
                    9,
                    &format!("{label} {id}.lines.{key}"),
                );
            }
            for key in ["asc", "desc", "ls"] {
                let actual_points = curve_points(&actual_planet["lines"][key]);
                let expected_points = curve_points(&planet["lines"][key]);
                if actual_points.len() != expected_points.len() {
                    failures.push(format!(
                        "{label} {id}.lines.{key}: 点数实际 {} 期望 {}",
                        actual_points.len(),
                        expected_points.len()
                    ));
                    continue;
                }
                for (index, ((alat, alon), (elat, elon))) in
                    actual_points.iter().zip(expected_points.iter()).enumerate()
                {
                    if (alat - elat).abs() > tol_for(6) || (alon - elon).abs() > tol_for(6) {
                        failures.push(format!(
                            "{label} {id}.lines.{key}[{index}]: 实际 ({alat},{alon}) 期望 ({elat},{elon})"
                        ));
                        break;
                    }
                }
            }
            for key in ["ep", "wp"] {
                check_value(
                    &mut failures,
                    actual_planet["lines"][key]["lon"].as_f64(),
                    &planet["lines"][key]["lon"],
                    9,
                    &format!("{label} {id}.lines.{key}.lon"),
                );
            }
            for key in ["mc", "ic"] {
                check_value(
                    &mut failures,
                    actual_planet["lines"]["geodetic"][key]["lon"].as_f64(),
                    &planet["lines"]["geodetic"][key]["lon"],
                    9,
                    &format!("{label} {id}.lines.geodetic.{key}.lon"),
                );
            }
        }
        for key in ["equator", "ecliptic", "tropicN", "tropicS"] {
            let actual_points = curve_points(&actual["geo"][key]);
            let expected_points = curve_points(&expected["geo"][key]);
            if actual_points.len() != expected_points.len() {
                failures.push(format!(
                    "{label} geo.{key}: 点数实际 {} 期望 {}",
                    actual_points.len(),
                    expected_points.len()
                ));
                continue;
            }
            for (index, ((alat, alon), (elat, elon))) in
                actual_points.iter().zip(expected_points.iter()).enumerate()
            {
                if (alat - elat).abs() > 1e-9 || (alon - elon).abs() > 1e-9 {
                    failures.push(format!(
                        "{label} geo.{key}[{index}]: 实际 ({alat},{alon}) 期望 ({elat},{elon})"
                    ));
                    break;
                }
            }
        }
        let actual_parans = actual["parans"].as_array().unwrap();
        let expected_parans = expected["parans"].as_array().unwrap();
        if actual_parans.len() != expected_parans.len() {
            failures.push(format!(
                "{label} parans: 条数实际 {} 期望 {}",
                actual_parans.len(),
                expected_parans.len()
            ));
        } else {
            for (index, (actual_paran, expected_paran)) in
                actual_parans.iter().zip(expected_parans.iter()).enumerate()
            {
                for key in ["a", "b", "aEvent", "bEvent", "type"] {
                    if actual_paran[key] != expected_paran[key] {
                        failures.push(format!(
                            "{label} parans[{index}].{key}: 实际 {} 期望 {}",
                            actual_paran[key], expected_paran[key]
                        ));
                    }
                }
                check_value(&mut failures, actual_paran["lat"].as_f64(), &expected_paran["lat"], 3, &format!("{label} parans[{index}].lat"));
            }
        }
        let actual_mid = actual["midpoints"].as_array().unwrap();
        let expected_mid = expected["midpoints"].as_array().unwrap();
        if actual_mid.len() != expected_mid.len() {
            failures.push(format!(
                "{label} midpoints: 条数实际 {} 期望 {}",
                actual_mid.len(),
                expected_mid.len()
            ));
        } else {
            for (index, (actual_midpoint, expected_midpoint)) in
                actual_mid.iter().zip(expected_mid.iter()).enumerate()
            {
                for key in ["a", "b"] {
                    if actual_midpoint[key] != expected_midpoint[key] {
                        failures.push(format!(
                            "{label} midpoints[{index}].{key}: 实际 {} 期望 {}",
                            actual_midpoint[key], expected_midpoint[key]
                        ));
                    }
                }
                check_value(&mut failures, actual_midpoint["deg"].as_f64(), &expected_midpoint["deg"], 3, &format!("{label} midpoints[{index}].deg"));
                check_value(&mut failures, actual_midpoint["lon"].as_f64(), &expected_midpoint["lon"], 4, &format!("{label} midpoints[{index}].lon"));
                check_value(&mut failures, actual_midpoint["ic"]["lon"].as_f64(), &expected_midpoint["ic"]["lon"], 4, &format!("{label} midpoints[{index}].ic.lon"));
                for key in ["asc", "desc"] {
                    check_curve_sampled(
                        &mut failures,
                        &actual_midpoint[key],
                        &expected_midpoint[key],
                        &format!("{label} midpoints[{index}].{key}"),
                    );
                }
            }
        }
    }
    if let Some(message) = report(failures, full.len()) {
        panic!("{message}");
    }
}

/// 面板接线口径：`AstroAcg.genParams()` 的实际请求包（date 带 '-'、含 ad/name/pos/gps*、
/// 开关全为字符串）必须算出与金标同一条线，且响应结构满足前端 `isRealAcgData` 契约。
#[test]
fn acg_native_endpoint_payload_from_panel_matches_oracle_case() {
    let payload = json!({
        "ad": 1,
        "date": "1900-01-01",
        "time": "00:00:00",
        "zone": "+00:00",
        "lat": "39n54",
        "lon": "116e24",
        "gpsLat": "39n54",
        "gpsLon": "116e24",
        "name": "",
        "pos": "",
        "mode": "mundo",
        "lsMode": "great",
        "geodetic": "sepharial",
        "geodeticVar": "longitude",
        "geodeticZero": "",
        "cuspLines": "0",
        "hsys": "placidus",
        "coord": "geo",
        "posType": "apparent",
        "horizon": "geometric",
        "nodeType": "mean",
        "lilithType": "mean",
        "draconic": "off",
        "harmonic": "1",
        "vibration": "0",
        "midpointMode": "zodiac",
        "lotsCustom": "",
        "asteroids": "0",
        "ayanamsa": "",
        "stars": "0",
    });
    let result = compute(&payload).expect("面板参数包必须能算出真实线数据");
    // 对应金标里的 base 例（1900/01/01 00:00:00 +00:00 @ 39n54/116e24）
    let case = backend()["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|case| {
            case["input"]["date"] == "1900/01/01"
                && case["input"]["time"] == "00:00:00"
                && case["input"]["zone"] == "+00:00"
                && case["input"]["lat"] == "39n54"
                && case["input"]["lon"] == "116e24"
                && case["variant"]["name"] == "base"
        })
        .expect("金标含该 base 例");
    let mut failures = Vec::new();
    check_value(&mut failures, result["meta"]["gmst"].as_f64(), &case["meta"]["gmst"], 6, "payload meta.gmst");
    check_value(&mut failures, result["meta"]["obliquity"].as_f64(), &case["meta"]["obliquity"], 6, "payload meta.obliquity");
    check_value(&mut failures, result["meta"]["jd"].as_f64(), &case["meta"]["jd"], 6, "payload meta.jd");
    let sun = &result["planets"]["Sun"];
    check_value(&mut failures, sun["lon"].as_f64(), &case["planets"]["Sun"]["lon"], 6, "payload Sun.lon");
    check_value(&mut failures, sun["lines"]["mc"]["lon"].as_f64(), &case["planets"]["Sun"]["lines"]["mc"]["lon"], 6, "payload Sun.mc.lon");
    check_curve_sampled(&mut failures, &sun["lines"]["asc"], &case["planets"]["Sun"]["lines"]["asc"], "payload Sun.asc");
    // 前端 isRealAcgData 契约：meta.birth 数值 + planets 非空 + mc.lon 数值 + asc 点数组
    if result["meta"]["birth"]["lat"].as_f64().is_none() || result["meta"]["birth"]["lon"].as_f64().is_none() {
        failures.push("payload: meta.birth 必须是数值".into());
    }
    let planets = result["planets"].as_object().expect("planets");
    if planets.is_empty() {
        failures.push("payload: planets 不能为空".into());
    }
    if sun["lines"]["mc"]["lon"].as_f64().is_none() {
        failures.push("payload: lines.mc.lon 必须是数值".into());
    }
    if sun["lines"]["asc"].as_array().map(|points| points.len()).unwrap_or(0) == 0 {
        failures.push("payload: lines.asc 必须是非空点数组".into());
    }
    if let Some(message) = report(failures, 1) {
        panic!("{message}");
    }
}

/// 金标绑定的引擎源 sha 与本模块移植的原版 ACGraph.py sha 一致（防金标被换源）。
#[test]
fn acg_oracle_engine_sha_matches_ported_source() {
    assert_eq!(
        backend()["engine"]["sha256"].as_str().unwrap(),
        crate::acg_engine::ACG_ENGINE_SOURCE_SHA256
    );
}

/// Python 浮点语义（repr / round / 地板取模）自检。
#[test]
fn acg_python_float_semantics_used_by_the_generator() {
    assert_eq!(py_float_repr(0.0), "0.0");
    assert_eq!(py_float_repr(-0.0), "-0.0");
    assert_eq!(py_float_repr(45.879), "45.879");
    assert_eq!(py_float_repr(-66.9371), "-66.9371");
    assert_eq!(py_float_repr(100.0), "100.0");
    assert_eq!(py_float_repr(1e-5), "1e-05");
    assert_eq!(py_float_repr(1.5e-5), "1.5e-05");
    assert_eq!(py_float_repr(-23.062918), "-23.062918");
    assert_eq!(py_round(-66.93709999999999, 6), -66.9371);
    assert_eq!(py_round(0.857694, 6), 0.857694);
    assert_eq!(py_round(65.1314999, 3), 65.131);
    assert_eq!(norm360(-0.0), 0.0);
    assert_eq!(norm360(-10.0), 350.0);
    assert_eq!(norm180(-10.0), -10.0);
    assert_eq!(norm180(190.0), -170.0);
    assert_eq!(norm180(-190.0), 170.0);
}

/// hsys_code 与原版映射表逐条一致（含单字符与缺省整宫）。
#[test]
fn acg_hsys_code_matches_original_map() {
    assert_eq!(hsys_code(None), b'W');
    assert_eq!(hsys_code(Some("")), b'W');
    assert_eq!(hsys_code(Some("P")), b'P');
    assert_eq!(hsys_code(Some("placidus")), b'P');
    assert_eq!(hsys_code(Some("Whole Sign")), b'W');
    assert_eq!(hsys_code(Some("whole-sign")), b'W');
    assert_eq!(hsys_code(Some("equalasc")), b'A');
    assert_eq!(hsys_code(Some("Equalmc")), b'D');
    assert_eq!(hsys_code(Some("vehlow")), b'V');
    assert_eq!(hsys_code(Some("aries")), b'N');
    assert_eq!(hsys_code(Some("porphyry")), b'O');
    assert_eq!(hsys_code(Some("alcabitius")), b'B');
    assert_eq!(hsys_code(Some("regiomontanus")), b'R');
    assert_eq!(hsys_code(Some("campanus")), b'C');
    assert_eq!(hsys_code(Some("topocentric")), b'T');
    assert_eq!(hsys_code(Some("meridian")), b'X');
    assert_eq!(hsys_code(Some("axial")), b'X');
    assert_eq!(hsys_code(Some("morinus")), b'M');
    assert_eq!(hsys_code(Some("krusinski")), b'U');
    assert_eq!(hsys_code(Some("apc")), b'Y');
    assert_eq!(hsys_code(Some("horizon")), b'H');
    assert_eq!(hsys_code(Some("gauquelin")), b'G');
    assert_eq!(hsys_code(Some("carter")), b'F');
    assert_eq!(hsys_code(Some("sunshine")), b'I');
    assert_eq!(hsys_code(Some("sripati")), b'S');
    assert_eq!(hsys_code(Some("pullensd")), b'L');
    assert_eq!(hsys_code(Some("pullensr")), b'Q');
    assert_eq!(hsys_code(Some("nonsense")), b'W');
}
