//! Compatibility shell (M2): the Rust BFF now lives in `xuanyu-service`.
//!
//! Everything is re-exported unchanged so existing `xuanyu_server::app()` /
//! `calculate_at()` callers and the golden harness keep working; M7 removes
//! this crate entirely.
pub use xuanyu_service::*;
