//! C 类（Python 固定核心）契约层，一技法一文件。
//!
//! 只放契约层适配/组装代码：旧 Spring ModuleArguments 归一、旧 BFF 字段字面量、形状投影。
//! 算法实现仍在各引擎 crate（xuanyu-western / kinperchart / xuanyu-ephe …），本目录不复制引擎代码。
//! 分桶依据见 `docs/architecture/2026-10-23-type-migration-plan.md` §1。
//!
//! 2026-10-23 从 `crate::secondary` / `crate::chart3d` / `crate::analysis` 原样搬移（只 move 不改语义），
//! 本月内其余 C 类 kind 从 `astro_relative` / `astro_predictive` / `astro_derived` 陆续拆入。

pub mod analysis;
pub mod astrology;
pub mod chart3d;
pub mod composite;
pub mod draconic;
pub mod germany;
pub mod harmonic;
pub mod india;
pub mod lunarreturn;
pub mod planetaryarc;
pub mod profection;
pub mod relocation;
pub mod secondary;
pub mod solararc;
pub mod solarreturn;
pub mod synastry;
pub mod zodiacalrelease;
