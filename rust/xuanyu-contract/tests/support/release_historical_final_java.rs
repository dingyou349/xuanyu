//! Full-result Java capture overlay after the checked historical Python layer.
//!
//! The extractor verifies all fourteen reconstructed trees against the final
//! recorded Java Result. The running artifact's build-to-source relation is
//! unverified. Existing BCE clock allowance remains in historical_v3132.

use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::BTreeSet;
use std::path::Path;
use std::sync::OnceLock;

const OVERLAY_SHA: &str = "4d1d7554c62b89bcb5e1e2518c006f937e47eb32c3b305e8ddea22e691edd55e";
const CAPTURE_GZ_SHA: &str = "fec5d12b373627127ed699b9cd3ad902b4de34958cef48f78408410cbbe187f8";
const CAPTURE_SHA: &str = "15069c7b87a21bcf61f53ef196ccec20514b83d4020df51d4bb9c3076b0c3da2";
const PRIOR_SHA: &str = "409eb8f2d1f165c1d06c440a37d3ea1b8027745b1152f98f7c3750ccbecf2b75";
const SOURCE_SHA: &str = "5a51c8b970dee968fccca99850c9ca6dbfa5ce0eb8e0793a8e7ea760dccc9864";
const SUPPLEMENT_SHA: &str = "214bbf6347bc286b9987d4be7284bf8d35318ff5945cc455bc973b4de9c8c743";
const BCE: &str = "rust/astrostudycn/test-data/release-v312-bce-astrology.json";
const BCE_SHA: &str = "402a46a3ec60acf5bdda5c21a5b502e879f7d7b49e86a28c326ddfe6f964a1bd";
const SHARED: &str = "rust/horosa-contract/test-data/release-v312-historical-shared.json";
const SHARED_SHA: &str = "52b8d2cb5fa3a3b0605470b40868a8a130e7bb6fd0eaa3ef5cc1236a6c99549e";

fn fixture() -> &'static Value {
    static FIXTURE: OnceLock<Value> = OnceLock::new();
    FIXTURE.get_or_init(|| {
        let bytes = include_bytes!("../../test-data/release-historical-astrology-final-java-overlays.json.gz");
        assert_eq!(format!("{:x}", Sha256::digest(bytes)), OVERLAY_SHA, "final historical overlay changed");
        let value: Value = serde_json::from_reader(flate2::read::GzDecoder::new(&bytes[..]))
            .expect("decode final historical Java overlay");
        assert_eq!(value["format"], "horosa-final-historical-astrology-java-overlays-v1");
        assert_eq!(value["captureCompressedSha256"], CAPTURE_GZ_SHA);
        assert_eq!(value["captureSha256"], CAPTURE_SHA);
        assert_eq!(value["priorOverlaySha256"], PRIOR_SHA);
        assert_eq!(value["sourceSha256"], SOURCE_SHA);
        assert_eq!(value["historicalSupplementSha256"], SUPPLEMENT_SHA);
        assert_eq!(value["oldFixtureHashes"][BCE], BCE_SHA);
        assert_eq!(value["oldFixtureHashes"][SHARED], SHARED_SHA);
        assert_eq!(value["sourceBuildVerified"], false);
        assert_eq!(value["processArtifactIdentityVerified"], false);
        assert_eq!(value["caseCount"], 14);
        assert_eq!(value["cases"].as_array().unwrap().len(), 14);
        let path = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("test-data/reference-final-historical-astrology-all.jsonl.gz");
        let capture = std::fs::read(path).expect("read full historical Java capture");
        assert_eq!(format!("{:x}", Sha256::digest(capture)), CAPTURE_GZ_SHA,
            "full historical Java capture changed");
        value
    })
}

// Identical to the extractor's canonical encoding. It includes every field,
// number, identity and ordered array from the entire pre-Java expected tree.
fn hash_value(state: &mut Sha256, value: &Value) {
    fn bytes(state: &mut Sha256, data: &[u8]) {
        state.update((data.len() as u64).to_be_bytes());
        state.update(data);
    }
    match value {
        Value::Null => state.update(b"n"),
        Value::Bool(value) => state.update(if *value { b"t" } else { b"f" }),
        Value::Number(value) => {
            state.update(b"d");
            state.update(value.as_f64().expect("finite JSON number").to_bits().to_be_bytes());
        }
        Value::String(value) => { state.update(b"s"); bytes(state, value.as_bytes()); }
        Value::Array(values) => {
            state.update(b"a");
            state.update((values.len() as u64).to_be_bytes());
            for value in values { hash_value(state, value); }
        }
        Value::Object(values) => {
            state.update(b"o");
            state.update((values.len() as u64).to_be_bytes());
            let mut keys: Vec<_> = values.keys().collect();
            keys.sort();
            for key in keys {
                bytes(state, key.as_bytes());
                hash_value(state, &values[key]);
            }
        }
    }
}

fn apply(expected: &mut Value, original: &Value, index: usize, path: &str, supplement: Option<&Value>) {
    let id = original["id"].as_str().expect("original case ID");
    let matches: Vec<_> = fixture()["cases"].as_array().unwrap().iter()
        .filter(|case| case["fixture"] == path && case["id"] == id).collect();
    assert_eq!(matches.len(), 1, "missing or duplicated final Java case {path}/{id}");
    let case = matches[0];
    assert_eq!(case["fixtureIndex"].as_u64(), Some(index as u64), "fixture order changed: {id}");
    let mut baseline = expected.clone();
    if path == BCE {
        assert_eq!(case["originalParams"], original["params"], "BCE input changed: {id}");
        let old: Value = serde_json::from_str(include_str!("../../../astrostudycn/test-data/release-v312-bce-astrology.json")).unwrap();
        let mut request = original["params"].clone();
        request.as_object_mut().expect("BCE params object")
            .insert("_su28Rev".to_string(), old["cacheRevision"].clone());
        assert_eq!(case["recordedJavaInput"], request, "BCE recorded request changed: {id}");
        let source = supplement.expect("BCE supplement");
        // The preceding helper checks both clock values against this supplement
        // within two seconds, then keeps the observed native values. Only the
        // hash's baseline uses the literal source clocks.
        for field in ["sunRiseTime", "sunSetTime"] {
            baseline["chart"][field] = source[field].clone();
        }
    } else {
        assert_eq!(path, SHARED);
        assert_eq!(case["originalBffRequest"], original["request"], "shared BFF input changed: {id}");
        assert_eq!(case["savedSourceRequest"], original["sourceRequest"], "shared source input changed: {id}");
        assert_eq!(case["recordedJavaInput"], original["sourceRequest"], "shared recorded request changed: {id}");
    }
    let mut state = Sha256::new();
    hash_value(&mut state, &baseline);
    assert_eq!(format!("{:x}", state.finalize()), case["baselineTreeSha256"].as_str().unwrap(),
        "complete previous expected tree or array order changed: {id}");
    let mut paths = BTreeSet::new();
    for patch in case["patches"].as_array().expect("final Java patches") {
        let pointer = patch["path"].as_str().expect("final patch path");
        assert!(paths.insert(pointer), "duplicate final patch: {id}{pointer}");
        if let Some(object_path) = patch.get("objectPath").and_then(Value::as_str) {
            let object = expected.pointer(object_path).expect("identified final patch object");
            assert_eq!(object.get("id"), Some(&patch["objectId"]), "final patch identity changed: {id}{object_path}");
        }
        match patch["op"].as_str() {
            Some("replace") => {
                let value = expected.pointer_mut(pointer).unwrap_or_else(|| panic!("missing old value: {id}{pointer}"));
                assert_eq!(*value, patch["before"], "old final patch value changed: {id}{pointer}");
                *value = patch["after"].clone();
            }
            Some("add") | Some("remove") => {
                let (parent, key) = pointer.rsplit_once('/').expect("final patch parent");
                let key = key.replace("~1", "/").replace("~0", "~");
                let object = expected.pointer_mut(parent).and_then(Value::as_object_mut)
                    .unwrap_or_else(|| panic!("missing final patch parent: {id}{parent}"));
                if patch["op"] == "add" {
                    assert!(!object.contains_key(&key), "final field already exists: {id}{pointer}");
                    object.insert(key, patch["after"].clone());
                } else {
                    assert_eq!(object.get(&key), Some(&patch["before"]), "removed field changed: {id}{pointer}");
                    object.remove(&key);
                }
            }
            _ => panic!("invalid final Java operation: {id}{pointer}"),
        }
    }
}

pub fn apply_bce(expected: &mut Value, original: &Value, index: usize, supplement: &Value) {
    apply(expected, original, index, BCE, Some(supplement));
}

pub fn apply_shared(expected: &mut Value, original: &Value, index: usize) {
    apply(expected, original, index, SHARED, None);
}
