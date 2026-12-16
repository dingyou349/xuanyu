//! profection — /predict/profection（`perpredict.py` 年主/月主小限旋转盘）的 Rust 端口。
//!
//! 自 `crate::astro_predictive` 提出；`NatalChart` / `solar_return_jd` / `target_moment` /
//! `ephemeris_session` / `aspects_to_natal` / `chart_order_objects` / `source_truthy` /
//! `TROPICAL_YEAR` 仍留在原文件共享。

use crate::astro_predictive::{
    aspects_to_natal, ephemeris_session, solar_return_jd, source_truthy, target_moment, NatalChart,
    TROPICAL_YEAR,
};
use crate::{java_args, ContractError, Validated};
use serde_json::{json, Value};
/// `profection`（小限 / Profection）。
///
/// provenance：
/// - `perpredict.py:3049 PerPredict.getProfectionByDate` → `{date, chart:{objects, aspects}, lots}`。
/// - `flatlib/predictives/profections.py:22 compute`：
///   `rotation = 30*round((prevSr.jd - natal.jd)/365.2421904) + 30*(date.jd - prevSr.jd)/(nextSr.jd-prevSr.jd)`；
///   `prevSr/nextSr` 由 `ephem/tools.py solarReturnJD` 以**本命太阳黄经**前后搜索得到
///   （`span<=1e-9` 时年内行度记 0，见源码注释「目标时刻恰为返照点」）。
///   原盘构造结束后临时恒星黄道上下文已清除，因此回归搜索使用默认 Lahiri 岁差。
/// - 旋转只改 `lon/sign/signlon`（`flatlib/object.py:86 relocate`），其余属性沿用本命。
pub fn profection(v: &Validated) -> Result<Value, ContractError> {
    crate::predictive_reference_api::calculate_chart_entry(v)
}

pub(crate) fn profection_workbench(v: &Validated) -> Result<Value, ContractError> {
    let args = java_args(v);
    let natal = NatalChart::load(&args)?;
    let natal_sun = natal
        .object_lon("Sun")
        .ok_or_else(|| ContractError::Engine("本命盘缺少太阳黄经".into()))?;
    let (date_text, target_jd) = target_moment(v)?;

    let mut search_args = args.clone();
    if xuanyu_ephe::chart_parameters::is_sidereal(&Value::Object(args.clone())) {
        search_args.insert("siderealAyanamsa".into(), json!("lahiri"));
    }
    let session = ephemeris_session(&search_args)?;
    let flags = xuanyu_ephe::SWIEPH | xuanyu_ephe::SPEED |
        if xuanyu_ephe::chart_parameters::is_sidereal(&Value::Object(args.clone())) { xuanyu_ephe::SIDEREAL } else { 0 };
    let prev_sr = solar_return_jd(&session, target_jd, natal_sun, false, flags)
        .map_err(ContractError::Engine)?;
    let next_sr = solar_return_jd(&session, target_jd, natal_sun, true, flags)
        .map_err(ContractError::Engine)?;
    let span = next_sr - prev_sr;
    let in_year = if span > 1e-9 {
        30.0 * (target_jd - prev_sr) / span
    } else {
        0.0
    };
    // Python round() uses ties-to-even.  Measuring from the preceding return
    // keeps the year count and the fractional rotation on the same boundary.
    let age = ((prev_sr - natal.jd) / TROPICAL_YEAR).round_ties_even();
    let rotation = 30.0 * age + in_year;

    let node_retrograde = v
        .options
        .get("nodeRetrograde")
        .map(source_truthy)
        .unwrap_or(false);
    let asporb = v.options.get("asporb").and_then(Value::as_f64).unwrap_or(1.0);

    let objects = natal.rotated_objects(rotation, node_retrograde);
    // `getAspects` 迭代盘内顺序（未排序）：见 `chart_order_objects` 的 provenance。
    let aspect_objects = natal.rotated_aspect_objects(rotation, node_retrograde);
    let aspects = aspects_to_natal(&aspect_objects, &natal.aspect_objects, asporb);
    let lots = natal.rotated_lots(rotation);

    Ok(json!({
        "date": date_text,
        "chart": { "objects": objects, "aspects": aspects },
        "lots": lots,
    }))
}

#[cfg(test)]
mod tests {
    #[test]
    fn profection_golden() {
        crate::goldens::assert_kind("profection");
    }
}
