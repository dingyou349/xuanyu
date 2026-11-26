// Independent reference inputs shared only by HTTP and native boundary tests.
#[path = "../../horosa-contract/tests/support/modern_relative_current_source.rs"]
pub(super) mod modern_relative_current_source;
#[path = "../../horosa-contract/tests/support/germany_current_source.rs"]
pub(super) mod germany_current_source;
use serde_json::Value;

pub struct Case {
    pub endpoint: &'static str,
    pub input: Value,
    pub expected: Value,
    pub tolerance: f64,
}

fn compressed(bytes: &[u8]) -> Value {
    serde_json::from_reader(flate2::read::GzDecoder::new(bytes)).unwrap()
}

fn plain(text: &str) -> Value {
    serde_json::from_str(text).unwrap()
}

fn row<'a>(source: &'a Value, key: &str, name: &str) -> &'a Value {
    source["cases"].as_array().unwrap().iter().find(|case| case[key] == name)
        .unwrap_or_else(|| panic!("missing independent source case {name}"))
}

pub fn cases() -> Vec<Case> {
    let modern_python = compressed(include_bytes!("../../horosa-contract/test-data/backend-modern-relative-scoped-python-original.json.gz"));
    let modern_java = compressed(include_bytes!("../../horosa-contract/test-data/backend-modern-relative-java-original.json.gz"));
    let cetian = compressed(include_bytes!("../../horosa-contract/test-data/backend-cetian-pan-original.json.gz"));
    let dated_java = compressed(include_bytes!("../../horosa-contract/test-data/backend-predictive-java-original.json.gz"));
    let calc = plain(include_str!("../../horosa-western/test-data/backend-calc-python-original.json"));
    let planetarium = plain(include_str!("../../horosa-western/test-data/backend-planetarium-state-java-candidate.json"));
    let germany_python = plain(include_str!("../../horosa-contract/test-data/backend-germany-raw-protocol-original.json"));
    let germany_java = compressed(include_bytes!("../../horosa-contract/test-data/backend-germany-java-protocol-candidate.json.gz"));
    let predictive_python = compressed(include_bytes!("../test-data/backend-predictive-protocol-python-original.json.gz"));
    let predictive_java = compressed(include_bytes!("../test-data/backend-predictive-protocol-java-original.json.gz"));
    let mut cases = Vec::new();
    use modern_relative_current_source::{current_expected, JAVA_BASE, PYTHON_SCOPED};
    for (endpoint, fixture, case) in [
        ("modern/python/relative", PYTHON_SCOPED, row(&modern_python, "name", "comparison-whole-sign")),
        ("modern/relative", JAVA_BASE, row(&modern_java, "id", "numeric-string-chart-settings")),
    ] {
        cases.push(Case { endpoint, input: case["request"].clone(),
            expected: current_expected(fixture, case), tolerance: 1e-8 });
    }
    let mut add = |endpoint, source: &Value, id_key, id, input_key, expected_key, tolerance| {
        let case = row(source, id_key, id);
        let mut expected = case[expected_key].clone();
        if endpoint == "germany/python/midpoint" {
            germany_current_source::apply_v315_changes("rawPython", id, &mut expected);
        }
        cases.push(Case { endpoint, input: case[input_key].clone(),
            expected, tolerance });
    };
    add("calc/python/cotrans", &calc, "name", "negative-float-type", "request", "expected", 1e-8);
    add("planetarium/state", &planetarium, "id", "unlisted-python-options", "params", "expected", 2e-7);
    add("germany/python/midpoint", &germany_python, "name", "nested-zodiac", "request", "expected", 1e-8);
    add("predict/python/pd", &predictive_python, "name", "pd-nested-options-years-ignored", "request", "expected", 1e-7);
    add("predict/java/pd", &predictive_java, "name", "pd-ad-string-float-zero", "request", "expected", 1e-7);
    add("predict/python/zr", &predictive_python, "name", "zr-ad-bool-false", "request", "expected", 1e-8);
    add("predict/zr", &predictive_java, "name", "zr-ad-string-float-zero", "request", "expected", 1e-8);
    let case = row(&cetian, "name", "requested-classic");
    cases.push(Case { endpoint: "cetian/pan", input: case["request"].clone(),
        expected: case["response"]["Result"].clone(), tolerance: 1e-7 });
    for (endpoint, name) in [("predict/profection", "profection-java-coercions"),
        ("predict/solararc", "solararc-coercion-defaults")] {
        let case = row(&dated_java, "id", name);
        assert_eq!(case["ok"], true);
        cases.push(Case { endpoint, input: serde_json::from_str(case["requestJson"].as_str().unwrap()).unwrap(),
            expected: case["response"]["Result"].clone(), tolerance: 1e-8 });
    }
    let case = row(&germany_java, "id", "zodiac-decimal-text");
    let mut expected = case["expected"].clone();
    germany_current_source::apply_v315_changes("java", "zodiac-decimal-text", &mut expected);
    cases.push(Case { endpoint: "germany/midpoint", input: serde_json::from_str(case["requestJson"].as_str().unwrap()).unwrap(),
        expected, tolerance: 1e-8 });
    // A source parameter error is a raw Python response, not fabricated success.
    let case = calc["cases"].as_array().unwrap().iter().find(|case| case["kind"] == "azimuth" && case["expected"].get("err").is_some()).unwrap();
    cases.push(Case { endpoint: "calc/python/azimuth", input: case["request"].clone(), expected: case["expected"].clone(), tolerance: 1e-8 });
    let python_planet = plain(include_str!("../../horosa-western/test-data/backend-planetarium-state-original-oracle.json"));
    let case = &python_planet["cases"][0];
    cases.push(Case { endpoint: "planetarium/python/state", input: case["params"].clone(), expected: case["expected"].clone(), tolerance: 2e-7 });
    cases
}

pub fn first_difference(expected: &Value, actual: &Value, path: &str, tolerance: f64) -> Option<String> {
    if path.ends_with(".meta.timingMs.total") { return None; }
    if matches!(path, "reference/python/predict/dice" | "reference/java/predict/dice") {
        let mut want = expected.clone();
        let mut got = actual.clone();
        normalize_dice_source_sets(&mut want);
        normalize_dice_source_sets(&mut got);
        return first_difference(&want, &got, &format!("{path}.source-sets"), tolerance);
    }
    if matches!(path, "predict/java/pd" | "predict/python/pd") {
        let mut want = expected.clone();
        let mut got = actual.clone();
        for result in [&mut want, &mut got] {
            let Some(rows) = result["pd"].as_array_mut() else { return Some(format!("{path}: missing pd list")); };
            if rows.iter().any(|row| row.as_array().is_none_or(|row| row.len()!=5)) { return Some(format!("{path}: invalid pd row")); }
            rows.sort_by(|a,b| {
                for index in [1,2,3] {
                    let order = a[index].as_str().cmp(&b[index].as_str());
                    if !order.is_eq() { return order; }
                }
                a[0].as_f64().unwrap().total_cmp(&b[0].as_f64().unwrap())
            });
        }
        return first_difference(&want,&got,&format!("{path}.grouped"),tolerance);
    }
    match (expected, actual) {
        (Value::Object(want), Value::Object(got)) => {
            if want.len() != got.len() { return Some(format!("{path}: object keys differ")); }
            want.iter().find_map(|(key, value)| match got.get(key) {
                Some(other) => first_difference(value, other, &format!("{path}.{key}"), tolerance),
                None => Some(format!("{path}.{key}: missing")),
            })
        }
        (Value::Array(want), Value::Array(got)) => {
            if want.len() != got.len() { return Some(format!("{path}: expected {} rows, got {}", want.len(), got.len())); }
            want.iter().zip(got).enumerate().find_map(|(index, (a,b))| first_difference(a,b,&format!("{path}[{index}]"),tolerance))
        }
        (Value::Number(a), Value::Number(b)) => ((a.as_f64().unwrap()-b.as_f64().unwrap()).abs() > tolerance)
            .then(|| format!("{path}: {a} differs from {b}")),
        _ if expected == actual => None,
        _ => Some(format!("{path}: values differ")),
    }
}

/// Source getDiceChart passes a Python set as objlists. Independent source
/// processes prove that only these two output collections change order:
/// see docs/verification/2026-11-18-dice-source-set-order.md.
/// Keep duplicates, row contents, nested lists, and every other array intact.
pub fn normalize_dice_source_sets(tree: &mut Value) {
    let value = if tree.get("Result").is_some() { &mut tree["Result"] } else { tree };
    let Some(chart) = value.pointer_mut("/diceChart/chart") else { return; };
    if let Some(houses) = chart["houses"].as_array_mut() {
        for house in houses {
            if let Some(planets) = house["planets"].as_array_mut() {
                planets.sort_by_key(Value::to_string);
            }
        }
    }
    if let Some(stars) = chart["stars"].as_array_mut() {
        stars.sort_by(|a, b| a["id"].as_str().cmp(&b["id"].as_str())
            .then_with(|| a.to_string().cmp(&b.to_string())));
    }
}
