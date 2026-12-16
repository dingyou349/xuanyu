//! Shared filesystem & SHA-256 verification helpers for local read-only asset bundles.

use sha2::{Digest, Sha256};
use std::{
    fs::{self, File},
    io::Read,
    path::Path,
};

#[derive(Clone, Copy)]
pub(crate) struct AssetSpec {
    pub name: &'static str,
    pub len: u64,
    pub sha256: &'static str,
}

pub(crate) fn hex_digest(bytes: impl IntoIterator<Item = u8>) -> String {
    let mut output = String::with_capacity(64);
    for byte in bytes {
        output.push_str(&format!("{byte:02x}"));
    }
    output
}

pub(crate) fn require_directory(path: &Path, label: &str) -> Result<(), String> {
    let metadata = fs::symlink_metadata(path)
        .map_err(|error| format!("无法检查{label}目录 {}：{error}", path.display()))?;
    if metadata.file_type().is_symlink() || !metadata.is_dir() {
        return Err(format!("{label}目录不是普通目录：{}", path.display()));
    }
    Ok(())
}

pub(crate) fn verify_bundle(directory: &Path, specs: &[AssetSpec], label: &str) -> Result<(), String> {
    require_directory(directory, label)?;
    for spec in specs {
        let path = directory.join(spec.name);
        let metadata = fs::symlink_metadata(&path)
            .map_err(|error| format!("无法检查{label} {}：{error}", path.display()))?;
        if metadata.file_type().is_symlink() || !metadata.is_file() || metadata.len() != spec.len {
            return Err(format!("{label}类型或大小无效：{}", path.display()));
        }
        let mut file = File::open(&path)
            .map_err(|error| format!("无法读取{label} {}：{error}", path.display()))?;
        let mut hasher = Sha256::new();
        let mut buffer = [0u8; 128 * 1024];
        loop {
            let count = file
                .read(&mut buffer)
                .map_err(|error| format!("无法读取{label} {}：{error}", path.display()))?;
            if count == 0 {
                break;
            }
            hasher.update(&buffer[..count]);
        }
        if hex_digest(hasher.finalize()) != spec.sha256 {
            return Err(format!("{label}摘要不匹配：{}", path.display()));
        }
    }
    Ok(())
}
