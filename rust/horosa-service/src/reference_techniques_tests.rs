//! HTTP/native entry points use independent recordings from the reference
//! implementations. No expected value is derived from the Rust dispatch.
use crate as service;
use axum::{
    body::Body,
    http::{header, Method, Request, StatusCode},
};
use flate2::read::GzDecoder;
use serde_json::{json, Value};
use tower::ServiceExt;

#[path = "reference_protocol_cases.rs"]
mod source_protocol_cases;
#[path = "reference_jdn_final_cases.rs"]
mod jdn_final_cases;
#[path = "reference_acg_final_tests.rs"]
mod acg_final_tests;
#[path = "reference_chart_predict_final_tests.rs"]
mod chart_predict_final_tests;

fn decimal(number: &serde_json::Number) -> (bool, String, i64) {
    let text = number.to_string().to_ascii_lowercase();
    let (mantissa, exponent) = text.split_once('e').unwrap_or((&text, "0"));
    let places = mantissa.split_once('.').map_or(0, |(_, tail)| tail.len()) as i64;
    let mut digits = mantissa.trim_start_matches('-').replace('.', "").trim_start_matches('0').to_owned();
    if digits.is_empty() { return (false, "0".into(), 0); }
    let mut exponent = exponent.parse::<i64>().unwrap() - places;
    while digits.ends_with('0') { digits.pop(); exponent += 1; }
    (text.starts_with('-'), digits, exponent)
}
fn difference(expected: &Value, actual: &Value, path: &str) -> Option<String> {
    // Most captured subtrees already match exactly. Only build paths and
    // normalize decimal spellings when the JSON values themselves differ.
    if expected == actual { return None; }
    match (expected, actual) {
        (Value::Number(a), Value::Number(b)) if decimal(a) == decimal(b) => None,
        (Value::Array(a), Value::Array(b)) if a.len() == b.len() => a.iter().zip(b).enumerate()
            .find_map(|(index, (a, b))| difference(a, b, &format!("{path}/{index}"))),
        (Value::Object(a), Value::Object(b)) if a.len() == b.len() && a.keys().all(|key| b.contains_key(key)) => a.iter()
            .find_map(|(key, a)| difference(a, &b[key], &format!("{path}/{key}"))),
        (Value::Object(a), Value::Object(b)) => Some(format!("{path}: missing {:?}, extra {:?}",
            a.keys().filter(|key| !b.contains_key(*key)).collect::<Vec<_>>(),
            b.keys().filter(|key| !a.contains_key(*key)).collect::<Vec<_>>())),
        _ => Some(format!("{path}: expected {} actual {}", brief(expected), brief(actual))),
    }
}
fn brief(value: &Value) -> String {
    let text = value.to_string();
    if text.len() < 220 { text } else { format!("{}...", text.chars().take(180).collect::<String>()) }
}

fn read_recording(bytes: &[u8]) -> Value {
    // Serde asks its reader for one byte at a time. Buffer decompressed data
    // so the gzip decoder processes chunks from the larger reference captures.
    let reader = std::io::BufReader::with_capacity(1024 * 1024, GzDecoder::new(bytes));
    serde_json::from_reader(reader).unwrap()
}

#[tokio::test]
async fn astroextra_java_and_python_match_final_http_observations() {
    let mut problems = Vec::new();
    let mut checked = 0;
    let mut clock_observations = 0;
    let mut diagnostics = Vec::new();
    for (language, bytes) in [
        ("python", &include_bytes!("../../horosa-contract/test-data/technique-http-python-astroextra.json.gz")[..]),
        ("java", &include_bytes!("../../horosa-contract/test-data/technique-http-java-astroextra.json.gz")[..]),
        ("python", &include_bytes!("../../horosa-contract/test-data/technique-http-python-astroextra-fixed-target.json.gz")[..]),
        ("java", &include_bytes!("../../horosa-contract/test-data/technique-http-java-astroextra-fixed-target.json.gz")[..]),
        ("python", &include_bytes!("../../horosa-contract/test-data/technique-http-python-astroextra-details-fixed-target.json.gz")[..]),
        ("java", &include_bytes!("../../horosa-contract/test-data/technique-http-java-astroextra-details-fixed-target.json.gz")[..]),
        ("java", &include_bytes!("../../horosa-contract/test-data/backend-full-repair-java-final.json.gz")[..]),
    ] {
        let source = read_recording(bytes);
        assert_eq!(source["meta"]["complete"], true);
        assert_eq!(source["meta"]["faults"], 0);
        for row in source["cases"].as_array().unwrap() {
            if !row["endpoint"].as_str().unwrap().starts_with("/astroextra/") { continue; }
            let action = row["endpoint"].as_str().unwrap().rsplit('/').next().unwrap();
            // The original observations use the reference wall clock. Their
            // bytes remain intact; independently recorded fixed-target cases
            // below provide reproducible inputs for the complete comparison.
            if matches!(action, "bezzafigure" | "jayprofection" | "michon" | "neroman" | "timelords" | "chartdetails")
                && matches!(row["id"].as_str().unwrap(), id if id.ends_with("/default") || id.ends_with("/boundary")) {
                clock_observations += 1;
                continue;
            }
            let target = format!("astroextra/{language}/{action}");
            let input: Value = serde_json::from_str(row["requestText"].as_str().unwrap()).unwrap();
            let recorded: Value = serde_json::from_str(row["decodedText"].as_str().unwrap()).unwrap();
            let expected = if language == "python" { json!({"ResultCode":0,"Result":recorded}) } else { recorded };
            let (status, actual) = native(&target, &input).await;
            checked += 1;
            diagnostics.push(json!({"language":language,"id":row["id"],"request":input,"expected":expected,"actual":actual,"status":status.as_u16()}));
            if u64::from(status.as_u16()) != row["httpStatus"].as_u64().unwrap() {
                problems.push(format!("{language} {}: HTTP {status} {}", row["id"], brief(&actual)));
            } else if let Some(problem) = difference(&expected, &actual, "") {
                problems.push(format!("{language} {} {problem}", row["id"]));
            }
        }
    }
    if let Ok(path) = std::env::var("HOROSA_ASTROEXTRA_DIAGNOSTICS") {
        std::fs::write(path, serde_json::to_vec(&diagnostics).unwrap()).unwrap();
    }
    assert_eq!(clock_observations, 24);
    assert_eq!(checked, 402);
    assert!(problems.is_empty(), "{} failures / {checked} observations:\n{}", problems.len(), problems.join("\n"));
}

#[tokio::test]
async fn sky_and_relative_protocols_match_final_http_observations() {
    use source_protocol_cases::germany_current_source as germany_source;
    use source_protocol_cases::modern_relative_current_source::{apply_projection, case_changes, read_projections};
    const PYTHON: &str = "technique-http-python-sky-relative.json.gz";
    const JAVA: &str = "technique-http-java-sky-relative.json.gz";
    const PYTHON_BYTES: &[u8] = include_bytes!("../../horosa-contract/test-data/technique-http-python-sky-relative.json.gz");
    const JAVA_BYTES: &[u8] = include_bytes!("../../horosa-contract/test-data/technique-http-java-sky-relative.json.gz");
    let relative_projections = read_projections(
        "/modern/relative",
        include_bytes!("../../horosa-contract/test-data/backend-modern-relative-v315-protocol-projections.json.gz"),
        &[(PYTHON, PYTHON_BYTES, 38), (JAVA, JAVA_BYTES, 38)],
    );
    let germany_projections = read_projections(
        "/germany/midpoint",
        include_bytes!("../../horosa-contract/test-data/backend-germany-v315-sky-protocol-projections.json.gz"),
        &[(PYTHON, PYTHON_BYTES, 30), (JAVA, JAVA_BYTES, 30)],
    );
    let mut problems = Vec::new();
    let mut observations = 0;
    let mut diagnostics = Vec::new();
    for (language, fixture, bytes) in [
        ("python", PYTHON, PYTHON_BYTES),
        ("java", JAVA, JAVA_BYTES),
        ("java", "technique-http-java-sky-relative-required.json.gz", &include_bytes!("../../horosa-contract/test-data/technique-http-java-sky-relative-required.json.gz")[..]),
    ] {
        let source = read_recording(bytes);
        assert_eq!(source["meta"]["complete"], true);
        assert_eq!(source["meta"]["faults"], 0);
        for row in source["cases"].as_array().unwrap() {
            let original = row["endpoint"].as_str().unwrap().trim_start_matches('/');
            let target = format!("reference/{language}/{original}");
            let input: Value = serde_json::from_str(row["requestText"].as_str().unwrap()).unwrap();
            let recorded: Value = serde_json::from_str(row["decodedText"].as_str().unwrap()).unwrap();
            let mut expected = if language == "python" { json!({"ResultCode":0,"Result":recorded}) } else { recorded };
            let id = row["id"].as_str().unwrap();
            match original {
                "modern/relative" => apply_projection(&relative_projections, fixture, id, &input, &mut expected["Result"]),
                "germany/midpoint" => germany_source::apply_changes(
                    case_changes(&germany_projections, fixture, id, &input).as_array().expect("Germany source changes"),
                    &mut expected["Result"],
                ),
                "planetarium/state" => {
                    if let Some(timing) = expected.pointer_mut("/Result/meta/timingMs").and_then(Value::as_object_mut) {
                        timing.remove("total");
                    }
                }
                _ => {}
            }
            for (transport, (status, mut actual)) in [
                ("http", post(&target, &input).await),
                ("gateway", native(&target, &input).await),
            ] {
                if original == "planetarium/state" {
                    if let Some(timing) = actual.pointer_mut("/Result/meta/timingMs").and_then(Value::as_object_mut) {
                        timing.remove("total");
                    }
                }
                diagnostics.push(json!({"language":language,"id":row["id"],"transport":transport,"expected":expected,"actual":actual,"status":status.as_u16()}));
                if u64::from(status.as_u16()) != row["httpStatus"].as_u64().unwrap() {
                    problems.push(format!("{transport} {language} {}: HTTP {status}", row["id"]));
                } else if let Some(problem) = difference(&expected, &actual, "") {
                    problems.push(format!("{transport} {language} {} {problem}", row["id"]));
                }
            }
            observations += 1;
        }
    }
    if let Ok(path) = std::env::var("HOROSA_SKY_DIAGNOSTICS") {
        std::fs::write(path, serde_json::to_vec(&diagnostics).unwrap()).unwrap();
    }
    assert_eq!(observations, 295);
    assert!(problems.is_empty(), "{} failures / {} requests:\n{}", problems.len(), observations * 2, problems.join("\n"));
}

#[tokio::test]
async fn mancy_and_eastern_protocols_match_final_http_observations() {
    let app = service::app();
    let started = std::time::Instant::now();
    let diagnostic_filter = std::env::var("HOROSA_MANCY_ENDPOINT").ok();
    let mut previous_target = String::new();
    let mut problems = Vec::new();
    let mut observations = 0;
    let mut diagnostics = Vec::new();
    let mut random_observations = 0;
    let diagnostic_path = std::env::var("HOROSA_MANCY_DIAGNOSTICS").ok();
    if let Some(path) = &diagnostic_path {
        let parent = std::path::Path::new(path).parent().unwrap();
        assert!(parent.is_dir(), "mancy diagnostic directory does not exist: {}", parent.display());
    }
    for (language, bytes) in [
        ("python", &include_bytes!("../../horosa-contract/test-data/technique-http-python-mancy-final.json.gz")[..]),
        ("java", &include_bytes!("../../horosa-contract/test-data/technique-http-java-mancy-final.json.gz")[..]),
        ("python", &include_bytes!("../../horosa-contract/test-data/technique-http-python-mancy-options.json.gz")[..]),
        ("java", &include_bytes!("../../horosa-contract/test-data/technique-http-java-mancy-components.json.gz")[..]),
        ("python", &include_bytes!("../../horosa-contract/test-data/technique-http-python-mancy-controlled.json.gz")[..]),
        ("python", &include_bytes!("../../horosa-contract/test-data/technique-http-python-mancy-boundaries.json.gz")[..]),
    ] {
        eprintln!("mancy final: reading {language} recording, {} compressed bytes, {:.2}s", bytes.len(), started.elapsed().as_secs_f64());
        let source = read_recording(bytes);
        assert_eq!(source["meta"]["complete"], true);
        assert_eq!(source["meta"]["faults"], 0);
        for row in source["cases"].as_array().unwrap() {
            let original = row["endpoint"].as_str().unwrap().trim_start_matches('/');
            let target = format!("reference/{language}/{original}");
            if diagnostic_filter.as_ref().is_some_and(|filter| filter != &target) { continue; }
            if target != previous_target || observations % 25 == 0 || (original == "taiyi/pan" && row["id"].as_str().is_some_and(|id| id.ends_with("/root-options"))) {
                eprintln!("mancy final: {target} {} after {} observations, {:.2}s", row["id"], observations, started.elapsed().as_secs_f64());
                previous_target = target.clone();
            }
            let mut input: Value = serde_json::from_str(row["requestText"].as_str().unwrap()).unwrap();
            let expected: Value = serde_json::from_str(row["decodedText"].as_str().unwrap()).unwrap();
            if language == "python" && row["id"] == "jingjue-pan/invalid-field-types" {
                // The source supplied a random seed for this malformed seed.
                // Validate the random contract separately, then condition the
                // recorded full draw on its recorded seed. This is not counted
                // as a same-input deterministic observation.
                let (status, actual) = post_on(&app, &target, &input).await;
                assert_eq!(status, StatusCode::OK);
                assert_eq!(actual["ResultCode"], 0);
                let seed = actual["Result"]["seed"].as_i64().unwrap();
                assert!((0..=999_999_999).contains(&seed));
                input["seed"] = json!(seed);
                let (_, fixed) = post_on(&app, &target, &input).await;
                assert_eq!(difference(&actual, &fixed, ""), None);
                input["seed"] = expected["Result"]["seed"].clone();
                random_observations += 1;
            }
            for (transport, (status, actual)) in [
                ("http", post_on(&app, &target, &input).await),
                ("gateway", post_on(&app, "predict/native", &json!({"endpoint":target,"params":input})).await),
            ] {
                let problem = if u64::from(status.as_u16()) != row["httpStatus"].as_u64().unwrap() {
                    Some(format!("HTTP {status} {}", brief(&actual)))
                } else { difference(&expected, &actual, "") };
                if let Some(problem) = problem {
                    if diagnostic_path.is_some() {
                        diagnostics.push(json!({"language":language,"id":row["id"],"transport":transport,
                            "request":input,"difference":problem,"expected":expected,"actual":actual,"status":status.as_u16()}));
                    }
                    problems.push(format!("{transport} {language} {} {problem}", row["id"]));
                }
            }
            if !(language == "python" && row["id"] == "jingjue-pan/invalid-field-types") { observations += 1; }
        }
    }
    eprintln!("mancy final: {} differences / {} deterministic observations + {} random contracts, {:.2}s; diagnostic subset={}",
        problems.len(), observations, random_observations, started.elapsed().as_secs_f64(), diagnostic_filter.is_some());
    if let Some(path) = diagnostic_path {
        std::fs::write(path, serde_json::to_vec(&diagnostics).unwrap()).unwrap();
    }
    // An environment filter is diagnostic only and cannot satisfy this full
    // acceptance test, even if every selected observation matches.
    assert_eq!(observations, 1226);
    assert_eq!(random_observations, 1);
    assert!(problems.is_empty(), "{} failures / {} requests:\n{}", problems.len(), (observations + random_observations) * 2, problems.join("\n"));
}

#[tokio::test]
async fn election_scan_protocols_match_final_http_observations() {
    let app = service::app();
    let mut cases = Vec::new();
    for (bytes, count) in [
        (&include_bytes!("../../horosa-contract/test-data/technique-http-python-scans-final.json.gz")[..], 657),
        (&include_bytes!("../../horosa-contract/test-data/technique-http-python-scans-historical-types.json.gz")[..], 84),
    ] {
        let source = read_recording(bytes);
        assert_eq!(source["meta"]["complete"], true);
        assert_eq!(source["meta"]["faults"], 0);
        assert_eq!(source["meta"]["sourceUnchanged"], true);
        assert_eq!(source["meta"]["runtimeUnchanged"], true);
        assert_eq!(source["meta"]["inputsUnchanged"], true);
        assert_eq!(source["cases"].as_array().unwrap().len(), count);
        cases.extend(source["cases"].as_array().unwrap().iter().cloned());
    }
    let mut problems = Vec::new();
    let mut diagnostics = Vec::new();
    let mut qizheng_cases = 0;
    for (index, row) in cases.iter().enumerate() {
        let original = row["endpoint"].as_str().unwrap().trim_start_matches('/');
        let target = format!("reference/python/{original}");
        if index % 25 == 0 {
            eprintln!("scan final: {index}/{} {}", cases.len(), row["id"]);
        }
        let input: Value = serde_json::from_str(row["requestText"].as_str().unwrap()).unwrap();
        let expected: Value = serde_json::from_str(row["decodedText"].as_str().unwrap()).unwrap();
        let mut responses = vec![
            ("http", post_on(&app, &target, &input).await),
            ("gateway", post_on(&app, "predict/native", &json!({"endpoint":target,"params":input})).await),
            ("web proxy", post_on(&app, "predict/native", &json!({"endpoint":original,"params":input})).await),
        ];
        if original.starts_with("qizhengelectionscan/") {
            qizheng_cases += 1;
            responses.push(("short http", post_on(&app, original, &input).await));
        }
        for (transport, (status, actual)) in responses {
            let problem = if u64::from(status.as_u16()) != row["httpStatus"].as_u64().unwrap() {
                Some(format!("HTTP {status} {}", brief(&actual)))
            } else { difference(&expected, &actual, "") };
            if let Some(problem) = problem {
                diagnostics.push(json!({"id":row["id"],"transport":transport,"request":input,
                    "difference":problem,"expected":expected,"actual":actual,"status":status.as_u16()}));
                problems.push(format!("{transport} {} {problem}", row["id"]));
            }
        }
    }
    if let Ok(path) = std::env::var("HOROSA_SCANS_DIAGNOSTICS") {
        std::fs::write(path, serde_json::to_vec(&diagnostics).unwrap()).unwrap();
    }
    assert_eq!(cases.len(), 741);
    assert_eq!(qizheng_cases, 296);
    let requests = cases.len() * 3 + qizheng_cases;
    assert!(problems.is_empty(), "{} failures / {requests} requests:\n{}", problems.len(), problems.join("\n"));
}

#[tokio::test]
async fn india_protocols_match_final_http_observations() {
    india_final_recordings_match(&[
        ("python", &include_bytes!("../../horosa-contract/test-data/technique-http-python-india-final.json.gz")[..], 148),
        ("java", &include_bytes!("../../horosa-contract/test-data/technique-http-java-india-final.json.gz")[..], 148),
        ("python", &include_bytes!("../../horosa-contract/test-data/technique-http-python-india-stability.json.gz")[..], 4),
        ("java", &include_bytes!("../../horosa-contract/test-data/technique-http-java-india-stability.json.gz")[..], 4),
    ], 304).await;
}

#[tokio::test]
async fn india_event_boundaries_match_final_http_observations() {
    india_final_recordings_match(&[
        ("python", &include_bytes!("../../horosa-contract/test-data/technique-http-python-india-events.json.gz")[..], 11),
        ("java", &include_bytes!("../../horosa-contract/test-data/technique-http-java-india-events.json.gz")[..], 11),
    ], 22).await;
}

async fn india_final_recordings_match(recordings: &[(&str, &[u8], usize)], expected_count: usize) {
    let app = service::app();
    let mut checked = 0;
    let mut problems = Vec::new();
    let mut diagnostics = Vec::new();
    for &(language, bytes, count) in recordings {
        let source = read_recording(bytes);
        for flag in ["complete", "sourceUnchanged", "runtimeUnchanged", "inputsUnchanged"] {
            assert_eq!(source["meta"][flag], true, "source {flag}");
        }
        assert_eq!(source["meta"]["faults"], 0);
        assert_eq!(source["cases"].as_array().unwrap().len(), count);
        for row in source["cases"].as_array().unwrap() {
            let target = format!("reference/{language}{}", row["endpoint"].as_str().unwrap());
            let input: Value = serde_json::from_str(row["requestText"].as_str().unwrap()).unwrap();
            let recorded: Value = serde_json::from_str(row["decodedText"].as_str().unwrap()).unwrap();
            let expected = if language == "python" { json!({"ResultCode":0,"Result":recorded}) } else { recorded };
            if checked % 10 == 0 { eprintln!("India final: {checked}/{expected_count} {language} {}", row["id"]); }
            checked += 1;
            for (transport, (status, actual)) in [
                ("http", post_on(&app, &target, &input).await),
                ("gateway", post_on(&app, "predict/native", &json!({"endpoint":target,"params":input})).await),
            ] {
                let mut expected_compare = expected.clone();
                let mut actual_compare = actual.clone();
                let measured = row["endpoint"] == "/india/rectify" && expected["Result"].get("elapsedMs").is_some();
                let duration_invalid = measured && [&expected, &actual].iter().any(|value|
                    !value["Result"]["elapsedMs"].as_f64().is_some_and(|v| v.is_finite() && v >= 0.0));
                if measured && !duration_invalid {
                    expected_compare["Result"].as_object_mut().unwrap().remove("elapsedMs");
                    actual_compare["Result"].as_object_mut().unwrap().remove("elapsedMs");
                }
                let problem = if u64::from(status.as_u16()) != row["httpStatus"].as_u64().unwrap() {
                    Some(format!("HTTP {status} {}", brief(&actual)))
                } else if duration_invalid { Some("/Result/elapsedMs must be a finite nonnegative number".into()) }
                else { difference(&expected_compare, &actual_compare, "") };
                if let Some(problem) = problem {
                    problems.push(format!("{transport} {language} {} {problem}", row["id"]));
                    diagnostics.push(json!({"language":language,"id":row["id"],"transport":transport,
                        "status":status.as_u16(),"request":input,"difference":problem,"actual":actual}));
                }
            }
        }
    }
    if let Ok(path) = std::env::var("HOROSA_INDIA_PROTOCOL_DIAGNOSTICS") {
        std::fs::write(path, serde_json::to_vec(&diagnostics).unwrap()).unwrap();
    }
    assert_eq!(checked, expected_count);
    assert!(problems.is_empty(), "{} failures / {} requests:\n{}", problems.len(), checked * 2, problems.join("\n"));
}

async fn request(method: Method, path: &str, body: Option<String>) -> (StatusCode, Value) {
    request_on(service::app(), method, path, body).await
}

async fn post_on(app: &axum::Router, endpoint: &str, payload: &Value) -> (StatusCode, Value) {
    request_on(app.clone(), Method::POST, &format!("/api/v1/{endpoint}"), Some(payload.to_string())).await
}

async fn request_on(app: axum::Router, method: Method, path: &str, body: Option<String>) -> (StatusCode, Value) {
    let mut builder = Request::builder().method(method).uri(path);
    if body.is_some() {
        builder = builder.header(header::CONTENT_TYPE, "application/json");
    }
    let response = app
        .oneshot(builder.body(Body::from(body.unwrap_or_default())).unwrap())
        .await
        .unwrap();
    let status = response.status();
    let bytes = axum::body::to_bytes(response.into_body(), 64 * 1024 * 1024)
        .await
        .unwrap();
    let value = serde_json::from_slice(&bytes)
        .unwrap_or_else(|_| json!({"unparsed": String::from_utf8_lossy(&bytes)}));
    (status, value)
}

async fn post(endpoint: &str, payload: &Value) -> (StatusCode, Value) {
    request(
        Method::POST,
        &format!("/api/v1/{endpoint}"),
        Some(payload.to_string()),
    )
    .await
}

async fn native(endpoint: &str, payload: &Value) -> (StatusCode, Value) {
    post(
        "predict/native",
        &json!({"endpoint":endpoint,"params":payload}),
    )
    .await
}

fn fixture(source: &str) -> Value {
    serde_json::from_str(source).unwrap()
}

#[tokio::test]
async fn calendar_calc_and_catalogue_errors_match_actual_final_http() {
    // These files contain real HTTP observations, including the source's
    // transport errors. They do not use the direct-helper oracle as expected.
    for (bytes, python) in [
        (&include_bytes!("../../horosa-contract/test-data/technique-http-java-calendar-calc-catalog.json.gz")[..], false),
        (&include_bytes!("../../horosa-contract/test-data/technique-http-java-calendar-required.json.gz")[..], false),
        (&include_bytes!("../../horosa-contract/test-data/technique-http-python-calendar-calc-catalog.json.gz")[..], true),
    ] {
        let source = read_recording(bytes);
        let mut checked = 0;
        for row in source["cases"].as_array().unwrap() {
            let endpoint = row["endpoint"].as_str().unwrap().trim_start_matches('/');
            let expected: Value = serde_json::from_str(row["decodedText"].as_str().unwrap()).unwrap();
            let is_error = row["httpStatus"].as_u64().unwrap() != 200 || expected.get("err").is_some();
            if !is_error { continue; }
            checked += 1;
            let input: Value = serde_json::from_str(row["requestText"].as_str().unwrap()).unwrap();
            let target = match (python, endpoint) {
                (true, "jieqi/year") => "jieqi/python/year",
                (true, "jieqi/birth") => "jieqi/python/birth",
                (true, "jieqi/nongli") => "jieqi/python/nongli",
                (true, "calc/azimuth") => "calc/python/azimuth",
                (true, "calc/cotrans") => "calc/python/cotrans",
                _ => endpoint,
            };
            let envelope = if python && expected.get("ResultCode").is_none() {
                json!({"ResultCode":0,"Result":expected})
            } else { expected };
            for (transport, (status, actual)) in [
                ("direct", post(target, &input).await),
                ("native", native(target, &input).await),
            ] {
                assert_eq!(u64::from(status.as_u16()), row["httpStatus"].as_u64().unwrap(), "{transport} {}: {actual}", row["id"]);
                assert_eq!(actual, envelope, "{transport} {}", row["id"]);
            }
        }
        assert!(checked > 0, "error observations were not collected");
    }
}

#[tokio::test]
async fn nongli_direction_jd_preserves_java_arithmetic_order() {
    let source: Value = serde_json::from_reader(GzDecoder::new(&include_bytes!(
        "../../horosa-contract/test-data/technique-http-java-calendar-calc-catalog.json.gz")[..])).unwrap();
    let mut checked = 0;
    for row in source["cases"].as_array().unwrap().iter().filter(|row|
        row["endpoint"] == "/nongli/time" && row["httpStatus"] == 200) {
        let input: Value = serde_json::from_str(row["requestText"].as_str().unwrap()).unwrap();
        let expected: Value = serde_json::from_str(row["decodedText"].as_str().unwrap()).unwrap();
        let (status, actual) = native("nongli/time", &input).await;
        assert_eq!(status, StatusCode::OK);
        let value = |body: &Value| body.pointer("/Result/direct/directTimeJdn").unwrap().as_f64().unwrap().to_bits();
        assert_eq!(value(&actual), value(&expected), "{}", row["id"]);
        checked += 1;
    }
    assert_eq!(checked, 4);
}

#[tokio::test]
async fn jdn_reference_java_and_python_keep_distinct_source_rounding() {
    let pc: Value = serde_json::from_reader(GzDecoder::new(&include_bytes!(
        "../../server-rs/tests/endpoints/pc-operations.json.gz"
    )[..])).unwrap();
    for id in ["controlled-J2000-UTC", "controlled-Julian-last-day"] {
        let case = pc["cases"].as_array().unwrap().iter()
            .find(|case| case["id"] == id).expect("recorded PC Java date case");
        let params = &case["request"]["body"]["params"];
        let expected = &case["response"]["response"];
        let (status, response) = post("pc/operations", &case["request"]["body"]).await;
        assert_eq!(status, StatusCode::OK, "PC {id}: {response}");
        assert_eq!(&response["response"], expected, "PC {id}");
        for (transport, (status, response)) in [
            ("http", post("jdn/date", params).await),
            ("native", native("jdn/date", params).await),
        ] {
            assert_eq!(status, StatusCode::OK, "{transport} {id}: {response}");
            assert_eq!(&response, expected, "{transport} {id}");
        }
    }
    let python = fixture(include_str!("../../horosa-bazi/test-data/calendar-oracle.json"));
    for id in ["num-reverse-0", "num-reverse-2", "num-reverse-3", "num-reverse-5"] {
        let case = python["dateCases"].as_array().unwrap().iter()
            .find(|case| case["id"] == id).expect("recorded Python date case");
        for (transport, (status, response)) in [
            ("http", post("jdn/python/date", &case["params"]).await),
            ("native", native("jdn/python/date", &case["params"]).await),
        ] {
            assert_eq!(status, StatusCode::OK, "{transport} {id}: {response}");
            assert_eq!(response, json!({"ResultCode":0,"Result":case["expected"]}), "{transport} {id}");
        }
    }
    // These Python num recordings describe the existing PC operation. The
    // direct Java /jdn/num protocol is independently recorded below.
    for id in ["num-0", "num-1", "num-2", "num-3", "num-5"] {
        let case = python["numCases"].as_array().unwrap().iter()
            .find(|case| case["id"] == id).expect("recorded Python JDN number case");
        let request = json!({"version":1,"operation":"calendar.jdn-num","params":case["params"]});
        let (status, response) = post("pc/operations", &request).await;
        assert_eq!(status, StatusCode::OK, "PC {id}: {response}");
        assert_eq!(response["response"]["ResultCode"], 0, "PC {id}");
        assert_matches(&case["expected"], &response["response"]["Result"], id, 1e-9);
    }
}

#[tokio::test]
async fn jdn_java_final_reference_matches_http_and_native_gateway() {
    let mut failures = Vec::new();
    for case in jdn_final_cases::cases() {
        // The actual query-bearing POST (D6) is an HTTP-only representation.
        // The native gateway takes endpoint and params as separate values.
        let path = format!("/api/v1{}", case.endpoint);
        let (status, response) = request(Method::POST, &path, Some(case.body_text.clone())).await;
        if status.as_u16() != case.status {
            failures.push(format!("{} http status: expected {}, got {status}: {response}", case.id, case.status));
        } else if let Some(diff) = jdn_final_cases::first_difference(&case.response, &response, &format!("{} http", case.id)) {
            failures.push(diff);
        }
        if !case.endpoint.contains('?') {
            let (status, response) = native(case.endpoint.trim_start_matches('/'), &case.body).await;
            if status.as_u16() != case.status {
                failures.push(format!("{} gateway status: expected {}, got {status}: {response}", case.id, case.status));
            } else if let Some(diff) = jdn_final_cases::first_difference(&case.response, &response, &format!("{} gateway", case.id)) {
                failures.push(diff);
            }
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

#[tokio::test]
async fn jdn_pc_strict_schema_and_python_date_alias_remain_separate() {
    let pc: Value = serde_json::from_reader(GzDecoder::new(&include_bytes!(
        "../../server-rs/tests/endpoints/pc-operations.json.gz"
    )[..])).unwrap();
    let mut failures = Vec::new();
    for id in ["controlled-J2000-UTC", "controlled-Julian-last-day"] {
        let case = pc["cases"].as_array().unwrap().iter()
            .find(|case| case["id"] == id).expect("recorded legacy PC date case");
        assert_eq!(case["status"], 200, "{id} source status");
        let original = &case["request"]["body"]["params"];
        let jdn_text = original["jdn"].to_string();
        let zone = original["zone"].as_str().unwrap();

        // PC is a separate schema from the recorded Java direct endpoint: it
        // requires lowercase keys and a finite number for JDN.
        for (form, jdn_key, zone_key, jdn) in [
            ("lower-text", "jdn", "zone", json!(jdn_text)),
            ("upper-text", "JDN", "ZONE", json!(jdn_text)),
            ("upper-number", "JDN", "ZONE", original["jdn"].clone()),
        ] {
            let mut params = json!({});
            params[jdn_key] = jdn;
            params[zone_key] = json!(zone);
            let pc_request = json!({"version":1,"operation":"calendar.jdn-date","params":params});
            let (status, response) = post("pc/operations", &pc_request).await;
            if status != StatusCode::BAD_REQUEST || response["code"] != "INVALID_INPUT" {
                failures.push(format!("{id} {form} pc: {status} {response}"));
            }
        }

        // Direct Python `Datetime.fromJD` receives the string unchanged; the
        // Java projection must not widen that independent protocol.
        let python_params = json!({"jdn":jdn_text, "zone":zone});
        for (transport, (status, response)) in [
            ("http", post("jdn/python/date", &python_params).await),
            ("gateway", native("jdn/python/date", &python_params).await),
        ] {
            if status != StatusCode::BAD_REQUEST || response["code"] != "INVALID_INPUT" {
                failures.push(format!("{id} python {transport}: {status} {response}"));
            }
        }
    }
    // operations.v1.json additionally forbids extra keys and requires a
    // signed HH:MM string with minutes 00..59 for this PC operation.
    for (form, params) in jdn_final_cases::invalid_pc_params() {
        let pc_request = json!({"version":1,"operation":"calendar.jdn-date","params":params});
        let (status, response) = post("pc/operations", &pc_request).await;
        if status != StatusCode::BAD_REQUEST || response["code"] != "INVALID_INPUT" {
            failures.push(format!("PC {form}: {status} {response}"));
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

#[tokio::test]
async fn distinct_java_and_python_protocols_match_source_through_both_transports() {
    let mut differences = Vec::new();
    for case in source_protocol_cases::cases() {
        for (transport, (status, body)) in [
            ("http", post(case.endpoint, &case.input).await),
            ("native", native(case.endpoint, &case.input).await),
        ] {
            if status != StatusCode::OK || body["ResultCode"] != 0 {
                differences.push(format!("{transport} {}: {status} {body}", case.endpoint));
            } else if let Some(diff) = source_protocol_cases::first_difference(
                &case.expected, &body["Result"], case.endpoint, case.tolerance,
            ) {
                differences.push(format!("{transport}: {diff}"));
            }
        }
    }
    assert!(differences.is_empty(), "{}", differences.join("\n"));
}

#[tokio::test]
async fn distinct_protocol_routes_reject_nonobject_requests_before_calculation() {
    for case in source_protocol_cases::cases() {
        for (transport, (status, body)) in [
            ("http", post(case.endpoint, &Value::Null).await),
            ("native", native(case.endpoint, &Value::Null).await),
        ] {
            assert_eq!(status, StatusCode::BAD_REQUEST, "{transport} {}: {body}",case.endpoint);
        }
    }
    // Exercise every explicit AstroExtra route as well as the native bridge;
    // an unregistered HTTP alias would return 404 rather than this boundary.
    for language in ["java", "python"] {
        for action in [
            "analysis", "ashtakoota", "babylontables", "barbault", "bezzafigure",
            "chartdetails", "draconic", "eclipsedetail", "ephemeris", "greatconj",
            "harmonic", "jaynesprog", "jayprofection", "michon", "mundanecycles",
            "neroman", "planetcycles", "planetreturn", "prenatal_syzygy", "progressions",
            "relative", "relocation", "returns", "timelords", "transformchart",
            "transitevents", "zhufang", "zodiacsystems",
        ] {
            let endpoint = format!("astroextra/{language}/{action}");
            for (transport, (status, body)) in [
                ("http", post(&endpoint, &Value::Null).await),
                ("native", native(&endpoint, &Value::Null).await),
            ] {
                assert_eq!(status, StatusCode::BAD_REQUEST, "{transport} {endpoint}: {body}");
            }
        }
    }
}

#[tokio::test]
async fn python_error_values_and_java_rejections_keep_their_transport_boundary() {
    let python = fixture(include_str!("../../horosa-contract/test-data/backend-germany-raw-errors-original.json"));
    let case = &python["cases"][0];
    for (status, body) in [post("germany/python/midpoint",&case["request"]).await,
        native("germany/python/midpoint",&case["request"]).await] {
        assert_eq!(status,StatusCode::OK,"{body}");
        assert_eq!(body, json!({"ResultCode":0,"Result":case["expected"]}));
    }
    let bytes=include_bytes!("../../horosa-contract/test-data/backend-germany-java-errors-candidate.json.gz");
    let java:Value=serde_json::from_reader(GzDecoder::new(&bytes[..])).unwrap();
    let case=java["cases"].as_array().unwrap().iter().find(|case|case["httpStatus"]==500).unwrap();
    let params:Value=serde_json::from_str(case["requestJson"].as_str().unwrap()).unwrap();
    for (status,body) in [post("germany/midpoint",&params).await,native("germany/midpoint",&params).await] {
        // Native services retain their documented project envelope, rather
        // than representing Java's outer HTTP 500 as a successful calculation.
        assert_eq!(status,StatusCode::BAD_REQUEST,"{body}");
        assert_eq!(body["code"],"INVALID_INPUT");
        assert!(body.get("Result").is_none(),"{body}");
    }
}

fn ashtakoota() -> Value {
    let bytes = include_bytes!("../../horosa-india/test-data/ashtakoota-original.json.gz");
    serde_json::from_reader(GzDecoder::new(&bytes[..])).unwrap()
}

fn birth_fixture() -> &'static Value {
    static FIXTURE: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    FIXTURE.get_or_init(|| {
        let bytes =
            include_bytes!("../../astrostudycn/test-data/backend-bazi-birth-original.json.gz");
        serde_json::from_reader(GzDecoder::new(&bytes[..])).unwrap()
    })
}

fn catalogue_fixture() -> &'static Value {
    static FIXTURE: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    FIXTURE.get_or_init(|| {
        let bytes = include_bytes!(
            "../../horosa-contract/test-data/backend-reference-catalogues-original.json.gz"
        );
        serde_json::from_reader(GzDecoder::new(&bytes[..])).unwrap()
    })
}

fn catalogue_case(endpoint: &str, code: i64) -> &'static Value {
    catalogue_fixture()["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|case| case["endpoint"] == endpoint && case["code"] == code)
        .unwrap_or_else(|| panic!("missing original {endpoint} fixture with code {code}"))
}

fn catalogue_response(case: &Value) -> Value {
    serde_json::from_str(case["responseJson"].as_str().unwrap()).unwrap()
}

const CATALOGUE_ENDPOINTS: [&str; 7] = [
    "common/pithy",
    "common/naying",
    "gua/desc",
    "gua/meiyi",
    "wangji/classic",
    "wangji/xinyi",
    "geomancy/catalog",
];

#[tokio::test]
async fn birth_and_catalogues_return_independent_reference_results() {
    let birth = &birth_fixture()["cases"][0];
    let mut cases = vec![(
        "bazi/birth",
        birth["request"].clone(),
        birth["expected"].clone(),
    )];
    for endpoint in CATALOGUE_ENDPOINTS {
        let case = catalogue_case(endpoint, 0);
        let reference = catalogue_response(case);
        cases.push((
            endpoint,
            case["request"].clone(),
            reference["Result"].clone(),
        ));
    }
    for (endpoint, input, expected) in cases {
        for (transport, (status, body)) in [
            ("http", post(endpoint, &input).await),
            ("native", native(endpoint, &input).await),
        ] {
            assert_eq!(status, StatusCode::OK, "{transport} {endpoint}: {body}");
            assert_eq!(body["ResultCode"], 0, "{transport} {endpoint}");
            assert_matches(&expected, &body["Result"], endpoint, 0.0);
        }
    }
}

#[tokio::test]
async fn birth_and_catalogue_errors_do_not_return_success() {
    let birth = birth_fixture()["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|case| case.get("error").is_some())
        .unwrap();
    let gua = catalogue_case("gua/desc", 810001);
    let meiyi = catalogue_case("gua/meiyi", 810001);
    for (endpoint, input) in [
        ("bazi/birth", &birth["request"]),
        ("gua/desc", &gua["request"]),
        ("gua/meiyi", &meiyi["request"]),
    ] {
        for (transport, (status, body)) in [
            ("http", post(endpoint, input).await),
            ("native", native(endpoint, input).await),
        ] {
            assert!(
                status.is_client_error()
                    || status.is_server_error()
                    || body["ResultCode"].as_i64().is_some_and(|code| code != 0),
                "{transport} {endpoint} returned success for the reference error: {body}"
            );
        }
    }
    let xinyi = catalogue_case("wangji/xinyi", -1);
    let expected = catalogue_response(xinyi);
    for (status, body) in [
        post("wangji/xinyi", &xinyi["request"]).await,
        native("wangji/xinyi", &xinyi["request"]).await,
    ] {
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body, expected);
    }
    for endpoint in CATALOGUE_ENDPOINTS.into_iter().chain(["bazi/birth"]) {
        for value in [json!(null), json!([])] {
            let (status, body) = post(endpoint, &value).await;
            assert_eq!(status, StatusCode::BAD_REQUEST, "{endpoint}: {body}");
            let (status, body) = native(endpoint, &value).await;
            assert_eq!(status, StatusCode::BAD_REQUEST, "native {endpoint}: {body}");
        }
    }
}

#[tokio::test]
async fn static_java_catalogues_are_accessible_by_get() {
    for endpoint in ["common/pithy", "common/naying"] {
        let case = catalogue_case(endpoint, 0);
        let expected = catalogue_response(case);
        let (status, actual) = request(Method::GET, &format!("/api/v1/{endpoint}"), None).await;
        assert_eq!(status, StatusCode::OK, "{endpoint}: {actual}");
        assert_eq!(actual, expected, "{endpoint}");
    }
}

#[tokio::test]
async fn geomancy_catalogue_body_overrides_conflicting_query() {
    // webgeomancysrv.catalog merges query first and body second.
    let case = catalogue_fixture()["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|case| case["id"] == "catalog-9")
        .unwrap();
    let expected = catalogue_response(case);
    let (status, actual) = post("geomancy/catalog?tradition=ifa", &case["request"]).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(actual, expected);
}

fn calendar_cases() -> Vec<Case> {
    let python = fixture(include_str!(
        "../../horosa-contract/test-data/calendar-reference-original.json"
    ));
    // These were captured from the installed Java service. Its source-build
    // identity is explicitly unverified in the fixture and the report.
    let java = fixture(include_str!(
        "../../horosa-contract/test-data/calendar-java-reference-candidate.json"
    ));
    let mut cases = Vec::new();
    for (endpoint, source_method) in [
        ("jieqi/python/year", "python_year"),
        ("jieqi/birth", "python_birth"),
        ("jieqi/nongli", "python_nongli"),
    ] {
        let case = python["cases"]
            .as_array()
            .unwrap()
            .iter()
            .find(|case| case["method"] == source_method)
            .unwrap();
        cases.push(Case {
            endpoint,
            input: case["params"].clone(),
            expected: case["expected"].clone(),
            tolerance: 2e-8,
        });
    }
    for (endpoint, source_endpoint) in [
        ("jieqi/year", "/jieqi/year"),
        ("nongli/time", "/nongli/time"),
        ("calendar/month", "/calendar/month"),
    ] {
        let case = java["cases"]
            .as_array()
            .unwrap()
            .iter()
            .find(|case| case["endpoint"] == source_endpoint)
            .unwrap();
        cases.push(Case {
            endpoint,
            input: case["params"].clone(),
            expected: case["expected"].clone(),
            tolerance: 2e-8,
        });
    }
    cases
}

#[tokio::test]
async fn calendar_reference_results_match_python_source_and_java_candidate() {
    for case in calendar_cases() {
        for (transport, (status, body)) in [
            ("http", post(case.endpoint, &case.input).await),
            ("native", native(case.endpoint, &case.input).await),
        ] {
            assert_eq!(
                status,
                StatusCode::OK,
                "{transport} {}: {body}",
                case.endpoint
            );
            assert_eq!(body["ResultCode"], 0, "{transport} {}", case.endpoint);
            assert_matches(
                &case.expected,
                &body["Result"],
                case.endpoint,
                case.tolerance,
            );
        }
    }
}

#[tokio::test]
async fn calendar_reference_invalid_and_nonobject_requests_are_rejected() {
    for case in calendar_cases() {
        for input in [json!({}), json!(null), json!([])] {
            for (transport, (status, body)) in [
                ("http", post(case.endpoint, &input).await),
                ("native", native(case.endpoint, &input).await),
            ] {
                assert!(
                    status.is_client_error()
                        || status.is_server_error()
                        || body["ResultCode"].as_i64().is_some_and(|code| code != 0)
                        // Python's real HTTP handlers catch bad parameters and
                        // return an error value with HTTP 200. The gateway
                        // preserves that value inside its normal envelope.
                        || body["Result"]["err"].as_str().is_some_and(|value| !value.is_empty()),
                    "{transport} {} accepted invalid {input}: {body}",
                    case.endpoint
                );
                if !input.is_object() {
                    assert_eq!(status, StatusCode::BAD_REQUEST);
                }
            }
        }
    }
}

#[tokio::test]
async fn calendar_reference_python_aliases_preserve_the_source_result() {
    for case in calendar_cases()
        .into_iter()
        .filter(|case| matches!(case.endpoint, "jieqi/birth" | "jieqi/nongli"))
    {
        let alias = if case.endpoint == "jieqi/birth" {
            "jieqi/python/birth"
        } else {
            "jieqi/python/nongli"
        };
        for (transport, (status, body)) in [
            ("http", post(alias, &case.input).await),
            ("native", native(alias, &case.input).await),
        ] {
            assert_eq!(status, StatusCode::OK, "{transport} {alias}: {body}");
            assert_eq!(body["ResultCode"], 0);
            assert_matches(&case.expected, &body["Result"], alias, case.tolerance);
        }
    }
}

struct Case {
    endpoint: &'static str,
    input: Value,
    expected: Value,
    tolerance: f64,
}

fn late_reference_cases() -> Vec<Case> {
    let predictive: Value = serde_json::from_reader(GzDecoder::new(
        &include_bytes!("../../horosa-contract/test-data/backend-predictive-python-original.json.gz")[..],
    )).unwrap();
    let modern: Value = serde_json::from_reader(GzDecoder::new(
        &include_bytes!("../../horosa-contract/test-data/backend-modern-relative-original.json.gz")[..],
    )).unwrap();
    let gods: Value = serde_json::from_reader(GzDecoder::new(
        &include_bytes!("../../horosa-contract/test-data/backend-liureng-gods-original.json.gz")[..],
    )).unwrap();
    let mut cases = Vec::new();
    for (endpoint, name) in [
        ("predict/python/profection", "profection-date-only-python-default"),
        ("predict/python/solararc", "solararc-date-only"),
        ("predict/python/planetaryarc", "planetaryarc-date-only"),
        ("predict/python/profection", "profection-null-leap"),
    ] {
        let row = predictive["cases"].as_array().unwrap().iter()
            .find(|row| row["name"] == name).unwrap();
        cases.push(Case { endpoint, input: row["request"].clone(),
            expected: row["expected"].clone(), tolerance: 1e-8 });
    }
    for name in ["default-comparison", "composite", "synastry", "time-space", "marks"] {
        let row = modern["cases"].as_array().unwrap().iter()
            .find(|row| row["name"] == name).unwrap();
        cases.push(Case { endpoint: "modern/python/relative", input: row["request"].clone(),
            expected: row["expected"].clone(), tolerance: 0.0003 });
    }
    let modern_java: Value = serde_json::from_reader(GzDecoder::new(
        &include_bytes!("../../horosa-contract/test-data/backend-modern-relative-java-original.json.gz")[..],
    )).unwrap();
    for id in ["comparison-default", "time-space-string-mode", "inner-era-flag", "gps-single-chart", "classical-scope-and-filter"] {
        let row = modern_java["cases"].as_array().unwrap().iter()
            .find(|row| row["id"] == id && row["ok"] == true).unwrap();
        cases.push(Case { endpoint: "modern/relative", input: row["request"].clone(),
            expected: row["expected"].clone(), tolerance: 0.0003 });
    }
    let row = gods["cases"].as_array().unwrap().iter()
        .find(|row| row["id"] == "yue-午-true").unwrap();
    let response: Value = serde_json::from_str(row["responseJson"].as_str().unwrap()).unwrap();
    cases.push(Case { endpoint: "liureng/gods", input: row["request"].clone(),
        expected: response["Result"].clone(), tolerance: 1e-8 });
    cases
}

#[tokio::test]
async fn late_reference_endpoints_match_complete_source_results() {
    let mut failures = Vec::new();
    for case in late_reference_cases() {
        for (transport, (status, body)) in [
            ("http", post(case.endpoint, &case.input).await),
            ("native", native(case.endpoint, &case.input).await),
        ] {
            if status != StatusCode::OK {
                failures.push(format!("{transport} {}: {status} {body}", case.endpoint));
                continue;
            }
            assert_eq!(body["ResultCode"], 0, "{transport} {}", case.endpoint);
            assert_matches(&case.expected, &body["Result"], case.endpoint, case.tolerance);
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

#[tokio::test]
async fn late_reference_endpoints_reject_invalid_and_nonobject_parameters() {
    let mut failures = Vec::new();
    for endpoint in ["predict/python/profection", "predict/python/solararc",
        "predict/python/planetaryarc", "modern/relative", "modern/python/relative", "liureng/gods"] {
        for params in [json!({}), Value::Null, json!([]), json!(42)] {
            for (transport, (status, body)) in [
                ("http", post(endpoint, &params).await),
                ("native", native(endpoint, &params).await),
            ] {
                if status != StatusCode::BAD_REQUEST {
                    failures.push(format!("{transport} {endpoint} {params}: {status} {body}"));
                }
            }
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

fn success_cases() -> Vec<Case> {
    let coordinates = fixture(include_str!(
        "../../horosa-western/test-data/backend-calc-coordinates-original.json"
    ));
    let luck = fixture(include_str!(
        "../../astrostudycn/test-data/backend-ziwei-luck-original.json"
    ));
    let rules = fixture(include_str!(
        "../../astrostudycn/test-data/backend-ziwei-rules-original.json"
    ));
    let inverse = fixture(include_str!(
        "../../horosa-bazi/test-data/backend-inverse-bazi-original.json"
    ));
    let ashta = ashtakoota();
    let td = fixture(include_str!(
        "../../horosa-western/test-data/backend-term-direction-original.json"
    ));
    let planetarium = fixture(include_str!(
        "../../horosa-western/test-data/backend-planetarium-state-original-oracle.json"
    ));
    let texts = fixture(include_str!(
        "../../horosa-cnyibu/test-data/backend-cetian-texts-original.json"
    ));
    let state = fixture(include_str!(
        "../../horosa-qizheng/test-data/backend-qizheng-state-original-oracle.json"
    ));
    let scan = fixture(include_str!(
        "../../horosa-qizheng/test-data/backend-qizheng-scan-original.json"
    ));
    let cases = |v: &Value| v["cases"].as_array().unwrap().clone();
    let calc = |kind: &str| {
        cases(&coordinates)
            .into_iter()
            .find(|c| c["kind"] == kind)
            .unwrap()
    };
    let state_case = |method: &str| {
        cases(&state)
            .into_iter()
            .find(|c| c["method"] == method && c["expectedError"] == false)
            .unwrap()
    };
    let build = |endpoint, row: Value, tol| Case {
        endpoint,
        input: row["request"].clone(),
        expected: row["expected"].clone(),
        tolerance: tol,
    };
    let scan_first = &scan["cases"][0];
    vec![
        build("calc/azimuth", calc("azimuth"), 1e-8),
        build("calc/cotrans", calc("cotrans"), 1e-8),
        build("ziwei/luck", luck["cases"][0].clone(), 0.0),
        Case {
            endpoint: "ziwei/rules",
            input: json!({}),
            expected: rules["expected"].clone(),
            tolerance: 0.0,
        },
        build("common/inversebazi", inverse["cases"][0].clone(), 0.0),
        build("astroextra/ashtakoota", ashta["cases"][0].clone(), 0.0),
        build("predict/td", td["cases"][0].clone(), 1e-8),
        Case {
            endpoint: "planetarium/python/state",
            input: planetarium["cases"][1]["params"].clone(),
            expected: planetarium["cases"][1]["expected"].clone(),
            tolerance: 2e-7,
        },
        Case {
            endpoint: "cetian/texts",
            input: json!({}),
            expected: texts["expected"].clone(),
            tolerance: 0.0,
        },
        build("qizhengelection/pan", state_case("pan"), 2e-5),
        build("qizhengelection/eclipses", state_case("eclipses"), 2e-5),
        build(
            "qizhengelection/azimuthsearch",
            state_case("azimuthsearch"),
            2e-5,
        ),
        Case {
            endpoint: "qizhengelectionscan/scan",
            input: scan_first["request"].clone(),
            expected: scan_first["scan"].clone(),
            tolerance: 0.0,
        },
        Case {
            endpoint: "qizhengelectionscan/explain",
            input: scan_first["explain"]["request"].clone(),
            expected: scan_first["explain"]["result"].clone(),
            tolerance: 0.0,
        },
        Case {
            endpoint: "qizhengelectionscan/conditiontypes",
            input: json!({}),
            expected: scan["conditiontypes"].clone(),
            tolerance: 0.0,
        },
    ]
}

fn assert_matches(expected: &Value, actual: &Value, path: &str, tol: f64) {
    if path.ends_with(".meta.timingMs.total") {
        assert!(
            actual.as_f64().is_some_and(|v| v.is_finite() && v >= 0.0),
            "{path}: {actual}"
        );
        return;
    }
    if path.ends_with(".stats.evalPoints") {
        let (a, b) = (actual.as_u64().unwrap(), expected.as_u64().unwrap());
        assert!(a.abs_diff(b) <= 2, "{path}: {a} != {b}");
        return;
    }
    match (expected, actual) {
        (Value::Number(a), Value::Number(b)) => {
            let (a, b) = (a.as_f64().unwrap(), b.as_f64().unwrap());
            assert!((a - b).abs() <= tol, "{path}: expected {a}, got {b}");
        }
        (Value::Array(a), Value::Array(b)) => {
            assert_eq!(a.len(), b.len(), "{path}: array length");
            for (i, (a, b)) in a.iter().zip(b).enumerate() {
                assert_matches(a, b, &format!("{path}[{i}]"), tol);
            }
        }
        (Value::Object(a), Value::Object(b)) => {
            assert_eq!(a.len(), b.len(), "{path}: object keys");
            for (key, value) in a {
                assert_matches(
                    value,
                    b.get(key)
                        .unwrap_or_else(|| panic!("{path}: missing {key}")),
                    &format!("{path}.{key}"),
                    tol,
                );
            }
        }
        _ => assert_eq!(expected, actual, "{path}"),
    }
}

#[tokio::test]
async fn reference_results_are_available_through_http_and_native_gateway() {
    for case in success_cases() {
        for (transport, (status, body)) in [
            ("http", post(case.endpoint, &case.input).await),
            ("native", native(case.endpoint, &case.input).await),
        ] {
            assert_eq!(
                status,
                StatusCode::OK,
                "{transport} {}: {body}",
                case.endpoint
            );
            assert_eq!(
                body["ResultCode"], 0,
                "{transport} {}: {body}",
                case.endpoint
            );
            assert_matches(
                &case.expected,
                &body["Result"],
                case.endpoint,
                case.tolerance,
            );
        }
    }
}

#[tokio::test]
async fn directories_support_get_and_match_the_original_complete_data() {
    for case in success_cases().into_iter().filter(|c| {
        matches!(
            c.endpoint,
            "ziwei/rules" | "cetian/texts" | "qizhengelectionscan/conditiontypes"
        )
    }) {
        let (status, body) =
            request(Method::GET, &format!("/api/v1/{}", case.endpoint), None).await;
        assert_eq!(status, StatusCode::OK, "{}: {body}", case.endpoint);
        assert_eq!(body["ResultCode"], 0);
        assert_matches(
            &case.expected,
            &body["Result"],
            case.endpoint,
            case.tolerance,
        );
    }
}

#[tokio::test]
async fn invalid_requests_cannot_be_reported_as_success() {
    let scan = fixture(include_str!(
        "../../horosa-qizheng/test-data/backend-qizheng-scan-original.json"
    ));
    let inverse = fixture(include_str!(
        "../../horosa-bazi/test-data/backend-inverse-bazi-original.json"
    ));
    let td = fixture(include_str!(
        "../../horosa-western/test-data/backend-term-direction-original.json"
    ));
    let invalid_inverse = inverse["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|v| v.get("error").is_some())
        .unwrap();
    let invalid_td = td["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|v| v["expected"].get("err").is_some())
        .unwrap();
    let invalid_scan = scan["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|v| v["scan"].get("err").is_some())
        .unwrap();
    let cases = [
        ("calc/azimuth", json!({})),
        ("calc/cotrans", json!({})),
        ("ziwei/luck", json!({"date":"invalid"})),
        ("common/inversebazi", invalid_inverse["request"].clone()),
        ("astroextra/ashtakoota", json!({})),
        ("predict/td", invalid_td["request"].clone()),
        ("planetarium/state", json!({})),
        ("qizhengelection/pan", json!({})),
        ("qizhengelection/eclipses", json!({"date":"invalid"})),
        ("qizhengelection/azimuthsearch", json!({})),
        ("qizhengelectionscan/scan", invalid_scan["request"].clone()),
        (
            "qizhengelectionscan/explain",
            scan["explainInvalidContext"]["request"].clone(),
        ),
    ];
    for (endpoint, input) in cases {
        for (transport, (status, body)) in [
            ("http", post(endpoint, &input).await),
            ("native", native(endpoint, &input).await),
        ] {
            assert!(
                status.is_client_error()
                    || status.is_server_error()
                    || body["ResultCode"].as_i64().is_some_and(|code| code != 0),
                "{transport} {endpoint}: invalid request reported success: {status} {body}"
            );
            if endpoint == "qizhengelectionscan/scan" {
                assert_eq!(status, StatusCode::OK);
                assert_eq!(body, json!({"ResultCode":-1,"Result":invalid_scan["scan"]}));
            }
            if endpoint == "qizhengelectionscan/explain" {
                assert_eq!(status, StatusCode::OK);
                assert_eq!(
                    body,
                    json!({"ResultCode":-1,"Result":scan["explainInvalidContext"]["result"]})
                );
            }
            let source_error = match endpoint {
                "qizhengelection/pan" => Some("qizheng election calculation failed"),
                "qizhengelection/eclipses" => Some("eclipse search failed"),
                "qizhengelection/azimuthsearch" => Some("azimuth search failed"),
                _ => None,
            };
            if let Some(source_error) = source_error {
                assert_eq!(status, StatusCode::OK);
                assert_eq!(body, json!({"ResultCode":-1,"Result":source_error}));
            }
        }
    }
}

#[tokio::test]
async fn standard_reference_endpoints_require_request_objects() {
    for case in success_cases() {
        // The scan replay covers the reference behavior for non-object bodies.
        if case.endpoint.starts_with("qizhengelectionscan/") {
            continue;
        }
        for value in [json!(null), json!([]), json!(7), json!("invalid")] {
            let (status, body) = post(case.endpoint, &value).await;
            assert_eq!(
                status,
                StatusCode::BAD_REQUEST,
                "{}: {value} -> {body}",
                case.endpoint
            );
            let (status, body) = native(case.endpoint, &value).await;
            assert_eq!(
                status,
                StatusCode::BAD_REQUEST,
                "native {}: {value} -> {body}",
                case.endpoint
            );
        }
    }
}

#[tokio::test]
async fn query_values_override_body_for_reference_payload_merges() {
    let scan = fixture(include_str!(
        "../../horosa-qizheng/test-data/backend-qizheng-scan-original.json"
    ));
    let invalid = scan["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|v| v["name"] == "su28-1")
        .unwrap();
    let mut body = invalid["request"].clone();
    body["su28Mode"] = json!(2);
    let (status, result) = post("qizhengelectionscan/scan?su28Mode=1", &body).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(result, json!({"ResultCode":-1,"Result":invalid["scan"]}));

    let (status, result) = post("qizheng/election/scan?ping=true", &json!([1])).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(result, json!({"ResultCode":0,"Result":"ok"}));

    let ashta = ashtakoota();
    let expected = &ashta["cases"][1];
    let mut body = expected["request"].clone();
    body["maleSide"] = json!("inner");
    body["siderealAyanamsa"] = json!("lahiri");
    let (status, result) = post(
        "astroextra/ashtakoota?maleSide=outer&siderealAyanamsa=raman",
        &body,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(result["ResultCode"], 0);
    assert_eq!(result["Result"], expected["expected"]);
}

#[tokio::test]
async fn scan_ping_and_unknown_paths_preserve_their_contracts() {
    let (status, body) = post("qizhengelectionscan/scan", &json!({"ping":true})).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!({"ResultCode":0,"Result":"ok"}));
    let (status, _) = post("unknown/technique", &json!({})).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (status, _) = native("unknown/technique", &json!({})).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn qizheng_native_style_aliases_match_the_recorded_reference_results() {
    for case in success_cases()
        .into_iter()
        .filter(|case| case.endpoint.starts_with("qizhengelection"))
    {
        let alias = match case.endpoint {
            "qizhengelection/pan" => "qizheng/election/pan",
            "qizhengelection/eclipses" => "qizheng/election/eclipses",
            "qizhengelection/azimuthsearch" => "qizheng/election/azimuth-search",
            "qizhengelectionscan/scan" => "qizheng/election/scan",
            "qizhengelectionscan/explain" => "qizheng/election/explain",
            "qizhengelectionscan/conditiontypes" => "qizheng/election/conditiontypes",
            _ => unreachable!(),
        };
        for (transport, (status, body)) in [
            ("http", post(alias, &case.input).await),
            ("native", native(alias, &case.input).await),
        ] {
            assert_eq!(status, StatusCode::OK, "{transport} {alias}: {body}");
            assert_eq!(body["ResultCode"], 0);
            assert_matches(&case.expected, &body["Result"], alias, case.tolerance);
        }
    }
}

#[tokio::test]
async fn transport_limit_rejects_large_payloads() {
    let (status, _) = post(
        "calc/cotrans",
        &json!({"padding":"a".repeat(1024 * 1024 + 1)}),
    )
    .await;
    assert_eq!(status, StatusCode::PAYLOAD_TOO_LARGE);
}

#[tokio::test]
async fn calculation_capacity_is_bounded_before_body_reads_and_recovers_on_cancel() {
    use std::{
        sync::{
            atomic::{AtomicUsize, Ordering},
            Arc,
        },
        task::Poll,
        time::Duration,
    };
    let app = crate::reference_techniques::with_isolated_admission(service::app());
    let payload = json!({"lat":12,"lon":120});
    let polled = Arc::new(AtomicUsize::new(0));
    let changed = Arc::new(tokio::sync::Notify::new());
    let mut requests = Vec::new();
    for _ in 0..4 {
        let polled = polled.clone();
        let changed = changed.clone();
        let mut reported = false;
        let stream = futures_util::stream::poll_fn(
            move |_| -> Poll<Option<Result<axum::body::Bytes, std::convert::Infallible>>> {
                if !reported {
                    reported = true;
                    polled.fetch_add(1, Ordering::SeqCst);
                    changed.notify_one();
                }
                Poll::Pending
            },
        );
        requests.push(tokio::spawn(
            app.clone().oneshot(
                Request::builder()
                    .method(Method::POST)
                    .uri("/api/v1/calc/cotrans")
                    .header(header::CONTENT_TYPE, "application/json")
                    .body(Body::from_stream(stream))
                    .unwrap(),
            ),
        ));
    }
    let admitted = tokio::time::timeout(Duration::from_secs(2), async {
        while polled.load(Ordering::SeqCst) != 4 {
            changed.notified().await;
        }
    })
    .await;
    let (status, error) = post_on(&app, "calc/cotrans", &payload).await;
    let (native_status, native_error) = post_on(
        &app,
        "predict/native",
        &json!({"endpoint":"calc/cotrans","params":&payload}),
    )
    .await;
    for task in requests {
        task.abort();
        let _ = task.await;
    }
    assert!(
        admitted.is_ok(),
        "four requests should reach the body reader"
    );
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS, "{error}");
    assert_eq!(native_status, StatusCode::TOO_MANY_REQUESTS, "{native_error}");
    assert_eq!(error["code"], "ENGINE_BUSY");
    assert_eq!(native_error["code"], "ENGINE_BUSY");
    let (after_cancel, body) = post_on(&app, "calc/cotrans", &payload).await;
    assert_eq!(after_cancel, StatusCode::OK, "{body}");
}

#[tokio::test]
async fn incomplete_bodies_expire_and_release_reference_and_xuanshi_capacity() {
    use std::{sync::{Arc, atomic::{AtomicUsize, Ordering}}, task::Poll, time::Duration};
    let app = crate::xuanshi_api::with_isolated_admission(
        crate::reference_techniques::with_isolated_admission(service::app()),
    );
    async fn check_body_timeout(app: axum::Router, path: &str, action: &str, payload: Value) {
        let polled = Arc::new(AtomicUsize::new(0));
        let changed = Arc::new(tokio::sync::Notify::new());
        let mut jobs = Vec::new();
        for _ in 0..4 {
            let polled = polled.clone();
            let changed = changed.clone();
            let mut reported = false;
            let stream = futures_util::stream::poll_fn(move |_| -> Poll<Option<Result<axum::body::Bytes, std::convert::Infallible>>> {
                if !reported { reported = true; polled.fetch_add(1, Ordering::SeqCst); changed.notify_one(); }
                Poll::Pending
            });
            let request = Request::builder()
                .method(Method::POST)
                .uri(path)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from_stream(stream))
                .unwrap();
            jobs.push(tokio::spawn(app.clone().oneshot(request)));
        }
        tokio::time::timeout(Duration::from_secs(2), async {
            while polled.load(Ordering::SeqCst) != 4 { changed.notified().await; }
        }).await.expect("body readers never started");
        let statuses = tokio::time::timeout(Duration::from_secs(16), async {
            let mut statuses = Vec::new();
            for task in &mut jobs { statuses.push(task.await.unwrap().unwrap().status()); }
            statuses
        }).await;
        for task in jobs { task.abort(); }
        assert_eq!(statuses.expect("incomplete JSON held all permits beyond 16 seconds"), vec![StatusCode::REQUEST_TIMEOUT; 4]);
        let (status, body) = post_on(&app, action, &payload).await;
        assert_eq!(status, StatusCode::OK, "after timeout: {body}");
    }
    tokio::join!(
        check_body_timeout(
            app.clone(),
            "/api/v1/predict/native",
            "predict/native",
            json!({"endpoint":"calc/cotrans","params":{"lat":12,"lon":120}}),
        ),
        check_body_timeout(
            app,
            "/api/v1/xuanshi/search",
            "xuanshi/search",
            json!({"q":"  "}),
        ),
    );
}

fn additional_cases() -> Vec<Case> {
    let moira = fixture(include_str!("../../horosa-qizheng/test-data/backend-moira-original-oracle.json"));
    let runyear = fixture(include_str!("../../horosa-cnyibu/test-data/backend-liureng-runyear-original.json"));
    let chart_python = fixture(include_str!("../../horosa-western/test-data/backend-chart3d-source-oracle.json"));
    let chart_java = fixture(include_str!("../../horosa-western/test-data/backend-chart3d-java-candidate.json"));
    let pd = fixture(include_str!("../../horosa-western/test-data/backend-pd-parameters-original.json"));
    let zr: Value = serde_json::from_reader(GzDecoder::new(&include_bytes!("../../horosa-contract/test-data/backend-zodiacal-release-original.json.gz")[..])).unwrap();
    let qimen: Value = serde_json::from_reader(GzDecoder::new(&include_bytes!("../../horosa-contract/test-data/backend-qimen-reference-original.json.gz")[..])).unwrap();
    let by = |v: &Value, key: &str, name: &str| v["cases"].as_array().unwrap().iter().find(|row| row[key] == name).unwrap().clone();
    let source = |endpoint, row: Value, key: &str, expected: Value| Case {endpoint, input:row[key].clone(),expected,tolerance:1e-8};
    let r = by(&runyear, "id", "birth-before-lichun");
    let m = by(&moira, "id", "cycle-000");
    let z = by(&zr, "name", "default-fortune-all-levels");
    let q = by(&qimen, "id", "default-year-only");
    let cp = by(&chart_python, "id", "helio-normalized");
    let cj = by(&chart_java, "id", "java-aspects-json");
    let p = by(&pd, "name", "string-integer");
    vec![
        source("liureng/runyear",r.clone(),"request",r["expected"].clone()),
        source("qizheng/moira",m.clone(),"request",m["expected"].clone()),
        source("predict/zr",z.clone(),"request",z["expected"].clone()),
        source("qimen/pan",q.clone(),"request",serde_json::from_str::<Value>(q["responseJson"].as_str().unwrap()).unwrap()["Result"].clone()),
        source("chart3d/python/state",cp.clone(),"params",cp["expected"].clone()),
        source("chart3d/state",cj.clone(),"params",cj["expected"].clone()),
        source("predict/pd",p.clone(),"params",json!({"pd":p["rows"]})),
    ]
}

#[tokio::test]
async fn additional_reference_endpoints_match_complete_source_results() {
    let mut differences = Vec::new();
    for case in additional_cases() {
        for (transport, (status, body)) in [("http",post(case.endpoint,&case.input).await), ("native",native(case.endpoint,&case.input).await)] {
            if status != StatusCode::OK {differences.push(format!("{transport} {}: {status} {body}",case.endpoint));continue;}
            assert_eq!(body["ResultCode"],0,"{transport} {} {body}",case.endpoint);
            assert_matches(&case.expected,&body["Result"],case.endpoint,case.tolerance);
        }
    }
    assert!(differences.is_empty(),"{}",differences.join("\n"));
}

#[tokio::test]
async fn additional_reference_endpoints_reject_nonobject_parameters() {
    for endpoint in ["liureng/runyear","qizheng/moira","predict/zr","qimen/pan","chart3d/python/state","chart3d/state","predict/pd"] {
        for params in [Value::Null,json!([]),json!(42)] {
            let (status, body) = native(endpoint,&params).await;
            assert_eq!(status,StatusCode::BAD_REQUEST,"{endpoint} {params}: {body}");
        }
    }
}

#[tokio::test]
async fn moira_nonmap_nested_arguments_follow_java_empty_map_coercion() {
    let f=fixture(include_str!("../../horosa-qizheng/test-data/backend-moira-original-oracle.json"));
    let rows:Vec<_>=f["cases"].as_array().unwrap().iter().filter(|row|row["scope"]=="controller").collect();
    assert_eq!(rows.len(),15,"independent Java controller recordings required");
    for row in rows {
        let (status,body)=native("qizheng/moira",&row["request"]).await;
        assert_eq!(status,StatusCode::OK,"{} {body}",row["id"]);
        assert_matches(&row["expected"],&body["Result"],row["id"].as_str().unwrap(),1e-8);
    }
}

#[tokio::test]
async fn expanded_aspect_requests_are_rejected_instead_of_allocating_unbounded_results() {
    let base=additional_cases().into_iter().find(|case|case.endpoint=="predict/pd").unwrap().input;
    let mut pd=base;pd["pdaspects"]=json!(vec![0;257]);
    let mut problems=Vec::new();
    for (endpoint, params) in [("chart3d/python/state",json!({"date":"2000-01-01","asporb":360,"aspects":vec![0;257],"orbitSamples":8})),("chart3d/state",json!({"date":"2000-01-01","time":"12:00:00","zone":"+00:00","lat":"0n00","lon":"0e00","asporb":360,"aspects":serde_json::to_string(&vec![0;257]).unwrap(),"orbitSamples":8})),("predict/pd",pd)] {
        let (status,_)=native(endpoint,&params).await;
        if status!=StatusCode::BAD_REQUEST {problems.push(format!("{endpoint}: {status}"));}
    }
    assert!(problems.is_empty(),"{}",problems.join("\n"));
}

#[tokio::test]
async fn primary_direction_nonlist_aspects_keep_the_reference_fallback() {
    let fixture = fixture(include_str!("../../horosa-western/test-data/backend-pd-parameters-original.json"));
    let row = fixture["cases"].as_array().unwrap().iter()
        .find(|row| row["name"] == "not-a-list").unwrap();
    let mut input = row["params"].clone();
    // PerChart ignores any non-list aspect selection, regardless of its text
    // length. This is the same fallback as the independently recorded row.
    input["pdaspects"] = json!("not-a-list".repeat(40));
    for (transport, (status, body)) in [
        ("http", post("predict/pd", &input).await),
        ("native", native("predict/pd", &input).await),
    ] {
        assert_eq!(status, StatusCode::OK, "{transport}: {body}");
        assert_matches(&json!({"pd":row["rows"]}), &body["Result"], transport, 1e-8);
    }
}

#[tokio::test]
async fn normalized_aspect_limits_cover_compatibility_and_nested_entrypoints() {
    let mut pd = additional_cases().into_iter()
        .find(|case| case.endpoint == "predict/pd").unwrap().input;
    pd.as_object_mut().unwrap().remove("pdaspects");
    pd["options"] = json!({"pdaspects":vec![0;257]});
    let mut td = pd.clone();
    td["pdaspects"] = json!(vec![0;257]);
    let chart = json!({"date":"2000-01-01", "time":"12:00:00", "zone":"+00:00",
        "lat":"0n00", "lon":"0e00", "asporb":360,
        "aspects":serde_json::to_string(&vec![0;257]).unwrap(), "orbitSamples":8});
    for (endpoint, input) in [
        ("predict/pd", pd.clone()),
        ("predict/pd", json!({"pd":pd.clone()})),
        ("predict/td", td),
        ("chart3d", chart),
    ] {
        let (status, body) = native(endpoint, &input).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{endpoint}: {body}");
    }
    let (status, body) = post("predict/native", &json!({
        "endpoint":"astro_predictive_native", "method":"primary_direction", "params":pd,
    })).await;
    // The compatibility gateway reports calculation errors as ENGINE_ERROR;
    // the core limit must still reject this path before expanding any rows.
    assert!(status.is_client_error() || status.is_server_error(), "legacy primary direction: {body}");
    assert!(body["message"].as_str().is_some_and(|message| message.contains("256")));
}

#[tokio::test]
async fn moira_external_entry_rejects_missing_anchor_data_instead_of_zero_degree_success() {
    let fixture=fixture(include_str!("../../horosa-qizheng/test-data/backend-moira-original-oracle.json"));
    let valid=fixture["cases"][0]["request"].clone();
    let mut missing_moon=valid.clone();
    missing_moon["chartObj"]["chart"]["objects"].as_array_mut().unwrap().retain(|point|point["id"]!="Moon");
    let mut invalid_anchor=valid.clone();
    invalid_anchor["chartObj"]["chart"]["objects"].as_array_mut().unwrap().iter_mut().find(|point|point["id"]=="Asc").unwrap()["lon"]=Value::Null;
    let mut invalid_star=valid.clone();
    invalid_star["chartObj"]["chart"]["objects"].as_array_mut().unwrap().iter_mut().find(|point|point["id"]=="Mars").unwrap()["lon"]=json!("NaN");
    let mut problems=Vec::new();
    for input in [json!({}),json!({"chartObj":{"chart":{}}}),missing_moon,invalid_anchor,invalid_star] {
        for (transport,(status,body)) in [("http",post("qizheng/moira",&input).await),("native",native("qizheng/moira",&input).await)] {
            if status!=StatusCode::BAD_REQUEST {problems.push(format!("{transport}: {status} ResultCode={}",body["ResultCode"]));}
        }
    }
    assert!(problems.is_empty(),"{}",problems.join("\n"));
}
