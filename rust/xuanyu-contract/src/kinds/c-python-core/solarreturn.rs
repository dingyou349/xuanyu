//! solarreturn — /predict/solarreturn（太阳返照盘）的 Rust 端口。
//!
//! 自 `crate::astro_predictive` 提出；返照建盘主流程 `return_chart` 仍留在原文件共享。

use crate::astro_predictive::current_return_chart_entry;
use crate::{ContractError, Validated};
use serde_json::Value;
/// `solarreturn`（太阳返照）/ `lunarreturn`（月亮返照）。
///
/// provenance：`perpredict.py:2118 getSolarReturnByDatePos`（太阳）与 `perpredict.py:2146
/// getLunarReturn`（月亮）—— 旧 BFF 传入 `targetDate/targetTime`（种子时刻）与可选的
/// `targetLatitude/targetLongitude/targetZone`（返照地）；返回：
/// `{date, pos:{lat,lon}, chart:{objects,aspects}, dirParams, lots, dirChart}`。
/// - 返照时刻：`perpredict.py:313 dateSolarReturn` / `:330 dateLunarReturn`
///   （`delta = -helper.absDistance(bodyLon, natalLon)` 起步，之后 `helper.distance` 收敛到
///   `MAX_ERROR=0.0003`，太阳步长 `0.9833`、月亮 `13.17638889`）。
/// - `chart`：flatlib `Chart(srDate, pos, zodiacal, hsys=natal.hsys, IDs=LIST_OBJECTS)` ——
///   即**未过 PerChart 富化**的裸 flatlib 对象，序列化只有 15 个属性
///   （`id,type,lon,lat,ra,decl,sign,signlon,azimuth,altitudeTrue,altitudeAppa,lonspeed,latspeed,
///   raspeed,declspeed`），故本文件要把引擎对象裁到这 15 键；`aspects` 用
///   `perpredict.py:352 getAspects(chart, asporb=-1)`（对本命 objects+angles 求相位）。
/// - `lots`：`perchart.py:3121 getPars(chart)` —— 该返照盘的 33 阿拉伯点（12 键，含 `house`）。
/// - `dirChart`：**整盘快照**（`params/chart/receptions/mutuals/declParallel/aspects/lots/surround/
///   guoStarSect`，其中 `chart` 是 `getChartObj()` 的 **26 键**）—— 需要 kinperchart 的
///   `chart_obj()`（Phase-2）/`surround()`（Phase-3）/`guo_star_sect()`（Phase-4），
///   未就绪时按 `?` 透传其 Err（**不占位**），故这两个 kind 目前整体返回 Err。
pub fn solarreturn(v: &Validated) -> Result<Value, ContractError> {
    current_return_chart_entry(v)
}

#[cfg(test)]
mod tests {
    #[test]
    fn solarreturn_golden() {
        crate::goldens::assert_kind("solarreturn");
    }
}
