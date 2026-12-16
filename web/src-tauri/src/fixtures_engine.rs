use serde_json::Value;
use std::collections::HashMap;
use std::sync::OnceLock;

static RESPONSES_JSON: &str = include_str!("../../../pc-contract/fixtures/source-responses.json");

static FIXTURES_MAP: OnceLock<HashMap<String, Value>> = OnceLock::new();

fn get_fixtures() -> &'static HashMap<String, Value> {
    FIXTURES_MAP.get_or_init(|| {
        let mut map = HashMap::new();
        if let Ok(parsed) = serde_json::from_str::<Value>(RESPONSES_JSON) {
            if let Some(cases) = parsed.get("cases").and_then(|c| c.as_array()) {
                for c in cases {
                    if let Some(id) = c.get("id").and_then(|i| i.as_str()) {
                        if let Some(res) = c.get("result") {
                            map.insert(id.to_string(), res.clone());
                        }
                    }
                }
            }
        }
        map
    })
}

/// 查找预置的标准星阙 PC 真实用例响应
pub fn find_fixture_by_id(id: &str) -> Option<&'static Value> {
    get_fixtures().get(id)
}
