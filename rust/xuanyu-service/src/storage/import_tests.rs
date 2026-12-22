use crate::storage::Storage;
use reqwest::{Client, Method, StatusCode};
use serde_json::{json, Value};
use std::time::Duration;

async fn send_json(
    client: &Client,
    origin: &str,
    method: Method,
    path: &str,
    input: Option<&str>,
    status: StatusCode,
) -> Value {
    let mut request = client.request(method, format!("{origin}{path}"));
    if let Some(input) = input {
        request = request
            .header(reqwest::header::CONTENT_TYPE, "application/json")
            .body(input.to_owned());
    }
    let response = request.send().await.unwrap();
    let actual_status = response.status();
    let bytes = response.bytes().await.unwrap();
    let body: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(actual_status, status, "{path}: {body}");
    body
}

#[tokio::test]
async fn legacy_backup_restores_reference_chart_and_case_fixtures_over_http() {
    let source: Value =
        serde_json::from_str(include_str!("../../test-data/archive-backup-source.json")).unwrap();
    assert_eq!(
        source["referenceRevision"],
        "b4c252f0d8aa7844c2983baf4bc727f72e2670fc"
    );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let origin = format!("http://{}", listener.local_addr().unwrap());
    let app = crate::app_with_storage(Storage::open_memory().await.unwrap());
    let server = tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    let client = Client::builder()
        .no_proxy()
        .timeout(Duration::from_secs(8))
        .build()
        .unwrap();

    for (dataset, record_type, name, path) in [
        ("charts", "chart", "name", "/api/v1/backups/import"),
        ("cases", "case", "event", "/api/v1/archives/import"),
    ] {
        let upstream = &source[dataset];
        let input = &upstream["input"];
        let input_text = upstream["inputText"].as_str().unwrap();
        assert_eq!(serde_json::from_str::<Value>(input_text).unwrap(), *input);
        let imported = send_json(
            &client,
            &origin,
            Method::POST,
            path,
            Some(input_text),
            StatusCode::OK,
        )
        .await;
        assert_eq!(imported["sourceFormat"], input["format"]);
        assert_eq!(imported["imported"], upstream["importResult"]["imported"]);
        assert_eq!(imported["legacyOnly"], imported["imported"]);
        assert_eq!(imported["conflicts"], json!([]));
        let repeat = send_json(
            &client,
            &origin,
            Method::POST,
            path,
            Some(input_text),
            StatusCode::OK,
        )
        .await;
        assert_eq!(repeat["imported"], upstream["repeatResult"]["imported"]);
        assert_eq!(repeat["skipped"], upstream["repeatResult"]["keptLocal"]);

        let exported = send_json(
            &client,
            &origin,
            Method::GET,
            "/api/v1/backups/export",
            None,
            StatusCode::OK,
        )
        .await;
        let stored: Vec<_> = exported["records"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|record| record["recordType"] == record_type)
            .collect();
        assert_eq!(stored.len(), input[dataset].as_array().unwrap().len());
        for row in input[dataset].as_array().unwrap() {
            let cid = &row["cid"];
            let record = stored
                .iter()
                .find(|record| record["legacy"]["raw"]["cid"] == *cid)
                .unwrap();
            let reference = upstream["records"]
                .as_array()
                .unwrap()
                .iter()
                .find(|out| out["cid"] == *cid)
                .unwrap();
            assert_eq!(record["name"], reference[name]);
            // The exact incoming row is retained, even where StarQue adds
            // defaults or a restore-time clock value to its own native store.
            assert_eq!(record["legacy"]["raw"], *row);
            for (key, value) in row.as_object().unwrap() {
                if key != "divTime" || value.as_str().is_some_and(|text| !text.is_empty()) {
                    assert_eq!(&reference[key], value, "{cid}/{key}");
                }
            }
            if let Some(moment) = row.get(if dataset == "charts" {
                "birth"
            } else {
                "divTime"
            }) {
                let field = if dataset == "charts" {
                    "birth"
                } else {
                    "divTime"
                };
                assert_eq!(&record["settings"]["pcInput"][field], moment);
            }
        }
        if dataset == "charts" {
            let memo = stored
                .iter()
                .find(|record| record["legacy"]["raw"]["cid"] == "local-fixture-v1-a")
                .unwrap();
            assert_eq!(memo["notes"], "memoAstro: v1 世界的技法批注");
            assert_eq!(memo["settings"]["pcInput"]["hsys"], 1);
            let unknown = stored
                .iter()
                .find(|record| record["legacy"]["raw"]["cid"] == "local-fixture-v1-b")
                .unwrap();
            assert!(unknown["legacy"]["unmappedFields"]
                .as_array()
                .unwrap()
                .contains(&json!("future_v1_key")));
        }
    }
    server.abort();
}

#[tokio::test]
async fn legacy_backup_keeps_the_original_snapshot_and_respects_existing_conflicts() {
    let storage = Storage::open_memory().await.unwrap();
    let stamp = "2026-11-02T00:00:00.000Z";
    let chart = json!({
        "kind": "qimen", "name": "原计算",
        "params": {"date":"2020-03-04","time":"05:06:07","zone":"+08:00",
            "latitude":30.0,"longitude":120.0,"gender":"male"}, "coreVersion": "rust",
        "result": {"values": [9007199254740993_u64, false, null]}, "calculatedAt": stamp
    });
    let verdict = json!({"askCategory":"求职", "judgment":{"text":"可成","at":"2026-10-03 08:00:00"},
        "outcome":{"status":"hit","date":"2026-10-04","firstAt":"2026-10-04 08:00:00"},
        "castEditedAfterOutcome":true,"verdictCopyOf":"local-original-case"});
    let mut row = json!({"cid":42,"event":"原事盘","caseType":"sixyao","memo":"现场备注",
        "settings":{"preset":"original"},"payload":chart.to_string(),"future":[0,false]});
    row.as_object_mut().unwrap().extend(verdict.as_object().unwrap().clone());
    let envelope = json!({"format":"horosa-local-cases","version":1,"cases":[row]});
    let parsed = super::parse_envelope(&envelope).unwrap();
    let record = &parsed.records[0];
    assert_eq!(record["legacy"]["raw"], row);
    assert_eq!(record["chart"], chart);
    assert_eq!(record["kind"], "qimen");
    assert_eq!(
        record["settings"]["pcSettings"],
        json!({"preset":"original"})
    );
    assert_eq!(record["legacy"]["unmappedFields"], json!(["future"]));
    let read_verdict = |record: &Value| -> Value {
        serde_json::from_str(record["memos"]["__verdict__"].as_str().unwrap()).unwrap()
    };
    assert_eq!(read_verdict(record), verdict);
    assert_eq!(
        storage
            .import_parsed_backup(&parsed)
            .await
            .unwrap()
            .imported,
        1
    );
    let mut old_record = record.clone();
    old_record.as_object_mut().unwrap().remove("memos");
    let old_summary = super::super::archives::summarize(&old_record);
    assert_eq!(read_verdict(&old_summary), verdict);
    assert!(old_summary["legacy"].get("raw").is_none());

    let mut opaque = envelope.clone();
    opaque["cases"][0]["payload"] = json!({"calculationFormat":"pc-v1","result":{"fixture":true}});
    let opaque_record = super::parse_envelope(&opaque).unwrap().records.remove(0);
    assert!(opaque_record.get("chart").is_none());
    assert_eq!(opaque_record["legacy"]["raw"], opaque["cases"][0]);
    assert!(opaque_record["legacy"]["unmappedFields"]
        .as_array()
        .unwrap()
        .contains(&json!("payload")));

    let mut changed = envelope;
    changed["cases"][0]["event"] = json!("另一个事盘");
    let candidate = super::parse_envelope(&changed).unwrap();
    let outcome = storage.import_parsed_backup(&candidate).await.unwrap();
    assert_eq!(outcome.imported, 0);
    assert_eq!(outcome.conflicts[0]["reason"], "legacy-identity");
    assert_eq!(storage.all_records().await.unwrap(), [record.clone()]);
}

#[test]
fn legacy_backup_rejects_wrong_envelopes_and_incomplete_batches() {
    for bad in [
        json!({"format":"horosa-local-cases","version":1,"charts":[]}),
        json!({"format":"horosa-local-charts","version":1,"charts":[],"cases":[]}),
        json!({"format":"horosa-local-charts","version":2,"charts":[]}),
        json!({"format":"horosa-local-charts","version":1,"charts":[{"cid":"good"},false]}),
        json!({"format":"horosa-local-charts","version":1,"charts":vec![json!({});1001]}),
    ] {
        assert!(super::parse_envelope(&bad).is_err(), "{bad}");
    }
}

#[tokio::test]
async fn native_backup_restores_both_original_numeric_id_spellings() {
    let rows = serde_json::from_str(
        r#"{"format":"horosa-local-charts","version":1,"charts":[
            {"cid":43,"name":"原整数档号"},
            {"cid":43.0,"name":"原小数档号"}
        ]}"#,
    )
    .unwrap();
    let records = super::parse_envelope(&rows).unwrap().records;
    let native = super::parse_envelope(
        &json!({"format":"xuanyu-archive","version":2,"records":records}),
    )
    .unwrap();
    let storage = Storage::open_memory().await.unwrap();
    let restored = storage.import_parsed_backup(&native).await.unwrap();
    assert_eq!(restored.imported, 2);
    assert!(restored.conflicts.is_empty());
    assert_eq!(
        storage.import_parsed_backup(&native).await.unwrap().skipped,
        2
    );
}

#[tokio::test]
async fn legacy_backup_detects_browser_keys_for_numeric_ids() {
    let storage = Storage::open_memory().await.unwrap();
    let base =
        r#"{"format":"horosa-local-charts","version":1,"charts":[{"cid":CID,"name":"原档案"}]}"#;
    for (first, next) in [
        ("42", "42.0"),
        ("43", "4.3e1"),
        (r#""44""#, "44.0"),
        ("45.0", "45"),
        ("46.0", r#""46""#),
    ] {
        let existing = serde_json::from_str(&base.replace("CID", first)).unwrap();
        let incoming = serde_json::from_str(&base.replace("CID", next)).unwrap();
        let original = super::parse_envelope(&existing).unwrap();
        let attempted = super::parse_envelope(&incoming).unwrap();
        assert_eq!(
            storage
                .import_parsed_backup(&original)
                .await
                .unwrap()
                .imported,
            1
        );
        let result = storage.import_parsed_backup(&attempted).await.unwrap();
        assert_eq!(
            result.imported, 0,
            "{first} and {next} must find the same archive"
        );
        assert_eq!(result.conflicts.len() + result.skipped, 1);
        let record_id = original.records[0]["id"].as_str().unwrap();
        let stored = storage.all_records().await.unwrap();
        assert_eq!(
            stored
                .iter()
                .find(|record| record["id"] == record_id)
                .unwrap()["legacy"]["raw"],
            existing["charts"][0]
        );
    }
    // An independently spelled text ID does not get normalized or merged.
    let different = serde_json::from_str(&base.replace("CID", r#""044""#)).unwrap();
    let distinct = super::parse_envelope(&different).unwrap();
    assert_eq!(
        storage
            .import_parsed_backup(&distinct)
            .await
            .unwrap()
            .imported,
        1
    );
}

#[test]
fn legacy_backup_rejects_a_projection_that_cannot_fit_in_a_native_backup() {
    let chart = json!({
        "kind": "astro", "name": "大盘", "coreVersion": "test",
        "params": {"date":"2000-01-01","time":"12:00:00","zone":"+08:00",
            "longitude":120.0,"latitude":30.0,"gender":"female"},
        "result": {"body": "x".repeat(4 * 1024 * 1024)},
        "calculatedAt": "2026-08-02T04:30:00Z"
    });
    let envelope = json!({"format":"horosa-local-charts","version":1,"charts":(0..7)
        .map(|id| json!({"cid":id,"name":"测试盘","payload":&chart})).collect::<Vec<_>>()});
    assert!(super::validate::json_bytes(&envelope) < super::MAX_IMPORT_BYTES);
    let error = super::parse_envelope(&envelope)
        .err()
        .expect("expanded backup exceeds the read limit");
    assert!(
        error
            .to_string()
            .contains("converted backup exceeds 50 MiB"),
        "{error}"
    );
}

#[tokio::test]
async fn http_boundary_blocks_dns_rebinding_untrusted_origin_and_plain_text_csrf_import() {
    use axum::body::Body;
    use axum::http::{header as axum_header, Request as AxumRequest, StatusCode as AxumStatus};
    use tower::ServiceExt;

    let storage = Storage::open_memory().await.unwrap();
    let listen_addr: std::net::SocketAddr = "127.0.0.1:8090".parse().unwrap();
    let app = crate::app_with_http_boundary(crate::app_with_storage(storage.clone()), listen_addr);

    // 1. DNS rebinding Host header -> 403 HOST_FORBIDDEN (R-H1)
    let rebind_res = app
        .clone()
        .oneshot(
            AxumRequest::builder()
                .method("GET")
                .uri("/api/v1/backups/export")
                .header(axum_header::HOST, "rebind.attacker.example:8090")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(rebind_res.status(), AxumStatus::FORBIDDEN);

    // 2. Untrusted Origin header on loopback Host -> 403 ORIGIN_FORBIDDEN (R-H1)
    let origin_res = app
        .clone()
        .oneshot(
            AxumRequest::builder()
                .method("GET")
                .uri("/api/v1/archives")
                .header(axum_header::HOST, "127.0.0.1:8090")
                .header(axum_header::ORIGIN, "https://evil.example")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(origin_res.status(), AxumStatus::FORBIDDEN);

    // 3. Cross-site Sec-Fetch-Site without trusted Origin -> 403 CROSS_SITE_FORBIDDEN (R-H1)
    let fetch_site_res = app
        .clone()
        .oneshot(
            AxumRequest::builder()
                .method("GET")
                .uri("/api/v1/backups/export")
                .header(axum_header::HOST, "127.0.0.1:8090")
                .header("sec-fetch-site", "cross-site")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(fetch_site_res.status(), AxumStatus::FORBIDDEN);

    // 4. Simple-request CSRF POST with Content-Type: text/plain -> 415 UNSUPPORTED_MEDIA_TYPE (R-H2)
    let valid_backup = json!({
        "format": "xuanyu-archive",
        "version": 2,
        "exportedAt": "2026-10-21T04:00:00.000Z",
        "records": []
    })
    .to_string();
    let csrf_res = app
        .clone()
        .oneshot(
            AxumRequest::builder()
                .method("POST")
                .uri("/api/v1/backups/import")
                .header(axum_header::HOST, "127.0.0.1:8090")
                .header(axum_header::CONTENT_TYPE, "text/plain")
                .body(Body::from(valid_backup.clone()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(csrf_res.status(), AxumStatus::UNSUPPORTED_MEDIA_TYPE);

    // 5. Legitimate loopback Host + trusted Origin + application/json -> 200 OK
    let ok_res = app
        .oneshot(
            AxumRequest::builder()
                .method("POST")
                .uri("/api/v1/backups/import")
                .header(axum_header::HOST, "127.0.0.1:8090")
                .header(axum_header::ORIGIN, "http://127.0.0.1:5173")
                .header(axum_header::CONTENT_TYPE, "application/json")
                .body(Body::from(valid_backup))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(ok_res.status(), AxumStatus::OK);
    assert!(storage.all_records().await.unwrap().is_empty());
}

#[tokio::test]
async fn p1_storage_caps_tags_profiles_and_sanitizes_db_errors() {
    use axum::body::{to_bytes, Body};
    use axum::http::{header as axum_header, Request as AxumRequest, StatusCode as AxumStatus};
    use tower::ServiceExt;

    let storage = Storage::open_memory().await.unwrap();
    let app = crate::app_with_storage(storage.clone());

    // 1. Over 20 tag filters -> 400 INVALID_INPUT (never hits SQLITE_MAX_VARIABLE_NUMBER or leaks sqlx error)
    let many_tags = (1..=25).map(|i| format!("t{i}")).collect::<Vec<_>>().join(",");
    let tag_res = app
        .clone()
        .oneshot(
            AxumRequest::builder()
                .method("GET")
                .uri(format!("/api/v1/archives?tags={many_tags}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(tag_res.status(), AxumStatus::BAD_REQUEST);
    let tag_body = to_bytes(tag_res.into_body(), 4096).await.unwrap();
    let tag_text = String::from_utf8_lossy(&tag_body);
    assert!(tag_text.contains("INVALID_INPUT"));
    assert!(!tag_text.to_ascii_lowercase().contains("sqlx"));

    // 2. Over 500 profiles -> 400 INVALID_INPUT
    let too_many_profiles: Vec<Value> = (0..501)
        .map(|i| {
            json!({
                "id": format!("p-{i}"),
                "name": format!("测试{i}"),
                "gender": "male",
                "date": "1990-01-01",
                "time": "12:00",
                "zone": "+08:00",
                "latitude": 30.25,
                "longitude": 120.16,
                "createdAt": 1,
                "updatedAt": 1
            })
        })
        .collect();
    let prof_res = app
        .clone()
        .oneshot(
            AxumRequest::builder()
                .method("PUT")
                .uri("/api/v1/profiles")
                .header(axum_header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({ "profiles": too_many_profiles }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(prof_res.status(), AxumStatus::BAD_REQUEST);
    let prof_body = to_bytes(prof_res.into_body(), 4096).await.unwrap();
    assert!(String::from_utf8_lossy(&prof_body).contains("INVALID_INPUT"));

    // 3. StoreError::Db must be redacted in HTTP JSON responses
    let db_resp = crate::storage_api::storage_error(crate::storage::StoreError::Db(
        sqlx::Error::Protocol("SQLITE_ERROR: secret table archives_internal constraint failed".into()),
    ));
    assert_eq!(db_resp.status(), AxumStatus::INTERNAL_SERVER_ERROR);
    let db_body = to_bytes(db_resp.into_body(), 4096).await.unwrap();
    let db_text = String::from_utf8_lossy(&db_body);
    assert!(db_text.contains("DB_ERROR"));
    assert!(!db_text.contains("SQLITE_ERROR"));
    assert!(!db_text.contains("archives_internal"));
}
