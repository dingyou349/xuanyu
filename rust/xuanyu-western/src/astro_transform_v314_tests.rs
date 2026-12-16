use serde_json::Value;
use std::sync::OnceLock;

static CASES: OnceLock<Value> = OnceLock::new();
fn cases() -> &'static [Value] {
    CASES.get_or_init(|| {
        serde_json::from_str(include_str!("../test-data/transform-v314.json")).unwrap()
    })["cases"]
        .as_array()
        .unwrap()
}

pub(super) fn assert_reference(path: &str, actual: &Value, expected: &Value) {
    match expected {
        Value::Number(number) => {
            let got = actual
                .as_f64()
                .unwrap_or_else(|| panic!("{path}: missing number"));
            let want = number.as_f64().unwrap();
            assert!((got - want).abs() < 1e-6, "{path}: {got} != {want}");
        }
        Value::Object(fields) => {
            assert!(actual.is_object(), "{path}: missing object");
            for (key, value) in fields {
                assert_reference(&format!("{path}.{key}"), &actual[key], value);
            }
        }
        Value::Array(rows) => {
            let got = actual
                .as_array()
                .unwrap_or_else(|| panic!("{path}: missing rows"));
            assert_eq!(got.len(), rows.len(), "{path}: row count");
            // Serializers sort physical points by longitude. Compare their
            // identities separately so simultaneous points don't conceal a
            // data difference or force a platform-dependent tie order.
            let unique_ids = rows
                .iter()
                .filter_map(|row| row["id"].as_str())
                .collect::<std::collections::BTreeSet<_>>();
            if !rows.is_empty() && unique_ids.len() == rows.len() {
                for row in rows {
                    let id = row["id"].as_str().unwrap();
                    let current = got
                        .iter()
                        .find(|value| value["id"] == id)
                        .unwrap_or_else(|| panic!("{path}: missing {id}"));
                    assert_reference(&format!("{path}[{id}]"), current, row);
                }
            } else {
                for (index, (a, b)) in got.iter().zip(rows).enumerate() {
                    assert_reference(&format!("{path}[{index}]"), a, b);
                }
            }
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}

#[test]
fn all_transform_kinds_match_v314_reference() {
    let mut failures = Vec::new();
    for case in cases() {
        let name = case["name"].as_str().unwrap();
        let outcome = std::panic::catch_unwind(|| {
            let actual = super::transformchart(&case["params"])
                .unwrap_or_else(|error| panic!("{name}: {error}"));
            assert_reference(name, &actual, &case["result"]);
        });
        if outcome.is_err() {
            failures.push(name);
        }
    }
    assert!(
        failures.is_empty(),
        "Reference mismatches: {}",
        failures.join(", ")
    );
}

#[test]
fn transform_boundary_and_option_cases_match_v314_reference() {
    for case in cases().iter().filter(|case| {
        !["north-", "south-", "sidereal-"]
            .iter()
            .any(|prefix| case["name"].as_str().unwrap().starts_with(prefix))
    }) {
        let name = case["name"].as_str().unwrap();
        let actual = super::transformchart(&case["params"]).unwrap();
        assert_reference(name, &actual, &case["result"]);
    }
}

#[test]
fn transform_moment_failure_does_not_return_a_placeholder_chart() {
    let case = cases().iter().find(|c| c["name"] == "polar-epoch").unwrap();
    let actual = super::transformchart(&case["params"]).unwrap();
    assert_eq!(actual["momentFailed"], true);
    assert!(actual.get("chart").is_none());
    assert!(actual.get("positions").is_none());
    assert!(actual.get("moment").is_none());
    assert_reference("polar-epoch", &actual, &case["result"]);
}

#[test]
fn transform_position_rows_follow_reference_order() {
    for name in [
        "north-inverted",
        "south-nodeHouses",
        "sidereal-planetCentered",
    ] {
        let case = cases().iter().find(|c| c["name"] == name).unwrap();
        let actual = super::transformchart(&case["params"]).unwrap();
        let ids = |v: &Value| {
            v["positions"]
                .as_array()
                .unwrap()
                .iter()
                .map(|row| row["id"].as_str().unwrap().to_owned())
                .collect::<Vec<_>>()
        };
        assert_eq!(ids(&actual), ids(&case["result"]), "{name}: table order");
    }
}
