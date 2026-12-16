//! A 类技法（旧 Java 原生引擎）：`bazi` / `ziwei` / `liureng-gods` / `nongli` / `calendar`。
//!
//! 五个 kind 全部自旧单文件模块原样搬移（只 move 不改语义）。共享件不在这里：
//! 历法引擎留 `crate::nongli_calendar`，`crate::bazi_ziwei` 退化为 re-export 薄壳。
//!
//! `liureng-gods.rs` 文件名带连字符（对齐 DoD 看板的 `kinds/<bucket>/<kind>.rs` 判据），
//! 模块名仍是合法的 `liureng_gods`，故用 `#[path]` 声明。

pub mod bazi;
pub mod ziwei;
#[path = "liureng-gods.rs"]
pub mod liureng_gods;
pub mod nongli;
pub mod calendar;
