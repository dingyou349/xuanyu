//! Calculation transport for the standalone browser build. The public C ABI
//! retains its original request and response envelope.

use chrono::Datelike;
use serde_json::{json, Value};
use std::ffi::{c_char, CStr};
use std::panic::{catch_unwind, AssertUnwindSafe};

fn dispatch(request: &Value) -> (u16, Value) {
    use xuanyu_contract::calculation_endpoints as endpoints;
    let body = &request["body"];
    let now = super::clock::now_rfc3339();
    let Ok(now_clock) = chrono::DateTime::parse_from_rfc3339(&now) else {
        return (
            500,
            json!({"code":"ENGINE_ERROR","message":"浏览器本地时钟无效"}),
        );
    };
    // Keep the UTC+8 calendar anchor used by the shared chart contract.
    let reference_date = (now_clock.naive_utc() + chrono::Duration::hours(8)).date();
    let today = || {
        (
            reference_date.year().into(),
            reference_date.month().into(),
            reference_date.day().into(),
        )
    };
    let calculate = |body: &Value| super::envelope::calculate_envelope(body, today(), &now);
    match request["path"].as_str() {
        Some("/api/v1/charts/calculate") => calculate(body),
        Some("/api/v1/calculate") => {
            use xuanyu_contract::calculate_v1 as versioned;
            versioned::calculate(body, Some(today()), versioned::Host {
                engine_version: request["engineVersion"].as_str().unwrap_or("wasm"),
                catalog_version: request["catalogVersion"].as_str().unwrap_or(""),
                request_id: &|| request["requestId"].as_str().unwrap_or("").to_owned(),
                now: &|| now.clone(),
            })
        },
        Some("/api/v1/charts/calculate/bazi") => {
            endpoints::bazi_workbench(body, &now, now_clock.year(), calculate)
        }
        Some("/api/v1/pc/operations") => {
            endpoints::pc_operations(body, &now_clock.to_utc().to_rfc3339())
        }
        Some("/api/v1/chart-rpc") => endpoints::chart_rpc(body),
        Some("/api/v1/predict/pd" | "/predict/pd") => endpoints::predict_pd(body),
        Some("/api/v1/predict/dice" | "/predict/dice") => endpoints::predict_dice(body),
        Some("/api/v1/predict/persianchart" | "/predict/persianchart") => {
            endpoints::predict_persianchart(body)
        }
        Some("/api/v1/predict/native" | "/predict/native") => {
            let result = xuanyu_contract::predictive_rpc::calculate(body, today, || now_clock.naive_utc());
            if result.0 == 403 { unsupported() } else { result }
        }
        Some(path) => {
            use xuanyu_contract::reference_techniques as reference;
            let endpoint = path.strip_prefix("/api/v1/").unwrap_or(path);
            let query = request["query"].as_object().into_iter().flatten()
                .filter_map(|(key, value)| value.as_str().map(|text| (key.clone(), text.to_owned())));
            let merged;
            let params = if let Some(obj) = body.as_object() {
                merged = reference::merge_query(endpoint, obj.clone(), query);
                &merged
            } else if reference::is_scan(endpoint) {
                merged = reference::merge_query(endpoint, serde_json::Map::new(), query);
                &merged
            } else {
                body
            };
            reference::dispatch(endpoint, params)
                .map(|result| reference::envelope(endpoint, result))
                .unwrap_or_else(unsupported)
        }
        None => unsupported(),
    }
}

fn unsupported() -> (u16, Value) {
    (
        501,
        json!({"code":"BROWSER_CALCULATION_NOT_AVAILABLE","message":"当前网页版尚未支持此项计算，请使用玄语本地客户端。"}),
    )
}

/// Standalone WASM entry. Input is a NUL-terminated request and output uses
/// the same string ownership rules as xuanyu_calculate_json.
#[no_mangle]
pub unsafe extern "C" fn xuanyu_browser_request_json(pointer: *const c_char) -> *const c_char {
    xuanyu_ephe::data_pack::retain_abi_symbols();
    let (status, body) = catch_unwind(AssertUnwindSafe(|| {
        if !pointer.is_null() {
            // SAFETY: the host keeps the NUL-terminated buffer alive for this call.
            let bytes = unsafe { CStr::from_ptr(pointer) }.to_bytes();
            if let Ok(request) = serde_json::from_slice::<Value>(bytes) {
                return dispatch(&request);
            }
        }
        (
            400,
            json!({"code":"INVALID_INPUT","message":super::INVALID_INPUT_MESSAGE}),
        )
    }))
    .unwrap_or_else(|_| {
        (
            500,
            json!({"code":"ENGINE_ERROR","message":"浏览器本地计算失败"}),
        )
    });
    super::to_c_string(format!("{status}\n{body}"))
}
