//! Complete reference `/ziwei/rules` payload (`ZWRulesHelper.getRules`).
//! Source and license context: `docs/verification/2026-11-16-backend-reference-texts.md`.
use serde_json::{Map, Value};
use std::sync::OnceLock;

pub fn rules() -> Result<Value, String> {
    static PAYLOAD: OnceLock<Result<Value, String>> = OnceLock::new();
    PAYLOAD.get_or_init(|| {
        let original: Value = serde_json::from_str(include_str!("../data/zwrules.json"))
            .map_err(|e| format!("ziwei rules: invalid ZWRules resource: {e}"))?;
        let sihua: Value = serde_json::from_str(include_str!("../data/zwrulesihua.json"))
            .map_err(|e| format!("ziwei rules: invalid ZWRuleSihua resource: {e}"))?;
        if !original.is_object() || !sihua.is_object() {
            return Err("ziwei rules: expected two resource objects".into());
        }
        let mut output = Map::new();
        output.insert("ZWRules".into(), original);
        output.insert("ZWRuleSihua".into(), sihua);
        Ok(Value::Object(output))
    }).clone()
}
