use super::{brief, difference};
use crate::storage::Storage;
use axum::{
    body::{to_bytes, Body},
    http::{header, Request},
    Router,
};
use chrono::{FixedOffset, Utc};
use serde_json::{json, Value};
use std::collections::HashMap;
use tower::ServiceExt;

const ADMIN: &str = "synthetic-bazi-admin-token-012345";
const USER: &str = "synthetic-bazi-user-token-012345";

async fn request(app: &Router, endpoint: &str, body: &str, token: Option<&str>) -> (u16, Value) {
    let url = if endpoint.starts_with("/api/v1/") {
        endpoint.to_owned()
    } else {
        format!("/api/v1/reference/java{endpoint}")
    };
    let mut request = Request::post(url).header(header::CONTENT_TYPE, "application/json");
    if let Some(token) = token {
        request = request.header(header::AUTHORIZATION, format!("Bearer {token}"));
    }
    let response = app
        .clone()
        .oneshot(request.body(Body::from(body.to_owned())).unwrap())
        .await
        .unwrap();
    let status = response.status().as_u16();
    let bytes = to_bytes(response.into_body(), 4 * 1024 * 1024)
        .await
        .unwrap();
    (status, serde_json::from_slice(&bytes).unwrap())
}

fn check_clock(row: &Value, recorded: &Value, earliest: i64, latest: i64) -> i64 {
    let time = row["tm"].as_i64().unwrap();
    assert!(
        (earliest..=latest).contains(&time),
        "invalid pattern timestamp: {row}"
    );
    let offset = FixedOffset::east_opt(8 * 3600).unwrap();
    let formatted = chrono::DateTime::from_timestamp_millis(time)
        .unwrap()
        .with_timezone(&offset)
        .format("%Y-%m-%d %H:%M:%S")
        .to_string();
    assert_eq!(row["tmStr"], formatted);
    assert!(recorded["tm"].is_i64() && recorded["tmStr"].is_string());
    time
}

#[tokio::test]
async fn public_bazi_pattern_endpoint_exists_and_reports_source_validation() {
    let app = crate::app_with_storage(Storage::open_memory().await.unwrap());
    let (status, result) = request(&app, "/bazi/pattern", r#"{"year":"甲子"}"#, None).await;
    assert_eq!(
        (status, result),
        (
            500,
            json!({"ResultCode": 2000002, "Result": "miss.month.ganzi"})
        )
    );
}

#[tokio::test]
async fn bazi_pattern_matches_ordered_signed_source_replies() {
    let fixture: Value =
        serde_json::from_str(include_str!("../test-data/bazi-pattern-source.json")).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    let anonymous_app = crate::app_with_storage(Storage::open_memory().await.unwrap());
    let auth_app =
        crate::app_with_storage(Storage::open_memory().await.unwrap()).layer(axum::Extension(
            crate::reference_techniques::PatternAccess::local(Some(USER), Some(ADMIN)).unwrap(),
        ));
    let mut cached = HashMap::new();
    let mut update = None;
    let mut chart_request = None;
    let mut completed = 0;
    for case in cases {
        let endpoint = case["endpoint"].as_str().unwrap();
        let token = match case["role"].as_str().unwrap() {
            "admin" => Some(ADMIN),
            "user" => Some(USER),
            "anonymous" => None,
            role => panic!("unknown fixture role: {role}"),
        };
        let app = if token.is_some() {
            &auth_app
        } else {
            &anonymous_app
        };
        let mut expected = case["response"].clone();
        let earliest = Utc::now().timestamp_millis();
        let (status, actual) =
            request(app, endpoint, case["requestText"].as_str().unwrap(), token).await;
        let latest = Utc::now().timestamp_millis();
        assert_eq!(
            u64::from(status),
            case["httpStatus"].as_u64().unwrap(),
            "{}: {}",
            case["id"],
            brief(&actual)
        );
        if case.get("pillars").is_some() {
            for field in ["year", "month", "day", "time"] {
                assert_eq!(
                    actual["Result"]["bazi"]["fourColumns"][field]["ganzi"],
                    case["pillars"][field]
                );
            }
            chart_request = Some((earliest, latest));
            completed += 1;
            continue;
        }
        if status == 200 && endpoint == "/bazi/pattern/update" {
            update = Some((earliest, latest));
        }
        if status == 200 && endpoint == "/bazi/pattern" {
            for field in ["Male", "Female"] {
                let prior = &expected["Result"][field];
                let now = &actual["Result"][field];
                let source_time = prior["tm"].as_i64().unwrap();
                let value = now["tm"].as_i64().unwrap();
                let key = (
                    field,
                    prior["year"].to_string(),
                    prior["month"].to_string(),
                    prior["date"].to_string(),
                    prior["time"].to_string(),
                    source_time,
                );
                let time = if let Some(cached_time) = cached.get(&key) {
                    assert_eq!(
                        value, *cached_time,
                        "unchanged source timestamp must stay unchanged"
                    );
                    check_clock(now, prior, *cached_time, *cached_time)
                } else {
                    let (begin, end) = match (case["id"].as_str().unwrap(), field) {
                        ("pattern/admin-reread", "Male") => {
                            update.expect("reference update precedes reread")
                        }
                        ("pattern/birth-first-read" | "pattern/direct-first-read", _) => {
                            chart_request.expect("calculation precedes the first reading")
                        }
                        _ => (earliest, latest),
                    };
                    let time = check_clock(now, prior, begin, end);
                    cached.insert(key, time);
                    time
                };
                expected["Result"][field]["tm"] = json!(time);
                expected["Result"][field]["tmStr"] = now["tmStr"].clone();
            }
        }
        let problem = difference(&expected, &actual, "");
        assert!(
            problem.is_none(),
            "{}: {}",
            case["id"],
            problem.unwrap_or_default()
        );
        completed += 1;
    }
    assert_eq!(completed, 40);
}

#[tokio::test]
async fn bazi_pattern_verifies_local_roles_before_touching_storage() {
    use crate::reference_techniques::PatternAccess;
    let store = Storage::open_memory().await.unwrap();
    let test_app = crate::app_with_storage(store.clone());
    let disabled = test_app
        .clone()
        .layer(axum::Extension(PatternAccess::Disabled));
    let local = test_app.layer(axum::Extension(
        PatternAccess::local(Some(USER), Some(ADMIN)).unwrap(),
    ));
    let body =
        r#"{"year":"甲子","month":"丙寅","date":"甲子","time":"甲子","role":"admin","readonly":0}"#;
    assert_eq!(
        request(&disabled, "/bazi/pattern", body, Some(ADMIN))
            .await
            .0,
        404
    );
    for (token, expected) in [
        (Some(USER), 2_000_006),
        (Some("incorrect"), 2_000_005),
        (None, 2_000_005),
    ] {
        let (status, result) = request(&local, "/bazi/pattern/update", body, token).await;
        assert_eq!(status, 500);
        assert_eq!(result["ResultCode"], expected);
    }
    async fn count(store: &Storage) -> i64 {
        sqlx::query_scalar("SELECT count(*) FROM bazi_pattern_records")
            .fetch_one(&store.pool)
            .await
            .unwrap()
    }
    assert_eq!(count(&store).await, 0);
    assert_eq!(
        request(&local, "/bazi/pattern/update", body, Some(ADMIN)).await,
        (200, json!({"ResultCode": 0, "Result": {}}))
    );
    assert_eq!(count(&store).await, 2);
    let (status, result) = request(&local, "/bazi/pattern", body, None).await;
    assert_eq!(status, 200);
    assert_eq!(result["Result"]["readonly"], 1);
    assert_eq!(result["Result"]["Female"]["_id"], "女甲子丙寅甲子甲子");
    assert_eq!(result["Result"]["Male"]["_id"], "男甲子丙寅甲子甲子");
}

#[tokio::test]
async fn bazi_pattern_preserves_native_calculation_aliases_and_local_scope() {
    use crate::reference_techniques::PatternAccess;
    let fixture: Value =
        serde_json::from_str(include_str!("../test-data/bazi-pattern-source.json")).unwrap();
    let birth = fixture["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|case| case["id"] == "pattern/birth-initializes")
        .unwrap();
    let input: Value = serde_json::from_str(birth["requestText"].as_str().unwrap()).unwrap();
    let query = json!({
        "year": birth["pillars"]["year"],
        "month": birth["pillars"]["month"],
        "date": birth["pillars"]["day"],
        "time": birth["pillars"]["time"],
    })
    .to_string();
    for endpoint in ["reference/java/bazi/birth", "bazi/birth"] {
        let store = Storage::open_memory().await.unwrap();
        let local = crate::app_with_storage(store.clone());
        let disabled = local
            .clone()
            .layer(axum::Extension(PatternAccess::Disabled));
        let body = json!({"endpoint": endpoint, "params": input}).to_string();
        let chart = request(&disabled, "/api/v1/predict/native", &body, None).await;
        assert_eq!(chart.0, 200);
        let count: i64 = sqlx::query_scalar("SELECT count(*) FROM bazi_pattern_records")
            .fetch_one(&store.pool)
            .await
            .unwrap();
        assert_eq!(count, 0);
        assert_eq!(
            request(&local, "/api/v1/predict/native", &body, None).await,
            chart
        );
        let (status, pattern) = request(&local, "/bazi/pattern", &query, None).await;
        assert_eq!(status, 200);
        assert!(pattern["Result"]["Male"]["_id"].is_string());
        assert!(pattern["Result"]["Female"]["_id"].is_string());
    }
}
