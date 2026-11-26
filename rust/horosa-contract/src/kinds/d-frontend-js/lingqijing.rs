//! lingqijing（灵棋经）契约入口。
//!
//! **实现在 `horosa-qimen::lingqi_engine`**（`rust/horosa-qimen/src/lingqi_engine.rs`，344 行，
//! Python `astropy/astrostudy/lingqi.py` 的逐行端口）；本文件只做入口转发，不复制算法。
//! 选择「薄转发」而非「整体搬进契约层」的理由：算法已带金标归属 `horosa-qimen`，搬走会让该 crate
//! 失去唯一实现与测试，且会与本任务「只 move 不改语义」的硬约束冲突（跨 crate 搬动会牵动依赖与测试）。

use crate::{ContractError, Validated};
use serde_json::{json, Value};

/// `lingqijing` 契约入口（旧 BFF `/lingqijing/*` 的核心调用）。
///
/// 旧前端把三才棋数放在 `counts` 里直接调引擎；契约层用 `up/middle/down` 三个
/// 0..4 的选项表达，这里还原成引擎要的 `counts`。
pub fn lingqijing(v: &Validated) -> Result<Value, ContractError> {
    let mut params = v.params.clone();
    // 未显式给棋数时保持旧口径（空白待掷态）；只有请求确实带了 up/middle/down
    // 才还原成引擎的 counts，避免「打开模块=直接出卦」。
    let explicit = v
        .params
        .get("options")
        .and_then(Value::as_object)
        .is_some_and(|o| ["up", "middle", "down"].iter().any(|k| o.contains_key(*k)));
    if explicit {
        let obj = params
            .as_object_mut()
            .ok_or(ContractError::InvalidInput)?;
        obj.insert(
            "counts".into(),
            json!([
                v.options.get("up").cloned().unwrap_or(json!(0)),
                v.options.get("middle").cloned().unwrap_or(json!(0)),
                v.options.get("down").cloned().unwrap_or(json!(0)),
            ]),
        );
    }
    horosa_qimen::lingqi_engine::compute_lingqi(&params).map_err(ContractError::Engine)
}
