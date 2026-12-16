//! Full Python service responses across current India physical-coordinate paths.
//! The fixture is recorded independently by record-india-physical-current-source.py.
use flate2::read::GzDecoder;
use serde_json::Value;
use std::io::Read;

fn differences(expected: &Value, actual: &Value, path: &str, out: &mut Vec<String>) {
    if out.len() >= 12 {
        return;
    }
    match (expected, actual) {
        (Value::Object(expected), Value::Object(actual)) => {
            for (key, value) in expected {
                match actual.get(key) {
                    Some(found) => differences(value, found, &format!("{path}/{key}"), out),
                    None => out.push(format!("{path}/{key}: missing")),
                }
            }
            for key in actual.keys().filter(|key| !expected.contains_key(*key)) {
                out.push(format!("{path}/{key}: unexpected"));
            }
        }
        (Value::Array(expected), Value::Array(actual)) => {
            if expected.len() != actual.len() {
                out.push(format!("{path}: length {} != {}", actual.len(), expected.len()));
            }
            for (index, (want, got)) in expected.iter().zip(actual).enumerate() {
                differences(want, got, &format!("{path}/{index}"), out);
            }
        }
        (Value::Number(want), Value::Number(got)) => {
            if want.as_f64() != got.as_f64() {
                out.push(format!("{path}: {got} != {want}"));
            }
        }
        _ if expected == actual => {}
        _ => out.push(format!("{path}: {actual} != {expected}")),
    }
}

#[test]
fn current_python_service_complete_responses_cover_physical_frames() {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    let ephe = root.join("../../web/src-tauri/resources/ephe");
    xuanyu_ephe::set_data_path(std::fs::canonicalize(ephe).unwrap()).unwrap();
    let file = std::fs::File::open(root.join("test-data/india-physical-current-source.json.gz"))
        .expect("record the independent current source fixture first");
    let mut raw = String::new();
    GzDecoder::new(file).read_to_string(&mut raw).unwrap();
    let fixture: Value = serde_json::from_str(&raw).unwrap();
    assert_eq!(fixture["schemaVersion"], 1);
    assert_eq!(fixture["git"]["head"], "3ce47211ae9a433cc4a621d9c0496c980a8a4750");
    assert_eq!(fixture["swissephVersion"], "2.10.03");
    assert_eq!(fixture["clockBasis"],
        "2026-10-23T00:00:00 service datetime and dashas.now_at_zone");
    let cases = fixture["cases"].as_array().unwrap();
    let ids: Vec<&str> = cases.iter().map(|case| case["id"].as_str().unwrap()).collect();
    assert_eq!(ids, ["whole-lahiri-d1", "equal-lahiri-d1", "placidus-lahiri-d1",
        "whole-lahiri-d9", "equal-lahiri-d9", "whole-raman-d1", "whole-krishnamurti-d1",
        "whole-true-node", "near-sunrise-before", "near-sunrise-after",
        "near-sunset-before", "near-sunset-after"]);

    let mut failures = Vec::new();
    for case in cases {
        let id = case["id"].as_str().unwrap();
        match xuanyu_india::india_engine::compute_india_chart_with_now(
            &case["request"], "2026-10-23 00:00:00",
        ) {
            Ok(actual) => {
                let mut diffs = Vec::new();
                differences(&case["response"], &actual, "", &mut diffs);
                if !diffs.is_empty() {
                    failures.push(format!("{id}: {}", diffs.join("; ")));
                }
            }
            Err(error) => failures.push(format!("{id}: native error {error}")),
        }
    }
    assert!(failures.is_empty(), "{} of {} source cases differ:\n{}",
        failures.len(), cases.len(), failures.join("\n"));
}
