//! Reviewed current Python differences for the original 14 historical inputs.
//!
//! Original Java additions and all unchanged old fields remain in the complete
//! expected responses. This is not a capture of the current Java controller.

use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::BTreeSet;
use std::sync::OnceLock;

const OVERLAYS_SHA256: &str = "409eb8f2d1f165c1d06c440a37d3ea1b8027745b1152f98f7c3750ccbecf2b75";
const SOURCE_SHA256: &str = "5a51c8b970dee968fccca99850c9ca6dbfa5ce0eb8e0793a8e7ea760dccc9864";
const HISTORICAL_SHA256: &str = "214bbf6347bc286b9987d4be7284bf8d35318ff5945cc455bc973b4de9c8c743";
const BCE_FIXTURE: &str = "rust/astrostudycn/test-data/release-v312-bce-astrology.json";
const BCE_SHA256: &str = "402a46a3ec60acf5bdda5c21a5b502e879f7d7b49e86a28c326ddfe6f964a1bd";
const SHARED_FIXTURE: &str = "rust/horosa-contract/test-data/release-v312-historical-shared.json";
const SHARED_SHA256: &str = "52b8d2cb5fa3a3b0605470b40868a8a130e7bb6fd0eaa3ef5cc1236a6c99549e";

fn check_hash(bytes: &[u8], expected: &str, label: &str) {
    assert_eq!(format!("{:x}", Sha256::digest(bytes)), expected, "{label} changed");
}

fn fixture() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        check_hash(
            include_bytes!("../../test-data/release-historical-astrology-current-source.json.gz"),
            SOURCE_SHA256,
            "complete current Python recording",
        );
        check_hash(
            include_bytes!("../fixtures/historical-changes-v3132.json"),
            HISTORICAL_SHA256,
            "3.13.2 historical supplement",
        );
        check_hash(
            include_bytes!("../../../astrostudycn/test-data/release-v312-bce-astrology.json"),
            BCE_SHA256,
            "original BCE fixture",
        );
        check_hash(
            include_bytes!("../../test-data/release-v312-historical-shared.json"),
            SHARED_SHA256,
            "original historical shared fixture",
        );
        let bytes = include_bytes!("../../test-data/release-historical-astrology-current-source-overlays.json.gz");
        check_hash(bytes, OVERLAYS_SHA256, "reviewed source overlays");
        let source: Value = serde_json::from_reader(flate2::read::GzDecoder::new(&bytes[..]))
            .expect("decode historical current source overlays");
        assert_eq!(source["recordingSha256"], SOURCE_SHA256);
        assert_eq!(source["historicalSupplementSha256"], HISTORICAL_SHA256);
        assert_eq!(source["oldFixtureHashes"][BCE_FIXTURE], BCE_SHA256);
        assert_eq!(source["oldFixtureHashes"][SHARED_FIXTURE], SHARED_SHA256);
        assert_eq!(source["referenceHead"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
        assert_eq!(source["swissephVersion"], "2.10.03");
        assert_eq!(source["cases"].as_array().unwrap().len(), 14);
        source
    })
}

fn apply(expected: &mut Value, original: &Value, index: usize, fixture_path: &str) {
    let id = original["id"].as_str().expect("original case ID");
    let matches: Vec<_> = fixture()["cases"].as_array().unwrap().iter()
        .filter(|item| item["fixture"] == fixture_path && item["id"] == id)
        .collect();
    assert_eq!(matches.len(), 1, "missing or duplicated source case {fixture_path}/{id}");
    let source = matches[0];
    assert_eq!(source["fixtureIndex"].as_u64(), Some(index as u64), "fixture order changed: {id}");
    if fixture_path == BCE_FIXTURE {
        assert_eq!(source["originalParams"], original["params"], "BCE input changed: {id}");
    } else {
        assert_eq!(source["originalBffRequest"], original["request"], "BFF input changed: {id}");
        assert_eq!(source["recordedJavaInput"], original["sourceRequest"], "Java source input changed: {id}");
    }
    let mut paths = BTreeSet::new();
    for patch in source["patches"].as_array().expect("reviewed patches") {
        let path = patch["path"].as_str().expect("patch path");
        assert!(paths.insert(path), "duplicate patch: {id}{path}");
        if let Some(object_path) = patch.get("objectPath").and_then(Value::as_str) {
            let object = expected.pointer(object_path).expect("source object exists");
            assert_eq!(object.get("id"), Some(&patch["objectId"]), "source identity changed: {id}{object_path}");
        }
        match patch["op"].as_str() {
            Some("replace") => {
                let value = expected.pointer_mut(path)
                    .unwrap_or_else(|| panic!("missing original field {id}{path}"));
                assert_eq!(*value, patch["before"], "original value changed: {id}{path}");
                *value = patch["after"].clone();
            }
            Some("add") => {
                let (parent, key) = path.rsplit_once('/').expect("patch parent");
                let key = key.replace("~1", "/").replace("~0", "~");
                let object = expected.pointer_mut(parent).and_then(Value::as_object_mut)
                    .unwrap_or_else(|| panic!("missing original parent {id}{parent}"));
                assert!(!object.contains_key(&key), "original field already exists: {id}{path}");
                object.insert(key, patch["after"].clone());
            }
            _ => panic!("invalid source patch operation: {id}{path}"),
        }
    }
}

pub fn apply_bce(expected: &mut Value, original: &Value, index: usize) {
    apply(expected, original, index, BCE_FIXTURE);
}

pub fn apply_shared(expected: &mut Value, original: &Value, index: usize) {
    apply(expected, original, index, SHARED_FIXTURE);
}
