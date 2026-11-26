//! Reviewed final Java /chart differences for the original 25 astrology cases.
//!
//! The full captured transport and decoded responses are retained separately.
//! The extractor checks every reconstructed result against those responses;
//! these tests retain the previous complete-tree comparator and exact numbers.
//! The capture does not prove that its running binary was built from the
//! recorded source snapshot.

use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::BTreeSet;
use std::path::Path;
use std::sync::OnceLock;

const OVERLAY_SHA256: &str = "7f540bc2cc2fc83467691cef72778e49751a33e898e33b23273ab7ae24253063";
const CAPTURE_GZ_SHA256: &str = "c8e47cef9a8ff8bf46d4154ff3e98995c07d6cc880fc23b0e258d738f3236bba";
const CAPTURE_SHA256: &str = "5190cd83e1f3da44199d0432fa3613efc2df6dbc6f948a50fdea7edde4942137";
const OLD_SHA256: &str = "2250cff96fa79b0af1d8ffa9e98c44462a7244b23fdbbe265c4e0b16375a0faa";
const PRIOR_SHA256: &str = "e7f5567be4035693ce46648df8c4ab811a6abcb13cd02c81df9527d1fb302849";
const LIFE_FIELDS: [&str; 12] = [
    "altitudeAppa", "altitudeTrue", "azimuth", "decl", "declspeed", "lat", "lon",
    "oobDelta", "ra", "raspeed", "signlon", "su28",
];

fn source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let bytes = include_bytes!("../test-data/backend-final-astrology-java-overlays.json.gz");
        assert_eq!(format!("{:x}", Sha256::digest(bytes)), OVERLAY_SHA256,
            "reviewed final astrology overlay changed");
        let value: Value = serde_json::from_reader(flate2::read::GzDecoder::new(&bytes[..]))
            .expect("decode reviewed final astrology overlay");
        assert_eq!(value["format"], "horosa-final-astrology-java-overlays-v1");
        assert_eq!(value["captureCompressedSha256"], CAPTURE_GZ_SHA256);
        assert_eq!(value["captureSha256"], CAPTURE_SHA256);
        assert_eq!(value["oldFixtureSha256"], OLD_SHA256);
        assert_eq!(value["priorOverlaySha256"], PRIOR_SHA256);
        assert_eq!(value["sourceBuildVerified"], false);
        assert_eq!(value["processArtifactIdentityVerified"], false);
        assert_eq!(value["caseCount"].as_u64(), Some(25));
        let capture = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../horosa-contract/test-data/reference-final-astrology-all.jsonl.gz");
        let capture = std::fs::read(capture).expect("read complete final astrology recording");
        assert_eq!(format!("{:x}", Sha256::digest(&capture)), CAPTURE_GZ_SHA256,
            "complete final astrology recording changed");
        value
    })
}

fn same(expected: &Value, actual: &Value, label: &str) {
    let mut differences = Vec::new();
    super::compare(expected, actual, label, &BTreeSet::new(), &mut differences);
    assert!(differences.is_empty(), "final astrology overlay input drift: {differences:?}");
}

/// Apply after the checked Python-source overlay to either golden entry point.
pub(super) fn apply(kind: &str, golden: &mut Value) {
    if kind != "astrology" { return; }
    let fixture = source();
    let historical = std::fs::read(super::goldens_dir().join("astrology.json.gz"))
        .expect("read historical astrology golden");
    assert_eq!(format!("{:x}", Sha256::digest(&historical)), OLD_SHA256,
        "historical astrology fixture changed");
    let originals = golden["cases"].as_array_mut().expect("historical astrology cases");
    let cases = fixture["cases"].as_array().expect("final astrology cases");
    assert_eq!(originals.len(), 25);
    assert_eq!(cases.len(), 25);
    let mut ids = BTreeSet::new();
    for (original, case) in originals.iter_mut().zip(cases) {
        let id = case["id"].as_str().expect("final astrology case id");
        assert!(ids.insert(id), "duplicate final astrology case: {id}");
        assert_eq!(original["id"], id, "final astrology case order drift");
        assert_eq!(original["status"], 200, "historical case was not successful: {id}");
        same(&original["request"], &case["request"], &format!("{id}/request"));
        let target = &mut original["response"]["result"];
        let expected_index = match id {
            "b01-sid" => Some(0),
            "b08-h2-sid" => Some(9),
            _ => None,
        };
        let mut paths = BTreeSet::new();
        let mut fields = BTreeSet::new();
        let mut removed = 0;
        for patch in case["patches"].as_array().expect("final astrology patches") {
            let path = patch["path"].as_str().expect("final patch path");
            assert!(paths.insert(path), "duplicate final patch: {id}{path}");
            match patch["op"].as_str() {
                Some("remove") if path == "/predictives/yearsystem129" => {
                    let predictive = target["predictives"].as_object_mut()
                        .expect("original predictives object");
                    let previous = predictive.get("yearsystem129")
                        .expect("original yearsystem129 field");
                    same(previous, &patch["before"], &format!("{id}{path}"));
                    predictive.remove("yearsystem129");
                    removed += 1;
                }
                Some("replace") => {
                    let index = expected_index.expect("unexpected LifeMaster replacement case");
                    let object_path = format!("/chart/objects/{index}");
                    assert_eq!(patch["objectPath"], object_path);
                    assert_eq!(patch["objectIdKey"], "id");
                    assert_eq!(patch["objectId"], "LifeMasterDeg74");
                    let prefix = format!("{object_path}/");
                    let field = path.strip_prefix(prefix.as_str())
                        .expect("LifeMaster replacement path");
                    assert!(LIFE_FIELDS.contains(&field), "unexpected LifeMaster field: {id}/{field}");
                    assert!(fields.insert(field), "duplicate LifeMaster field: {id}/{field}");
                    let object = target.pointer(&object_path).expect("original LifeMaster object");
                    assert_eq!(object["id"], "LifeMasterDeg74", "LifeMaster identity drift: {id}");
                    let value = target.pointer_mut(path).expect("original LifeMaster field");
                    same(value, &patch["before"], &format!("{id}{path}"));
                    *value = patch["after"].clone();
                }
                _ => panic!("invalid final astrology patch: {id}{path}"),
            }
        }
        assert_eq!(removed, 1, "each case must remove exactly one field: {id}");
        if expected_index.is_some() {
            assert_eq!(fields, LIFE_FIELDS.into_iter().collect(), "LifeMaster field coverage: {id}");
        } else {
            assert!(fields.is_empty(), "unexpected LifeMaster patches: {id}");
        }
    }
}
