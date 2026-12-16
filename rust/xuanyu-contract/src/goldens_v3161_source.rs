//! Independently recorded live Horosa v3.16.1 (`3ce47211`) Java and Python
//! service outputs applied as a verified test-only overlay over immutable
//! historical BFF fixtures (zero candidate Rust output ever mixed in).
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::BTreeSet;
use std::sync::OnceLock;

const OVERLAY_SHA256: &str = "a9f8eb4f9a89d2c5331af679d93a5a8297a782835275603abc028e919dcef561";
const REFERENCE_COMMIT: &str = "3ce47211ae9a433cc4a621d9c0496c980a8a4750";

fn source() -> &'static Value {
    static SOURCE: OnceLock<Value> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let bytes = include_bytes!("../test-data/backend-bff-v3161-source.json.gz");
        assert_eq!(
            format!("{:x}", Sha256::digest(bytes)),
            OVERLAY_SHA256,
            "v3.16.1 live reference overlay digest changed"
        );
        let value: Value = serde_json::from_reader(flate2::read::GzDecoder::new(&bytes[..]))
            .expect("decode v3.16.1 live reference overlay");
        assert_eq!(value["format"], "horosa-v3161-bff-live-source-v1");
        assert_eq!(value["referenceCommit"], REFERENCE_COMMIT);
        assert_eq!(value["clockBasis"], "2026-10-23T00:00:00");
        value
    })
}

pub(super) fn apply(kind: &str, golden: &mut Value) -> bool {
    let fixture = source();
    let Some(entry) = fixture["kinds"].get(kind) else {
        return false;
    };
    let archived = std::fs::read(super::goldens_dir().join(format!("{kind}.json.gz")))
        .expect("read immutable archived golden fixture");
    let expected_sha = fixture["archivedFixtureSha256"][kind]
        .as_str()
        .expect("archived fixture sha256");
    assert_eq!(
        format!("{:x}", Sha256::digest(&archived)),
        expected_sha,
        "immutable archived golden fixture changed: {kind}"
    );
    let cases = golden["cases"].as_array_mut().expect("golden cases");
    let overlay_cases = entry["cases"].as_array().expect("v3.16.1 overlay cases");
    let mut seen = BTreeSet::new();
    for item in overlay_cases {
        let id = item["id"].as_str().expect("v3.16.1 case id");
        assert!(seen.insert(id), "duplicate v3.16.1 overlay case {kind}/{id}");
        let target = cases
            .iter_mut()
            .find(|c| c["id"].as_str() == Some(id))
            .unwrap_or_else(|| panic!("missing archived case {kind}/{id}"));
        assert_eq!(target["status"].as_i64(), Some(200), "non-200 case {kind}/{id}");
        let mut req_diffs = Vec::new();
        super::compare(&target["request"], &item["request"], "/request", &BTreeSet::new(), &mut req_diffs);
        assert!(req_diffs.is_empty(), "v3.16.1 request drift {kind}/{id}: {req_diffs:?}");
        target["response"]["result"] = item["result"].clone();
    }
    true
}
