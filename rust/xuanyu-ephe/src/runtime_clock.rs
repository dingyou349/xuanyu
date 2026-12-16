//! Host time for algorithms shared between the native service and browser WASM.
use chrono::Datelike;
use serde_json::{Map, Value};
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
        chrono::Local::now().year()
    }
    #[cfg(target_arch = "wasm32")]
    {
        browser_local_year(f64::NAN)
    }
}

#[cfg(target_arch = "wasm32")]
fn browser_local_year(millis: f64) -> i32 {
    #[link(wasm_import_module = "env")]
    extern "C" {
        fn xuanyu_local_year(millis: f64) -> i32;
    }
    // SAFETY: the import takes a scalar timestamp. NaN selects the host's current clock.
    unsafe { xuanyu_local_year(millis) }
}

fn clock_number(value: &Value) -> Option<f64> {
    match value {
        Value::Bool(flag) => Some(f64::from(u8::from(*flag))),
        Value::String(text) => text.trim().parse().ok(),
        Value::Number(number) => number.as_f64(),
        _ => None,
    }
}

pub fn pinned_unix_millis(input: &Map<String, Value>) -> Option<f64> {
    input.get("clientNowMs").and_then(clock_number)
        .filter(|ms| (-62_135_596_800_000.0..=253_402_300_799_000.0).contains(ms))
}

/// Resolve the reference request's pinned local year or the host clock.
pub fn request_local_year(input: &Map<String, Value>) -> Result<i32, String> {
    let Some(millis) = pinned_unix_millis(input) else { return Ok(local_year()); };
    let offset = input.get("clientNowOffsetMin").and_then(clock_number).map(f64::round_ties_even)
        .filter(|minutes| (-1080.0..=1080.0).contains(minutes));
    let value = chrono::DateTime::from_timestamp_micros((millis * 1000.0).round_ties_even() as i64)
        .ok_or("Invalid pinned clock timestamp")?;
    let year = if let Some(minutes) = offset {
        let offset = chrono::FixedOffset::east_opt(minutes as i32 * 60).expect("validated UTC offset");
        value.with_timezone(&offset).year()
    } else {
        #[cfg(not(target_arch = "wasm32"))]
        { value.with_timezone(&chrono::Local).year() }
        #[cfg(target_arch = "wasm32")]
        { browser_local_year(value.timestamp_millis() as f64) }
    };
    if !(1..=9999).contains(&year) {
        return Err("Pinned clock is outside the reference calendar".into());
    }
    Ok(year)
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
