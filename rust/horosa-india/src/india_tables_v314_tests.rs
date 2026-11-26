//! Independent Python v3.14 captures. Expected output never comes from native.
use crate::{
    india_extra_tables_v314 as extra, india_transit_events_v314 as transit,
    india_yoga_rule_table_v314 as yoga,
};
use serde_json::{json, Value};
use std::sync::OnceLock;

fn fixture() -> &'static Value {
    static FIXTURE: OnceLock<Value> = OnceLock::new();
    FIXTURE.get_or_init(|| {
        serde_json::from_str(include_str!("../test-data/india-tables-v314.json")).unwrap()
    })
}

fn assert_json(actual: &Value, expected: &Value, path: &str, tolerance: f64) {
    if let (Some(a), Some(b)) = (actual.as_f64(), expected.as_f64()) {
        assert!((a - b).abs() <= tolerance, "{path}: {a} != {b}");
    } else if let (Some(a), Some(b)) = (actual.as_object(), expected.as_object()) {
        assert_eq!(a.len(), b.len(), "{path}: object keys");
        for (key, value) in b {
            assert_json(&actual[key], value, &format!("{path}.{key}"), tolerance);
        }
    } else if let (Some(a), Some(b)) = (actual.as_array(), expected.as_array()) {
        assert_eq!(a.len(), b.len(), "{path}: array length");
        for (index, (a, b)) in a.iter().zip(b).enumerate() {
            assert_json(a, b, &format!("{path}[{index}]"), tolerance);
        }
    } else {
        assert_eq!(actual, expected, "{path}");
    }
}

#[test]
fn extra_tables_v314_match_all_d1_reference_payloads() {
    for case in fixture()["cases"].as_array().unwrap() {
        let actual = extra::compute_extra_tables(&case["d1"], case["gulika"].as_f64())
            .unwrap_or_else(|error| panic!("{}: {error}", case["name"]));
        assert_json(
            &actual,
            &case["extra"],
            case["name"].as_str().unwrap(),
            1e-6,
        );
    }
}

#[test]
fn yoga_table_v314_matches_reference_rows_and_birth_day_on_all_vargas() {
    for case in fixture()["cases"].as_array().unwrap() {
        let actual = yoga::compute_yoga_table(&case["display"], &case["d1"])
            .unwrap_or_else(|error| panic!("{}: {error}", case["name"]));
        assert_json(&actual, &case["yoga"], case["name"].as_str().unwrap(), 0.0);
    }
}

#[test]
fn yoga_rules_v314_match_independent_geometries_and_classic_differences() {
    let mut coverage = [[false; 4]; 111];
    for (index, case) in fixture()["ruleCharts"]
        .as_array()
        .unwrap()
        .iter()
        .enumerate()
    {
        let actual = yoga::compute_rule_chart(
            &case["signs"],
            case["asc"].as_i64().unwrap(),
            case["diurnal"].as_bool().unwrap(),
        )
        .unwrap();
        let rows = actual["rows"].as_array().unwrap();
        assert_eq!(rows.len(), 111);
        assert_eq!(
            json!(rows
                .iter()
                .map(|row| row["hit"].clone())
                .collect::<Vec<_>>()),
            case["hits"],
            "improved geometry {index}"
        );
        assert_eq!(
            json!(rows
                .iter()
                .map(|row| row["classicHit"].clone())
                .collect::<Vec<_>>()),
            case["classic"],
            "classic geometry {index}"
        );
        for (i, row) in rows.iter().enumerate() {
            coverage[i][usize::from(row["hit"] == true)] = true;
            coverage[i][2 + usize::from(row["classicHit"] == true)] = true;
        }
    }
    assert!(
        coverage.into_iter().all(|row| row == [true; 4]),
        "Every rule must have true and false witnesses in both variants"
    );
}

#[test]
fn transit_events_v314_match_reference_seven_bodies_four_kinds_windows_and_zones() {
    for case in fixture()["transits"].as_array().unwrap() {
        let actual = transit::compute_transit_events(&case["params"])
            .unwrap_or_else(|error| panic!("{}: {error}", case["name"]));
        assert_json(
            &actual,
            &case["result"],
            case["name"].as_str().unwrap(),
            1e-7,
        );
    }
}

#[test]
fn transit_segments_v314_match_exact_and_near_boundaries() {
    for case in fixture()["segments"].as_array().unwrap() {
        assert_eq!(
            transit::segment(
                case["lon"].as_f64().unwrap(),
                case["kind"].as_str().unwrap()
            )
            .unwrap(),
            case["index"].as_i64().unwrap(),
            "{case}"
        );
    }
}

#[test]
fn india_tables_v314_reject_missing_or_invalid_native_inputs() {
    assert!(transit::compute_transit_events(&json!({})).is_err());
    assert!(transit::compute_transit_events(
        &json!({"date":"2024/04/05","time":"12:00:00","zone":"+00:00","lat":100,"lon":0})
    )
    .is_err());
    assert!(extra::compute_extra_tables(&json!({}), None).is_err());
    let missing = yoga::compute_yoga_table(&json!({"chart":{"objects":[]}}), &json!({}));
    assert!(missing.is_err() || missing.as_ref().unwrap()["available"] == false);
}

#[test]
fn india_engine_v314_returns_new_tables_on_d1_and_vargas_without_mixing_bases() {
    for name in [
        "seattle-d1",
        "seattle-d9",
        "south-day-d9",
        "polar-summer-d60",
    ] {
        let case = fixture()["cases"]
            .as_array()
            .unwrap()
            .iter()
            .find(|case| case["name"] == name)
            .unwrap();
        let actual =
            crate::india_engine::compute_india_chart_at(&case["params"], "2026-11-14 12:00:00")
                .unwrap();
        assert_json(
            &actual["jyotish"]["extraTables"],
            &case["extra"],
            &format!("{name}.extraTables"),
            1e-6,
        );
        assert_json(
            &actual["jyotish"]["yogaTable"],
            &case["yoga"],
            &format!("{name}.yogaTable"),
            0.0,
        );
    }
}

#[test]
fn native_india_kernel_v314_preserves_full_reference_table_results() {
    for case in fixture()["cases"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let d1 = crate::india_kernel::compute_india_kernel(&case["params"]).unwrap();
        let mut display = d1.clone();
        let varga = case["params"]["chartnum"].as_i64().unwrap();
        if varga != 1 {
            crate::india_kernel::apply_india_varga(&mut display, varga, None).unwrap();
        }
        let upagraha = crate::india_virtual_points::compute_upagraha(&d1, &case["params"]).unwrap();
        let gulika = upagraha["timeBased"]
            .as_array()
            .and_then(|rows| rows.iter().find(|row| row["key"] == "Gulika"))
            .and_then(|row| row["lon"].as_f64());
        assert_json(
            &extra::compute_extra_tables(&d1, gulika).unwrap(),
            &case["extra"],
            &format!("{name}.nativeExtra"),
            1e-6,
        );
        assert_json(
            &yoga::compute_yoga_table(&display, &d1).unwrap(),
            &case["yoga"],
            &format!("{name}.nativeYoga"),
            0.0,
        );
    }
}
