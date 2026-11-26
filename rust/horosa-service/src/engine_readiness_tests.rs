use axum::{
    body::Body,
    http::{Request, StatusCode},
};
use serde_json::{json, Value};
use std::{path::PathBuf, process::Command};
use tower::ServiceExt;

async fn probe(app: &axum::Router, uri: &str) -> (StatusCode, Value) {
    let response = app
        .clone()
        .oneshot(Request::builder().uri(uri).body(Body::empty()).unwrap())
        .await
        .unwrap();
    let status = response.status();
    let bytes = axum::body::to_bytes(response.into_body(), 1024 * 1024)
        .await
        .unwrap();
    (status, serde_json::from_slice(&bytes).unwrap())
}

// Each child owns a fresh, precisely named directory in the existing target.
struct ProbeDirectory(PathBuf);
impl Drop for ProbeDirectory {
    fn drop(&mut self) {
        for name in [
            "sepl_18.se1",
            "semo_18.se1",
            "seas_18.se1",
            "fixstars.cat",
            "sefstars.txt",
        ] {
            let _ = std::fs::remove_file(self.0.join(name));
        }
        let _ = std::fs::remove_dir(&self.0);
    }
}

#[tokio::test]
async fn readiness_requires_a_working_ephemeris_and_recovers() {
    if std::env::var_os("HOROSA_READY_TEST_CHILD").is_none() {
        let target = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../target")
            .canonicalize()
            .unwrap();
        let fixture = target.join(format!("horosa-ready-test-中文-{}", uuid::Uuid::new_v4()));
        let output = Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "storage_api::engine_readiness_tests::readiness_requires_a_working_ephemeris_and_recovers", "--nocapture"])
            .env("HOROSA_READY_TEST_CHILD", "1")
            .env("HOROSA_EPHE_PATH", fixture)
            .output().unwrap();
        assert!(
            output.status.success(),
            "{}\n{}",
            String::from_utf8_lossy(&output.stdout),
            String::from_utf8_lossy(&output.stderr)
        );
        return;
    }

    let target = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../target")
        .canonicalize()
        .unwrap();
    let fixture = PathBuf::from(std::env::var_os("HOROSA_EPHE_PATH").unwrap());
    assert_eq!(fixture.parent(), Some(target.as_path()));
    assert!(fixture
        .file_name()
        .unwrap()
        .to_string_lossy()
        .starts_with("horosa-ready-test-"));
    let app = crate::app();

    // A running HTTP listener is alive, but cannot calculate without data.
    let (live_status, live) = probe(&app, "/health/live").await;
    assert_eq!(live_status, StatusCode::OK);
    assert_eq!(live["liveness"], true);
    let (status, body) = probe(&app, "/health/ready").await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body["ephemeris"], "error");
    assert_eq!(body["readiness"], false);

    // File presence alone is insufficient: a damaged Moon data file must not
    // let the service advertise readiness via the analytical fallback.
    std::fs::create_dir(&fixture).unwrap();
    let _cleanup = ProbeDirectory(fixture.clone());
    let source =
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../web/src-tauri/resources/ephe");
    for name in ["sepl_18.se1", "fixstars.cat"] {
        std::fs::copy(source.join(name), fixture.join(name)).unwrap();
    }
    std::fs::write(fixture.join("semo_18.se1"), b"damaged ephemeris").unwrap();
    let (status, body) = probe(&app, "/api/v1/health/ready").await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body["ephemeris"], "error");

    // A valid Moon file alone is insufficient: the normal chart also uses
    // Chiron from the separate asteroid file.
    std::fs::copy(source.join("semo_18.se1"), fixture.join("semo_18.se1")).unwrap();
    let (status, body) = probe(&app, "/api/v1/health/ready").await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body["ephemeris"], "error");

    // The old catalogue covers Sirius, but the full chart needs the modern
    // catalogue as well (for example, Bharani / 41 Arietis).
    std::fs::copy(source.join("seas_18.se1"), fixture.join("seas_18.se1")).unwrap();
    let (status, body) = probe(&app, "/api/v1/health/ready").await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body["ephemeris"], "error");

    // A later successful probe must be allowed through; failures are not cached.
    std::fs::copy(source.join("sefstars.txt"), fixture.join("sefstars.txt")).unwrap();
    let (status, body) = probe(&app, "/api/v1/health/ready").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["ephemeris"], "ready");
    assert_eq!(body["readiness"], true);

    // The very next synthetic request uses the same real API and data path.
    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/charts/calculate")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "kind": "astrology", "name": "合成测试",
                        "params": {"date": "2000-01-01", "time": "12:00:00", "zone": "+08:00",
                            "latitude": 30.0, "longitude": 120.0, "gender": "male"}
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    let status = response.status();
    let bytes = axum::body::to_bytes(response.into_body(), 4 * 1024 * 1024)
        .await
        .unwrap();
    let body: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(status, StatusCode::OK, "{body}");
    assert!(body["result"].is_object());
}
