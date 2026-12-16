//! Western chart foundation extracted from the Tauri shell (M1).
//!
//! This crate is deliberately L0b: it depends on `xuanyu-ephe`, never on the
//! shell or contract. `compute_western_chart` is the single natal/derived base
//! used by `kinperchart`, `astroextra` and the contract until the core trait
//! boundary (`Ephemeris`) replaces the direct dependency.
pub mod acg_engine;
mod acg_eclipse_v314;
pub mod astro_direction_swiss_original;
pub mod astro_engine;
pub mod source_phasis;
pub mod astro_predictive_original;
pub mod astro_primary_direction_original;
pub mod astro_primary_event_chart;
pub mod astro_primary_poles_original;
pub mod astro_primary_sky_geometry;
pub mod astroextra_engine;
pub mod astroextra_java;
pub mod astro_term_distributions_original;
pub mod astro_zhufang_v314;
pub mod astro_babylon_tables_v314;
pub mod chart3d_legacy;
pub mod chart3d_state;
pub mod dice_chart;
pub mod planetary_hours;
#[path = "astro_original_derived_timing.rs"]
pub mod perchart_timing;
pub mod perchart_polar_stars;
pub mod realsuntime;
pub mod qizheng_election_mansion;
pub(crate) mod western_primitives;
pub mod western_time_lords;
pub mod western_lots;
pub mod western_objects;

pub mod election_scan_engine;
pub mod election_scan_ext_leaves;
pub mod election_scan_leaves;
pub mod election_scan_support;
pub mod western_classical_degrees;
pub mod western_six_techniques;

pub mod fengshui_three_native;

#[cfg(test)]
#[path = "astro_timelords_v314_tests.rs"]
mod astro_timelords_v314_tests;
#[cfg(test)]
#[path = "astro_chart_details_v314_tests.rs"]
mod astro_chart_details_v314_tests;

#[cfg(test)]
#[path = "astro_zhufang_v314_tests.rs"]
mod astro_zhufang_v314_tests;

#[cfg(test)]
#[path = "astro_babylon_tables_v314_tests.rs"]
mod astro_babylon_tables_v314_tests;
pub mod calc_coordinates;

pub mod planetarium_state;

pub mod term_direction_api;
pub mod primary_direction_reference_api;
