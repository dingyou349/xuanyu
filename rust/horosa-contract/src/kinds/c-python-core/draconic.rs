//! draconic — /astroextra/draconic（`astroextra.py:2468-2527 build_draconic`）的 Rust 端口。
//!
//! 自 `crate::astro_derived` 提出；共享 helper 仍留在原文件。

use crate::astro_derived::{
    astroextra_args, derived_chart, derived_conjunctions, derived_positions, python_chart_params,
    terms_variant_of,
};
use crate::{calculate_engine_error as engine_err, ContractError, Validated};
use serde_json::{json, Value};
/// `/astroextra/draconic`（`astroextra.py:2468-2527 build_draconic`）。
pub fn draconic(v: &Validated) -> Result<Value, ContractError> {
    let args = astroextra_args(v);
    let orb = args.get("orb").and_then(Value::as_f64).unwrap_or(2.0);
    let mut pc = kinperchart::PerChart::new(&args).map_err(engine_err)?;
    // `:2475-2476 node = perchart.chart.getObject(const.NORTH_NODE); node_lon = norm360(node.lon)`
    let node_lon = horosa_western::astroextra_engine::norm360(
        pc.object_lon("North Node")
            .ok_or_else(|| ContractError::Engine("draconic: 盘面缺少 North Node".to_string()))?,
    );
    let positions = derived_positions(
        &pc,
        &|lon| horosa_western::astroextra_engine::norm360(lon - node_lon),
        None,
    );
    let conjunctions = derived_conjunctions(&positions, orb);
    // `:2496 DraconicChart(perchart).apply()`
    pc.warp_draconic().map_err(engine_err)?;
    let raw = pc.chart().get("params").cloned().unwrap_or(Value::Null);
    let mut params = python_chart_params(&raw, &args, terms_variant_of(args.get("termsVariant")), &[]);
    // This legacy contract uses whole-sign houses; 3.13.2 reports that choice.
    params["draconicHouses"] = json!("whole");
    let chart = derived_chart(&pc, params)?;
    Ok(json!({
        "nodeLon": node_lon,
        "positions": positions,
        "conjunctions": conjunctions,
        "chart": chart,
    }))
}
