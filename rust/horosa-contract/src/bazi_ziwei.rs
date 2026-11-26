//! （2026-10-23 已拆桶）`bazi` / `ziwei` 契约实现搬到了
//! `crate::kinds::a_java_native::{bazi, ziwei}`（一技法一文件）。
//!
//! 本模块保留为 re-export 薄壳：旧路径 `bazi_ziwei::bazi` / `bazi_ziwei::ziwei` 仍然可用，
//! 但 `calculate_legacy_at` 的分派表已直接指向 `kinds/a-java-native/`，不再经过这里。

pub use crate::kinds::a_java_native::bazi::bazi;
pub use crate::kinds::a_java_native::ziwei::ziwei;
