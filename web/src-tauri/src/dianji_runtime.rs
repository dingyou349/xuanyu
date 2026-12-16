//! Bounded native DianJi queries, figures, and installation of the SQLite bundle.

use crate::asset_bundle::{verify_bundle, AssetSpec};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use std::{
    path::{Path, PathBuf},
    sync::{Arc, OnceLock},
};
use tokio::sync::Semaphore;
use xuanyu_core::dianji::figures;

#[cfg(target_os = "android")]
use crate::asset_bundle::hex_digest;
#[cfg(target_os = "android")]
use sha2::{Digest, Sha256};
#[cfg(target_os = "android")]
use std::{
    fs::{self, OpenOptions},
    io::Write,
    sync::atomic::{AtomicU64, Ordering},
    time::{SystemTime, UNIX_EPOCH},
};

const ASSET_SPECS: [AssetSpec; 1] = [AssetSpec {
    name: "dianji.sqlite",
    len: 21_745_664,
    sha256: "c4aabf16c9f7106b67b1e9c7e9cf7d94c8adcf8d8795263e34cd3bda58609a9a",
}];

#[cfg(target_os = "android")]
static ANDROID_DIANJI_DB: &[u8] =
    include_bytes!("../../../rust/xuanyu-core/resources/dianji/dianji.sqlite");

static DATA_ROOT: OnceLock<PathBuf> = OnceLock::new();

pub fn set_data_root(root: PathBuf) {
    let _ = DATA_ROOT.set(root);
}

fn data_root() -> Result<&'static Path, String> {
    DATA_ROOT
        .get()
        .map(PathBuf::as_path)
        .ok_or_else(|| "dianji.data.missing".to_owned())
}

fn encode_image(data: Vec<u8>, mime: &str) -> Value {
    json!({"mime": mime, "data": STANDARD.encode(data)})
}

fn figure_action(root: &Path, action: &str, payload: &Value) -> Result<Value, String> {
    let field = |name| payload.get(name).and_then(Value::as_str).unwrap_or_default();
    let book = field("book");
    let img = field("img");
    match action {
        "figures_status" => figures::status(root),
        "figures_remove" => figures::remove(root),
        "figure" => {
            let (data, mime) = figures::get(root, book, img)?;
            Ok(encode_image(data, mime))
        }
        "figure_put" => {
            let encoded = field("data");
            if encoded.len() > figures::MAX_BYTES.div_ceil(3) * 4 {
                return Err(figures::BAD.to_owned());
            }
            let bytes = STANDARD.decode(encoded).map_err(|_| figures::BAD.to_owned())?;
            figures::put(root, book, img, &bytes)
        }
        _ => unreachable!(),
    }
}

pub async fn query(action: String, payload: Value) -> Result<Value, String> {
    static QUERIES: OnceLock<Arc<Semaphore>> = OnceLock::new();
    let pool = QUERIES.get_or_init(|| Arc::new(Semaphore::new(4))).clone();
    let permit = pool
        .try_acquire_owned()
        .map_err(|_| "典籍查询繁忙，请稍后重试".to_owned())?;
    if action == "scan" {
        let _permit = permit;
        let file = payload.get("file").and_then(Value::as_str).unwrap_or_default();
        let page = payload.get("page").and_then(Value::as_i64).unwrap_or(0);
        let width = payload.get("w").and_then(Value::as_i64).unwrap_or(1280);
        let (data, mime) =
            xuanyu_service::dianji_scan_image(data_root()?, file.to_owned(), page, width).await?;
        return Ok(encode_image(data, mime));
    }
    tauri::async_runtime::spawn_blocking(move || {
        let _permit = permit;
        if matches!(
            action.as_str(),
            "figures_status" | "figures_remove" | "figure" | "figure_put"
        ) {
            return figure_action(&data_root()?.join("dianji_figures"), &action, &payload);
        }
        xuanyu_core::dianji::handle_dianji_rpc(&action, &payload)
    })
    .await
    .map_err(|error| format!("典籍查询未能完成：{error}"))?
}

pub fn prepare_resources(resource_dir: &Path, private_dir: &Path) -> Result<PathBuf, String> {
    #[cfg(target_os = "android")]
    {
        let _ = resource_dir;
        install_android_asset(private_dir)
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = private_dir;
        let directory = resource_dir.join("dianji");
        verify_bundle(&directory, &ASSET_SPECS, "典籍资源")?;
        Ok(directory)
    }
}

#[cfg(target_os = "android")]
fn install_android_asset(private_dir: &Path) -> Result<PathBuf, String> {
    let spec = ASSET_SPECS[0];
    let cache = private_dir.join("ownedassetcache");
    fs::create_dir_all(&cache)
        .map_err(|error| format!("无法创建典籍资源缓存 {}：{error}", cache.display()))?;
    let target = cache.join(format!("dianji-{}", &spec.sha256[..16]));
    if target.is_dir() && verify_bundle(&target, &ASSET_SPECS, "典籍资源").is_ok() {
        return Ok(target);
    }
    static SERIAL: AtomicU64 = AtomicU64::new(0);
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let stage = cache.join(format!(
        "dianji-stage-{}-{stamp:x}-{}",
        std::process::id(),
        SERIAL.fetch_add(1, Ordering::Relaxed)
    ));
    fs::create_dir(&stage)
        .map_err(|error| format!("无法创建典籍暂存目录 {}：{error}", stage.display()))?;
    let file_path = stage.join(spec.name);
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&file_path)
        .map_err(|error| format!("无法写入典籍资源 {}：{error}", file_path.display()))?;
    file.write_all(ANDROID_DIANJI_DB)
        .and_then(|_| file.sync_all())
        .map_err(|error| format!("无法落盘典籍资源 {}：{error}", file_path.display()))?;
    verify_bundle(&stage, &ASSET_SPECS, "典籍资源")?;
    if fs::rename(&stage, &target).is_err() && verify_bundle(&target, &ASSET_SPECS, "典籍资源").is_ok() {
        let _ = fs::remove_dir_all(&stage);
        return Ok(target);
    }
    Ok(target)
}
