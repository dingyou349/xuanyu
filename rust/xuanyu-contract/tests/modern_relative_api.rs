//! Full responses from the original Python `/modern/relative` handler.
//! The fixture is independently recorded with the real jsonpickle encoder and
//! original PerChart, with only the CherryPy transport replaced.
#[path = "support/modern_relative_current_source.rs"]
mod current_source;
use flate2::read::GzDecoder;
use serde_json::Value;
use std::fs::File;
use std::path::Path;
use std::sync::OnceLock;

use current_source::{current_expected, JAVA_BASE, JAVA_BOUNDARIES, PYTHON_BASE, PYTHON_ERA, PYTHON_SCOPED, PYTHON_VOC};

fn source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let bytes = include_bytes!("../test-data/backend-modern-relative-original.json.gz");
        serde_json::from_reader(GzDecoder::new(&bytes[..])).expect("original Modern.relative recording")
    })
}

fn first_difference(expected: &Value, actual: &Value, path: &str) -> Option<String> {
    match (expected, actual) {
        (Value::Object(expected), Value::Object(actual)) => {
            if expected.len() != actual.len() {
                let missing: Vec<_> = expected.keys().filter(|key| !actual.contains_key(*key)).collect();
                let extra: Vec<_> = actual.keys().filter(|key| !expected.contains_key(*key)).collect();
                return Some(format!("{path}: missing keys {missing:?}; extra keys {extra:?}"));
            }
            for (key, expected) in expected {
                let next = format!("{path}.{key}");
                let Some(actual) = actual.get(key) else { return Some(format!("{next}: missing")); };
                if let Some(diff) = first_difference(expected, actual, &next) { return Some(diff); }
            }
            None
        }
        (Value::Array(expected), Value::Array(actual)) => {
            if expected.len() != actual.len() {
                return Some(format!("{path}: expected {} items, got {}", expected.len(), actual.len()));
            }
            expected.iter().zip(actual).enumerate()
                .find_map(|(i, (a, b))| first_difference(a, b, &format!("{path}[{i}]")))
        }
        (Value::Number(expected), Value::Number(actual)) => {
            let (a, b) = (expected.as_f64().unwrap(), actual.as_f64().unwrap());
            // Existing chart source suites use 0.0003 degrees for floating
            // ephemeris differences. Times, dates, signs and tree shape are
            // still exact; Julian days and clock/offset values are tighter.
            let lowercase = path.to_ascii_lowercase();
            let tolerance = if lowercase.contains("julian") || lowercase.ends_with(".jd") || lowercase.ends_with(".jdn") {
                1e-7
            } else if lowercase.ends_with(".time.value") || lowercase.ends_with(".utcoffset.value") {
                2e-8
            } else { 0.0003 };
            ((a - b).abs() > tolerance).then(|| format!("{path}: expected {a}, got {b}"))
        }
        _ if expected == actual => None,
        _ => Some(format!("{path}: expected {expected}, got {actual}")),
    }
}

#[test]
fn five_modes_and_boundary_pairs_match_the_complete_source_response() {
    let cases = source()["cases"].as_array().unwrap();
    for required in ["default-comparison", "explicit-comparison", "composite", "synastry",
        "time-space", "marks", "time-space-antimeridian", "marks-antimeridian",
        "time-space-antimeridian-reversed", "time-space-cross-era", "marks-cross-era",
        "time-space-civil-reform", "marks-civil-reform", "time-space-shared-settings",
        "marks-shared-settings", "time-space-overwrites-side-settings",
        "time-space-ignores-nested-options", "time-space-negative-fractional-coordinate",
        "time-space-numeric-offset", "time-space-rounds-half-minute",
        "comparison-decimal-coordinates", "synastry-decimal-coordinates"] {
        assert!(cases.iter().any(|case| case["name"] == required), "missing source case {required}");
    }
    let mut successes = 0;
    let mut failures = Vec::new();
    for case in cases {
        if case["expected"].get("err").is_some() { continue; }
        successes += 1;
        let name = case["name"].as_str().unwrap();
        match xuanyu_contract::modern_relative_api::calculate(&case["request"]) {
            Ok(actual) => if let Some(diff) = first_difference(&current_expected(PYTHON_BASE, case), &actual, "result") {
                failures.push(format!("{name}: {diff}"));
            },
            Err(error) => failures.push(format!("{name}: unexpected error {error}")),
        }
    }
    assert!(successes >= 8, "independent source produced too few complete charts");
    assert!(failures.is_empty(), "original Modern.relative differences:\n{}", failures.join("\n"));
}

#[test]
fn invalid_requests_rejected_by_the_source_never_create_a_chart() {
    let cases = source()["cases"].as_array().unwrap();
    let mut failures = 0;
    for case in cases {
        if case["expected"].get("err").is_none() { continue; }
        failures += 1;
        assert!(xuanyu_contract::modern_relative_api::calculate(&case["request"]).is_err(),
            "{}: the original source rejected this request", case["name"]);
    }
    assert!(failures >= 6, "missing independently recorded invalid-source cases");
}

#[test]
fn time_space_chart_preserves_the_selected_worker_for_the_next_historical_chart() {
    use xuanyu_contract::reference_techniques::dispatch;
    use xuanyu_ephe::ReferenceWorkerPool;
    use std::{num::NonZeroUsize, sync::Arc};

    let fixture = supplemental_source("modern-relative-worker-v315.json.gz");
    let release: Value = serde_json::from_str(include_str!(
        "../../../scripts/audit/manifests/backend-active-release.json"
    )).unwrap();
    assert_eq!(fixture["meta"]["referenceRevision"], release["referenceRevision"]);
    let sequences = fixture["sequences"].as_array().unwrap();
    assert_eq!(sequences.iter().map(|group| group["targetFullIndex"].as_u64().unwrap()).collect::<Vec<_>>(),
        [5259, 5266]);
    for group in sequences {
        let rows = group["cases"].as_array().unwrap();
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0]["route"], "reference/python/modern/relative");
        assert_eq!(rows[1]["route"], "reference/python/chart");
        let pool = Arc::new(ReferenceWorkerPool::new(NonZeroUsize::MIN));
        pool.controller(|| {
            for (step, row) in rows.iter().enumerate() {
                let route = row["route"].as_str().unwrap();
                let input = serde_json::from_str(row["requestText"].as_str().unwrap()).unwrap();
                let expected = serde_json::from_str(row["decodedText"].as_str().unwrap()).unwrap();
                let response = dispatch(route, &input).unwrap().unwrap();
                let actual = if route == "reference/python/chart" {
                    assert_eq!(response["ResultCode"], 0);
                    &response["Result"]
                } else {
                    &response
                };
                let label = format!("source order {} step {}", group["targetFullIndex"], step + 1);
                if let Some(difference) = first_difference(&expected, actual, &label) {
                    panic!("{difference}");
                }
                if step == 1 {
                    for (reference, candidate) in expected["chart"]["objects"].as_array().unwrap().iter()
                        .zip(actual["chart"]["objects"].as_array().unwrap()) {
                        assert_eq!(reference["id"], candidate["id"], "{label}");
                        if matches!(reference["id"].as_str(), Some("Juno" | "Vesta" | "Pholus" | "Pallas" | "Ceres")) {
                            for key in ["lon", "lat", "ra", "decl"] {
                                assert_eq!(reference[key].as_f64(), candidate[key].as_f64(),
                                    "{label}: {} {key}", reference["id"]);
                            }
                        }
                    }
                }
            }
        });
    }
}

#[test]
fn java_relationship_validation_keeps_rejected_requests_off_the_python_pool() {
    use xuanyu_contract::reference_techniques::{dispatch, envelope};
    use xuanyu_ephe::ReferenceWorkerPool;
    use serde_json::json;
    use std::{num::NonZeroUsize, sync::Arc};

    let frontier = supplemental_source("modern-relative-worker-v315.json.gz");
    let steps = &frontier["sequences"][0]["cases"];
    let warm: Value = serde_json::from_str(steps[0]["requestText"].as_str().unwrap()).unwrap();
    let chart: Value = serde_json::from_str(steps[1]["requestText"].as_str().unwrap()).unwrap();
    let expected: Value = serde_json::from_str(steps[1]["decodedText"].as_str().unwrap()).unwrap();
    let juno = |result: &Value| result["chart"]["objects"].as_array().unwrap().iter()
        .find(|body| body["id"] == "Juno").unwrap()["lon"].as_f64().unwrap();
    let inner = &warm["inner"];
    let outer = &warm["outer"];
    let route = "reference/java/modern/relative";
    let mut missing_date = inner.clone();
    missing_date.as_object_mut().unwrap().remove("date");
    let mut missing_latitude = inner.clone();
    missing_latitude.as_object_mut().unwrap().remove("lat");

    // These cover the nine qualifying 500 responses in the signed source
    // run (5195–5196 and 5224–5230), which made no Python request.
    for (rejected, code) in [
        (json!({"inner": null, "outer": outer}), 300001),
        (json!({}), 300001),
        (json!({"outer": outer, "relative": 3}), 300001),
        (json!({"inner": inner, "relative": 4}), 300002),
        (json!({"inner": null, "outer": outer, "relative": 0}), 300001),
        (json!({"inner": [], "outer": outer, "relative": 3}), 9999),
        (json!({"inner": missing_date, "outer": outer}), 310001),
        (json!({"inner": missing_latitude, "outer": outer}), 310004),
        (Value::Null, 300001),
    ] {
        let pool = Arc::new(ReferenceWorkerPool::new(NonZeroUsize::new(2).unwrap()));
        pool.controller(|| {
            // The successful Java call warms the first worker only. The bare
            // Python JDN calculation consumes the second worker without using Swiss.
            assert!(dispatch(route, &warm).unwrap().is_ok());
            let (status, body) = envelope(route, dispatch(route, &rejected).unwrap());
            assert_eq!((status, body["ResultCode"].as_i64()), (500, Some(code)));
            dispatch("reference/python/jdn/num", &json!({
                "date": "2000-01-01", "time": "12:00", "zone": "+00:00"
            })).unwrap().unwrap();
            let response = dispatch("reference/python/chart", &chart).unwrap().unwrap();
            assert_eq!(juno(&response["Result"]), juno(&expected), "rejection: {rejected}");
        });
    }
}

fn supplemental_source(filename: &str) -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("test-data").join(filename);
    let file = File::open(&path).unwrap_or_else(|error| panic!("source fixture {}: {error}", path.display()));
    serde_json::from_reader(GzDecoder::new(file)).expect("complete supplemental source recording")
}

#[test]
fn pc_relationship_charts_match_current_signed_java_results() {
    let recording = supplemental_source(JAVA_BASE);
    for id in ["composite", "synastry"] {
        let case = recording["cases"].as_array().unwrap().iter().find(|case| case["id"] == id).expect(id);
        let params = &case["request"];
        let request = serde_json::json!({"version": 1, "operation": "astro.relative", "params": params});
        let (status, envelope) = xuanyu_contract::calculation_endpoints::pc_operations(&request, "2026-11-27T04:00:00Z");
        assert_eq!(status, 200, "{id}: {envelope}");
        assert_eq!(&envelope["input"], params);
        let expected = current_expected(JAVA_BASE, case);
        let result = &envelope["response"]["Result"];
        if let Some(diff) = first_difference(&expected, result, "result") {
            panic!("PC {id}: {diff}");
        }
    }
}

#[test]
fn comparison_midpoint_maps_match_v315_reference_in_both_directions() {
    let directions = ["inToOutMidpoint", "outToInMidpoint"];
    let mut checked = 0;
    let mut differences = Vec::new();
    for (fixture, java) in [(PYTHON_BASE, false), (PYTHON_SCOPED, false), (PYTHON_ERA, false),
        (PYTHON_VOC, false), (JAVA_BASE, true), (JAVA_BOUNDARIES, true)] {
        let recording = supplemental_source(fixture);
        for case in recording["cases"].as_array().expect("reference cases") {
            if !directions.iter().all(|key| case["expected"][*key].is_object()) { continue; }
            checked += 1;
            let expected = current_expected(fixture, case);
            let name = case["id"].as_str().or_else(|| case["name"].as_str()).unwrap();
            let calculate = if java { xuanyu_contract::modern_relative_api::calculate_java }
                else { xuanyu_contract::modern_relative_api::calculate };
            let actual = calculate(&case["request"]).unwrap_or_else(|error| panic!("{fixture}/{name}: {error}"));
            for key in directions {
                if let Some(diff) = first_difference(&expected[key], &actual[key], key) {
                    differences.push(format!("{fixture}/{name}: {diff}"));
                }
            }
        }
    }
    assert_eq!(checked, 13);
    assert!(differences.is_empty(), "v3.15 comparison midpoint differences:\n{}", differences.join("\n"));
}

#[test]
fn request_scoped_classical_settings_match_python_without_leaking_into_chart_params() {
    let source = supplemental_source(PYTHON_SCOPED);
    let cases = source["cases"].as_array().expect("scoped source cases");
    for required in ["time-space-default-before", "comparison-whole-sign", "composite-whole-sign",
        "synastry-whole-sign", "time-space-whole-sign", "marks-whole-sign", "time-space-by-aspect-bonus",
        "time-space-custom-terms", "time-space-dignity-scores", "time-space-lots-reversal",
        "time-space-node-exaltation", "time-space-trip-house", "time-space-root-extra-aspects",
        "synastry-root-extra-aspects", "time-space-side-policy-no-root",
        "time-space-root-policy-overrides-side", "time-space-default-after"] {
        assert!(cases.iter().any(|case| case["name"] == required), "missing source case {required}");
    }
    let find = |name: &str| cases.iter().find(|case| case["name"] == name).unwrap();
    let before = &find("time-space-default-before")["expected"];
    let after = &find("time-space-default-after")["expected"];
    assert!(first_difference(before, after, "source").is_none(), "source request scope leaked into later requests");
    assert_ne!(before["aspects"], find("time-space-whole-sign")["expected"]["aspects"],
        "the source sample must exercise a visible change in aspect policy");
    let mut differences = Vec::new();
    for case in cases {
        let name = case["name"].as_str().unwrap();
        assert!(case["expected"].get("err").is_none(), "{name}: source unexpectedly rejected scoped request");
        match xuanyu_contract::modern_relative_api::calculate(&case["request"]) {
            Ok(actual) => if let Some(diff) = first_difference(&current_expected(PYTHON_SCOPED, case), &actual, "result") {
                differences.push(format!("{name}: {diff}"));
            },
            Err(error) => differences.push(format!("{name}: unexpected error {error}")),
        }
    }
    assert!(differences.is_empty(), "Python request-scope differences:\n{}", differences.join("\n"));
}

#[test]
fn java_controller_requests_match_complete_recorded_charts_and_reject_source_errors() {
    let source = supplemental_source(JAVA_BASE);
    let cases = source["cases"].as_array().expect("Java source cases");
    for required in ["comparison-default", "composite", "synastry", "time-space-string-mode", "marks",
        "fractional-string-mode", "boolean-mode", "invalid-string-mode", "inner-era-flag",
        "outer-era-flag", "signed-era-not-doubled", "numeric-string-chart-settings", "gps-single-chart",
        "gps-does-not-create-comparison-params", "null-ayanamsa-is-absent", "classical-scope-and-filter",
        "missing-inner", "missing-outer", "null-inner", "array-inner", "null-inner-time",
        "missing-inner-date", "missing-inner-time", "missing-inner-zone", "missing-inner-lat", "missing-inner-lon",
        "missing-outer-date", "missing-outer-time", "missing-outer-zone", "missing-outer-lat", "missing-outer-lon"] {
        assert!(cases.iter().any(|case| case["id"] == required), "missing Java source case {required}");
    }
    let mut successes = 0;
    let mut errors = 0;
    let mut differences = Vec::new();
    for case in cases {
        let name = case["id"].as_str().unwrap();
        if case["ok"] == true {
            successes += 1;
            match xuanyu_contract::modern_relative_api::calculate_java(&case["request"]) {
                Ok(actual) => if let Some(diff) = first_difference(&current_expected(JAVA_BASE, case), &actual, "result") {
                    differences.push(format!("{name}: {diff}"));
                },
                Err(error) => differences.push(format!("{name}: unexpected error {error}")),
            }
        } else {
            errors += 1;
            if xuanyu_contract::modern_relative_api::calculate_java(&case["request"]).is_ok() {
                differences.push(format!("{name}: Java source rejected request"));
            }
        }
    }
    assert!(successes >= 12 && errors >= 12, "insufficient independent Java successes or rejections: {successes}/{errors}");
    assert!(differences.is_empty(), "Java controller differences:\n{}", differences.join("\n"));
}

#[test]
fn historical_python_inputs_match_source_and_preserve_missing_object_errors() {
    let source = supplemental_source(PYTHON_ERA);
    let cases = source["cases"].as_array().expect("Python era source cases");
    let live = source["liveCases"].as_array().expect("live Python era cases");
    assert_eq!(cases.len(), 6);
    assert_eq!(live.len(), cases.len());
    assert_eq!(source["outerEraException"]["type"], "KeyError");
    assert_eq!(source["outerEraException"]["message"], "'Chiron'");
    let mut differences = Vec::new();
    for (case, running) in cases.iter().zip(live) {
        let name = case["name"].as_str().unwrap();
        assert_eq!(case["name"], running["name"]);
        assert_eq!(case["request"], running["request"]);
        assert_eq!(running["httpStatus"], 200);
        assert!(first_difference(&case["expected"], &running["expected"], "source").is_none(),
            "{name}: live Python differs from checked source");
        let actual = xuanyu_contract::modern_relative_api::calculate(&case["request"]);
        if case["expected"].get("err").is_some() {
            if actual.is_ok() { differences.push(format!("{name}: Python source rejected request")); }
        } else {
            match actual {
                Ok(value) => if let Some(diff) = first_difference(&current_expected(PYTHON_ERA, case), &value, "result") {
                    differences.push(format!("{name}: {diff}"));
                },
                Err(error) => differences.push(format!("{name}: unexpected error {error}")),
            }
        }
    }
    assert!(differences.is_empty(), "historical Python differences:\n{}", differences.join("\n"));
}

#[test]
fn moon_voc_modes_and_outer_planet_options_match_complete_python_responses() {
    let source = supplemental_source(PYTHON_VOC);
    let cases = source["cases"].as_array().expect("VOC source cases");
    assert_eq!(cases.len(), 17);
    let find = |name: &str| cases.iter().find(|case| case["name"] == name)
        .unwrap_or_else(|| panic!("missing source case {name}"));
    let moon_voc = |name: &str| -> bool {
        find(name)["expected"]["chart"]["objects"].as_array().unwrap().iter()
            .find(|object| object["id"] == "Moon").unwrap()["isVOC"].as_bool().unwrap()
    };
    // Guard against an accidental test vector that does not distinguish the
    // source's orb-only mode from its geometric 30-degree window.
    assert!(!moon_voc("geometry-lilly"));
    assert!(moon_voc("geometry-by_orb"));
    assert!(moon_voc("geometry-by_sign_orb"));
    assert!(!moon_voc("geometry-by_sign_perfect"));
    assert!(!moon_voc("geometry-kenodromia"));
    let mut differences = Vec::new();
    for case in cases {
        let name = case["name"].as_str().unwrap();
        assert!(case["expected"].get("err").is_none(), "{name}: Python source rejected request");
        match xuanyu_contract::modern_relative_api::calculate(&case["request"]) {
            Ok(actual) => if let Some(diff) = first_difference(&current_expected(PYTHON_VOC, case), &actual, "result") {
                differences.push(format!("{name}: {diff}"));
            },
            Err(error) => differences.push(format!("{name}: unexpected error {error}")),
        }
    }
    assert!(differences.is_empty(), "Python VOC mode differences:\n{}", differences.join("\n"));
}

#[test]
fn java_controller_case_hex_and_historical_boundaries_match_recorded_results() {
    let source = supplemental_source(JAVA_BOUNDARIES);
    let cases = source["cases"].as_array().expect("Java boundary source cases");
    assert_eq!(cases.len(), 7);
    for required in ["hex-relative", "numeric-fraction-relative", "uppercase-root",
        "mixed-case-settings", "outer-era-comparison", "inner-era-synastry", "both-era-synastry"] {
        assert!(cases.iter().any(|case| case["id"] == required), "missing Java source case {required}");
    }
    let mut differences = Vec::new();
    for case in cases {
        let name = case["id"].as_str().unwrap();
        let actual = xuanyu_contract::modern_relative_api::calculate_java(&case["request"]);
        if case["ok"] == true {
            match actual {
                Ok(value) => if let Some(diff) = first_difference(&current_expected(JAVA_BOUNDARIES, case), &value, "result") {
                    differences.push(format!("{name}: {diff}"));
                },
                Err(error) => differences.push(format!("{name}: unexpected error {error}")),
            }
        } else if actual.is_ok() {
            differences.push(format!("{name}: Java source rejected request"));
        }
    }
    assert!(differences.is_empty(), "Java boundary differences:\n{}", differences.join("\n"));
}
