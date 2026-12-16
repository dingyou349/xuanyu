//! Versioned captures of the changed axis and legacy equatorial geometry.
use serde_json::Value;
use std::sync::OnceLock;

static REFERENCE: OnceLock<Value> = OnceLock::new();

pub(super) fn apply_current_aspect_order(case: &mut Value) {
    let params = super::normalized_options(&case["params"]).unwrap();
    let direction_type = params["pdtype"].as_i64().unwrap_or(0);
    let implicit_legacy_mundo = direction_type == 1 && params["pdProjection"].as_str().is_none_or(str::is_empty)
        && ["in_zodiaco_lon", "in_zodiaco_abs", "horosa_legacy"]
            .contains(&params["pdMethod"].as_str().unwrap_or(""));
    if ["bounds", "release"].contains(&params["pdFramework"].as_str().unwrap_or(""))
        || [2, 3].contains(&direction_type) || params["_pdLegacyBoth"] == true
        || implicit_legacy_mundo || (direction_type == 0 && params["pdProjection"] == "horosa_legacy")
    {
        return;
    }
    let rows = case["rows"].as_array_mut().unwrap();
    let arc = |row: &Value| row[0].as_f64().unwrap();
    // v3.14 captures preserve strict magnitude order. Adjust only near-tie
    // cohorts to the upstream v3.15 stable order, retaining every row value.
    assert!(rows.is_sorted_by(|a, b| arc(a).abs() <= arc(b).abs()));
    for magnitudes in rows.chunk_by_mut(|a, b| (arc(a).abs() - arc(b).abs()).abs() <= 1e-9) {
        magnitudes.sort_by(|a, b| arc(a).total_cmp(&arc(b)));
        for signed in magnitudes.chunk_by_mut(|a, b| (arc(a) - arc(b)).abs() <= 1e-9) {
            signed.sort_by(|a, b| a[1].as_str().cmp(&b[1].as_str()).then(a[2].as_str().cmp(&b[2].as_str())));
        }
    }
    // The 3D response inserts the first appearance of each point and circle
    // as it walks its event table. Preserve the ordered roster assertions.
    let keys: Vec<_> = rows.iter().map(|row| (
        row[1].as_str().unwrap().to_owned(), row[2].as_str().unwrap().to_owned(),
    )).collect();
    for field in ["points", "circles"] {
        let Some(values) = case.get_mut(field).and_then(Value::as_object_mut) else { continue; };
        let mut projected = serde_json::Map::new();
        for (promissor, significator) in &keys {
            if field == "points" {
                if let Some(value) = values.shift_remove(promissor) {
                    projected.insert(promissor.clone(), value);
                }
            }
            if let Some(value) = values.shift_remove(significator) {
                projected.insert(significator.clone(), value);
            }
        }
        assert!(values.is_empty(), "{field} fixture row is not referenced by an event");
        *values = projected;
    }
}

fn reference() -> &'static Value {
    REFERENCE.get_or_init(|| {
        let mut geometry: Value = serde_json::from_str(include_str!(
            "../test-data/primary-geometry-v314.json"
        )).unwrap();
        let projections: Value = serde_json::from_str(include_str!(
            "../test-data/primary-projections-v314.json"
        )).unwrap();
        assert_eq!(geometry["sourceSha256"], projections["sourceSha256"],
                   "reference captures must use the same source revision");
        geometry["suites"].as_object_mut().unwrap().extend(
            projections["suites"].as_object().unwrap().clone());
        let remaining: Value = serde_json::from_str(include_str!(
            "../test-data/primary-remaining-v314.json"
        )).unwrap();
        assert_eq!(geometry["sourceSha256"], remaining["sourceSha256"],
                   "remaining captures must use the same source revision");
        geometry["suites"].as_object_mut().unwrap().extend(
            remaining["suites"].as_object().unwrap().clone());
        for suite in geometry["suites"].as_object_mut().unwrap().values_mut() {
            for case in suite.as_array_mut().unwrap() {
                apply_current_aspect_order(case);
            }
        }
        geometry
    })
}

/// Upgrade every exact old request while retaining the old version's fixture.
/// Missing cases are failures; a version upgrade must not silently fall back.
pub(crate) fn upgraded_fixture(suite: &str, source: &str) -> Value {
    let mut fixture: Value = serde_json::from_str(source).unwrap();
    let cases = if fixture.is_array() { fixture.as_array_mut().unwrap() }
        else { fixture["cases"].as_array_mut().unwrap() };
    for original in cases {
        let captured = current_case(suite, original["name"].as_str().unwrap());
        assert_eq!(captured["params"], original["params"], "{suite} capture input changed");
        *original = captured.clone();
    }
    fixture
}

pub(crate) fn current_case(suite: &str, name: &str) -> &'static Value {
    current_cases(suite).iter().find(|case| case["name"] == name)
        .unwrap_or_else(|| panic!("missing v3.14 case {suite}: {name}"))
}

pub(crate) fn current_cases(suite: &str) -> &'static [Value] {
    reference()["suites"][suite].as_array()
        .unwrap_or_else(|| panic!("missing v3.14 suite {suite}"))
}

pub(crate) fn assert_current_rows(suite: &str, name: &str, params: &Value, rows: &[Value]) {
    let captured = current_case(suite, name);
    assert_eq!(params, &captured["params"], "{suite} {name} source input");
    super::mundane_alcabitius_v313_tests::assert_rows(name, rows, captured["rows"].as_array().unwrap());
}

pub(super) fn upgraded_case<'a>(suite: &str, original: &'a Value) -> &'a Value {
    let captured = current_case(suite, original["name"].as_str().unwrap());
    assert_eq!(captured["params"], original["params"], "{suite} capture input changed");
    captured
}

pub(crate) fn assert_sky(suite: &str, name: &str) {
    let case = reference()["suites"][suite].as_array().unwrap().iter()
        .find(|case| case["name"] == name).unwrap();
    super::new_circles_mundane_v313_tests::assert_sky_data(name, case);
}

pub(crate) fn assert_all_skies(suite: &str) {
    for case in reference()["suites"][suite].as_array().unwrap() {
        super::new_circles_mundane_v313_tests::assert_sky_data(
            case["name"].as_str().unwrap(), case);
    }
}

#[test]
fn mundane_axis_geometry_matches_v314_reference() {
    let cases = reference()["suites"]["primary-mundane-baseline"].as_array().unwrap();
    for name in ["horosa_legacy-extras", "horosa_legacy-sydney"] {
        let case = cases.iter().find(|case| case["name"] == name).unwrap();
        let actual = super::compute(&case["params"]).unwrap();
        super::mundane_alcabitius_v313_tests::assert_rows(
            name, actual["pdlist"].as_array().unwrap(), case["rows"].as_array().unwrap());
    }
}
