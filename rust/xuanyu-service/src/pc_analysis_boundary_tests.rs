//! HTTP PC analysis must use Java forwarding while the direct native gateway
//! continues to expose the Python request semantics.
use axum::{
    body::Body,
    http::{header, Request, StatusCode},
};
use serde_json::{json, Value};
use tower::ServiceExt;

#[path = "pc_analysis_boundary_cases.rs"]
mod source;
#[path = "../../../web/src-tauri/src/pc_analysis_current_source.rs"]
mod pc_analysis_current_source;

// Same PC endpoint policy used by native tests and endpoint_goldens.rs.
fn assert_pc_endpoint_source(actual: &Value, expected: &Value, path: &str) {
    fn volatile(key: &str) -> bool {
        matches!(key, "receivedAt" | "coreVersion" | "timingMs" | "calculatedAt")
    }
    match (actual, expected) {
        (Value::Object(actual), Value::Object(expected)) => {
            let actual_len = actual.keys().filter(|key| !volatile(key)).count();
            let expected_len = expected.keys().filter(|key| !volatile(key)).count();
            assert_eq!(actual_len, expected_len, "{path}: object keys");
            for (key, expected_value) in expected.iter().filter(|(key, _)| !volatile(key)) {
                let actual_value = actual.get(key).unwrap_or_else(|| panic!("{path}/{key}: missing"));
                assert_pc_endpoint_source(actual_value, expected_value, &format!("{path}/{key}"));
            }
        }
        (Value::Array(actual), Value::Array(expected)) => {
            assert_eq!(actual.len(), expected.len(), "{path}: array length");
            for (i, (actual_value, expected_value)) in actual.iter().zip(expected).enumerate() {
                assert_pc_endpoint_source(actual_value, expected_value, &format!("{path}/{i}"));
            }
        }
        (Value::Number(actual), Value::Number(expected)) => {
            let actual = actual.as_f64().or_else(|| actual.to_string().parse().ok()).unwrap();
            let expected = expected.as_f64().or_else(|| expected.to_string().parse().ok()).unwrap();
            assert!(actual == expected || actual.to_bits().abs_diff(expected.to_bits()) <= 8
                || (actual - expected).abs() <= 1e-12 * expected.abs().max(1.0),
                "{path}: {actual} != {expected}");
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}

async fn post(path: &str, input: &Value) -> (StatusCode, Value) {
    let response = crate::app()
        .oneshot(
            Request::post(path)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(input.to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    let status = response.status();
    let bytes = axum::body::to_bytes(response.into_body(), 16 * 1024 * 1024)
        .await
        .unwrap();
    (
        status,
        serde_json::from_slice(&bytes).expect("JSON response"),
    )
}

#[tokio::test]
async fn pc_analysis_discards_java_unlisted_fixed_star_mode_while_python_keeps_it() {
    let sample = source::boundary();
    let (status, direct) = post(
        "/api/v1/predict/native",
        &json!({
            "endpoint": "astroextra/analysis", "params": sample.input,
        }),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "direct Python route: {direct}");
    assert_eq!(direct["ResultCode"], 0);
    assert_eq!(
        direct["Result"]["fixedStarHits"].as_array().unwrap().len(),
        44
    );
    source::assert_complete_source(&direct["Result"], &sample.direct_python, "direct-python");

    let (status, pc) = post(
        "/api/v1/pc/operations",
        &json!({
            "version": 1, "operation": "astro.analysis", "params": sample.input,
        }),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "PC Java projection: {pc}");
    assert_eq!(pc["response"]["ResultCode"], 0);
    assert_eq!(pc["operation"], "astro.analysis");
    assert_eq!(
        pc["input"], sample.input,
        "PC envelope echoes the original input"
    );
    assert_eq!(
        pc["response"]["Result"]["fixedStarHits"]
            .as_array()
            .unwrap()
            .len(),
        7,
        "Java controller must drop fixedStarOrbMode"
    );
    source::assert_complete_source(
        &pc["response"]["Result"],
        &sample.java_projection_python,
        "pc-java-projection",
    );
}

#[tokio::test]
async fn pc_reference_analysis_matches_all_nine_java_http_responses() {
    let bytes = include_bytes!("../../server-rs/tests/endpoints/pc-operations.json.gz");
    let original: Value = serde_json::from_reader(flate2::read::GzDecoder::new(&bytes[..]))
        .expect("decode old PC endpoint fixture");
    let cases: Vec<_> = original["cases"].as_array().unwrap().iter()
        .filter(|case| case["request"]["body"]["operation"] == "astro.analysis")
        .collect();
    assert_eq!(cases.len(), 9, "preserve all original PC analysis inputs");
    for case in cases {
        let id = case["id"].as_str().unwrap();
        assert_eq!(case["status"], 200, "{id} old PC status");
        let (status, actual) = post("/api/v1/pc/operations", &case["request"]["body"]).await;
        assert_eq!(status, StatusCode::OK, "{id} PC HTTP status");
        // Still verify both archived captures and the entire historical PC
        // wrapper. The new Java response uses the current aspect-orb policy.
        let mut expected = pc_analysis_current_source::expected(case);
        expected["response"] = crate::western_v3161::response(
            "pc-analysis", id, &case["request"]["body"]["params"],
        );
        assert_pc_endpoint_source(&actual, &expected, id);
    }
}
