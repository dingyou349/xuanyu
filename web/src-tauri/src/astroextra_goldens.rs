//! 金标验收：当前参考 Python 直接执行 182 个 analysis 和 8 个 ephemeris 旧输入，
//! 完整结果与来源记录压缩保存于 `../test-data/astroextra-current-source-oracle.json.gz`。
//! 旧 fixture 字节与来源保留；复录脚本、版本差异和调用方见 test-data/astroextra-oracles-README.md。
//!
//! analysis：10 出生时刻 × 18 变体 + 2 南盘；ephemeris：8 组区间，均逐字段对照。
//! 金标仅由未改动的参考源码生成，不读取 Rust 输出，绝不按例硬编码。
use crate::astroextra_engine::{analyze_chart, build_ephemeris, ASTROEXTRA_ENGINE_SOURCE_SHA256};
use flate2::read::GzDecoder;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::io::Read;
use std::sync::OnceLock;
#[path = "../../../rust/xuanyu-western/src/western_v315_fixture.rs"]
mod v315_fixture;

static LEGACY_ORACLE_JSON: &str = include_str!("../../tests/fixtures/astroextra-original-source-oracle.json");
static CURRENT_ORACLE_GZIP: &[u8] = include_bytes!("../test-data/astroextra-current-source-oracle.json.gz");
const LEGACY_ORACLE_SHA256: &str = "68958773409ad9489487fb255cb5256525bfc291515528e98c539bed486a3a49";
const CURRENT_ORACLE_SHA256: &str = "b16c1933aa87bb58d0a6a5acc5f47940bafff79e520f7a8c5098eb3a5de0283c";

fn sha256_hex(data: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(data);
    let mut out = String::with_capacity(64);
    for byte in hasher.finalize() {
        out.push_str(&format!("{byte:02x}"));
    }
    out
}

fn legacy_oracle() -> &'static Value {
    static PARSED: OnceLock<Value> = OnceLock::new();
    PARSED.get_or_init(|| {
        assert_eq!(sha256_hex(LEGACY_ORACLE_JSON.as_bytes()), LEGACY_ORACLE_SHA256,
            "旧参考 fixture 字节应保持不变");
        serde_json::from_str(LEGACY_ORACLE_JSON).expect("旧 astroextra 金标 JSON 解析")
    })
}

fn oracle() -> &'static Value {
    static PARSED: OnceLock<Value> = OnceLock::new();
    PARSED.get_or_init(|| {
        let mut bytes = Vec::new();
        GzDecoder::new(CURRENT_ORACLE_GZIP).read_to_end(&mut bytes)
            .expect("当前 astroextra 参考压缩文件解码");
        assert_eq!(sha256_hex(&bytes), CURRENT_ORACLE_SHA256,
            "当前参考录制字节必须与已审计输出一致");
        serde_json::from_slice(&bytes).expect("当前 astroextra 金标 JSON 解析")
    })
}

/// 金标（9 位舍入）容差：半数舍入偏差 + 极小浮点余量。
fn tol_for(digits: i32) -> f64 {
    0.5 * 10f64.powi(-digits) * 1.0001 + 1e-9
}

/// 深度逐字段比对；返回比较过的叶值数。
fn deep_compare(
    failures: &mut Vec<String>,
    actual: Option<&Value>,
    expected: &Value,
    path: &str,
) -> u64 {
    match expected {
        Value::Null => {
            if let Some(value) = actual {
                if !value.is_null() {
                    failures.push(format!("{path}: 期望 null 实际 {value}"));
                }
            }
            1
        }
        Value::Bool(flag) => {
            match actual.and_then(Value::as_bool) {
                Some(value) if value == *flag => {}
                other => failures.push(format!("{path}: 期望 {flag} 实际 {other:?}")),
            }
            1
        }
        Value::String(text) => {
            match actual.and_then(Value::as_str) {
                Some(value) if value == text => {}
                other => failures.push(format!("{path}: 期望 {text} 实际 {other:?}")),
            }
            1
        }
        Value::Number(number) => {
            let Some(expected_f64) = number.as_f64() else {
                failures.push(format!("{path}: 金标数值不可解析 {number}"));
                return 1;
            };
            match actual.and_then(Value::as_f64) {
                Some(value) if (value - expected_f64).abs() <= tol_for(9) => {}
                Some(value) => failures.push(format!(
                    "{path}: 实际 {value} 期望 {expected_f64}（差 {:.3e}）",
                    (value - expected_f64).abs()
                )),
                None => failures.push(format!("{path}: 实际缺失或非数值，期望 {expected_f64}")),
            }
            1
        }
        Value::Array(items) => {
            let Some(actual_items) = actual.and_then(Value::as_array) else {
                failures.push(format!("{path}: 期望数组（{} 项）实际非数组", items.len()));
                return 1;
            };
            if actual_items.len() != items.len() {
                failures.push(format!(
                    "{path}: 条数实际 {} 期望 {}",
                    actual_items.len(),
                    items.len()
                ));
                return 1;
            }
            let mut count = 1;
            for (index, item) in items.iter().enumerate() {
                count += deep_compare(failures, Some(&actual_items[index]), item,
                    &format!("{path}[{index}]"));
            }
            count
        }
        Value::Object(map) => {
            let Some(actual_map) = actual.and_then(Value::as_object) else {
                failures.push(format!("{path}: 期望对象（{} 键）实际非对象", map.len()));
                return 1;
            };
            let mut count = 1;
            for (key, value) in map {
                count += deep_compare(failures, actual_map.get(key), value, &format!("{path}.{key}"));
            }
            count
        }
    }
}

fn report(failures: &[String], label: &str) -> Option<String> {
    if failures.is_empty() {
        return None;
    }
    let head: Vec<String> = failures.iter().take(25).cloned().collect();
    Some(format!("[{label}] {} 处不符：\n{}", failures.len(), head.join("\n")))
}

fn case_label(case: &Value) -> String {
    let input = &case["input"];
    format!(
        "[{} {} {} {} {} hsys{} / {}]",
        input["date"].as_str().unwrap_or(""),
        input["time"].as_str().unwrap_or(""),
        input["zone"].as_str().unwrap_or(""),
        input["lat"],
        input["lon"],
        input["hsys"],
        case["variant"].as_str().unwrap_or(""),
    )
}

fn analysis_outputs() -> &'static Vec<Result<Value, String>> {
    static CACHE: OnceLock<Vec<Result<Value, String>>> = OnceLock::new();
    CACHE.get_or_init(|| {
        oracle()["analysis"]["cases"]
            .as_array()
            .expect("analysis.cases")
            .iter()
            .map(|case| analyze_chart(&case["input"]))
            .collect()
    })
}

/// 逐块比对 analysis 输出（块名 → 顶层字段）。
fn compare_analysis_block(block_keys: &[&str]) {
    let cases = oracle()["analysis"]["cases"].as_array().unwrap();
    let outputs = analysis_outputs();
    let mut failures = Vec::new();
    let mut compared = 0u64;
    for (case, output) in cases.iter().zip(outputs.iter()) {
        let label = case_label(case);
        let output = match output {
            Ok(value) => value,
            Err(error) => {
                failures.push(format!("{label}: 引擎失败 {error}"));
                continue;
            }
        };
        for key in block_keys {
            compared += deep_compare(
                &mut failures,
                output.get(*key),
                &case["data"][*key],
                &format!("{label} {key}"),
            );
        }
    }
    if let Some(message) = report(&failures, &block_keys.join("+")) {
        panic!("{message}");
    }
    assert!(compared > 0);
}

#[test]
fn astroextra_analysis_patterns_and_distribution_match() {
    compare_analysis_block(&["patterns", "distribution"]);
}

#[test]
fn astroextra_analysis_almutem_and_topic_match() {
    compare_analysis_block(&["almutem", "topicAlmuten"]);
}

#[test]
fn astroextra_analysis_temperament_matches() {
    compare_analysis_block(&["temperament"]);
}

#[test]
fn astroextra_analysis_extra_lots_match() {
    compare_analysis_block(&["extraLots"]);
}

#[test]
fn astroextra_analysis_fixed_star_hits_match() {
    compare_analysis_block(&["fixedStarHits"]);
}

#[test]
fn astroextra_analysis_classical_patterns_match() {
    compare_analysis_block(&["classicalPatterns"]);
}

#[test]
fn astroextra_analysis_accidental_dignity_matches() {
    compare_analysis_block(&["accidentalDignity"]);
}

#[test]
fn astroextra_analysis_bonification_matches() {
    compare_analysis_block(&["bonification"]);
}

#[test]
fn astroextra_analysis_aspect_dynamics_match() {
    compare_analysis_block(&["aspectDynamics"]);
}

#[test]
fn astroextra_analysis_planetary_hours_match() {
    compare_analysis_block(&["planetaryHours"]);
}

#[test]
fn astroextra_analysis_egyptian_calendar_matches() {
    compare_analysis_block(&["egyptianCalendar"]);
}

#[test]
fn astroextra_analysis_babylonian_stars_match() {
    compare_analysis_block(&["babylonianStars"]);
}

/// 全字段总比对（任一子块失败即在此复现；叶值计数 ≥150 保证例量）。
#[test]
fn astroextra_analysis_all_blocks_and_value_count() {
    let cases = oracle()["analysis"]["cases"].as_array().unwrap();
    let outputs = analysis_outputs();
    let mut failures = Vec::new();
    let mut compared = 0u64;
    for (case, output) in cases.iter().zip(outputs.iter()) {
        let label = case_label(case);
        let output = match output {
            Ok(value) => value,
            Err(error) => {
                failures.push(format!("{label}: 引擎失败 {error}"));
                continue;
            }
        };
        compared += deep_compare(&mut failures, Some(output), &case["data"], &label);
    }
    assert!(compared >= 150, "比对叶值数 {compared} 过少");
    if let Some(message) = report(&failures, "analysis 全字段") {
        panic!("{message}（比对叶值 {compared}）");
    }
}

fn compare_ephemeris(keys: &[&str]) {
    let cases = oracle()["ephemeris"]["cases"].as_array().unwrap();
    let stations = v315_fixture::data()["ephemeris"].as_array().unwrap();
    assert_eq!(cases.len(), stations.len());
    let mut failures = Vec::new();
    let mut compared = 0u64;
    for (case, reference) in cases.iter().zip(stations) {
        assert_eq!(case["variant"], reference["variant"]);
        assert_eq!(case["input"], reference["input"]);
        let label = format!("[{}]", case["variant"].as_str().unwrap_or(""));
        let output = match build_ephemeris(&case["input"]) {
            Ok(value) => value,
            Err(error) => {
                failures.push(format!("{label}: 引擎失败 {error}"));
                continue;
            }
        };
        for key in keys {
            let expected = if *key == "stations" { &reference["stations"] } else { &case["data"][*key] };
            compared += deep_compare(
                &mut failures,
                output.get(*key),
                expected,
                &format!("{label} {key}"),
            );
        }
    }
    if let Some(message) = report(&failures, &keys.join("+")) {
        panic!("{message}");
    }
    assert!(compared > 0);
}

#[test]
fn astroextra_ephemeris_daily_positions_match() {
    compare_ephemeris(&["dailyPositions"]);
}

#[test]
fn astroextra_ephemeris_ingresses_stations_phases_match() {
    compare_ephemeris(&["ingresses", "stations", "lunarPhases"]);
}

#[test]
fn astroextra_ephemeris_eclipses_match() {
    compare_ephemeris(&["eclipses"]);
}

#[test]
fn astroextra_ephemeris_transit_aspects_match() {
    compare_ephemeris(&["transitAspects"]);
}

#[test]
fn astroextra_ephemeris_rise_set_phenomena_heliacal_match() {
    compare_ephemeris(&["riseSet", "phenomena", "heliacal"]);
}

#[test]
fn astroextra_ephemeris_params_and_limits_match() {
    compare_ephemeris(&["params"]);
}

/// 原夹具与其移植源保持绑定；新夹具须包含完全相同的输入矩阵。
#[test]
fn astroextra_oracles_preserve_legacy_provenance_and_case_matrix() {
    let old = legacy_oracle();
    let current = oracle();
    assert_eq!(old["engine"]["sha256"].as_str().unwrap(), ASTROEXTRA_ENGINE_SOURCE_SHA256);
    assert_eq!(current["oldEngineSha256"], old["engine"]["sha256"]);
    assert_eq!(current["oldFixtureSha256"], LEGACY_ORACLE_SHA256);
    assert_eq!(current["engine"]["sha256"],
        "3febf450c2fe34c434a640c72a88b77618c11c1e8f8b354d32036807c490abd5");
    assert_eq!(current["sourceHashes"]["flatlib-ctrad2/flatlib/tools/arabicparts.py"],
        "675abd558ae38f2a958b37194f786d53594987c758c92902c28f43c3023b9be3");
    assert_eq!(current["sourceHashes"]["astropy/astrostudy/astroextra_parts/ephemeris.py"],
        "afa6c35d4e65c37793a50c1db908066eae4fc86057aaddd96b9e9513863aebf3");
    assert_eq!(current["roundDigits"], 9);
    for (family, count) in [("analysis", 182), ("ephemeris", 8)] {
        let before = old[family]["cases"].as_array().expect("旧用例数组");
        let after = current[family]["cases"].as_array().expect("当前用例数组");
        assert_eq!(before.len(), count, "旧 {family} 用例数量");
        assert_eq!(after.len(), count, "当前 {family} 用例数量");
        for (index, (legacy, updated)) in before.iter().zip(after).enumerate() {
            assert_eq!(updated["input"], legacy["input"], "{family} {index} 输入变化");
            assert_eq!(updated["variant"], legacy["variant"], "{family} {index} 变体变化");
        }
    }
}

/// Python 浮点语义（地板取模）自检。
#[test]
fn astroextra_python_float_semantics_used_by_the_generator() {
    use crate::astroextra_engine::{norm180, norm360, py_mod};
    assert_eq!(py_mod(-0.0, 360.0), 0.0);
    assert_eq!(py_mod(-10.0, 360.0), 350.0);
    assert_eq!(norm360(725.0), 5.0);
    assert_eq!(norm180(-10.0), -10.0);
    assert_eq!(norm180(190.0), -170.0);
}


/// 端点路由验收：`lib.rs universal_backend_rpc` 两条分支的信封与真实回包
/// （防「测试 mock 了端点名、生产无对应分支」类接线错误）。
#[test]
fn astroextra_rpc_endpoints_return_real_envelopes() {
    use serde_json::json;
    let payload = json!({
        "date": "1987/06/15", "time": "12:34:56", "zone": "+08:00",
        "lat": "39n54", "lon": "116e24", "hsys": 0,
    });
    let res = crate::universal_backend_rpc("astroextra/analysis".into(), Some(payload))
        .expect("analysis 端点必须走通");
    assert_eq!(res["ResultCode"], 0);
    assert!(res["Result"]["patterns"].is_array());
    assert!(res["Result"]["egyptianCalendar"].is_object());
    assert!(res["Result"]["fixedStarHits"].is_array());
    assert_eq!(res["completeModuleAvailable"], json!(false));

    let payload = json!({
        "date": "1987/06/15", "time": "12:34:56", "zone": "+08:00",
        "lat": "39n54", "lon": "116e24",
        "startDate": "2024/01/01", "endDate": "2024/01/10", "includeTransits": false,
    });
    let res = crate::universal_backend_rpc("astroextra/ephemeris".into(), Some(payload))
        .expect("ephemeris 端点必须走通");
    assert_eq!(res["ResultCode"], 0);
    assert_eq!(res["Result"]["dailyPositions"].as_array().unwrap().len(), 10);
    assert!(res["Result"]["params"]["limits"].is_object());
    assert_eq!(res["completeModuleAvailable"], json!(false));
}

/// 移动端 `chartParamsForAnalysis` 实际发出的包（数值经纬 + zodiacal 0/1 + 无 birth 键）
/// 必须与金标 base 例同值（接线口径回归）。
#[test]
fn astroextra_analysis_accepts_panel_shaped_payload() {
    use serde_json::json;
    let payload = json!({
        "date": "1987/06/15", "time": "12:34:56", "ad": 1, "zone": "+08:00",
        "lat": 39.9, "lon": 116.4, "hsys": 0, "zodiacal": 0,
        "siderealAyanamsa": "", "tradition": false, "predictive": false,
    });
    let res = crate::universal_backend_rpc("astroextra/analysis".into(), Some(payload))
        .expect("面板参数包必须能算出真实分析");
    let result = &res["Result"];
    assert!(result["almutem"]["winner"].is_string());
    assert_eq!(result["planetaryHours"]["hours"].as_array().unwrap().len(), 24);
    let case = oracle()["analysis"]["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|case| case["input"]["date"] == "1987/06/15"
            && case["input"]["time"] == "12:34:56"
            && case["variant"] == "base")
        .expect("金标含该 base 例");
    let mut failures = Vec::new();
    deep_compare(&mut failures, Some(&result["patterns"]), &case["data"]["patterns"], "payload.patterns");
    deep_compare(&mut failures, Some(&result["almutem"]), &case["data"]["almutem"], "payload.almutem");
    if let Some(message) = report(&failures, "面板参数包") {
        panic!("{message}");
    }
}


// The two source inputs differ only by the Java-unlisted fixedStarOrbMode.
// The Java forwarding request is reconstructed; these are Python responses,
// not a claimed live Java capture.
#[path = "../../../rust/xuanyu-service/src/pc_analysis_boundary_cases.rs"]
mod pc_analysis_boundary_source;

#[test]
fn pc_analysis_java_projection_drops_fixed_star_mode_but_direct_python_keeps_it() {
    use serde_json::json;
    let sample = pc_analysis_boundary_source::boundary();
    let direct = crate::universal_backend_rpc("astroextra/analysis".into(), Some(sample.input.clone()))
        .expect("direct Python analysis route");
    assert_eq!(direct["ResultCode"], 0);
    assert_eq!(direct["Result"]["fixedStarHits"].as_array().unwrap().len(), 44);
    pc_analysis_boundary_source::assert_complete_source(&direct["Result"], &sample.direct_python,
        "direct-python");

    let pc = crate::pc_operation(json!({
        "version": 1, "operation": "astro.analysis", "params": sample.input,
    })).expect("PC Java analysis route");
    assert_eq!(pc["response"]["ResultCode"], 0);
    assert_eq!(pc["operation"], "astro.analysis");
    assert_eq!(pc["input"], sample.input, "PC envelope echoes the original input");
    assert_eq!(pc["response"]["Result"]["fixedStarHits"].as_array().unwrap().len(), 7,
        "Java controller must drop fixedStarOrbMode");
    pc_analysis_boundary_source::assert_complete_source(&pc["response"]["Result"],
        &sample.java_projection_python, "pc-java-projection");
}
