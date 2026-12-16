//! Calendar and epoch fields of the local reference Java SystemController.
use axum::{
    http::{header, HeaderValue},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use chrono::{DateTime, Datelike, FixedOffset, Local, Timelike};
use serde_json::json;

use crate::AppState;

#[derive(Clone, Copy)]
enum ClockValue {
    Epoch,
    Time,
    Detail,
    PreviousMonth,
}

const CLOCK_ROUTES: [(&str, ClockValue); 4] = [
    ("/common/time", ClockValue::Epoch),
    ("/common/tm", ClockValue::Time),
    ("/common/tmdetail", ClockValue::Detail),
    ("/common/prevmonth", ClockValue::PreviousMonth),
];

pub(super) fn router() -> Router<AppState> {
    let mut app = Router::new();
    for (path, value) in CLOCK_ROUTES {
        let read = move || async move { value.response(Local::now().fixed_offset()) };
        app = app.route(path, get(read).post(read));
    }
    app
}

impl ClockValue {
    fn response(self, now: DateTime<FixedOffset>) -> Response {
        // The upstream interceptor wraps void handlers only. time() and prevmonth()
        // return scalar text directly, even when the request is sent as JSON.
        let (body, content_type) = match self {
            Self::Epoch => (now.timestamp_millis().to_string().into_response(), "text/html;charset=UTF-8"),
            Self::Time => (Json(json!({
                "ResultCode": 0, "Result": {"Time": now.timestamp_millis()}
            })).into_response(), "application/json;charset=UTF-8"),
            Self::Detail => (Json(json!({
                "ResultCode": 0,
                "Result": {
                    "Year": now.year(), "Month": now.month0(), "Day": now.day(),
                    "Hour": now.hour(), "Minute": now.minute(), "Second": now.second(),
                    "Milli": now.timestamp_subsec_millis(), "WeekDay": now.weekday().number_from_sunday()
                }
            })).into_response(), "application/json;charset=UTF-8"),
            Self::PreviousMonth => {
                let (year, month) = if now.month() == 1 {
                    (now.year() - 1, 12)
                } else {
                    (now.year(), now.month() - 1)
                };
                (format!("{year:04}-{month:02}").into_response(), "text/html;charset=UTF-8")
            }
        };
        let mut response = body;
        response
            .headers_mut()
            .insert(header::CONTENT_TYPE, HeaderValue::from_static(content_type));
        response
            .headers_mut()
            .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
        response
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::{to_bytes, Body},
        http::{Method, Request, StatusCode},
        Extension,
    };
    use chrono::TimeZone;
    use serde_json::Value;
    use tower::ServiceExt;

    async fn text(response: Response) -> String {
        String::from_utf8(to_bytes(response.into_body(), 4096).await.unwrap().to_vec()).unwrap()
    }

    #[tokio::test]
    async fn fixed_instants_match_original_java_in_two_server_timezones() {
        // Captured on the original Java controller (clock-source-only instrumentation).
        for (ms, offset, year, month, day, hour, weekday, previous) in [
            (1_704_038_400_000, 8, 2024, 0, 1, 0, 2, "2023-12"),
            (1_704_038_400_000, 0, 2023, 11, 31, 16, 1, "2023-11"),
            (1_709_222_400_000, 8, 2024, 2, 1, 0, 6, "2024-02"),
            (1_709_222_400_000, 0, 2024, 1, 29, 16, 5, "2024-01"),
        ] {
            let now = FixedOffset::east_opt(offset * 3600)
                .unwrap()
                .timestamp_millis_opt(ms)
                .single()
                .unwrap();
            let detail: Value =
                serde_json::from_str(&text(ClockValue::Detail.response(now)).await).unwrap();
            assert_eq!(
                detail,
                json!({"ResultCode":0,"Result":{"Year":year,"Month":month,
                "Day":day,"Hour":hour,"Minute":0,"Second":0,"Milli":0,"WeekDay":weekday}})
            );
            assert_eq!(
                text(ClockValue::PreviousMonth.response(now)).await,
                previous
            );
            assert_eq!(text(ClockValue::Epoch.response(now)).await, ms.to_string());
            let wrapped: Value =
                serde_json::from_str(&text(ClockValue::Time.response(now)).await).unwrap();
            assert_eq!(wrapped, json!({"ResultCode":0,"Result":{"Time":ms}}));
        }
    }

    #[tokio::test]
    async fn local_get_and_post_ignore_client_clock_and_shared_router_hides_remote_routes() {
        let ordinary = crate::app();
        let local = crate::app().layer(Extension(
            crate::reference_runtime::LaunchProbe::from_environment(),
        ));
        for (path, value) in CLOCK_ROUTES {
            for method in [Method::GET, Method::POST] {
                let request = || {
                    Request::builder()
                        .method(method.clone())
                        .uri(format!("{path}?time=0&zone=UTC"))
                        .header(header::CONTENT_TYPE, "application/json")
                        .body(Body::from(r#"{"time":0}"#))
                        .unwrap()
                };
                let denied = ordinary.clone().oneshot(request()).await.unwrap();
                assert_eq!(denied.status(), StatusCode::NOT_FOUND);
                let before = Local::now().timestamp_millis();
                let allowed = local.clone().oneshot(request()).await.unwrap();
                let after = Local::now().timestamp_millis();
                assert_eq!(allowed.status(), StatusCode::OK);
                assert_eq!(allowed.headers()[header::CACHE_CONTROL], "no-store");
                let json_type = matches!(value, ClockValue::Time | ClockValue::Detail);
                assert_eq!(
                    allowed.headers()[header::CONTENT_TYPE],
                    if json_type {
                        "application/json;charset=UTF-8"
                    } else {
                        "text/html;charset=UTF-8"
                    }
                );
                let body = text(allowed).await;
                match value {
                    ClockValue::Epoch => {
                        assert!((before..=after).contains(&body.parse::<i64>().unwrap()))
                    }
                    ClockValue::Time => {
                        let wrapped: Value = serde_json::from_str(&body).unwrap();
                        assert!(
                            (before..=after).contains(&wrapped["Result"]["Time"].as_i64().unwrap())
                        );
                    }
                    ClockValue::Detail => {
                        let wrapped: Value = serde_json::from_str(&body).unwrap();
                        assert!(wrapped["Result"]["Year"].as_i64().unwrap() >= 1970);
                    }
                    ClockValue::PreviousMonth => assert_eq!(body.len(), 7),
                }
            }
        }
    }
}
