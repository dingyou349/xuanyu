//! Bounded native XuanShi queries and installation of their read-only bundle.
//!
//! Android's `resource_dir` is an asset URI, not a SQLite filesystem path.
//! Only Android embeds the source bundle; desktop uses packaged resource files.

use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File},
    io::Read,
    path::{Path, PathBuf},
    sync::{Arc, OnceLock},
};
use tokio::sync::Semaphore;

#[cfg(any(target_os = "android", test))]
use std::{
    fs::OpenOptions,
    io::Write,
    path::Component,
    sync::atomic::{AtomicU64, Ordering},
    time::{SystemTime, UNIX_EPOCH},
};

#[derive(Clone, Copy)]
struct AssetSpec {
    name: &'static str,
    len: u64,
    sha256: &'static str,
}

// Exact bytes of the checked-in source bundle, including the source manifest.
// Update these together when intentionally changing the reference resources.
const ASSET_SPECS: [AssetSpec; 4] = [
    AssetSpec {
        name: "public_data.sqlite",
        len: 36_012_032,
        sha256: "decc8d5a84cbc65481146092f68ccc72b06cf8cb0578382e59598548cf30d36d",
    },
    AssetSpec {
        name: "editorial.sqlite",
        len: 66_801_664,
        sha256: "19fa6d960efdf7ebec19350f6740446bd05d8637c2d8d2ef7453ab68a0fdcf94",
    },
    AssetSpec {
        name: "china.geo.json",
        len: 433_387,
        sha256: "9122ee2ea018c6f9195692d25e3c9cb2d5615a944dfa5bb112ec486164f9b491",
    },
    AssetSpec {
        name: "source-manifest.json",
        len: 983,
        sha256: "015913295ca0780ae4f715d6ef3a92fec6d41b1d26becfcc16553e9b44c30fd7",
    },
];

#[cfg(any(target_os = "android", test))]
#[derive(Clone, Copy)]
struct EmbeddedAsset {
    spec: AssetSpec,
    bytes: &'static [u8],
}

#[cfg(target_os = "android")]
static ANDROID_ASSETS: [EmbeddedAsset; 4] = [
    EmbeddedAsset {
        spec: ASSET_SPECS[0],
        bytes: include_bytes!("../../../rust/horosa-core/resources/xuanshi/public_data.sqlite"),
    },
    EmbeddedAsset {
        spec: ASSET_SPECS[1],
        bytes: include_bytes!("../../../rust/horosa-core/resources/xuanshi/editorial.sqlite"),
    },
    EmbeddedAsset {
        spec: ASSET_SPECS[2],
        bytes: include_bytes!("../../../rust/horosa-core/resources/xuanshi/china.geo.json"),
    },
    EmbeddedAsset {
        spec: ASSET_SPECS[3],
        bytes: include_bytes!("../../../rust/horosa-core/resources/xuanshi/source-manifest.json"),
    },
];

/// Dispatch a real core action away from the IPC executor.
/// Saturation is rejected immediately, so waiting requests cannot grow without
/// bound. The blocking worker owns its slot even if its caller is cancelled.
pub async fn query(action: String, payload: Value) -> Result<Value, String> {
    static QUERIES: OnceLock<Arc<Semaphore>> = OnceLock::new();
    let pool = QUERIES.get_or_init(|| Arc::new(Semaphore::new(4))).clone();
    run_bounded(pool, move || {
        horosa_core::xuanshi::handle_xuanshi_rpc(&action, &payload)
    })
    .await
}

async fn run_bounded<T, F>(pool: Arc<Semaphore>, work: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, String> + Send + 'static,
{
    let permit = pool
        .try_acquire_owned()
        .map_err(|_| "玄学史查询繁忙，请稍后重试".to_owned())?;
    tauri::async_runtime::spawn_blocking(move || {
        let _permit = permit;
        work()
    })
    .await
    .map_err(|error| format!("玄学史查询未能完成：{error}"))?
}

/// Return a verified real filesystem directory for the core's read-only DBs.
/// The caller is responsible for honoring an explicit data-dir override and
/// configuring the core. This function never mutates process environment.
pub fn prepare_resources(resource_dir: &Path, private_dir: &Path) -> Result<PathBuf, String> {
    #[cfg(target_os = "android")]
    {
        let _ = resource_dir;
        install_assets(private_dir, &ANDROID_ASSETS)
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = private_dir;
        let directory = resource_dir.join("xuanshi");
        verify_bundle(&directory, &ASSET_SPECS)?;
        Ok(directory)
    }
}

fn hex_digest(bytes: impl IntoIterator<Item = u8>) -> String {
    let mut output = String::with_capacity(64);
    for byte in bytes {
        output.push_str(&format!("{byte:02x}"));
    }
    output
}

fn require_directory(path: &Path) -> Result<(), String> {
    let metadata = fs::symlink_metadata(path)
        .map_err(|error| format!("无法检查玄学史资源目录 {}：{error}", path.display()))?;
    if metadata.file_type().is_symlink() || !metadata.is_dir() {
        return Err(format!("玄学史资源目录不是普通目录：{}", path.display()));
    }
    Ok(())
}

fn verify_bundle(directory: &Path, specs: &[AssetSpec]) -> Result<(), String> {
    require_directory(directory)?;
    for spec in specs {
        let path = directory.join(spec.name);
        let metadata = fs::symlink_metadata(&path)
            .map_err(|error| format!("无法检查玄学史资源 {}：{error}", path.display()))?;
        if metadata.file_type().is_symlink() || !metadata.is_file() || metadata.len() != spec.len {
            return Err(format!("玄学史资源类型或大小无效：{}", path.display()));
        }
        let mut file = File::open(&path)
            .map_err(|error| format!("无法读取玄学史资源 {}：{error}", path.display()))?;
        let mut hasher = Sha256::new();
        let mut buffer = [0u8; 128 * 1024];
        loop {
            let count = file
                .read(&mut buffer)
                .map_err(|error| format!("无法读取玄学史资源 {}：{error}", path.display()))?;
            if count == 0 {
                break;
            }
            hasher.update(&buffer[..count]);
        }
        if hex_digest(hasher.finalize()) != spec.sha256 {
            return Err(format!("玄学史资源摘要不匹配：{}", path.display()));
        }
    }
    Ok(())
}

#[cfg(any(target_os = "android", test))]
fn install_assets(private_dir: &Path, assets: &[EmbeddedAsset]) -> Result<PathBuf, String> {
    // Verify the embedded data before creating any directory or file. Asset
    // names are restricted to one component even though they are built in.
    if assets.is_empty() {
        return Err("玄学史资源包为空".to_owned());
    }
    let mut version = Sha256::new();
    let mut names = std::collections::HashSet::new();
    for asset in assets {
        let mut components = Path::new(asset.spec.name).components();
        if !matches!(components.next(), Some(Component::Normal(_)))
            || components.next().is_some()
            || !names.insert(asset.spec.name)
        {
            return Err("玄学史资源名称无效".to_owned());
        }
        if asset.bytes.len() as u64 != asset.spec.len
            || hex_digest(Sha256::digest(asset.bytes)) != asset.spec.sha256
        {
            return Err(format!("内置玄学史资源校验失败：{}", asset.spec.name));
        }
        version.update(asset.spec.name.as_bytes());
        version.update([0]);
        version.update(asset.spec.len.to_le_bytes());
        version.update(asset.spec.sha256.as_bytes());
    }
    let bundle_name = format!("xuanshi-{}", hex_digest(version.finalize()));

    match fs::symlink_metadata(private_dir) {
        Ok(_) => require_directory(private_dir)?,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            fs::create_dir_all(private_dir).map_err(|error| {
                format!("无法创建应用私有目录 {}：{error}", private_dir.display())
            })?;
            require_directory(private_dir)?;
        }
        Err(error) => {
            return Err(format!(
                "无法检查应用私有目录 {}：{error}",
                private_dir.display()
            ))
        }
    }
    let cache = private_dir.join("ownedassetcache");
    match fs::create_dir(&cache) {
        Ok(()) => {}
        Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {}
        Err(error) => {
            return Err(format!(
                "无法创建玄学史资源缓存 {}：{error}",
                cache.display()
            ))
        }
    }
    require_directory(&cache)?;

    let specs: Vec<AssetSpec> = assets.iter().map(|asset| asset.spec).collect();
    if let Some(ready) = find_ready_bundle(&cache, &bundle_name, &specs)? {
        return Ok(ready);
    }
    let directory = create_candidate(&cache, &bundle_name)?;
    write_candidate(&directory, assets)?;
    // Another process may have finished while this candidate was written.
    // Reuse its verified result instead of publishing another copy. Our own
    // unpublished candidate is left untouched, like other interrupted writes.
    if let Some(ready) = find_ready_bundle(&cache, &bundle_name, &specs)? {
        return Ok(ready);
    }
    publish_candidate(&directory)?;
    Ok(directory)
}

#[cfg(any(target_os = "android", test))]
fn find_ready_bundle(
    cache: &Path,
    bundle_name: &str,
    specs: &[AssetSpec],
) -> Result<Option<PathBuf>, String> {
    // Reuse a complete bundle from the earlier fixed-directory format. Never
    // modify an invalid or unknown object occupying that name.
    let legacy = cache.join(bundle_name);
    if fs::symlink_metadata(&legacy).is_ok() && verify_bundle(&legacy, specs).is_ok() {
        return Ok(Some(legacy));
    }

    let prefix = format!("{bundle_name}-candidate-");
    let entries = fs::read_dir(cache)
        .map_err(|error| format!("无法检查玄学史资源缓存 {}：{error}", cache.display()))?;
    for entry in entries {
        let entry = entry
            .map_err(|error| format!("无法检查玄学史资源缓存 {}：{error}", cache.display()))?;
        if !entry.file_name().to_string_lossy().starts_with(&prefix) {
            continue;
        }
        let candidate = entry.path();
        if require_directory(&candidate).is_err() {
            continue;
        }
        // The exclusive marker creation happens only after every file has
        // been written, synced and verified. Incomplete candidates are ignored.
        let marker = candidate.join(".complete");
        match fs::symlink_metadata(&marker) {
            Ok(metadata) if metadata.file_type().is_file() && metadata.len() == 0 => {}
            _ => continue,
        }
        if verify_bundle(&candidate, specs).is_ok() {
            return Ok(Some(candidate));
        }
    }
    Ok(None)
}

#[cfg(any(target_os = "android", test))]
fn create_candidate(cache: &Path, bundle_name: &str) -> Result<PathBuf, String> {
    static NEXT_CANDIDATE: AtomicU64 = AtomicU64::new(0);
    for _ in 0..128 {
        let time = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        let serial = NEXT_CANDIDATE.fetch_add(1, Ordering::Relaxed);
        let directory = cache.join(format!(
            "{bundle_name}-candidate-{}-{time:x}-{serial:x}",
            std::process::id()
        ));
        match fs::create_dir(&directory) {
            Ok(()) => return Ok(directory),
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(error) => {
                return Err(format!(
                    "无法创建玄学史资源暂存目录 {}：{error}",
                    directory.display()
                ))
            }
        }
    }
    Err("无法分配唯一的玄学史资源暂存目录".to_owned())
}

#[cfg(any(target_os = "android", test))]
fn write_candidate(directory: &Path, assets: &[EmbeddedAsset]) -> Result<(), String> {
    for asset in assets {
        let path = directory.join(asset.spec.name);
        let mut file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
            .map_err(|error| format!("无法创建玄学史资源 {}：{error}", path.display()))?;
        file.write_all(asset.bytes)
            .and_then(|_| file.sync_all())
            .map_err(|error| format!("无法保存玄学史资源 {}：{error}", path.display()))?;
    }
    let specs: Vec<AssetSpec> = assets.iter().map(|asset| asset.spec).collect();
    verify_bundle(directory, &specs)
}

#[cfg(any(target_os = "android", test))]
fn publish_candidate(directory: &Path) -> Result<(), String> {
    let marker = directory.join(".complete");
    let file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&marker)
        .map_err(|error| format!("无法发布玄学史资源 {}：{error}", directory.display()))?;
    file.sync_all()
        .map_err(|error| format!("无法保存玄学史资源完成标记 {}：{error}", marker.display()))
}

#[cfg(test)]
#[path = "xuanshi_runtime_tests.rs"]
mod tests;
