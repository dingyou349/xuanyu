//! Test-only view of the recorded Java JDN HTTP exchange.
//!
//! The JSONL contains the original requests, status codes and decoded complete
//! responses. The recorder identified the running endpoint but did not verify
//! that its process artifact was built from the adjacent source checkout.
use serde_json::{json, Value};
use std::collections::BTreeMap;

pub struct Case {
    pub id: String,
    pub endpoint: String,
    pub body: Value,
    pub body_text: String,
    pub status: u16,
    pub response: Value,
}

#[derive(Default)]
struct Events {
    request: Option<Value>,
    status: Option<u16>,
    response: Option<Value>,
}

pub fn cases() -> Vec<Case> {
    let source = include_str!("../../horosa-contract/test-data/reference-final-jdn-pc-analysis-astrology.jsonl");
    let mut events = BTreeMap::<String, Events>::new();
    let mut complete = false;
    for line in source.lines() {
        let event: Value = serde_json::from_str(line).expect("parse reference final JSONL");
        if event["event"] == "completion" {
            assert_eq!(event["complete"], true, "reference recording did not complete");
            assert_eq!(event["planned"], 25);
            assert_eq!(event["started"], 25);
            assert_eq!(event["responded"], 25);
            assert_eq!(event["decoded"], 25);
            assert_eq!(event["errors"], 0);
            assert!(!complete, "duplicate completion event");
            complete = true;
        }
        if event["suite"] != "jdn" {
            continue;
        }
        let id = event["id"].as_str().expect("JDN case id").to_owned();
        let entry = events.entry(id.clone()).or_default();
        match event["event"].as_str().expect("event type") {
            "request-start" => {
                assert!(entry.request.replace(event["request"].clone()).is_none(), "{id}: duplicate request");
            }
            "response" => {
                let status = event["httpStatus"].as_u64().expect("HTTP status") as u16;
                assert!(entry.status.replace(status).is_none(), "{id}: duplicate status");
            }
            "decoded" => {
                assert!(event["decodeError"].is_null(), "{id}: response decode failed");
                assert!(entry.response.replace(event["decodedJson"].clone()).is_none(), "{id}: duplicate response");
            }
            other => panic!("{id}: unexpected event {other}"),
        }
    }
    assert!(complete, "reference recording has no completion event");
    let ids = ["D1", "D2", "D3", "D4", "D5", "D6", "N1", "N2", "N3", "N4", "N5", "N6", "N7"];
    assert_eq!(events.len(), ids.len(), "unexpected number of JDN cases");
    ids.into_iter().map(|id| {
        let event = events.remove(id).unwrap_or_else(|| panic!("missing JDN case {id}"));
        let request = event.request.expect("recorded request");
        assert_eq!(request["method"], "POST", "{id}: method");
        let body = request["body"].clone();
        let body_text = request["bodyText"].as_str().expect("request body text").to_owned();
        assert_eq!(serde_json::from_str::<Value>(&body_text).unwrap(), body, "{id}: request body");
        Case {
            id: id.to_owned(),
            endpoint: request["endpoint"].as_str().expect("endpoint").to_owned(),
            body,
            body_text,
            status: event.status.expect("recorded HTTP status"),
            response: event.response.expect("decoded response"),
        }
    }).collect()
}

/// Compare complete structures with no value tolerance. A JSON integer and a
/// JSON decimal can encode the same source number (for example 2451545.0).
pub fn first_difference(expected: &Value, actual: &Value, path: &str) -> Option<String> {
    match (expected, actual) {
        (Value::Object(want), Value::Object(got)) => {
            if want.len() != got.len() {
                return Some(format!("{path}: object keys differ: expected {want:?}, got {got:?}"));
            }
            want.iter().find_map(|(key, value)| match got.get(key) {
                Some(other) => first_difference(value, other, &format!("{path}.{key}")),
                None => Some(format!("{path}.{key}: missing")),
            })
        }
        (Value::Array(want), Value::Array(got)) => {
            if want.len() != got.len() {
                return Some(format!("{path}: expected {} elements, got {}", want.len(), got.len()));
            }
            want.iter().zip(got).enumerate().find_map(|(index, (a, b))| {
                first_difference(a, b, &format!("{path}[{index}]"))
            })
        }
        (Value::Number(a), Value::Number(b)) if a.as_f64() == b.as_f64() => None,
        _ if expected == actual => None,
        _ => Some(format!("{path}: expected {expected}, got {actual}")),
    }
}

/// Invalid PC operation parameters from the explicit operations.v1.json schema;
/// these are contract tests, not additional recorded Java direct requests.
pub fn invalid_pc_params() -> Vec<(&'static str, Value)> {
    vec![
        ("extra-field", json!({"jdn":2451545,"zone":"+00:00","unexpected":true})),
        ("numeric-zone", json!({"jdn":2451545,"zone":8})),
        ("unsigned-zone", json!({"jdn":2451545,"zone":"08:00"})),
        ("zone-seconds", json!({"jdn":2451545,"zone":"+08:00:30"})),
        ("zone-minute-overflow", json!({"jdn":2451545,"zone":"+08:60"})),
    ]
}
