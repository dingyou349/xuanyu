//! Async IPC wrappers. Synchronous library dispatch stays callable by the
//! existing native protocol tests, but it is never run on the IPC thread.
use serde_json::{json, Value};
use std::sync::{Arc, OnceLock};
use tauri::{
    ipc::{CommandArg, CommandItem, InvokeBody, InvokeError},
    Runtime,
};
use tauri_plugin_opener::OpenerExt;
use tokio::sync::Semaphore;

static XUANSHI_RESOURCE_ERROR: OnceLock<String> = OnceLock::new();
static DIANJI_RESOURCE_ERROR: OnceLock<String> = OnceLock::new();

fn universal_capacity() -> Arc<Semaphore> {
    static CAPACITY: OnceLock<Arc<Semaphore>> = OnceLock::new();
    CAPACITY.get_or_init(|| Arc::new(Semaphore::new(4))).clone()
}

async fn run_universal<F>(capacity: Arc<Semaphore>, work: F) -> Result<Value, String>
where
    F: FnOnce() -> Result<Value, String> + Send + 'static,
{
    let permit = capacity
        .try_acquire_owned()
        .map_err(|_| "原生查询繁忙，请稍后重试".to_owned())?;
    tauri::async_runtime::spawn_blocking(move || {
        let _permit = permit;
        work()
    })
    .await
    .map_err(|error| format!("原生查询未能完成：{error}"))?
}

fn payload_from_ipc(body: &InvokeBody) -> Result<Value, String> {
    match body {
        InvokeBody::Json(Value::Object(args)) => {
            Ok(args.get("payload").cloned().unwrap_or_else(|| json!({})))
        }
        InvokeBody::Json(_) | InvokeBody::Raw(_) => Err("原生 IPC 请求必须是 JSON 对象".to_owned()),
    }
}

/// `Option<Value>` merges a missing key and JSON null during Tauri argument
/// deserialization. Read the actual invocation body to preserve the distinction.
pub(crate) struct NativePayload(Value);

impl<'de, R: Runtime> CommandArg<'de, R> for NativePayload {
    fn from_command(command: CommandItem<'de, R>) -> Result<Self, InvokeError> {
        payload_from_ipc(command.message.payload())
            .map(Self)
            .map_err(Into::into)
    }
}

pub(crate) fn record_resource_error(message: String) {
    let _ = XUANSHI_RESOURCE_ERROR.set(message);
}

pub(crate) fn record_dianji_resource_error(message: String) {
    let _ = DIANJI_RESOURCE_ERROR.set(message);
}

async fn query_xuanshi(action: String, payload: Value) -> Result<Value, String> {
    if let Some(error) = XUANSHI_RESOURCE_ERROR.get() {
        return Err(error.clone());
    }
    crate::xuanshi_runtime::query(action, payload).await
}

async fn query_dianji(action: String, payload: Value) -> Result<Value, String> {
    if let Some(error) = DIANJI_RESOURCE_ERROR.get() {
        return Err(error.clone());
    }
    crate::dianji_runtime::query(action, payload).await
}

#[tauri::command]
pub(crate) async fn xuanshi_rpc(action: String, payload: NativePayload) -> Result<Value, String> {
    query_xuanshi(action, payload.0).await
}

#[tauri::command]
pub(crate) async fn dianji_rpc(action: String, payload: NativePayload) -> Result<Value, String> {
    query_dianji(action, payload.0).await
}

#[tauri::command]
pub(crate) async fn universal_backend_rpc(
    endpoint: String,
    payload: NativePayload,
) -> Result<Value, String> {
    let clean = endpoint.trim_start_matches('/');
    if let Some(action) = clean.strip_prefix("xuanshi/") {
        return query_xuanshi(action.to_owned(), payload.0).await;
    }
    if let Some(action) = clean.strip_prefix("dianji/") {
        return query_dianji(action.to_owned(), payload.0).await;
    }
    run_universal(universal_capacity(), move || {
        crate::universal_backend_rpc(endpoint, Some(payload.0))
    })
    .await
}

fn trusted_oauth_authorization_url(url: &str, endpoints: [&str; 2]) -> bool {
    if url.len() > 4096 {
        return false;
    }
    let (endpoint, query) = url.split_once('?').unwrap_or((url, ""));
    endpoints.contains(&endpoint)
        && query
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"-._~!$&'()*+,;=:@/?%".contains(&byte))
        && query.split('%').skip(1).all(|escape| {
            escape
                .as_bytes()
                .get(..2)
                .is_some_and(|digits| digits.iter().all(u8::is_ascii_hexdigit))
        })
}

macro_rules! oauth_provider {
    ($trusted_fn:ident, $open_fn:ident, $provider:literal, [$ep1:literal, $ep2:literal $(,)?]) => {
        fn $trusted_fn(url: &str) -> bool {
            trusted_oauth_authorization_url(url, [$ep1, $ep2])
        }

        #[tauri::command]
        pub(crate) async fn $open_fn(
            window: tauri::WebviewWindow,
            url: String,
        ) -> Result<(), String> {
            open_oauth_authorization(window, url, $trusted_fn, $provider).await
        }
    };
}

oauth_provider!(
    trusted_github_authorization_url,
    open_github_authorization,
    "GitHub",
    [
        "https://github.com/login/oauth/authorize",
        "https://github.com:443/login/oauth/authorize",
    ]
);
oauth_provider!(
    trusted_google_authorization_url,
    open_google_authorization,
    "Google",
    [
        "https://accounts.google.com/o/oauth2/v2/auth",
        "https://accounts.google.com:443/o/oauth2/v2/auth",
    ]
);
oauth_provider!(
    trusted_discord_authorization_url,
    open_discord_authorization,
    "Discord",
    [
        "https://discord.com/oauth2/authorize",
        "https://discord.com:443/oauth2/authorize",
    ]
);
oauth_provider!(
    trusted_qq_authorization_url,
    open_qq_authorization,
    "QQ",
    [
        "https://graph.qq.com/oauth2.0/authorize",
        "https://graph.qq.com:443/oauth2.0/authorize",
    ]
);
oauth_provider!(
    trusted_linux_do_authorization_url,
    open_linux_do_authorization,
    "LINUX DO",
    [
        "https://connect.linux.do/oauth2/authorize",
        "https://connect.linux.do:443/oauth2/authorize",
    ]
);

async fn open_oauth_authorization(
    window: tauri::WebviewWindow,
    url: String,
    trusted: fn(&str) -> bool,
    provider: &'static str,
) -> Result<(), String> {
    if window.label() != "main" || !trusted(&url) {
        return Err(format!("{provider} 授权链接不受信任"));
    }
    tauri::async_runtime::spawn_blocking(move || {
        window
            .opener()
            .open_url(url, None::<&str>)
            .map_err(|_| format!("无法打开 {provider} 授权页面"))
    })
    .await
    .map_err(|_| format!("无法打开 {provider} 授权页面"))?
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    mod source_protocol_cases {
        include!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../rust/xuanyu-service/src/reference_protocol_cases.rs"));
    }
    use std::{
        sync::{mpsc, Condvar, Mutex},
        thread,
        time::{Duration, Instant},
    };

    static COMMAND_TEST_LOCK: Mutex<()> = Mutex::new(());

    #[test]
    fn github_authorization_requires_the_canonical_https_endpoint() {
        let endpoint = "https://github.com/login/oauth/authorize";
        let authorization = format!("{endpoint}?client_id=fixture&state=synthetic&redirect_uri=https%3A%2F%2Fxuanyu.example");
        let longest = format!("{endpoint}?{}", "q".repeat(4095 - endpoint.len()));
        assert!(trusted_github_authorization_url(&authorization));
        assert!(trusted_github_authorization_url(&authorization.replace("github.com", "github.com:443")));
        assert!(trusted_github_authorization_url(&longest));
        let oversized = longest + "q";
        for invalid in [
            oversized.as_str(),
            "https://github.com/login/oauth/authorize#",
            "https://github.com/login/oauth/authorize?state=%xyz",
            "https://github.com/login/oauth/authorize?state=two words",
            "https://github.com:00443/login/oauth/authorize",
            "https://github.com/login/oauth/token",
            "https://github.com.example.test/login/oauth/authorize",
            "https://name@github.com/login/oauth/authorize",
            "https://github.com/x/../login/oauth/authorize",
            "http://github.com/login/oauth/authorize",
            "https://openapi.alipay.com/pay",
        ] {
            assert!(!trusted_github_authorization_url(invalid), "{invalid}");
        }
    }

    #[test]
    fn google_authorization_uses_only_its_secure_browser_endpoint() {
        let url = "https://accounts.google.com/o/oauth2/v2/auth?client_id=fixture&state=synthetic";
        assert!(trusted_google_authorization_url(url));
        assert!(trusted_google_authorization_url(
            &url.replace("accounts.google.com", "accounts.google.com:443")
        ));
        assert!(!trusted_github_authorization_url(url));
        assert!(!trusted_google_authorization_url(
            &url.replace("accounts.google.com", "accounts.google.com.example.test")
        ));
        assert!(!trusted_google_authorization_url(&format!("{url}#fragment")));
    }

    #[test]
    fn discord_authorization_uses_only_its_secure_browser_endpoint() {
        let url = "https://discord.com/oauth2/authorize?client_id=fixture&state=synthetic";
        assert!(trusted_discord_authorization_url(url));
        assert!(trusted_discord_authorization_url(
            &url.replace("discord.com", "discord.com:443")
        ));
        for invalid in [
            url.replace("https:", "http:"),
            url.replace("discord.com", "discord.com.example.test"),
            url.replace("discord.com", "discord.com:444"),
            url.replace("/authorize", "/token"),
            format!("{url}#fragment"),
            format!("{url}&invalid=%xx"),
        ] {
            assert!(!trusted_discord_authorization_url(&invalid), "{invalid}");
        }
        assert!(!trusted_github_authorization_url(url));
        assert!(!trusted_google_authorization_url(url));
    }

    #[test]
    fn qq_authorization_uses_only_its_secure_browser_endpoint() {
        let url = "https://graph.qq.com/oauth2.0/authorize?client_id=1234&display=mobile";
        assert!(trusted_qq_authorization_url(url));
        assert!(trusted_qq_authorization_url(
            &url.replace("graph.qq.com", "graph.qq.com:443")
        ));
        for invalid in [
            url.replace("https:", "http:"),
            url.replace("graph.qq.com", "graph.qq.com.example.test"),
            url.replace("graph.qq.com", "graph.qq.com:444"),
            url.replace("/authorize", "/token"),
            format!("{url}#fragment"),
        ] {
            assert!(!trusted_qq_authorization_url(&invalid), "{invalid}");
        }
    }

    #[test]
    fn linux_do_authorization_uses_only_its_secure_browser_endpoint() {
        let url = "https://connect.linux.do/oauth2/authorize?client_id=fixture&response_type=code";
        assert!(trusted_linux_do_authorization_url(url));
        assert!(trusted_linux_do_authorization_url(
            &url.replace("connect.linux.do", "connect.linux.do:443")
        ));
        for invalid in [
            url.replace("https:", "http:"),
            url.replace("connect.linux.do", "connect.linuxdo.org"),
            url.replace("connect.linux.do", "connect.linux.do.example.test"),
            url.replace("/authorize", "/token"),
            format!("{url}#fragment"),
        ] {
            assert!(!trusted_linux_do_authorization_url(&invalid), "{invalid}");
        }
    }

    #[test]
    fn both_registered_xuanshi_commands_use_the_real_shared_dispatch() {
        let _guard = COMMAND_TEST_LOCK
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let direct = tauri::async_runtime::block_on(xuanshi_rpc(
            "search".into(),
            NativePayload(json!({"q":"  "})),
        ));
        let universal = tauri::async_runtime::block_on(universal_backend_rpc(
            "/xuanshi/search".into(),
            NativePayload(json!({"q":"  "})),
        ));
        assert_eq!(direct.unwrap(), json!([]));
        assert_eq!(universal.unwrap(), json!([]));
        assert!(tauri::async_runtime::block_on(xuanshi_rpc(
            "search".into(),
            NativePayload(json!(42))
        ))
        .is_err());
        let invalid = tauri::async_runtime::block_on(universal_backend_rpc(
            "xuanshi/search".into(),
            NativePayload(Value::Null),
        ));
        assert!(invalid.is_err());
    }

    #[test]
    fn ipc_payload_distinguishes_missing_null_and_invalid_values() {
        let omitted = InvokeBody::Json(json!({"endpoint":"ziwei/rules"}));
        let null = InvokeBody::Json(json!({"endpoint":"ziwei/rules", "payload": null}));
        let number = InvokeBody::Json(json!({"action":"search", "payload": 42}));
        let object = InvokeBody::Json(json!({"action":"search", "payload": {"q":"x"}}));
        assert_eq!(payload_from_ipc(&omitted).unwrap(), json!({}));
        assert_eq!(payload_from_ipc(&null).unwrap(), Value::Null);
        assert_eq!(payload_from_ipc(&number).unwrap(), json!(42));
        assert_eq!(payload_from_ipc(&object).unwrap(), json!({"q":"x"}));
        assert!(payload_from_ipc(&InvokeBody::Raw(vec![1, 2, 3])).is_err());
        assert!(payload_from_ipc(&InvokeBody::Json(json!([]))).is_err());
    }

    #[test]
    fn ipc_omission_defaults_to_object_and_explicit_null_reaches_core_validation() {
        let _guard = COMMAND_TEST_LOCK
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let missing =
            payload_from_ipc(&InvokeBody::Json(json!({"endpoint":"ziwei/rules"}))).unwrap();
        let null = payload_from_ipc(&InvokeBody::Json(
            json!({"endpoint":"ziwei/rules", "payload":null}),
        ))
        .unwrap();
        let ok = tauri::async_runtime::block_on(universal_backend_rpc(
            "ziwei/rules".into(),
            NativePayload(missing),
        ))
        .unwrap();
        assert_eq!(ok["ResultCode"], 0);
        assert!(tauri::async_runtime::block_on(universal_backend_rpc(
            "ziwei/rules".into(),
            NativePayload(null)
        ))
        .is_err());

        let missing = payload_from_ipc(&InvokeBody::Json(json!({"action":"search"}))).unwrap();
        let null = payload_from_ipc(&InvokeBody::Json(
            json!({"action":"search", "payload":null}),
        ))
        .unwrap();
        assert_eq!(
            tauri::async_runtime::block_on(xuanshi_rpc("search".into(), NativePayload(missing)))
                .unwrap(),
            json!([])
        );
        assert!(
            tauri::async_runtime::block_on(xuanshi_rpc("search".into(), NativePayload(null)))
                .is_err()
        );
    }

    #[test]
    fn universal_wrapper_rejects_saturation_and_recovers_after_capacity_released() {
        let _guard = COMMAND_TEST_LOCK
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let capacity = universal_capacity();
        let occupied = capacity.clone().try_acquire_many_owned(4).unwrap();
        let call = || {
            tauri::async_runtime::block_on(universal_backend_rpc(
                "qizhengelectionscan/scan".into(),
                NativePayload(json!({"ping": true})),
            ))
        };
        let error = call().expect_err("a fifth universal request must be rejected");
        assert!(error.contains("繁忙"), "unexpected error: {error}");
        drop(occupied);
        assert_eq!(call().unwrap(), json!({"ResultCode": 0, "Result": "ok"}));
    }

    #[test]
    fn universal_worker_keeps_capacity_after_caller_cancellation() {
        let capacity = Arc::new(Semaphore::new(4));
        let gate = Arc::new((Mutex::new(false), Condvar::new()));
        let (started_tx, started_rx) = mpsc::channel();
        let mut jobs = Vec::new();
        for _ in 0..4 {
            let capacity = capacity.clone();
            let gate = gate.clone();
            let started = started_tx.clone();
            jobs.push(tauri::async_runtime::spawn(run_universal(
                capacity,
                move || {
                    started.send(thread::current().id()).unwrap();
                    let (lock, signal) = &*gate;
                    let guard = lock.lock().unwrap();
                    let _ = signal
                        .wait_timeout_while(guard, Duration::from_secs(10), |released| !*released)
                        .unwrap();
                    Ok(json!("done"))
                },
            )));
        }
        for _ in 0..4 {
            started_rx
                .recv_timeout(Duration::from_secs(5))
                .expect("universal worker did not start");
        }
        let fifth = || {
            tauri::async_runtime::block_on(run_universal(capacity.clone(), || {
                Ok(json!("unexpected"))
            }))
        };
        assert!(fifth().is_err());
        let cancelled = jobs.remove(0);
        cancelled.abort();
        assert!(tauri::async_runtime::block_on(cancelled).is_err());
        assert!(
            fifth().is_err(),
            "cancelled caller released a worker's slot early"
        );
        {
            let (lock, signal) = &*gate;
            *lock.lock().unwrap() = true;
            signal.notify_all();
        }
        for job in jobs {
            assert_eq!(
                tauri::async_runtime::block_on(job).unwrap().unwrap(),
                json!("done")
            );
        }
        let deadline = Instant::now() + Duration::from_secs(5);
        while capacity.available_permits() != 4 && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(5));
        }
        assert_eq!(capacity.available_permits(), 4);
        assert_eq!(fifth().unwrap(), json!("unexpected"));
    }

    fn assert_complete_source_value(expected: &Value, actual: &Value, path: &str) {
        match (expected, actual) {
            (Value::Number(expected), Value::Number(actual)) => {
                let expected = expected.as_f64().unwrap();
                let actual = actual.as_f64().unwrap();
                assert!(
                    (expected - actual).abs() <= 1e-8,
                    "{path}: expected {expected}, got {actual}"
                );
            }
            (Value::Array(expected), Value::Array(actual)) => {
                assert_eq!(expected.len(), actual.len(), "{path}: array length");
                for (index, (expected, actual)) in expected.iter().zip(actual).enumerate() {
                    assert_complete_source_value(expected, actual, &format!("{path}[{index}]"));
                }
            }
            (Value::Object(expected), Value::Object(actual)) => {
                assert_eq!(expected.len(), actual.len(), "{path}: object keys");
                for (key, value) in expected {
                    let found = actual
                        .get(key)
                        .unwrap_or_else(|| panic!("{path}: missing {key}"));
                    assert_complete_source_value(value, found, &format!("{path}.{key}"));
                }
            }
            _ => assert_eq!(expected, actual, "{path}"),
        }
    }

    fn source_case<'a>(fixture: &'a Value, field: &str, name: &str) -> &'a Value {
        fixture["cases"]
            .as_array()
            .unwrap()
            .iter()
            .find(|case| case[field] == name)
            .unwrap_or_else(|| panic!("missing reference case {name}"))
    }

    fn invoke_universal(endpoint: &str, payload: &Value) -> Result<Value, String> {
        tauri::async_runtime::block_on(universal_backend_rpc(
            endpoint.to_owned(),
            NativePayload(payload.clone()),
        ))
    }

    #[test]
    fn final_sky_protocols_preserve_source_errors_through_the_native_wrapper() {
        let _guard = COMMAND_TEST_LOCK.lock().unwrap_or_else(|error| error.into_inner());
        for (language, bytes) in [
            ("python", &include_bytes!("../../../rust/xuanyu-contract/test-data/technique-http-python-sky-relative.json.gz")[..]),
            ("java", &include_bytes!("../../../rust/xuanyu-contract/test-data/technique-http-java-sky-relative.json.gz")[..]),
        ] {
            let source: Value = serde_json::from_reader(flate2::read::GzDecoder::new(bytes)).unwrap();
            for original in ["/jdn/date", "/jdn/num", "/germany/midpoint", "/modern/relative", "/chart3d/state", "/planetarium/state"] {
                let row = source["cases"].as_array().unwrap().iter()
                    .find(|row| row["endpoint"] == original && row["id"].as_str().unwrap().ends_with("/missing")).unwrap();
                let input: Value = serde_json::from_str(row["requestText"].as_str().unwrap()).unwrap();
                let expected: Value = serde_json::from_str(row["decodedText"].as_str().unwrap()).unwrap();
                let endpoint = format!("reference/{language}{}", original);
                match invoke_universal(&endpoint, &input) {
                    Ok(actual) if language == "python" => {
                        assert_eq!(actual, json!({"ResultCode":0,"Result":expected}), "{endpoint}");
                    }
                    Err(error) if language == "java" => {
                        let actual: Value = serde_json::from_str(&error)
                            .unwrap_or_else(|_| panic!("{endpoint}: incomplete source error {error}"));
                        assert_eq!(actual, json!({"httpStatus":row["httpStatus"],"body":expected}), "{endpoint}");
                    }
                    other => panic!("{endpoint}: wrong source outcome {other:?}"),
                }
            }
        }
    }

    #[test]
    fn final_scan_protocols_reach_the_registered_native_wrapper() {
        let _guard = COMMAND_TEST_LOCK.lock().unwrap_or_else(|error| error.into_inner());
        let source: Value = serde_json::from_reader(flate2::read::GzDecoder::new(
            &include_bytes!("../../../rust/xuanyu-contract/test-data/technique-http-python-scans-final.json.gz")[..],
        )).unwrap();
        for flag in ["complete", "sourceUnchanged", "runtimeUnchanged", "inputsUnchanged"] {
            assert_eq!(source["meta"][flag], true, "source recording {flag}");
        }
        assert_eq!(source["meta"]["faults"], 0);
        assert_eq!(source["cases"].as_array().unwrap().len(), 657);
        let mut checked = 0;
        let mut endpoints = std::collections::BTreeSet::new();
        for row in source["cases"].as_array().unwrap() {
            if !["/complete-catalogue", "/source-default-options", "/source-invalid-era",
                 "/source-payload-null", "/source-ping-true"].iter()
                .any(|suffix| row["id"].as_str().unwrap().ends_with(suffix)) {
                continue;
            }
            let endpoint = format!("reference/python{}", row["endpoint"].as_str().unwrap());
            let input: Value = serde_json::from_str(row["requestText"].as_str().unwrap()).unwrap();
            let expected: Value = serde_json::from_str(row["decodedText"].as_str().unwrap()).unwrap();
            assert_eq!(row["httpStatus"], 200);
            let actual = invoke_universal(&endpoint, &input)
                .unwrap_or_else(|error| panic!("{endpoint} {}: {error}", row["id"]));
            assert_eq!(actual, expected, "{endpoint} {}", row["id"]);
            endpoints.insert(endpoint);
            checked += 1;
        }
        assert_eq!(checked, 24);
        assert_eq!(endpoints.len(), 9);
    }

    #[test]
    fn final_india_protocols_reach_the_registered_native_wrapper() {
        let _guard = COMMAND_TEST_LOCK.lock().unwrap_or_else(|error| error.into_inner());
        fn exact(expected: &Value, actual: &Value, path: &str) {
            match (expected, actual) {
                (Value::Number(a), Value::Number(b)) => assert_eq!(a.as_f64(), b.as_f64(), "{path}"),
                (Value::Object(a), Value::Object(b)) => {
                    assert_eq!(a.len(), b.len(), "{path}: keys");
                    for (key, value) in a { exact(value, b.get(key).unwrap(), &format!("{path}/{key}")); }
                }
                (Value::Array(a), Value::Array(b)) => {
                    assert_eq!(a.len(), b.len(), "{path}: length");
                    for (index, (a, b)) in a.iter().zip(b).enumerate() { exact(a, b, &format!("{path}/{index}")); }
                }
                _ => assert_eq!(expected, actual, "{path}"),
            }
        }
        let selected = [
            "india-chart/source-default-options-fixed-transit", "india-chart/question-time",
            "india-chart/polar", "india-chart/number-body",
            "india-rectify/source-default-scan-options", "india-rectify/source-rectify-full-12",
            "india-rectify/source-rectify-full-15", "india-rectify/source-rectify-full-63",
        ];
        let event_selected = [
            "india-rectify/events-empty-object", "india-rectify/event-number",
            "india-rectify/event-bce", "india-rectify/events-text-object",
        ];
        let mut checked = 0;
        for (language, bytes, selected) in [
            ("python", &include_bytes!("../../../rust/xuanyu-contract/test-data/technique-http-python-india-final.json.gz")[..], &selected[..]),
            ("java", &include_bytes!("../../../rust/xuanyu-contract/test-data/technique-http-java-india-final.json.gz")[..], &selected[..]),
            ("python", &include_bytes!("../../../rust/xuanyu-contract/test-data/technique-http-python-india-events.json.gz")[..], &event_selected[..]),
            ("java", &include_bytes!("../../../rust/xuanyu-contract/test-data/technique-http-java-india-events.json.gz")[..], &event_selected[..]),
        ] {
            let source: Value = serde_json::from_reader(flate2::read::GzDecoder::new(bytes)).unwrap();
            for flag in ["complete", "sourceUnchanged", "runtimeUnchanged", "inputsUnchanged"] {
                assert_eq!(source["meta"][flag], true);
            }
            assert_eq!(source["meta"]["faults"], 0);
            for &id in selected {
                let row = source_case(&source, "id", id);
                let endpoint = format!("reference/{language}{}", row["endpoint"].as_str().unwrap());
                let input: Value = serde_json::from_str(row["requestText"].as_str().unwrap()).unwrap();
                let recorded: Value = serde_json::from_str(row["decodedText"].as_str().unwrap()).unwrap();
                if row["httpStatus"] != 200 {
                    let error = invoke_universal(&endpoint, &input).expect_err("source rejection");
                    let actual: Value = serde_json::from_str(&error).expect("complete native source error");
                    exact(&json!({"httpStatus":row["httpStatus"],"body":recorded}), &actual, &endpoint);
                } else {
                    let mut expected = if language == "python" { json!({"ResultCode":0,"Result":recorded}) } else { recorded };
                    let mut actual = invoke_universal(&endpoint, &input).unwrap_or_else(|e| panic!("{endpoint}/{id}: {e}"));
                    if row["endpoint"] == "/india/rectify" && expected["Result"].get("elapsedMs").is_some() {
                        for value in [&mut expected, &mut actual] {
                            assert!(value["Result"]["elapsedMs"].as_f64().is_some_and(|v| v.is_finite() && v >= 0.0));
                            value["Result"].as_object_mut().unwrap().remove("elapsedMs");
                        }
                    }
                    exact(&expected, &actual, &format!("{endpoint}/{id}"));
                }
                checked += 1;
            }
        }
        assert_eq!(checked, 24);
    }

    #[test]
    fn final_acg_protocols_and_legacy_consumers_reach_the_registered_native_wrapper() {
        use sha2::{Digest, Sha256};
        let _guard = COMMAND_TEST_LOCK.lock().unwrap_or_else(|error| error.into_inner());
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
        fn exact(expected: &Value, actual: &Value, path: &str) {
            match (expected, actual) {
                (Value::Number(a), Value::Number(b)) => assert_eq!(decimal(a), decimal(b), "{path}"),
                (Value::Object(a), Value::Object(b)) => {
                    assert_eq!(a.len(), b.len(), "{path}: keys");
                    for (key, value) in a { exact(value, b.get(key).unwrap(), &format!("{path}/{key}")); }
                }
                (Value::Array(a), Value::Array(b)) => {
                    assert_eq!(a.len(), b.len(), "{path}: length");
                    for (index, (a, b)) in a.iter().zip(b).enumerate() { exact(a, b, &format!("{path}/{index}")); }
                }
                _ => assert_eq!(expected, actual, "{path}"),
            }
        }
        let compressed = include_bytes!("../test-data/reference-acg-transport-v315.json.gz");
        let reader = std::io::BufReader::new(flate2::read::GzDecoder::new(&compressed[..]));
        let source: Value = serde_json::from_reader(reader).expect("complete current ACG observations");
        assert_eq!(source["referenceRevision"], "b4c252f0d8aa7844c2983baf4bc727f72e2670fc");
        assert_eq!(source["complete"], true);
        let cases = source["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 12);
        let mut endpoints = std::collections::HashSet::new();
        for row in cases {
            let id = row["id"].as_str().unwrap();
            let language = row["source"].as_str().unwrap().strip_suffix("-direct").unwrap();
            assert!(matches!(language, "java" | "python"));
            for (field, hash) in [("requestText", "requestSha256"), ("decodedText", "decodedSha256")] {
                let bytes = row[field].as_str().unwrap().as_bytes();
                let digest = Sha256::digest(bytes).iter().map(|byte| format!("{byte:02x}")).collect::<String>();
                assert_eq!(digest, row[hash].as_str().unwrap());
            }
            let action = row["endpoint"].as_str().unwrap().trim_start_matches('/');
            let endpoint = format!("reference/{language}/{action}");
            let input: Value = serde_json::from_str(row["requestText"].as_str().unwrap()).unwrap();
            let recorded: Value = serde_json::from_str(row["decodedText"].as_str().unwrap()).unwrap();
            let expected = if language == "python" { json!({"ResultCode":0,"Result":recorded}) } else { recorded.clone() };
            if row["httpStatus"] != 200 {
                let error = invoke_universal(&endpoint, &input).expect_err("source rejection");
                exact(&json!({"httpStatus":row["httpStatus"],"body":recorded}),
                    &serde_json::from_str(&error).expect("complete source error"), &endpoint);
            } else {
                exact(&expected, &invoke_universal(&endpoint, &input).unwrap(), &format!("{endpoint}/{id}"));
            }
            let workbench_source = if action == "location/acgevent" { "java" } else { "python" };
            if language == workbench_source {
                if row["httpStatus"] != 200 {
                    assert_eq!(invoke_universal(action, &input).expect_err("event rejection"),
                        recorded["Result"].as_str().unwrap());
                } else if recorded["err"] == "param error" {
                    assert!(!invoke_universal(action, &input).expect_err("workbench input rejection").trim().is_empty());
                } else {
                    let mut workbench = expected;
                    workbench["completeAcgAvailable"] = json!(false);
                    exact(&workbench, &invoke_universal(action, &input).unwrap(), action);
                }
            }
            endpoints.insert(endpoint);
        }
        assert_eq!(endpoints.len(), 6);
    }

    #[test]
    fn java_and_python_protocols_reach_the_registered_native_command() {
        let _guard = COMMAND_TEST_LOCK.lock().unwrap_or_else(|error| error.into_inner());
        let mut differences = Vec::new();
        for case in source_protocol_cases::cases() {
            match invoke_universal(case.endpoint,&case.input) {
                Ok(value) if value["ResultCode"] == 0 => {
                    if let Some(diff) = source_protocol_cases::first_difference(&case.expected,&value["Result"],case.endpoint,case.tolerance) {
                        differences.push(diff);
                    }
                }
                Ok(_) => differences.push(format!("{}: rejected valid source input",case.endpoint)),
                Err(error) => differences.push(format!("{}: {error}",case.endpoint)),
            }
            assert!(invoke_universal(case.endpoint,&Value::Null).is_err(),"{} accepted null",case.endpoint);
        }
        assert!(differences.is_empty(),"{}",differences.join("\n"));
    }

    #[test]
    fn new_reference_endpoints_return_complete_source_results_through_native_wrapper() {
        let _guard = COMMAND_TEST_LOCK
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let liureng: Value = serde_json::from_str(include_str!(
            "../../../rust/xuanyu-cnyibu/test-data/backend-liureng-runyear-original.json"
        ))
        .unwrap();
        let pd: Value = serde_json::from_str(include_str!(
            "../../../rust/xuanyu-western/test-data/backend-pd-parameters-original.json"
        ))
        .unwrap();
        let python_chart: Value = serde_json::from_str(include_str!(
            "../../../rust/xuanyu-western/test-data/backend-chart3d-source-oracle.json"
        ))
        .unwrap();
        let liureng = source_case(&liureng, "id", "birth-before-lichun");
        let pd = source_case(&pd, "name", "string-integer");
        let python_chart = source_case(&python_chart, "id", "helio-normalized");
        let cases = [
            (
                "liureng/runyear",
                &liureng["request"],
                json!({
                    "ResultCode": 0, "Result": liureng["expected"],
                    "age": liureng["expected"]["age"], "ageCycle": liureng["expected"]["ageCycle"],
                    "year": liureng["expected"]["year"]
                }),
            ),
            (
                "predict/pd",
                &pd["params"],
                json!({"ResultCode":0,"Result":{"pd":pd["rows"]}}),
            ),
            (
                "chart3d/python/state",
                &python_chart["params"],
                json!({"ResultCode":0,"Result":python_chart["expected"]}),
            ),
        ];
        for (endpoint, params, expected) in cases {
            let actual = invoke_universal(endpoint, params)
                .unwrap_or_else(|error| panic!("{endpoint} failed: {error}"));
            assert_complete_source_value(&expected, &actual, endpoint);
        }
    }

    #[test]
    fn late_reference_endpoints_use_the_registered_native_wrapper() {
        let _guard = COMMAND_TEST_LOCK.lock().unwrap_or_else(|error| error.into_inner());
        let load = |bytes: &[u8]| -> Value {
            serde_json::from_reader(flate2::read::GzDecoder::new(bytes)).unwrap()
        };
        let predictive = load(include_bytes!(
            "../../../rust/xuanyu-contract/test-data/backend-predictive-python-original.json.gz"));
        let modern = load(include_bytes!(
            "../../../rust/xuanyu-contract/test-data/backend-modern-relative-original.json.gz"));
        let gods = load(include_bytes!(
            "../../../rust/xuanyu-contract/test-data/backend-liureng-gods-original.json.gz"));
        let mut cases = Vec::new();
        for (endpoint, name) in [
            ("predict/python/profection", "profection-date-only-python-default"),
            ("predict/python/solararc", "solararc-date-only"),
            ("predict/python/planetaryarc", "planetaryarc-date-only"),
        ] {
            let row = source_case(&predictive, "name", name);
            cases.push((endpoint, row["request"].clone(), row["expected"].clone()));
        }
        let row = source_case(&modern, "name", "default-comparison");
        cases.push(("modern/python/relative", row["request"].clone(), row["expected"].clone()));
        let java = load(include_bytes!(
            "../../../rust/xuanyu-contract/test-data/backend-modern-relative-java-original.json.gz"));
        for id in ["comparison-default", "time-space-string-mode", "inner-era-flag", "gps-single-chart"] {
            let row = source_case(&java, "id", id);
            assert_eq!(row["ok"], true, "Java source case {id}");
            cases.push(("modern/relative", row["request"].clone(), row["expected"].clone()));
        }
        let row = source_case(&gods, "id", "yue-午-true");
        let response: Value = serde_json::from_str(row["responseJson"].as_str().unwrap()).unwrap();
        cases.push(("liureng/gods", row["request"].clone(), response["Result"].clone()));
        for (endpoint, input, expected) in cases {
            let actual = invoke_universal(endpoint, &input)
                .unwrap_or_else(|error| panic!("{endpoint}: {error}"));
            assert_complete_source_value(&json!({"ResultCode":0,"Result":expected}), &actual, endpoint);
            assert!(invoke_universal(endpoint, &Value::Null).is_err(), "{endpoint}: null payload");
        }
    }

    #[test]
    fn final_chart_predict_protocols_keep_complete_results_and_errors_in_the_native_wrapper() {
        use sha2::{Digest, Sha256};
        let _guard = COMMAND_TEST_LOCK.lock().unwrap_or_else(|error| error.into_inner());
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
        let manifest: Value = serde_json::from_reader(std::fs::File::open(
            root.join("scripts/audit/manifests/backend-chart-predict-captures.json")).unwrap()).unwrap();
        let coverage: Value = serde_json::from_reader(std::fs::File::open(
            root.join("docs/verification/reference-technique-coverage.json")).unwrap()).unwrap();
        let mut selected = std::collections::BTreeMap::<String, Vec<(String, usize)>>::new();
        let mut sources = 0;
        for entry in coverage["entries"].as_array().unwrap() {
            if manifest["counts"].get(entry["sourceId"].as_str().unwrap()).is_none() { continue; }
            sources += 1;
            for scenario in ["default", "invalid"] {
                let case = entry["cases"].as_array().unwrap().iter().find(|case|
                    case["scenarios"].as_array().unwrap().iter().any(|tag| tag == scenario)).unwrap();
                selected.entry(case["recording"]["path"].as_str().unwrap().into()).or_default()
                    .push((entry["candidate"]["endpoint"].as_str().unwrap().into(),
                        case["recording"]["index"].as_u64().unwrap() as usize));
            }
        }
        assert_eq!(sources, 37);
        let mut checked = 0;
        for (path, cases) in selected {
            let file = manifest["recordings"].as_array().unwrap().iter().find(|file| file["path"] == path).unwrap();
            let bytes = std::fs::read(root.join(&path)).unwrap();
            let digest = Sha256::digest(&bytes).iter().map(|byte| format!("{byte:02x}")).collect::<String>();
            assert_eq!(digest, file["sha256"].as_str().unwrap());
            let capture: Value = serde_json::from_reader(std::io::BufReader::new(
                flate2::read::GzDecoder::new(bytes.as_slice()))).unwrap();
            for (endpoint, index) in cases {
                let row = &capture["cases"][index];
                let input: Value = serde_json::from_str(row["requestText"].as_str().unwrap()).unwrap();
                let response: Value = serde_json::from_str(row["decodedText"].as_str().unwrap()).unwrap();
                let expected = if endpoint.starts_with("reference/python/") {
                    json!({"ResultCode":0,"Result":response})
                } else { response };
                let actual = match invoke_universal(&endpoint, &input) {
                    Ok(value) => { assert_eq!(row["httpStatus"], 200); value },
                    Err(error) => {
                        let failure: Value = serde_json::from_str(&error).unwrap();
                        assert_eq!(failure["httpStatus"], row["httpStatus"]);
                        failure["body"].clone()
                    }
                };
                assert_eq!(source_protocol_cases::first_difference(&expected, &actual, &endpoint, 0.0),
                    None, "{endpoint} {}", row["id"]);
                checked += 1;
            }
        }
        assert_eq!(checked, 74);
    }

    #[test]
    fn legacy_flat_chart3d_and_explicit_java_endpoint_match_recorded_java_results() {
        let _guard = COMMAND_TEST_LOCK
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        // These are full responses captured from the reference Java service;
        // its jar's correspondence to the checked-in source was not verified.
        let java: Value = serde_json::from_str(include_str!(
            "../../../rust/xuanyu-western/test-data/backend-chart3d-java-candidate.json"
        ))
        .unwrap();
        for id in ["java-aspects-json", "java-normalized-helio"] {
            let case = source_case(&java, "id", id);
            let expected = json!({"ResultCode":0,"Result":case["expected"]});
            for endpoint in ["chart3d", "chart3d/state"] {
                let actual = invoke_universal(endpoint, &case["params"])
                    .unwrap_or_else(|error| panic!("{endpoint} {id}: {error}"));
                assert_complete_source_value(&expected, &actual, &format!("{endpoint} {id}"));
            }
        }
    }

    #[test]
    fn legacy_chart3d_mobile_options_keep_nodes_beidou_and_availability_contract() {
        let _guard = COMMAND_TEST_LOCK
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let params = |include| {
            json!({
                "date":"2026-10-17", "time":"12:00:00", "zone":"+08:00",
                "options":{"center":"geo","includeMoon":true,"orbitSamples":24,
                           "includeNodes":include,"includeBeidou":include}
            })
        };
        let enabled = invoke_universal("chart3d", &params(true)).unwrap();
        assert_eq!(enabled["ResultCode"], json!(0));
        assert_eq!(enabled["completeModuleAvailable"], json!(false));
        assert_eq!(enabled.as_object().unwrap().len(), 3);
        let state = &enabled["Result"];
        assert_eq!(state["source"], json!("swiss-ephemeris"));
        assert_eq!(state["nodes"]["included"], json!(true));
        assert_eq!(state["nodes"]["nodeType"], json!("true"));
        assert_eq!(
            state["nodes"]["source"],
            json!("swiss-ephemeris SE_TRUE_NODE")
        );
        assert_eq!(state["beidou"]["included"], json!(true));
        assert_eq!(
            state["beidou"]["source"],
            json!("swiss-ephemeris swe_fixstar_ut")
        );
        let stars = state["beidou"]["stars"].as_array().unwrap();
        let star_ids: Vec<_> = stars
            .iter()
            .map(|star| star["id"].as_str().unwrap())
            .collect();
        assert_eq!(
            star_ids,
            ["Dubhe", "Merak", "Phecda", "Megrez", "Alioth", "Mizar", "Alkaid"]
        );
        let bodies = state["bodies"].as_array().unwrap();
        let north = bodies
            .iter()
            .find(|body| body["id"] == "North Node")
            .unwrap();
        let south = bodies
            .iter()
            .find(|body| body["id"] == "South Node")
            .unwrap();
        for node in [north, south] {
            assert_eq!(node["nodeType"], json!("true"));
            assert_eq!(node["distDefined"], json!(true));
            assert!((0.0025..0.0028).contains(&node["dist"].as_f64().unwrap()));
        }
        let gap =
            (south["lon"].as_f64().unwrap() - north["lon"].as_f64().unwrap()).rem_euclid(360.0);
        assert!((gap - 180.0).abs() < 1e-9);

        let disabled = invoke_universal("chart3d", &params(false)).unwrap();
        assert_eq!(disabled["ResultCode"], json!(0));
        assert_eq!(disabled["completeModuleAvailable"], json!(false));
        assert_eq!(disabled["Result"]["nodes"]["included"], json!(false));
        assert_eq!(disabled["Result"]["beidou"]["included"], json!(false));
        let ids: Vec<_> = disabled["Result"]["bodies"]
            .as_array()
            .unwrap()
            .iter()
            .map(|body| body["id"].as_str().unwrap())
            .collect();
        assert!(!ids.contains(&"North Node") && !ids.contains(&"South Node"));
        assert!(disabled["Result"]["beidou"]["stars"].is_null());
    }
}
