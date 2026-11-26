//! zodiacalrelease — /predict/zodiacalrelease（黄道释放）的 Rust 端口。
//!
//! 自 `crate::astro_predictive` 提出；`LIST_SIGNS` 仍留在原文件共享。

use crate::astro_predictive::LIST_SIGNS;
use crate::{java_args, ContractError, Validated};
use serde_json::{json, Value};
/// `zodiacalrelease`（黄道释放 / Zodiacal Releasing）。
///
/// provenance：`astropy/astrostudy/zreleasing.py`
/// - `compute(perchart, startSign, stopLevelIdx=3)`：顶层循环，`totaldays = 36524.21904`，
///   每轮 `computeLevel(sign, nextDate, 0, stopLevelIdx)`，`cnt += level[`days`]`，
///   `nextDate = Datetime.fromJD(nextDate.jd + days, zone)`，星座 `(idx+1) % 12`。
/// - `computeLevel/computeLevelInfo/_truncateLevel`：已由 `horosa_western::western_time_lords` 的
///   `zr-level` 分支逐字移植（该模块头标注 sources: astrostudy/zreleasing.py，并有 76 例
///   `western-time-lords-source-oracle` 金标）。本函数只补顶层循环与参数归一，不重算数值。
pub fn zodiacalrelease(v: &Validated) -> Result<Value, ContractError> {
    let args = Value::Object(java_args(v));
    let chart_time =
        horosa_ephe::chart_parameters::chart_time(&args).map_err(|_| ContractError::InvalidInput)?;
    let zone = args
        .get("zone")
        .and_then(Value::as_str)
        .unwrap_or("+00:00")
        .to_string();
    // 旧 core 端点参数名：startSign / stopLevelIdx（缺省 Aries / 3）。
    let start_sign = v
        .options
        .get("startSign")
        .and_then(Value::as_str)
        .unwrap_or("Aries");
    let stop_level = v
        .options
        .get("stopLevelIdx")
        .and_then(Value::as_u64)
        .unwrap_or(3);
    if stop_level > 3 {
        // 原版 computeLevel 对 stopLevelIdx>3 直接返回 None，顶层随后 TypeError；
        // 旧 BFF 不会发出这种请求，这里按无效入参拒绝而不是编造结果。
        return Err(ContractError::InvalidInput);
    }
    let mut idx = LIST_SIGNS
        .iter()
        .position(|sign| *sign == start_sign)
        .ok_or(ContractError::InvalidInput)?;

    const TOTAL_DAYS: f64 = 36524.21904;
    let mut jd = chart_time.jd;
    let mut elapsed = 0.0_f64;
    let mut zr: Vec<Value> = Vec::new();
    while elapsed < TOTAL_DAYS {
        let level = horosa_western::western_time_lords::compute_western_time_lord(
            "zr-level",
            &json!({
                "jd": jd,
                "zone": zone,
                "sign": LIST_SIGNS[idx],
                "levelIdx": 0,
                "stopLevelIdx": stop_level,
            }),
        )
        .map_err(ContractError::Engine)?;
        if level.is_null() {
            return Err(ContractError::Engine("黄道释放层级计算失败".into()));
        }
        let days = level["days"]
            .as_f64()
            .ok_or_else(|| ContractError::Engine("黄道释放层级缺少 days 字段".into()))?;
        zr.push(level);
        elapsed += days;
        jd += days;
        idx = (idx + 1) % 12;
    }
    Ok(json!({ "zr": zr }))
}

#[cfg(test)]
mod tests {
    #[test]
    fn zodiacalrelease_golden() {
        crate::goldens::assert_kind("zodiacalrelease");
    }
}
