//! Read-only access to the original XuanShi SQLite bundles.

use std::path::{Path, PathBuf};

use rusqlite::{types::ValueRef, Connection, OpenFlags, Row};
use serde_json::{Map, Number, Value};

fn data_dir() -> Result<PathBuf, String> {
    // An explicit override is authoritative, including when it is missing.
    // Falling back to another installation could silently select different data.
    match std::env::var_os("XUANYU_XUANSHI_DATA_DIR") {
        Some(dir) if dir.is_empty() => {
            Err("玄学史数据目录 XUANYU_XUANSHI_DATA_DIR 为空".to_owned())
        }
        Some(dir) => Ok(PathBuf::from(dir)),
        None => Ok(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources/xuanshi")),
    }
}

fn database_path(name: &str) -> Result<PathBuf, String> {
    Ok(data_dir()?.join(name))
}

/// SQLite URI filenames require percent-encoding for characters such as `?`,
/// `#`, `%`, and non-ASCII text. In particular these may occur in a user's
/// installation directory on Windows.
fn file_uri(path: &Path) -> Result<String, String> {
    let absolute = if path.is_absolute() {
        path.to_path_buf()
    } else {
        std::env::current_dir()
            .map_err(|e| format!("玄学史数据目录不可用: {e}"))?
            .join(path)
    };
    let raw = absolute
        .to_str()
        .ok_or_else(|| format!("玄学史数据库路径不是有效的 Unicode: {}", absolute.display()))?
        .replace('\\', "/");
    let mut encoded = String::new();
    for byte in raw.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~' | b'/' | b':') {
            encoded.push(char::from(byte));
        } else {
            encoded.push_str(&format!("%{byte:02X}"));
        }
    }
    // Four slashes preserve a Windows UNC path as a path rather than treating
    // the server name as an SQLite URI authority.
    if encoded.starts_with("//") {
        Ok(format!("file:////{}?mode=ro&immutable=1", &encoded[2..]))
    } else {
        Ok(format!("file:{encoded}?mode=ro&immutable=1"))
    }
}

/// Immutable SQLite connections ignore WAL files. Refuse a nonempty WAL so a
/// committed but uncheckpointed transaction cannot silently disappear.
fn reject_uncheckpointed_wal(path: &Path) -> Result<(), String> {
    let canonical = std::fs::canonicalize(path)
        .map_err(|e| format!("无法解析玄学史数据库路径 {}: {e}", path.display()))?;
    // Check both the configured name and its target: SQLite may resolve a
    // symlink before looking for sidecars, depending on the platform's VFS.
    for database in [path, canonical.as_path()] {
        let mut name = database.as_os_str().to_os_string();
        name.push("-wal");
        let wal = PathBuf::from(name);
        match std::fs::metadata(&wal) {
            Ok(metadata) if metadata.is_file() && metadata.len() == 0 => {}
            Ok(_) => {
                return Err(format!(
                    "玄学史数据库存在非空或无效的 WAL，无法读取完整的只读快照: {}",
                    wal.display()
                ));
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => {
                return Err(format!("无法检查玄学史数据库 WAL {}: {error}", wal.display()));
            }
        }
    }
    Ok(())
}

fn open_readonly(path: &Path) -> Result<Connection, String> {
    if !path.is_file() {
        return Err(format!("玄学史数据库未找到: {}", path.display()));
    }
    reject_uncheckpointed_wal(path)?;
    let uri = file_uri(path)?;
    let flags = OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_URI;
    let conn = Connection::open_with_flags(uri, flags)
        .map_err(|e| format!("无法只读打开玄学史数据库 {}: {e}", path.display()))?;
    // Never create temp files alongside an immutable bundle. The original
    // editorial database uses WAL and is distributed without WAL/SHM files.
    conn.execute_batch("PRAGMA query_only=ON; PRAGMA temp_store=MEMORY;")
        .map_err(|e| format!("无法设置玄学史数据库只读连接: {e}"))?;
    Ok(conn)
}

pub(super) fn public_conn() -> Result<Connection, String> {
    open_readonly(&database_path("public_data.sqlite")?)
}

pub(super) fn editorial_conn() -> Result<Connection, String> {
    open_readonly(&database_path("editorial.sqlite")?)
}

/// Convert a SQLite row without changing column names or losing NULL values.
pub(super) fn row_to_value(row: &Row<'_>) -> rusqlite::Result<Value> {
    let statement = row.as_ref();
    let mut fields = Map::new();
    for index in 0..statement.column_count() {
        let name = statement.column_name(index)?.to_owned();
        let value = match row.get_ref(index)? {
            ValueRef::Null => Value::Null,
            ValueRef::Integer(v) => Value::Number(v.into()),
            ValueRef::Real(v) => Number::from_f64(v)
                .map(Value::Number)
                .unwrap_or(Value::Null),
            ValueRef::Text(v) => Value::String(
                std::str::from_utf8(v)
                    .map_err(|e| {
                        rusqlite::Error::FromSqlConversionFailure(
                            index,
                            rusqlite::types::Type::Text,
                            Box::new(e),
                        )
                    })?
                    .to_owned(),
            ),
            ValueRef::Blob(v) => Value::Array(v.iter().map(|b| Value::from(*b)).collect()),
        };
        fields.entry(name).or_insert(value);
    }
    Ok(Value::Object(fields))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::time::{SystemTime, UNIX_EPOCH};

    struct TestDirectory(PathBuf);

    impl TestDirectory {
        fn new() -> Self {
            let unique = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos();
            let path = std::env::temp_dir().join(format!(
                "xuanyu-xuanshi-wal-{}-{unique}",
                std::process::id()
            ));
            fs::create_dir(&path).unwrap();
            Self(path)
        }
    }

    impl Drop for TestDirectory {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn rejects_uncheckpointed_wal_without_touching_database() {
        let directory = TestDirectory::new();
        let path = directory.0.join("public_data.sqlite");
        let wal = directory.0.join("public_data.sqlite-wal");
        let shm = directory.0.join("public_data.sqlite-shm");
        let writer = Connection::open(&path).unwrap();
        writer.execute_batch(
            "PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0; \
             CREATE TABLE sample(value TEXT); INSERT INTO sample VALUES('checkpointed'); \
             PRAGMA wal_checkpoint(TRUNCATE); INSERT INTO sample VALUES('committed in WAL');",
        ).unwrap();
        let committed: i64 = writer.query_row("SELECT COUNT(*) FROM sample", [], |r| r.get(0)).unwrap();
        assert_eq!(committed, 2, "fixture must have a committed row in the WAL");
        assert!(shm.is_file());
        let database_before = fs::read(&path).unwrap();
        let wal_before = fs::read(&wal).unwrap();
        assert!(!wal_before.is_empty(), "fixture must have an uncheckpointed WAL");

        let result = open_readonly(&path);
        assert!(result.is_err(), "an uncheckpointed WAL must not be silently ignored");
        assert_eq!(fs::read(&path).unwrap(), database_before, "database bytes changed");
        assert_eq!(fs::read(&wal).unwrap(), wal_before, "WAL bytes changed");
        assert!(shm.is_file(), "read attempt removed the shared-memory sidecar");
        let committed_after: i64 = writer.query_row("SELECT COUNT(*) FROM sample", [], |r| r.get(0)).unwrap();
        assert_eq!(committed_after, 2);
    }

    #[test]
    fn accepts_empty_wal_after_checkpoint() {
        let directory = TestDirectory::new();
        let path = directory.0.join("editorial.sqlite");
        let wal = directory.0.join("editorial.sqlite-wal");
        let writer = Connection::open(&path).unwrap();
        writer.execute_batch(
            "PRAGMA journal_mode=WAL; CREATE TABLE sample(value TEXT); \
             INSERT INTO sample VALUES('checkpointed'); PRAGMA wal_checkpoint(TRUNCATE);",
        ).unwrap();
        assert_eq!(fs::metadata(&wal).unwrap().len(), 0, "fixture must have an empty WAL");
        let readonly = open_readonly(&path).unwrap();
        let value: String = readonly.query_row("SELECT value FROM sample", [], |r| r.get(0)).unwrap();
        assert_eq!(value, "checkpointed");
        assert_eq!(fs::metadata(&wal).unwrap().len(), 0);
    }

    #[test]
    fn opens_wal_database_readonly_without_creating_sidecars() {
        // Unicode, spaces, # and % exercise SQLite URI path escaping too.
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir =
            std::env::temp_dir().join(format!("xuanyu-玄史 #% {}-{unique}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        let path = dir.join("public_data.sqlite");
        {
            let writable = Connection::open(&path).unwrap();
            writable
                .execute_batch(
                    "PRAGMA journal_mode=WAL; CREATE TABLE sample(value TEXT); \
                 INSERT INTO sample VALUES('真实'); PRAGMA wal_checkpoint(TRUNCATE);",
                )
                .unwrap();
        }
        let wal = dir.join("public_data.sqlite-wal");
        let shm = dir.join("public_data.sqlite-shm");
        let header = fs::read(&path).unwrap();
        assert_eq!(&header[18..20], &[2, 2], "fixture must be a WAL database");
        assert!(!wal.exists() && !shm.exists());
        {
            let readonly = open_readonly(&path).unwrap();
            let value: String = readonly
                .query_row("SELECT value FROM sample", [], |row| row.get(0))
                .unwrap();
            assert_eq!(value, "真实");
            assert!(readonly
                .execute("INSERT INTO sample VALUES('forbidden')", [])
                .is_err());
        }
        assert!(!wal.exists() && !shm.exists());
        fs::remove_file(path).unwrap();
        fs::remove_dir(dir).unwrap();
    }

    #[test]
    fn missing_database_does_not_create_a_file() {
        let path = std::env::temp_dir().join(format!(
            "xuanyu-missing-{}-{}.sqlite",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        assert!(open_readonly(&path).is_err());
        assert!(!path.exists());
    }
}
