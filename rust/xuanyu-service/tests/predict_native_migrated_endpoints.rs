//! `/api/v1/predict/native` 迁移端点验收：electionscan、western classical/derived、
//! qizheng interval/snapshot/guolao 必须复用 xuanyu-western / xuanyu-qizheng 引擎，
//! 按各端点协议回包，缺参或非法参数时返回错误。

use axum::body::Body;
use axum::http::{header, Method, Request, StatusCode};
use flate2::read::GzDecoder;
use serde_json::{json, Value};
use tower::ServiceExt;

async fn post_native(body: Value) -> (StatusCode, Value) {
    post_json("/api/v1/predict/native", body).await
}

async fn post_json(path: &str, body: Value) -> (StatusCode, Value) {
    let response = xuanyu_service::app()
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
async fn qimen_unicode_inputs_match_source_through_http_and_native_rpc() {
    let recorded =
        include_bytes!("../../xuanyu-contract/test-data/backend-qimen-reference-unicode.json.gz");
    let fixture: Value = serde_json::from_reader(GzDecoder::new(recorded.as_slice())).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 7);
    for case in cases {
        let request = &case["request"];
        let expected: Value = serde_json::from_str(case["responseJson"].as_str().unwrap()).unwrap();
        for (path, body) in [
            ("/api/v1/qimen/pan", request.clone()),
            ("/api/v1/reference/python/qimen/pan", request.clone()),
            (
                "/api/v1/predict/native",
                json!({"endpoint": "qimen/pan", "params": request}),
            ),
        ] {
            let (status, actual) = post_json(path, body).await;
            assert_eq!(
                status.as_u16() as u64,
                case["http"].as_u64().unwrap(),
                "{path} {}",
                case["id"]
            );
            assert_eq!(actual, expected, "{path} {}", case["id"]);
        }
    }
}

#[tokio::test]
async fn electionscan_proxy_uses_reference_envelope() {
    let (status, body) = post_native(json!({
        "endpoint": "electionscan/conditiontypes",
        "params": {}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert_eq!(body.as_object().unwrap().len(), 2, "{body}");
    assert_eq!(body["Result"]["types"].as_array().unwrap().len(), 33);

    let (status, body) = post_native(json!({
        "endpoint": "electionscan/scan",
        "params": {
            "startDate": "2024/03/01", "startTime": "00:00:00",
            "endDate": "2024/03/03", "endTime": "00:00:00",
            "zone": "+08:00", "gpsLat": 39.9, "gpsLon": 116.4, "hsys": 0,
            "conditions": {"type": "aspect",
                "params": {"planetA": "Sun", "planetB": "Moon", "angle": 0, "orb": 8}}
        }
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body.as_object().unwrap().len(), 2, "{body}");
    assert!(body["Result"]["intervals"].is_array(), "{body}");
    assert_eq!(body["Result"]["truncated"], false);
    assert!(body["Result"]["stats"]["evalPoints"].is_number(), "{body}");

    // 原版结构化错误：HTTP 200 + ResultCode=-1 + Result 错误包。
    let (status, body) = post_native(json!({
        "endpoint": "electionscan/scan",
        "params": {
            "startDate": "2024/01/01", "startTime": "00:00:00",
            "endDate": "2024/06/01", "endTime": "00:00:00",
            "zone": "+08:00", "gpsLat": 39.9, "gpsLon": 116.4,
            "conditions": {"type": "day_window", "params": {"from": "08:00", "to": "09:00"}}
        }
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], -1);
    assert_eq!(body["Result"]["err"], "span_too_large");
    assert_eq!(body.as_object().unwrap().len(), 2, "{body}");

    // 缺参同样 fail-closed（HTTP 200 + 结构化错误，不伪造扫描结果）。
    let (status, body) = post_native(json!({
        "endpoint": "electionscan/scan",
        "params": {}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], -1, "{body}");
    assert!(body["Result"]["err"].is_string(), "{body}");

    let (status, body) = post_native(json!({
        "endpoint": "electionscan/explain",
        "params": {
            "startDate": "2024/03/01", "startTime": "00:00:00",
            "endDate": "2024/03/03", "endTime": "00:00:00",
            "zone": "+08:00", "gpsLat": 39.9, "gpsLon": 116.4, "hsys": 0,
            "conditions": {"type": "all", "conditions": [
                {"type": "aspect", "params": {"planetA": "Sun", "planetB": "Moon",
                    "angle": 0, "orb": 10}},
                {"type": "in_sign", "params": {"planet": "Moon", "signs": [0, 1, 2, 3, 4, 5]}}
            ]},
            "t": "2024/03/01 12:00:00"
        }
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body.as_object().unwrap().len(), 2, "{body}");
    assert!(body["Result"]["tree"].is_object(), "{body}");
}

#[tokio::test]
async fn western_classical_and_derived_endpoints_serve_shared_engines() {
    let (status, body) = post_native(json!({
        "endpoint": "western/classical/compute",
        "params": {"method": "mansion", "lon": 123.456}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert_eq!(body["completeWesternClassicalAvailable"], false);
    assert_eq!(body["Result"]["idx"], 10);

    let (status, body) = post_native(json!({
        "endpoint": "western/classical/compute",
        "params": {"method": "all", "lon": 123.456, "sign": "Aries", "signlon": 5.5}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert_eq!(body["Result"].as_object().unwrap().len(), 7, "{body}");
    assert!(body["Result"]["mansion"].is_object(), "{body}");

    let (status, body) = post_native(json!({
        "endpoint": "western/classical/compute",
        "params": {}
    }))
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["code"], "INVALID_INPUT");
    let (status, body) = post_native(json!({
        "endpoint": "western/classical/compute",
        "params": {"method": "invented-technique"}
    }))
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["code"], "INVALID_INPUT");

    let (status, body) = post_native(json!({
        "endpoint": "western/derived/compute",
        "params": {
            "method": "dodecatemoria",
            "objects": [{"id": "Sun", "lon": 10.0}],
            "pars": [{"id": "Fortune", "lon": 20.0}],
            "angles": [
                {"id": "Asc", "lon": 15.0},
                {"id": "MC", "lon": 280.0},
                {"id": "Desc", "lon": 195.0},
                {"id": "IC", "lon": 100.0}
            ]
        }
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert_eq!(body["completeWesternDerivedAvailable"], false);
    assert!(body["Result"]["objects"].is_array(), "{body}");
    assert_eq!(body["Result"]["houses"].as_array().unwrap().len(), 12);

    let (status, body) = post_native(json!({
        "endpoint": "western/derived/compute",
        "params": {}
    }))
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["code"], "INVALID_INPUT");
    let (status, body) = post_native(json!({
        "endpoint": "western/derived/compute",
        "params": {"method": "invented-technique"}
    }))
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["code"], "INVALID_INPUT");
}

#[tokio::test]
async fn qizheng_interval_snapshot_and_guolao_endpoints_serve_shared_engines() {
    let (status, body) = post_native(json!({
        "endpoint": "qizheng/election/interval-kernel",
        "params": {"method": "norm", "intervals": [[1, 2], [2, 3]]}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert_eq!(body["completeQizhengElectionScanAvailable"], false);
    assert_eq!(body["Result"], json!([[1.0, 3.0]]));

    let (status, body) = post_native(json!({
        "endpoint": "qizheng/election/snapshot",
        "params": {
            "method": "body_in_gong",
            "params": {"body": "日", "values": []},
            "snapshot": {"objects": {"日": {"lon": 100.0}}}
        }
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert_eq!(body["completeQizhengElectionScanAvailable"], false);
    assert_eq!(body["Result"], json!(false));

    let (status, body) = post_native(json!({
        "endpoint": "qizheng/guolao/compute",
        "params": {"method": "wuhuStem", "yearStemIndex": 3}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert_eq!(body["completeQizhengAvailable"], false);
    assert_eq!(body["Result"], json!(8));

    for endpoint in [
        "qizheng/election/interval-kernel",
        "qizheng/election/snapshot",
        "qizheng/guolao/compute",
    ] {
        let (status, body) = post_native(json!({"endpoint": endpoint, "params": {}})).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{endpoint}: {body}");
        assert_eq!(body["code"], "INVALID_INPUT", "{endpoint}");

        let (status, body) = post_native(json!({
            "endpoint": endpoint,
            "params": {"method": "invented-technique"}
        }))
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{endpoint}: {body}");
        assert_eq!(body["code"], "INVALID_INPUT", "{endpoint}");
    }
}

#[tokio::test]
async fn qimen_and_fengshui_migrated_endpoints_serve_shared_engines() {
    let (status, body) = post_native(json!({
        "endpoint": "dunjia/settings-source-native",
        "params": {"method": "qijuMethodUsesJieqiFa", "args": [3]}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert_eq!(body["fullQimenModuleAvailable"], false);
    assert_eq!(body["Result"], json!(true));

    let (status, body) = post_native(json!({
        "endpoint": "dunjia/native-five-families-from-birth",
        "params": {
            "date": "2026-05-18", "time": "10:30:00", "zone": "+08:00",
            "lon": 116.4, "lat": 39.9,
            "options": {"paiPanType": 3, "school": "转盘",
                "qijuMethod": "zhirun", "timeAlg": 1}
        }
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert_eq!(body["nativeFiveFamiliesBirthToJuAndNinePalaces"], true);
    assert_eq!(body["fullQimenModuleAvailable"], false);
    assert_eq!(body["Result"]["cells"].as_array().unwrap().len(), 9);

    for endpoint in [
        "dunjia/native-five-families-from-birth",
        "dunjia/native-five-families-composed",
        "dunjia/native-nine-planes",
        "dunjia/settings-source-native",
        "dunjia/fa-p1-original-native",
    ] {
        let (status, body) = post_native(json!({"endpoint": endpoint, "params": {}})).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{endpoint}: {body}");
        assert_eq!(body["code"], "INVALID_INPUT", "{endpoint}");
    }

    let (status, body) = post_native(json!({
        "endpoint": "fengshui/three-original-native",
        "params": {"tech": "bazhai", "method": "bazhai", "args": [{"zuoGua": "坎"}]}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert_eq!(body["completeFengshuiModuleAvailable"], false);
    assert_eq!(body["Result"]["zhaiGroup"], "东四宅");

    let (status, body) = post_native(json!({
        "endpoint": "fengshui/three-original-native",
        "params": {"tech": "invented", "method": "invented", "args": []}
    }))
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["code"], "INVALID_INPUT");
}

#[tokio::test]
async fn tarot_internal_endpoints_are_served_without_expanding_frontend_surface() {
    let (status, body) = post_native(json!({
        "endpoint": "tarot/card-meaning",
        "params": {"cardId": 0}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert_eq!(body["fullReadingAvailable"], false);
    assert_eq!(body["Result"]["cardId"], 0);
    assert!(body["Result"]["meaning"].is_string(), "{body}");

    let (status, body) = post_native(json!({
        "endpoint": "tarot/card-meaning",
        "params": {}
    }))
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["code"], "INVALID_INPUT");

    // verdict 分支与 Tauri 一样自身即信封（不再二次包裹）。
    let (status, body) = post_native(json!({
        "endpoint": "tarot/verdict",
        "params": {"draws": []}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert!(body["Result"].is_object(), "{body}");
}

#[tokio::test]
async fn common_india_and_qizheng_rows_endpoints_serve_shared_engines() {
    let (status, body) = post_native(json!({
        "endpoint": "common/gong12",
        "params": {"gz": "甲"}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert!(body["Result"]["gong12"].is_object(), "{body}");

    let (status, body) = post_native(json!({
        "endpoint": "common/gong12",
        "params": {}
    }))
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["code"], "INVALID_INPUT");

    let (status, body) = post_native(json!({
        "endpoint": "common/gong12gods",
        "params": {}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert!(body["Result"]["stars"].is_array(), "{body}");
    assert!(body["Result"]["starSu"].is_array(), "{body}");
    assert!(body["Result"]["starTypeSu"].is_object(), "{body}");
    assert_eq!(body["Result"]["gods"].as_array().map(Vec::len), Some(12), "{body}");
    assert!(body["Result"]["ganTongZi"].is_object(), "{body}");

    let (status, body) = post_native(json!({
        "endpoint": "india/chart",
        "params": {
            "date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
            "latitude": 30.0, "longitude": 120.0, "gender": "male"
        }
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert!(body["Result"].is_object(), "{body}");

    let (status, body) = post_native(json!({
        "endpoint": "india/chart",
        "params": {}
    }))
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["code"], "INVALID_INPUT");

    let (status, body) = post_native(json!({
        "endpoint": "qizheng/election/minute-rows",
        "params": {
            "endJd": 2461326.7291666665,
            "offsetMinutes": -330,
            "intervals": [[2461325.740972234, 2461326.740972234]]
        }
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert_eq!(body["completeQizhengElectionScanAvailable"], false);
    assert_eq!(body["Result"].as_array().unwrap().len(), 1, "{body}");

    let (status, body) = post_native(json!({
        "endpoint": "qizheng/election/minute-rows",
        "params": {}
    }))
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["code"], "INVALID_INPUT");

    let (status, body) = post_native(json!({
        "endpoint": "qizheng/election/mansion-kernel",
        "params": {"op": "degree_lord", "xiu": "角"}
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0);
    assert_eq!(body["completeQizhengElectionScanAvailable"], false);
    assert!(body["Result"].is_string(), "{body}");

    let (status, body) = post_native(json!({
        "endpoint": "qizheng/election/mansion-kernel",
        "params": {"op": "invented-op"}
    }))
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["code"], "INVALID_INPUT");
}

#[tokio::test]
async fn chart3d_endpoint_serves_nodes_and_beidou() {
    let (status, body) = post_native(json!({
        "endpoint": "chart3d",
        "params": {
            "date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
            "options": {"center": "geo", "includeMoon": true}
        }
    }))
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["ResultCode"], 0, "{body}");
    assert_eq!(body["completeModuleAvailable"], false);
    let bodies = body["Result"]["bodies"].as_array().expect("chart3d bodies");
    assert!(bodies.iter().any(|x| x["id"] == "North Node"), "{body}");
    assert!(bodies.iter().any(|x| x["id"] == "South Node"), "{body}");
    let stars = body["Result"]["beidou"]["stars"].as_array().expect("beidou stars");
    assert_eq!(stars.len(), 7, "{body}");

    let (status, body) = post_native(json!({
        "endpoint": "chart3d",
        "params": {"date": "not-a-date"}
    }))
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["code"], "INVALID_INPUT");
}
