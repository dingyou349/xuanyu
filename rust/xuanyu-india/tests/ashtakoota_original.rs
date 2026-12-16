//! Original Python captures: the pure scoring matrix and full chart requests.
//! The fixture is recorded from the pinned reference, not from this port.

use flate2::read::GzDecoder;
use xuanyu_india::{india_kernel, india_primitives};
use serde_json::{json, Value};
use std::sync::OnceLock;

// This also permits a focused RED run before the shared lib.rs is connected.
#[path = "../src/ashtakoota.rs"]
mod ashtakoota;

fn fixture() -> &'static Value {
    static FIXTURE: OnceLock<Value> = OnceLock::new();
    FIXTURE.get_or_init(|| {
        let data = include_bytes!("../test-data/ashtakoota-original.json.gz");
        serde_json::from_reader(GzDecoder::new(&data[..])).expect("original Python oracle")
    })
}

#[test]
fn original_scores_cover_all_108_padas_in_both_roles() {
    let source = fixture();
    let positions = source["positions"].as_array().unwrap();
    let expected = source["matrix"].as_array().unwrap();
    assert_eq!(positions.len(), 108);
    assert_eq!(expected.len(), positions.len() * positions.len());
    for (groom_idx, groom) in positions.iter().enumerate() {
        for (bride_idx, bride) in positions.iter().enumerate() {
            let actual = ashtakoota::score(groom.as_f64().unwrap(), bride.as_f64().unwrap())
                .unwrap_or_else(|error| panic!("groom {groom_idx}, bride {bride_idx}: {error}"));
            assert_eq!(actual, expected[groom_idx * positions.len() + bride_idx],
                       "groom {groom_idx}, bride {bride_idx}");
        }
    }
}

#[test]
fn original_boundaries_and_wraparound_keep_both_directions() {
    for case in fixture()["boundaries"].as_array().unwrap() {
        let lon = case["longitude"].as_f64().unwrap();
        let companion = case["companion"].as_f64().unwrap();
        let direct = ashtakoota::score(lon, companion).unwrap();
        let reverse = ashtakoota::score(companion, lon).unwrap();
        assert_eq!(direct, case["expected"], "longitude={lon}, companion={companion}");
        assert_eq!(reverse, case["reverse"], "reversed longitude={lon}, companion={companion}");
    }
}

#[test]
fn original_requests_compute_sidereal_moons_and_preserve_source_output() {
    for (index, case) in fixture()["cases"].as_array().unwrap().iter().enumerate() {
        let actual = ashtakoota::build_ashtakoota(&case["request"])
            .unwrap_or_else(|error| panic!("reference chart case {index}: {error}"));
        assert_eq!(actual, case["expected"], "reference chart case {index}: {}", case["request"]);
    }
}

#[test]
fn rejects_missing_charts_and_nonfinite_scoring_inputs() {
    for bad in [f64::NAN, f64::INFINITY, f64::NEG_INFINITY] {
        assert!(ashtakoota::score(bad, 0.0).is_err());
        assert!(ashtakoota::score(0.0, bad).is_err());
    }
    for request in [Value::Null, json!({}), json!({"inner": {}, "outer": {}}),
                    json!({"inner": "not a chart", "outer": {}})] {
        assert!(ashtakoota::build_ashtakoota(&request).is_err(), "{request}");
    }
}
