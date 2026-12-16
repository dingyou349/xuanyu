//! Read-only immutable SQLite access to the bundled DianJi classical library.

use std::path::{Path, PathBuf};

use rusqlite::{Connection, OpenFlags};

pub(crate) fn data_dir() -> Result<PathBuf, String> {
    // Explicit override is authoritative, including empty string (fail-closed).
    match std::env::var_os("XUANYU_DIANJI_DATA_DIR") {
        Some(dir) if dir.is_empty() => {
            Err("典籍数据目录 XUANYU_DIANJI_DATA_DIR 为空".to_owned())
        }
        Some(dir) => Ok(PathBuf::from(dir)),
        None => Ok(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources/dianji")),
    }
}

pub(crate) fn database_path() -> Result<PathBuf, String> {
    let dir = data_dir()?;
    // Allow pointing XUANYU_DIANJI_DATA_DIR either to a directory or directly to dianji.sqlite.
    if dir
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("sqlite"))
    {
        Ok(dir)
    } else {
        Ok(dir.join("dianji.sqlite"))
    }
}

fn file_uri(path: &Path) -> Result<String, String> {
    let absolute = if path.is_absolute() {
        path.to_path_buf()
    } else {
        std::env::current_dir()
            .map_err(|e| format!("典籍数据目录不可用: {e}"))?
            .join(path)
    };
    let raw = absolute
        .to_str()
        .ok_or_else(|| format!("典籍数据库路径不是有效的 Unicode: {}", absolute.display()))?
        .replace('\\', "/");
    let mut encoded = String::new();
    for byte in raw.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~' | b'/' | b':') {
            encoded.push(char::from(byte));
        } else {
            encoded.push_str(&format!("%{byte:02X}"));
        }
    }
    if encoded.starts_with("//") {
        Ok(format!("file:////{}?mode=ro&immutable=1", &encoded[2..]))
    } else {
        Ok(format!("file:{encoded}?mode=ro&immutable=1"))
    }
}

fn reject_uncheckpointed_wal(path: &Path) -> Result<(), String> {
    let canonical = std::fs::canonicalize(path)
        .map_err(|e| format!("无法解析典籍数据库路径 {}: {e}", path.display()))?;
    for database in [path, canonical.as_path()] {
        let mut name = database.as_os_str().to_os_string();
        name.push("-wal");
        let wal = PathBuf::from(name);
        match std::fs::metadata(&wal) {
            Ok(metadata) if metadata.is_file() && metadata.len() == 0 => {}
            Ok(_) => {
                return Err(format!(
                    "典籍数据库存在非空或无效的 WAL，无法读取完整的只读快照: {}",
                    wal.display()
                ));
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => {
                return Err(format!("无法检查典籍数据库 WAL {}: {error}", wal.display()));
            }
        }
    }
    Ok(())
}

pub(crate) fn open_readonly() -> Result<(Connection, PathBuf), String> {
    let path = database_path()?;
    if !path.is_file() {
        return Err("dianji.data.missing".to_owned());
    }
    reject_uncheckpointed_wal(&path)?;
    let uri = file_uri(&path)?;
    let flags = OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_URI;
    let conn = Connection::open_with_flags(uri, flags)
        .map_err(|e| format!("无法只读打开典籍数据库 {}: {e}", path.display()))?;
    conn.execute_batch("PRAGMA query_only=ON; PRAGMA temp_store=MEMORY;")
        .map_err(|e| format!("无法设置典籍数据库只读连接: {e}"))?;
    Ok((conn, path))
}
