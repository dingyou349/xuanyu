//! Figure storage for figures registered in the bundled DianJi reading layer.
use super::queries::figure_registry;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    fmt::Write as _,
    fs,
    io::Write as _,
    path::{Path, PathBuf},
    sync::Mutex,
};

pub const MAX_BYTES: usize = 8 * 1024 * 1024;
pub const BAD: &str = "dianji.figure.bad";
const UNKNOWN: &str = "dianji.figure.unknown";
const NOT_INSTALLED: &str = "dianji.figure.not_installed";
static STORE_LOCK: Mutex<()> = Mutex::new(());

fn mime(extension: &str) -> Option<&'static str> {
    match extension {
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "gif" => Some("image/gif"),
        "webp" => Some("image/webp"),
        _ => None,
    }
}

fn figure_name<'a>(book: &str, img: &'a str) -> Option<(&'a str, &'static str)> {
    let (stem, extension) = img.split_once('.')?;
    let valid_start = book
        .as_bytes()
        .first()
        .is_some_and(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit());
    if !valid_start
        || book.len() > 81
        || !book
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-')
        || !(8..=64).contains(&stem.len())
        || !stem
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    {
        return None;
    }
    Some((stem, mime(extension)?))
}

fn figure_path<'a>(
    root: &Path,
    book: &str,
    img: &'a str,
) -> Result<(PathBuf, &'a str, &'static str), String> {
    let book = book.trim();
    let img = img.trim();
    let (stem, mime) = figure_name(book, img).ok_or(UNKNOWN)?;
    if !figure_registry()?
        .get(book)
        .is_some_and(|images| images.contains(img))
    {
        return Err(UNKNOWN.to_owned());
    }
    Ok((root.join(book).join(img), stem, mime))
}

pub fn status(root: &Path) -> Result<Value, String> {
    let registry = figure_registry()?;
    let total: usize = registry.values().map(|imgs| imgs.len()).sum();
    let mut installed = 0;
    let mut bytes = 0;
    for (book, imgs) in registry.iter() {
        for img in imgs {
            if figure_name(book, img).is_some() {
                if let Ok(stat) = fs::metadata(root.join(book).join(img)) {
                    installed += 1;
                    bytes += stat.len();
                }
            }
        }
    }
    Ok(
        json!({"installed": installed, "total": total, "bytes": bytes, "complete": total > 0 && installed == total}),
    )
}

pub fn put(root: &Path, book: &str, img: &str, bytes: &[u8]) -> Result<Value, String> {
    let (path, stem, _) = figure_path(root, book, img)?;
    if bytes.is_empty() || bytes.len() > MAX_BYTES || !has_fingerprint(bytes, stem) {
        return Err(BAD.to_owned());
    }
    let _guard = STORE_LOCK.lock().map_err(|_| BAD.to_owned())?;
    if fs::read(&path).is_ok_and(|installed| has_fingerprint(&installed, stem)) {
        return Ok(json!({"written": false}));
    }
    let dir = root.join(book.trim());
    fs::create_dir_all(&dir).map_err(|_| BAD.to_owned())?;
    let mut nonce = [0; 8];
    getrandom::fill(&mut nonce).map_err(|_| BAD.to_owned())?;
    let part = dir.join(format!(
        ".{}.{:016x}.part",
        img.trim(),
        u64::from_le_bytes(nonce)
    ));
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&part)
        .map_err(|_| BAD.to_owned())?;
    let written = file.write_all(bytes);
    drop(file);
    if written.and_then(|()| fs::rename(&part, &path)).is_err() {
        let _ = fs::remove_file(&part);
        return Err(BAD.to_owned());
    }
    Ok(json!({"written": true}))
}

fn has_fingerprint(bytes: &[u8], stem: &str) -> bool {
    let mut digest = String::with_capacity(64);
    for byte in Sha256::digest(bytes) {
        let _ = write!(digest, "{byte:02x}");
    }
    digest.starts_with(stem)
}

pub fn remove(root: &Path) -> Result<Value, String> {
    let registry = figure_registry()?;
    let _guard = STORE_LOCK.lock().map_err(|_| BAD.to_owned())?;
    let mut removed = 0;
    for (book, imgs) in registry.iter() {
        let dir = root.join(book);
        for img in imgs {
            if figure_name(book, img).is_none() {
                continue;
            }
            removed += usize::from(fs::remove_file(dir.join(img)).is_ok());
            let _ = fs::remove_file(dir.join(format!("{img}.part")));
        }
        if imgs.iter().any(|img| figure_name(book, img).is_some()) {
            let _ = fs::remove_dir(&dir);
        }
    }
    Ok(json!({"removed": removed}))
}

pub fn get(root: &Path, book: &str, img: &str) -> Result<(Vec<u8>, &'static str), String> {
    let (path, _, mime) = figure_path(root, book, img)?;
    let data = fs::read(path).map_err(|_| NOT_INSTALLED.to_owned())?;
    Ok((data, mime))
}
