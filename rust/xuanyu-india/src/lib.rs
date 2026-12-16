//! Indian astrology native kernels (M1, L0b).
//!
//! Extracted from the Tauri shell so `xuanyu-contract` no longer needs the
//! desktop crate for `india_engine`. Depends only on Swiss ephemeris.
#![recursion_limit = "256"]

pub mod india_annual;
pub mod india_ayurdaya;
pub mod india_basics;
pub mod india_dasha;
pub mod india_election_scan;
pub mod india_engine;
pub mod india_extended_dasha;
pub mod india_graha_dasha;
pub mod india_kernel;
pub mod india_kp_muhurta;
pub mod india_natal;
pub mod india_prashna;
pub mod india_prashna_rules;
pub mod india_rectification_event;
pub mod india_rectification_rules;
pub mod india_rectification_scan;
pub mod india_primitives;
pub mod india_rasi_dasha;
pub mod india_strengths;
pub mod india_tajaka_pure;
pub mod india_transit;
pub mod india_varga;
pub mod india_virtual_points;
pub mod india_yogas;
pub mod india_extra_tables_v314;
pub mod india_yoga_rule_table_v314;
pub mod india_transit_events_v314;

#[cfg(test)]
mod india_tables_v314_tests;

#[cfg(test)]
mod india_current_source_tests;

#[cfg(test)]
mod test_shim;

pub mod ashtakoota;
