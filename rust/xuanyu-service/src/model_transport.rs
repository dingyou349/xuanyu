//! A loopback-only transport for the local web UI's user-configured models.
//! It is deliberately not exposed when the service listens on a network interface.
use axum::{
    body::Body,
    extract::State,
    http::{header, HeaderMap, HeaderName, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use futures_util::StreamExt;
use serde::Deserialize;
use serde_json::{json, Value};
use std::{collections::{BTreeMap, HashSet}, net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr}, time::Duration};

use crate::AppState;

pub(crate) const MAX_REQUEST_BYTES: usize = 2 * 1024 * 1024;
const MAX_RESPONSE_BYTES: usize = 8 * 1024 * 1024;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct TransportRequest {
    url: String,
    headers: BTreeMap<String, String>,
    method: Option<String>,
    body: Option<Value>,
}

fn failure(status: StatusCode, code: &'static str, message: &'static str) -> Response {
    (status, [(header::CACHE_CONTROL, "no-store")], Json(json!({"code": code, "message": message}))).into_response()
}

fn is_trusted_origin(value: &str) -> bool {
    matches!(value, "http://127.0.0.1:5173" | "http://localhost:5173")
}

fn authorized(state: &AppState, headers: &HeaderMap, post: bool) -> bool {
    let Some((port, _)) = &state.model_transport else { return false; };
    let Some(host) = headers.get(header::HOST).and_then(|value| value.to_str().ok()) else { return false; };
    let host = host.to_ascii_lowercase();
    if ![format!("127.0.0.1:{port}"), format!("localhost:{port}"), "127.0.0.1:5173".into(), "localhost:5173".into()].contains(&host) { return false; }
    let origin = headers.get(header::ORIGIN).and_then(|value| value.to_str().ok());
    if post && !origin.is_some_and(is_trusted_origin) { return false; }
    if origin.is_some_and(|value| !is_trusted_origin(value)) { return false; }
    if post && headers.get("x-xuanyu-model-transport").and_then(|value| value.to_str().ok()) != Some("1") { return false; }
    true
}

pub(crate) async fn capability(State(state): State<AppState>, headers: HeaderMap) -> Response {
    if !authorized(&state, &headers, false) {
        return failure(StatusCode::FORBIDDEN, "MODEL_TRANSPORT_FORBIDDEN", "本机模型转发不可用");
    }
    ([(header::CACHE_CONTROL, "no-store")], Json(json!({"service": "xuanyu-local-model-transport", "version": 1, "methods": ["POST", "GET"]}))).into_response()
}

fn is_iso_date(value: &str) -> bool {
    let bytes = value.as_bytes();
    bytes.len() == 10
        && bytes[4] == b'-'
        && bytes[7] == b'-'
        && bytes.iter().enumerate().all(|(i, b)| i == 4 || i == 7 || b.is_ascii_digit())
}

fn is_cline_user_balance_path(path: &str) -> bool {
    let Some(rest) = path.strip_prefix("/api/v1/users/") else { return false; };
    let Some(user_id) = rest.strip_suffix("/balance") else { return false; };
    !user_id.is_empty()
        && user_id.len() <= 128
        && user_id.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-'))
}

fn is_forwardable_ratelimit_header(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.len() <= 96
        && (lower.starts_with("x-ratelimit-")
            || lower.starts_with("anthropic-ratelimit-")
            || lower.starts_with("ratelimit-")
            || lower == "retry-after")
}

fn allowed_path(url: &reqwest::Url, list: bool) -> bool {
    let path = url.path();
    if list {
        let query: Vec<_> = url.query_pairs().collect();
        if path.ends_with("/models") {
            return query.is_empty() || (query.len() == 1 && matches!(query[0].0.as_ref(), "after_id" | "pageToken")
                && !query[0].1.is_empty() && query[0].1.len() <= 512 && !query[0].1.chars().any(char::is_control));
        }
        if path == "/api/monitor/usage/quota/limit" {
            return query.is_empty()
                || (query.len() == 1 && query[0].0.as_ref() == "type" && query[0].1.as_ref() == "2");
        }
        if matches!(
            path,
            "/user/balance"
                | "/v1/user/info"
                | "/v1/users/me/balance"
                | "/api/v1/key"
                | "/api/v1/credits"
                | "/api/v1/ai/cline/recommended-models"
                | "/api/v1/users/me"
                | "/api/v1/users/me/plan"
                | "/api/v1/users/me/plan/usage-limits"
                | "/api/v1/management/subscription/detail"
                | "/api/v1/management/payg/balance"
                | "/alpha/billing/credits"
                | "/coding/v1/usages"
                | "/v1/api/openplatform/coding_plan/remains"
                | "/v1/token_plan/remains"
                | "/api/profile/balance"
        ) || is_cline_user_balance_path(path)
            || path.ends_with("/v1/dashboard/billing/subscription")
            || path.ends_with("/v1/dashboard/billing/credit_grants")
        {
            return query.is_empty();
        }
        if path.ends_with("/v1/dashboard/billing/usage") {
            return query.iter().all(|(k, v)| matches!(k.as_ref(), "start_date" | "end_date") && is_iso_date(v.as_ref()));
        }
        return false;
    }
    if path == "/api/show" && url.host_str().is_some_and(is_explicit_loopback) && url.query().is_none() {
        return true;
    }
    let openai = path.ends_with("/chat/completions") || path.ends_with("/responses");
    let anthropic = path.ends_with("/messages");
    let gemini = path.contains("/models/") && (path.ends_with(":generateContent") || path.ends_with(":streamGenerateContent"));
    (openai || anthropic || gemini) && match url.query() {
        None => true,
        Some("alt=sse") => gemini && path.ends_with(":streamGenerateContent"),
        _ => false,
    }
}

fn is_explicit_loopback(host: &str) -> bool {
    matches!(host.to_ascii_lowercase().as_str(), "localhost" | "127.0.0.1" | "::1" | "[::1]")
}

/// Reject special-use addresses. IPv6 is deliberately restricted to public
/// unicast, excluding transition and documentation ranges.
pub(crate) fn is_public_address(address: IpAddr) -> bool {
    match address {
        IpAddr::V4(ip) => {
            let [a, b, c, _] = ip.octets();
            a != 0 && a < 224 && !ip.is_private() && !ip.is_loopback() && !ip.is_link_local()
                && !ip.is_documentation() && !ip.is_broadcast()
                && !(a == 100 && (64..=127).contains(&b))
                && !(a == 192 && b == 0 && c == 0)
                && !(a == 198 && (b == 18 || b == 19))
        }
        IpAddr::V6(ip) => {
            let s = ip.segments();
            (0x2000..=0x3fff).contains(&s[0])
                && !(s[0] == 0x2001 && s[1] < 0x0200)
                && !(s[0] == 0x2001 && s[1] == 0x0db8)
                && s[0] != 0x2002
                && !(s[0] == 0x3fff && s[1] < 0x1000)
        }
    }
}

async fn destination(url: &str, list: bool) -> Result<(reqwest::Url, Vec<SocketAddr>), ()> {
    if url.len() > 2048 { return Err(()); }
    let parsed = reqwest::Url::parse(url).map_err(|_| ())?;
    if !matches!(parsed.scheme(), "http" | "https") || !parsed.username().is_empty() || parsed.password().is_some()
        || parsed.fragment().is_some() || !allowed_path(&parsed, list) { return Err(()); }
    let host = parsed.host_str().ok_or(())?;
    let port = parsed.port_or_known_default().filter(|port| *port != 0).ok_or(())?;
    if is_explicit_loopback(host) {
        let addresses = if host.eq_ignore_ascii_case("localhost") {
            vec![SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), port), SocketAddr::new(IpAddr::V6(Ipv6Addr::LOCALHOST), port)]
        } else if host.contains(':') { vec![SocketAddr::new(IpAddr::V6(Ipv6Addr::LOCALHOST), port)] }
        else { vec![SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), port)] };
        return Ok((parsed, addresses));
    }
    let plain_host = host.trim_start_matches('[').trim_end_matches(']');
    if let Ok(ip) = plain_host.parse::<IpAddr>() {
        return if is_public_address(ip) { Ok((parsed, vec![SocketAddr::new(ip, port)])) } else { Err(()) };
    }
    let addresses: Vec<_> = tokio::time::timeout(Duration::from_secs(5), tokio::net::lookup_host((host, port)))
        .await.map_err(|_| ())?.map_err(|_| ())?.collect();
    if addresses.is_empty() || addresses.iter().any(|address| !is_public_address(address.ip())) { return Err(()); }
    Ok((parsed, addresses))
}

fn request_headers(input: BTreeMap<String, String>) -> Result<HeaderMap, ()> {
    if input.len() > 32 { return Err(()); }
    let mut result = HeaderMap::new();
    let mut seen = HashSet::new();
    for (name, value) in input {
        let lower = name.to_ascii_lowercase();
        if name.len() > 128 || value.len() > 8192 || !seen.insert(lower.clone())
            || matches!(lower.as_str(), "host" | "origin" | "referer" | "cookie" | "connection" | "content-length" | "transfer-encoding" | "upgrade" | "forwarded" | "content-type")
            || lower.starts_with("proxy-") || lower.starts_with("sec-") || lower.starts_with("x-forwarded-") { return Err(()); }
        let key = HeaderName::from_bytes(name.as_bytes()).map_err(|_| ())?;
        let value = HeaderValue::from_str(&value).map_err(|_| ())?;
        result.insert(key, value);
    }
    result.insert(header::CONTENT_TYPE, HeaderValue::from_static("application/json"));
    Ok(result)
}

pub(crate) async fn send(State(state): State<AppState>, headers: HeaderMap, Json(input): Json<TransportRequest>) -> Response {
    if !authorized(&state, &headers, true) {
        return failure(StatusCode::FORBIDDEN, "MODEL_TRANSPORT_FORBIDDEN", "本机模型转发不可用");
    }
    let list = match input.method.as_deref() {
        None | Some("POST") if input.body.as_ref().is_some_and(Value::is_object) => false,
        Some("GET") if input.body.is_none() => true,
        _ => return failure(StatusCode::BAD_REQUEST, "MODEL_TRANSPORT_INVALID", "模型请求格式无效"),
    };
    let Ok(outgoing_headers) = request_headers(input.headers) else {
        return failure(StatusCode::BAD_REQUEST, "MODEL_TRANSPORT_INVALID", "模型请求头无效");
    };
    let Ok((url, addresses)) = destination(&input.url, list).await else {
        let mut response = failure(StatusCode::BAD_REQUEST, "MODEL_TRANSPORT_DESTINATION", "模型地址不可用于本机转发");
        response.headers_mut().insert("x-xuanyu-transport-not-sent", HeaderValue::from_static("1"));
        return response;
    };
    let Some(permit) = state.model_transport.as_ref().and_then(|(_, limit)| limit.clone().try_acquire_owned().ok()) else {
        return failure(StatusCode::TOO_MANY_REQUESTS, "MODEL_TRANSPORT_BUSY", "本机模型请求过多，请稍后重试");
    };
    let Some(host) = url.host_str() else { return failure(StatusCode::BAD_REQUEST, "MODEL_TRANSPORT_DESTINATION", "模型地址无效"); };
    let client = match reqwest::Client::builder().no_proxy().redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(15)).timeout(Duration::from_secs(3600))
        .resolve_to_addrs(host, &addresses).build() {
        Ok(client) => client,
        Err(_) => return failure(StatusCode::BAD_GATEWAY, "MODEL_TRANSPORT_UNAVAILABLE", "本机模型转发不可用"),
    };
    let upstream_request = if list { client.get(url).headers(outgoing_headers) }
        else { client.post(url).headers(outgoing_headers).body(input.body.unwrap().to_string()) };
    let upstream = match upstream_request.send().await {
        Ok(response) => response,
        Err(_) => return failure(StatusCode::BAD_GATEWAY, "MODEL_TRANSPORT_UNAVAILABLE", "无法连接模型服务，请检查地址和网络"),
    };
    if upstream.status().is_redirection() {
        return failure(StatusCode::BAD_GATEWAY, "MODEL_TRANSPORT_REDIRECT", "模型服务返回了重定向，请填写最终接口地址");
    }
    let status = upstream.status();
    let content_type = upstream.headers().get(header::CONTENT_TYPE).cloned().unwrap_or_else(|| HeaderValue::from_static("application/octet-stream"));
    let rate_limit_headers: Vec<(HeaderName, HeaderValue)> = upstream
        .headers()
        .iter()
        .filter_map(|(name, value)| {
            if is_forwardable_ratelimit_header(name.as_str()) {
                if let Ok(text) = value.to_str() {
                    if !text.is_empty() && text.len() <= 512 && !text.chars().any(char::is_control) {
                        return Some((name.clone(), value.clone()));
                    }
                }
            }
            None
        })
        .collect();
    let stream = futures_util::stream::unfold((Box::pin(upstream.bytes_stream()), permit, 0usize, false), |(mut upstream, permit, total, ended)| async move {
        if ended { return None; }
        match upstream.next().await {
            Some(Ok(bytes)) if total.saturating_add(bytes.len()) <= MAX_RESPONSE_BYTES => {
                let next_total = total + bytes.len();
                Some((Ok::<_, std::io::Error>(bytes), (upstream, permit, next_total, false)))
            }
            Some(_) => Some((Err(std::io::Error::other("model response interrupted or too large")), (upstream, permit, total, true))),
            None => None,
        }
    });
    let mut builder = Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, content_type)
        .header(header::CACHE_CONTROL, "no-store");
    if !rate_limit_headers.is_empty() {
        let exposed = rate_limit_headers
            .iter()
            .map(|(name, _)| name.as_str())
            .collect::<Vec<_>>()
            .join(", ");
        if let Ok(exposed_val) = HeaderValue::from_str(&exposed) {
            builder = builder.header(header::ACCESS_CONTROL_EXPOSE_HEADERS, exposed_val);
        }
        for (name, value) in rate_limit_headers {
            builder = builder.header(name, value);
        }
    }
    builder.body(Body::from_stream(stream)).unwrap()
}
