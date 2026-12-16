//! Exact HTTP comparisons against a single reviewed reference release.
//! Disk-backed recordings avoid embedding these large responses in binaries.
use super::*;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, HashSet},
    fs,
    io::BufReader,
    path::Path,
};

#[path = "reference_swiss_worker_tests.rs"]
mod swiss_worker;

pub(super) fn active_release() -> Value {
    let release: Value = serde_json::from_str(include_str!(
        "../../../scripts/audit/manifests/backend-active-release.json"
    )).unwrap();
    assert_eq!(release["version"], 1);
    release
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CaptureMeta {
    reference_revision: String,
    complete: bool,
    faults: u64,
    source: String,
    source_unchanged: bool,
    runtime_unchanged: bool,
    inputs_unchanged: bool,
    case_count: usize,
    planned: usize,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CapturedRow {
    id: String,
    source_id: String,
    case_id: String,
    endpoint: String,
    request_text: String,
    request_sha256: String,
    decoded_text: String,
    decoded_sha256: String,
    http_status: u16,
}

#[derive(Deserialize)]
struct Capture {
    meta: CaptureMeta,
    cases: Vec<CapturedRow>,
}

fn validate_recording(meta: &CaptureMeta, revision: &str, kind: &str, count: usize) {
    assert_eq!(
        meta.reference_revision, revision,
        "reference revision drift"
    );
    assert_eq!(meta.source, kind);
    assert!(
        meta.complete && meta.source_unchanged && meta.runtime_unchanged && meta.inputs_unchanged
    );
    assert_eq!(meta.faults, 0);
    assert_eq!(meta.case_count, count);
    assert_eq!(meta.planned, count);
}

pub(super) fn hex_sha(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn read_pinned(root: &Path, path: &str, expected_sha: &str) -> Vec<u8> {
    let resolved = root
        .join(path)
        .canonicalize()
        .unwrap_or_else(|error| panic!("Missing reviewed reference artifact {path}: {error}"));
    assert!(
        resolved.starts_with(root.join("target/workspace-test-artifacts/backend-source-cases")),
        "recording must resolve under the fixed backend audit directory: {path}"
    );
    let bytes = fs::read(resolved).unwrap();
    assert_eq!(
        hex_sha(&bytes),
        expected_sha,
        "reference artifact hash for {path}"
    );
    bytes
}

#[test]
#[should_panic(expected = "reference revision drift")]
fn old_capture_is_rejected_before_calculation() {
    let meta = CaptureMeta {
        reference_revision: "previous-release".into(),
        complete: true,
        faults: 0,
        source: "java-direct".into(),
        source_unchanged: true,
        runtime_unchanged: true,
        inputs_unchanged: true,
        case_count: 1,
        planned: 1,
    };
    validate_recording(&meta, "reviewed-release", "java-direct", 1);
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Replay {
    ChartPredict,
    Map,
    LegacyMap,
}

pub(super) async fn replay(action: &str, expected_count: usize, mode: Replay) {
    let legacy = mode == Replay::LegacyMap;
    let (label, selector, diagnostics_path) = match mode {
        Replay::ChartPredict => (
            "Chart/predict",
            "XUANYU_CHART_PREDICT_CASE",
            "XUANYU_CHART_PREDICT_DIAGNOSTICS",
        ),
        Replay::Map => ("ACG", "XUANYU_ACG_CASE", "XUANYU_ACG_PROTOCOL_DIAGNOSTICS"),
        Replay::LegacyMap => (
            "ACG legacy",
            "XUANYU_ACG_CASE",
            "XUANYU_ACG_PROTOCOL_DIAGNOSTICS",
        ),
    };
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..").canonicalize().unwrap();
    let release = active_release();
    let revision = release["referenceRevision"].as_str().unwrap();
    let coverage_bytes = read_pinned(
        &root,
        release["coverage"].as_str().unwrap(),
        release["coverageSha256"].as_str().unwrap(),
    );
    let coverage: Value = serde_json::from_slice(&coverage_bytes).unwrap();
    assert_eq!(coverage["schemaVersion"], 1);
    let app = service::app();
    let mut checked = 0;
    let mut failures = Vec::new();
    let mut diagnostics = Vec::new();
    let started = std::time::Instant::now();
    let selected = std::env::var(selector).ok();
    let languages: &[&str] = if legacy && action == "location/acgevent" {
        &["java"]
    } else if legacy {
        &["python"]
    } else {
        &["python", "java"]
    };
    for &language in languages {
        let target = format!("reference/{language}/{action}");
        let kind = format!("{language}-direct");
        let endpoint = if language == "python" && action == "chart" {
            "/".into()
        } else {
            format!("/{action}")
        };
        let entries = coverage["entries"].as_array().unwrap();
        let mut selected_entries = entries
            .iter()
            .filter(|entry| entry["candidate"]["endpoint"] == target);
        let Some(entry) = selected_entries.next() else {
            // The original term-direction boundary is Python-only.
            assert_eq!((language, action), ("java", "predict/td"));
            continue;
        };
        assert!(
            selected_entries.next().is_none(),
            "ambiguous source for {target}"
        );
        assert_eq!(entry["referenceKind"], kind);
        assert_eq!(entry["referenceEndpoint"], endpoint);
        assert_eq!(entry["candidate"]["adapter"], "native-endpoint");
        let source_id = entry["sourceId"].as_str().unwrap();
        let expected_pointer = if language == "python" { "/Result" } else { "" };
        let mut rule = json!({"mode":"full-json","referencePointer":"","candidatePointer":expected_pointer,
            "numericPolicy":"exact","excludedPointers":[],"arrayOrder":"preserve"});
        if action == "predict/dice" {
            rule["sourceSets"] = json!("predict-dice-v1");
        }
        let mut shards: BTreeMap<&str, Vec<&Value>> = BTreeMap::new();
        let mut ids = HashSet::new();
        for item in entry["cases"].as_array().unwrap() {
            assert_eq!(
                item["comparison"], rule,
                "unreviewed comparison rule for {target}"
            );
            let id = item["id"].as_str().unwrap();
            assert!(ids.insert(id), "duplicate case ID for {target}: {id}");
            if selected.as_deref().is_some_and(|pick| pick != id) {
                continue;
            }
            // The remaining geometry cases exercise the reference endpoints, without
            // imposing another full map replay on the legacy consumer.
            if legacy
                && action == "location/acg"
                && !matches!(
                    id,
                    "acg/time-bool" | "acg/time-invalid" | "acg/ad-boolean" | "acg/ad-null"
                )
            {
                continue;
            }
            let part = &item["recording"];
            shards
                .entry(part["path"].as_str().unwrap())
                .or_default()
                .push(item);
        }
        for (path, mut items) in shards {
            items.sort_by_key(|item| item["recording"]["index"].as_u64().unwrap());
            let digest = items[0]["recording"]["sha256"].as_str().unwrap();
            let bytes = read_pinned(&root, path, digest);
            let capture: Capture = serde_json::from_reader(BufReader::with_capacity(
                1024 * 1024,
                GzDecoder::new(bytes.as_slice()),
            ))
            .unwrap();
            validate_recording(&capture.meta, revision, &kind, capture.cases.len());
            for item in items {
                let part = &item["recording"];
                let row = &capture.cases[part["index"].as_u64().unwrap() as usize];
                assert_eq!(part["sha256"], digest);
                assert_eq!(part["id"], row.id);
                assert_eq!(row.source_id, source_id);
                assert_eq!(item["id"], row.case_id);
                assert_eq!(row.endpoint, endpoint);
                assert_eq!(hex_sha(row.request_text.as_bytes()), row.request_sha256);
                assert_eq!(hex_sha(row.decoded_text.as_bytes()), row.decoded_sha256);
                let input: Value = serde_json::from_str(&row.request_text).unwrap();
                let recorded: Value = serde_json::from_str(&row.decoded_text).unwrap();
                let (expected, expected_status) = if legacy && language == "java" {
                    let mut expected = recorded.clone();
                    if expected["ResultCode"] == 0 {
                        expected["completeAcgAvailable"] = json!(false);
                    }
                    (Some(expected), row.http_status)
                } else if legacy && recorded["err"] == "param error" {
                    (None, StatusCode::BAD_REQUEST.as_u16())
                } else if legacy {
                    (
                        Some(
                            json!({"ResultCode":0,"Result":recorded,"completeAcgAvailable":false}),
                        ),
                        StatusCode::OK.as_u16(),
                    )
                } else if language == "python" {
                    (
                        Some(json!({"ResultCode":0,"Result":recorded})),
                        row.http_status,
                    )
                } else {
                    (Some(recorded), row.http_status)
                };
                checked += 1;
                eprintln!(
                    "{label} {action}: {checked}/{expected_count} {language} {}",
                    row.case_id
                );
                let gateway_target = if legacy { action } else { target.as_str() };
                let mut answers = Vec::with_capacity(if legacy { 1 } else { 2 });
                if !legacy {
                    answers.push(("http", post_on(&app, &target, &input).await));
                }
                answers.push((
                    "gateway",
                    post_on(
                        &app,
                        "predict/native",
                        &json!({"endpoint": gateway_target, "params": input}),
                    )
                    .await,
                ));
                for (transport, (status, actual)) in answers {
                    let problem = if status.as_u16() != expected_status {
                        Some(format!(
                            "expected HTTP {expected_status}, got {status} {}",
                            brief(&actual)
                        ))
                    } else if let Some(expected) = &expected {
                        if action == "predict/dice" {
                            let mut want = expected.clone();
                            let mut got = actual.clone();
                            source_protocol_cases::normalize_dice_source_sets(&mut want);
                            source_protocol_cases::normalize_dice_source_sets(&mut got);
                            difference(&want, &got, "")
                        } else {
                            difference(expected, &actual, "")
                        }
                    } else if actual["code"] != "INVALID_INPUT"
                        || actual["message"].as_str().is_none_or(str::is_empty)
                    {
                        Some(format!("invalid legacy error envelope {}", brief(&actual)))
                    } else {
                        None
                    };
                    if let Some(problem) = problem {
                        let failure = format!("{transport} {language} {} {problem}", row.case_id);
                        eprintln!("{label} difference: {failure}");
                        failures.push(failure);
                        if diagnostics.len() < 12
                            || transport == "http" && actual["Result"]["err"].is_string()
                        {
                            diagnostics.push(json!({"language":language,"id":row.case_id,"transport":transport,
                                "status":status.as_u16(),"request":input,"difference":problem,"actual":actual}));
                        }
                    }
                }
            }
        }
    }
    if let Ok(path) = std::env::var(diagnostics_path) {
        let path = std::path::Path::new(&path);
        let name = format!(
            "{}-{}{}.json",
            path.file_stem().unwrap().to_string_lossy(),
            if legacy { "legacy-" } else { "" },
            action.replace('/', "-")
        );
        std::fs::write(
            path.with_file_name(name),
            serde_json::to_vec(&diagnostics).unwrap(),
        )
        .unwrap();
    }
    let responses = checked * if legacy { 1 } else { 2 };
    eprintln!(
        "{label} {action}: {} differences / {responses} responses in {:.2}s",
        failures.len(),
        started.elapsed().as_secs_f64()
    );
    // Diagnostic selections cannot claim full-family acceptance.
    assert_eq!(checked, expected_count);
    assert!(
        failures.is_empty(),
        "{} differences / {responses} responses:\n{}",
        failures.len(),
        failures.join("\n")
    );
}
