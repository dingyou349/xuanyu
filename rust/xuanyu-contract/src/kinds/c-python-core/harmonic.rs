//! harmonic — /astroextra/harmonic（`astroextra.py:1933-1992 build_harmonic`）的 Rust 端口。
//!
//! 自 `crate::astro_derived` 提出；共享的 `derived_positions` / `derived_conjunctions` /
//! `python_chart_params` / `derived_chart` / `astroextra_args` / `terms_variant_of` 仍留在原文件。

use crate::astro_derived::{
    astroextra_args, derived_chart, derived_conjunctions, derived_positions, python_chart_params,
    terms_variant_of,
};
use crate::{calculate_engine_error as engine_err, ContractError, Validated};
use serde_json::{json, Value};
/// `/astroextra/harmonic`（`astroextra.py:1933-1992 build_harmonic`）。
pub fn harmonic(v: &Validated) -> Result<Value, ContractError> {
    if v.options.contains_key("siderealAyanamsa") || v.options.contains_key("westNodeType") || v.options.contains_key("orb") {
        return crate::astroextra_reference_api::calculate_java("harmonic", &crate::map_arguments(v)).map_err(engine_err);
    }
    let args = astroextra_args(v);
    // `:1935 harmonic = max(1, min(int(data['harmonic']), 360))`，缺省 9。
    let harmonic = args
        .get("harmonic")
        .and_then(|raw| raw.as_i64().or_else(|| raw.as_f64().map(|number| number as i64)))
        .unwrap_or(9)
        .clamp(1, 360);
    // `:1954 safe_float(data.get('orb', 2.0), 2.0)`。
    let orb = args.get("orb").and_then(Value::as_f64).unwrap_or(2.0);
    let mut pc = kinperchart::PerChart::new(&args).map_err(engine_err)?;
    let multiplier = harmonic as f64;
    let positions = derived_positions(
        &pc,
        &|lon| xuanyu_western::astroextra_engine::norm360(lon * multiplier),
        Some(harmonic),
    );
    let conjunctions = derived_conjunctions(&positions, orb);
    // `:1961 HarmonicChart(perchart, harmonic).apply()`
    pc.warp_harmonic(harmonic).map_err(engine_err)?;
    let raw = pc.chart().get("params").cloned().unwrap_or(Value::Null);
    let params = python_chart_params(
        &raw,
        &args,
        terms_variant_of(args.get("termsVariant")),
        &[("harmonic", json!(harmonic))],
    );
    let chart = derived_chart(&pc, params)?;
    let mut result = json!({
        "harmonic": harmonic,
        "positions": positions,
        "conjunctions": conjunctions,
        "chart": chart,
    });
    xuanyu_ephe::java_json::chart_result(&mut result);
    Ok(result)
}
