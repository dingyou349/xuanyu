//! Qimen Dunjia native engine (M1, L0b).
//!
//! Extracted from the Tauri shell so `horosa-contract` no longer needs the
//! desktop crate for `qimen_core_contract`. Depends on Swiss ephemeris, the
//! bazi calendar and the core eight-palace tables.
#![recursion_limit = "256"]

pub mod qimen_bagong_native;
mod civil_time;
pub mod qimen_core_contract;
pub mod qimen_fa_p1_original;
pub mod qimen_fa_p3_original;
pub mod qimen_jinhan_native;
pub mod qimen_native_birth;
pub mod lingqi_engine;
pub mod qimen_native_exegesis;
pub mod qimen_native_options;
mod qimen_native_overlay;
pub mod qimen_native_pan;
pub mod qimen_native_planes;
pub mod qimen_native_shensha;
pub mod qimen_native_shike;
pub mod qimen_native_snapshot;
pub mod qimen_native_yuanju;
pub mod qimen_settings_source;
pub mod qimen_standard_snapshot;

#[cfg(test)]
mod test_shim;
