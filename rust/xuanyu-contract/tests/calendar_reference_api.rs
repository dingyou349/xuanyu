use xuanyu_contract::{calendar_reference_api, reference_techniques};
use flate2::read::GzDecoder;
use serde_json::{json, Value};
use std::sync::OnceLock;

#[test]
fn nongli_day_start_uses_current_terms_beyond_the_last_table_year() {
    // Captured from the installed Windows NongliHelper at 10:00, +08:00, 120e00.
    let cases = [
        ("2399-06-15", "芒种", "2399-06-06 03:13:25"),
        ("2400-01-02", "冬至", "2399-12-22 17:27:23"),
        ("2400-06-15", "芒种", "2400-06-05 08:58:44"),
        ("2400-12-15", "大雪", "2400-12-07 04:42:02"),
        ("2401-06-15", "芒种", "2401-06-05 14:40:49"),
    ];
    let mut mismatches = Vec::new();
    for (date, name, time) in cases {
        let request = json!({"kind":"nongli","name":"日历样本","params":{
            "date":date,"time":"10:00:00","zone":"+08:00","latitude":39.9,
            "longitude":120.0,"gender":"male","options":{}
        }});
        let validated = xuanyu_contract::validate(&request).unwrap();
        let result = xuanyu_contract::calculate_legacy_at(&validated, (2026, 12, 12)).unwrap();
        let actual_name = &result["jieqiAtDayStart"];
        let actual_time = &result["jieqiAtDayStartTime"];
        if actual_name != name || actual_time != time {
            mismatches.push(format!("{date}: expected {name} {time}, got {actual_name} {actual_time}"));
        }
    }
    assert!(mismatches.is_empty(), "{}", mismatches.join("\n"));
}

#[test]
fn java_lunar_clock_direction_and_monthly_first_lookup_match_v316() {
    // Original Windows 3c71f9d4, both source-order repetitions, rows 4697 and 4730.
    let lunar = calendar_reference_api::compute("java_nongli", &json!({
        "date": "2024-02-04", "time": "23:30:00", "zone": "+08:00",
        "lon": "76e00", "lat": "0n00", "timeAlg": 3,
        "after23NewDay": 0, "lateZiHourUseNextDay": 0
    })).unwrap();
    assert_eq!(lunar["direct"]["directTimeJdn"], json!(2496802.911342591));
    let calendar = calendar_reference_api::compute("java_calendar", &json!({
        "date": "2024-06-21", "time": "12:00:00", "zone": "-03:00",
        "lon": "68w18", "lat": "54s48", "gender": false, "hsys": 0, "zodiacal": 0, "ad": 1
    })).unwrap();
    assert_eq!(calendar["days"][35]["jiedelta"], "芒种后第32天");
    assert_eq!(calendar["days"][36]["jiedelta"], "小暑后第1天");
    assert_eq!(calendar["days"][37]["jiedelta"], "小暑后第2天");
}

#[path = "support/json_numeric_equal.rs"]
mod json_numeric_equal;

fn final_calendar_fixture() -> &'static Value {
    use sha2::{Digest, Sha256};
    static FIXTURE: OnceLock<Value> = OnceLock::new();
    FIXTURE.get_or_init(|| {
        let bytes = include_bytes!("../test-data/backend-calendar-final-java.json.gz");
        assert_eq!(format!("{:x}", Sha256::digest(bytes)),
            "5fa9c3d12417df8bfd3f9b7a307b954efcadd446377fbad6873a8146d74c2914");
        let mut fixture: Value = serde_json::from_reader(GzDecoder::new(&bytes[..])).unwrap();
        assert_eq!(fixture["meta"]["source"], "java-direct");
        assert_eq!(fixture["meta"]["sourceBuildVerified"], false);
        assert_eq!(fixture["meta"]["complete"], true);
        assert_eq!(fixture["meta"]["planned"], 24);
        assert_eq!(fixture["meta"]["faults"], 0);
        let old_bytes = include_bytes!("../../server-rs/tests/goldens/calendar.json.gz");
        assert_eq!(format!("{:x}", Sha256::digest(old_bytes)),
            "f94dd23e08d5b0196803012f3243f637890a03c5ab24a547ea023b02b1ff39c6");
        let old: Value = serde_json::from_reader(GzDecoder::new(&old_bytes[..])).unwrap();
        let overlay_bytes = include_bytes!("../test-data/backend-bff-v3161-source.json.gz");
        assert_eq!(format!("{:x}", Sha256::digest(overlay_bytes)),
            "a9f8eb4f9a89d2c5331af679d93a5a8297a782835275603abc028e919dcef561");
        let overlay: Value = serde_json::from_reader(GzDecoder::new(&overlay_bytes[..])).unwrap();
        assert_eq!(overlay["referenceCommit"], "3ce47211ae9a433cc4a621d9c0496c980a8a4750");
        let v3161_cases = overlay["kinds"]["calendar"]["cases"].as_array().unwrap();
        let cases = fixture["cases"].as_array_mut().unwrap();
        let originals = old["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 24);
        assert_eq!(originals.len(), 24);
        assert_eq!(v3161_cases.len(), 24);
        for ((case, original), live) in cases.iter_mut().zip(originals).zip(v3161_cases) {
            let id = case["id"].as_str().unwrap().to_owned();
            assert_eq!(case["id"], original["id"]);
            assert_eq!(case["id"], live["id"]);
            json_numeric_equal::assert_same(&case["original"], &original["request"], &id);
            json_numeric_equal::assert_same(&case["original"], &live["request"], &id);
            assert_eq!(case["endpoint"], "/calendar/month");
            assert_eq!(case["httpStatus"], 200);
            assert_eq!(case["decoded"]["ResultCode"], 0);
            json_numeric_equal::assert_same(&case["decoded"]["Result"],
                &original["response"]["result"], &id);
            case["decoded"]["Result"] = live["result"].clone();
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
        let validated = xuanyu_contract::validate(&case["original"]).unwrap();
        let actual = xuanyu_contract::calculate_legacy_at(&validated, (2026, 10, 23)).unwrap();
        json_numeric_equal::assert_same(&case["decoded"]["Result"], &actual,
            case["id"].as_str().unwrap());
    }
}

fn compare(expected: &Value, actual: &Value, path: &str, id: &str) {
    let mut differences = Vec::new();
    collect_differences(expected, actual, path, &mut differences);
    assert!(differences.is_empty(), "{id}:\n{}", differences.join("\n"));
}

fn current_calendar_response(group: &str, id: &str, params: &Value, wire: Option<&str>) -> Value {
    use sha2::{Digest, Sha256};
    static FIXTURE: OnceLock<Value> = OnceLock::new();
    let fixture = FIXTURE.get_or_init(|| {
        let bytes = include_bytes!("../test-data/calendar-year-and-nongli-v316-reference.json.gz");
        assert_eq!(format!("{:x}", Sha256::digest(bytes)),
            "c2f9375a03cf948e897665caad01095fdfd51d1d09264661acad4f07be547b68");
        let fixture: Value = serde_json::from_reader(GzDecoder::new(&bytes[..]))
            .expect("v3.16.1 solar-term year and lunar coercion recordings");
        assert_eq!(fixture["meta"]["referenceRevision"], "3ce47211ae9a433cc4a621d9c0496c980a8a4750");
        fixture
    });
    let (kind, endpoint, count) = match group {
        "java" => ("java-direct", "/jieqi/year", 33),
        "python" => ("python-direct", "/jieqi/year", 7),
        "javaNongli" => ("java-direct", "/nongli/time", 31),
        _ => panic!("unknown calendar recording group {group}"),
    };
    let recordings = fixture["cases"][group].as_object().unwrap();
    assert_eq!(recordings.len(), count);
    let recording = &recordings[id];
    assert_eq!(recording["kind"], kind, "{id}");
    assert_eq!(recording["endpoint"], endpoint, "{id}");
    assert_eq!(recording["httpStatus"], 200, "{id}");
    let request = recording["requestText"].as_str().unwrap();
    assert_eq!(recording["requestSha256"], format!("{:x}", Sha256::digest(request.as_bytes())), "{id}");
    assert_eq!(&serde_json::from_str::<Value>(request).unwrap(), params, "{id}");
    if let Some(wire) = wire {
        assert_eq!(request, wire, "{id}: exact Java coercion input");
    }
    let decoded = recording["decodedText"].as_str().unwrap();
    assert_eq!(recording["decodedSha256"], format!("{:x}", Sha256::digest(decoded.as_bytes())), "{id}");
    serde_json::from_str(decoded).unwrap()
}

fn current_java_year_actual(params: &Value, id: &str) -> Value {
    let endpoint = "jieqi/year";
    let result = reference_techniques::dispatch(endpoint, params).expect("Java solar-term route");
    let (status, response) = reference_techniques::envelope(endpoint, result);
    assert_eq!(status, 200, "{id} candidate HTTP status");
    response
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
        let expected = if method == "python_year" {
            current_calendar_response("python", id, &case["params"], None)
        } else {
            case["expected"].clone()
        };
        compare(&expected, &actual, "", id);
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
fn selected_solar_term_chart_uses_current_pd_revision() {
    let request = json!({"zone":"+08:00","lat":"39n54","lon":"116e28","year":"2024","jieqis":["立春"]});
    let chart = calendar_reference_api::compute("python_year", &request).unwrap();
    assert_eq!(chart["charts"]["立春"]["params"]["pdSyncRev"], "pd_method_sync_v29");
}

#[test]
fn python_nongli_matches_source_year_tables_and_historical_dates() {
    compare_cases("python_nongli", None);
}

#[test]
fn python_birth_matches_source_window_mao_and_planets() {
    compare_cases("python_birth", None);
}

fn compare_complete_python_responses(bytes: &[u8], digest: &str, route: &str, count: usize) {
    use sha2::{Digest, Sha256};

    assert_eq!(format!("{:x}", Sha256::digest(bytes)), digest);
    let recording: Value = serde_json::from_reader(GzDecoder::new(&bytes[..])).unwrap();
    assert_eq!(recording["endpoint"], format!("/{route}"));
    let cases = recording["cases"].as_array().unwrap();
    assert_eq!(cases.len(), count);
    for case in cases {
        let text = case["decodedText"].as_str().unwrap();
        assert_eq!(format!("{:x}", Sha256::digest(text)), case["decodedSha256"]);
        let expected: Value = serde_json::from_str(text).unwrap();
        let result = reference_techniques::dispatch(route, &case["request"]).unwrap();
        let (status, response) = reference_techniques::envelope(route, result);
        assert_eq!(u64::from(status), case["httpStatus"].as_u64().unwrap());
        json_numeric_equal::assert_same(&expected, &response["Result"], &case["request"].to_string());
    }
}

#[test]
fn birth_era_boundary_matches_complete_installed_python_responses() {
    compare_complete_python_responses(
        include_bytes!("../test-data/python-birth-era-boundary.json.gz"),
        "b0ee897c2ed27f44a5c88f08e4e0d6d7576e3e4e1a876bffd62ae1ab18ea6950",
        "jieqi/birth",
        7,
    );
}

#[test]
fn birth_chart_uses_flatlib_observer_height_at_the_horizon() {
    compare_complete_python_responses(
        include_bytes!("../test-data/python-birth-apparent-horizon.json.gz"),
        "78672ed3a611b8040112b8c8e3f258c39ade74c84cc393f008bba8c47c87f202",
        "jieqi/birth",
        1,
    );
}

#[test]
fn upstream_four_columns_extreme_years_match_complete_lunar_years() {
    compare_complete_python_responses(
        include_bytes!("../test-data/python-nongli-winter-boundary.json.gz"),
        "0e0b487845c3d09b71b7805fe4c863ff2bf5c2d0034f87250ed1fb2663e4a687",
        "jieqi/nongli",
        5,
    );
}

// These are separately captured from the installed reference runtime with
// its jar fingerprint. Year requests are repeated through that HTTP controller
// with the current source engine. The original recordings retain their bytes.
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
        if method == "java_year" {
            let response = current_calendar_response("java", id, &case["params"], None);
            compare(&response, &current_java_year_actual(&case["params"], id), "", id);
        } else {
            let actual = calendar_reference_api::compute(method, &case["params"])
                .unwrap_or_else(|error| panic!("{id}: {error}"));
            compare(&case["expected"], &actual, "", id);
        }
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
        let mut differences = Vec::new();
        let wire = case["requestJson"].as_str();
        let (group, endpoint) = match method {
            "java_year" => ("java", "jieqi/year"),
            "java_nongli" => ("javaNongli", "nongli/time"),
            _ => panic!("unknown Java calendar coercion method {method}"),
        };
        let response = current_calendar_response(group, id, &params, wire);
        let dispatched = reference_techniques::dispatch(endpoint, &params).expect("Java calendar coercion route");
        let (status, actual) = reference_techniques::envelope(endpoint, dispatched);
        assert_eq!(status, 200, "{id} candidate HTTP status");
        collect_differences(&response, &actual, "", &mut differences);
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
