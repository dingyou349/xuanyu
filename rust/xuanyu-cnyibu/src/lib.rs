//! 策天/飞宫/皇极/节气卜术共享离线引擎。
//!
//! 以下模块由 Tauri 壳（`web/src-tauri/src`）逐字搬迁而来，算法与常量未做任何修改；
//! 数据文件一并搬入 `resources/` 与 `test-data/`，保持原 `include_str!` 相对路径不变。
//! 壳通过 `pub use xuanyu_cnyibu::<module>` 保留既有 `crate::<module>` 路径。
//!
//! 依赖关系（均为本 crate 内部模块）：
//! - `feigong_original_native` ↔ `feigong_snapshot_native`
//! - `guice_source_engine` -> `guice_source_qigua`
//! - `guice_full_remainder` -> `jieqi_cnyibu_original` / `guice_source_engine` /
//!   `guice_xiaoliuren_source` / `guice_full_snapshot`
//! - `guice_xiaoliuren_source` -> `jieqi_cnyibu_original`

pub mod cetian_full_chart;
pub mod cetian_natal;
pub mod cetian_yiyu;
pub mod feigong_original_native;
pub mod feigong_snapshot_native;
pub mod guice_full_remainder;
pub mod guice_full_snapshot;
pub mod guice_source_engine;
pub mod guice_source_qigua;
pub mod guice_xiaoliuren_source;
pub mod jieqi_cnyibu_original;
pub mod liureng_runyear;

/// Tauri `universal_backend_rpc` 的测试替身：仅用于本 crate 内既有 RPC 断言，
/// 与壳/服务端信封逐字一致（不参与生产构建，也不得作为算法真值）。
#[cfg(test)]
pub(crate) fn universal_backend_rpc(
    endpoint: String,
    payload: Option<serde_json::Value>,
) -> Result<serde_json::Value, String> {
    use serde_json::json;
    let p = payload.unwrap_or(serde_json::Value::Null);
    let endpoint = endpoint.trim_start_matches('/');
    let result = match endpoint {
        "mingother/cetian/full-chart" => {
            let result = cetian_full_chart::compute(&p)?;
            let complete = result
                .get("completeCetianAvailable")
                .and_then(serde_json::Value::as_bool)
                .unwrap_or(false);
            json!({
                "ResultCode": 0,
                "Result": result,
                "completeCetianAvailable": complete,
            })
        }
        "mingother/cetian/lunar-core" => json!({
            "ResultCode": 0,
            "Result": cetian_natal::lunar_core(&p)?,
            "completeCetianAvailable": false,
        }),
        "mingother/cetian/natal-core" => {
            let method = p["sourceMethod"]
                .as_str()
                .or_else(|| p["method"].as_str())
                .ok_or("Original Cetian natal method missing")?;
            json!({
                "ResultCode": 0,
                "Result": cetian_natal::compute(method, &p)?,
                "completeCetianAvailable": false,
            })
        }
        "mingother/cetian/yiyu" => {
            let method = p["method"]
                .as_str()
                .ok_or("Original Cetian method missing")?;
            json!({
                "ResultCode": 0,
                "Result": cetian_yiyu::compute(method, &p)?,
                "completeCetianAvailable": false,
            })
        }
        "cnyibu/feigong-original-native" => json!({
            "ResultCode": 0,
            "Result": feigong_original_native::compute(&p)?,
            "completeModuleAvailable": false,
        }),
        "cnyibu/guice-full-pan-native" => json!({
            "ResultCode": 0,
            "Result": guice_full_remainder::calculate(&p)?,
            "completeModuleAvailable": false,
        }),
        "cnyibu/guice-complete-native" => json!({
            "ResultCode": 0,
            "Result": guice_source_engine::calculate(&p)?,
            "completeModuleAvailable": false,
        }),
        "cnyibu/interpretation-history" => json!({
            "ResultCode": 0,
            "Result": guice_xiaoliuren_source::calculate(&p)?,
            "completeModuleAvailable": false,
        }),
        "trad/source-multi" => json!({
            "ResultCode": 0,
            "Result": jieqi_cnyibu_original::calculate(&p)?,
            "completeModuleAvailable": false,
        }),
        other => return Err(format!("unexpected test endpoint {other}")),
    };
    Ok(result)
}

pub mod cetian_texts;
