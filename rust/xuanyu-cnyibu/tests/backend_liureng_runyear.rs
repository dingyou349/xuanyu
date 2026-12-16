//! Full synthetic reference Java `/liureng/runyear` responses.
use xuanyu_cnyibu::liureng_runyear;
use serde_json::Value;

#[test]
fn runyear_matches_original_java_service() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../test-data/backend-liureng-runyear-original.json"
    ))
    .expect("valid reference oracle");
    let cases = fixture["cases"].as_array().expect("reference cases");
    assert!(cases.len() >= 47, "missing source cases");
    let mut failures = Vec::new();
    for case in cases {
        let id = case["id"].as_str().unwrap();
        match (
            case.get("error"),
            liureng_runyear::compute(&case["request"]),
        ) {
            (Some(expected), Err(actual)) => {
                let message = expected["message"].as_str().unwrap();
                if actual != message {
                    failures.push(format!("{id}: expected error {message}, got {actual}"));
                }
            }
            (Some(expected), Ok(actual)) => failures.push(format!(
                "{id}: expected error {}, got success {actual}",
                expected["message"]
            )),
            (None, Ok(actual)) if actual != case["expected"] => {
                failures.push(format!("{id}: expected {}, got {actual}", case["expected"]))
            }
            (None, Ok(_)) => {}
            (None, Err(error)) => failures.push(format!("{id}: unexpected error {error}")),
        }
    }
    assert!(
        failures.is_empty(),
        "source differences:\n{}",
        failures.join("\n")
    );
}
