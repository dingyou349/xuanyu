//! india — 印度盘（/india/chart）契约层：注入 `today`（金标 generatedAt 的 +08 日），
//! 组装 gochara / transitDate / rasiDasha 等依赖系统日的段。
//!
//! 自 `crate::astro_relative` 提出（只 move 不改语义）；`today_text` 与 `india_result`
//! 只被本 kind 使用，故一并搬入，本文件无共享依赖。

use crate::{calculate_engine_error as engine_err, map_arguments, ContractError, Validated};
use serde_json::Value;
/// `today`（UTC+8 公历日）→ 旧核心 `now_local` 文本（`%Y-%m-%d %H:%M:%S%.6f` 同格式）。
/// 时刻取 00:00:00：旧 `/india/chart` 的 today 依赖段（gochara/transitDate）只按公历日取值，
/// 金标回放（`bff_goldens`）同样只注入日期。
fn today_text(today: (i64, i64, i64)) -> String {
    format!("{:04}-{:02}-{:02} 00:00:00.000000", today.0, today.1, today.2)
}

/// `india`（`/india/chart`，旧核心 = Java `IndiaChartController#chart`）。
///
/// 本地 `india_engine::compute_india_chart` 是旧 Python India 内核 + jyotish 服务层的逐字移植
/// （`india_kernel.rs` 头注与 `india_*` 系列金标），直接给出 params/chart/…/jyotish。
/// 本函数只做入口归一（`ModuleArguments.map`）与 Java 侧的最后一步回显：
/// `IndiaChartController` 在 params 里补 `gpsLat/gpsLon`（请求未带时为 null）。
pub fn india(v: &Validated) -> Result<Value, ContractError> {
    let args = map_arguments(v);
    let computed = xuanyu_india::india_engine::compute_india_chart(&args).map_err(engine_err)?;
    india_result(computed, &args)
}

/// 与 [`india`] 相同，但把「今日」显式注入（金标回放/契约 `calculate_legacy_at` 口径）。
///
/// 旧核心 `jyotish.gochara.*.transitDate`、`jyotish.rasiDasha.kalachakra.dehachanchala.transitDate`
/// 随运行日变化；`IndiaChartController` 不冻结该时刻。契约回放以金标 `generatedAt` 的 +08:00
/// 公历日为 today（与 `bff_goldens` 的 `calculate_at` 同口径），故这里必须能注入而非读本机时钟。
pub fn india_at(v: &Validated, today: (i64, i64, i64)) -> Result<Value, ContractError> {
    let args = map_arguments(v);
    let computed = xuanyu_india::india_engine::compute_india_chart_with_now(&args, &today_text(today))
        .map_err(engine_err)?;
    india_result(computed, &args)
}

fn india_result(mut computed: Value, args: &Value) -> Result<Value, ContractError> {
    if let Some(params) = computed.get_mut("params").and_then(Value::as_object_mut) {
        params
            .entry("gpsLat")
            .or_insert_with(|| args.get("gpsLat").cloned().unwrap_or(Value::Null));
        params
            .entry("gpsLon")
            .or_insert_with(|| args.get("gpsLon").cloned().unwrap_or(Value::Null));
    }
    // `india.chart` 是**另一套 builder（30 键）**，不是 `kinperchart::chart_obj()` 的 26 键：
    // 相对 26 键 −`nakshatras/siderealAyanamsa/displayCoord`，+`moonRiseTime/moonSetTime/
    // riseSet/sunrise/sunset/moonrise/moonset` 7 键（金标 india 实测 30 键）。
    // 该 builder 由 `india_engine` 产出，契约层原样透出，**不**走 chart_obj()。
    if !computed.get("chart").is_some_and(Value::is_object) {
        return Err(ContractError::Engine(
            "india: 引擎未返回 chart 段（旧 /india/chart 的 30 键 builder）".into(),
        ));
    }
    Ok(computed)
}

#[cfg(test)]
mod tests {
        #[test]
        fn india_golden() {
            crate::goldens::assert_kind("india");
        }
}
