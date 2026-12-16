//! Oracle is recorded from the reference implementation and the full public
//! SQLite bundle, not the browser's abridged fallback files.
use xuanyu_core::shared_primitives::json_first_difference;
use xuanyu_core::xuanshi::handle_xuanshi_rpc;
use serde_json::Value;

#[test]
fn celestial_actions_match_complete_reference_database() {
    let fixture: Value =
        serde_json::from_str(include_str!("fixtures/xuanshi-celestial-oracle.json"))
            .expect("valid reference oracle");
    let cases = fixture["cases"].as_array().expect("reference cases");
    let mut differences = Vec::new();
    for case in cases {
        let name = case["name"].as_str().unwrap();
        let action = case["action"].as_str().unwrap();
        match handle_xuanshi_rpc(action, &case["payload"]) {
            Ok(actual) => {
                if let Some(diff) = json_first_difference(&case["expected"], &actual, "$", None) {
                    differences.push(format!("{name}: {diff}"));
                }
            }
            Err(err) => differences.push(format!("{name}: {err}")),
        }
    }
    assert!(
        differences.is_empty(),
        "reference differences:\n{}",
        differences.join("\n")
    );
}
