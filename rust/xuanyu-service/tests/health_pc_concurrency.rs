use axum::{
    body::{to_bytes, Body},
    http::{Request, StatusCode},
};
use serde_json::{json, Value};
use std::{
    sync::{atomic::Ordering, mpsc, Mutex},
    thread,
    time::{Duration, Instant},
};
use tower::ServiceExt;
use xuanyu_service::{app, CALCULATION_SEMAPHORE, MAX_BODY_BYTES, METRICS};

static TEST_LOCK: Mutex<()> = Mutex::new(());

#[test]
fn liveness_responds_while_pc_calculation_waits_for_ephemeris() {
    let body = calculation_while_probing_liveness(
        "/api/v1/pc/operations",
        json!({"version":1,"operation":"astro.relative.chart",
            "params":{"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
                "lat":75,"lon":119.31666666666666,"hsys":3,"zodiacal":0}}),
    );
    assert_eq!(body["response"]["ResultCode"], 0, "{body}");
}

fn nongli_request(date: &str) -> Value {
    json!({"kind":"nongli","name":"日历样本","params":{
        "date":date,"time":"10:00:00","zone":"+08:00","latitude":39.9,
        "longitude":120.0,"gender":"male","options":{}
    }})
}

#[test]
fn liveness_responds_while_chart_calculation_waits_for_ephemeris() {
    let body = calculation_while_probing_liveness(
        "/api/v1/charts/calculate",
        nongli_request("2026-02-25"),
    );
    assert_eq!(body["coreVersion"], "rust-engine");
    assert!(body["result"].is_object());
}

#[test]
fn liveness_responds_while_v1_calculation_waits_for_ephemeris() {
    let body =
        calculation_while_probing_liveness("/api/v1/calculate", nongli_request("2026-03-19"));
    assert_eq!(body["contractVersion"], 1);
    assert!(body["result"].is_object());
}

#[test]
fn liveness_responds_while_dice_calculation_waits_for_ephemeris() {
    let body = calculation_while_probing_liveness(
        "/api/v1/predict/dice",
        json!({"date":"1990-01-01","time":"12:00:00","zone":"+08:00",
            "lat":"31n14","lon":"121e28","planet":"Moon","sign":"Scorpio","house":2}),
    );
    assert!(body["diceChart"].is_object());
}

#[test]
fn liveness_responds_while_persian_chart_waits_for_ephemeris() {
    let body = calculation_while_probing_liveness(
        "/api/v1/predict/persianchart",
        json!({"date":"2000-01-01","time":"12:00:00","zone":"+08:00",
            "lon":"120e00","lat":"30n00","datetime":"2020-01-01 12:00:00",
            "rateKey":"persian","direction":"direct"}),
    );
    assert_eq!(body["ResultCode"], 0);
}

fn calculation_while_probing_liveness(path: &'static str, payload: Value) -> Value {
    let _serial = TEST_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    // Keep the native lock busy so the real calculation cannot finish before
    // the health request. A single worker exposes blocking of the async runtime.
    let session = xuanyu_ephe::EphemerisSession::new(None).expect("ephemeris session");
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(1)
        .enable_all()
        .build()
        .expect("runtime");
    let (calculation_tx, calculation_rx) = mpsc::channel();
    runtime.spawn(async move {
        let request = Request::builder()
            .method("POST")
            .uri(path)
            .header("content-type", "application/json")
            .body(Body::from(payload.to_string()))
            .unwrap();
        let response = app().oneshot(request).await.expect("calculation response");
        let status = response.status();
        let body = to_bytes(response.into_body(), 16 * 1024 * 1024)
            .await
            .unwrap();
        calculation_tx
            .send((status, serde_json::from_slice::<Value>(&body).unwrap()))
            .unwrap();
    });

    let deadline = Instant::now() + Duration::from_secs(5);
    while METRICS.requests_active.load(Ordering::Relaxed) == 0 && Instant::now() < deadline {
        thread::sleep(Duration::from_millis(10));
    }
    let calculation_started = METRICS.requests_active.load(Ordering::Relaxed) > 0;
    // Let the accepted request enter the native calculation before probing.
    thread::sleep(Duration::from_millis(200));
    let calculation_pending = matches!(calculation_rx.try_recv(), Err(mpsc::TryRecvError::Empty));

    let (health_tx, health_rx) = mpsc::channel();
    runtime.spawn(async move {
        let request = Request::builder()
            .uri("/health/live")
            .body(Body::empty())
            .unwrap();
        let response = app().oneshot(request).await.expect("liveness response");
        let _ = health_tx.send(response.status());
    });
    let health = health_rx.recv_timeout(Duration::from_secs(2));
    drop(session);
    let calculation = calculation_rx.recv_timeout(Duration::from_secs(30));

    assert!(
        calculation_started && calculation_pending,
        "calculation did not wait for the native lock"
    );
    assert_eq!(
        health.expect("liveness was blocked by an unrelated calculation"),
        StatusCode::OK
    );
    let (status, body) =
        calculation.expect("calculation did not finish after the lock was released");
    assert_eq!(status, StatusCode::OK, "{body}");
    body
}

fn pending_request(path: &str) -> Request<Body> {
    Request::builder()
        .method("POST")
        .uri(path)
        .header("content-type", "application/json")
        .body(Body::from_stream(futures_util::stream::pending::<
            Result<axum::body::Bytes, std::io::Error>,
        >()))
        .unwrap()
}

#[test]
fn cancelling_a_pending_body_releases_the_active_request_count() {
    let _serial = TEST_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap();
    runtime.block_on(async {
        let active = || METRICS.requests_active.load(Ordering::Relaxed);
        let before = active();
        let capacity = CALCULATION_SEMAPHORE.available_permits();
        let router = app();
        for path in [
            "/api/v1/predict/native",
            "/api/v1/charts/calculate",
            "/api/v1/calculate",
        ] {
            let mut pending = Box::pin(router.clone().oneshot(pending_request(path)));
            assert!(futures_util::poll!(&mut pending).is_pending());
            assert_eq!(active(), before + 1, "{path}");
            drop(pending);
            assert_eq!(active(), before, "{path}");
            assert_eq!(
                CALCULATION_SEMAPHORE.available_permits(),
                capacity,
                "{path}"
            );
        }
    });
}

#[test]
fn cancelled_request_stops_counting_but_keeps_admission_until_native_work_finishes() {
    let _serial = TEST_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    let (locked_tx, locked_rx) = mpsc::channel();
    let (release_tx, release_rx) = mpsc::channel();
    let lock_holder = thread::spawn(move || {
        let _session = xuanyu_ephe::EphemerisSession::new(None).unwrap();
        locked_tx.send(()).unwrap();
        // Bound the wait even if a regression runs native work on the caller.
        let _ = release_rx.recv_timeout(Duration::from_secs(10));
    });
    locked_rx.recv_timeout(Duration::from_secs(5)).unwrap();
    let capacity = CALCULATION_SEMAPHORE.available_permits();
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap();
    runtime.block_on(async {
        let request = Request::builder()
            .method("POST")
            .uri("/api/v1/charts/calculate")
            .header("content-type", "application/json")
            .body(Body::from(nongli_request("2026-05-17").to_string()))
            .unwrap();
        let mut pending = Box::pin(app().oneshot(request));
        assert!(futures_util::poll!(&mut pending).is_pending());
        assert_eq!(METRICS.requests_active.load(Ordering::Relaxed), 1);
        drop(pending);
        assert_eq!(METRICS.requests_active.load(Ordering::Relaxed), 0);
        assert_eq!(CALCULATION_SEMAPHORE.available_permits(), capacity - 1);
    });
    release_tx.send(()).unwrap();
    lock_holder.join().unwrap();
    drop(runtime); // Wait for the detached blocking task.
    assert_eq!(CALCULATION_SEMAPHORE.available_permits(), capacity);
}

#[test]
fn calculation_admission_is_bounded_before_reading_the_body() {
    let _serial = TEST_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap();
    runtime.block_on(async {
        let capacity = CALCULATION_SEMAPHORE.available_permits();
        let _all = CALCULATION_SEMAPHORE
            .try_acquire_many(capacity as u32)
            .unwrap();
        let router = app();
        for path in [
            "/api/v1/charts/calculate",
            "/api/v1/calculate",
            "/api/v1/chart-rpc",
            "/api/v1/predict/dice",
            "/api/v1/predict/persianchart",
            "/predict/persianchart",
            "/api/v1/fengshui/three-original-native",
        ] {
            let response = tokio::time::timeout(
                Duration::from_secs(1),
                router.clone().oneshot(pending_request(path)),
            )
            .await
            .unwrap_or_else(|_| panic!("{path} read a body while at capacity"))
            .unwrap();
            assert_eq!(response.status(), StatusCode::TOO_MANY_REQUESTS, "{path}");
        }
    });
}

#[test]
fn both_calculation_envelopes_keep_the_eight_mib_body_limit() {
    let _serial = TEST_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap();
    runtime.block_on(async {
        let router = app();
        for path in ["/api/v1/charts/calculate", "/api/v1/calculate"] {
            for size in [MAX_BODY_BYTES, MAX_BODY_BYTES + 1] {
                let mut bytes = nongli_request("2026-04-07").to_string().into_bytes();
                bytes.resize(size, b' ');
                let request = Request::builder()
                    .method("POST")
                    .uri(path)
                    .header("content-type", "application/json")
                    .body(Body::from(bytes))
                    .unwrap();
                let response = router.clone().oneshot(request).await.unwrap();
                if size == MAX_BODY_BYTES {
                    assert_eq!(response.status(), StatusCode::OK, "{path}");
                } else {
                    assert_eq!(response.status(), StatusCode::PAYLOAD_TOO_LARGE, "{path}");
                    let body = to_bytes(response.into_body(), 1024).await.unwrap();
                    assert_eq!(
                        serde_json::from_slice::<Value>(&body).unwrap()["code"],
                        "PAYLOAD_TOO_LARGE"
                    );
                }
            }
        }
    });
}

fn request_readiness(runtime: &tokio::runtime::Runtime) -> mpsc::Receiver<(StatusCode, Value)> {
    let (tx, rx) = mpsc::channel();
    runtime.spawn(async move {
        let request = Request::builder()
            .uri("/health/ready")
            .body(Body::empty())
            .unwrap();
        let response = app().oneshot(request).await.expect("readiness response");
        let status = response.status();
        let body = to_bytes(response.into_body(), 64 * 1024).await.unwrap();
        let _ = tx.send((status, serde_json::from_slice(&body).unwrap()));
    });
    rx
}

#[test]
fn readiness_reports_busy_and_recovers_when_ephemeris_lock_is_released() {
    let _serial = TEST_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    let session = xuanyu_ephe::EphemerisSession::new(None).expect("ephemeris session");
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(1)
        .enable_all()
        .build()
        .expect("runtime");
    let first = request_readiness(&runtime).recv_timeout(Duration::from_secs(2));
    let second = request_readiness(&runtime).recv_timeout(Duration::from_secs(2));
    drop(session);
    let (status, body) = first.expect("readiness hung while ephemeris was busy");
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE, "{body}");
    assert_eq!(body["ephemeris"], "busy");
    assert_eq!(body["readiness"], false);
    let (status, body) = second.expect("repeated readiness hung behind an outstanding probe");
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE, "{body}");
    assert_eq!(body["ephemeris"], "busy");

    let deadline = Instant::now() + Duration::from_secs(5);
    loop {
        let (status, body) = request_readiness(&runtime)
            .recv_timeout(Duration::from_secs(2))
            .expect("recovery response");
        if status == StatusCode::OK {
            assert_eq!(body["ephemeris"], "ready");
            break;
        }
        assert!(
            Instant::now() < deadline,
            "readiness did not recover: {body}"
        );
        thread::sleep(Duration::from_millis(25));
    }
}

#[test]
fn overlapping_readiness_checks_succeed_after_brief_ephemeris_contention() {
    let _serial = TEST_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    let session = xuanyu_ephe::EphemerisSession::new(None).expect("ephemeris session");
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(1)
        .enable_all()
        .build()
        .expect("runtime");
    let first = request_readiness(&runtime);
    let second = request_readiness(&runtime);
    thread::sleep(Duration::from_millis(150));
    drop(session);
    for response in [first, second] {
        let (status, body) = response
            .recv_timeout(Duration::from_secs(2))
            .expect("readiness response");
        assert_eq!(status, StatusCode::OK, "{body}");
        assert_eq!(body["ephemeris"], "ready");
    }
}
