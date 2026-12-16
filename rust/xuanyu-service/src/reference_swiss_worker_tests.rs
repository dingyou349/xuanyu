//! Replay ordered Swiss calls from the reference service's default pool and its single-worker diagnostics.
use super::*;
use std::io::Read;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct WorkerFixture {
    version: u8,
    reference_revision: String,
    coverage_sha256: String,
    sequences: BTreeMap<String, WorkerSequence>,
    default_pool: BTreeMap<String, WorkerSequence>,
    pairs: BTreeMap<String, WorkerPair>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct WorkerPair {
    worker_identity_sha256: String,
    captures: [WorkerSequence; 2],
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct WorkerSequence {
    sha256: String,
    coverage_sha256: String,
    meta: CaptureMeta,
    cases: Vec<WorkerCase>,
}

#[derive(Deserialize)]
struct WorkerCase {
    #[serde(flatten)]
    recorded: CapturedRow,
    route: String,
    comparison: Value,
}

fn worker_release() -> Value {
    let bytes = include_bytes!("../test-data/v3161-swiss-worker-release.json");
    let release: Value = serde_json::from_slice(bytes).unwrap();
    assert_eq!(release["version"], 1);
    assert_eq!(release["referenceRevision"], "3ce47211ae9a433cc4a621d9c0496c980a8a4750");
    assert_eq!(release["sourceReports"].as_object().unwrap().len(), 10);
    release
}

fn ordered_fixture(bytes: &[u8], pin: &str) -> Value {
    let release = worker_release();
    let mut body = Vec::new();
    GzDecoder::new(bytes).read_to_end(&mut body).unwrap();
    assert_eq!(hex_sha(&body), release[pin].as_str().unwrap());
    let fixture: Value = serde_json::from_slice(&body).unwrap();
    for field in ["referenceRevision", "pythonPackageSha256", "javaPackageProofSha256"] {
        assert_eq!(fixture[field], release[field]);
    }
    fixture
}

fn verified_worker_fixture(release: &Value) -> WorkerFixture {
    let bytes = include_bytes!("../test-data/v3161-raw-swiss-workers.json.gz");
    let mut body = Vec::new();
    GzDecoder::new(&bytes[..]).read_to_end(&mut body).unwrap();
    assert_eq!(
        hex_sha(&body),
        release["rawSwissFixtureDecodedSha256"].as_str().unwrap()
    );
    let fixture: WorkerFixture = serde_json::from_slice(&body).unwrap();
    assert_eq!(fixture.version, 1);
    assert_eq!(
        fixture.reference_revision,
        release["referenceRevision"].as_str().unwrap()
    );
    assert_eq!(
        fixture.coverage_sha256,
        release["coverageSha256"].as_str().unwrap()
    );
    fixture
}

fn validate_capture(
    capture: &WorkerSequence,
    receipt: &Value,
    fixture: &WorkerFixture,
    kind: &str,
) {
    assert!(!capture.cases.is_empty());
    assert_eq!(capture.cases.len() as u64, receipt["caseCount"].as_u64().unwrap());
    assert_eq!(capture.sha256, receipt["sha256"].as_str().unwrap());
    assert_eq!(
        capture.coverage_sha256,
        receipt["fullCoverage"]["sha256"]
            .as_str()
            .unwrap_or(&fixture.coverage_sha256)
    );
    validate_recording(
        &capture.meta,
        &fixture.reference_revision,
        kind,
        capture.cases.len(),
    );
}

// Java starts with four OnlyFourColumns samples. The observed calendar
// calls advance the shared worker queue before the first recorded request.
async fn replay_startup(app: &axum::Router, contract: bool) {
    let release = worker_release();
    let startup = release["startupRequests"].as_array().unwrap();
    assert_eq!(startup.len(), 20);
    for (index, row) in startup.iter().enumerate() {
        let route = row[0].as_str().unwrap();
        let action = ["nongli", "nongli", "year", "birth", "birth"][index % 5];
        assert_eq!(route, format!("jieqi/python/{action}"));
        let params = &row[1];
        let (status, body) = if contract {
            let result = xuanyu_contract::reference_techniques::dispatch(route, params).unwrap();
            xuanyu_contract::reference_techniques::envelope(route, result)
        } else {
            let input = serde_json::to_string(params).unwrap();
            let (status, body) = protocol_fixture::post_recorded_request(app, route, &input, false).await;
            (status.as_u16(), body)
        };
        assert_eq!(status, 200, "startup {route}: {body}");
        assert_eq!(body["ResultCode"], 0, "startup {route}: {body}");
        assert!(body["Result"].get("err").is_none(), "startup {route}: {body}");
    }
}

fn replay_worker_sequence(name: &str, captures: &[&WorkerSequence], first_gateway: bool, alternate: bool) {
    let mut failures = Vec::new();
    let runtime = tokio::runtime::Builder::new_current_thread()
        .max_blocking_threads(1)
        .enable_all()
        .build()
        .unwrap();
    runtime.block_on(async {
            let app = service::app();
            replay_startup(&app, false).await;
            for capture in captures {
                let kind = &capture.meta.source;
                for (index, case) in capture.cases.iter().enumerate() {
                    // Exercise shared state across transports as well as each
                    // individual response on both sides of the gateway.
                    let gateway = first_gateway ^ (alternate && index % 2 == 1);
                    let row = &case.recorded;
                    assert_eq!(row.id, format!("{:02}/{}", index + 1, row.case_id));
                    assert_eq!(hex_sha(row.request_text.as_bytes()), row.request_sha256);
                    assert_eq!(hex_sha(row.decoded_text.as_bytes()), row.decoded_sha256);
                    let bare = kind == "python-direct" && case.comparison["candidatePointer"] == "/Result";
                    assert_eq!(
                        case.comparison,
                        json!({"mode":"full-json","referencePointer":"",
                            "candidatePointer":if bare {"/Result"} else {""}, "numericPolicy":"exact",
                            "excludedPointers":[], "arrayOrder":"preserve"})
                    );
                    let recorded: Value = serde_json::from_str(&row.decoded_text).unwrap();
                    let expected = if bare { json!({"ResultCode":0,"Result":recorded}) } else { recorded };
                    let (status, actual) = protocol_fixture::post_recorded_request(
                        &app, &case.route, &row.request_text, gateway
                    ).await;
                    let label = format!("{name} {kind} {} gateway={gateway}", row.id);
                    if status.as_u16() != row.http_status {
                        failures.push(format!("{label} expected HTTP {}, got {status}", row.http_status));
                    }
                    if let Some(diff) = difference(&expected, &actual, "") {
                        failures.push(format!("{label} {diff}"));
                    }
                }
            }
        });
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

fn run_worker_groups(test: &str, groups: Vec<(&str, Vec<&WorkerSequence>)>, single_worker: bool) {
    // Native interpolation belongs to the worker, while flatlib and phasis also
    // cache values in the process. Give each recorded worker and transport both.
    const CHILD: &str = "XUANYU_TEST_SWISS_REPLAY";
    let selected = std::env::var(CHILD).ok();
    let module = module_path!().split_once("::").unwrap().1;
    let exact_test = format!("{module}::{test}");
    let mut failures = Vec::new();
    for (name, captures) in groups {
        let count = captures
            .iter()
            .map(|capture| capture.cases.len())
            .sum::<usize>();
        for gateway in [false, true] {
            let key = format!("{name}/{}", if gateway { "gateway" } else { "direct" });
            let receipt = format!("verified {count} HTTP responses on {key}");
            if let Some(selected) = &selected {
                if *selected == key {
                    replay_worker_sequence(name, &captures, gateway, !single_worker);
                    println!("{receipt}");
                    return;
                }
                continue;
            }
            let mut child = std::process::Command::new(std::env::current_exe().unwrap());
            if single_worker {
                child.env("XUANYU_REFERENCE_PYTHON_WORKERS", "1");
            } else {
                child.env_remove("XUANYU_REFERENCE_PYTHON_WORKERS");
            }
            let output = child.args(["--exact", &exact_test, "--nocapture"])
                .env(CHILD, &key)
                .output()
                .expect("start isolated reference replay");
            let stdout = String::from_utf8_lossy(&output.stdout);
            if !output.status.success() || !stdout.lines().any(|line| line == receipt) {
                failures.push(format!(
                    "{key}: {stdout}\n{}",
                    String::from_utf8_lossy(&output.stderr)
                ));
            }
        }
    }
    assert!(selected.is_none(), "unknown reference worker {selected:?}");
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

#[test]
fn raw_swiss_worker_sequences_match_complete_reference_responses() {
    let release = worker_release();
    let fixture = verified_worker_fixture(&release);
    assert_eq!(fixture.sequences.len(), 4);
    assert_eq!(
        release["rawSwissWorkerSequences"]
            .as_object()
            .unwrap()
            .len(),
        fixture.sequences.len()
    );
    let mut groups = Vec::new();
    for (name, kind, first, count) in [
        (
            "pythonQizhengFirst",
            "python-direct",
            Some("/qizhengelection/pan"),
            7,
        ),
        (
            "pythonBabylonFirst",
            "python-direct",
            Some("/astroextra/babylontables"),
            7,
        ),
        (
            "javaBabylonFirst",
            "java-direct",
            Some("/astroextra/babylontables"),
            4,
        ),
        (
            "pythonReviewedCoverage",
            "python-direct",
            None,
            59,
        ),
    ] {
        let capture = &fixture.sequences[name];
        let receipt = &release["rawSwissWorkerSequences"][name];
        validate_capture(capture, receipt, &fixture, kind);
        assert_eq!(capture.cases.len(), count);
        if let Some(first) = first {
            let initial = &capture.cases[0].recorded;
            let repeated = &capture.cases[1].recorded;
            assert_eq!(initial.endpoint, first);
            assert_eq!(repeated.endpoint, first);
            assert_eq!(initial.request_text, repeated.request_text);
        }

        groups.push((name, vec![capture]));
    }
    run_worker_groups(
        "raw_swiss_worker_sequences_match_complete_reference_responses",
        groups,
        true,
    );
}

#[test]
fn paired_swiss_worker_sequences_match_complete_reference_responses() {
    let release = worker_release();
    let fixture = verified_worker_fixture(&release);
    let receipts = release["pairedSwissWorkerRecordings"].as_object().unwrap();
    assert!(!receipts.is_empty());
    assert_eq!(fixture.pairs.len(), receipts.len());
    let mut groups = Vec::new();
    for (name, pair) in &fixture.pairs {
        let [python, java] = &pair.captures;
        assert_eq!(pair.worker_identity_sha256.len(), 64);
        for (capture, kind) in [(python, "python-direct"), (java, "java-direct")] {
            validate_capture(capture, &receipts[name][kind], &fixture, kind);
        }
        // Java forwarded to the same Python worker after the Python-only capture.
        groups.push((name.as_str(), vec![python, java]));
    }
    run_worker_groups(
        "paired_swiss_worker_sequences_match_complete_reference_responses",
        groups,
        true,
    );
}

#[test]
fn default_swiss_worker_sequences_match_complete_reference_responses() {
    let release = worker_release();
    assert_eq!(release["defaultSwissWorkerConfig"]["count"], crate::reference_techniques::SOURCE_WORKERS.get());
    let fixture = verified_worker_fixture(&release);
    let receipts = release["defaultSwissWorkerSequences"].as_object().unwrap();
    assert!(!receipts.is_empty());
    assert_eq!(fixture.default_pool.len(), receipts.len());
    let mut groups = Vec::new();
    for (name, sequence) in &fixture.default_pool {
        validate_capture(sequence, &receipts[name], &fixture, &sequence.meta.source);
        groups.push((name.as_str(), vec![sequence]));
    }
    run_worker_groups("default_swiss_worker_sequences_match_complete_reference_responses", groups, false);
}

#[test]
fn java_divisional_calendar_forwarding_preserves_worker_rotation() {
    const CHILD: &str = "XUANYU_TEST_DIVISIONAL_WORKER_ROTATION";
    if std::env::var_os(CHILD).is_none() {
        let module = module_path!().split_once("::").unwrap().1;
        let output = std::process::Command::new(std::env::current_exe().unwrap())
            .args([
                "--exact",
                &format!("{module}::java_divisional_calendar_forwarding_preserves_worker_rotation"),
                "--nocapture",
            ])
            .env(CHILD, "1")
            .env_remove("XUANYU_REFERENCE_PYTHON_WORKERS")
            .output()
            .unwrap();
        let stdout = String::from_utf8_lossy(&output.stdout);
        assert!(
            output.status.success() && stdout.contains("verified divisional worker rotation"),
            "{stdout}\n{}",
            String::from_utf8_lossy(&output.stderr),
        );
        return;
    }

    let fixture = ordered_fixture(
        include_bytes!("../test-data/v3161-java-divisional-worker.json.gz"),
        "divisionalDecodedSha256",
    );
    let rows = fixture["cases"].as_array().unwrap();
    assert_eq!(rows.len(), 27);
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap();
    runtime.block_on(async {
        let app = service::app();
        replay_startup(&app, false).await;
        for (index, row) in rows.iter().enumerate() {
            let route = row["route"].as_str().unwrap();
            let request = row["requestText"].as_str().unwrap();
            let reference = row["decodedText"].as_str().unwrap();
            assert_eq!(hex_sha(request.as_bytes()), row["requestSha256"]);
            assert_eq!(hex_sha(reference.as_bytes()), row["decodedSha256"]);
            let expected = serde_json::from_str(reference).unwrap();
            let (status, result) = protocol_fixture::post_recorded_request(&app, route, request, true).await;
            assert_eq!(u64::from(status.as_u16()), row["httpStatus"].as_u64().unwrap());
            let actual = if route == "reference/python/chart" { &result["Result"] } else { &result };
            if let Some(diff) = difference(&expected, actual, "") {
                panic!("request {} {route}: {diff}", index + 1);
            }
        }
    });
    println!("verified divisional worker rotation");
}

#[test]
fn java_forwarding_sequences_match_complete_reference_responses() {
    const CHILD: &str = "XUANYU_TEST_JAVA_FORWARD_SEQUENCE";
    let fixture = ordered_fixture(
        include_bytes!("../test-data/v3161-java-forwarded-workers.json.gz"),
        "forwardedDecodedSha256",
    );
    let sequences = fixture["sequences"].as_object().unwrap();
    assert_eq!(sequences.len(), 2);
    let Ok(selection) = std::env::var(CHILD) else {
        let module = module_path!().split_once("::").unwrap().1;
        for name in sequences.keys() {
            for transport in ["direct", "gateway", "contract", "pc"] {
                let selection = format!("{transport}/{name}");
                let output = std::process::Command::new(std::env::current_exe().unwrap())
                    .args([
                        "--exact",
                        &format!("{module}::java_forwarding_sequences_match_complete_reference_responses"),
                        "--nocapture",
                    ])
                    .env(CHILD, &selection)
                    .env_remove("XUANYU_REFERENCE_PYTHON_WORKERS")
                    .output()
                    .unwrap();
                let stdout = String::from_utf8_lossy(&output.stdout);
                assert!(
                    output.status.success() && stdout.contains(&format!("verified {selection}")),
                    "{selection}: {stdout}\n{}",
                    String::from_utf8_lossy(&output.stderr)
                );
            }
        }
        return;
    };
    let (transport, name) = selection.split_once('/').unwrap();
    let rows = sequences[name].as_array().unwrap();
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap();
    runtime.block_on(async {
        let app = service::app();
        replay_startup(&app, transport == "contract").await;
        for (index, row) in rows.iter().enumerate() {
            let route = row["route"].as_str().unwrap();
            let input = row["requestText"].as_str().unwrap();
            let reference = row["decodedText"].as_str().unwrap();
            assert_eq!(hex_sha(input.as_bytes()), row["requestSha256"]);
            assert_eq!(hex_sha(reference.as_bytes()), row["decodedSha256"]);
            let expected: Value = serde_json::from_str(reference).unwrap();
            let case_id = row["caseId"].as_str().unwrap();
            let pc_chart = transport == "pc" && route == "reference/java/chart"
                && (case_id.ends_with("/actual-factory-nondefault-custom-signed")
                    || case_id.ends_with("/actual-marked-record-default-reset"));
            let (code, actual) = match transport {
                "pc" if pc_chart => {
                    let body = format!(r#"{{"version":1,"operation":"astro.chart","params":{input}}}"#);
                    let (status, envelope) = protocol_fixture::post_recorded_request(
                        &app, "pc/operations", &body, false,
                    ).await;
                    assert_eq!(envelope["version"], 1);
                    assert_eq!(envelope["operation"], "astro.chart");
                    assert_eq!(envelope["coreVersion"], "xuanyu-rust-pc-0.3");
                    let params: Value = serde_json::from_str(input).unwrap();
                    assert!(difference(&params, &envelope["input"], "").is_none());
                    assert!(chrono::DateTime::parse_from_rfc3339(envelope["receivedAt"].as_str().unwrap()).is_ok());
                    (status.as_u16(), envelope["response"].clone())
                }
                "direct" | "gateway" | "pc" => {
                    let (status, body) = protocol_fixture::post_recorded_request(
                        &app, route, input, transport != "direct",
                    ).await;
                    (status.as_u16(), body)
                }
                "contract" => {
                    let params: Value = serde_json::from_str(input).unwrap();
                    let result = xuanyu_contract::reference_techniques::dispatch(route, &params).unwrap();
                    xuanyu_contract::reference_techniques::envelope(route, result)
                }
                _ => panic!("unknown Java forwarding test transport {transport}"),
            };
            assert_eq!(u64::from(code), row["httpStatus"].as_u64().unwrap());
            let result = if route == "reference/python/chart" { &actual["Result"] } else { &actual };
            if let Some(diff) = difference(&expected, result, "") {
                panic!("{name} {} {}: {diff}", index + 1, row["caseId"]);
            }
        }
    });
    println!("verified {selection}");
}
