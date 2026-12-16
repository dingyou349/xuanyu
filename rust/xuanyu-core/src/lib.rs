//! `xuanyu-core` —— **唯一 Rust 计算库**（目标结构的落点）。
//!
//! ## 为什么存在
//!
//! 现状是「算法装在壳里」：crate `horosa`（= `web/src-tauri`，197 个 `.rs` / 3.4MB）既含 Tauri
//! 命令与窗口，又含全部技法算法；`rust/xuanyu-engine` 反向 `path` 依赖
//! `xuanyu_lib = { package = "horosa" }`，于是桌面端与 BFF 各有**一张分派表**
//! （`web/src-tauri/src/lib.rs` 只认 11 个 kind，`contract/mod.rs` 认 39 个）。
//!
//! 目标结构：
//!
//! ```text
//!         ┌──────────────────────┐        ┌──────────────────────┐
//!         │ web/src-tauri (壳)   │        │ rust/server-rs (壳)  │
//!         │ tauri 命令/窗口/插件 │        │ axum + 契约信封      │
//!         └──────────┬───────────┘        └──────────┬───────────┘
//!                    └──────────► xuanyu-core ◄───────┘
//!                             （全部算法 + 唯一 dispatch）
//! ```
//!
//! ## 现状：骨架（R1 步 0）
//!
//! 本文件只声明**目标接口**与「登记表一致性」的断言；[`supported_kinds`] 当前返回空表，
//! [`dispatch`] 一律返回未实现。搬迁顺序与批次见
//! `docs/architecture/2026-10-20-rust-core-split-plan.md`（由
//! `node scripts/audit/rust-move-plan.mjs` 生成机器排程）。
//!
//! 搬迁完成后，`web/src-tauri/src/lib.rs` 的 `calculate_chart` 与
//! `rust/xuanyu-engine/src/contract/mod.rs` 的 `calculate_at` 都应改成一行转发到 [`dispatch`]，
//! 并由 [`assert_registry_matches_goldens`] 保证「能算的 kind」= `bff_goldens.rs` 的 `MIGRATED`。

use serde_json::Value;

// M1 · B1 首组：自洽常量表 / 纯函数模块（无 Tauri、无叶子库依赖）。
pub mod cast_random;
mod python_random;
pub mod qimen_bagong_tables;
pub mod taiyi_duanfa;
pub mod taiyi_engine;
pub mod taiyi_geju;
pub mod taiyi_nayin;
pub mod taiyi_school;
pub mod taiyi_shuli;
pub mod taiyi_tables;
#[cfg(not(target_arch = "wasm32"))]
pub mod dianji;
#[cfg(not(target_arch = "wasm32"))]
pub mod xuanshi;
pub mod shared_primitives;
pub mod ziwei_engine;

/// 本库当前能算（且已被金标验收）的 kind 列表。
///
/// 目标：与 `rust/server-rs/tests/bff_goldens.rs` 的 `MIGRATED` 常量**逐项相等**；
/// 搬迁完成后由 [`assert_registry_matches_goldens`] 强制。
pub fn supported_kinds() -> &'static [&'static str] {
    &[]
}

/// 唯一分派入口：`kind` 是契约 kind（如 `qimen`/`bazi`/`ziwei`），`params` 是前端/BFF 透传的
/// 原始参数对象（体积小、字段名沿用旧 BFF DTO）。
///
/// 错误串沿用既有约定：`InvalidInput` 语义由上层映射成 400，其余映射成 500/501。
pub fn dispatch(_kind: &str, _name: &str, _params: &Value) -> Result<Value, String> {
    Err("xuanyu-core 骨架：算法尚未搬迁，见 docs/architecture/2026-10-20-rust-core-split-plan.md".to_string())
}

/// 登记表断言：`supported_kinds()` 必须与金标验收通过的 kind 集合一致。
///
/// 搬迁完成后在 `tests/registry.rs` 里以「读 `bff_goldens.rs` 的 MIGRATED 常量」方式调用，
/// 避免两张表再次漂移（这是本次结构收敛的核心动机）。
pub fn assert_registry_matches_goldens(migrated: &[&str]) {
    let mut ours: Vec<&str> = supported_kinds().to_vec();
    let mut theirs: Vec<&str> = migrated.to_vec();
    ours.sort_unstable();
    theirs.sort_unstable();
    assert_eq!(ours, theirs, "xuanyu-core::supported_kinds() 与 bff_goldens::MIGRATED 不一致");
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 骨架期：能算的 kind 必须为空（有算法就必须同时进金标验收，防止悄悄漂移）。
    #[test]
    fn skeleton_reports_no_kinds() {
        assert!(supported_kinds().is_empty());
    }

    /// 骨架期：任何 kind 都必须显式报「未搬迁」，不许返回空对象冒充成功。
    #[test]
    fn skeleton_dispatch_is_explicit_error() {
        assert!(dispatch("qimen", "奇门", &serde_json::json!({})).is_err());
    }

    /// M1 搬家后模块仍可直接调用（金标覆盖行为，这里只防“文件搬了但编译不到”）。
    #[test]
    fn moved_ziwei_engine_is_callable() {
        let chart = crate::ziwei_engine::compute_ziwei(&serde_json::json!({
            "date": "1990-01-01",
            "time": "12:00:00",
            "gender": "male"
        }))
        .expect("ziwei computes");
        assert_eq!(chart["kind"], "ziwei");
        assert_eq!(
            chart["houses"].as_array().map(Vec::len),
            Some(12),
            "ziwei must return twelve palaces"
        );
    }
}
