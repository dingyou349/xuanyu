//! Current Python-source changes for the original 105 BFF test inputs.
//!
//! This file is test-only. The extractor checks its source and old-fixture
//! hashes, request identities and the reviewed field whitelist. Java-owned
//! chart fields remain from the historical BFF response; this is not a Java
//! capture.

use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::BTreeSet;
use std::sync::OnceLock;

const OVERLAY_SHA256: &str = "e7f5567be4035693ce46648df8c4ab811a6abcb13cd02c81df9527d1fb302849";
const RECORDING_SHA256: &str = "9b297d5d98235423bb1fec30307856c8ae42c2bdcf7cda58153b12c7b9489e6a";

fn source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let bytes = include_bytes!("../test-data/backend-base-current-source-overlays.json.gz");
        assert_eq!(format!("{:x}", Sha256::digest(bytes)), OVERLAY_SHA256,
            "reviewed chart source overlay changed");
        let result: Value = serde_json::from_reader(flate2::read::GzDecoder::new(&bytes[..]))
            .expect("decode independent chart source overlay");
        assert_eq!(result["recordingSha256"], RECORDING_SHA256);
        assert_eq!(result["git"]["head"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
        assert_eq!(result["swissephVersion"], "2.10.03");
        result
    })
}

fn same(old: &Value, recorded: &Value, label: &str) {
    let mut differences = Vec::new();
    super::compare(old, recorded, label, &BTreeSet::new(), &mut differences);
    assert!(differences.is_empty(), "original source overlay value drift: {differences:?}");
}

/// Apply to the original `golden` before either full or non-chart comparison.
pub(super) fn apply(kind: &str, golden: &mut Value) {
    let count = match kind {
        "astrology" => 25,
        "composite" | "synastry" => 18,
        "solarreturn" | "lunarreturn" => 22,
        _ => return,
    };
    let fixture = source();
    let old_path = format!("rust/server-rs/tests/goldens/{kind}.json.gz");
    let expected_sha = fixture["oldFixtureHashes"][&old_path]
        .as_str().expect("old fixture digest");
    let old_bytes = std::fs::read(super::goldens_dir().join(format!("{kind}.json.gz")))
        .expect("read historical golden to check its digest");
    assert_eq!(format!("{:x}", Sha256::digest(&old_bytes)), expected_sha,
        "historical fixture bytes changed: {kind}");

    let originals = golden["cases"].as_array_mut().expect("original golden cases");
    let cases: Vec<_> = fixture["cases"].as_array().expect("source cases")
        .iter().filter(|item| item["group"] == kind).collect();
    assert_eq!(originals.len(), count, "original case count for {kind}");
    assert_eq!(cases.len(), count, "source case count for {kind}");
    let mut ids = BTreeSet::new();
    for (original, case) in originals.iter_mut().zip(cases) {
        let id = case["id"].as_str().expect("source case id");
        assert!(ids.insert(id), "duplicate source case {kind}/{id}");
        assert_eq!(original["id"], id, "case order changed for {kind}");
        assert_eq!(original["status"], 200, "old source case was not successful: {kind}/{id}");
        same(&original["request"], &case["request"], &format!("{kind}/{id}/request"));
        let target = &mut original["response"]["result"];
        let mut paths = BTreeSet::new();
        for patch in case["patches"].as_array().expect("source patch list") {
            let path = patch["path"].as_str().expect("source patch path");
            assert!(paths.insert(path), "duplicate source patch {kind}/{id}{path}");
            if let Some(object_path) = patch.get("objectPath").and_then(Value::as_str) {
                let key = patch["objectIdKey"].as_str().expect("source identity key");
                let object = target.pointer(object_path).expect("source object still exists");
                assert_eq!(object.get(key), Some(&patch["objectId"]),
                    "source object identity changed: {kind}/{id}{object_path}");
            }
            match patch["op"].as_str() {
                Some("replace") => {
                    let value = target.pointer_mut(path)
                        .unwrap_or_else(|| panic!("missing original field {kind}/{id}{path}"));
                    same(value, &patch["before"], &format!("{kind}/{id}{path}"));
                    *value = patch["after"].clone();
                }
                Some("add") => {
                    let (parent, key) = path.rsplit_once('/').expect("JSON pointer parent");
                    let key = key.replace("~1", "/").replace("~0", "~");
                    let object = target.pointer_mut(parent).and_then(Value::as_object_mut)
                        .unwrap_or_else(|| panic!("missing original parent {kind}/{id}{parent}"));
                    assert!(!object.contains_key(&key), "original field already exists: {kind}/{id}{path}");
                    object.insert(key, patch["after"].clone());
                }
                _ => panic!("invalid source patch operation: {kind}/{id}{path}"),
            }
        }
    }
}
