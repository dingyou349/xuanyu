use horosa_contract::calendar_reference_api;
use flate2::read::GzDecoder;
use serde_json::{json, Value};
use std::sync::OnceLock;

#[path = "support/json_numeric_equal.rs"]
mod json_numeric_equal;

fn final_calendar_fixture() -> &'static Value {
    use sha2::{Digest, Sha256};
    static FIXTURE: OnceLock<Value> = OnceLock::new();
    FIXTURE.get_or_init(|| {
        let bytes = include_bytes!("../test-data/backend-calendar-final-java.json.gz");
        assert_eq!(format!("{:x}", Sha256::digest(bytes)),
            "5fa9c3d12417df8bfd3f9b7a307b954efcadd446377fbad6873a8146d74c2914");
        let fixture: Value = serde_json::from_reader(GzDecoder::new(&bytes[..])).unwrap();
        assert_eq!(fixture["meta"]["source"], "java-direct");
        assert_eq!(fixture["meta"]["sourceBuildVerified"], false);
        assert_eq!(fixture["meta"]["complete"], true);
        assert_eq!(fixture["meta"]["planned"], 24);
        assert_eq!(fixture["meta"]["faults"], 0);
        let old_bytes = include_bytes!("../../server-rs/tests/goldens/calendar.json.gz");
        assert_eq!(format!("{:x}", Sha256::digest(old_bytes)),
            "f94dd23e08d5b0196803012f3243f637890a03c5ab24a547ea023b02b1ff39c6");
        let old: Value = serde_json::from_reader(GzDecoder::new(&old_bytes[..])).unwrap();
        let cases = fixture["cases"].as_array().unwrap();
        let originals = old["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 24);
        assert_eq!(originals.len(), 24);
        for (case, original) in cases.iter().zip(originals) {
            assert_eq!(case["id"], original["id"]);
            json_numeric_equal::assert_same(&case["original"], &original["request"],
                case["id"].as_str().unwrap());
            assert_eq!(case["endpoint"], "/calendar/month");
            assert_eq!(case["httpStatus"], 200);
            assert_eq!(case["decoded"]["ResultCode"], 0);
            json_numeric_equal::assert_same(&case["decoded"]["Result"],
                &original["response"]["result"], case["id"].as_str().unwrap());
        }
        fixture
    })
}

#[test]
fn monthly_calendar_matches_all_final_java_results_without_field_exceptions() {
    for case in final_calendar_fixture()["cases"].as_array().unwrap() {
        let actual = calendar_reference_api::compute("java_calendar", &case["request"])
            .unwrap_or_else(|error| panic!("{}: {error}", case["id"]));
        json_numeric_equal::assert_same(&case["decoded"]["Result"], &actual,
            case["id"].as_str().unwrap());
    }
}

#[test]
fn monthly_calendar_legacy_contract_matches_all_final_java_results() {
    for case in final_calendar_fixture()["cases"].as_array().unwrap() {
        let validated = horosa_contract::validate(&case["original"]).unwrap();
        let actual = horosa_contract::calculate_legacy_at(&validated, (2026, 10, 23)).unwrap();
        json_numeric_equal::assert_same(&case["decoded"]["Result"], &actual,
            case["id"].as_str().unwrap());
    }
}

fn compare(expected: &Value, actual: &Value, path: &str, id: &str) {
    let mut differences = Vec::new();
    collect_differences(expected, actual, path, &mut differences);
    assert!(differences.is_empty(), "{id}:\n{}", differences.join("\n"));
}

fn collect_differences(
    expected: &Value,
    actual: &Value,
    path: &str,
    differences: &mut Vec<String>,
) {
    if differences.len() >= 20 {
        return;
    }
    match (expected, actual) {
        (Value::Object(left), Value::Object(right)) => {
            for (key, value) in left {
                let nested = format!("{path}/{key}");
                match right.get(key) {
                    Some(actual) => collect_differences(value, actual, &nested, differences),
                    None => differences.push(format!("{nested}: missing")),
                }
                if differences.len() >= 20 {
                    return;
                }
            }
            for key in right.keys().filter(|key| !left.contains_key(*key)) {
                differences.push(format!("{path}/{key}: unexpected field"));
                if differences.len() >= 20 {
                    return;
                }
            }
        }
        (Value::Array(left), Value::Array(right)) => {
            if left.len() != right.len() {
                differences.push(format!("{path}: length {} != {}", right.len(), left.len()));
            }
            for (index, (left, right)) in left.iter().zip(right).enumerate() {
                collect_differences(left, right, &format!("{path}/{index}"), differences);
                if differences.len() >= 20 {
                    return;
                }
            }
        }
        (Value::Number(left), Value::Number(right)) => {
            let (left, right) = (left.as_f64().unwrap(), right.as_f64().unwrap());
            // A JD ULP is ~40 microseconds at modern dates; the nested
            // flatlib hour fraction magnifies a JD ULP by 24.
            let tolerance = if path.ends_with("/time/value") {
                2e-8
            } else {
                1e-9
            };
            if (left - right).abs() > tolerance {
                differences.push(format!("{path}: {right} != {left}"));
            }
        }
        _ if expected != actual => differences.push(format!("{path}: {actual} != {expected}")),
        _ => {}
    }
}

fn compare_cases(method: &str, selected_id: Option<&str>) {
    let fixture: Value = serde_json::from_str(include_str!(
        "../test-data/calendar-reference-original.json"
    ))
    .unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    let selected: Vec<_> = cases
        .iter()
        .filter(|case| {
            case["method"] == method
                && match selected_id {
                    Some("selected") => case["id"]
                        .as_str()
                        .is_some_and(|id| id.starts_with("year-selected-")),
                    Some(id) => case["id"] == id,
                    None => !case["id"]
                        .as_str()
                        .is_some_and(|id| id.starts_with("year-selected-")),
                }
        })
        .collect();
    assert!(!selected.is_empty(), "no recorded {method} cases");
    for case in selected {
        let id = case["id"].as_str().unwrap();
        let actual = calendar_reference_api::compute(method, &case["params"])
            .unwrap_or_else(|error| panic!("{id}: {error}"));
        compare(&case["expected"], &actual, "", id);
    }
}

#[test]
fn python_year_matches_full_reference_envelopes_and_selection() {
    compare_cases("python_year", None);
}

#[test]
fn python_year_selected_chart_matches_complete_original_chart() {
    compare_cases("python_year", Some("selected"));
}

#[test]
fn python_nongli_matches_source_year_tables_and_historical_dates() {
    compare_cases("python_nongli", None);
}

#[test]
fn python_birth_matches_source_window_mao_and_planets() {
    compare_cases("python_birth", None);
}

// These are separately captured from the installed reference runtime with
// its jar fingerprint. Their source/build identity still needs verification;
// they are not a substitute for the Python source-executed oracle above.
fn compare_installed_java(method: &str, endpoint: &str) {
    let fixture: Value = serde_json::from_str(include_str!(
        "../test-data/calendar-java-reference-candidate.json"
    ))
    .unwrap();
    assert_eq!(fixture["meta"]["sourceBuildVerified"], false);
    let cases: Vec<_> = fixture["cases"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|case| case["endpoint"] == endpoint)
        .collect();
    assert!(
        !cases.is_empty(),
        "no installed Java reference cases for {method}"
    );
    for case in cases {
        let id = case["id"].as_str().unwrap();
        let actual = calendar_reference_api::compute(method, &case["params"])
            .unwrap_or_else(|error| panic!("{id}: {error}"));
        compare(&case["expected"], &actual, "", id);
    }
}

#[test]
fn installed_java_year_seed_and_complete_columns_are_recorded() {
    compare_installed_java("java_year", "/jieqi/year");
}

// Captured from the installed Java controller with the exact signed wire body.
// The request JSON remains a string so numerical 3.0 and 0.0 retain their
// floating-point spelling through fixture serialization and parsing.
fn installed_java_coercion_fixture() -> &'static Value {
    static FIXTURE: OnceLock<Value> = OnceLock::new();
    FIXTURE.get_or_init(|| {
        serde_json::from_reader(GzDecoder::new(&include_bytes!(
            "../test-data/calendar-java-coercions-candidate.json.gz"
        )[..])).expect("installed Java calendar coercion fixture")
    })
}

fn installed_java_extra_coercion_fixture() -> &'static Value {
    static FIXTURE: OnceLock<Value> = OnceLock::new();
    FIXTURE.get_or_init(|| {
        serde_json::from_reader(GzDecoder::new(&include_bytes!(
            "../test-data/calendar-java-coercions-extra-candidate.json.gz"
        )[..])).expect("installed Java calendar extra coercion fixture")
    })
}

fn installed_java_unicode_coercion_fixture() -> &'static Value {
    static FIXTURE: OnceLock<Value> = OnceLock::new();
    FIXTURE.get_or_init(|| {
        serde_json::from_reader(GzDecoder::new(&include_bytes!(
            "../test-data/calendar-java-coercions-unicode-candidate.json.gz"
        )[..])).expect("installed Java calendar Unicode coercion fixture")
    })
}

fn compare_installed_java_coercions(group: &str, method: &str, expected_count: usize) {
    let unicode = group == "unicode" || group == "unicode-year";
    let extra = group == "bigint" || group == "year-integer" || unicode;
    let fixture = if unicode {
        installed_java_unicode_coercion_fixture()
    } else if extra {
        installed_java_extra_coercion_fixture()
    } else {
        installed_java_coercion_fixture()
    };
    assert_eq!(fixture["meta"]["sourceBuildVerified"], false);
    assert!(fixture["meta"]["runtimeJars"]["astrostudycn-1.0.0.jar"].is_string());
    assert!(fixture["meta"]["runtimeJars"]["boundless-1.2.1.2.jar"].is_string());
    let cases: Vec<_> = fixture["cases"].as_array().unwrap().iter()
        .filter(|case| case["group"] == group).collect();
    assert_eq!(cases.len(), expected_count, "all {group} cases were recorded");
    let mut failures = Vec::new();
    for case in cases {
        let id = case["id"].as_str().unwrap();
        if extra {
            assert_eq!(case["httpStatus"], 200, "{id} source HTTP status");
            assert_eq!(case["resultCode"], 0, "{id} source result code");
        }
        let params: Value = serde_json::from_str(case["requestJson"].as_str().unwrap())
            .unwrap_or_else(|error| panic!("{id}: invalid captured request: {error}"));
        let actual = match calendar_reference_api::compute(method, &params) {
            Ok(actual) => actual,
            Err(error) => {
                failures.push(format!("{id}: native error {error}"));
                continue;
            }
        };
        let mut differences = Vec::new();
        collect_differences(&case["expected"], &actual, "", &mut differences);
        if !differences.is_empty() {
            failures.push(format!("{id}: {}", differences.iter().take(4).cloned().collect::<Vec<_>>().join("; ")));
        }
    }
    assert!(failures.is_empty(), "installed Java {group} coercion differences:\n{}", failures.join("\n"));
}

#[test]
fn installed_java_year_bool_seed_coercions_match_complete_responses() {
    compare_installed_java_coercions("seed", "java_year", 9);
}

#[test]
fn installed_java_year_doubing_coercions_match_selected_charts() {
    compare_installed_java_coercions("doubing", "java_year", 9);
}

#[test]
fn installed_java_nongli_decimal_integer_coercions_match_complete_responses() {
    compare_installed_java_coercions("integer", "java_nongli", 17);
}

#[test]
fn installed_java_nongli_big_integer_wire_coercions_match_complete_responses() {
    compare_installed_java_coercions("bigint", "java_nongli", 8);
}

#[test]
fn installed_java_year_integer_options_match_complete_responses() {
    compare_installed_java_coercions("year-integer", "java_year", 9);
}

#[test]
fn installed_java_unicode_lunar_integer_strings_match_complete_responses() {
    compare_installed_java_coercions("unicode", "java_nongli", 6);
}

#[test]
fn installed_java_unicode_year_house_system_strings_match_complete_responses() {
    compare_installed_java_coercions("unicode-year", "java_year", 2);
}

#[test]
fn installed_java_nongli_time_algorithms_are_recorded() {
    compare_installed_java("java_nongli", "/nongli/time");
}

#[test]
fn installed_java_calendar_reform_and_bce_are_recorded() {
    compare_installed_java("java_calendar", "/calendar/month");
}

#[test]
fn invalid_requests_do_not_return_synthetic_results() {
    for method in [
        "python_year",
        "python_nongli",
        "python_birth",
        "java_year",
        "java_nongli",
        "java_calendar",
    ] {
        assert!(
            calendar_reference_api::compute(method, &json!({})).is_err(),
            "{method}"
        );
    }
    assert!(calendar_reference_api::compute("unknown", &json!({})).is_err());
}
