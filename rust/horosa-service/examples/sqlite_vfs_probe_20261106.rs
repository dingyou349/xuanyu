use std::{env, ffi::{CStr, CString}, os::raw::{c_char, c_int, c_void}, path::PathBuf, ptr, sync::atomic::{AtomicPtr, Ordering}};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
type RawCall = unsafe extern "C" fn();
type CreateFile = unsafe extern "system" fn(*const u16, u32, u32, *mut c_void, u32, u32, *mut c_void) -> *mut c_void;
#[repr(C)] struct Vfs {
    version: c_int, size: c_int, max_path: c_int,
    next: *mut Vfs, name: *const c_char, app_data: *mut c_void,
    open: *mut c_void, delete: *mut c_void, access: *mut c_void, full_path: *mut c_void,
    dl_open: *mut c_void, dl_error: *mut c_void, dl_sym: *mut c_void, dl_close: *mut c_void,
    randomness: *mut c_void, sleep: *mut c_void, current_time: *mut c_void, last_error: *mut c_void,
    current_time64: *mut c_void,
    set_call: unsafe extern "C" fn(*mut Vfs, *const c_char, Option<RawCall>) -> c_int,
    get_call: unsafe extern "C" fn(*mut Vfs, *const c_char) -> Option<RawCall>,
    next_call: *mut c_void,
}
static ORIGINAL: AtomicPtr<c_void> = AtomicPtr::new(ptr::null_mut());
unsafe extern "C" {
    fn sqlite3_vfs_find(name: *const c_char) -> *mut Vfs;
    fn sqlite3_open_v2(filename: *const c_char, db: *mut *mut c_void, flags: c_int, vfs: *const c_char) -> c_int;
    fn sqlite3_errmsg(db: *mut c_void) -> *const c_char;
    fn sqlite3_close(db: *mut c_void) -> c_int;
}
#[link(name="kernel32")] unsafe extern "system" {
    fn CreateFileW(name: *const u16, desired: u32, share: u32, security: *mut c_void, disposition: u32, attributes: u32, template: *mut c_void) -> *mut c_void;
    fn CloseHandle(handle: *mut c_void) -> i32;
    fn GetLastError() -> u32;
    fn SetLastError(error: u32);
}
unsafe extern "system" fn observe(name: *const u16, desired: u32, share: u32, security: *mut c_void, disposition: u32, attributes: u32, template: *mut c_void) -> *mut c_void {
    let original: CreateFile = unsafe { std::mem::transmute(ORIGINAL.load(Ordering::SeqCst)) };
    let handle = unsafe { original(name, desired, share, security, disposition, attributes, template) };
    let error = unsafe { GetLastError() };
    let mut length=0; while unsafe { *name.add(length) } != 0 { length+=1; }
    let path=String::from_utf16_lossy(unsafe { std::slice::from_raw_parts(name, length) });
    eprintln!("CreateFileW path={path} access={desired:#x} share={share:#x} disposition={disposition} attrs={attributes:#x} security={security:?} template={template:?} result={handle:?} error={error}");
    unsafe { SetLastError(error); }
    handle
}
#[tokio::main]
async fn main() {
    let dir=PathBuf::from(env::args_os().nth(1).expect("probe directory"));
    let identity=std::process::Command::new("whoami.exe").arg("/all").output().unwrap();
    println!("Child identity:\n{}",String::from_utf8_lossy(&identity.stdout));
    let rust_path=dir.join("rust-std-file-v2.txt"); assert!(!rust_path.exists());
    println!("Rust file create result: {:?}",std::fs::write(rust_path,b"test"));
    unsafe {
        let vfs=sqlite3_vfs_find(ptr::null());
        assert!(!vfs.is_null() && (*vfs).version >= 3);
        let name=CString::new("CreateFileW").unwrap();
        let original=((*vfs).get_call)(vfs,name.as_ptr()).expect("CreateFileW system call");
        println!("pointer sqlite={:?} direct={:?}", original as *const c_void, CreateFileW as *const c_void);
        let direct=dir.join("win-api-direct-v2.sqlite"); assert!(!direct.exists());
        let wide=direct.to_str().unwrap().encode_utf16().chain(Some(0)).collect::<Vec<_>>();
        let handle=CreateFileW(wide.as_ptr(),0xc0000000,3,ptr::null_mut(),4,0x80,ptr::null_mut());
        let error=GetLastError(); println!("direct Win API result={handle:?} error={error}");
        if handle as isize != -1 { CloseHandle(handle); }
        ORIGINAL.store(original as *mut c_void,Ordering::SeqCst);
        let hook: RawCall=std::mem::transmute(observe as CreateFile);
        println!("VFS hook status {}",((*vfs).set_call)(vfs,name.as_ptr(),Some(hook)));
        let path=dir.join("hooked-native-v2.sqlite"); assert!(!path.exists());
        let filename=CString::new(path.to_str().unwrap()).unwrap(); let mut db=ptr::null_mut();
        let rc=sqlite3_open_v2(filename.as_ptr(),&mut db,0x48046,ptr::null());
        println!("native rc={rc} message={}",if db.is_null() { String::new() } else { CStr::from_ptr(sqlite3_errmsg(db)).to_string_lossy().into_owned() });
        if !db.is_null() { sqlite3_close(db); }
    }
    let path=dir.join("hooked-sqlx-v2.sqlite"); assert!(!path.exists());
    let options=SqliteConnectOptions::new().filename(&path).create_if_missing(true);
    match SqlitePoolOptions::new().max_connections(1).connect_with(options).await {
        Ok(pool) => { println!("SQLx OK"); pool.close().await; }
        Err(error) => println!("SQLx error {error:?}"),
    }
}
