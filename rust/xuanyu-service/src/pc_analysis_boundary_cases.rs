//! Shared test-only source for the PC Java analysis forwarding boundary.
//!
//! Case 2 in the independent current Python fixture supplies
//! fixedStarOrbMode=byMagnitude; removing precisely that field gives case 0.
//! The current Java controller whitelist drops this field and its helper adds
//! only the analysis cache salt. Python directly consumes the field. These
//! Python captures establish the two algorithm outputs; no Java response was
//! recorded for this synthetic input.

use serde_json::Value;
use sha2::{Digest, Sha256};
use std::io::Read;
use std::sync::OnceLock;

pub(super) struct Boundary {
    pub input: Value,
    pub direct_python: Value,
    pub java_projection_python: Value,
}

fn sha256_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

pub(super) fn boundary() -> &'static Boundary {
    static SOURCE: OnceLock<Boundary> = OnceLock::new();
    SOURCE.get_or_init(|| {
        let bytes = include_bytes!(
            "../../../web/src-tauri/test-data/astroextra-current-source-oracle.json.gz"
        );
        let mut raw = Vec::new();
        flate2::read::GzDecoder::new(&bytes[..])
            .read_to_end(&mut raw)
            .expect("decode current Python AstroExtra fixture");
        assert_eq!(
            sha256_hex(&raw),
            "b16c1933aa87bb58d0a6a5acc5f47940bafff79e520f7a8c5098eb3a5de0283c",
            "reviewed current Python AstroExtra fixture changed"
        );
        let fixture: Value = serde_json::from_slice(&raw).expect("parse AstroExtra source");
        assert_eq!(fixture["roundDigits"], 9);
        let cases = fixture["analysis"]["cases"]
            .as_array()
            .expect("analysis cases");
        assert_eq!(cases.len(), 182);
        let base = &cases[0];
        let magnitude = &cases[2];
        assert_eq!(base["index"], 0);
        assert_eq!(base["variant"], "base");
        assert_eq!(magnitude["index"], 2);
        assert_eq!(magnitude["variant"], "byMagnitude");
        assert_eq!(magnitude["input"]["fixedStarOrbMode"], "byMagnitude");
        assert!(magnitude["input"].get("starOrbMode").is_none());
        let mut projected = magnitude["input"].clone();
        projected
            .as_object_mut()
            .unwrap()
            .remove("fixedStarOrbMode");
        assert_eq!(
            projected, base["input"],
            "only the Java-dropped field may differ"
        );
        assert_eq!(base["data"]["fixedStarHits"].as_array().unwrap().len(), 7);
        assert_eq!(
            magnitude["data"]["fixedStarHits"].as_array().unwrap().len(),
            44
        );
        Boundary {
            input: magnitude["input"].clone(),
            direct_python: magnitude["data"].clone(),
            java_projection_python: base["data"].clone(),
        }
    })
}

/// Complete JSON tree comparison at the existing nine-digit source tolerance.
pub(super) fn assert_complete_source(actual: &Value, expected: &Value, path: &str) {
    match (actual, expected) {
        (Value::Object(actual), Value::Object(expected)) => {
            assert_eq!(actual.len(), expected.len(), "{path}: object keys");
            for (key, want) in expected {
                assert_complete_source(
                    actual
                        .get(key)
                        .unwrap_or_else(|| panic!("{path}/{key}: missing")),
                    want,
                    &format!("{path}/{key}"),
                );
            }
        }
        (Value::Array(actual), Value::Array(expected)) => {
            assert_eq!(actual.len(), expected.len(), "{path}: array length");
            for (index, (got, want)) in actual.iter().zip(expected).enumerate() {
                assert_complete_source(got, want, &format!("{path}/{index}"));
            }
        }
        (Value::Number(actual), Value::Number(expected)) => {
            let got = actual.as_f64().expect("actual number");
            let want = expected.as_f64().expect("source number");
            let tolerance = 0.5 * 10f64.powi(-9) * 1.0001 + 1e-9;
            assert!((got - want).abs() <= tolerance, "{path}: {got} != {want}");
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}
