use axum::body::Body;
use axum::http::{header, Method, Request, StatusCode};
use horosa_service::app_with_storage;
use horosa_service::storage::Storage;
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
    let no_storage = horosa_service::app();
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
        "format": "horosa-archive",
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
    assert_eq!(result["sourceFormat"], "horosa-archive");

    let response = request(&app, Method::POST, "/api/v1/backups/import", Some(backup)).await;
    let result = body_json(response).await;
    assert_eq!(result["imported"], 0);
    assert_eq!(result["skipped"], 2);

    let response = request(&app, Method::GET, "/api/v1/backups/export", None).await;
    let exported = body_json(response).await;
    assert_eq!(exported["format"], "horosa-archive");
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
async fn sqlite_file_survives_reopen() {
    let dir = std::env::current_dir().unwrap().join("target").join("tmp");
    let _ = std::fs::create_dir_all(&dir);
    let path = dir.join(format!("horosa-storage-{}.db", uuid::Uuid::new_v4()));
    let storage = Storage::open_at(path.clone()).await.expect("file db");
    let app = app_with_storage(storage);
    let response = request(&app, Method::POST, "/api/v1/archives", Some(sample_save())).await;
    assert_eq!(response.status(), StatusCode::OK);
    let id = body_json(response).await["id"]
        .as_str()
        .unwrap()
        .to_string();
    drop(app);

    let reopened = Storage::open_at(path.clone()).await.expect("reopen db");
    let app = app_with_storage(reopened);
    let response = request(&app, Method::GET, &format!("/api/v1/archives/{id}"), None).await;
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(body_json(response).await["name"], "新建档案");
    drop(app);
    let _ = std::fs::remove_file(&path);
    let _ = std::fs::remove_file(path.with_extension("db-wal"));
    let _ = std::fs::remove_file(path.with_extension("db-shm"));
}
