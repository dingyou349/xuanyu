//! Complete reference `/cetian/texts` payload (`CeTianSrv.texts`).
//! Source and license context: `docs/verification/2026-11-16-backend-reference-texts.md`.
use serde_json::{Map, Value};
use std::sync::OnceLock;

pub fn texts() -> Result<Value, String> {
    static PAYLOAD: OnceLock<Result<Value, String>> = OnceLock::new();
    PAYLOAD.get_or_init(|| {
        let original: Value = serde_json::from_str(xuanyu_ephe::pack_str!(
            "shusuan",
            "cetian-yiyu-texts-original.json",
            "../resources/cetian-yiyu-texts-original.json"
        ))
        .map_err(|e| format!("cetian texts: invalid resource: {e}"))?;
        if !original.is_object() {
            return Err("cetian texts: expected a text collection".into());
        }
        let mut output = Map::new();
        output.insert("texts".into(), original);
        Ok(Value::Object(output))
    }).clone()
}
