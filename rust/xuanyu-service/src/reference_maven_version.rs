//! Maven coordinates from the release classpath. Regenerate with
//! scripts/audit/reference-maven-versions.py --refresh after a reference upgrade.
use axum::{
    body::Bytes,
    extract::{FromRequest, Query, Request},
    http::{header, StatusCode},
    response::{IntoResponse, Response},
    Form,
};
use serde::Deserialize;
use serde_json::Value;
use std::{collections::HashMap, sync::LazyLock};

#[derive(Deserialize)]
struct Index {
    versions: HashMap<String, String>,
}

static INDEX: LazyLock<Index> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../data/reference/maven-versions.json"))
        .expect("verified Maven resource index")
});

const MISSING: &str = concat!(
    "{\r\n  \"ResultCode\" : 9999,\r\n  \"Result\" : \"java.lang.RuntimeException: ",
    "java.lang.RuntimeException: java.lang.NullPointerException: Cannot invoke ",
    "\\\"java.io.InputStream.close()\\\" because \\\"inStream\\\" is null\"\r\n}"
);

fn unknown() -> Response {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        [
            (header::CONTENT_TYPE, "application/json;charset=UTF-8"),
            (header::CACHE_CONTROL, "no-store"),
        ],
        MISSING,
    )
        .into_response()
}

type Coordinate = [Option<String>; 2];

fn field(key: &str) -> Option<usize> {
    ["groupid", "artifactid"]
        .iter()
        .position(|name| key.eq_ignore_ascii_case(name))
}

fn form_fields(pairs: Vec<(String, String)>) -> Coordinate {
    let mut fields = Coordinate::default();
    let mut seen = [false; 2];
    for (key, value) in pairs {
        if let Some(i) = field(&key) {
            // Servlet parameters with multiple values are arrays, not Maven coordinate strings.
            fields[i] = (!seen[i]).then_some(value);
            seen[i] = true;
        }
    }
    fields
}

pub(super) async fn lookup(request: Request) -> Response {
    let Ok(Query(query)) = Query::<Vec<(String, String)>>::try_from_uri(request.uri()) else {
        return unknown();
    };
    let mut coordinate = form_fields(query);
    let header_defaults = ["groupid", "artifactid"].map(|key| {
        request
            .headers()
            .get(key)
            .and_then(|v| v.to_str().ok())
            .map(str::to_owned)
    });
    let form = request
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|mime| mime.split(';').next() == Some("application/x-www-form-urlencoded"));
    if form && request.method() == axum::http::Method::POST {
        let Ok(Form(body)) = Form::<Vec<(String, String)>>::from_request(request, &()).await else {
            return unknown();
        };
        for (slot, value) in coordinate.iter_mut().zip(form_fields(body)) {
            if value.is_some() {
                *slot = value;
            }
        }
    } else {
        let Ok(body) = Bytes::from_request(request, &()).await else {
            return unknown();
        };
        if let Ok(Value::Object(object)) = serde_json::from_slice(&body) {
            for (key, value) in object {
                if let Some(i) = field(&key) {
                    coordinate[i] = match value {
                        Value::String(value) => Some(value),
                        Value::Null => None,
                        _ => Some(String::new()),
                    };
                }
            }
        }
    }
    let [group, artifact] =
        std::array::from_fn(|i| coordinate[i].as_ref().or(header_defaults[i].as_ref()));
    let Some(version) = group
        .zip(artifact)
        .and_then(|(group, artifact)| INDEX.versions.get(&format!("{group}/{artifact}")))
    else {
        return unknown();
    };
    (
        [
            (header::CONTENT_TYPE, "text/html;charset=UTF-8"),
            (header::CACHE_CONTROL, "no-store"),
        ],
        version.as_str(),
    )
        .into_response()
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::{to_bytes, Body},
        Extension,
    };
    use tower::ServiceExt;

    #[tokio::test]
    async fn maven_version_routes_match_packaged_responses_and_require_a_local_launch() {
        let local = crate::app().layer(Extension(
            crate::reference_runtime::LaunchProbe::from_environment(),
        ));
        let ordinary = crate::app()
            .oneshot(Request::get("/common/ver").body(Body::empty()).unwrap())
            .await
            .unwrap();
        assert_eq!(ordinary.status(), StatusCode::NOT_FOUND);
        for (uri, payload, expected) in [
            (
                "/common/ver?GROUPID=org.javassist&ArtifactId=javassist",
                None,
                Some("3.20.0-GA"),
            ),
            (
                "/common/ver",
                Some(r#"{"groupid":"boundless","artifactid":"boundless"}"#),
                Some("1.2.1.2"),
            ),
            (
                "/common/ver",
                Some(r#"{"groupid":"spacex","artifactid":"BaseComm"}"#),
                None,
            ),
            ("/common/ver", None, None),
        ] {
            let request = if payload.is_some() {
                Request::post(uri)
            } else {
                Request::get(uri)
            };
            let response = local
                .clone()
                .oneshot(
                    request
                        .header(header::CONTENT_TYPE, "application/json")
                        .body(Body::from(payload.unwrap_or_default()))
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(
                response.status(),
                if expected.is_some() {
                    StatusCode::OK
                } else {
                    StatusCode::INTERNAL_SERVER_ERROR
                }
            );
            let bytes = to_bytes(response.into_body(), 2048).await.unwrap();
            assert_eq!(&bytes[..], expected.unwrap_or(MISSING).as_bytes());
        }
    }
}
