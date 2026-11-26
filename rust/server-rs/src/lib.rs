//! Compatibility shell (M2): the Rust BFF now lives in `horosa-service`.
//!
//! Everything is re-exported unchanged so existing `horosa_server::app()` /
//! `calculate_at()` callers and the golden harness keep working; M7 removes
//! this crate entirely.
pub use horosa_service::*;
