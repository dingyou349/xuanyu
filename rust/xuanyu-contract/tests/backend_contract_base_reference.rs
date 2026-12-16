//! Selected current-source wire metadata for existing contract entry points.
//!
//! The fixture preserves the complete raw Python responses and provenance;
//! it is not a recording of the Java/BFF wrapper. The current Java
//! ChartController sets `pdSyncRev` from the same PdWire.REV and preserves the
//! default PD settings echoed by Python; the other controllers pass their
//! corresponding revision through. Other fields need their own wrapper-aware
//! source comparisons.
use flate2::read::GzDecoder;
use serde_json::Value;
use std::sync::OnceLock;
#[path = "support/current_natal_revision.rs"]
mod current_natal_revision;

fn recorded_case(group: &str) -> &'static Value {
    static FIXTURE: OnceLock<Value> = OnceLock::new();
    let fixture = FIXTURE.get_or_init(|| {
        let bytes = include_bytes!("../test-data/backend-contract-base-current-source.json.gz");
        serde_json::from_reader(GzDecoder::new(&bytes[..])).expect("current reference recording")
    });
    assert_eq!(fixture["git"]["head"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
    assert_eq!(fixture["swissephVersion"], "2.10.03");
    fixture["cases"]
        .as_array()
        .expect("source cases")
        .iter()
        .find(|case| case["group"] == group && case["ok"] == true)
        .unwrap_or_else(|| panic!("missing successful source case: {group}"))
}

fn assert_params_revision(expected: &Value, actual: &Value, path: &str, label: &str) {
    let expected = expected.pointer(path).unwrap_or_else(|| panic!("{label}: source lacks {path}"));
    let actual = actual.pointer(path).unwrap_or_else(|| panic!("{label}: result lacks {path}"));
    for key in ["pdSyncRev", "birth", "lat", "lon", "zone", "hsys", "zodiacal"] {
        let source = expected.get(key).unwrap_or_else(|| panic!("{label}: source lacks {path}/{key}"));
        let result = actual.get(key).unwrap_or_else(|| panic!("{label}: result lacks {path}/{key}"));
        assert_eq!(result, source, "{label}: {path}/{key} differs from current source");
    }
}

fn bff_result(case: &Value) -> Value {
    let validated = xuanyu_contract::validate(&case["oldRequest"]).expect("original BFF request validates");
    xuanyu_contract::calculate_legacy_at(&validated, (2026, 10, 23))
        .expect("original BFF request produces a result")
}

#[test]
fn astrology_emits_the_current_chart_sync_revision() {
    let case = recorded_case("astrology");
    let actual = bff_result(case);
    let mut expected = case["pythonResponse"].clone();
    expected["params"]["pdSyncRev"] = current_natal_revision::recorded("b01",
        include_bytes!("../test-data/backend-contract-base-current-source.json.gz"),
        &case["pythonRequestReconstructed"]).clone();
    assert_params_revision(&expected, &actual, "/params", "astrology");
}

#[test]
fn astrology_echoes_default_primary_direction_settings_from_current_source() {
    let case = recorded_case("astrology");
    let actual = bff_result(case);
    let expected = &case["pythonResponse"]["params"];
    for key in [
        "pdGeometry", "pdAspectSide", "pdTradConverse", "pdIgnoreSigLat",
        "pdIgnorePromLat", "pdLunarParallax", "pdTruePosition", "pdSolarArcRegressive",
        "pdYearDays", "pdPromAspectLat",
    ] {
        let source = expected.get(key).unwrap_or_else(|| panic!("current chart source lacks {key}"));
        let result = actual["params"].get(key).unwrap_or_else(|| panic!("astrology result lacks {key}"));
        assert_eq!(result, source, "astrology /params/{key} differs from current source");
    }
}

#[test]
fn composite_emits_the_current_chart_sync_revision() {
    let case = recorded_case("composite");
    let actual = bff_result(case);
    assert_params_revision(&case["pythonResponse"], &actual, "/params", "composite");
}

#[test]
fn synastry_emits_the_current_sync_revision_for_both_charts() {
    let case = recorded_case("synastry");
    let actual = bff_result(case);
    for side in ["inner", "outer"] {
        assert_params_revision(&case["pythonResponse"], &actual, &format!("/{side}/params"), side);
    }
}

fn givenyear_revision(group: &str) {
    let case = recorded_case(group);
    let actual = xuanyu_contract::astro_predictive::givenyear(&case["oldRequest"])
        .expect("original givenyear request produces a result");
    assert_params_revision(&case["pythonResponse"], &actual, "/dirChart/params", group);
}

#[test]
fn givenyear_with_string_birth_aliases_emits_current_sync_revision() {
    givenyear_revision("givenyear312");
}

#[test]
fn givenyear_with_numeric_birth_aliases_emits_current_sync_revision() {
    givenyear_revision("givenyear313");
}
