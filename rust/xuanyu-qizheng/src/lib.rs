//! Qizheng (seven luminaries) natal + election base (M1, L0b).
//!
//! Extracted from the Tauri shell so `xuanyu-contract` no longer needs the
//! desktop crate for `qizheng_natal`. Depends only on Swiss ephemeris and the
//! western mansion kernel.
pub mod dasha;
pub mod electional;
pub mod qizheng_election_dynamic;
pub mod qizheng_scan_api;
pub mod qizheng_election_explain;
pub mod qizheng_election_interval;
pub mod qizheng_election_rows;
pub mod qizheng_election_snapshot;
pub mod qizheng_guolao_ancient;
pub mod qizheng_kin;
pub mod qizheng_moira;
pub mod qizheng_natal;
mod qizheng_tables;
pub mod shensha;
pub mod transit;
pub mod zhangguo;

pub mod qizheng_election_state;
