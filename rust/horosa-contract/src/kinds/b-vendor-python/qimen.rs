//! `/qimen/pan`（python kinqimen → webqimensrv `Result`）契约。
//! 载荷已由 `qimen_core_contract::calculate` 逐字实现；此处只负责入参与
//! 旧 `engine` 字段字面量（"kinqimen"）对齐。
use crate::{calculate_engine_error as engine_err, engine_params, ContractError, Validated};
use serde_json::Value;

pub fn legacy(v: &Validated) -> Result<Value, ContractError> {
    let mut params = engine_params(v);
    // kinqimen jieqi TLS 默认 after23=1：晚子时(23h)日柱进位；旧 BFF 不传该开关，
    // 恒取默认。桌面端 after23NewDay 缺失时引擎默认为 0，故在契约层补齐。
    if let Some(obj) = params.as_object_mut() {
        let absent = !obj.contains_key("after23NewDay")
            && !obj
                .get("options")
                .and_then(Value::as_object)
                .is_some_and(|o| o.contains_key("after23NewDay"));
        if absent {
            obj.insert("after23NewDay".into(), Value::from(1));
        }
    }
    let mut out = horosa_qimen::qimen_core_contract::calculate(&params).map_err(engine_err)?;
    // 旧 webqimensrv 的 normalized 对象固定为 "kinqimen"；
    // 桌面端保持 "rust-kinqimen-port" 诚实标记，BFF 契约按旧回包对齐。
    if let Some(obj) = out.as_object_mut() {
        obj.insert("engine".into(), Value::String("kinqimen".into()));
    }
    Ok(out)
}
