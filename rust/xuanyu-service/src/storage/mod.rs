//! Local SQLite storage (M3).
//!
//! The archive model is the same backup-v2 `ArchiveRecord` the browser already
//! uses. `archives.record_json` is the truth; the extra columns are search and
//! ordering projections. Writes are serialized through a single async gate and
//! use short transactions so calculations never run while a write lock is held.

pub mod archives;
pub(crate) mod backup_xlsx;
pub mod import;
pub mod profiles;
pub mod validate;
pub mod vault;

use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions, SqliteSynchronous};
use sqlx::{Row, SqlitePool};
use std::fmt;
use std::path::{Path, PathBuf};
use std::str::FromStr;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::{Mutex, Semaphore};

pub const DB_FILE: &str = "xuanyu.db";

#[cfg(unix)]
pub(crate) fn restrict_unix_dir_permissions(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o700));
}

#[cfg(not(unix))]
pub(crate) fn restrict_unix_dir_permissions(_path: &Path) {}

#[cfg(unix)]
pub(crate) fn restrict_unix_file_permissions(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600));
}

#[cfg(not(unix))]
pub(crate) fn restrict_unix_file_permissions(_path: &Path) {}

#[derive(Debug)]
pub enum StoreError {
    Db(sqlx::Error),
    Invalid(String),
    NotFound(&'static str),
    Conflict(String),
    SaveConflict,
    SaveDeleted,
    ExportLimit,
    BackupNotRestorable(String),
    VersionConflict { revision: i64 },
    StorageNotReady,
}

impl fmt::Display for StoreError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Db(error) => write!(formatter, "storage failure: {error}"),
            Self::Invalid(message) => write!(formatter, "{message}"),
            Self::NotFound(what) => write!(formatter, "{what} not found"),
            Self::Conflict(message) => write!(formatter, "{message}"),
            Self::SaveConflict => write!(
                formatter,
                "clientSaveId already used by a different payload"
            ),
            Self::SaveDeleted => write!(formatter, "clientSaveId belongs to a deleted archive"),
            Self::ExportLimit => write!(formatter, "备份超过 1000 条或 50 MB，请分批选择档案导出。"),
            Self::BackupNotRestorable(message) => write!(formatter, "{message}"),
            Self::VersionConflict { revision } => {
                write!(formatter, "archive revision changed (current {revision})")
            }
            Self::StorageNotReady => write!(formatter, "SQLite storage is not available"),
        }
    }
}

impl std::error::Error for StoreError {}

impl From<sqlx::Error> for StoreError {
    fn from(error: sqlx::Error) -> Self {
        Self::Db(error)
    }
}

impl From<String> for StoreError {
    fn from(message: String) -> Self {
        Self::Invalid(message)
    }
}

impl From<sqlx::migrate::MigrateError> for StoreError {
    fn from(error: sqlx::migrate::MigrateError) -> Self {
        Self::Db(sqlx::Error::Migrate(Box::new(error)))
    }
}

#[derive(Clone)]
pub struct Storage {
    pub(crate) pool: SqlitePool,
    pub(crate) write_gate: Arc<Mutex<()>>,
    pub(crate) bulk_io_gate: Arc<Semaphore>,
    path: Option<PathBuf>,
}

impl fmt::Debug for Storage {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("Storage")
            .field("path", &self.path)
            .finish()
    }
}

impl Storage {
    /// Open `<data>/xuanyu.db`, creating the directory and schema when needed.
    pub async fn open_default() -> Result<Self, StoreError> {
        let directory = default_data_dir();
        tokio::fs::create_dir_all(&directory)
            .await
            .map_err(|error| {
                StoreError::Invalid(format!(
                    "cannot create data directory {}: {error}",
                    directory.display()
                ))
            })?;
        restrict_unix_dir_permissions(&directory);
        Self::open_at(directory.join(DB_FILE)).await
    }

    pub async fn open_at(path: PathBuf) -> Result<Self, StoreError> {
        if let Some(parent) = path.parent() {
            tokio::fs::create_dir_all(parent).await.map_err(|error| {
                StoreError::Invalid(format!(
                    "cannot create data directory {}: {error}",
                    parent.display()
                ))
            })?;
            restrict_unix_dir_permissions(parent);
        }
        let options = SqliteConnectOptions::new()
            .filename(&path)
            .create_if_missing(true)
            .journal_mode(SqliteJournalMode::Wal)
            .synchronous(SqliteSynchronous::Normal)
            .foreign_keys(true)
            .busy_timeout(Duration::from_secs(5));
        let pool = SqlitePoolOptions::new()
            .max_connections(8)
            .acquire_timeout(Duration::from_secs(5))
            .connect_with(options)
            .await?;
        restrict_unix_file_permissions(&path);
        let mut wal = path.as_os_str().to_os_string();
        wal.push("-wal");
        let wal_path = PathBuf::from(wal);
        if wal_path.exists() {
            restrict_unix_file_permissions(&wal_path);
        }
        let mut shm = path.as_os_str().to_os_string();
        shm.push("-shm");
        let shm_path = PathBuf::from(shm);
        if shm_path.exists() {
            restrict_unix_file_permissions(&shm_path);
        }
        let storage = Self {
            pool,
            write_gate: Arc::new(Mutex::new(())),
            bulk_io_gate: Arc::new(Semaphore::new(2)),
            path: Some(path),
        };
        storage.migrate().await?;
        Ok(storage)
    }

    /// Single-connection in-memory database for route tests.
    pub async fn open_memory() -> Result<Self, StoreError> {
        let options = SqliteConnectOptions::from_str("sqlite::memory:")?
            .foreign_keys(true)
            .busy_timeout(Duration::from_secs(5));
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .min_connections(1)
            .idle_timeout(None)
            .max_lifetime(None)
            .connect_with(options)
            .await?;
        let storage = Self {
            pool,
            write_gate: Arc::new(Mutex::new(())),
            bulk_io_gate: Arc::new(Semaphore::new(2)),
            path: None,
        };
        storage.migrate().await?;
        Ok(storage)
    }

    pub async fn migrate(&self) -> Result<(), StoreError> {
        sqlx::migrate!("./migrations").run(&self.pool).await?;
        self.migrate_archive_timestamps().await
    }

    /// Close the shared pool and wait for its SQLite connections to finish.
    pub async fn close(self) {
        self.pool.close().await;
    }

    pub fn path(&self) -> Option<&Path> {
        self.path.as_deref()
    }

    /// Stable per-data-directory identity, created on first use.
    pub async fn device_id(&self) -> Result<String, StoreError> {
        let row = sqlx::query("SELECT value_json FROM settings WHERE key = 'device_id'")
            .fetch_optional(&self.pool)
            .await?;
        if let Some(row) = row {
            let value: String = row.try_get("value_json")?;
            if let Ok(serde_json::Value::String(id)) = serde_json::from_str(&value) {
                return Ok(id);
            }
        }
        let id = uuid::Uuid::new_v4().to_string();
        let encoded = serde_json::to_string(&id).expect("string serializes");
        let _gate = self.write_gate.lock().await;
        sqlx::query(
            "INSERT INTO settings(key, value_json, updated_at) VALUES('device_id', ?, ?)
             ON CONFLICT(key) DO NOTHING",
        )
        .bind(&encoded)
        .bind(now())
        .execute(&self.pool)
        .await?;
        let row = sqlx::query("SELECT value_json FROM settings WHERE key = 'device_id'")
            .fetch_one(&self.pool)
            .await?;
        let value: String = row.try_get("value_json")?;
        match serde_json::from_str(&value) {
            Ok(serde_json::Value::String(id)) => Ok(id),
            _ => Err(StoreError::Invalid("stored device_id is malformed".into())),
        }
    }

    pub async fn integrity_ok(&self) -> bool {
        sqlx::query("PRAGMA quick_check")
            .fetch_one(&self.pool)
            .await
            .ok()
            .and_then(|row| row.try_get::<String, _>(0).ok())
            .is_some_and(|value| value == "ok")
    }
}

pub fn default_data_dir() -> PathBuf {
    if let Ok(configured) = std::env::var("XUANYU_DATA_DIR") {
        let trimmed = configured.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    #[cfg(target_os = "windows")]
    {
        if let Ok(appdata) = std::env::var("APPDATA") {
            if !appdata.trim().is_empty() {
                return PathBuf::from(appdata).join("Xuanyu");
            }
        }
    }
    #[cfg(target_os = "macos")]
    {
        if let Ok(home) = std::env::var("HOME") {
            return PathBuf::from(home)
                .join("Library")
                .join("Application Support")
                .join("Xuanyu");
        }
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        if let Ok(data) = std::env::var("XDG_DATA_HOME") {
            if !data.trim().is_empty() {
                return PathBuf::from(data).join("xuanyu");
            }
        }
        if let Ok(home) = std::env::var("HOME") {
            return PathBuf::from(home)
                .join(".local")
                .join("share")
                .join("xuanyu");
        }
    }
    PathBuf::from(".xuanyu-data")
}

pub fn now() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}
