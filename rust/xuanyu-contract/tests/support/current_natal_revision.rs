//! Current Python natal revision for two original, hash-guarded requests.
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::sync::OnceLock;

pub fn recorded(id: &str, original: &[u8], python_request: &Value) -> &'static Value {
    static FIXTURE: OnceLock<Value> = OnceLock::new();
    let fixture = FIXTURE.get_or_init(|| {
        let bytes = include_bytes!("../../test-data/natal-current-revision-source.json.gz");
        assert_eq!(format!("{:x}", Sha256::digest(bytes)),
            "8bc0001e8f7b07e4fee39284669ddb9ef16b6a89b5756ebe1b6cc144534d13eb");
        serde_json::from_reader(flate2::read::GzDecoder::new(&bytes[..])).expect("current natal recording")
    });
    let case = &fixture[id];
    assert_eq!(case["httpStatus"], 200, "{id}");
    assert_eq!(case["oldFixtureSha256"], format!("{:x}", Sha256::digest(original)), "{id}");
    let request: Value = serde_json::from_str(case["requestText"].as_str().unwrap()).unwrap();
    assert_eq!(&request, python_request, "{id}");
    assert_eq!(case["pdSyncRev"], "pd_method_sync_v29", "{id}");
    &case["pdSyncRev"]
}
