//! Host time for algorithms shared between the native service and browser WASM.
use std::time::Duration;

#[cfg(target_arch = "wasm32")]
const CLOCK_REALTIME: u32 = 0;
#[cfg(target_arch = "wasm32")]
const CLOCK_MONOTONIC: u32 = 1;

#[cfg(target_arch = "wasm32")]
fn wasi_time(clock: u32) -> Result<Duration, String> {
    #[link(wasm_import_module = "wasi_snapshot_preview1")]
    extern "C" {
        fn clock_time_get(clock: u32, precision: u64, timestamp: *mut u64) -> u32;
    }
    let mut nanos = 0;
    // SAFETY: timestamp points to a writable u64 for the duration of the host call.
    let status = unsafe { clock_time_get(clock, 1_000, &mut nanos) };
    if status != 0 {
        return Err(format!("WASI clock_time_get: {status}"));
    }
    Ok(Duration::from_nanos(nanos))
}

pub fn unix_now() -> Result<Duration, String> {
    #[cfg(not(target_arch = "wasm32"))]
    {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_err(|error| error.to_string())
    }
    #[cfg(target_arch = "wasm32")]
    {
        wasi_time(CLOCK_REALTIME)
    }
}

pub fn utc_now() -> Result<chrono::DateTime<chrono::Utc>, String> {
    #[cfg(not(target_arch = "wasm32"))]
    {
        Ok(chrono::Utc::now())
    }
    #[cfg(target_arch = "wasm32")]
    {
        let elapsed = unix_now().map_err(|_| "无法读取本地时间")?;
        chrono::DateTime::from_timestamp(elapsed.as_secs() as i64, elapsed.subsec_nanos())
            .ok_or_else(|| "无法读取本地时间".into())
    }
}

/// Year in the operating system's local time zone, or in the browser's injected time zone.
pub fn local_year() -> i32 {
    #[cfg(not(target_arch = "wasm32"))]
    {
        use chrono::Datelike;
        chrono::Local::now().year()
    }
    #[cfg(target_arch = "wasm32")]
    {
        #[link(wasm_import_module = "env")]
        extern "C" {
            fn horosa_local_year() -> i32;
        }
        // SAFETY: the host function reads the injected clock and takes no pointers.
        unsafe { horosa_local_year() }
    }
}

pub struct MonotonicInstant {
    #[cfg(not(target_arch = "wasm32"))]
    instant: std::time::Instant,
    #[cfg(target_arch = "wasm32")]
    instant: Duration,
}

impl MonotonicInstant {
    pub fn now() -> Result<Self, String> {
        #[cfg(not(target_arch = "wasm32"))]
        let instant = std::time::Instant::now();
        #[cfg(target_arch = "wasm32")]
        let instant = wasi_time(CLOCK_MONOTONIC)?;
        Ok(Self { instant })
    }

    pub fn elapsed(&self) -> Result<Duration, String> {
        #[cfg(not(target_arch = "wasm32"))]
        {
            Ok(self.instant.elapsed())
        }
        #[cfg(target_arch = "wasm32")]
        {
            Ok(wasi_time(CLOCK_MONOTONIC)?.saturating_sub(self.instant))
        }
    }
}
