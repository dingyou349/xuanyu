//! Current Python chart/relationship metadata with explicit request values.
//!
//! Raw Python responses and reconstructed Java requests are retained together
//! in the source fixture. The Java `/chart` controller's `syncPredictiveMetaAndRows`
//! explicitly overwrites each supplied PD setting with its raw request value;
//! the non-scalar test below verifies that source-code projection, not a
//! claimed independently recorded Java response.
use flate2::read::GzDecoder;
use serde_json::Value;
use std::sync::OnceLock;
#[path = "support/current_natal_revision.rs"]
mod current_natal_revision;

const PD_SETTINGS: [&str; 10] = [
    "pdGeometry", "pdAspectSide", "pdTradConverse", "pdIgnoreSigLat",
    "pdIgnorePromLat", "pdLunarParallax", "pdTruePosition", "pdSolarArcRegressive",
    "pdYearDays", "pdPromAspectLat",
];

fn case(id: &str) -> &'static Value {
    static FIXTURE: OnceLock<Value> = OnceLock::new();
    let fixture = FIXTURE.get_or_init(|| {
        let bytes = include_bytes!("../test-data/backend-contract-base-metadata-source.json.gz");
        serde_json::from_reader(GzDecoder::new(&bytes[..])).expect("explicit current source recording")
    });
    assert_eq!(fixture["git"]["head"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
    assert_eq!(fixture["swissephVersion"], "2.10.03");
    fixture["cases"].as_array().expect("source cases").iter()
        .find(|case| case["id"] == id && case["ok"] == true)
        .unwrap_or_else(|| panic!("missing successful source case {id}"))
}

fn assert_revision(expected: &Value, actual: &Value, path: &str) {
    let expected = expected.pointer(path).unwrap_or_else(|| panic!("source lacks {path}"));
    let actual = actual.pointer(path).unwrap_or_else(|| panic!("result lacks {path}"));
    assert_eq!(actual, expected, "{path} must identify the current calculation");
}

#[test]
fn chart_does_not_echo_an_old_caller_revision() {
    let row = case("valid-settings");
    let actual = xuanyu_contract::kinds::c_python_core::astrology::astrology_flat(&row["javaRequest"])
        .expect("valid chart request");
    let revision = current_natal_revision::recorded("valid-settings",
        include_bytes!("../test-data/backend-contract-base-metadata-source.json.gz"), &row["pythonRequest"]);
    assert_eq!(&actual["params"]["pdSyncRev"], revision);
}

#[test]
fn chart_echoes_supplied_primary_direction_settings() {
    let row = case("valid-settings");
    let actual = xuanyu_contract::kinds::c_python_core::astrology::astrology_flat(&row["javaRequest"])
        .expect("valid chart request");
    for key in PD_SETTINGS {
        let expected = row["pythonResponse"]["params"].get(key).expect("source setting");
        assert_eq!(row["javaRequest"].get(key), Some(expected),
            "the valid source case must survive the Java raw-value projection for {key}");
        assert_eq!(actual["params"].get(key), Some(expected), "chart params.{key}");
    }
}

#[test]
fn chart_preserves_explicit_json_values_in_java_controller_projection() {
    let row = case("nonscalar-settings");
    let actual = xuanyu_contract::kinds::c_python_core::astrology::astrology_flat(&row["javaRequest"])
        .expect("source accepted the setting values");
    for key in PD_SETTINGS {
        let expected = row["javaRequest"].get(key).expect("original Java request setting");
        assert_eq!(actual["params"].get(key), Some(expected), "Java chart echo for {key}");
    }
}

#[test]
fn composite_does_not_echo_a_stale_person_revision() {
    let row = case("composite-stale-revisions");
    let actual = xuanyu_contract::kinds::c_python_core::composite::composite_flat(&row["javaRequest"])
        .expect("valid composite request");
    assert_revision(&row["pythonResponse"], &actual, "/params/pdSyncRev");
}

#[test]
fn synastry_does_not_echo_stale_revisions_on_either_side() {
    let row = case("synastry-stale-revisions");
    let actual = xuanyu_contract::kinds::c_python_core::synastry::synastry_flat(&row["javaRequest"])
        .expect("valid synastry request");
    for path in ["/inner/params/pdSyncRev", "/outer/params/pdSyncRev"] {
        assert_revision(&row["pythonResponse"], &actual, path);
    }
}
