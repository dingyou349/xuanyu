use crate::{portless::PortlessLocalApi, storage::Storage};
use serde_json::json;

fn sample_save() -> serde_json::Value {
    json!({
        "recordType": "chart", "name": "进程内档案", "kind": "qimen",
        "notes": "测试", "settings": {}, "tags": ["工作"], "group": "", "memos": {},
        "chart": {
            "kind": "qimen", "name": "进程内档案",
            "params": {"date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
                "latitude": 30.0, "longitude": 120.0, "gender": "male"},
            "coreVersion": "rust-engine", "result": {"pan": "结果"},
            "calculatedAt": "2026-10-21T04:00:00.000Z"
        }
    })
}

#[tokio::test]
async fn archive_and_profile_routes_share_the_real_sqlite_store_without_a_listener() {
    let api = PortlessLocalApi::new(Storage::open_memory().await.unwrap());
    let health = api.request("GET", "/health", None).await.unwrap();
    assert_eq!(health.status, 200);
    assert_eq!(health.data["storage"]["ready"], true);
    assert!(health.data["storage"]["id"].is_string());

    let saved = api.request("POST", "/archives", Some(sample_save())).await.unwrap();
    assert_eq!(saved.status, 200);
    let id = saved.data["id"].as_str().unwrap();
    let found = api.request("GET", "/archives?search=%E8%BF%9B%E7%A8%8B", None).await.unwrap();
    assert_eq!(found.data["total"], 1);
    let updated = api.request("PATCH", &format!("/archives/{id}"), Some(json!({"name":"改名"}))).await.unwrap();
    assert_eq!(updated.data["name"], "改名");
    assert_eq!(api.request("GET", &format!("/archives/{id}/versions"), None).await.unwrap().data.as_array().unwrap().len(), 1);
    let deleted = api.request("DELETE", &format!("/archives/{id}"), None).await.unwrap();
    assert_eq!(deleted.status, 204);
    assert_eq!(deleted.data, serde_json::Value::Null);
    assert_eq!(api.request("GET", "/archives/trash", None).await.unwrap().data["total"], 1);

    let profiles = json!([{"id":"p1","name":"本人","gender":"male","category":"自己",
        "date":"1990-01-01","time":"12:00:00","zone":"+08:00","longitude":120.0,
        "latitude":30.0,"cityName":"杭州","isDst":false,"notes":"",
        "createdAt":1700000000000i64,"updatedAt":1700000000000i64}]);
    let first = api.request("POST", "/profiles/compare-and-swap", Some(json!({"expected":[],"profiles":profiles}))).await.unwrap();
    assert_eq!(first.status, 200);
    assert_eq!(first.data[0]["pinned"], false);
    assert_eq!(first.data[0]["lastUsedAt"], serde_json::Value::Null);
    let pinned_profiles = json!([{"id":"p1","name":"本人","gender":"male","category":"自己",
        "date":"1990-01-01","time":"12:00:00","zone":"+08:00","longitude":120.0,
        "latitude":30.0,"cityName":"杭州","isDst":false,"notes":"","pinned":true,"lastUsedAt":1700000009999i64,
        "createdAt":1700000000000i64,"updatedAt":1700000000500i64}]);
    let second = api.request("POST", "/profiles/compare-and-swap", Some(json!({"expected":profiles,"profiles":pinned_profiles}))).await.unwrap();
    assert_eq!(second.status, 200);
    assert_eq!(second.data[0]["pinned"], true);
    assert_eq!(second.data[0]["lastUsedAt"], 1700000009999i64);
    let stale = api.request("POST", "/profiles/compare-and-swap", Some(json!({"expected":[],"profiles":profiles}))).await.unwrap();
    assert_eq!(stale.status, 409);
    assert!(stale.data["code"].is_string());
    let listed = api.request("GET", "/profiles", None).await.unwrap();
    assert_eq!(listed.data[0]["name"], "本人");
    assert_eq!(listed.data[0]["pinned"], true);
    assert_eq!(listed.data[0]["lastUsedAt"], 1700000009999i64);
}

#[tokio::test]
async fn only_local_storage_paths_and_supported_methods_can_cross_the_bridge() {
    let api = PortlessLocalApi::new(Storage::open_memory().await.unwrap());
    for path in ["http://127.0.0.1:8090/archives", "//remote/archives", "/archives/../health", "/auth/login", "/charts/calculate"] {
        assert!(api.request("GET", path, None).await.is_err(), "{path}");
    }
    assert!(api.request("CONNECT", "/archives", None).await.is_err());
    let missing = api.request("GET", "/archives/11111111-1111-4111-8111-111111111111", None).await.unwrap();
    assert_eq!(missing.status, 404);
    assert_eq!(missing.data["code"], "NOT_FOUND");
}
