use std::{env, ffi::{CStr, CString}, os::raw::{c_char, c_int, c_void}, path::PathBuf, ptr, time::Duration};
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions, SqliteSynchronous};
unsafe extern "C" {
    fn sqlite3_config(op: c_int, ...) -> c_int;
    fn sqlite3_open_v2(filename: *const c_char, db: *mut *mut c_void, flags: c_int, vfs: *const c_char) -> c_int;
    fn sqlite3_errmsg(db: *mut c_void) -> *const c_char;
    fn sqlite3_system_errno(db: *mut c_void) -> c_int;
    fn sqlite3_close(db: *mut c_void) -> c_int;
}
unsafe extern "C" fn sqlite_log(_user: *mut c_void, code: c_int, message: *const c_char) {
    eprintln!("SQLite log code={code} {}", unsafe { CStr::from_ptr(message) }.to_string_lossy());
}
fn native(path: &PathBuf) {
    let filename = CString::new(path.to_str().unwrap()).unwrap();
    let mut db = ptr::null_mut();
    unsafe {
        let rc=sqlite3_open_v2(filename.as_ptr(), &mut db, 0x48046, ptr::null());
        println!("native open {} rc={rc}", path.display());
        if !db.is_null() {
            println!("native OS={} message={}", sqlite3_system_errno(db), CStr::from_ptr(sqlite3_errmsg(db)).to_string_lossy());
            sqlite3_close(db);
        }
    }
}
#[tokio::main]
async fn main() {
    let dir=PathBuf::from(env::args_os().nth(1).expect("probe directory"));
    println!("probe directory: {}", dir.display());
    unsafe { println!("SQLite log configuration rc={}", sqlite3_config(16, sqlite_log as unsafe extern "C" fn(*mut c_void, c_int, *const c_char), ptr::null_mut::<c_void>())); }
    let direct=dir.join("direct-v2.sqlite"); assert!(!direct.exists()); native(&direct);
    for (name, wal) in [("minimal-v2.sqlite", false), ("wal-v2.sqlite", true)] {
        let path=dir.join(name); assert!(!path.exists());
        let mut options=SqliteConnectOptions::new().filename(&path).create_if_missing(true);
        if wal { options=options.journal_mode(SqliteJournalMode::Wal).synchronous(SqliteSynchronous::Normal).foreign_keys(true).busy_timeout(Duration::from_secs(5)); }
        println!("SQLx options: {options:?}");
        match SqlitePoolOptions::new().max_connections(8).connect_with(options).await {
            Ok(pool) => { println!("{name}: OK"); pool.close().await; }
            Err(error) => println!("{name}: {error:?}"),
        }
        println!("{name} file exists: {}", path.exists());
    }
    let path=dir.join("storage-v2.sqlite"); assert!(!path.exists());
    match horosa_service::storage::Storage::open_at(path.clone()).await {
        Ok(_) => println!("Storage open: OK"),
        Err(error) => println!("Storage open failed: {error:?}"),
    }
    println!("Storage file exists: {}", path.exists());
}
