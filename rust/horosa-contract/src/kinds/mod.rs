//! 技法契约实现按迁移类型分桶，一技法一文件（见 `docs/architecture/2026-10-23-type-migration-plan.md` §1）。
//!
//! 分桶目录名带连字符（`a-java-native` / `b-vendor-python` / `c-python-core` / `d-frontend-js`），
//! 与 `scripts/audit/technique-dod.mjs` 的 `kinds/<bucket>/<kind>.rs` 判据同名，因此这里用
//! `#[path]` 属性声明模块。`lib.rs` 只保留 catalog / validate / 分派表。

#[path = "a-java-native/mod.rs"]
pub mod a_java_native;

#[path = "b-vendor-python/mod.rs"]
pub mod b_vendor_python;

#[path = "c-python-core/mod.rs"]
pub mod c_python_core;

#[path = "d-frontend-js/mod.rs"]
pub mod d_frontend_js;
