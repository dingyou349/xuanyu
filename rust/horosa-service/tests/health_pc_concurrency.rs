use axum::{
    body::{to_bytes, Body},
    http::{Request, StatusCode},
};
use horosa_service::{app, METRICS};
use serde_json::{json, Value};
use std::{
    sync::{atomic::Ordering, mpsc, Mutex},
    thread,
    time::{Duration, Instant},
};
use tower::ServiceExt;

static TEST_LOCK: Mutex<()> = Mutex::new(());

#[test]
fn liveness_responds_while_pc_calculation_waits_for_ephemeris() {
    let _serial = TEST_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    // Keep the native lock busy so the real calculation cannot finish before
    // the health request. A single worker exposes blocking of the async runtime.
    let session = horosa_ephe::EphemerisSession::new(None).expect("ephemeris session");
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(1)
        .enable_all()
        .build()
        .expect("runtime");
    let (calculation_tx, calculation_rx) = mpsc::channel();
    runtime.spawn(async move {
        let request = Request::builder()
            .method("POST")
            .uri("/api/v1/pc/operations")
            .header("content-type", "application/json")
            .body(Body::from(
                json!({"version":1,"operation":"astro.relative.chart",
                "params":{"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
                    "lat":75,"lon":119.31666666666666,"hsys":3,"zodiacal":0}})
                .to_string(),
            ))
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
    assert_eq!(body["response"]["ResultCode"], 0, "{body}");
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
    let session = horosa_ephe::EphemerisSession::new(None).expect("ephemeris session");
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
    let session = horosa_ephe::EphemerisSession::new(None).expect("ephemeris session");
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
