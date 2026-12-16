//! relocation — /astroextra/relocation（`astroextra.py:1995-2048 build_relocation`）的 Rust 端口。
//!
//! 自 `crate::astro_derived` 提出；共享 helper 仍留在原文件。

use crate::astro_derived::{astroextra_args, derived_chart, python_chart_params, terms_variant_of};
use crate::{calculate_engine_error as engine_err, ContractError, Validated};
use serde_json::{json, Value};
/// `/astroextra/relocation`（`astroextra.py:1995-2048 build_relocation`）。
pub fn relocation(v: &Validated) -> Result<Value, ContractError> {
    let args = astroextra_args(v);
    let natal_lat = args.get("lat").cloned().unwrap_or(Value::Null);
    let natal_lon = args.get("lon").cloned().unwrap_or(Value::Null);
    // `:2002-2003 data.get('relocLat') or data.get('reloc_lat') or natal_lat`
    // `map_arguments` 恒插入 `relocLat/relocLon`（缺口回 0 方向串），故以**请求是否带选项**判定
    // 是否真给了异地坐标（否则会退化成「搬到 0n00/0e00」）。
    let relocated = v.options.contains_key("relocationLatitude")
        || v.options.contains_key("relocationLongitude");
    let reloc_lat = if relocated {
        args.get("relocLat").cloned().unwrap_or_else(|| natal_lat.clone())
    } else {
        natal_lat.clone()
    };
    let reloc_lon = if relocated {
        args.get("relocLon").cloned().unwrap_or_else(|| natal_lon.clone())
    } else {
        natal_lon.clone()
    };
    // `:2005-2009`：出生时刻（UT）不变，只换经纬；`tradition/predictive` 强制 false。
    let mut data = args.clone();
    if let Some(map) = data.as_object_mut() {
        map.insert("lat".into(), reloc_lat.clone());
        map.insert("lon".into(), reloc_lon.clone());
        map.insert("tradition".into(), Value::Bool(false));
        map.insert("predictive".into(), Value::Bool(false));
    }
    let pc = kinperchart::PerChart::new(&data).map_err(engine_err)?;
    let raw = pc.chart().get("params").cloned().unwrap_or(Value::Null);
    let params = python_chart_params(
        &raw,
        &data,
        terms_variant_of(args.get("termsVariant")),
        &[
            ("relocation", json!(true)),
            ("natalLat", natal_lat.clone()),
            ("natalLon", natal_lon.clone()),
        ],
    );
    let chart = derived_chart(&pc, params)?;
    let mut result = json!({
        "chart": chart,
        "relocLat": reloc_lat,
        "relocLon": reloc_lon,
        "natalLat": natal_lat,
        "natalLon": natal_lon,
    });
    xuanyu_ephe::java_json::chart_result(&mut result);
    Ok(result)
}
