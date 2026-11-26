#![recursion_limit = "256"]

//! Bazi foundation extracted from the Tauri shell (M1).
//!
//! Depends only on `horosa-ephe` (Swiss terms/new moons) and `serde_json`;
//! never on the shell. `bazi_lunar` keeps its private `core`/`shouxing`
//! submodules via `#[path]` so the source layout is unchanged.
pub mod auxiliary_gong12;
pub mod bazi_analysis;
pub mod bazi_calendar;
pub mod bazi_columns;
pub mod bazi_interpretation;
pub mod bazi_lunar;
pub mod bazi_ui;
pub mod calendar_engine;
pub mod java_lunar;
pub mod kin_civil_calendar;
pub mod metaphysics;
/// sxtwl（寿星）节气表：只服务 sxtwl 口径的 kind（qimen/taiyi），详见模块头注释。
pub mod sxtwl_jieqi;
pub mod traditional_solar_terms;

mod solar_time;

pub mod inverse_bazi;
