//! Synthetic charts recorded by executing the upstream v3.14.0 PerChart.
//! See scripts/audit/record-v314-coordinates.py for the capture procedure.
use horosa_western::astro_engine::compute_western_chart;
use serde_json::Value;

fn cases() -> Vec<Value> {
    serde_json::from_str::<Value>(include_str!("../test-data/coordinates-v314.json"))
        .unwrap()["cases"].as_array().unwrap().clone()
}

fn by_id<'a>(items: &'a Value, id: &str) -> &'a Value {
    items.as_array().unwrap().iter().find(|item| item["id"] == id)
        .unwrap_or_else(|| panic!("missing point {id}"))
}

fn check_values(errors: &mut Vec<String>, case: &str, id: &str, actual: &Value,
                expected: &Value, keys: &[&str]) {
    for key in keys {
        let a = actual[*key].as_f64().unwrap_or_else(|| panic!("{case} {id}.{key} missing"));
        let e = expected[*key].as_f64().unwrap_or_else(|| panic!("reference {case} {id}.{key} missing"));
        let delta = if ["lon", "ra", "azimuth"].contains(key) {
            ((a - e + 180.0).rem_euclid(360.0) - 180.0).abs()
        } else { (a - e).abs() };
        if delta > 0.00002 { errors.push(format!("{case} {id}.{key}: {a} vs {e} (delta {delta})")); }
    }
}

#[test]
fn axes_and_cusps_match_reference_in_both_zodiacs_and_hemispheres() {
    let mut errors = Vec::new();
    for case in cases() {
        let id = case["id"].as_str().unwrap();
        let chart = compute_western_chart(&case["params"]).unwrap_or_else(|e| panic!("{id}: {e}"));
        for point in ["Asc", "Desc", "MC", "IC"] {
            check_values(&mut errors, id, point, by_id(&chart["chart"]["objects"], point),
                &case["points"][point], &["lon", "lat", "ra", "decl", "azimuth", "altitudeTrue"]);
        }
        check_values(&mut errors, id, "Asc", by_id(&chart["chart"]["objects"], "Asc"),
            &case["points"]["Asc"], &["eastPointLon"]);
        for (house, expected) in case["houses"].as_object().unwrap() {
            check_values(&mut errors, id, house, by_id(&chart["chart"]["houses"], house),
                expected, &["lon", "ra", "decl"]);
        }
    }
    assert!(errors.is_empty(), "{}", errors.join("\n"));
}

#[test]
fn physical_and_virtual_points_match_reference() {
    let mut errors = Vec::new();
    for case in cases() {
        let id = case["id"].as_str().unwrap();
        let chart = compute_western_chart(&case["params"]).unwrap_or_else(|e| panic!("{id}: {e}"));
        for point in ["Sun", "Moon", "Mars", "North Node", "South Node", "Purple Clouds", "Pars Fortuna"] {
            check_values(&mut errors, id, point, by_id(&chart["chart"]["objects"], point),
                &case["points"][point], &["lon", "lat", "ra", "decl", "azimuth", "altitudeTrue"]);
        }
        if chart["isDiurnal"] != case["isDiurnal"] {
            errors.push(format!("{id} isDiurnal: {} vs {}", chart["isDiurnal"], case["isDiurnal"]));
        }
    }
    assert!(errors.is_empty(), "{}", errors.join("\n"));
}

#[test]
fn reference_parallel_table_excludes_defined_opposites() {
    for case in cases() {
        let id = case["id"].as_str().unwrap();
        let chart = compute_western_chart(&case["params"]).unwrap_or_else(|e| panic!("{id}: {e}"));
        let contra = &chart["declParallel"]["contraParallel"];
        for (a, b) in [("Asc", "Desc"), ("MC", "IC"), ("North Node", "South Node")] {
            for (one, other) in [(a, b), (b, a)] {
                assert!(!contra[one].as_array().is_some_and(|xs| xs.iter().any(|x| x == other)),
                    "{id}: {one}/{other} are defined opposites");
            }
        }
        let mut actual = chart["declParallel"].clone();
        let mut expected = case["parallel"].clone();
        for table in [&mut actual, &mut expected] {
            for group in table["parallel"].as_array_mut().unwrap() {
                group.as_array_mut().unwrap().sort_by(|a, b| a.as_str().cmp(&b.as_str()));
            }
            table["parallel"].as_array_mut().unwrap().sort_by(|a, b| a.to_string().cmp(&b.to_string()));
            for group in table["contraParallel"].as_object_mut().unwrap().values_mut() {
                group.as_array_mut().unwrap().sort_by(|a, b| a.as_str().cmp(&b.as_str()));
            }
        }
        assert_eq!(actual, expected, "{id} parallel table");
    }
}
