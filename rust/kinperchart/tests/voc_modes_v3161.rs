//! Recorded from the original 3ce47211 PerChart. For each stored request,
//! push_classical_request(params), construct PerChart(deepcopy(params)), read
//! the Moon in getChartObj()['objects'], then pop_classical_request(token).
//! A copy is necessary because the original appends midpoints to objlists.
use flate2::read::GzDecoder;
use kinperchart::PerChart;
use serde_json::Value;
use sha2::{Digest, Sha256};

#[test]
fn moon_void_modes_and_selected_value_match_the_installed_reference() {
    let bytes = include_bytes!("support/voc-modes-v3161.json.gz");
    assert_eq!(
        format!("{:x}", Sha256::digest(bytes)),
        "9b6a1f276674e7ba8415b6f706cede3769b2c3b22a96bee5b25878d393118482"
    );
    let source: Value = serde_json::from_reader(GzDecoder::new(&bytes[..])).unwrap();
    assert_eq!(
        source["referenceCommit"],
        "3ce47211ae9a433cc4a621d9c0496c980a8a4750"
    );
    let cases = source["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 114);
    for case in cases {
        let params = &case["params"];
        let chart = PerChart::new(params).unwrap().chart_obj().unwrap();
        let moon = chart["objects"]
            .as_array()
            .unwrap()
            .iter()
            .find(|point| point["id"] == "Moon")
            .unwrap();
        for key in ["vocModes", "isVOC"] {
            assert_eq!(moon[key], case["expected"][key], "{key} for {params}");
        }
    }
}
