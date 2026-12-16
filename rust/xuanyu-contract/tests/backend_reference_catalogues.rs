#[path = "../src/reference_catalogues.rs"]
mod reference_catalogues;

use flate2::read::GzDecoder;
// The same module is compiled inside xuanyu-contract in production; this alias
// makes its sibling imports available when testing it directly before routing.
use xuanyu_contract::{kinds, reference_techniques};
use serde_json::Value;
use std::io::Read;

fn oracle() -> Value {
    let mut source = String::new();
    GzDecoder::new(
        &include_bytes!("../test-data/backend-reference-catalogues-original.json.gz")[..],
    )
    .read_to_string(&mut source)
    .unwrap();
    serde_json::from_str(&source).unwrap()
}

fn compare_endpoint(endpoint: &str) {
    let oracle = oracle();
    let cases = oracle["cases"].as_array().unwrap();
    let selected: Vec<&Value> = cases
        .iter()
        .filter(|case| case["endpoint"] == endpoint)
        .collect();
    assert!(
        !selected.is_empty(),
        "missing independent fixtures for {endpoint}"
    );
    for case in selected {
        let id = case["id"].as_str().unwrap();
        // Parse the reference's decoded wire response in Rust: JavaScript
        // object reserialization would reorder integer-looking Gua keys.
        let response: Value = serde_json::from_str(case["responseJson"].as_str().unwrap())
            .unwrap_or_else(|err| panic!("{id}: invalid recorded response: {err}"));
        assert_eq!(response["ResultCode"], case["code"], "{id}: recorded code");
        let result = reference_catalogues::dispatch(endpoint, &case["request"])
            .unwrap_or_else(|| panic!("{id}: route not recognized"));
        if case["code"] != 0 {
            assert_eq!(
                result.unwrap_err(),
                response["Result"].as_str().unwrap(),
                "{id}: reference error"
            );
            continue;
        }
        let actual =
            serde_json::to_string(&result.unwrap_or_else(|err| panic!("{id}: {err}"))).unwrap();
        let expected = serde_json::to_string(&response["Result"]).unwrap();
        if actual != expected {
            let offset = actual
                .chars()
                .zip(expected.chars())
                .position(|(a, b)| a != b)
                .unwrap_or_else(|| actual.chars().count().min(expected.chars().count()));
            let snippet = |text: &str| {
                text.chars()
                    .skip(offset.saturating_sub(25))
                    .take(80)
                    .collect::<String>()
            };
            panic!("{id}: differing field, content, or order at character {offset}; expected {:?}, got {:?}", snippet(&expected), snippet(&actual));
        }
    }
}

#[test]
fn common_pithy_returns_the_complete_reference_library() {
    compare_endpoint("common/pithy");
}
#[test]
fn common_naying_returns_all_names_and_cycle_order() {
    compare_endpoint("common/naying");
}
#[test]
fn gua_desc_resolves_all_reference_names_and_errors() {
    compare_endpoint("gua/desc");
}
#[test]
fn gua_meiyi_resolves_all_reference_names_and_errors() {
    compare_endpoint("gua/meiyi");
}
#[test]
fn wangji_classic_returns_each_full_book_and_fallback() {
    compare_endpoint("wangji/classic");
}
#[test]
fn wangji_xinyi_matches_reference_methods_defaults_and_errors() {
    compare_endpoint("wangji/xinyi");
}
#[test]
fn geomancy_catalog_applies_profile_and_system_overrides() {
    compare_endpoint("geomancy/catalog");
}
#[test]
fn unknown_route_is_not_claimed() {
    assert!(reference_catalogues::dispatch("other", &Value::Null).is_none());
}
