use std::path::PathBuf;

use xuanyu_service::{
    portless::{LocalResponse, PortlessLocalApi},
    storage::Storage,
};
use serde_json::Value;
use tokio::sync::OnceCell;

pub struct NativeStorage {
    path: PathBuf,
    inner: OnceCell<(PortlessLocalApi, Storage)>,
}

impl NativeStorage {
    pub fn new(path: PathBuf) -> Self {
        Self { path, inner: OnceCell::new() }
    }

    pub(crate) fn data_dir(&self) -> PathBuf {
        self.path
            .parent()
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("."))
    }

    async fn open_inner(&self) -> Result<&(PortlessLocalApi, Storage), String> {
        self.inner.get_or_try_init(|| async {
            let storage = Storage::open_at(self.path.clone()).await
                .map_err(|error| format!("无法打开本机数据库：{error}"))?;
            if !storage.integrity_ok().await {
                return Err("本机数据库完整性检查失败".to_string());
            }
            let api = PortlessLocalApi::new(storage.clone());
            Ok((api, storage))
        }).await
    }

    async fn api(&self) -> Result<&PortlessLocalApi, String> {
        Ok(&self.open_inner().await?.0)
    }

    pub(crate) async fn storage(&self) -> Result<Storage, String> {
        Ok(self.open_inner().await?.1.clone())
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
        let (status, data) = xuanyu_service::predict_pd(&body);
        LocalResponse { status, data }
    }).await.map_err(|error| format!("本机主限计算失败：{error}"))
}
