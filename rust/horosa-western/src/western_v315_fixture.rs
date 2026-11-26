//! Projections from the StarQue v3.15.0 Python source for the existing inputs.
use flate2::read::GzDecoder;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::sync::OnceLock;

pub(super) fn data() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| {
        let bytes = include_bytes!("../test-data/western-v315-reference.json.gz");
        let digest = Sha256::digest(bytes).iter().map(|byte| format!("{byte:02x}")).collect::<String>();
        assert_eq!(digest,
            "54568873d95f61ae28abc72532823612fc1ffcdb257ff110fd9ddde7001b1c91");
        let fixture: Value = serde_json::from_reader(GzDecoder::new(&bytes[..]))
            .expect("parse v3.15.0 Western reference projections");
        assert_eq!(fixture["meta"]["tagCommit"], "b4c252f0d8aa7844c2983baf4bc727f72e2670fc");
        assert_eq!(fixture["meta"]["swissephVersion"], "2.10.03");
        fixture
    })
}
