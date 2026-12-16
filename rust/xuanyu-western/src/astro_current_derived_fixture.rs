//! Current Python handler recordings for the original derived test inputs.
//!
//! This module is compiled only inside existing test modules. The compact
//! fixture was projected from full source responses, and the historical
//! fixtures remain unchanged. Each lookup checks the original method, case
//! identity, native request, and source request before using its expectation.
use flate2::read::GzDecoder;
use serde_json::Value;
use std::sync::OnceLock;

fn data() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| {
        let bytes = include_bytes!("../test-data/backend-derived-current-source.json.gz");
        let value: Value = serde_json::from_reader(GzDecoder::new(&bytes[..]))
            .expect("current derived reference fixture");
        assert_eq!(value["schemaVersion"], 1);
        assert_eq!(value["referenceHead"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
        value
    })
}

pub(super) fn lookup(
    group: &str,
    index: usize,
    id: &str,
    method: &str,
    request: &Value,
    source_request: &Value,
) -> &'static Value {
    let rows = data()["groups"][group].as_array().unwrap_or_else(|| panic!("missing source group {group}"));
    let row = rows.iter().find(|row| row["index"].as_u64() == Some(index as u64))
        .unwrap_or_else(|| panic!("missing source case {group}/{index}"));
    assert_eq!(row["id"], id, "{group}/{index} id");
    assert_eq!(row["method"], method, "{group}/{index} method");
    assert_eq!(&row["request"], request, "{group}/{index} original native request");
    assert_eq!(&row["sourceRequest"], source_request, "{group}/{index} original source request");
    row
}

/// Replace only in-memory expected fields, keeping every original case and
/// selected assertion. A missing field is removed so that presence assertions
/// continue to reflect the source rather than stale historical data.
pub(super) fn expectations(group: &str, fixture: &mut Value, fields: &[&str]) {
    let cases = fixture["cases"].as_array_mut().expect("historical source cases");
    let rows = data()["groups"][group].as_array().unwrap_or_else(|| panic!("missing source group {group}"));
    assert_eq!(cases.len(), rows.len(), "{group} case count");
    for (index, case) in cases.iter_mut().enumerate() {
        let id = case["id"].as_str().unwrap_or_else(|| panic!("{group}/{index} id"));
        let method = case.get("method").or_else(|| case.get("kind"))
            .and_then(Value::as_str).unwrap_or_else(|| panic!("{group}/{index} method"));
        let request = case.get("request").or_else(|| case.get("params"))
            .unwrap_or_else(|| panic!("{group}/{index} request"));
        let source_request = case.get("sourceRequest").unwrap_or(request);
        let row = lookup(group, index, id, method, request, source_request);
        let case = case.as_object_mut().expect("historical case object");
        for field in fields {
            if let Some(value) = row.get(*field) {
                case.insert((*field).to_owned(), value.clone());
            } else {
                case.remove(*field);
            }
        }
    }
}
