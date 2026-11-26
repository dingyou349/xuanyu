//! Boundary recordings from the unmodified Python predictive handlers.
//! See scripts/backend-predictive-protocol-*-record-oracle.py for provenance.
use flate2::read::GzDecoder;
use serde_json::Value;
use std::collections::BTreeMap;
use std::sync::OnceLock;

fn python_source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let bytes = include_bytes!("../test-data/backend-predictive-protocol-python-original.json.gz");
        serde_json::from_reader(GzDecoder::new(&bytes[..])).expect("Python source recording")
    })
}

fn python_zodiacal_source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let bytes = include_bytes!("../test-data/backend-predictive-zodiacal-python-original.json.gz");
        serde_json::from_reader(GzDecoder::new(&bytes[..])).expect("Python zodiacal source recording")
    })
}

fn java_source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let bytes = include_bytes!("../test-data/backend-predictive-protocol-java-original.json.gz");
        serde_json::from_reader(GzDecoder::new(&bytes[..])).expect("Java source controller recording")
    })
}

fn java_wire_source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let bytes = include_bytes!("../test-data/backend-predictive-wire-java-original.json.gz");
        serde_json::from_reader(GzDecoder::new(&bytes[..])).expect("Java wire source recording")
    })
}

fn first_difference(expected: &Value, actual: &Value, path: &str, tolerance: f64) -> Option<String> {
    match (expected, actual) {
        (Value::Object(want), Value::Object(got)) => {
            if want.len() != got.len() {
                return Some(format!("{path}: object keys differ"));
            }
            for (key, want) in want {
                let next = format!("{path}.{key}");
                let Some(got) = got.get(key) else { return Some(format!("{next}: missing")); };
                if let Some(diff) = first_difference(want, got, &next, tolerance) { return Some(diff); }
            }
            None
        }
        (Value::Array(want), Value::Array(got)) => {
            if want.len() != got.len() {
                return Some(format!("{path}: {} items expected, got {}", want.len(), got.len()));
            }
            want.iter().zip(got).enumerate().find_map(|(index, (want, got))|
                first_difference(want, got, &format!("{path}[{index}]"), tolerance))
        }
        (Value::Number(want), Value::Number(got)) => {
            let (want, got) = (want.as_f64().unwrap(), got.as_f64().unwrap());
            ((want - got).abs() > tolerance).then(|| format!("{path}: {want} != {got}"))
        }
        _ if expected == actual => None,
        _ => Some(format!("{path}: {expected} != {actual}")),
    }
}

type EventKey = (String, String, String);
type Events = BTreeMap<EventKey, Vec<(f64, String)>>;

// Existing PD source suites compare every event and date after grouping by
// identifiers (the reference does not promise relative order across keys).
fn pd_events(rows: &[Value]) -> Result<Events, String> {
    let mut grouped: Events = BTreeMap::new();
    for row in rows {
        let row = row.as_array().ok_or("PD row is not an array")?;
        if row.len() != 5 { return Err("PD row does not contain five fields".into()); }
        let key = (row[1].as_str().ok_or("bad PD promissor")?.to_owned(),
                   row[2].as_str().ok_or("bad PD significator")?.to_owned(),
                   row[3].as_str().ok_or("bad PD category")?.to_owned());
        grouped.entry(key).or_default().push((
            row[0].as_f64().ok_or("bad PD arc")?,
            row[4].as_str().ok_or("bad PD date")?.to_owned(),
        ));
    }
    for events in grouped.values_mut() { events.sort_by(|a, b| a.0.total_cmp(&b.0)); }
    Ok(grouped)
}

fn pd_difference(expected: &Value, actual: &Value) -> Option<String> {
    let want = expected.get("pd").and_then(Value::as_array)?;
    let got = match actual.get("pd").and_then(Value::as_array) {
        Some(rows) => rows,
        None => return Some("missing PD list".into()),
    };
    if actual.as_object().map(|value| value.len()) != Some(1) {
        return Some("PD result keys differ".into());
    }
    if want.len() != got.len() {
        return Some(format!("PD event count: {} != {}", want.len(), got.len()));
    }
    let want = match pd_events(want) { Ok(rows) => rows, Err(error) => return Some(error) };
    let got = match pd_events(got) { Ok(rows) => rows, Err(error) => return Some(error) };
    if want.len() != got.len() { return Some("PD event keys differ".into()); }
    for (key, want) in want {
        let Some(got) = got.get(&key) else { return Some(format!("missing PD event {key:?}")); };
        if want.len() != got.len() { return Some(format!("PD recurrence count {key:?}")); }
        for ((want_arc, want_date), (got_arc, got_date)) in want.iter().zip(got) {
            if (want_arc - got_arc).abs() >= 1e-7 || want_date != got_date {
                return Some(format!("PD {key:?}: {want_arc} {want_date} != {got_arc} {got_date}"));
            }
        }
    }
    None
}

fn python_calculate(method: &str, params: &Value) -> Result<Value, String> {
    match method {
        "pd" => crate::reference_techniques::dispatch("predict/python/pd", params)
            .ok_or_else(|| "missing raw Python PD endpoint".to_string())?,
        "td" => horosa_western::term_direction_api::calculate(params),
        "zr" => horosa_contract::zodiacal_release_api::calculate(params),
        _ => Err("unknown test method".into()),
    }
}

fn check_recording(
    source: &Value,
    method: &str,
    select: impl Fn(&str) -> bool,
    calculate: impl Fn(&str, &Value) -> Result<Value, String>,
) {
    let mut count = 0;
    let mut failures = Vec::new();
    for case in source["cases"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        if case["method"] != method || !select(name) { continue; }
        count += 1;
        let expected = &case["expected"];
        let actual = calculate(method, &case["request"]);
        if expected.get("err").is_some() || expected.get("javaError").is_some() {
            if let Ok(actual) = actual { failures.push(format!("{name}: source error, got {actual}")); }
        } else {
            match actual {
                Err(error) => failures.push(format!("{name}: unexpected error {error}")),
                Ok(actual) => {
                    let difference = if method == "pd" { pd_difference(expected, &actual) }
                                     else { first_difference(expected, &actual, "result", 1e-8) };
                    if let Some(diff) = difference { failures.push(format!("{name}: {diff}")); }
                }
            }
        }
    }
    assert!(count > 0, "missing independent {method} recording");
    assert!(failures.is_empty(), "source protocol differences:\n{}", failures.join("\n"));
}

fn check_python(method: &str, select: impl Fn(&str) -> bool) {
    check_recording(python_source(), method, select, python_calculate);
}

fn java_calculate(method: &str, params: &Value) -> Result<Value, String> {
    let endpoint = match method {
        "pd" => "predict/java/pd",
        "zr" => "predict/zr",
        _ => return Err("unknown Java test method".into()),
    };
    crate::reference_techniques::dispatch(endpoint, params)
        .ok_or_else(|| format!("missing Java endpoint {endpoint}"))?
}

#[test]
fn python_predictive_pd_ad_boundaries_match_source() {
    check_python("pd", |name| name.contains("-ad-") || name.ends_with("negative-date-ad-one"));
}

#[test]
fn python_predictive_td_ad_boundaries_match_source() {
    check_python("td", |name| name.contains("-ad-") || name.ends_with("negative-date-ad-one"));
}

#[test]
fn python_predictive_zr_ad_boundaries_match_source() {
    check_python("zr", |name| name.contains("-ad-") || name.ends_with("negative-date-ad-one"));
}

#[test]
fn python_predictive_pd_ignores_nested_workbench_options() {
    let cases = python_source()["cases"].as_array().unwrap();
    let by_name = |name: &str| &cases.iter().find(|case| case["name"] == name).unwrap()["expected"];
    let original = by_name("pd-default-years");
    assert_eq!(original, by_name("pd-nested-options-years-ignored"));
    assert_eq!(original, by_name("pd-nested-pd-years-ignored"));
    assert_ne!(original, by_name("pd-top-years-one"), "source cases must distinguish the years limit");
    check_python("pd", |name| !name.contains("-ad-") && !name.ends_with("negative-date-ad-one"));
}

#[test]
fn python_predictive_td_ignores_nested_chart_options() {
    check_python("td", |name| name == "td-nested-chart-options-ignored");
}

#[test]
fn python_predictive_zr_ignores_nested_chart_options() {
    check_python("zr", |name| name == "zr-nested-chart-options-ignored");
}

#[test]
fn java_predictive_pd_matches_current_controller_protocol() {
    check_recording(java_source(), "pd", |_| true, java_calculate);
}

#[test]
fn java_predictive_zr_matches_current_controller_protocol() {
    check_recording(java_source(), "zr", |_| true, java_calculate);
}

#[test]
fn java_predictive_wire_cases_match_current_controller_protocol() {
    for method in ["pd", "zr"] {
        check_recording(java_wire_source(), method, |_| true, java_calculate);
    }
}

#[test]
fn java_predictive_projection_matches_all_recorded_controller_fields() {
    let mut failures = Vec::new();
    let mut count = 0;
    for source in [java_source(), java_wire_source()] {
        for case in source["cases"].as_array().unwrap() {
            count += 1;
            let name = case["name"].as_str().unwrap();
            let projected = &case["javaProjection"];
            let actual = horosa_western::primary_direction_reference_api::java_params(&case["request"]);
            if projected.get("javaError").is_some() {
                if let Ok(value) = actual { failures.push(format!("{name}: source error, got {value}")); }
            } else {
                match actual {
                    Err(error) => failures.push(format!("{name}: unexpected projection error {error}")),
                    Ok(value) => {
                        if let Some(diff) = first_difference(&projected["params"], &value, "params", 0.0) {
                            failures.push(format!("{name}: {diff}"));
                        }
                    }
                }
            }
        }
    }
    assert_eq!(count, 44, "source recording cases changed");
    assert!(failures.is_empty(), "Java projection differences:\n{}", failures.join("\n"));
}

#[test]
fn java_source_projection_distinguishes_null_and_fractional_ad() {
    let cases = java_source()["cases"].as_array().unwrap();
    let projection = |name: &str| &cases.iter().find(|case| case["name"] == name).unwrap()["javaProjection"]["params"];
    assert_eq!(projection("pd-ad-string-float-zero")["ad"], 0);
    assert_eq!(projection("pd-ad-string-float-zero")["date"], "-0044/03/15");
    assert_eq!(projection("pd-ad-string-float-one")["ad"], 1);
    assert_eq!(projection("pd-ad-string-spaced-zero")["ad"], 1);
    assert!(projection("pd-ad-null").get("ad").is_none());
    for name in ["pd-nested-options-years-ignored", "pd-nested-pd-years-ignored"] {
        let projected = projection(name);
        assert!(projected.get("options").is_none());
        assert!(projected.get("pd").is_none());
        assert!(projected.get("pdYears").is_none());
    }
}

fn check_python_zodiacal(method: &str) {
    let cases = python_zodiacal_source()["cases"].as_array().unwrap();
    let expected = |suffix: &str| &cases.iter()
        .find(|case| case["name"] == format!("{method}-zodiacal-{suffix}"))
        .unwrap()["expected"];
    for suffix in ["float-one", "bool-true", "exact-sidereal"] {
        assert_eq!(expected("numeric-one"), expected(suffix), "{method} {suffix}");
    }
    for suffix in ["string-one", "lowercase-sidereal", "unknown", "null"] {
        assert_eq!(expected("default"), expected(suffix), "{method} {suffix}");
    }
    assert_ne!(expected("default"), expected("numeric-one"), "source {method} cases must distinguish zodiacal modes");
    check_recording(python_zodiacal_source(), method, |_| true, python_calculate);
}

#[test]
fn python_predictive_pd_zodiacal_values_match_source() { check_python_zodiacal("pd"); }

#[test]
fn python_predictive_td_zodiacal_values_match_source() { check_python_zodiacal("td"); }

#[test]
fn python_predictive_zr_zodiacal_values_match_source() { check_python_zodiacal("zr"); }
