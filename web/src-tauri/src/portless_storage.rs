use std::path::PathBuf;

use horosa_service::{
    portless::{LocalResponse, PortlessLocalApi},
    storage::Storage,
};
use serde_json::Value;
use tokio::sync::OnceCell;

pub struct NativeStorage {
    path: PathBuf,
    api: OnceCell<PortlessLocalApi>,
}

impl NativeStorage {
    pub fn new(path: PathBuf) -> Self {
        Self { path, api: OnceCell::new() }
    }

    async fn api(&self) -> Result<&PortlessLocalApi, String> {
        self.api.get_or_try_init(|| async {
            let storage = Storage::open_at(self.path.clone()).await
                .map_err(|error| format!("无法打开本机数据库：{error}"))?;
            if !storage.integrity_ok().await {
                return Err("本机数据库完整性检查失败".to_string());
            }
            Ok(PortlessLocalApi::new(storage))
        }).await
    }
}

#[tauri::command]
pub async fn local_storage_request(
    state: tauri::State<'_, NativeStorage>,
    method: String,
    path: String,
    body: Option<Value>,
) -> Result<LocalResponse, String> {
    state.api().await?.request(&method, &path, body).await
}

#[tauri::command]
pub async fn predict_pd_native(body: Value) -> Result<LocalResponse, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (status, data) = horosa_service::predict_pd(&body);
        LocalResponse { status, data }
    }).await.map_err(|error| format!("本机主限计算失败：{error}"))
}
