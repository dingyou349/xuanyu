//! On-demand external binary/text Data Pack registry for standalone `wasm32` builds.
//!
//! On native targets (`not(target_arch = "wasm32")`), callers embed assets directly via
//! `include_bytes!` / `include_str!` through [`crate::pack_bytes!`] and [`crate::pack_str!`],
//! preserving zero runtime overhead and identical desktop/server binaries.
//!
//! On `wasm32`, heavy low-frequency or historical tables (e.g. millennia calendars,
//! tarot decks, tieban verses, taiyi tables, BSC5 star catalog) are stripped out of
//! the core `.wasm` binary and loaded on demand via the host's `xuanyu_load_data_pack`
//! import and `xuanyu_data_pack_add` export — mirroring the proven `xuanyu_ephemeris_add`
//! pattern.

#[cfg(target_arch = "wasm32")]
mod imp {
    use std::collections::HashMap;
    use std::ffi::{c_char, CStr, CString};
    use std::sync::{Mutex, OnceLock};

    #[link(wasm_import_module = "env")]
    extern "C" {
        fn xuanyu_load_data_pack(pack_id: *const c_char) -> i32;
    }

    fn store() -> &'static Mutex<HashMap<String, &'static [u8]>> {
        static STORE: OnceLock<Mutex<HashMap<String, &'static [u8]>>> = OnceLock::new();
        STORE.get_or_init(|| Mutex::new(HashMap::new()))
    }

    /// Register one unpacked Data Pack entry under `"<pack_id>/<entry_name>"`.
    /// Idempotent when identical bytes are registered again; returns `0` on success, `-1` on error.
    ///
    /// # Safety
    /// `key` must point to a valid NUL-terminated UTF-8 C string, and `data` must point
    /// to at least `length` readable bytes for the duration of this call.
    #[no_mangle]
    pub unsafe extern "C" fn xuanyu_data_pack_add(
        key: *const c_char,
        data: *const u8,
        length: u32,
    ) -> i32 {
        if key.is_null() || data.is_null() || length == 0 {
            return -1;
        }
        let Ok(name) = unsafe { CStr::from_ptr(key) }.to_str() else {
            return -1;
        };
        if name.is_empty() {
            return -1;
        }
        let slice = unsafe { std::slice::from_raw_parts(data, length as usize) };
        let Ok(mut map) = store().lock() else {
            return -1;
        };
        if let Some(existing) = map.get(name) {
            return if *existing == slice { 0 } else { -1 };
        }
        let leaked: &'static [u8] = Box::leak(slice.to_vec().into_boxed_slice());
        map.insert(name.to_owned(), leaked);
        0
    }

    /// Touch symbol so the staticlib linker retains `xuanyu_data_pack_add`.
    pub fn retain_abi_symbols() {
        let _ = xuanyu_data_pack_add as *const ();
    }

    pub fn require_bytes(pack_id: &str, entry_name: &str) -> &'static [u8] {
        let full_key = format!("{pack_id}/{entry_name}");
        if let Ok(map) = store().lock() {
            if let Some(bytes) = map.get(&full_key) {
                return *bytes;
            }
        }
        if let Ok(c_pack) = CString::new(pack_id) {
            // Host synchronously injects pack entries via `xuanyu_data_pack_add`, or
            // throws NeedDataPackError to unwind cleanly and fetch asynchronously.
            let loaded = unsafe { xuanyu_load_data_pack(c_pack.as_ptr()) };
            if loaded != 0 {
                if let Ok(map) = store().lock() {
                    if let Some(bytes) = map.get(&full_key) {
                        return *bytes;
                    }
                }
            }
        }
        panic!("MISSING_DATA_PACK:{pack_id}:{entry_name}");
    }

    pub fn require_str(pack_id: &str, entry_name: &str) -> &'static str {
        let bytes = require_bytes(pack_id, entry_name);
        std::str::from_utf8(bytes)
            .unwrap_or_else(|_| panic!("INVALID_DATA_PACK_UTF8:{pack_id}:{entry_name}"))
    }
}

#[cfg(target_arch = "wasm32")]
pub use imp::{require_bytes, require_str, retain_abi_symbols, xuanyu_data_pack_add};

#[cfg(not(target_arch = "wasm32"))]
pub fn retain_abi_symbols() {}

/// Embeds bytes natively and loads them on demand from an external Data Pack on `wasm32`.
#[macro_export]
macro_rules! pack_bytes {
    ($pack:expr, $key:expr, $path:expr) => {{
        #[cfg(not(target_arch = "wasm32"))]
        {
            include_bytes!($path) as &'static [u8]
        }
        #[cfg(target_arch = "wasm32")]
        {
            $crate::data_pack::require_bytes($pack, $key)
        }
    }};
}

/// Embeds UTF-8 text natively and loads it on demand from an external Data Pack on `wasm32`.
#[macro_export]
macro_rules! pack_str {
    ($pack:expr, $key:expr, $path:expr) => {{
        #[cfg(not(target_arch = "wasm32"))]
        {
            include_str!($path) as &'static str
        }
        #[cfg(target_arch = "wasm32")]
        {
            $crate::data_pack::require_str($pack, $key)
        }
    }};
}
