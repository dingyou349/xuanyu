//! Current Java /chart fields that changed after the historical reference captures.
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::sync::OnceLock;

pub fn apply(expected: &mut Value, id: &str, java_request: &Value) {
    static FIXTURE: OnceLock<Value> = OnceLock::new();
    let fixture = FIXTURE.get_or_init(|| {
        let bytes = include_bytes!("../../test-data/historical-astrology-current-declination.json");
        assert_eq!(format!("{:x}", Sha256::digest(bytes)),
            "81786f28e6e46c76f50897e77435f96cf150a30d734c2c0bddf2fa1a05fc5511");
        serde_json::from_slice(bytes).expect("current historical chart recording")
    });
    let cases = fixture["cases"].as_object().unwrap();
    assert_eq!(cases.len(), 14);
    let entry = &cases[id];
    assert_eq!(entry["httpStatus"], 200, "{id}");
    assert_eq!(entry["resultCode"], 0, "{id}");
    assert_eq!(&serde_json::from_str::<Value>(entry["requestText"].as_str().unwrap()).unwrap(), java_request, "{id}");
    assert_eq!(expected["params"]["pdSyncRev"], "pd_method_sync_v28", "old chart version: {id}");
    assert_eq!(entry["pdSyncRev"], "pd_method_sync_v29", "current chart version: {id}");
    assert!(expected["declParallel"].is_object(), "old groups: {id}");
    assert!(entry["declParallel"].is_object(), "current groups: {id}");
    expected["params"]["pdSyncRev"] = entry["pdSyncRev"].clone();
    expected["declParallel"] = entry["declParallel"].clone();
}
