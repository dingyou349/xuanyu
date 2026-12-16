use serde_json::{Map, Value};

use super::{params, queries, textquery};

/// Search is the reference service's event-card search, not a cross-domain
/// search of the browser's abbreviated assets.
pub(super) fn handle(payload: &Value) -> Result<Value, String> {
    if textquery::query(payload, &["q", "query"]).is_empty() {
        return Ok(Value::Array(Vec::new()));
    }

    // `/search` accepts only these filters. A stray `dynasty` must not turn
    // it into the separate `/events` endpoint.
    let mut search_payload = Map::new();
    for key in ["q", "query", "q_any", "tradition"] {
        if let Some(value) = payload.get(key) {
            search_payload.insert(key.to_owned(), value.clone());
        }
    }
    let limit = params::int_param(payload, "limit").unwrap_or(30).max(1);
    let limit = usize::try_from(limit).unwrap_or(usize::MAX);
    let events = queries::load_events()?;
    let filtered = queries::filter_events(&events, &Value::Object(search_payload));
    Ok(Value::Array(
        filtered
            .iter()
            .take(limit)
            .map(queries::event_card)
            .collect(),
    ))
}
