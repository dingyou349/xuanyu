//! Original Java/Python HTTP results from 3ce47211. Reproduction instructions
//! and the exact request selection are in record_western_v3161.py.
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::sync::OnceLock;

pub fn digest(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|byte| format!("{byte:02x}")).collect()
}

fn recording(public: bool) -> &'static Value {
    static ENDPOINTS: OnceLock<Value> = OnceLock::new();
    static PUBLIC: OnceLock<Value> = OnceLock::new();
    let (cache, bytes, hash, count): (_, &[u8], _, _) = if public {
        (
            &PUBLIC,
            include_bytes!("../../test-data/western-public-v3161.json.gz"),
            "c0f558a2b64767ed719f5cf66f4304730ae9b04c8c95983b9d9f7b578894a108",
            24,
        )
    } else {
        (
            &ENDPOINTS,
            include_bytes!("../../test-data/western-input-v3161.json.gz"),
            "cf8d9275b87b078d329d1129fbaf971559d9a27e55d5678c2e141a24b8ac5e67",
            59,
        )
    };
    cache.get_or_init(|| {
        assert_eq!(digest(bytes), hash, "Western HTTP recording changed");
        let reader = std::io::BufReader::new(flate2::read::GzDecoder::new(bytes));
        let data: Value = serde_json::from_reader(reader).unwrap();
        let meta = &data["meta"];
        assert_eq!(meta["referenceRevision"], "3ce47211ae9a433cc4a621d9c0496c980a8a4750");
        assert_eq!(meta["complete"], true);
        assert_eq!(meta["faults"], 0);
        assert_eq!(meta["total"], count);
        assert_eq!(data["cases"].as_array().unwrap().len(), count);
        data
    })
}

pub fn row(group: &str, id: &str, input: &Value) -> &'static Value {
    let rows = recording(group == "public-zr")["cases"].as_array().unwrap();
    let mut matches = rows.iter().filter(|r| r["sourceId"] == group && r["caseId"] == id);
    let row = matches.next().unwrap_or_else(|| panic!("missing {group}/{id}"));
    assert!(matches.next().is_none(), "duplicate {group}/{id}");
    assert_eq!(row["kind"], if group == "python-zr" { "python-direct" } else { "java-direct" });
    assert_eq!(row["endpoint"], if group == "pc-analysis" { "/astroextra/analysis" } else { "/predict/zr" });
    assert_eq!(row["httpStatus"], 200);
    let request = row["requestText"].as_str().unwrap();
    assert_eq!(digest(request.as_bytes()), row["requestSha256"]);
    assert_eq!(&serde_json::from_str::<Value>(request).unwrap(), input, "{group}/{id}");
    row
}

pub fn response(group: &str, id: &str, input: &Value) -> Value {
    let row = row(group, id, input);
    let text = row["decodedText"].as_str().unwrap();
    assert_eq!(digest(text.as_bytes()), row["decodedSha256"]);
    let response: Value = serde_json::from_str(text).unwrap();
    if row["kind"] == "java-direct" {
        assert_eq!(response["ResultCode"], 0, "{group}/{id}");
        assert!(response["Result"].is_object());
    }
    response
}
