use axum::body::Body;
use axum::http::{header, Method, Request, StatusCode};
use xuanyu_service::app_with_storage;
use xuanyu_service::storage::Storage;
use serde_json::{json, Value};
use tower::ServiceExt;

async fn body_json(response: axum::response::Response) -> Value {
    let bytes = axum::body::to_bytes(response.into_body(), 64 * 1024 * 1024)
        .await
        .expect("read body");
    serde_json::from_slice(&bytes).expect("json body")
}

fn sample_record(id: &str, result: Value) -> Value {
    json!({
        "formatVersion": 1,
        "id": id,
        "createdAt": "2026-10-21T04:00:00.000Z",
        "updatedAt": "2026-10-21T04:00:00.000Z",
        "recordType": "chart",
        "name": "示例档案",
        "kind": "qimen",
        "notes": "这是一条测试备注",
        "settings": {"source": "test"},
        "tags": ["工作", "示例"],
        "pinned": false,
        "group": "项目",
        "memos": {"qimen": "备忘"},
        "deletedAt": null,
        "chart": {
            "kind": "qimen",
            "name": "示例档案",
            "params": {"date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
                "latitude": 30.0, "longitude": 120.0, "gender": "male"},
            "coreVersion": "rust-engine",
            "result": result,
            "calculatedAt": "2026-10-21T04:00:00.000Z"
        }
    })
}

fn sample_save() -> Value {
    json!({
        "recordType": "chart",
        "name": "新建档案",
        "kind": "qimen",
        "notes": "新备注",
        "settings": {"source": "test"},
        "tags": ["工作"],
        "group": "项目",
        "memos": {"qimen": "新备忘"},
        "chart": {
            "kind": "qimen",
            "name": "新建档案",
            "params": {"date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
                "latitude": 30.0, "longitude": 120.0, "gender": "male"},
            "coreVersion": "rust-engine",
            "result": {"pan": "真实计算结果"},
            "calculatedAt": "2026-10-21T04:00:00.000Z"
        }
    })
}

async fn request(
    app: &axum::Router,
    method: Method,
    uri: &str,
    body: Option<Value>,
) -> axum::response::Response {
    let mut builder = Request::builder().method(method).uri(uri);
    if body.is_some() {
        builder = builder.header(header::CONTENT_TYPE, "application/json");
    }
    app.clone()
        .oneshot(
            builder
                .body(
                    body.map(|body| Body::from(body.to_string()))
                        .unwrap_or_else(Body::empty),
                )
                .unwrap(),
        )
        .await
        .expect("request")
}

#[tokio::test]
async fn health_reports_sqlite_and_archive_routes_require_storage() {
    let no_storage = xuanyu_service::app();
    let response = request(&no_storage, Method::GET, "/api/v1/health", None).await;
    let body = body_json(response).await;
    assert_eq!(body["storage"]["ready"], false);
    let response = request(&no_storage, Method::GET, "/api/v1/archives", None).await;
    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body_json(response).await["code"], "STORAGE_NOT_READY");

    let storage = Storage::open_memory().await.expect("memory db");
    let app = app_with_storage(storage);
    let response = request(&app, Method::GET, "/api/v1/health", None).await;
    let body = body_json(response).await;
    assert_eq!(body["storage"]["ready"], true);
    assert_eq!(body["storage"]["engine"], "sqlite");
    assert!(body["features"]
        .as_array()
        .unwrap()
        .contains(&json!("archives")));
}

#[tokio::test]
async fn archive_crud_versions_trash_and_tags_roundtrip() {
    let storage = Storage::open_memory().await.expect("memory db");
    let app = app_with_storage(storage);

    let response = request(&app, Method::POST, "/api/v1/archives", Some(sample_save())).await;
    assert_eq!(response.status(), StatusCode::OK);
    let created = body_json(response).await;
    let id = created["id"].as_str().expect("id").to_string();
    assert_eq!(created["formatVersion"], 1);
    assert_eq!(created["tags"], json!(["工作"]));
    assert_eq!(created["chart"]["result"]["pan"], "真实计算结果");

    let response = request(&app, Method::GET, &format!("/api/v1/archives/{id}"), None).await;
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(body_json(response).await["name"], "新建档案");

    let response = request(&app, Method::GET, "/api/v1/archives", None).await;
    let listed = body_json(response).await;
    assert_eq!(listed["total"], 1);
    assert_eq!(listed["items"][0]["notesPreview"], "新备注");
    assert!(listed["items"][0]["chart"].get("result").is_none());

    let response = request(
        &app,
        Method::PATCH,
        &format!("/api/v1/archives/{id}"),
        Some(json!({"name": "改名", "tags": ["工作", "改版"], "pinned": true})),
    )
    .await;
    assert_eq!(response.status(), StatusCode::OK);
    let updated = body_json(response).await;
    assert_eq!(updated["name"], "改名");
    assert_eq!(updated["revision"], 2);

    let response = request(
        &app,
        Method::GET,
        "/api/v1/archives?tags=%E5%B7%A5%E4%BD%9C,%E6%94%B9%E7%89%88&pinned=true",
        None,
    )
    .await;
    assert_eq!(body_json(response).await["total"], 1);
    let response = request(
        &app,
        Method::GET,
        "/api/v1/archives?tags=%E4%B8%8D%E5%AD%98%E5%9C%A8",
        None,
    )
    .await;
    assert_eq!(body_json(response).await["total"], 0);

    let response = request(
        &app,
        Method::GET,
        &format!("/api/v1/archives/{id}/versions"),
        None,
    )
    .await;
    let versions = body_json(response).await;
    assert_eq!(versions.as_array().unwrap().len(), 1);
    assert_eq!(versions[0]["record"]["name"], "新建档案");
    let version_id = versions[0]["versionId"].as_str().unwrap().to_string();

    let response = request(
        &app,
        Method::POST,
        &format!("/api/v1/archives/{id}/versions/{version_id}/rollback"),
        None,
    )
    .await;
    assert_eq!(response.status(), StatusCode::OK);
    let rolled = body_json(response).await;
    assert_eq!(rolled["name"], "新建档案");
    assert_eq!(rolled["revision"], 3);

    let response = request(&app, Method::GET, "/api/v1/tags", None).await;
    let tags = body_json(response).await;
    assert!(tags
        .as_array()
        .unwrap()
        .iter()
        .any(|tag| tag["name"] == "工作" && tag["count"] == 1));

    let response = request(
        &app,
        Method::DELETE,
        &format!("/api/v1/archives/{id}"),
        None,
    )
    .await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    let response = request(&app, Method::GET, "/api/v1/archives", None).await;
    assert_eq!(body_json(response).await["total"], 0);
    let response = request(&app, Method::GET, "/api/v1/archives/trash", None).await;
    assert_eq!(body_json(response).await["total"], 1);

    let response = request(
        &app,
        Method::POST,
        &format!("/api/v1/archives/{id}/restore"),
        None,
    )
    .await;
    assert_eq!(body_json(response).await["deletedAt"], Value::Null);
    let response = request(
        &app,
        Method::DELETE,
        &format!("/api/v1/archives/{id}"),
        None,
    )
    .await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    let response = request(
        &app,
        Method::DELETE,
        &format!("/api/v1/archives/{id}?purge=true"),
        None,
    )
    .await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    let response = request(&app, Method::GET, &format!("/api/v1/archives/{id}"), None).await;
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn backup_import_is_idempotent_and_keeps_recycle_bin_state() {
    let storage = Storage::open_memory().await.expect("memory db");
    let app = app_with_storage(storage);
    let active_id = "11111111-1111-4111-8111-111111111111";
    let trashed_id = "22222222-2222-4222-8222-222222222222";
    let mut trashed = sample_record(trashed_id, json!({"x": 1}));
    trashed["deletedAt"] = json!("2026-10-20T00:00:00.000Z");
    let backup = json!({
        "format": "xuanyu-archive",
        "version": 2,
        "exportedAt": "2026-10-21T04:00:00.000Z",
        "records": [sample_record(active_id, json!({"x": 2})), trashed]
    });

    let response = request(
        &app,
        Method::POST,
        "/api/v1/backups/import",
        Some(backup.clone()),
    )
    .await;
    assert_eq!(response.status(), StatusCode::OK);
    let result = body_json(response).await;
    assert_eq!(result["imported"], 2);
    assert_eq!(result["skipped"], 0);
    assert_eq!(result["trashed"], 1);
    assert_eq!(result["total"], 2);
    assert_eq!(result["sourceFormat"], "xuanyu-archive");

    let response = request(&app, Method::POST, "/api/v1/backups/import", Some(backup)).await;
    let result = body_json(response).await;
    assert_eq!(result["imported"], 0);
    assert_eq!(result["skipped"], 2);

    let response = request(&app, Method::GET, "/api/v1/backups/export", None).await;
    let exported = body_json(response).await;
    assert_eq!(exported["format"], "xuanyu-archive");
    assert_eq!(exported["version"], 2);
    assert_eq!(exported["records"].as_array().unwrap().len(), 2);

    let response = request(&app, Method::GET, "/api/v1/archives", None).await;
    assert_eq!(body_json(response).await["total"], 1);
    let response = request(&app, Method::GET, "/api/v1/archives/trash", None).await;
    assert_eq!(body_json(response).await["total"], 1);
}

#[tokio::test]
async fn active_import_does_not_overwrite_a_different_same_id_trash_entry() {
    let storage = Storage::open_memory().await.expect("memory db");
    let app = app_with_storage(storage);
    let id = "55555555-5555-4555-8555-555555555555";
    let mut trashed = sample_record(id, json!({"x": 1}));
    trashed["deletedAt"] = json!("2026-10-20T00:00:00.000Z");
    let response = request(
        &app,
        Method::POST,
        "/api/v1/backups/import",
        Some(json!({"records": [trashed]})),
    )
    .await;
    assert_eq!(body_json(response).await["trashed"], 1);

    let response = request(
        &app,
        Method::POST,
        "/api/v1/backups/import",
        Some(json!({"records": [sample_record(id, json!({"x": 2}))]})),
    )
    .await;
    let result = body_json(response).await;
    assert_eq!(result["imported"], 0);
    assert_eq!(result["conflicts"][0]["id"], id);
    assert_eq!(result["total"], 1);

    let response = request(&app, Method::GET, "/api/v1/archives", None).await;
    assert_eq!(body_json(response).await["total"], 0);
    let response = request(&app, Method::GET, "/api/v1/archives/trash", None).await;
    assert_eq!(body_json(response).await["total"], 1);
    let response = request(&app, Method::POST, "/api/v1/backups/import", Some(json!({"records": [sample_record(id, json!({"x": 1}))]}))).await;
    assert_eq!(body_json(response).await["imported"], 1);
    let response = request(&app, Method::GET, &format!("/api/v1/archives/{id}"), None).await;
    assert_eq!(body_json(response).await["chart"]["result"]["x"], 1);
}

#[tokio::test]
async fn import_keeps_legacy_trash_and_accepts_explicit_recovered_copy() {
    let storage = Storage::open_memory().await.expect("memory db");
    let first = "55555555-5555-4555-8555-555555555555";
    let second = "66666666-6666-4666-8666-666666666666";
    let third = "77777777-7777-4777-8777-777777777777";
    let mut trash = sample_record(first, json!({"x": 1}));
    trash["legacy"] = json!({"format":"horosa-local-charts","raw":{"cid":"A"},"unmappedFields":[]});
    trash["deletedAt"] = json!("2026-10-20T00:00:00.000Z");
    storage.import_archives(&[trash]).await.unwrap();
    let mut active = sample_record(second, json!({"x": 2}));
    active["legacy"] = json!({"format":"horosa-local-charts","raw":{"cid":"A"},"unmappedFields":[]});
    assert_eq!(storage.import_archives(&[active.clone()]).await.unwrap().imported, 1);
    let mut recovered = active.clone();
    recovered["id"] = json!(third);
    recovered["recoveredFromId"] = json!(first);
    assert_eq!(storage.import_archives(&[recovered]).await.unwrap().imported, 1);
    let app = app_with_storage(storage);
    let response = request(&app, Method::GET, "/api/v1/archives/trash", None).await;
    assert_eq!(body_json(response).await["total"], 1);
    let response = request(&app, Method::GET, "/api/v1/archives", None).await;
    assert_eq!(body_json(response).await["total"], 2);
    let duplicate = json!({"records": [active.clone(), active]});
    let response = request(&app, Method::POST, "/api/v1/archives/import", Some(duplicate)).await;
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn import_reports_conflicts_without_overwriting() {
    let storage = Storage::open_memory().await.expect("memory db");
    let app = app_with_storage(storage);
    let id = "33333333-3333-4333-8333-333333333333";
    let first = json!({"records": [sample_record(id, json!({"x": 1}))]});
    let response = request(&app, Method::POST, "/api/v1/archives/import", Some(first)).await;
    assert_eq!(body_json(response).await["imported"], 1);

    let conflicting = json!({"records": [sample_record(id, json!({"x": 2}))]});
    let response = request(
        &app,
        Method::POST,
        "/api/v1/archives/import",
        Some(conflicting),
    )
    .await;
    let result = body_json(response).await;
    assert_eq!(result["imported"], 0);
    assert_eq!(result["skipped"], 0);
    assert_eq!(result["conflicts"][0]["reason"], "id");

    let response = request(&app, Method::GET, &format!("/api/v1/archives/{id}"), None).await;
    assert_eq!(body_json(response).await["chart"]["result"]["x"], 1);
}

#[tokio::test]
async fn profiles_replace_and_read_back_in_order() {
    let storage = Storage::open_memory().await.expect("memory db");
    let app = app_with_storage(storage);
    let profiles = json!({"profiles": [
        {"id":"profile-self","name":"我的命盘","gender":"male","category":"自己",
         "date":"1990-01-01","time":"12:00:00","zone":"+08:00","longitude":120.0,
         "latitude":30.0,"cityName":"杭州","isDst":false,"notes":"",
         "createdAt":1700000000000i64,"updatedAt":1700000000001i64},
        {"id":"profile-friend","name":"朋友","gender":"female","category":"朋友",
         "date":"1992-02-02","time":"08:30:00","zone":"+08:00","longitude":121.0,
         "latitude":31.0,"cityName":"上海","isDst":false,
         "createdAt":1700000000002i64,"updatedAt":1700000000002i64}
    ]});
    let response = request(&app, Method::PUT, "/api/v1/profiles", Some(profiles)).await;
    assert_eq!(response.status(), StatusCode::OK);
    let response = request(&app, Method::GET, "/api/v1/profiles", None).await;
    let body = body_json(response).await;
    assert_eq!(body.as_array().unwrap().len(), 2);
    assert_eq!(body[0]["id"], "profile-self");
    assert_eq!(body[1]["name"], "朋友");

    let response = request(
        &app,
        Method::PUT,
        "/api/v1/profiles",
        Some(json!({"profiles": []})),
    )
    .await;
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn archive_write_accepts_result_near_the_eight_mib_limit() {
    let storage = Storage::open_memory().await.expect("memory db");
    let app = app_with_storage(storage);
    // 8 MiB result JSON + envelope overhead is larger than the calculation
    // limit but must fit the archive route's 16 MiB extractor limit.
    let payload = "x".repeat(8 * 1024 * 1024 - 32);
    let mut body = sample_save();
    body["chart"]["result"] = json!({"text": payload});
    let response = request(&app, Method::POST, "/api/v1/archives", Some(body)).await;
    assert_eq!(response.status(), StatusCode::OK);
    assert!(body_json(response).await["id"].is_string());
}

#[tokio::test]
async fn restore_after_pc_reimport_keeps_the_edited_copy_and_its_history() {
    for (original, replacement) in [
        (json!("PC-1"), json!("PC-1")),
        (json!(43.0), json!(43)),
        (json!(44), json!(44.0)),
    ] {
        let storage = Storage::open_memory().await.unwrap();
        let app = app_with_storage(storage.clone());
        let pc = |cid| json!({"format":"horosa-local-charts","version":1,"charts":[{"cid":cid,"name":"甲"}]});
        let import = request(
            &app,
            Method::POST,
            "/api/v1/backups/import",
            Some(pc(original.clone())),
        )
        .await;
        assert_eq!(body_json(import).await["imported"], 1);
        let first = storage.all_records().await.unwrap().pop().unwrap();
        let id = first["id"].as_str().unwrap();
        storage
            .update_archive(id, &json!({"name":"改名","tags":["保留"]}), None)
            .await
            .unwrap();
        let versions = storage.list_versions(id).await.unwrap();
        storage.soft_delete_archive(id).await.unwrap();
        let import = request(
            &app,
            Method::POST,
            "/api/v1/backups/import",
            Some(pc(replacement)),
        )
        .await;
        assert_eq!(body_json(import).await["imported"], 1);
        let active = storage
            .all_records()
            .await
            .unwrap()
            .into_iter()
            .find(|r| r["deletedAt"].is_null())
            .unwrap();
        let restore = request(
            &app,
            Method::POST,
            &format!("/api/v1/archives/{id}/restore"),
            None,
        )
        .await;
        assert_eq!(restore.status(), StatusCode::OK);
        let copy = body_json(restore).await;
        assert_eq!(copy["id"], id);
        assert_eq!(copy["recoveredFromId"], active["id"]);
        assert_eq!(copy["name"], "改名");
        assert_eq!(copy["tags"], json!(["保留"]));
        assert_eq!(copy["legacy"]["raw"]["cid"], original);
        assert_eq!(storage.list_versions(id).await.unwrap(), versions);
        let rollback = storage
            .rollback_archive(id, versions[0]["versionId"].as_str().unwrap())
            .await
            .unwrap();
        assert_eq!(rollback["name"], "甲");
        assert_eq!(rollback["recoveredFromId"], active["id"]);
        assert_eq!(
            storage
                .get_archive(active["id"].as_str().unwrap())
                .await
                .unwrap(),
            active
        );
        let target = Storage::open_memory().await.unwrap();
        assert_eq!(
            target
                .import_archives(&storage.all_records().await.unwrap())
                .await
                .unwrap()
                .imported,
            2
        );
    }
}

#[tokio::test]
async fn same_id_import_cannot_reactivate_a_taken_pc_identity() {
    let storage = Storage::open_memory().await.unwrap();
    let mut original = sample_record("22222222-2222-4222-8222-222222222222", json!({"x":1}));
    original["legacy"] =
        json!({"format":"horosa-local-cases","raw":{"cid":"A"},"unmappedFields":[]});
    let mut other = original.clone();
    other["id"] = json!("33333333-3333-4333-8333-333333333333");
    storage
        .import_archives(std::slice::from_ref(&original))
        .await
        .unwrap();
    storage
        .soft_delete_archive(original["id"].as_str().unwrap())
        .await
        .unwrap();
    storage
        .import_archives(std::slice::from_ref(&other))
        .await
        .unwrap();
    let result = storage.import_archives(&[original]).await.unwrap();
    assert_eq!(result.conflicts[0]["reason"], "legacy-identity");
    assert_eq!(result.conflicts[0]["existingId"], other["id"]);
    assert_eq!(
        storage
            .all_records()
            .await
            .unwrap()
            .iter()
            .filter(|row| row["deletedAt"].is_string())
            .count(),
        1
    );
}

#[tokio::test]
async fn json_backup_limits_count_including_trash_but_raw_reads_and_xlsx_remain_available() {
    let storage = Storage::open_memory().await.unwrap();
    let app = app_with_storage(storage.clone());
    let rows: Vec<_> = (0..1000).map(|n| json!({"cid": n, "name":"甲"})).collect();
    let import = request(
        &app,
        Method::POST,
        "/api/v1/backups/import",
        Some(json!({"charts":rows})),
    )
    .await;
    assert_eq!(body_json(import).await["imported"], 1000);
    let full = body_json(request(&app, Method::GET, "/api/v1/backups/export", None).await).await;
    assert_eq!(full["records"].as_array().unwrap().len(), 1000);
    let target = app_with_storage(Storage::open_memory().await.unwrap());
    let restored = request(&target, Method::POST, "/api/v1/backups/import", Some(full)).await;
    assert_eq!(body_json(restored).await["imported"], 1000);
    let extra = storage.create_archive(&sample_save()).await.unwrap();
    storage
        .soft_delete_archive(extra["id"].as_str().unwrap())
        .await
        .unwrap();
    let denied = request(&app, Method::GET, "/api/v1/backups/export", None).await;
    assert_eq!(denied.status(), StatusCode::PAYLOAD_TOO_LARGE);
    assert_eq!(body_json(denied).await["code"], "EXPORT_LIMIT_EXCEEDED");
    let raw = body_json(
        request(
            &app,
            Method::GET,
            "/api/v1/backups/export?format=records",
            None,
        )
        .await,
    )
    .await;
    assert_eq!(raw["records"].as_array().unwrap().len(), 1001);
    assert!(raw.get("format").is_none());
    let workbook = request(
        &app,
        Method::GET,
        "/api/v1/backups/export?format=xlsx",
        None,
    )
    .await;
    assert_eq!(workbook.status(), StatusCode::OK);
    assert!(workbook.headers()[header::CONTENT_TYPE]
        .to_str()
        .unwrap()
        .contains("spreadsheetml"));
}

#[tokio::test]
async fn json_backup_includes_envelope_overhead_in_the_byte_limit() {
    let storage = Storage::open_memory().await.unwrap();
    let mut rows: Vec<_> = (0..7)
        .map(|n| {
            sample_record(
                &format!("{n:08}-1111-4111-8111-111111111111"),
                json!({"text":""}),
            )
        })
        .collect();
    let overhead = json!({"format":"xuanyu-archive","version":2,"exportedAt":"2026-01-01T00:00:00.000Z","records":rows}).to_string().len();
    let padding = 50 * 1024 * 1024 + 1 - overhead;
    for (n, row) in rows.iter_mut().enumerate() {
        row["chart"]["result"]["text"] =
            json!("x".repeat(padding / 7 + usize::from(n < padding % 7)));
        storage
            .import_archives(std::slice::from_ref(row))
            .await
            .unwrap();
    }
    drop(rows);
    let app = app_with_storage(storage);
    let denied = request(&app, Method::GET, "/api/v1/backups/export", None).await;
    assert_eq!(denied.status(), StatusCode::PAYLOAD_TOO_LARGE);
    assert_eq!(body_json(denied).await["code"], "EXPORT_LIMIT_EXCEEDED");
}

#[tokio::test]
async fn backup_browser_converted_pc_rows_keep_their_source_identity() {
    let storage = Storage::open_memory().await.unwrap();
    let app = app_with_storage(storage.clone());
    let direct =
        json!({"format":"horosa-local-charts","version":1,"charts":[{"cid":45.0,"name":"甲"}]});
    let import = request(&app, Method::POST, "/api/v1/backups/import", Some(direct)).await;
    assert_eq!(body_json(import).await["imported"], 1);
    let original = storage.all_records().await.unwrap().pop().unwrap();
    let mut browser = original.clone();
    browser["id"] = json!("abcdefab-1234-4567-8abc-abcdefabcdef");
    browser["legacy"]["raw"]["cid"] = json!(45);
    let converted = json!({"sourceFormat":"horosa-local-charts","records":[browser]});
    let imported = request(
        &app,
        Method::POST,
        "/api/v1/archives/import",
        Some(converted.clone()),
    )
    .await;
    let report = body_json(imported).await;
    assert_eq!(report["imported"], 0);
    assert_eq!(report["sourceFormat"], "horosa-local-charts");
    assert_eq!(storage.all_records().await.unwrap(), [original]);
    let mut bad = converted;
    bad["sourceFormat"] = json!("horosa-local-cases");
    let denied = request(&app, Method::POST, "/api/v1/archives/import", Some(bad)).await;
    assert_eq!(denied.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn backup_case_collisions_between_batches_are_reported_without_writing() {
    for (existing_trash, incoming_trash) in
        [(false, false), (false, true), (true, false), (true, true)]
    {
        let storage = Storage::open_memory().await.unwrap();
        let original_id = "aBcdefab-1234-4567-8abc-abcdefabcdef";
        let mut original = sample_record(original_id, json!({"x":1}));
        let mut incoming = sample_record(&original_id.to_uppercase(), json!({"x":2}));
        if existing_trash {
            original["deletedAt"] = json!("2026-01-01T00:00:00Z");
        }
        if incoming_trash {
            incoming["deletedAt"] = json!("2026-01-02T00:00:00Z");
        }
        storage
            .import_archives(std::slice::from_ref(&original))
            .await
            .unwrap();
        let outcome = storage.import_archives(&[incoming]).await.unwrap();
        assert_eq!(outcome.imported, 0);
        assert_eq!(
            outcome.conflicts,
            [json!({"id":original_id.to_uppercase(),"existingId":original_id,"reason":"id"})]
        );
        assert_eq!(storage.all_records().await.unwrap(), [original]);
    }
}

#[tokio::test]
async fn backup_case_collisions_already_on_disk_block_export_without_rewriting_archives() {
    let directory = tempfile::tempdir_in(env!("CARGO_TARGET_TMPDIR")).unwrap();
    let path = directory.path().join("old.db");
    Storage::open_at(path.clone()).await.unwrap().close().await;
    let pool =
        sqlx::SqlitePool::connect_with(sqlx::sqlite::SqliteConnectOptions::new().filename(&path))
            .await
            .unwrap();
    let id = "abcdefab-1234-4567-8abc-abcdefabcdef";
    let originals = [
        sample_record(id, json!({"x":1})),
        sample_record(&id.to_uppercase(), json!({"x":2})),
    ];
    for row in &originals {
        sqlx::query("INSERT INTO archives(id,record_type,name,kind,device_id,created_at,updated_at,record_json)
                     VALUES(?,'chart','甲','qimen','test',?,?,?)")
            .bind(row["id"].as_str().unwrap()).bind(row["createdAt"].as_str().unwrap())
            .bind(row["updatedAt"].as_str().unwrap()).bind(row.to_string()).execute(&pool).await.unwrap();
    }
    pool.close().await;
    let storage = Storage::open_at(path).await.unwrap();
    let app = app_with_storage(storage.clone());
    let denied = request(&app, Method::GET, "/api/v1/backups/export", None).await;
    assert_eq!(denied.status(), StatusCode::CONFLICT);
    let issue = body_json(denied).await;
    assert_eq!(issue["code"], "BACKUP_NOT_RESTORABLE");
    assert!(issue["message"].as_str().unwrap().contains("分别导出"));
    assert_eq!(storage.all_records().await.unwrap(), originals);
    drop(app);
    storage.close().await;
}

#[tokio::test]
async fn backup_rechecks_per_record_limits_after_soft_delete() {
    let storage = Storage::open_memory().await.unwrap();
    let app = app_with_storage(storage.clone());
    let id = "abcdefab-1234-4567-8abc-abcdefabcdef";
    let mut record = sample_record(id, json!({"x":1}));
    record["legacy"] = json!({"format":"custom","raw":"","unmappedFields":[]});
    let size = 9 * 1024 * 1024 + 256 * 1024;
    record["legacy"]["raw"] = json!("x".repeat(size - record.to_string().len()));
    storage.import_archives(&[record]).await.unwrap();
    storage.soft_delete_archive(id).await.unwrap();
    let denied = request(&app, Method::GET, "/api/v1/backups/export", None).await;
    assert_eq!(denied.status(), StatusCode::CONFLICT);
    assert_eq!(body_json(denied).await["code"], "BACKUP_NOT_RESTORABLE");
    storage.restore_archive(id).await.unwrap();
    let ok = request(&app, Method::GET, "/api/v1/backups/export", None).await;
    assert_eq!(ok.status(), StatusCode::OK);
}

#[tokio::test]
async fn archive_sort_uses_instants_then_ids_and_keeps_the_original_json() {
    let storage = Storage::open_memory().await.unwrap();
    let stamps = [
        "2026-01-02T01:00:00+08:00",
        "2026-01-01T20:00:00Z",
        "2026-01-01T15:00:00.000000000-05:00",
        "2026-01-01T20:00:00.000000001Z",
        "2026-01-01",
    ];
    let records: Vec<_> = stamps
        .iter()
        .enumerate()
        .map(|(n, stamp)| {
            let mut row = sample_record(
                &format!("{n:08}-1111-4111-8111-111111111111"),
                json!({"n":n}),
            );
            row["updatedAt"] = json!(stamp);
            row
        })
        .collect();
    storage.import_archives(&records).await.unwrap();
    let app = app_with_storage(storage.clone());
    let sorted = storage.all_records().await.unwrap();
    for (offset, expected) in [3, 2, 1, 0, 4].into_iter().enumerate() {
        let list = request(
            &app,
            Method::GET,
            &format!("/api/v1/archives?limit=1&offset={offset}"),
            None,
        )
        .await;
        assert_eq!(
            body_json(list).await["items"][0]["updatedAt"],
            stamps[expected]
        );
        assert_eq!(sorted[offset], records[expected]);
    }
}

#[tokio::test]
async fn opening_an_existing_database_reindexes_old_offset_timestamps() {
    let directory = tempfile::tempdir_in(env!("CARGO_TARGET_TMPDIR")).unwrap();
    let path = directory.path().join("old.db");
    let pool = sqlx::SqlitePool::connect_with(
        sqlx::sqlite::SqliteConnectOptions::new()
            .filename(&path)
            .create_if_missing(true),
    )
    .await
    .unwrap();
    let old = sqlx::migrate!("./migrations")
        .iter()
        .filter(|m| m.version <= 3)
        .cloned()
        .collect();
    sqlx::migrate::Migrator::with_migrations(old)
        .run(&pool)
        .await
        .unwrap();
    for (n, stamp) in ["2026-01-02T01:00:00+08:00", "2026-01-01T20:00:00Z"]
        .into_iter()
        .enumerate()
    {
        let id = format!("{n:08}-1111-4111-8111-111111111111");
        let mut row = sample_record(&id, json!({"n":n}));
        row["updatedAt"] = json!(stamp);
        sqlx::query("INSERT INTO archives(id,record_type,name,kind,device_id,created_at,updated_at,record_json)
                     VALUES(?,'chart','甲','qimen','test',?,?,?)")
            .bind(id).bind(stamp).bind(stamp).bind(row.to_string()).execute(&pool).await.unwrap();
    }
    pool.close().await;
    let storage = Storage::open_at(path).await.unwrap();
    storage.migrate().await.unwrap();
    let rows = storage.all_records().await.unwrap();
    assert_eq!(rows[0]["updatedAt"], "2026-01-01T20:00:00Z");
    assert_eq!(rows[1]["updatedAt"], "2026-01-02T01:00:00+08:00");
    storage.close().await;
}

#[tokio::test]
async fn sqlite_file_survives_reopen() {
    let directory = tempfile::Builder::new()
        .prefix("xuanyu-storage-")
        .tempdir_in(env!("CARGO_TARGET_TMPDIR"))
        .expect("create the storage test directory");
    let path = directory.path().join("archives.db");
    let storage = Storage::open_at(path.clone()).await.expect("file db");
    let app = app_with_storage(storage.clone());
    let response = request(&app, Method::POST, "/api/v1/archives", Some(sample_save())).await;
    drop(app);
    storage.close().await;
    assert_eq!(response.status(), StatusCode::OK);
    let id = body_json(response).await["id"]
        .as_str()
        .unwrap()
        .to_string();
    let reopened = Storage::open_at(path).await.expect("reopen db");
    let app = app_with_storage(reopened.clone());
    let response = request(&app, Method::GET, &format!("/api/v1/archives/{id}"), None).await;
    drop(app);
    reopened.close().await;
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(body_json(response).await["name"], "新建档案");
    directory.close().expect("remove the storage test directory");
}
