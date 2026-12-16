//! 旧 Spring BFF 契约还原：`bazi`（八字）与 `ziwei`（紫微斗数）两个 kind。
//!
//! 入参/出参口径与 `rust/xuanyu-engine/src/contract/mod.rs` 的 `java_args` 一致：
//! - 入参是旧 Spring 的 params 字典（`date/time/zone/latitude/longitude/gender/hsys/zodiacal` +
//!   平铺后的 `options`），本 crate 用一个纯函数把经纬度转成旧 Java 的 `"39n54"`/`"116e24"` 形式；
//! - 出参是旧 BFF `result` 载荷（不含 `kind/name/params` 外壳）。
//!
//! 对外只暴露 [`legacy`]，让 `contract/{bazi,ziwei}.rs` 无需依赖本 crate 的内部类型：
//! `pub fn legacy(kind: &str, v: &Value) -> Result<Value, String>`。
//!
//! 算法来源（provenance）：
//! - 历法层（真太阳时/儒略日/农历/节气/四柱）：`xuanyu_bazi::bazi_calendar` —— 参考 Java
//!   `astrostudy/{helper/NongliHelper,JdnHelper,model/NongLi,model/RealSunTimeOffset}` 的同口径移植，
//!   星历为 Swiss 2.10.03（全仓单一口径）。
//! - 四柱/十神/神煞/旺衰/调候/大运流年：`xuanyu_bazi::{bazi_columns,bazi_analysis,bazi_interpretation}`。
//! - 紫微斗数（宫序/星曜落宫/ziweiIndex）：本 crate 内逐字移植 Java
//!   `astrostudycn/{model/ZiWeiChart,model/ZiWeiHouse,model/ZiWeiStar,model/ZiWeiPattern,helper/ZiWeiHelper}`，
//!   **不复用**前端 JS 口径的 `web/src-tauri/src/ziwei_engine.rs`（宫序/落宫/ziweiIndex 均不同）。

use serde_json::{json, Value};

pub mod bazi;
pub mod shared_bazi;
pub mod god_rule;
pub mod gong12;
pub mod java_hashset;
pub mod java_order;
pub mod jieqi;
pub mod ziwei;
pub mod ziwei_chart;
pub mod ziwei_stars;
pub mod ziwei_patterns;
pub mod convert;

pub use convert::to_legacy_args;

/// 旧 BFF `result` 载荷入口。
///
/// `kind` 取值：`"bazi"` | `"ziwei"`；其它 kind 返回 `Err`（调用方保证只路由这两种）。
/// `v` 是旧 Spring params 字典（可含 `options` 子对象，自动平铺）。
pub fn legacy(kind: &str, v: &Value) -> Result<Value, String> {
    let args = to_legacy_args(v);
    match kind {
        "bazi" => bazi::legacy(&args),
        "ziwei" => ziwei::legacy(&args),
        other => Err(format!("astrostudycn: unsupported kind {other}")),
    }
}

/// `{"kind": "bazi"|"ziwei", "params": {...}}` 形态的请求体 → result 载荷。
/// 便于本地脚本/测试直接喂旧 BFF 的响应体。
pub fn legacy_from_request(body: &Value) -> Result<Value, String> {
    let kind = body
        .get("kind")
        .and_then(Value::as_str)
        .ok_or_else(|| "missing kind".to_string())?;
    let params = body.get("params").cloned().unwrap_or_else(|| json!({}));
    legacy(kind, &params)
}

pub mod ziwei_luck;

pub mod ziwei_rules;
pub mod bazi_birth;
