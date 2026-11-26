//! `/api/v1/predict/native` 新增 cnyibu 端点验收：
//! 策天（cetian）、飞宫、皇极轨策、节气卜术必须复用 horosa-cnyibu 的真实引擎，
//! 信封与 Tauri `universal_backend_rpc` 逐字一致，缺参/非法参数 fail-closed。

use axum::body::Body;
use axum::http::{header, Method, Request, StatusCode};
use serde_json::{json, Value};
use tower::ServiceExt;

async fn post_native(body: Value) -> (StatusCode, Value) {
    post_json("/api/v1/predict/native", body).await
}

async fn post_json(path: &str, body: Value) -> (StatusCode, Value) {
    let response = horosa_service::app()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri(path)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(body.to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    let status = response.status();
    let bytes = axum::body::to_bytes(response.into_body(), 16 * 1024 * 1024)
        .await
        .unwrap();
    let value = serde_json::from_slice(&bytes).unwrap_or_else(|error| {
        panic!(
            "non-json response ({status}): {error}; body={}",
            String::from_utf8_lossy(&bytes)
        )
    });
    (status, value)
}

#[tokio::test]
async fn mantic_cast_routes_accept_the_workspace_day_boundaries() {
    // 23:30 replayed against the reference with both switches independently set.
    for (kind, extra, day_path, hour_path) in [
        ("wangji", json!({"historyYear": 1990}), "/raw/干支/2", "/raw/干支/3"),
        ("wuzhao", json!({"mode": "ganzhi", "number": 3}), "/ganzhi/day", "/ganzhi/hour"),
        ("taixuan", json!({"seed": 0}), "/ganzhi/day", "/ganzhi/hour"),
    ] {
        for after23 in [false, true] {
            for late_zi in [false, true] {
                let mut options = extra.clone();
                options["after23NewDay"] = json!(after23);
                options["lateZiHourUseNextDay"] = json!(late_zi);
                let request = json!({"kind": kind, "name": "晚子时对照", "params": {
                    "date": "1990-05-18", "time": "23:30:00", "zone": "+08:00",
                    "latitude": 30.25, "longitude": 120.17, "gender": "female",
                    "options": options,
                }});
                let day = if after23 { "甲申" } else { "癸未" };
                let hour = if late_zi || (after23 && kind == "wuzhao") { "甲子" } else { "壬子" };
                for path in ["/api/v1/charts/calculate", "/api/v1/calculate"] {
                    let (status, chart) = post_json(path, request.clone()).await;
                    assert_eq!(status, StatusCode::OK, "{kind} {path}: {chart}");
                    assert_eq!(chart["params"]["options"], options);
                    let result = &chart["result"];
                    assert_eq!(result.pointer(day_path).and_then(Value::as_str), Some(day), "{kind} {path}");
                    assert_eq!(result.pointer(hour_path).and_then(Value::as_str), Some(hour), "{kind} {path}");
                    if kind == "taixuan" {
                        assert_eq!(result["seed"], 0);
                    }
                }
            }
        }
    }
}

#[tokio::test]
async fn cetian_endpoints_share_tauri_envelope() {
    let (status, body) = post_native(json!({
        "endpoint": "mingother/cetian/lunar-core",
        "params": {
            "lunar_year": 1960, "lunar_month": 1, "lunar_day": 1,
            "hour_branch": 0, "gender": "女", "method": "kentang",
            "star_order": "forward", "shen_gong_mode": "yizheng",
            "daxian_mode": "legacy", "brightness_school": "quanji"
        }
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body["completeCetianAvailable"], false, "{body}");
    assert_eq!(body["Result"]["lunar_year"], 1960, "{body}");
    assert!(body["Result"]["palaces"].is_array(), "{body}");

    let (status, body) = post_native(json!({
        "endpoint": "mingother/cetian/natal-core",
        "params": {"sourceMethod": "_get_hour_branch", "hour": 0, "minute": 0}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body["completeCetianAvailable"], false, "{body}");
    assert_eq!(body["Result"], 0, "{body}");

    // Tauri 语义：sourceMethod 缺失时回退到 method。
    let (status, body) = post_native(json!({
        "endpoint": "mingother/cetian/natal-core",
        "params": {"method": "_get_year_stem", "lunar_year": 1960}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body["Result"], 6, "{body}");

    let (status, body) = post_native(json!({
        "endpoint": "mingother/cetian/yiyu",
        "params": {"method": "compute_nayin", "year_stem": 0, "year_branch": 0}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body["completeCetianAvailable"], false, "{body}");
    assert_eq!(body["Result"]["ganzhi"], "甲子", "{body}");
}

#[tokio::test]
async fn cetian_full_chart_assembles_twelve_palaces_and_marks_missing_inputs() {
    let (status, body) = post_native(json!({
        "endpoint": "mingother/cetian/full-chart",
        "params": {
            "lunar_year": 2000, "lunar_month": 1, "lunar_day": 16,
            "hour_branch": 6, "gender": "男", "method": "book",
            "star_order": "reverse", "shen_gong_mode": "yizheng",
            "daxian_mode": "yiyu", "brightness_school": "yiyu",
            "year": 2000, "month": 2, "day": 20, "hour": 12, "minute": 0,
            "timezone": 8.0, "latitude": 30.0, "longitude": 120.0,
            "solar_term": "立春"
        }
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body["completeCetianAvailable"], true, "{body}");
    assert_eq!(body["Result"]["coreChartAvailable"], true, "{body}");
    assert_eq!(body["Result"]["palaces"].as_array().unwrap().len(), 12, "{body}");
    assert_eq!(body["Result"]["ming_gong_branch"], 9, "{body}");
    assert_eq!(body["Result"]["shen_gong_branch"], 6, "{body}");
    assert_eq!(body["Result"]["ziwei_branch"], 11, "{body}");
    assert_eq!(body["Result"]["solar_term_influence"], "立春", "{body}");
    assert!(body["Result"]["missing_sections"].as_array().unwrap().is_empty(), "{body}");

    // 缺农历：HTTP 200 + 结构化未取数，绝不生成十二宫。
    let (status, body) = post_native(json!({
        "endpoint": "mingother/cetian/full-chart",
        "params": {"gender": "男", "method": "book"}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body["completeCetianAvailable"], false, "{body}");
    assert_eq!(body["Result"]["coreChartAvailable"], false, "{body}");
    assert!(body["Result"]["palaces"].as_array().unwrap().is_empty(), "{body}");
    assert!(body["Result"]["missing_sections"]
        .as_array()
        .unwrap()
        .iter()
        .any(|section| section["section"] == "lunar_date"), "{body}");

    // 参数越界仍是 400 INVALID_INPUT。
    let (status, body) = post_native(json!({
        "endpoint": "mingother/cetian/full-chart",
        "params": {"lunar_year": 2000, "lunar_month": 13, "lunar_day": 1,
            "hour_branch": 0, "gender": "男"}
    }))
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["code"], "INVALID_INPUT", "{body}");
}

#[tokio::test]
async fn cnyibu_endpoints_share_tauri_envelope() {
    let (status, body) = post_native(json!({
        "endpoint": "cnyibu/feigong-original-native",
        "params": {"family": "ju", "method": "buildJu",
            "args": [{"zhi": "子", "dayGan": "甲", "dayZhi": "辰"}]}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body["completeModuleAvailable"], false, "{body}");
    assert_eq!(body["Result"]["qiZhi"], "子", "{body}");

    let (status, body) = post_native(json!({
        "endpoint": "cnyibu/guice-full-pan-native",
        "params": {"family": "pan", "method": "buildGuicePan", "args": [{
            "gua": {"up": "乾", "lo": "离", "dongYao": 1, "fa": "time",
                "steps": [{"label": "上卦", "value": "乾"}]},
            "ctx": {"year": 1991, "monthZhi": "子", "dayGan": "甲", "yearZhi": "子",
                "fangKey": "E", "askEvent": "问事业",
                "pillars": ["丙申", "丙申", "癸亥", "己未"]},
            "settings": {"school": "default", "qiguaFa": "time", "yanshuFa": "ce",
                "jiGongMode": "ganrou", "qiguaShu": "xiantian", "shenSha": false,
                "shiFang": false, "shuXi": "zhouyi", "dadingTable": "xinyifawei",
                "shiyingSet": "xinyifawei"},
            "shiyingInputs": {"fang": "东", "ri": "丙", "wu": "门"}
        }]}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body["completeModuleAvailable"], false, "{body}");
    assert_eq!(body["Result"]["module"], "guice", "{body}");
    assert_eq!(body["Result"]["gua"]["name"], "天火同人", "{body}");

    let (status, body) = post_native(json!({
        "endpoint": "cnyibu/guice-complete-native",
        "params": {"family": "yanshu", "method": "yanShu",
            "args": ["乾", "坤", 2, {"yanshuFa": "gui", "qiguaShu": "houtian"}]}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body["completeModuleAvailable"], false, "{body}");
    assert!(body["Result"]["value"].is_number(), "{body}");

    let (status, body) = post_native(json!({
        "endpoint": "cnyibu/interpretation-history",
        "params": {"family": "guice-lishi", "method": "zhiNianGua", "args": [2026]}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body["completeModuleAvailable"], false, "{body}");
    assert!(body["Result"]["gua"].is_string(), "{body}");

    let (status, body) = post_native(json!({
        "endpoint": "trad/source-multi",
        "params": {"family": "guice", "method": "guaBianAll", "args": ["乾", "巽", 1]}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body["completeModuleAvailable"], false, "{body}");
    assert_eq!(body["Result"]["ben"]["up"], "乾", "{body}");
}

const CNYIBU_ENDPOINTS: [&str; 8] = [
    "mingother/cetian/lunar-core",
    "mingother/cetian/natal-core",
    "mingother/cetian/yiyu",
    "cnyibu/feigong-original-native",
    "cnyibu/guice-full-pan-native",
    "cnyibu/guice-complete-native",
    "cnyibu/interpretation-history",
    "trad/source-multi",
];

#[tokio::test]
async fn cnyibu_endpoints_fail_closed_on_missing_or_invalid_input() {
    for endpoint in CNYIBU_ENDPOINTS {
        let (status, body) = post_native(json!({"endpoint": endpoint, "params": {}})).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{endpoint}: {body}");
        assert_eq!(body["code"], "INVALID_INPUT", "{endpoint}: {body}");
    }

    let invalid: [(&str, Value); 8] = [
        (
            "mingother/cetian/lunar-core",
            json!({"lunar_year": 1960}),
        ),
        (
            "mingother/cetian/natal-core",
            json!({"sourceMethod": "not-an-original-method"}),
        ),
        (
            "mingother/cetian/yiyu",
            json!({"method": "not-an-original-method"}),
        ),
        (
            "cnyibu/feigong-original-native",
            json!({"family": "ju", "method": "missing", "args": []}),
        ),
        (
            "cnyibu/guice-full-pan-native",
            json!({"family": "pan", "method": "missing", "args": []}),
        ),
        (
            "cnyibu/guice-complete-native",
            json!({"family": "dading", "method": "missing", "args": []}),
        ),
        (
            "cnyibu/interpretation-history",
            json!({"family": "xiaoliuren", "method": "missing", "args": []}),
        ),
        (
            "trad/source-multi",
            json!({"family": "jieqi", "method": "missing", "args": []}),
        ),
    ];
    for (endpoint, params) in invalid {
        let (status, body) = post_native(json!({"endpoint": endpoint, "params": params})).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{endpoint}: {body}");
        assert_eq!(body["code"], "INVALID_INPUT", "{endpoint}: {body}");
    }
}
