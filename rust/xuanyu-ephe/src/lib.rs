//! Native Swiss Ephemeris 2.10.03. One guarded session owns all mutable C
//! configuration used by a request; every thread sets its own data path.
use std::cell::{Cell, RefCell};
use std::ffi::{c_void, CStr, CString};

pub mod chart_parameters;
pub mod data_pack;
pub mod java_parameters;
pub mod java_json;
pub mod civil_calendar;
pub mod nakshatra;
pub mod primary_time_key;
pub mod runtime_clock;
pub mod stable_order;
use std::os::raw::{c_char, c_double, c_int};
use std::path::{Path, PathBuf};
use std::ptr::NonNull;
use std::rc::{Rc, Weak};
use std::sync::{Mutex, MutexGuard, OnceLock};

pub const SWIEPH: i32 = 2;
pub const SPEED: i32 = 256;
pub const EQUATORIAL: i32 = 2048;
pub const SIDEREAL: i32 = 65536;
pub const TOPOCENTRIC: i32 = 32768;
/// Swiss `SEFLG_NONUT`（不经章动；源码头文件值 64）。
pub const NONUT: i32 = 64;
static SESSION_LOCK: Mutex<()> = Mutex::new(());
static DATA_PATH: OnceLock<PathBuf> = OnceLock::new();
fn fixstar_mag_cache() -> &'static Mutex<std::collections::HashMap<String, (f64, String)>> {
    static CACHE: OnceLock<Mutex<std::collections::HashMap<String, (f64, String)>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(std::collections::HashMap::new()))
}
/// Virtual label used as the ephemeris "directory" on wasm32. There is no
/// file system there: the host registers the packaged `.se1`/`fixstars.cat`
/// bytes with `xuanyu_ephemeris_add`, and the I/O compatibility layer in
/// `native/xuanyu_swiss_io.c` serves them by base name through `fmemopen`.
#[cfg(target_arch = "wasm32")]
const VIRTUAL_EPHEMERIS_PATH: &str = "__xuanyu_ephemeris_memory__";

extern "C" {
    fn xuanyu_swe_set_resource_path(path: *const c_char) -> c_int;
    fn xuanyu_ephemeris_add(
        name: *const c_char,
        data: *const u8,
        length: std::os::raw::c_uint,
    ) -> c_int;
    fn xuanyu_ephemeris_count() -> c_int;
    fn xuanyu_ephemeris_reset();
    fn swe_close();
    fn xuanyu_swe_take_worker_files() -> *mut c_void;
    fn xuanyu_swe_restore_worker_files(files: *mut c_void) -> c_int;
    fn xuanyu_swe_free_worker_files(files: *mut c_void);
    #[cfg(all(test, not(target_arch = "wasm32")))]
    fn swe_get_current_file_data(
        ifno: c_int, start: *mut c_double, end: *mut c_double, denum: *mut c_int,
    ) -> *const c_char;
    fn swe_set_ephe_path(path: *const c_char);
    fn swe_set_sid_mode(mode: c_int, t0: c_double, ayan_t0: c_double);
    fn swe_set_topo(lon: c_double, lat: c_double, altitude: c_double);
    fn swe_calc_ut(
        jd: c_double,
        body: c_int,
        flags: c_int,
        result: *mut c_double,
        error: *mut c_char,
    ) -> c_int;
    fn swe_calc_pctr(
        jd_et: c_double,
        body: c_int,
        center: c_int,
        flags: c_int,
        result: *mut c_double,
        error: *mut c_char,
    ) -> c_int;
    fn swe_sol_eclipse_when_glob(jd: c_double, flags: c_int, eclipse_type: c_int,
        tret: *mut c_double, backwards: c_int, err: *mut c_char) -> c_int;
    fn swe_lun_eclipse_when(jd: c_double, flags: c_int, eclipse_type: c_int,
        tret: *mut c_double, backwards: c_int, err: *mut c_char) -> c_int;
    fn swe_sol_eclipse_where(jd: c_double, flags: c_int,
        geo: *mut c_double, attr: *mut c_double, err: *mut c_char) -> c_int;
    fn swe_sol_eclipse_how(jd: c_double, flags: c_int,
        geo: *mut c_double, attr: *mut c_double, err: *mut c_char) -> c_int;
    fn swe_sol_eclipse_when_loc(jd: c_double, flags: c_int, geo: *mut c_double,
        tret: *mut c_double, attr: *mut c_double, backwards: c_int, err: *mut c_char) -> c_int;
    fn swe_lun_eclipse_how(jd: c_double, flags: c_int,
        geo: *mut c_double, attr: *mut c_double, err: *mut c_char) -> c_int;
    fn swe_rise_trans(jd: c_double, body: c_int, star: *mut c_char, flags: c_int,
        rsmi: c_int, geo: *mut c_double, pressure: c_double,
        temperature: c_double, result: *mut c_double, err: *mut c_char) -> c_int;
    fn swe_pheno_ut(jd: c_double, body: c_int, flags: c_int,
        attr: *mut c_double, err: *mut c_char) -> c_int;
    fn swe_heliacal_ut(jd: c_double, geo: *mut c_double,
        atmosphere: *mut c_double, observer: *mut c_double,
        object: *mut c_char, event_type: c_int, flags: c_int,
        result: *mut c_double, err: *mut c_char) -> c_int;

    // Matches original flatlib/ephem/swe.py::sweFixedStar.
    fn swe_fixstar_ut(
        star: *mut c_char,
        jd: c_double,
        flags: c_int,
        result: *mut c_double,
        error: *mut c_char,
    ) -> c_int;

    // Newer Swiss fixed-star catalogue API, used by 3.14 chart details.
    fn swe_fixstar2_ut(
        star: *mut c_char,
        jd: c_double,
        flags: c_int,
        result: *mut c_double,
        error: *mut c_char,
    ) -> c_int;

    /// Swiss `swe_fixstar`: TT-epoch variant (same signature as the UT one).
    fn swe_fixstar(
        star: *mut c_char,
        jd: c_double,
        flags: c_int,
        result: *mut c_double,
        error: *mut c_char,
    ) -> c_int;
    /// Swiss `swe_fixstar_mag`: star magnitude from the bundled source table.
    fn swe_fixstar_mag(
        star: *mut c_char,
        mag: *mut c_double,
        error: *mut c_char,
    ) -> c_int;
    fn swe_house_pos(
        armc: c_double,
        geolat: c_double,
        eps: c_double,
        hsys: c_int,
        xpin: *const c_double,
        serr: *mut c_char,
    ) -> c_double;
    fn swe_nod_aps_ut(jd: c_double, body: c_int, flags: c_int, method: c_int,
        ascending: *mut c_double, descending: *mut c_double,
        perihelion: *mut c_double, aphelion: *mut c_double, error: *mut c_char) -> c_int;
    fn swe_solcross_ut(target: c_double, jd: c_double, flags: c_int, error: *mut c_char) -> c_double;
    fn swe_houses_ex(
        jd: c_double,
        flags: c_int,
        lat: c_double,
        lon: c_double,
        system: c_int,
        cusps: *mut c_double,
        angles: *mut c_double,
    ) -> c_int;
    fn swe_houses_armc(
        armc: c_double,
        geolat: c_double,
        eps: c_double,
        hsys: c_int,
        cusps: *mut c_double,
        angles: *mut c_double,
    ) -> c_int;
    fn swe_get_ayanamsa_ut(jd: c_double) -> c_double;
    fn swe_get_ayanamsa_ex_ut(jd: c_double, flags: c_int, value: *mut c_double, error: *mut c_char) -> c_int;
    fn swe_julday(
        year: c_int,
        month: c_int,
        day: c_int,
        hour: c_double,
        gregorian: c_int,
    ) -> c_double;
    fn swe_revjul(
        jd: c_double,
        gregorian: c_int,
        year: *mut c_int,
        month: *mut c_int,
        day: *mut c_int,
        hour: *mut c_double,
    );
    fn swe_sidtime(jd: c_double) -> c_double;
    fn swe_deltat(jd: c_double) -> c_double;
    fn swe_jdut1_to_utc(
        jd: c_double,
        gregorian: c_int,
        year: *mut c_int,
        month: *mut c_int,
        day: *mut c_int,
        hour: *mut c_int,
        minute: *mut c_int,
        second: *mut c_double,
    );
    fn swe_cotrans(input: *const c_double, output: *mut c_double, obliquity: c_double);
    fn swe_azalt(
        jd: c_double,
        conversion: c_int,
        geo: *const c_double,
        pressure: c_double,
        temperature: c_double,
        input: *const c_double,
        output: *mut c_double,
    );
}

#[derive(Clone, Copy, Debug)]
pub struct SiderealMode {
    pub mode: i32,
    pub t0: f64,
    pub ayan_t0: f64,
}

#[derive(Debug)]
pub struct HousePositions {
    pub cusps: [f64; 12],
    pub angles: [f64; 10],
    pub fallback: Option<&'static str>,
    pub polar_mc: bool,
}

fn upper_meridian(angles: &mut [f64; 10], lat: f64, code: u8, half: f64, mut raw: impl FnMut(u8) -> Option<[f64; 10]>) -> bool {
    if lat.abs() < 65.0 { return false; }
    let reference = if code == b'O' { Some(*angles) } else { raw(b'O') };
    let swapping = if code == b'R' { Some(*angles) } else { raw(b'R') };
    let (Some(reference), Some(swapping)) = (reference, swapping) else { return false };
    let gap = |a: f64, b: f64| { let d = (a - b).abs().rem_euclid(half * 2.0); d.min(half * 2.0 - d) };
    if gap(swapping[1], reference[1]) <= half / 2.0 { return false; }
    if gap(angles[1], reference[1]) > half / 2.0 { angles[1] = reference[1]; }
    true
}

pub fn set_data_path(path: PathBuf) -> Result<(), String> {
    let path = validate_data_path(path)?;
    // Multiple independent chart and test entry points may initialize the
    // identical packaged directory. Treat that as idempotent; a genuinely
    // different ephemeris directory remains forbidden because active sessions
    // must not silently switch their source data.
    if let Some(existing) = DATA_PATH.get() {
        return if existing == &path {
            Ok(())
        } else {
            Err("Ephemeris data path already configured".into())
        };
    }
    match DATA_PATH.set(path.clone()) {
        Ok(()) => Ok(()),
        Err(_) if DATA_PATH.get() == Some(&path) => Ok(()),
        Err(_) => Err("Ephemeris data path already configured".into()),
    }
}

/// Register an in-memory ephemeris file payload (e.g. for wasm32 / embedded / offline data).
/// Returns Ok(()) on success, or Err on invalid inputs / full slots / duplicate mismatched payload.
/// Call during initialization, with no active session or reference request:
/// the native in-memory registry is not protected by the session lock.
pub fn preload_ephemeris(name: &str, bytes: &[u8]) -> Result<(), String> {
    if name.is_empty() || bytes.is_empty() {
        return Err("ephemeris file name and payload bytes must not be empty".to_string());
    }
    let cname = CString::new(name).map_err(|_| "ephemeris file name contains NUL byte")?;
    let status = unsafe {
        xuanyu_ephemeris_add(cname.as_ptr(), bytes.as_ptr(), bytes.len() as std::os::raw::c_uint)
    };
    if status == 0 {
        #[cfg(target_arch = "wasm32")]
        {
            reference_cache::reset();
            reference_workers::reset();
        }
        Ok(())
    } else {
        Err(format!("failed to register in-memory ephemeris file: {name} (status {status})"))
    }
}

/// Alias for `wasm_preload_ephe`
pub fn wasm_preload_ephe(name: &str, bytes: &[u8]) -> Result<(), String> {
    preload_ephemeris(name, bytes)
}

/// Returns the number of currently registered in-memory ephemeris files.
pub fn ephemeris_memory_count() -> usize {
    let count = unsafe { xuanyu_ephemeris_count() };
    if count < 0 { 0 } else { count as usize }
}

/// Resets all registered in-memory ephemeris files and frees linear memory.
/// Call only when no session or reference request is active.
pub fn ephemeris_memory_reset() {
    unsafe { xuanyu_ephemeris_reset() };
    if let Ok(mut cache) = fixstar_mag_cache().lock() {
        cache.clear();
    }
    #[cfg(target_arch = "wasm32")]
    {
        reference_cache::reset();
        reference_workers::reset();
    }
}

/// Resolve the packaged ephemeris directory without silently accepting a
/// partial data set.
///
/// Production shells must call [`set_data_path`] with their resource directory
/// (Tauri does this in `setup`). The fallbacks exist for tests and local tools:
/// `XUANYU_EPHE_PATH`, then `<crate>/resources/ephe`, then the source-tree
/// location `web/src-tauri/resources/ephe`.
#[cfg(target_arch = "wasm32")]
pub fn default_data_path() -> Result<PathBuf, String> {
    Ok(PathBuf::from(VIRTUAL_EPHEMERIS_PATH))
}

#[cfg(not(target_arch = "wasm32"))]
pub fn default_data_path() -> Result<PathBuf, String> {
    if let Some(raw) = std::env::var_os("XUANYU_EPHE_PATH") {
        let path = PathBuf::from(raw);
        return validate_data_path(path);
    }
    let manifest = Path::new(env!("CARGO_MANIFEST_DIR"));
    let candidates = [
        manifest.join("resources/ephe"),
        manifest.join("../../web/src-tauri/resources/ephe"),
    ];
    for candidate in candidates {
        if let Ok(path) = validate_data_path(candidate) {
            return Ok(path);
        }
    }
    Err(
        "Missing packaged ephemeris data: set XUANYU_EPHE_PATH or call set_data_path()"
            .into(),
    )
}

/// wasm32 has no file system: the data set is registered in memory at runtime
/// (see [`VIRTUAL_EPHEMERIS_PATH`]) and every file is served through
/// `fmemopen`, so the path is only a label and must not be probed on disk.
#[cfg(target_arch = "wasm32")]
fn validate_data_path(path: PathBuf) -> Result<PathBuf, String> {
    Ok(path)
}

/// Explain why a missing file matters, so a broken packaging step fails with
/// an actionable message instead of a late, opaque Swiss error.
fn missing_data_message(path: &Path, name: &str) -> String {
    let consequence = match name {
        "semo_18.se1" => {
            "without it Swiss silently drops the Moon ephemeris and degrades to the analytical series (about 0.970 arcsec error)"
        }
        "fixstars.cat" => {
            "without it swe_fixstar_ut fails only at call time, after the session has already started"
        }
        _ => "without it no planetary position can be computed",
    };
    format!(
        "Missing packaged ephemeris data: {name} not found in {} ({consequence})",
        path.display()
    )
}

#[cfg(not(target_arch = "wasm32"))]
fn validate_data_path(path: PathBuf) -> Result<PathBuf, String> {
    for name in ["sepl_18.se1", "semo_18.se1", "fixstars.cat"] {
        if !path.join(name).is_file() {
            return Err(missing_data_message(&path, name));
        }
    }
    path.canonicalize()
        .map_err(|error| format!("Could not resolve packaged ephemeris data path: {error}"))
}

/// How source-compatible calls manage the Swiss file cache within a request.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ReferenceEphemerisPolicy {
    Fast,
    Fresh,
    /// The upstream handler calls Swiss directly, without flatlib opening the Moon file first.
    RawWorker,
}

impl ReferenceEphemerisPolicy {
    /// Read flatlib's process-level switch once, as its Python module does.
    /// Direct Swiss handlers select their worker policy separately.
    pub fn configured() -> Self {
        static POLICY: OnceLock<ReferenceEphemerisPolicy> = OnceLock::new();
        *POLICY.get_or_init(|| {
            Self::from_fastpath_value(std::env::var("XUANYU_EPHE_PATH_FASTPATH").ok().as_deref())
        })
    }

    fn from_fastpath_value(value: Option<&str>) -> Self {
        if value.is_some_and(|value| {
            ["0", "false", "no", "off"].iter().any(|word| value.eq_ignore_ascii_case(word))
        }) {
            Self::Fresh
        } else {
            Self::Fast
        }
    }
}

struct ReferenceRequestState {
    // The guard and Rc make the request and its sessions !Send. Swiss cleanup
    // must run on the same thread and before the process-wide lock is released.
    guard: Option<MutexGuard<'static, ()>>,
    policy: ReferenceEphemerisPolicy,
    open: Cell<bool>,
    session_active: Cell<bool>,
    configured_path: RefCell<Option<PathBuf>>,
}

struct WorkerFiles {
    path: PathBuf,
    native: NonNull<c_void>,
    flatlib_initialized: bool,
}

impl Drop for WorkerFiles {
    fn drop(&mut self) {
        // The snapshot owns only detached buffers; disposal never accesses Swiss state.
        unsafe { xuanyu_swe_free_worker_files(self.native.as_ptr()) };
    }
}

fn remember_worker_files(path: &Path, initialized: bool) {
    let _ = WORKER_FILES.try_with(|slot| {
        let mut files = slot.borrow_mut();
        let flatlib_initialized = initialized || files.as_ref()
            .is_some_and(|last| last.path == path && last.flatlib_initialized);
        // Called just before closing Swiss on the owning thread under its lock.
        *files = NonNull::new(unsafe { xuanyu_swe_take_worker_files() })
            .map(|native| WorkerFiles { path: path.to_owned(), native, flatlib_initialized });
    });
}

thread_local! {
    static REFERENCE_REQUEST: RefCell<Weak<ReferenceRequestState>> = RefCell::new(Weak::new());
    static STANDALONE_SESSION_ACTIVE: Cell<bool> = const { Cell::new(false) };
    // Each worker retains its selected tables and decoded polynomials, never open files.
    static WORKER_FILES: RefCell<Option<WorkerFiles>> = const { RefCell::new(None) };
}

// A panicking scoped request still closes Swiss before releasing its guard.
// Recovering poison is safe after that cleanup, including when an escaped
// session is dropped while its caller is unwinding.
fn lock_session() -> MutexGuard<'static, ()> {
    let guard = SESSION_LOCK.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    SESSION_LOCK.clear_poison();
    guard
}

impl Drop for ReferenceRequestState {
    fn drop(&mut self) {
        if let Some(path) = self.configured_path.get_mut().as_deref() {
            remember_worker_files(path, self.policy != ReferenceEphemerisPolicy::RawWorker);
        }
        unsafe { swe_close() };
        let identity = self as *const Self;
        let _ = REFERENCE_REQUEST.try_with(|slot| {
            if let Ok(mut current) = slot.try_borrow_mut() {
                if current.as_ptr() == identity {
                    *current = Weak::new();
                }
            }
        });
        // Drop explicitly so poison produced during an unwind can be cleared
        // after releasing the guard. Other acquirers also recover it above.
        drop(self.guard.take());
        SESSION_LOCK.clear_poison();
    }
}

/// Run a synchronous reference calculation under one process-wide Swiss lock.
/// Sequential sessions can share its cache; a nested request or overlapping
/// session on this thread returns an error instead of trying to relock it.
///
/// Do not return a future to perform the calculation after this function
/// returns, or await while the request is active. If a session is returned, it
/// retains the lock until dropped, and new work on that thread is rejected in
/// the meantime. Scope and sessions are bound to their originating thread.
pub fn with_reference_ephemeris_request<T>(
    policy: ReferenceEphemerisPolicy,
    calculate: impl FnOnce() -> Result<T, String>,
) -> Result<T, String> {
    let has_request = REFERENCE_REQUEST.with(|slot| slot.borrow().upgrade().is_some());
    let has_standalone = STANDALONE_SESSION_ACTIVE.with(Cell::get);
    if has_request || has_standalone {
        return Err("Cannot nest an ephemeris reference request on this thread".into());
    }
    let state = Rc::new(ReferenceRequestState {
        guard: Some(lock_session()),
        policy,
        open: Cell::new(true),
        session_active: Cell::new(false),
        configured_path: RefCell::new(None),
    });
    REFERENCE_REQUEST.with(|slot| *slot.borrow_mut() = Rc::downgrade(&state));

    // Catch only to close the scope and release the lock outside an unwind;
    // the original panic is resumed unchanged after cleanup.
    let outcome = std::panic::catch_unwind(std::panic::AssertUnwindSafe(calculate));
    state.open.set(false);
    drop(state);
    match outcome {
        Ok(result) => result,
        Err(payload) => std::panic::resume_unwind(payload),
    }
}

/// A Java HTTP callback takes the next Python worker. A caller already
/// executing inside a Python handler keeps that handler's Swiss context.
pub fn forwarded_ephemeris_request<T: Send>(
    policy: ReferenceEphemerisPolicy,
    calculate: impl FnOnce() -> Result<T, String>,
) -> Result<T, String> {
    if REFERENCE_REQUEST.with(|slot| slot.borrow().upgrade().is_some()) {
        return calculate();
    }
    on_reference_python_worker(|| with_reference_ephemeris_request(policy, calculate))
}

enum SessionOwnership {
    Standalone(MutexGuard<'static, ()>),
    Scoped(Rc<ReferenceRequestState>),
}

mod reference_cache;
mod reference_workers;
pub use reference_workers::{on_reference_python_worker, ReferenceWorkerPool};

pub struct EphemerisSession {
    ownership: SessionOwnership,
    sidereal_context: SiderealMode,
    explicit_sidereal: bool,
    data_path: PathBuf,
}

impl Drop for EphemerisSession {
    fn drop(&mut self) {
        match &self.ownership {
            SessionOwnership::Standalone(_guard) => {
                // Close while the lock is still held and on the owning thread.
                remember_worker_files(&self.data_path, true);
                unsafe { swe_close() };
                let _ = STANDALONE_SESSION_ACTIVE.try_with(|active| active.set(false));
            }
            SessionOwnership::Scoped(state) => {
                if state.policy == ReferenceEphemerisPolicy::Fresh {
                    remember_worker_files(&self.data_path, true);
                    unsafe { swe_close() };
                    *state.configured_path.borrow_mut() = None;
                }
                state.session_active.set(false);
            }
        }
    }
}

impl EphemerisSession {
    pub fn new(sidereal: Option<SiderealMode>) -> Result<Self, String> {
        let current = REFERENCE_REQUEST.with(|slot| slot.borrow().upgrade());
        let ownership = if let Some(state) = current {
            if !state.open.get() || state.session_active.get() {
                return Err("Ephemeris reference request already has an active session".into());
            }
            SessionOwnership::Scoped(state)
        } else {
            SessionOwnership::Standalone(lock_session())
        };
        let path = match DATA_PATH.get() {
            Some(path) => path.clone(),
            None => default_data_path()?,
        };
        #[cfg(not(target_arch = "wasm32"))]
        if !path.join("sepl_18.se1").is_file() {
            return Err(missing_data_message(&path, "sepl_18.se1"));
        }
        #[cfg(unix)]
        let cpath = {
            use std::os::unix::ffi::OsStrExt;
            CString::new(path.as_os_str().as_bytes())
        }
        .map_err(|_| "Invalid ephemeris data path")?;
        #[cfg(not(unix))]
        let cpath = CString::new(
            path.to_str()
                .ok_or("Invalid ephemeris data path encoding")?,
        )
        .map_err(|_| "Invalid ephemeris data path")?;
        let context = sidereal.unwrap_or(SiderealMode {
            mode: 1,
            t0: 0.0,
            ayan_t0: 0.0,
        });
        let configure_path = match &ownership {
            SessionOwnership::Standalone(_) => true,
            SessionOwnership::Scoped(state) => {
                state.policy == ReferenceEphemerisPolicy::Fresh
                    || state.configured_path.borrow().as_ref() != Some(&path)
            }
        };
        // SAFETY: buffers are NUL terminated, all configuration is guarded for
        // the lifetime of the session, and Swiss copies the supplied path.
        unsafe {
            if configure_path {
                if let SessionOwnership::Scoped(state) = &ownership {
                    *state.configured_path.borrow_mut() = None;
                }
                if xuanyu_swe_set_resource_path(cpath.as_ptr()) != 0 {
                    return Err("Could not configure packaged ephemeris resource path".into());
                }
                // The compatibility layer resolves this bounded alias before
                // I/O, preserving Unicode and paths beyond Swiss's limit.
                swe_set_ephe_path(b"__xuanyu_packaged_ephemeris__\0".as_ptr() as *const c_char);
                if let SessionOwnership::Scoped(state) = &ownership {
                    if state.policy != ReferenceEphemerisPolicy::Fresh {
                        WORKER_FILES.with(|slot| {
                            let mut files = slot.borrow_mut();
                            if let Some(last) = files.as_mut().filter(|last| last.path == path
                                && (last.flatlib_initialized || state.policy == ReferenceEphemerisPolicy::RawWorker)) {
                                if xuanyu_swe_restore_worker_files(last.native.as_ptr()) == 0 {
                                    return;
                                }
                                swe_set_ephe_path(b"__xuanyu_packaged_ephemeris__\0".as_ptr() as *const c_char);
                            }
                            if state.policy == ReferenceEphemerisPolicy::RawWorker {
                                // A fresh raw worker has not opened the Moon
                                // before its first automatic Delta T calculation.
                                swe_close();
                            }
                        });
                    }
                    *state.configured_path.borrow_mut() = Some(path.clone());
                }
            }
            swe_set_sid_mode(context.mode, context.t0, context.ayan_t0);
            swe_set_topo(0.0, 0.0, 0.0);
        }
        match &ownership {
            SessionOwnership::Standalone(_) => STANDALONE_SESSION_ACTIVE.with(|active| active.set(true)),
            SessionOwnership::Scoped(state) => state.session_active.set(true),
        }
        Ok(Self { ownership, sidereal_context: context, explicit_sidereal: sidereal.is_some(), data_path: path })
    }


    // Swiss C FFI calls must happen under the EphemerisSession lock; the
    // original Python swisseph calls these exact functions and buffer sizes.
    pub fn solar_eclipse_search(&self, start: f64, backward: bool, kind: i32) -> Result<(i32, [f64;10]), String> {
        if !start.is_finite() { return Err("Invalid eclipse search date".into()); }
        let mut times=[0.;10]; let mut err=[0 as c_char;256];
        let ret=unsafe{swe_sol_eclipse_when_glob(start,SWIEPH,kind,times.as_mut_ptr(),i32::from(backward),err.as_mut_ptr())};
        if ret<0 || !times.iter().all(|n| n.is_finite()) {
            let why=unsafe{CStr::from_ptr(err.as_ptr())}.to_string_lossy();
            return Err(format!("Swiss solar eclipse search: {why}"));
        }
        Ok((ret,times))
    }
    pub fn solar_eclipse_where(&self, jd: f64) -> Result<(i32, [f64;10], [f64;20]), String> {
        if !jd.is_finite() { return Err("Invalid eclipse date".into()); }
        let mut geo=[0.;10]; let mut attr=[0.;20]; let mut err=[0 as c_char;256];
        let ret=unsafe{swe_sol_eclipse_where(jd,SWIEPH,geo.as_mut_ptr(),attr.as_mut_ptr(),err.as_mut_ptr())};
        if ret<0 || !geo.iter().chain(attr.iter()).all(|n| n.is_finite()) {
            let why=unsafe{CStr::from_ptr(err.as_ptr())}.to_string_lossy();
            return Err(format!("Swiss solar eclipse location: {why}"));
        }
        Ok((ret,geo,attr))
    }
    pub fn solar_eclipse_how(&self, jd: f64, mut geo: [f64;3]) -> Result<(i32, [f64;20]), String> {
        if !jd.is_finite() || !geo.iter().all(|n| n.is_finite()) { return Err("Invalid eclipse location".into()); }
        let mut attr=[0.;20]; let mut err=[0 as c_char;256];
        let ret=unsafe{swe_sol_eclipse_how(jd,SWIEPH,geo.as_mut_ptr(),attr.as_mut_ptr(),err.as_mut_ptr())};
        if ret<0 || !attr.iter().all(|n| n.is_finite()) {
            let why=unsafe{CStr::from_ptr(err.as_ptr())}.to_string_lossy();
            return Err(format!("Swiss local solar eclipse: {why}"));
        }
        Ok((ret,attr))
    }
    /// Independent local-event search, also used to check ground-band boundaries.
    pub fn solar_eclipse_local(&self, start: f64, mut geo: [f64;3]) -> Result<(i32, [f64;10]), String> {
        if !start.is_finite() || !geo.iter().all(|n| n.is_finite()) { return Err("Invalid local eclipse search".into()); }
        let mut times=[0.;10]; let mut attr=[0.;20]; let mut err=[0 as c_char;256];
        let ret=unsafe{swe_sol_eclipse_when_loc(start,SWIEPH,geo.as_mut_ptr(),times.as_mut_ptr(),attr.as_mut_ptr(),0,err.as_mut_ptr())};
        if ret<0 || !times.iter().all(|n| n.is_finite()) {
            let why=unsafe{CStr::from_ptr(err.as_ptr())}.to_string_lossy();
            return Err(format!("Swiss local eclipse search: {why}"));
        }
        Ok((ret,times))
    }
    pub fn eclipse_next(&self, start: f64, lunar: bool) -> Result<(i32, [f64;10]), String> {
        let mut times=[0.;10];let mut err=[0 as c_char;256];
        let ret=unsafe{if lunar {
            swe_lun_eclipse_when(start,SWIEPH,0,times.as_mut_ptr(),0,err.as_mut_ptr())
        }else{
            swe_sol_eclipse_when_glob(start,SWIEPH,0,times.as_mut_ptr(),0,err.as_mut_ptr())
        }};
        if ret<0 || !times[0].is_finite() || times[0]<=start {
            let why=unsafe{CStr::from_ptr(err.as_ptr())}.to_string_lossy();
            return Err(format!("Swiss eclipse search: {why}"));
        }
        Ok((ret,times))
    }
    pub fn eclipse_magnitude(&self,jd:f64,lunar:bool)->Result<f64,String>{
        let mut geo=[0.;10];let mut attr=[0.;20];let mut err=[0 as c_char;256];
        let ret=unsafe{if lunar{
            swe_lun_eclipse_how(jd,SWIEPH,geo.as_mut_ptr(),attr.as_mut_ptr(),err.as_mut_ptr())
        }else{
            swe_sol_eclipse_where(jd,SWIEPH,geo.as_mut_ptr(),attr.as_mut_ptr(),err.as_mut_ptr())
        }};
        if ret<0 || !attr[0].is_finite(){
            let why=unsafe{CStr::from_ptr(err.as_ptr())}.to_string_lossy();
            return Err(format!("Swiss eclipse magnitude: {why}"));
        }
        Ok(attr[0])
    }
    pub fn rise_set_transit(&self,jd:f64,body:i32,mode:i32,geo:[f64;3])->Result<f64,String>{
        self.rise_set_transit_with_atmosphere(jd,body,mode,geo,0.,0.)
    }
    /// Calculate a rise, set or transit using explicitly supplied atmosphere.
    pub fn rise_set_transit_with_atmosphere(&self,jd:f64,body:i32,mode:i32,geo:[f64;3],pressure:f64,temperature:f64)->Result<f64,String>{
        let mut geo=geo;let mut ret=[0.;10];let mut err=[0 as c_char;256];
        let status=unsafe{swe_rise_trans(jd,body,std::ptr::null_mut(),SWIEPH,mode,
          geo.as_mut_ptr(),pressure,temperature,ret.as_mut_ptr(),err.as_mut_ptr())};
        if status<0 || !ret[0].is_finite(){
            let why=unsafe{CStr::from_ptr(err.as_ptr())}.to_string_lossy();
            return Err(format!("Swiss rise/set: {why}"));
        }
        Ok(ret[0])
    }
    /// Windows original calc_heliacal calls Swiss heliacal_ut with
    /// SWIEPH | HELFLAG_HIGH_PRECISION, the original atmosphere,
    /// observer eyesight and geographic inputs, not rising-time proxies.
    /// Call under the EphemerisSession C-configuration lock.
    pub fn heliacal_visibility(
        &self, jd:f64, geo:[f64;3], atmo:[f64;4], observer:[f64;6],
        body:&str, event:i32
    )->Result<[f64;3],String>{
        if !["Mercury","Venus","Mars","Jupiter","Saturn"].contains(&body){
            return Err(format!("Not an original naked-eye heliacal planet: {body}"));
        }
        if event!=1 && event!=2{
            return Err("Heliacal event must be rising=1 or setting=2".into());
        }
        self.heliacal_event(jd,geo,atmo,observer,body,event,SWIEPH|256)
    }
    /// Explicit flags and all four naked-eye visibility events. Morning last
    /// and evening first apply only to Mercury and Venus. The caller holds
    /// the same Swiss configuration lock as every other session operation.
    pub fn heliacal_event(&self, jd:f64, geo:[f64;3], atmo:[f64;4], observer:[f64;6],
        body:&str, event:i32, flags:i32)->Result<[f64;3],String>{
        if !["Mercury","Venus","Mars","Jupiter","Saturn"].contains(&body){
            return Err(format!("Not an original naked-eye heliacal planet: {body}"));
        }
        if !(1..=4).contains(&event) || (event>2 && body!="Mercury" && body!="Venus") {
            return Err("Unsupported heliacal event for this planet".into());
        }
        if !jd.is_finite() || geo.iter().chain(atmo.iter()).chain(observer.iter()).any(|n|!n.is_finite())
            || geo[0].abs()>180. || geo[1].abs()>90. {
            return Err("Invalid heliacal observer or time".into());
        }
        let name=CString::new(body).map_err(|_|"Invalid Swiss planet name")?;
        let mut name=name.into_bytes_with_nul().into_iter()
            .map(|c|c as c_char).collect::<Vec<_>>();
        let mut geo=geo;let mut atmo=atmo;let mut obs=observer;
        let mut ret=[0.;50];let mut err=[0 as c_char;256];
        let status=unsafe{swe_heliacal_ut(jd,geo.as_mut_ptr(),atmo.as_mut_ptr(),
            obs.as_mut_ptr(),name.as_mut_ptr(),event,flags,
            ret.as_mut_ptr(),err.as_mut_ptr())};
        if status<0 || !ret[0].is_finite() || ret[0]<=jd{
            let msg=unsafe{CStr::from_ptr(err.as_ptr())}.to_string_lossy();
            return Err(if msg.is_empty(){"Swiss heliacal search failed".into()}
                else{msg.to_string()});
        }
        Ok([ret[0],ret[1],ret[2]])
    }
    pub fn phase_phenomena(&self,jd:f64,body:i32)->Result<[f64;5],String>{
        let mut attr=[0.;20];let mut err=[0 as c_char;256];
        let status=unsafe{swe_pheno_ut(jd,body,SWIEPH,attr.as_mut_ptr(),err.as_mut_ptr())};
        if status<0||attr[..5].iter().any(|x|!x.is_finite()){
            let why=unsafe{CStr::from_ptr(err.as_ptr())}.to_string_lossy();
            return Err(format!("Swiss phenomenon: {why}"));
        }
        Ok([attr[0],attr[1],attr[2],attr[3],attr[4]])
    }
    pub fn set_topocentric(&self, lon: f64, lat: f64, altitude: f64) {
        unsafe { swe_set_topo(lon, lat, altitude) }
    }

    /// Source flatlib with XUANYU_EPHE_PATH_FASTPATH=0 restores the path before
    /// every call. Adjacent .se1 blocks overlap near their year boundaries; an
    /// already-open neighbour otherwise makes the same JD depend on call history.
    /// Western contract paths opt into this deterministic source convention.
    pub fn planet_fresh(&self, jd: f64, body: i32, flags: i32) -> Result<[f64; 6], String> {
        unsafe {
            swe_set_ephe_path(b"__xuanyu_packaged_ephemeris__\0".as_ptr() as *const c_char);
        }
        self.planet(jd, body, flags)
    }

    /// Whether this session currently belongs to an open Fast reference scope.
    pub fn reference_fast(&self) -> bool {
        matches!(&self.ownership, SessionOwnership::Scoped(state)
            if state.open.get() && state.policy == ReferenceEphemerisPolicy::Fast)
    }

    /// Follow the active reference request policy. With no scope, retain the
    /// existing per-call reset used by direct and legacy calculations.
    pub fn planet_source(&self, jd: f64, body: i32, flags: i32) -> Result<[f64; 6], String> {
        if self.reference_fast() {
            self.planet(jd, body, flags)
        } else {
            self.planet_fresh(jd, body, flags)
        }
    }

    pub fn planet(&self, jd: f64, body: i32, flags: i32) -> Result<[f64; 6], String> {
        let mut result = [0.0; 6];
        let mut error = [0 as c_char; 256];
        let returned =
            unsafe { swe_calc_ut(jd, body, flags, result.as_mut_ptr(), error.as_mut_ptr()) };
        if returned < 0 || result.iter().any(|v| !v.is_finite()) {
            let message = unsafe { CStr::from_ptr(error.as_ptr()) }.to_string_lossy();
            return Err(format!("Swiss Ephemeris body {body}: {message}"));
        }
        if flags & SWIEPH != 0 && returned & SWIEPH == 0 {
            return Err(format!(
                "Swiss ephemeris data unavailable for body {body} at JD {jd}; fallback rejected"
            ));
        }
        Ok(result)
    }

    /// Swiss planet-centred calculations take TT, while callers and the
    /// reference chart3d interface supply UT. The same locked session owns
    /// the delta-T conversion and the subsequent native call.
    pub fn planet_centered(&self, jd_ut: f64, body: i32, center: i32, flags: i32) -> Result<[f64; 6], String> {
        let mut result = [0.0; 6];
        let mut error = [0 as c_char; 256];
        let jd_et = jd_ut + unsafe { swe_deltat(jd_ut) };
        let returned = unsafe { swe_calc_pctr(jd_et, body, center, flags, result.as_mut_ptr(), error.as_mut_ptr()) };
        if returned < 0 || result.iter().any(|value| !value.is_finite()) {
            let message = unsafe { CStr::from_ptr(error.as_ptr()) }.to_string_lossy();
            return Err(format!("Swiss Ephemeris body {body} around {center}: {message}"));
        }
        Ok(result)
    }

    /// Execute a source-specific Swiss sidereal call under an alternate
    /// sidereal mode, preserving the surrounding session. The original
    /// Windows PD _coreTrueNodeBaseLons explicitly sets Lahiri before
    /// calculating TRUE_NODE, even if the natal zodiac used another mode.
    /// The global mutex is already held, so this temporary switch cannot
    /// race other Swiss requests. Always restore, including on errors.
    pub fn planet_in_sidereal_mode(&self,jd:f64,body:i32,flags:i32,override_mode:SiderealMode)
        -> Result<[f64;6],String>{
        unsafe { swe_set_sid_mode(override_mode.mode,override_mode.t0,override_mode.ayan_t0); }
        let result=self.planet(jd,body,flags);
        unsafe { swe_set_sid_mode(self.sidereal_context.mode,self.sidereal_context.t0,self.sidereal_context.ayan_t0); }
        result
    }

    /// The same explicit source file reset as [`Self::planet_fresh`], for
    /// fixed-star calls made after an earlier epoch in the same Western session.
    pub fn fixed_star_fresh(&self, jd: f64, star: &str, flags: i32) -> Result<[f64; 6], String> {
        unsafe {
            swe_set_ephe_path(b"__xuanyu_packaged_ephemeris__\0".as_ptr() as *const c_char);
        }
        self.fixed_star(jd, star, flags)
    }

    /// Follow the active reference request policy, retaining fresh behavior
    /// outside a scope.
    pub fn fixed_star_source(&self, jd: f64, star: &str, flags: i32) -> Result<[f64; 6], String> {
        if self.reference_fast() {
            self.fixed_star(jd, star, flags)
        } else {
            self.fixed_star_fresh(jd, star, flags)
        }
    }

    /// True epoch fixed star (Swiss fixstar_ut, original flatlib).
    /// No static J2000 constant or longitude-only replacement.
    pub fn fixed_star(&self, jd: f64, star: &str, flags: i32)
        -> Result<[f64;6], String>
    {
        let input=CString::new(star)
            .map_err(|_|"Invalid fixed star name".to_string())?;
        let mut name=[0 as c_char;256];
        for (i,byte) in input.as_bytes().iter().enumerate() {
            if i>=name.len()-1 {return Err("Fixed star name too long".into());}
            name[i]=*byte as c_char;
        }
        let mut result=[0.0;6];
        let mut error=[0 as c_char;256];
        let code=unsafe{swe_fixstar_ut(name.as_mut_ptr(),jd,flags,
            result.as_mut_ptr(),error.as_mut_ptr())};
        if code<0||result.iter().any(|v|!v.is_finite()){
            let reason=unsafe{CStr::from_ptr(error.as_ptr())}.to_string_lossy();
            return Err(format!("Swiss fixed star {star}: {reason}"));
        }
        if flags & SWIEPH!=0 && code & SWIEPH==0{
            return Err(format!("Swiss fixed star {star} unavailable from bundled ephemeris"));
        }
        Ok(result)
    }

    /// True epoch position from the Swiss `fixstar2_ut` catalogue.
    pub fn fixed_star2(&self, jd: f64, star: &str, flags: i32) -> Result<[f64; 6], String> {
        let input = CString::new(star).map_err(|_| "Invalid fixed star name".to_string())?;
        let mut name = [0 as c_char; 256];
        for (i, byte) in input.as_bytes().iter().enumerate() {
            if i >= name.len() - 1 { return Err("Fixed star name too long".into()); }
            name[i] = *byte as c_char;
        }
        let mut result = [0.0; 6];
        let mut error = [0 as c_char; 256];
        let code = unsafe { swe_fixstar2_ut(name.as_mut_ptr(), jd, flags, result.as_mut_ptr(), error.as_mut_ptr()) };
        if code < 0 || result.iter().any(|v| !v.is_finite()) {
            let reason = unsafe { CStr::from_ptr(error.as_ptr()) }.to_string_lossy();
            return Err(format!("Swiss fixed star2 {star}: {reason}"));
        }
        Ok(result)
    }

    /// TT-epoch fixed star (`swe_fixstar`)，与 `swe_fixstar_ut` 同签名。
    /// 纯新增：`fixed_star()` 的既有 UT 行为与签名保持不变。
    pub fn fixed_star_tt(&self, jd: f64, star: &str, flags: i32) -> Result<[f64; 6], String> {
        let input = CString::new(star).map_err(|_| "Invalid fixed star name".to_string())?;
        let mut name = [0 as c_char; 256];
        for (i, byte) in input.as_bytes().iter().enumerate() {
            if i >= name.len() - 1 {
                return Err("Fixed star name too long".into());
            }
            name[i] = *byte as c_char;
        }
        let mut result = [0.0; 6];
        let mut error = [0 as c_char; 256];
        let code = unsafe {
            swe_fixstar(name.as_mut_ptr(), jd, flags, result.as_mut_ptr(), error.as_mut_ptr())
        };
        if code < 0 || result.iter().any(|v| !v.is_finite()) {
            let reason = unsafe { CStr::from_ptr(error.as_ptr()) }.to_string_lossy();
            return Err(format!("Swiss fixed star (TT) {star}: {reason}"));
        }
        Ok(result)
    }

    /// Swiss `swe_fixstar_mag`：返回 `(星等, Swiss 解析名)`（源表口径，非倒推）。
    pub fn fixstar_mag(&self, star: &str) -> Result<(f64, String), String> {
        // `swe_fixstar_mag` reads a pure static table entry from `fixstars.cat` independent of JD.
        // Memoize hits per process/worker (cleared on ephemeris_memory_reset) so astrology charts
        // do not re-scan fixstars.cat dozens of times per calculation.
        if let Ok(cache) = fixstar_mag_cache().lock() {
            if let Some(cached) = cache.get(star) {
                return Ok(cached.clone());
            }
        }
        let input = CString::new(star).map_err(|_| "Invalid fixed star name".to_string())?;
        let mut name = [0 as c_char; 256];
        for (i, byte) in input.as_bytes().iter().enumerate() {
            if i >= name.len() - 1 {
                return Err("Fixed star name too long".into());
            }
            name[i] = *byte as c_char;
        }
        let mut mag = 0.0 as c_double;
        let mut error = [0 as c_char; 256];
        let code = unsafe { swe_fixstar_mag(name.as_mut_ptr(), &mut mag, error.as_mut_ptr()) };
        if code < 0 || !mag.is_finite() {
            let reason = unsafe { CStr::from_ptr(error.as_ptr()) }.to_string_lossy();
            return Err(format!("Swiss fixstar_mag {star}: {reason}"));
        }
        let resolved = unsafe { CStr::from_ptr(name.as_ptr()) }.to_string_lossy().to_string();
        let entry = (mag, resolved);
        if let Ok(mut cache) = fixstar_mag_cache().lock() {
            if cache.len() < 2048 {
                cache.insert(star.to_owned(), entry.clone());
            }
        }
        Ok(entry)
    }

    /// Continuous Swiss native mundane house position, 1..13, without a
    /// fabricated degree-to-house approximation. Must hold a live session.
    pub fn house_position(
        &self,
        armc: f64,
        geo_lat: f64,
        obliquity: f64,
        lon: f64,
        lat: f64,
        system: u8,
    ) -> Result<f64, String> {
        let input = [lon, lat];
        let mut err = [0 as c_char; 256];
        let hp = unsafe {
            swe_house_pos(
                armc,
                geo_lat,
                obliquity,
                system as c_int,
                input.as_ptr(),
                err.as_mut_ptr(),
            )
        };
        if !hp.is_finite() || hp <= 0.0 {
            let reason = unsafe { CStr::from_ptr(err.as_ptr()) }.to_string_lossy();
            return Err(format!("Swiss house_pos {system} invalid: {reason}"));
        }
        Ok(hp)
    }

    pub fn houses(
        &self,
        jd: f64,
        lat: f64,
        lon: f64,
        code: u8,
        flags: i32,
    ) -> Result<HousePositions, String> {
        // 37 slots also make the FFI safe if a future caller uses Gauquelin G.
        let mut raw_cusps = [0.0; 37];
        let mut angles = [0.0; 10];
        let status = unsafe {
            swe_houses_ex(
                jd,
                flags,
                lat,
                lon,
                code as c_int,
                raw_cusps.as_mut_ptr(),
                angles.as_mut_ptr(),
            )
        };
        let mut fallback = None;
        if status < 0 {
            let status = unsafe {
                swe_houses_ex(
                    jd,
                    flags,
                    lat,
                    lon,
                    b'O' as c_int,
                    raw_cusps.as_mut_ptr(),
                    angles.as_mut_ptr(),
                )
            };
            if status < 0 {
                return Err(
                    "Swiss Ephemeris could not calculate houses or Porphyry fallback".to_string(),
                );
            }
            fallback = Some("Porphyry");
        }
        let effective_code = if fallback.is_some() { b'O' } else { code };
        let half = if flags & 8192 != 0 { std::f64::consts::PI } else { 180.0 };
        let polar_mc = upper_meridian(&mut angles, lat, effective_code, half, |other| {
            let mut scratch_cusps = [0.0; 37];
            let mut scratch_angles = [0.0; 10];
            let result = unsafe { swe_houses_ex(jd, flags, lat, lon, other as c_int,
                scratch_cusps.as_mut_ptr(), scratch_angles.as_mut_ptr()) };
            (result >= 0).then_some(scratch_angles)
        });
        let mut cusps = [0.0; 12];
        cusps.copy_from_slice(&raw_cusps[1..13]);
        Ok(HousePositions {
            cusps,
            angles,
            fallback,
            polar_mc,
        })
    }

    /// Swiss actual houses_armc used by Windows perpredict.py
    /// _pdChartBuildAnglesAndHouses. Arc drives RAMC rather than moving JD.
    pub fn houses_armc(&self, armc: f64, latitude: f64,
        obliquity: f64, code: u8) -> Result<HousePositions, String> {
        if !armc.is_finite() || !latitude.is_finite()
            || latitude.abs()>90. || !obliquity.is_finite() {
            return Err("Invalid directed RAMC/latitude/obliquity".into());
        }
        let mut raw_cusps=[0.0;37];
        let mut angles=[0.0;10];
        let status=unsafe{ swe_houses_armc(
            armc.rem_euclid(360.),latitude,obliquity,
            code as c_int,raw_cusps.as_mut_ptr(),angles.as_mut_ptr()) };
        let mut fallback=None;
        if status < 0 {
            let retry=unsafe{ swe_houses_armc(
                armc.rem_euclid(360.),latitude,obliquity,
                b'O' as c_int,raw_cusps.as_mut_ptr(),angles.as_mut_ptr()) };
            if retry < 0 { return Err("Swiss houses_armc and Porphyry fallback failed".into());}
            fallback=Some("Porphyry");
        }
        if raw_cusps[1..13].iter().any(|v|!v.is_finite()) ||
            angles[..4].iter().any(|v|!v.is_finite()) {
            return Err("Swiss houses_armc returned invalid coordinates".into());
        }
        let effective_code = if fallback.is_some() { b'O' } else { code };
        let polar_mc = upper_meridian(&mut angles, latitude, effective_code, 180.0, |other| {
            let mut scratch_cusps = [0.0; 37];
            let mut scratch_angles = [0.0; 10];
            let result = unsafe { swe_houses_armc(armc.rem_euclid(360.), latitude, obliquity,
                other as c_int, scratch_cusps.as_mut_ptr(), scratch_angles.as_mut_ptr()) };
            (result >= 0).then_some(scratch_angles)
        });
        let mut cusps=[0.0;12];
        cusps.copy_from_slice(&raw_cusps[1..13]);
        Ok(HousePositions{cusps,angles,fallback,polar_mc})
    }

    /// Raw Swiss ARMC houses, including its polar MC convention. Transform
    /// charts use this distinct convention and may need solar declination.
    pub fn transform_houses_armc(&self, armc: f64, latitude: f64, eps: f64,
        code: u8, sun_declination: f64) -> Result<HousePositions, String> {
        if [armc, latitude, eps, sun_declination].iter().any(|n| !n.is_finite())
            || latitude.abs() > 90. { return Err("Invalid transform house coordinates".into()); }
        let mut raw = [0.; 37];
        let mut angles = [0.; 10];
        angles[9] = sun_declination;
        let status = unsafe { swe_houses_armc(armc, latitude, eps, code as c_int,
            raw.as_mut_ptr(), angles.as_mut_ptr()) };
        let fallback = if status < 0 {
            let status = unsafe { swe_houses_armc(armc, latitude, eps, b'O' as c_int,
                raw.as_mut_ptr(), angles.as_mut_ptr()) };
            if status < 0 { return Err("Swiss transform houses failed".into()); }
            Some("Porphyry")
        } else { None };
        if raw[1..13].iter().chain(angles[..4].iter()).any(|n| !n.is_finite()) {
            return Err("Swiss transform houses returned invalid coordinates".into());
        }
        let mut cusps = [0.; 12];
        cusps.copy_from_slice(&raw[1..13]);
        Ok(HousePositions { cusps, angles, fallback, polar_mc: false })
    }

    /// Mean/osculating nodes and apsides under this session's Swiss lock.
    pub fn nodes_apsides(&self, jd: f64, body: i32, flags: i32, method: i32)
        -> Result<[[f64; 6]; 4], String> {
        if !jd.is_finite() { return Err("Invalid nodes/apsides date".into()); }
        let mut rows = [[0.; 6]; 4];
        let mut error = [0 as c_char; 256];
        let status = unsafe { swe_nod_aps_ut(jd, body, flags, method,
            rows[0].as_mut_ptr(), rows[1].as_mut_ptr(), rows[2].as_mut_ptr(),
            rows[3].as_mut_ptr(), error.as_mut_ptr()) };
        if status < 0 {
            return Err(unsafe { CStr::from_ptr(error.as_ptr()) }.to_string_lossy().into_owned());
        }
        if rows.iter().flatten().any(|n| !n.is_finite()) {
            return Err("Swiss nodes/apsides returned invalid coordinates".into());
        }
        Ok(rows)
    }

    /// First subsequent geocentric solar crossing, with Swiss's native search.
    pub fn solar_crossing(&self, target: f64, start: f64, flags: i32) -> Result<f64, String> {
        if !target.is_finite() || !start.is_finite() { return Err("Invalid solar crossing".into()); }
        let mut error = [0 as c_char; 256];
        let result = unsafe { swe_solcross_ut(target, start, flags, error.as_mut_ptr()) };
        if !result.is_finite() || result < start {
            return Err(unsafe { CStr::from_ptr(error.as_ptr()) }.to_string_lossy().into_owned());
        }
        Ok(result)
    }

    pub fn ayanamsa(&self, jd: f64) -> f64 {
        unsafe { swe_get_ayanamsa_ut(jd) }
    }

    /// Ayanamsa including nutation, matching the offset applied by Swiss to
    /// apparent sidereal ecliptic longitudes. Call while the session owns the
    /// configured sidereal mode and Swiss global-state lock.
    pub fn apparent_ayanamsa(&self, jd: f64, flags: i32) -> Result<f64, String> {
        let mut value = 0.0;
        let mut error = [0 as c_char; 256];
        let status = unsafe { swe_get_ayanamsa_ex_ut(jd, flags | SIDEREAL, &mut value, error.as_mut_ptr()) };
        if status < 0 || !value.is_finite() {
            let message = unsafe { CStr::from_ptr(error.as_ptr()) }.to_string_lossy();
            return Err(format!("Swiss apparent ayanamsa: {message}"));
        }
        Ok(value)
    }

    pub fn ayanamsa_in_sidereal_mode(&self, jd:f64, mode:SiderealMode) -> f64 {
        unsafe { swe_set_sid_mode(mode.mode,mode.t0,mode.ayan_t0); }
        let value=self.ayanamsa(jd);
        unsafe { swe_set_sid_mode(self.sidereal_context.mode,self.sidereal_context.t0,self.sidereal_context.ayan_t0); }
        value
    }
    /// Swiss Delta-T in days, protected by the active ephemeris session.
    /// Windows original flatlib.datetime.sweJdnDate -> Swiss UT1 to UTC,
    /// including leap-second tables. Reverse Julian day alone loses ~1 s.
    pub fn ut1_to_utc(&self, jd: f64, gregorian: bool) -> (i32, u32, u32, u32, u32, f64) {
        let mut y = 0;
        let mut m = 0;
        let mut d = 0;
        let mut h = 0;
        let mut minute = 0;
        let mut sec = 0.0;
        unsafe {
            swe_jdut1_to_utc(
                jd,
                i32::from(gregorian),
                &mut y,
                &mut m,
                &mut d,
                &mut h,
                &mut minute,
                &mut sec,
            );
        }
        (y, m as u32, d as u32, h as u32, minute as u32, sec)
    }

    pub fn delta_t_days(&self, jd: f64) -> f64 {
        unsafe { swe_deltat(jd) }
    }

    pub fn sidereal_time(&self, jd: f64) -> f64 {
        unsafe { swe_sidtime(jd) * 15.0 }
    }

    pub fn transform_coordinates(&self, lon: f64, lat: f64, obliquity: f64) -> [f64; 3] {
        let input = [lon, lat, 1.0];
        let mut output = [0.0; 3];
        unsafe { swe_cotrans(input.as_ptr(), output.as_mut_ptr(), obliquity) };
        output
    }

    /// Exact solar horizontal atmosphere in original seven-body election scanner.
    pub fn horizontal_qizheng_election(
        &self,
        jd: f64,
        longitude: f64,
        latitude: f64,
        altitude: f64,
        lon: f64,
        lat: f64,
    ) -> [f64; 3] {
        let geo = [longitude, latitude, altitude];
        let input = [lon, lat, 0.0];
        let mut output = [0.0; 3];
        unsafe {
            swe_azalt(
                jd,
                0,
                geo.as_ptr(),
                1013.25,
                15.0,
                input.as_ptr(),
                output.as_mut_ptr(),
            )
        };
        output
    }

    /// Horizontal coordinates at flatlib.chart.Chart's default observer height.
    /// Height affects apparent altitude for objects just below the horizon.
    pub fn flatlib_chart_horizontal(
        &self,
        jd: f64,
        longitude: f64,
        latitude: f64,
        lon: f64,
        lat: f64,
    ) -> [f64; 3] {
        self.horizontal(jd, longitude, latitude, 150.0, lon, lat)
    }

    pub fn horizontal(
        &self,
        jd: f64,
        longitude: f64,
        latitude: f64,
        altitude: f64,
        lon: f64,
        lat: f64,
    ) -> [f64; 3] {
        let geo = [longitude, latitude, altitude];
        let input = [lon, lat, 0.0];
        let mut output = [0.0; 3];
        // Reference flatlib uses ECL2HOR, 1000 hPa and 20 Celsius.
        unsafe {
            swe_azalt(
                jd,
                0,
                geo.as_ptr(),
                1000.0,
                20.0,
                input.as_ptr(),
                output.as_mut_ptr(),
            )
        };
        output
    }
}

pub fn julian_day(year: i32, month: u32, day: u32, hour: f64, gregorian: bool) -> f64 {
    // Julian-day routines are pure and have no Swiss session state.
    unsafe { swe_julday(year, month as i32, day as i32, hour, i32::from(gregorian)) }
}

/// `swe_jdut1_to_utc`（Swiss UT1→UTC）的**无会话**入口。
///
/// 与 `EphemerisSession::ut1_to_utc` 是同一个 C 函数、同一结果；区别只在于这里不持有
/// 进程级 `SESSION_LOCK`、也不要求星历数据文件（该函数只依赖内置 leap-second/ΔT 表，
/// 不读 `.se1`、不修改会话配置）。供**纯算术模块**复刻 flatlib `Datetime.toCNString`
/// 使用（例：`xuanyu-western/western_time_lords` 的日期串），避免为了一次日历换算
/// 去建会话（会与调用方已持有的会话互锁）。
///
/// 语义：输入 UT1 儒略日，返回 UTC 民用历分量 `(year, month, day, hour, minute, second)`，
/// 其中 `second` 是保留小数的 f64（flatlib 用 `'%02d' % sec` **截断**）。
pub fn ut1_to_utc_no_session(jd: f64, gregorian: bool) -> (i32, u32, u32, u32, u32, f64) {
    // SAFETY: swe_jdut1_to_utc only reads internal static tables and writes the
    // caller-provided out-parameters; it never touches session configuration.
    let mut year = 0;
    let mut month = 0;
    let mut day = 0;
    let mut hour = 0;
    let mut minute = 0;
    let mut second = 0.0;
    unsafe {
        swe_jdut1_to_utc(
            jd,
            i32::from(gregorian),
            &mut year,
            &mut month,
            &mut day,
            &mut hour,
            &mut minute,
            &mut second,
        );
    }
    (
        year,
        month as u32,
        day as u32,
        hour as u32,
        minute as u32,
        second,
    )
}

pub fn reverse_julian_day(jd: f64, gregorian: bool) -> (i32, u32, u32, f64) {
    let (mut year, mut month, mut day, mut hour) = (0, 0, 0, 0.0);
    unsafe {
        swe_revjul(
            jd,
            i32::from(gregorian),
            &mut year,
            &mut month,
            &mut day,
            &mut hour,
        )
    };
    (year, month as u32, day as u32, hour)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn packaged_data_path_resolves_in_source_tree() {
        let path = default_data_path().expect("source-tree ephemeris data");
        assert!(path.join("sepl_18.se1").is_file());
        assert!(path.join("semo_18.se1").is_file());
    }

    // 不用 std::env::temp_dir()：本机 shell 把 TEMP/TMP 指向 MSYS 的 /tmp，
    // Windows 上无法创建该路径（PermissionDenied）。target/ 已被 .gitignore 忽略。
    fn scratch_data_dir(label: &str, files: &[&str]) -> PathBuf {
        let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../target/ephe-test-data")
            .join(format!("{label}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("scratch data dir");
        for name in files {
            std::fs::write(dir.join(name), b"stub").expect("scratch data file");
        }
        dir
    }

#[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn data_path_accepts_a_complete_data_set() {
        let dir = scratch_data_dir("complete", &["sepl_18.se1", "semo_18.se1", "fixstars.cat"]);
        let resolved = validate_data_path(dir.clone()).expect("complete data set");
        assert_eq!(resolved, dir.canonicalize().expect("canonical scratch dir"));
        let _ = std::fs::remove_dir_all(&dir);
    }

#[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn data_path_rejects_a_data_set_without_the_fixed_star_catalog() {
        let dir = scratch_data_dir("no-fixstars", &["sepl_18.se1", "semo_18.se1"]);
        let error = validate_data_path(dir.clone()).expect_err("fixstars.cat is required");
        assert!(error.contains("fixstars.cat"), "unexpected message: {error}");
        assert!(error.contains(&dir.display().to_string()), "path missing from: {error}");
        let _ = std::fs::remove_dir_all(&dir);
    }

#[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn data_path_rejects_a_data_set_without_the_moon_segment() {
        let dir = scratch_data_dir("no-semo", &["sepl_18.se1", "fixstars.cat"]);
        let error = validate_data_path(dir.clone()).expect_err("semo_18.se1 is required");
        assert!(error.contains("semo_18.se1"), "unexpected message: {error}");
        assert!(error.contains("0.970"), "missing precision note: {error}");
        let _ = std::fs::remove_dir_all(&dir);
    }

#[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn data_path_rejects_a_data_set_without_the_planetary_segment() {
        let dir = scratch_data_dir("no-sepl", &["semo_18.se1", "fixstars.cat"]);
        let error = validate_data_path(dir).expect_err("sepl_18.se1 is required");
        assert!(error.contains("sepl_18.se1"), "unexpected message: {error}");
    }

    #[test]
    fn session_computes_sun_from_packaged_data() {
        // Deliberately do not call set_data_path here: this also covers the
        // source-tree fallback used by BFF tests on a developer machine.
        let session = EphemerisSession::new(None).expect("session");
        let sun = session
            .planet(2451545.0, 0, SWIEPH | SPEED)
            .expect("sun position");
        assert!(sun[0].is_finite());
        assert!((0.0..360.0).contains(&sun[0]));
    }

    #[cfg(windows)]
    #[test]
    fn short_lived_threads_release_ephemeris_files() {
        // Each test or short-lived worker runs Swiss Ephemeris in thread-local
        // storage. Hundreds of completed sessions must not exhaust CRT files.
        for index in 0..600 {
            std::thread::spawn(move || {
                let session = EphemerisSession::new(None).expect("session");
                for body in [0, 1] {
                    session.planet(2451545.0, body, SWIEPH | SPEED)
                        .unwrap_or_else(|error| panic!("thread {index}, body {body}: {error}"));
                }
            }).join().expect("thread completed");
        }
    }

    // Run lock-lifecycle regressions in their own process. A broken
    // implementation could otherwise deadlock the whole Rust test runner.
    #[cfg(not(target_arch = "wasm32"))]
    fn reference_request_child(test_name: &str, run: impl FnOnce()) {
        use std::io::Read;
        use std::process::{Command, Stdio};
        use std::time::{Duration, Instant};

        fn capture(mut pipe: impl Read) -> String {
            const LIMIT: usize = 64 * 1024;
            let mut saved = Vec::new();
            let mut buffer = [0_u8; 4096];
            let mut truncated = false;
            loop {
                match pipe.read(&mut buffer) {
                    Ok(0) => break,
                    Ok(size) => {
                        let keep = size.min(LIMIT.saturating_sub(saved.len()));
                        saved.extend_from_slice(&buffer[..keep]);
                        truncated |= keep < size;
                    }
                    Err(error) => {
                        return format!("{}\n[output read failed: {error}]", String::from_utf8_lossy(&saved));
                    }
                }
            }
            let mut output = String::from_utf8_lossy(&saved).into_owned();
            if truncated { output.push_str("\n[output truncated]"); }
            output
        }

        const CHILD_KEY: &str = "XUANYU_EPHE_REQUEST_TEST_CHILD";
        if std::env::var(CHILD_KEY).as_deref() == Ok(test_name) {
            run();
            return;
        }
        let mut child = Command::new(std::env::current_exe().expect("test executable"))
            .args(["--exact", &format!("tests::{test_name}"), "--nocapture"])
            .env(CHILD_KEY, test_name)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .expect("spawn isolated lifecycle test");
        let stdout = child.stdout.take().expect("child stdout");
        let stderr = child.stderr.take().expect("child stderr");
        let stdout_reader = std::thread::spawn(move || capture(stdout));
        let stderr_reader = std::thread::spawn(move || capture(stderr));
        let deadline = Instant::now() + Duration::from_secs(20);
        let (status, timed_out) = loop {
            if let Some(status) = child.try_wait().expect("poll lifecycle test") {
                break (status, false);
            }
            if Instant::now() >= deadline {
                child.kill().expect("stop deadlocked lifecycle test");
                break (child.wait().expect("reap deadlocked lifecycle test"), true);
            }
            std::thread::sleep(Duration::from_millis(10));
        };
        let stdout = stdout_reader.join().expect("read child stdout");
        let stderr = stderr_reader.join().expect("read child stderr");
        assert!(!timed_out && status.success(),
            "isolated {test_name} failed or timed out ({status}, timeout={timed_out})\nstdout:\n{stdout}\nstderr:\n{stderr}");
    }

    // Swiss exposes the file in its current Moon slot. Inspect it while the
    // request lock is held to distinguish an actual reset from a no-op path
    // check, even where both paths happen to yield equal floating-point values.
    #[cfg(not(target_arch = "wasm32"))]
    fn current_moon_file() -> Option<String> {
        let (mut start, mut end, mut denum) = (0.0, 0.0, 0);
        let ptr = unsafe { swe_get_current_file_data(1, &mut start, &mut end, &mut denum) };
        (!ptr.is_null()).then(|| unsafe { CStr::from_ptr(ptr) }.to_string_lossy().into_owned())
    }

    #[test]
    fn reference_fastpath_switch_uses_flatlib_spellings() {
        use ReferenceEphemerisPolicy::{Fast, Fresh};
        for (value, expected) in [
            (None, Fast), (Some(""), Fast), (Some("1"), Fast), (Some("true"), Fast),
            (Some(" off "), Fast), (Some("other"), Fast), (Some("0"), Fresh),
            (Some("fALse"), Fresh), (Some("NO"), Fresh), (Some("OfF"), Fresh),
        ] {
            assert_eq!(ReferenceEphemerisPolicy::from_fastpath_value(value), expected, "{value:?}");
        }
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn reference_ephemeris_request_reads_the_host_switch_once() {
        reference_request_child("reference_ephemeris_request_reads_the_host_switch_once", || {
            std::env::set_var("XUANYU_EPHE_PATH_FASTPATH", "OfF");
            let policy = ReferenceEphemerisPolicy::configured();
            assert_eq!(policy, ReferenceEphemerisPolicy::Fresh);
            std::env::set_var("XUANYU_EPHE_PATH_FASTPATH", "1");
            assert_eq!(ReferenceEphemerisPolicy::configured(), policy);
            with_reference_ephemeris_request(policy, || {
                assert!(!EphemerisSession::new(None)?.reference_fast());
                Ok(())
            }).expect("configured reference session");
        });
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn raw_swiss_first_read_belongs_to_the_worker_that_opened_the_moon_file() {
        use ReferenceEphemerisPolicy::RawWorker;
        const JD: f64 = 1_611_946.3420486113;
        fn raw_sun() -> f64 {
            with_reference_ephemeris_request(RawWorker, || {
                let session = EphemerisSession::new(None)?;
                Ok(session.planet(JD, 0, SWIEPH | SPEED)?[0])
            }).expect("raw solar longitude")
        }
        reference_request_child("raw_swiss_first_read_belongs_to_the_worker_that_opened_the_moon_file", || {
            with_reference_ephemeris_request(RawWorker, || {
                let _session = EphemerisSession::new(None)?;
                assert!(current_moon_file().is_none());
                Ok(())
            }).unwrap();
            let first = raw_sun();
            let repeated = raw_sun();
            assert_ne!(first, repeated);
            let other_first = std::thread::spawn(raw_sun).join().unwrap();
            assert_eq!(other_first, first);

            std::thread::spawn(move || {
                let session = EphemerisSession::new(None).expect("workbench session");
                assert_eq!(session.planet(JD, 0, SWIEPH | SPEED).unwrap()[0], repeated);
                drop(session);
                assert_eq!(raw_sun(), repeated);
            }).join().unwrap();
        });
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn flatlib_phasis_reuses_absences_and_evicts_the_least_recent_search() {
        reference_request_child("flatlib_phasis_reuses_absences_and_evicts_the_least_recent_search", || {
            let session = EphemerisSession::new(None).unwrap();
            let jd = 2_451_545.0;
            let query = |jd, lon, search| session.cached_phasis_event("Venus", jd, lon, -0.0, search);
            fn none() -> Option<&'static str> { None }
            fn rising() -> Option<&'static str> { Some("morningRising") }
            fn unexpected() -> Option<&'static str> { panic!("repeated source search") }
            assert_eq!(query(jd, 1.2345671, none as fn() -> _), None);
            assert_eq!(query(jd + 0.00000001, 1.2345672, unexpected), None);
            for i in 1..512 { query(jd + f64::from(i), 0., rising); }
            assert_eq!(query(jd, 1.234567, unexpected), None);
            query(jd + 512., 0., rising);
            assert_eq!(query(jd + 1., 0., none), None);
            assert_eq!(query(jd, 1.2345671, unexpected), None);
        });
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn reference_worker_retains_planet_segments_when_the_shared_file_changes() {
        const JD: f64 = 1_721_058.2117592592;
        fn position(jd: f64, body: i32) -> [f64; 6] {
            with_reference_ephemeris_request(ReferenceEphemerisPolicy::Fast, || {
                let mode = SiderealMode { mode: 255, t0: 2_451_545.0, ayan_t0: 23.857123456789 };
                EphemerisSession::new(Some(mode))?.planet(jd, body, SWIEPH | SPEED | SIDEREAL)
            }).unwrap()
        }
        reference_request_child("reference_worker_retains_planet_segments_when_the_shared_file_changes", || {
            // The 3.15 runtime returns both sets with seplm06 open. Reading
            // Jupiter first leaves its rotated coefficients from sepl_00 alive.
            position(JD + 0.5, 5);
            position(JD - 60.0, 0);
            assert_eq!(position(JD, 5), [163.92970834135951, 1.4864152397824908,
                4.883575535720871, -0.01547703468785503, 0.00500015519613773, -0.01408239309089312]);
            let unprimed = std::thread::spawn(|| {
                position(JD - 60.0, 0);
                position(JD, 5)
            }).join().unwrap();
            assert_eq!(unprimed, [163.9297085559052, 1.4864152710847378, 4.883575541802924,
                -0.015477038537868451, 0.005000153062943912, -0.014082393196348046]);
            // Re-reading Mercury at the exact prior epoch also reuses its raw
            // J2000 vector. Positions agree even when all three speeds differ.
            let mercury = std::thread::spawn(|| {
                position(JD, 2);
                position(JD - 60.0, 0);
                position(JD, 0);
                position(JD, 1);
                position(JD, 2)
            }).join().unwrap();
            assert_eq!(mercury, [275.0888494908572, -1.6815729801539825, 1.405037107546048,
                1.6329721671547197, -0.06317953353777199, 0.002222412560934377]);
        });
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn reference_worker_reuses_overlapping_ephemeris_files_between_requests() {
        use ReferenceEphemerisPolicy::{Fast, Fresh};
        // Original signed historical chart. On the same worker, Swiss 2.10.03
        // accepts both the 00 and m06 DE441 files at this instant.
        const JD: f64 = 1_721_058.2117592592;
        fn sun(policy: ReferenceEphemerisPolicy, jd: f64) -> f64 {
            with_reference_ephemeris_request(policy, || {
                let mode = SiderealMode { mode: 255, t0: 2_451_545.0, ayan_t0: 23.857123456789 };
                let session = EphemerisSession::new(Some(mode))?;
                Ok(session.planet(jd, 0, SWIEPH | SPEED | SIDEREAL)?[0])
            }).expect("source solar longitude")
        }
        reference_request_child("reference_worker_reuses_overlapping_ephemeris_files_between_requests", || {
            let cold = sun(Fast, JD);
            assert_eq!(cold, 283.298724824356);
            sun(Fast, JD - 7.0);
            assert_eq!(sun(Fast, JD), 283.2987247800156); // m06 planets, 00 Moon
            sun(Fast, JD - 60.0);
            assert_eq!(sun(Fast, JD), 283.2987247800141);
            assert_eq!(std::thread::spawn(|| sun(Fast, JD)).join().unwrap(), cold);
            assert_eq!(sun(Fresh, JD), cold);
            // A second file boundary has different coverage dates for both tables.
            let modern = 2_378_497.0;
            assert_eq!(sun(Fast, modern), 259.8768718818766);
            sun(Fast, modern - 7.0);
            assert_eq!(sun(Fast, modern), 259.8768719126201);
            sun(Fast, modern - 60.0);
            assert_eq!(sun(Fast, modern), 259.87687191261927);
        });
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn reference_ephemeris_request_sequential_sessions_follow_policy() {
        reference_request_child("reference_ephemeris_request_sequential_sessions_follow_policy", || {
            use ReferenceEphemerisPolicy::{Fast, Fresh, RawWorker};
            for policy in [Fast, Fresh, RawWorker] {
                with_reference_ephemeris_request(policy, || {
                    let historical_file = {
                        let session = EphemerisSession::new(None)?;
                        session.planet(1_700_000.0, 1, SWIEPH | SPEED)?;
                        current_moon_file().expect("historical Moon file")
                    };
                    let session = EphemerisSession::new(None)?;
                    let next_file = current_moon_file().expect("Moon file after next session");
                    match policy {
                        Fast | RawWorker => assert_eq!(next_file, historical_file),
                        Fresh => assert_ne!(next_file, historical_file),
                    }
                    // The next session is still usable after the handover.
                    assert!(session.planet(2_451_545.0, 0, SWIEPH | SPEED)?[0].is_finite());
                    Ok(())
                }).expect("sequential reference sessions");
            }
        });
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn reference_ephemeris_request_source_calls_keep_explicit_fresh_semantics() {
        reference_request_child("reference_ephemeris_request_source_calls_keep_explicit_fresh_semantics", || {
            for policy in [None, Some(ReferenceEphemerisPolicy::Fresh), Some(ReferenceEphemerisPolicy::Fast)] {
                let exercise = || -> Result<(), String> {
                    let session = EphemerisSession::new(None)?;
                    assert_eq!(session.reference_fast(), matches!(policy, Some(ReferenceEphemerisPolicy::Fast)));
                    session.planet(1_700_000.0, 1, SWIEPH | SPEED)?;
                    let historical_file = current_moon_file().expect("historical Moon file");
                    // Ecliptic/nutation needs no Moon calculation; source mode
                    // therefore exposes whether a reset actually occurred.
                    session.planet_source(2_451_545.0, -1, 0)?;
                    let after_source = current_moon_file().expect("Moon file after source call");
                    if matches!(policy, Some(ReferenceEphemerisPolicy::Fast)) {
                        assert_eq!(after_source, historical_file);
                    } else {
                        assert_ne!(after_source, historical_file);
                    }
                    // An explicitly fresh call must reset even inside Fast.
                    session.planet(1_700_000.0, 1, SWIEPH | SPEED)?;
                    let historical_file = current_moon_file().expect("historical Moon file");
                    session.planet_fresh(2_451_545.0, -1, 0)?;
                    assert_ne!(current_moon_file().expect("reset Moon file"), historical_file);
                    // Both entry points must still return actual fixed stars.
                    assert!(session.fixed_star_source(2_451_545.0, "Spica", SWIEPH | EQUATORIAL)?[0].is_finite());
                    assert!(session.fixed_star_fresh(2_451_545.0, "Spica", SWIEPH | EQUATORIAL)?[0].is_finite());
                    Ok(())
                };
                match policy {
                    Some(policy) => with_reference_ephemeris_request(policy, exercise),
                    None => exercise(),
                }.expect("source-policy calls");
            }
        });
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn reference_ephemeris_request_rejects_reentry_and_escaped_session_overlap() {
        reference_request_child("reference_ephemeris_request_rejects_reentry_and_escaped_session_overlap", || {
            use std::cell::Cell;
            let nested_called = Cell::new(false);
            let escaped = with_reference_ephemeris_request(ReferenceEphemerisPolicy::Fast, || {
                let nested = with_reference_ephemeris_request(ReferenceEphemerisPolicy::Fresh, || {
                    nested_called.set(true);
                    Ok(())
                });
                assert!(nested.is_err(), "nested request must be rejected");
                assert!(!nested_called.get());
                let session = EphemerisSession::new(None)?;
                assert!(EphemerisSession::new(None).is_err(), "overlapping session must be rejected");
                Ok(session)
            }).expect("escape session to exercise its lock lifetime");
            assert!(with_reference_ephemeris_request(ReferenceEphemerisPolicy::Fast, || Ok(())).is_err());
            assert!(EphemerisSession::new(None).is_err());
            assert!(!escaped.reference_fast());
            assert!(escaped.planet(2_451_545.0, 0, SWIEPH | SPEED).is_ok());
            drop(escaped);
            with_reference_ephemeris_request(ReferenceEphemerisPolicy::Fast, || {
                let session = EphemerisSession::new(None)?;
                session.planet(2_451_545.0, 0, SWIEPH | SPEED)?;
                Ok(())
            }).expect("lock released after escaped session drop");
            let standalone = EphemerisSession::new(None).expect("standalone session");
            assert!(with_reference_ephemeris_request(ReferenceEphemerisPolicy::Fast, || Ok(())).is_err(),
                "a request cannot reenter a standalone session on the same thread");
            drop(standalone);
        });
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn reference_ephemeris_request_recovers_after_panic_with_or_without_escape() {
        reference_request_child("reference_ephemeris_request_recovers_after_panic_with_or_without_escape", || {
            use std::cell::RefCell;
            use std::panic::{catch_unwind, AssertUnwindSafe};

            let escaped = RefCell::new(None);
            for escape in [false, true] {
                let caught = catch_unwind(AssertUnwindSafe(|| {
                    let _: Result<(), String> = with_reference_ephemeris_request(ReferenceEphemerisPolicy::Fast, || {
                        let session = EphemerisSession::new(None)?;
                        session.planet(2_451_545.0, 0, SWIEPH | SPEED)?;
                        if escape { *escaped.borrow_mut() = Some(session); }
                        panic!("intentional panic while reference request owns a session");
                    });
                }));
                assert!(caught.is_err());
                if escape {
                    assert!(with_reference_ephemeris_request(ReferenceEphemerisPolicy::Fast, || Ok(())).is_err());
                    drop(escaped.borrow_mut().take());
                }
                let session = EphemerisSession::new(None).expect("session after panic");
                session.planet(2_451_545.0, 0, SWIEPH | SPEED).expect("position after panic");
                drop(session);
                with_reference_ephemeris_request(ReferenceEphemerisPolicy::Fresh, || {
                    let session = EphemerisSession::new(None)?;
                    session.planet(2_451_545.0, 1, SWIEPH | SPEED)?;
                    Ok(())
                }).expect("new request after panic");
            }
            let caught = catch_unwind(|| {
                let _escaped = with_reference_ephemeris_request(ReferenceEphemerisPolicy::Fast, || {
                    EphemerisSession::new(None)
                }).expect("escaped session");
                panic!("drop an escaped session while the caller unwinds");
            });
            assert!(caught.is_err());
            let session = EphemerisSession::new(None).expect("session after escaped drop during unwind");
            session.planet(2_451_545.0, 0, SWIEPH | SPEED).expect("position after escaped drop");
        });
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn reference_ephemeris_request_isolates_mixed_threads_and_configurations() {
        reference_request_child("reference_ephemeris_request_isolates_mixed_threads_and_configurations", || {
            use std::sync::{Arc, Barrier};

            fn sample(policy: ReferenceEphemerisPolicy, mode: i32, lon: f64, lat: f64) -> Result<[f64; 6], String> {
                with_reference_ephemeris_request(policy, || {
                    let session = EphemerisSession::new(Some(SiderealMode { mode, t0: 0.0, ayan_t0: 0.0 }))?;
                    session.set_topocentric(lon, lat, 0.0);
                    session.planet_source(2_451_545.0, 1, SWIEPH | SPEED | SIDEREAL | TOPOCENTRIC)
                })
            }
            let fast_expected = sample(ReferenceEphemerisPolicy::Fast, 1, 116.4, 39.9).expect("Fast baseline");
            let fresh_expected = sample(ReferenceEphemerisPolicy::Fresh, 3, -74.0, 40.7).expect("Fresh baseline");
            assert!((fast_expected[0] - fresh_expected[0]).abs() > 0.01, "distinct configurations must differ");
            let start = Arc::new(Barrier::new(8));
            let workers: Vec<_> = (0..8).map(|index| {
                let start = Arc::clone(&start);
                std::thread::spawn(move || {
                    start.wait();
                    if index % 2 == 0 {
                        sample(ReferenceEphemerisPolicy::Fast, 1, 116.4, 39.9)
                    } else {
                        sample(ReferenceEphemerisPolicy::Fresh, 3, -74.0, 40.7)
                    }
                })
            }).collect();
            for (index, worker) in workers.into_iter().enumerate() {
                let actual = worker.join().expect("worker completed").expect("worker result");
                assert_eq!(actual, if index % 2 == 0 { fast_expected } else { fresh_expected });
            }
        });
    }

    #[test]
    fn test_preload_ephemeris_lifecycle() {
        ephemeris_memory_reset();
        assert_eq!(ephemeris_memory_count(), 0);

        // Preload sample payload
        assert!(preload_ephemeris("sample.se1", b"SAMPLE_EPHEMERIS_PAYLOAD").is_ok());
        assert_eq!(ephemeris_memory_count(), 1);

        // Idempotent with same bytes
        assert!(wasm_preload_ephe("sample.se1", b"SAMPLE_EPHEMERIS_PAYLOAD").is_ok());
        assert_eq!(ephemeris_memory_count(), 1);

        // Reject mismatching bytes under same name
        assert!(preload_ephemeris("sample.se1", b"DIFFERENT_PAYLOAD").is_err());

        // Reject empty name or empty payload
        assert!(preload_ephemeris("", b"DATA").is_err());
        assert!(preload_ephemeris("sample2.se1", b"").is_err());

        // Clean reset
        ephemeris_memory_reset();
        assert_eq!(ephemeris_memory_count(), 0);
    }
}
