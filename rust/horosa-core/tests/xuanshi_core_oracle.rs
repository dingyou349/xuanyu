//! Complete reference Python responses for the overview, event search and daily pick.
use horosa_core::xuanshi::handle_xuanshi_rpc;
use serde_json::Value;

fn first_difference(expected: &Value, actual: &Value, path: &str) -> Option<String> {
    match (expected, actual) {
        (Value::Object(expected), Value::Object(actual)) => {
            for key in expected.keys().chain(actual.keys()) {
                if !expected.contains_key(key) || !actual.contains_key(key) {
                    return Some(format!("{path}/{key}: key missing on one side"));
                }
                if let Some(diff) =
                    first_difference(&expected[key], &actual[key], &format!("{path}/{key}"))
                {
                    return Some(diff);
                }
            }
            None
        }
        (Value::Array(expected), Value::Array(actual)) => {
            if expected.len() != actual.len() {
                return Some(format!(
                    "{path}: expected {} items, got {}",
                    expected.len(),
                    actual.len()
                ));
            }
            expected
                .iter()
                .zip(actual)
                .enumerate()
                .find_map(|(index, (a, b))| first_difference(a, b, &format!("{path}/{index}")))
        }
        _ if expected == actual => None,
        _ => {
            let brief = |v: &Value| v.to_string().chars().take(200).collect::<String>();
            Some(format!(
                "{path}: expected {}, got {}",
                brief(expected),
                brief(actual)
            ))
        }
    }
}

#[test]
fn summary_search_and_daily_match_full_reference_responses() {
    let fixture: Value = serde_json::from_str(include_str!("data/xuanshi-core-oracle.json"))
        .expect("valid independent reference oracle");
    let cases = fixture["cases"].as_array().expect("reference cases");
    assert_eq!(
        cases.len(),
        fixture["meta"]["case_count"].as_u64().unwrap() as usize
    );
    let mut failures = Vec::new();
    for case in cases {
        let name = case["name"].as_str().unwrap();
        let action = case["action"].as_str().unwrap();
        match handle_xuanshi_rpc(action, &case["request"]) {
            Ok(actual) => {
                if let Some(diff) = first_difference(&case["expected"], &actual, "$") {
                    failures.push(format!("{name}: {diff}"));
                }
            }
            Err(error) => failures.push(format!("{name}: {error}")),
        }
    }
    assert!(
        failures.is_empty(),
        "reference differences:\n{}",
        failures.join("\n")
    );
}

#[test]
fn configured_missing_data_directory_is_an_error() {
    const CHILD: &str = "HOROSA_XUANSHI_MISSING_DIRECTORY_TEST";
    if std::env::var_os(CHILD).is_some() {
        let error = handle_xuanshi_rpc("summary", &serde_json::json!({})).unwrap_err();
        assert!(error.contains("玄学史数据库未找到"), "{error}");
        return;
    }

    // Use a subprocess so other integration tests never observe an env change.
    let unique = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let missing = std::env::temp_dir().join(format!(
        "horosa-no-xuanshi-data-{}-{unique}",
        std::process::id()
    ));
    assert!(!missing.exists());
    let output = std::process::Command::new(std::env::current_exe().unwrap())
        .args(["--exact", "configured_missing_data_directory_is_an_error"])
        .env(CHILD, "1")
        .env("HOROSA_XUANSHI_DATA_DIR", &missing)
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "child failed: {}\n{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
    assert!(!missing.exists(), "a missing read-only data directory was created");
}
