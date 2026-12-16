//! Original-source StarQue tarot engines and structured reports.
//!
//! Moved verbatim from `web/src-tauri/src/tarot_*` (2026-10) so that both the
//! Tauri shell and the local Rust service (`xuanyu-service`) execute the same
//! engine. Modules keep their original names and public functions; the data
//! JSON files and golden fixtures moved with them.
//!
//! Endpoint envelopes stay in the callers (`web/src-tauri` and
//! `xuanyu-service`), because each transport reports its own availability
//! flags.

#![recursion_limit = "256"]

pub mod tarot_bota_report;
pub mod tarot_continental_engine;
pub mod tarot_draw_engine;
mod tarot_display_facts;
pub mod tarot_etteilla_engine;
pub mod tarot_etteilla_report;
pub mod tarot_historical_engine;
pub mod tarot_historical_report;
pub mod tarot_meaning_engine;
pub mod tarot_opening_engine;
pub mod tarot_oracle36_engine;
pub mod tarot_oracle36_report;
pub mod tarot_oracle52_engine;
pub mod tarot_oracle52_report;
pub mod tarot_pair_engine;
pub mod tarot_reading_envelope;
pub mod tarot_report_detail_engine;
pub mod tarot_report_structured;
pub mod tarot_report_tail_engine;
pub mod tarot_report_verdict_pair_engine;
pub mod tarot_shuffle_engine;
pub mod tarot_timing_engine;
pub mod tarot_verdict_engine;
