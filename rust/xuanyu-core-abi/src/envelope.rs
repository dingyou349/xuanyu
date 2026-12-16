//! calculate 外壳：与 axum POST /api/v1/charts/calculate 逐行等价，native 与 wasm 共用同一份。
//!
//! 为什么不是直接调 xuanyu_service::calculate_at：xuanyu-service 依赖 axum/tokio/sqlx/
//! tower-http，无法编译到 wasm32。去掉这些依赖后，calculate_at 的全部语义就是
//!
//! ```text
//! validate(body) -> has_legacy(kind) -> calculate_legacy_at(v, today) -> 包外壳
//! ```
//!
//! 本文件逐行照抄这段语义（不做任何取整/格式化/默认值/字段增删/额外分支），
//! 由 tests/abi_goldens.rs 用 377 例金标证明：ABI(native) 与 xuanyu_service::calculate_at
//! 除 calculatedAt 的字面值外逐字节相等。禁止在这里加任何「为 wasm 特调」的逻辑。

use serde_json::json;
use serde_json::Value;

/// 400 统一文案（与 xuanyu-service、Java ApiError、Node apiErrors.invalidInput 同字）。
pub const INVALID_INPUT_MESSAGE: &str = "请求参数不正确";

/// 501 统一文案（与 xuanyu_service::calculate_at 同字）。
pub const NOT_MIGRATED_MESSAGE: &str = "技法迁移中：Rust 引擎尚未实现该模块（不回落 Java/Python）";

/// 成功响应里的引擎版本标识（与 xuanyu_service::calculate_at 同字）。
pub const CORE_VERSION: &str = "rust-engine";

fn failure(status: u16, code: &str, message: &str) -> (u16, Value) {
    (
        status,
        json!({ "code": code, "message": message }),
    )
}

/// 计算入口：返回 (HTTP 状态码, 响应体)。
///
/// 状态码不进 JSON；调用方（C ABI / wasm 胶水）只把响应体交给上层。
pub fn calculate_envelope(
    body: &Value,
    today: (i64, i64, i64),
    calculated_at: &str,
) -> (u16, Value) {
    use xuanyu_contract::ContractError;

    let validated = match xuanyu_contract::validate(body) {
        Ok(value) => value,
        Err(ContractError::InvalidInput) => {
            return failure(400, "INVALID_INPUT", INVALID_INPUT_MESSAGE)
        }
        Err(ContractError::Engine(message)) => return failure(500, "ENGINE_ERROR", &message),
    };
    if !xuanyu_contract::has_legacy(validated.module.kind) {
        return failure(501, "NOT_MIGRATED", NOT_MIGRATED_MESSAGE);
    }
    match xuanyu_contract::calculate_legacy_at(&validated, today) {
        Ok(result) => (
            200,
            json!({
                "kind": body.get("kind").cloned().unwrap_or(Value::Null),
                "name": body.get("name").cloned().unwrap_or(Value::Null),
                "params": validated.params,
                "coreVersion": CORE_VERSION,
                "result": result,
                "calculatedAt": calculated_at,
            }),
        ),
        Err(ContractError::InvalidInput) => failure(400, "INVALID_INPUT", INVALID_INPUT_MESSAGE),
        Err(ContractError::Engine(message)) => failure(500, "ENGINE_ERROR", &message),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn bazi_request() -> Value {
        json!({
            "kind": "bazi",
            "name": "envelope-smoke",
            "params": {
                "date": "1990-01-01",
                "time": "12:00:00",
                "zone": "+08:00",
                "latitude": 39.9,
                "longitude": 116.4,
                "gender": "male"
            }
        })
    }

    #[test]
    fn invalid_input_is_400_with_unified_message() {
        let (status, body) = calculate_envelope(&json!({}), (2026, 10, 23), "T");
        assert_eq!(status, 400);
        assert_eq!(body["code"], json!("INVALID_INPUT"));
        assert_eq!(body["message"], json!(INVALID_INPUT_MESSAGE));
    }

    #[test]
    fn unknown_kind_is_400_not_501() {
        let mut request = bazi_request();
        request["kind"] = json!("no-such-kind");
        let (status, body) = calculate_envelope(&request, (2026, 10, 23), "T");
        assert_eq!(status, 400);
        assert_eq!(body["code"], json!("INVALID_INPUT"));
    }

    #[test]
    fn success_echoes_request_and_pins_calculated_at() {
        let (status, body) = calculate_envelope(&bazi_request(), (2026, 10, 23), "PINNED");
        assert_eq!(status, 200);
        assert_eq!(body["kind"], json!("bazi"));
        assert_eq!(body["name"], json!("envelope-smoke"));
        assert_eq!(body["coreVersion"], json!(CORE_VERSION));
        assert_eq!(body["calculatedAt"], json!("PINNED"));
        assert!(body["result"].is_object());
    }
}
