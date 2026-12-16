use serde_json::{json, Map, Value};

use super::{celestial, db, editorial, omen, period, queries};

/// Mirrors `astrostudy.xuanshi.global_summary`: every count and facet comes
/// from the full source databases rather than the browser's compact bundle.
pub(super) fn handle() -> Result<Value, String> {
    let events = queries::load_events()?;
    let mut by_tradition = Map::new();
    for event in &events {
        let tradition = event
            .get("tradition")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
            .unwrap_or("正史");
        let count = by_tradition
            .get(tradition)
            .and_then(Value::as_u64)
            .unwrap_or(0);
        by_tradition.insert(tradition.to_owned(), Value::from(count + 1));
    }

    let conn = db::public_conn()?;
    let count = |table: &str| -> Result<i64, String> {
        // Table names are fixed by this function, not request input.
        conn.query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |r| r.get(0))
            .map_err(|e| format!("无法读取玄学史 {table} 统计: {e}"))
    };
    Ok(json!({
        "counts": {
            "xuanxue_events": events.len(),
            "celestial_events": count("celestial_event")?,
            "map_points": count("map_point")?,
            "person_nodes": count("person_node")?,
        },
        "events_by_tradition": by_tradition,
        "event_facets": queries::event_facets()?,
        "celestial_summary": celestial::summarize()?,
        "editorial": editorial::editorial_stats()?,
        "omen_labels": omen::CANONICAL_LABELS,
        "period_macros": period::all_macros(),
        "health": {"public_data_exists": true, "editorial_exists": true},
    }))
}
