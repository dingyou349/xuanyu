//! The v3.14 auxiliary methods use the same kernels through HTTP and Tauri.
//! Synthetic requests only; the router has no storage attached.
use axum::body::Body;
use axum::http::{header, Method, Request, StatusCode};
use serde_json::{json, Value};
use tower::ServiceExt;

async fn post(method: &str, params: Value) -> (StatusCode, Value) {
    let response = xuanyu_service::app()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/predict/native")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({"endpoint":"astro_predictive_native","method":method,"params":params})
                        .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    let status = response.status();
    let bytes = axum::body::to_bytes(response.into_body(), 16 * 1024 * 1024)
        .await
        .unwrap();
    (status, serde_json::from_slice(&bytes).unwrap())
}
fn birth() -> Value {
    json!({"date":"1975/02/10","time":"21:15:00","zone":"-08:00",
        "lat":"47n36","lon":"122w20","hsys":1,"zodiacal":1,
        "siderealAyanamsa":"fagan_bradley","westNodeType":"true"})
}

#[tokio::test]
async fn transform_http_uses_identical_native_options_and_full_payload() {
    let mut params = birth();
    params["options"] = json!({"transformKind":"nodeHouses","transformVariant":"classic",
        "topocentricMoon":1,"termsVariant":4,"lotProjection":"sign","lotReversal":0,
        "houseCuspAdvance":0,"orbScale":0.75,"orbs":{"Sun":12,"Moon":8}});
    let (status, body) = post("transformchart", params.clone()).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert_eq!(body["Result"]["kind"], "nodeHouses");
    assert_eq!(body["Result"]["natalHorizon"], true);
    assert_eq!(body["Result"]["positions"][0]["id"], "Sun");
    let direct =
        xuanyu_western::astro_direction_swiss_original::calculate("transformchart", &params)
            .unwrap();
    assert_eq!(body["Result"], direct);
}

#[tokio::test]
async fn zodiac_http_preserves_all_versions_rows_and_crossings() {
    let mut params = birth();
    params["zodiacVersion"] = json!("z14");
    let (status, body) = post("zodiacsystems", params.clone()).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    let result = &body["Result"];
    assert_eq!(result["version"], "z14");
    assert_eq!(result["versions"].as_array().unwrap().len(), 19);
    assert_eq!(result["wheel"].as_array().unwrap().len(), 14);
    assert_eq!(result["houses13Cusps"].as_array().unwrap().len(), 13);
    assert_eq!(result["rows"].as_array().unwrap().len(), 28);
    assert_eq!(result["around"].as_array().unwrap().len(), 10);
    assert!(result["year"]
        .as_array()
        .unwrap()
        .iter()
        .all(|row| row["id"] != "Moon"));
    assert_eq!(
        result,
        &xuanyu_western::astro_direction_swiss_original::calculate("zodiacsystems", &params)
            .unwrap()
    );
}

#[tokio::test]
async fn polar_epoch_http_returns_explicit_unavailability_without_a_chart() {
    let mut params = birth();
    params["lat"] = json!("89n59");
    params["transformKind"] = json!("epoch");
    let (status, body) = post("transformchart", params).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["Result"]["momentFailed"], true);
    assert!(body["Result"].get("chart").is_none());
    assert!(body["Result"].get("positions").is_none());
}

#[tokio::test]
async fn malformed_auxiliary_requests_do_not_return_plausible_results() {
    for method in ["transformchart", "zodiacsystems"] {
        for params in [json!([]), json!({"date":"not-a-date"})] {
            let (status, body) = post(method, params).await;
            assert!(!status.is_success(), "{body}");
            assert!(body.get("Result").is_none(), "{body}");
            assert!(body["code"].is_string(), "{body}");
        }
    }
}
