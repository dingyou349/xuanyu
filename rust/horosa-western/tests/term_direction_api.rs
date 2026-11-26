use horosa_western::term_direction_api::calculate;
use serde_json::{json, Value};

// All expected rows come from the unchanged reference PredictSrv.td handler,
// including its real chart, Swiss ephemeris and request-scoped bound tables.
#[test]
fn original_td_returns_complete_source_event_lists() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../test-data/backend-term-direction-original.json"
    )).unwrap();
    for case in fixture["cases"].as_array().unwrap() {
        if case["expected"].get("err").is_some() {
            continue;
        }
        let name = case["name"].as_str().unwrap();
        let result = calculate(&case["request"])
            .unwrap_or_else(|error| panic!("{name}: {error}"));
        assert_eq!(result.as_object().unwrap().len(), 1, "{name}: only td field");
        let expected = case["expected"]["td"].as_array().unwrap();
        let actual = result["td"].as_array().unwrap();
        assert_eq!(actual.len(), expected.len(), "{name}: row count");
        for (index, (got, want)) in actual.iter().zip(expected).enumerate() {
            let got = got.as_array().unwrap();
            let want = want.as_array().unwrap();
            assert_eq!(got.len(), want.len(), "{name} row {index}: fields");
            let got_arc = got[0].as_f64().unwrap();
            let want_arc = want[0].as_f64().unwrap();
            assert!((got_arc - want_arc).abs() < 1e-8,
                "{name} row {index}: arc {got_arc} != {want_arc}");
            assert_eq!(&got[1..], &want[1..], "{name} row {index}");
        }
    }
}

#[test]
fn original_invalid_requests_do_not_produce_a_successful_td() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../test-data/backend-term-direction-original.json"
    )).unwrap();
    for case in fixture["cases"].as_array().unwrap() {
        if case["expected"].get("err").is_none() {
            continue;
        }
        let name = case["name"].as_str().unwrap();
        assert!(calculate(&case["request"]).is_err(), "{name}: invalid request");
    }
    assert!(calculate(&json!(null)).is_err());
}
