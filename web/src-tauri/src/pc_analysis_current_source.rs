//! Nine old PC requests matched to independent Java HTTP analysis responses.
//!
//! Each Java request uses the original PC parameters directly. Its decrypted
//! HTTP response is the source for the inner envelope; the enclosing PC
//! operation wrapper remains the project's own separately tested wrapper.
//! The prior Python capture and its reconstructed Java input are retained as
//! diagnostics, not used as the final expected Java payload.

use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::sync::OnceLock;

const OLD_SHA256: &str = "2bc380ef3334eebc32db9a3f0cd2b7f25f5a1090c376e79699164253ecfde110";
const SOURCE_SHA256: &str = "0589dc734767c9cb94a89da9bee7fbbd39d0e808e3ee626332ac258e54bcfd2a";
const RECORDER_SHA256: &str = "83c4723a451322f76fc976ba5f54c0ae2ff32b6df34ecef40628f8c2c8c7cd2e";
const JAVA_SHA256: &str = "2c4beb72aaf8eefe87434f1ca1b66164aa0855a56e76ea3081e3f8fd04661701";
const JAVA_RECORDER_SHA256: &str = "3732ed5ee447be19f94a819cf76cf3135d81971411d08e98b9d90e0fc2804539";
const JAVA_SUITE: &str = "pc-analysis-original-params-to-java";
const IDS: [&str; 9] = [
    "actual-factory-default/egypt-calendar/absent",
    "actual-factory-default/analysis-lab/False",
    "actual-factory-default/analysis-lab/True",
    "actual-factory-nondefault-custom-signed/egypt-calendar/absent",
    "actual-factory-nondefault-custom-signed/analysis-lab/False",
    "actual-factory-nondefault-custom-signed/analysis-lab/True",
    "actual-factory-all-39-backend-registry-choices/egypt-calendar/absent",
    "actual-factory-all-39-backend-registry-choices/analysis-lab/False",
    "actual-factory-all-39-backend-registry-choices/analysis-lab/True",
];

fn sha256_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn recording() -> &'static Value {
    static RECORDING: OnceLock<Value> = OnceLock::new();
    RECORDING.get_or_init(|| {
        let old = include_bytes!("../../../rust/server-rs/tests/endpoints/pc-operations.json.gz");
        let bytes = include_bytes!("../test-data/pc-analysis-current-source.json.gz");
        assert_eq!(sha256_hex(&old[..]), OLD_SHA256, "old PC fixture changed");
        assert_eq!(
            sha256_hex(&bytes[..]),
            SOURCE_SHA256,
            "reviewed Python recording changed"
        );
        let source: Value = serde_json::from_reader(flate2::read::GzDecoder::new(&bytes[..]))
            .expect("decode current PC analysis recording");
        assert_eq!(source["oldFixtureSha256"], OLD_SHA256);
        assert_eq!(source["recorderSha256"], RECORDER_SHA256);
        assert_eq!(
            source["git"]["head"],
            "1f86099610876ae7a4ba6d8c36840a483d57c916"
        );
        assert_eq!(source["swissephVersion"], "2.10.03");
        assert_eq!(
            source["sourceHashes"]["astropy/astrostudy/astroextra_parts/analysis.py"],
            "68f856cefede0cff0539683c66161e7e74918d92c3298b8bb3d61a47659f13c7"
        );
        let cases = source["cases"]
            .as_array()
            .expect("recorded PC analysis cases");
        assert_eq!(cases.len(), IDS.len());
        for (index, case) in cases.iter().enumerate() {
            assert_eq!(case["id"], IDS[index], "recorded source case order");
            assert_eq!(case["fixtureIndex"], json!(28 + index), "old case index");
        }
        source
    })
}

// The HTTP recorder stores the Fetch-delivered (possibly encrypted) body as
// standard base64. Verify its actual byte digest without decrypting or adding
// another runtime dependency. Only canonical, padded input is accepted.
fn decode_base64(text: &str) -> Vec<u8> {
    fn digit(value: u8) -> u8 {
        match value {
            b'A'..=b'Z' => value - b'A',
            b'a'..=b'z' => value - b'a' + 26,
            b'0'..=b'9' => value - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            _ => panic!("invalid base64 character in Java recording"),
        }
    }
    let bytes = text.as_bytes();
    assert_eq!(bytes.len() % 4, 0, "invalid base64 length");
    let mut output = Vec::with_capacity(bytes.len() / 4 * 3);
    for (i, chunk) in bytes.chunks_exact(4).enumerate() {
        let a = digit(chunk[0]);
        let b = digit(chunk[1]);
        output.push((a << 2) | (b >> 4));
        if chunk[2] == b'=' {
            assert!(chunk[3] == b'=' && i * 4 + 4 == bytes.len() && b & 15 == 0,
                "invalid base64 padding");
            continue;
        }
        let c = digit(chunk[2]);
        output.push((b << 4) | (c >> 2));
        if chunk[3] == b'=' {
            assert!(i * 4 + 4 == bytes.len() && c & 3 == 0, "invalid base64 padding");
            continue;
        }
        output.push((c << 6) | digit(chunk[3]));
    }
    output
}

// Compare decrypted text and the recorder's decoded JSON value in every field,
// including fields the PC endpoint comparator treats as volatile. Numbers
// must be identical as f64, without a tolerance or array reordering.
fn assert_same_payload(actual: &Value, expected: &Value, path: &str) {
    match (actual, expected) {
        (Value::Object(actual), Value::Object(expected)) => {
            assert_eq!(actual.len(), expected.len(), "{path}: object keys");
            for (key, value) in expected {
                assert_same_payload(actual.get(key).unwrap_or_else(|| panic!("{path}/{key}: missing")),
                    value, &format!("{path}/{key}"));
            }
        }
        (Value::Array(actual), Value::Array(expected)) => {
            assert_eq!(actual.len(), expected.len(), "{path}: array length");
            for (index, (a, b)) in actual.iter().zip(expected).enumerate() {
                assert_same_payload(a, b, &format!("{path}/{index}"));
            }
        }
        (Value::Number(a), Value::Number(b)) => {
            assert_eq!(a.as_f64(), b.as_f64(), "{path}: numeric value");
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}

fn java_recording() -> &'static Vec<Value> {
    static SOURCE: OnceLock<Vec<Value>> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let bytes = include_bytes!("../../../rust/xuanyu-contract/test-data/reference-final-jdn-pc-analysis-astrology.jsonl");
        assert_eq!(sha256_hex(&bytes[..]), JAVA_SHA256, "Java HTTP recording changed");
        let text = std::str::from_utf8(bytes).expect("Java JSONL is UTF-8");
        let rows: Vec<Value> = text.lines().map(|line| serde_json::from_str(line).expect("Java JSONL event")).collect();
        assert_eq!(rows.len(), 77, "complete Java event count");
        let manifest = &rows[0];
        let completion = &rows[rows.len() - 1];
        assert_eq!(manifest["event"], "manifest");
        assert_eq!(manifest["format"], "horosa-reference-final-jsonl-v1");
        assert_eq!(manifest["recorderSha256"], JAVA_RECORDER_SHA256);
        assert_eq!(manifest["inputHashes"]["rust/server-rs/tests/endpoints/pc-operations.json.gz"], OLD_SHA256);
        assert_eq!(manifest["planned"], json!({"total":25,"jdn":13,"pcAnalysis":9,"astrology":3}));
        assert_eq!(manifest["sourceBuildVerified"], false);
        assert_eq!(manifest["processArtifactIdentityVerified"], false);
        assert_eq!(manifest["referenceSnapshotBefore"]["head"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
        assert_eq!(completion["event"], "completion");
        assert_eq!(completion["complete"], true);
        assert_eq!(completion["referenceSnapshotUnchanged"], true);
        for key in ["planned", "started", "responded", "decoded"] {
            assert_eq!(completion[key], 25, "incomplete Java recording: {key}");
        }
        assert_eq!(completion["errors"], 0);
        assert_eq!(manifest["referenceSnapshotBefore"], completion["referenceSnapshotAfter"]);
        let planned: Vec<_> = manifest["cases"].as_array().expect("Java plan").iter()
            .filter(|case| case["suite"] == JAVA_SUITE).collect();
        assert_eq!(planned.len(), IDS.len(), "Java analysis case count");
        let mut results = Vec::with_capacity(IDS.len());
        for (index, id) in IDS.iter().enumerate() {
            let plan = planned[index];
            assert_eq!(plan["id"], *id, "Java case order");
            let events: Vec<_> = rows.iter().filter(|row| row["suite"] == JAVA_SUITE && row["id"] == *id).collect();
            assert_eq!(events.len(), 3, "missing or duplicate Java events: {id}");
            assert_eq!(events[0]["event"], "request-start");
            assert_eq!(events[1]["event"], "response");
            assert_eq!(events[2]["event"], "decoded");
            assert_eq!(events[0]["request"], plan["request"], "recorded request changed: {id}");
            assert_eq!(plan["request"]["method"], "POST");
            assert_eq!(plan["request"]["endpoint"], "/astroextra/analysis");
            assert_eq!(plan["original"]["method"], "POST");
            assert_eq!(plan["original"]["path"], "/api/v1/pc/operations");
            assert_eq!(plan["request"]["body"], plan["original"]["body"]["params"],
                "Java request must be the original PC params: {id}");
            let body: Value = serde_json::from_str(plan["request"]["bodyText"].as_str().unwrap())
                .expect("decode recorded Java request body");
            assert_same_payload(&body, &plan["request"]["body"], &format!("{id}/request"));
            assert_eq!(events[1]["httpStatus"], 200, "Java HTTP status: {id}");
            assert_eq!(events[1]["bodyByteSemantics"], "Fetch-delivered body after HTTP content decoding");
            let raw = decode_base64(events[1]["rawBodyBase64"].as_str().expect("Java raw body"));
            assert_eq!(sha256_hex(&raw), events[1]["rawBodySha256"].as_str().expect("Java body digest"),
                "Java raw body hash: {id}");
            assert!(events[2]["decodeError"].is_null(), "Java decode error: {id}");
            let parsed: Value = serde_json::from_str(events[2]["decodedText"].as_str().expect("Java decoded text"))
                .expect("parse actual Java payload");
            assert_same_payload(&parsed, &events[2]["decodedJson"], &format!("{id}/decoded"));
            assert_eq!(parsed["ResultCode"], 0, "Java ResultCode: {id}");
            assert!(parsed["Result"].is_object(), "missing Java Result: {id}");
            results.push(json!({"id": id, "original": plan["original"], "response": parsed}));
        }
        results
    })
}

/// Use the old PC wrapper and the actually recorded current Java inner payload.
/// The original BFF and Python fixtures remain independent diagnostic inputs.
pub(super) fn expected(old_case: &Value) -> Value {
    let id = old_case["id"].as_str().expect("old PC case id");
    let index = IDS
        .iter()
        .position(|value| *value == id)
        .expect("unreviewed PC analysis case");
    let source = &recording()["cases"][index];
    assert_eq!(old_case["status"], 200, "old PC source status: {id}");
    assert_eq!(
        old_case["request"]["body"], source["oldRequestBody"],
        "old PC request changed: {id}"
    );
    assert_eq!(
        source["directPythonRequest"], old_case["request"]["body"]["params"],
        "direct Python input: {id}"
    );
    assert_eq!(
        source["directPythonObservation"]["ok"], true,
        "direct source error: {id}"
    );
    assert_eq!(
        source["javaForwardedPythonObservation"]["ok"], true,
        "forwarded source error: {id}"
    );

    let dropped_mode = matches!(index, 4 | 5 | 7 | 8);
    assert_eq!(
        source["droppedClientKeys"],
        if dropped_mode {
            json!(["fixedStarOrbMode"])
        } else {
            json!([])
        },
        "reviewed Java input projection: {id}"
    );
    let mut reconstructed = source["directPythonRequest"].clone();
    if dropped_mode {
        assert_eq!(
            reconstructed
                .as_object_mut()
                .expect("direct request object")
                .remove("fixedStarOrbMode"),
            Some(json!("byMagnitude")),
            "dropped key: {id}"
        );
    }
    assert_eq!(
        reconstructed, source["javaForwardedPythonRequestReconstructed"],
        "Java forwarding input: {id}"
    );
    assert_eq!(
        source["forwardedReusesIdenticalDirectObservation"], !dropped_mode,
        "source call identity: {id}"
    );

    let direct = &source["directPythonObservation"]["pythonResponse"];
    let forwarded = &source["javaForwardedPythonObservation"]["pythonResponse"];
    super::assert_pc_endpoint_source(direct, forwarded, &format!("{id}/direct-vs-forwarded"));

    let source_lot = forwarded
        .pointer("/extraLots/22")
        .expect("current Pars Eros row");
    assert_eq!(source_lot["id"], "Pars Eros", "current lot identity: {id}");
    let mut expected = old_case["response"].clone();
    let old_lot = expected
        .pointer_mut("/response/Result/extraLots/22")
        .expect("old Pars Eros row");
    assert_eq!(old_lot["id"], "Pars Eros", "old lot identity: {id}");
    if index < 6 {
        for field in ["lon", "sign", "signlon"] {
            let current = source_lot
                .get(field)
                .unwrap_or_else(|| panic!("missing current {id}/{field}"));
            let old = old_lot
                .get_mut(field)
                .unwrap_or_else(|| panic!("missing old {id}/{field}"));
            assert_ne!(
                &*old, current,
                "expected a reviewed source change: {id}/{field}"
            );
            *old = current.clone();
        }
    }
    // The full old tree, after these exact replacements, must equal the new
    // source tree under the existing endpoint comparator and tolerance.
    super::assert_pc_endpoint_source(
        &expected["response"]["Result"],
        forwarded,
        &format!("{id}/retained-full-source-response"),
    );
    let java = &java_recording()[index];
    assert_eq!(java["id"], id, "Java response identity");
    assert_eq!(java["original"], old_case["request"], "original PC request changed: {id}");
    expected["response"] = java["response"].clone();
    expected
}
