//! Read-only editorial queries, ported from the reference `editorial.py` and
//! the parameter handling in `webxuanshisrv.py`.

use std::collections::HashMap;

use rusqlite::{params_from_iter, types::Value as SqlValue, Connection};
use serde_json::{json, Map, Value};

use super::{db, params, textquery};

type ResultValue<T> = Result<T, String>;

fn query_rows(conn: &Connection, sql: &str, args: &[SqlValue]) -> ResultValue<Vec<Value>> {
    let mut stmt = conn
        .prepare(sql)
        .map_err(|e| format!("玄学史编辑查询: {e}"))?;
    let rows = stmt
        .query_map(params_from_iter(args.iter()), db::row_to_value)
        .map_err(|e| format!("玄学史编辑查询: {e}"))?;
    rows.collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|e| format!("玄学史编辑查询: {e}"))
}

fn query_row(conn: &Connection, sql: &str, args: &[SqlValue]) -> ResultValue<Value> {
    Ok(query_rows(conn, sql, args)?
        .into_iter()
        .next()
        .unwrap_or(Value::Null))
}

fn text(value: impl Into<String>) -> SqlValue {
    SqlValue::Text(value.into())
}

fn json_to_sql(value: &Value) -> SqlValue {
    match value {
        Value::String(s) => text(s.clone()),
        Value::Number(n) if n.is_i64() => SqlValue::Integer(n.as_i64().unwrap()),
        Value::Number(n) => SqlValue::Real(n.as_f64().unwrap_or_default()),
        Value::Bool(b) => SqlValue::Integer(i64::from(*b)),
        _ => SqlValue::Null,
    }
}

fn add_filter(
    clauses: &mut Vec<String>,
    args: &mut Vec<SqlValue>,
    column: &str,
    value: Option<String>,
) {
    if let Some(value) = value {
        clauses.push(format!("{column}=?"));
        args.push(text(value));
    }
}

fn add_search(
    clauses: &mut Vec<String>,
    args: &mut Vec<SqlValue>,
    columns: &[&str],
    alternatives: &[String],
) {
    if !alternatives.is_empty() {
        let (clause, values) = textquery::like_any(columns, alternatives);
        clauses.push(clause);
        args.extend(values.into_iter().map(text));
    }
}

fn where_sql(clauses: &[String]) -> String {
    if clauses.is_empty() {
        String::new()
    } else {
        format!(" WHERE {}", clauses.join(" AND "))
    }
}

fn figure_dynasties(conn: &Connection, status: Option<&str>) -> ResultValue<Vec<Value>> {
    let mut sql = "SELECT dynasty AS d, COUNT(*) AS n FROM figure WHERE dynasty IS NOT NULL AND dynasty <> ''".to_string();
    let mut args = Vec::new();
    if let Some(status) = status {
        sql.push_str(" AND status IN (?)");
        args.push(text(status));
    }
    sql.push_str(" GROUP BY dynasty");
    let mut records = query_rows(conn, &sql, &args)?;
    // Unknown names retain SQLite GROUP BY's order, as with Python's stable sort.
    const MACROS: &[&str] = &[
        "西周",
        "春秋",
        "战国",
        "秦",
        "西汉",
        "新莽",
        "东汉",
        "三国",
        "西晋",
        "东晋",
        "十六国",
        "南朝",
        "北朝",
        "隋",
        "唐",
        "五代",
        "北宋",
        "南宋",
        "辽",
        "金",
        "西夏",
        "元",
        "明",
    ];
    records.sort_by_key(|row| {
        MACROS
            .iter()
            .position(|name| Some(*name) == row["d"].as_str())
            .unwrap_or(999)
    });
    Ok(records
        .into_iter()
        .filter_map(|row| {
            row["d"]
                .as_str()
                .filter(|name| !name.is_empty())
                .map(|name| json!([name, row["n"]]))
        })
        .collect())
}

fn figures(payload: &Value) -> ResultValue<Value> {
    let conn = db::editorial_conn()?;
    let status = params::str_param(payload, "status").unwrap_or_else(|| "published".into());
    let status = if status == "all" { None } else { Some(status) };
    let mut clauses = Vec::new();
    let mut args = Vec::new();
    add_filter(&mut clauses, &mut args, "status", status.clone());
    add_filter(
        &mut clauses,
        &mut args,
        "dynasty",
        params::str_param(payload, "dynasty"),
    );
    let query = textquery::query(payload, &["q"]);
    add_search(
        &mut clauses,
        &mut args,
        &["name", "alt_names", "pinyin"],
        &query,
    );
    let condition = where_sql(&clauses);
    let total = query_row(
        &conn,
        &format!("SELECT COUNT(*) AS n FROM figure{condition}"),
        &args,
    )?;
    let limit = params::int_param(payload, "limit").unwrap_or(100);
    let offset = params::int_param(payload, "offset").unwrap_or(0);
    args.push(SqlValue::Integer(limit));
    args.push(SqlValue::Integer(offset));
    let items = query_rows(&conn, &format!(
        "SELECT * FROM figure{condition} ORDER BY (birth_year IS NULL), birth_year, name LIMIT ? OFFSET ?"
    ), &args)?;
    Ok(
        json!({"items": items, "total": total["n"], "limit": limit, "offset": offset,
        "dynasties": figure_dynasties(&conn, status.as_deref())?}),
    )
}

fn truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64().map(|n| n != 0.0).unwrap_or(false),
        Value::String(s) => !s.is_empty(),
        Value::Array(a) => !a.is_empty(),
        Value::Object(o) => !o.is_empty(),
    }
}

fn field(row: Option<&Value>, key: &str) -> Value {
    row.and_then(|v| v.get(key)).cloned().unwrap_or(Value::Null)
}

fn nonempty_or(value: Value, fallback: Value) -> Value {
    if truthy(&value) {
        value
    } else {
        fallback
    }
}

fn related_events(conn: &Connection, figure_id: &Value) -> ResultValue<Vec<Value>> {
    let links = query_rows(conn,
        "SELECT link_ref, note, sort_order FROM figure_link WHERE figure_id=? AND link_kind='event' ORDER BY sort_order LIMIT ?",
        &[json_to_sql(figure_id), SqlValue::Integer(60)])?;
    if links.is_empty() {
        return Ok(Vec::new());
    }
    let refs: Vec<SqlValue> = links
        .iter()
        .map(|row| json_to_sql(&row["link_ref"]))
        .collect();
    let placeholders = std::iter::repeat("?")
        .take(refs.len())
        .collect::<Vec<_>>()
        .join(",");
    let translations = query_rows(conn, &format!(
        "SELECT source_ref, original_text, modern_text, status FROM translation WHERE source_kind='event_card' AND source_ref IN ({placeholders})"
    ), &refs)?;
    let public = db::public_conn()?;
    let metadata = query_rows(&public, &format!(
        "SELECT event_id, title, history, volume_no, citation, period, region, evidence, techniques, operators, targets, original_text FROM xuanxue_event WHERE event_id IN ({placeholders})"
    ), &refs)?;
    let mut trans_map = HashMap::<String, Value>::new();
    let mut meta_map = HashMap::<String, Value>::new();
    for row in translations {
        if let Some(key) = row["source_ref"].as_str() {
            trans_map.insert(key.to_owned(), row);
        }
    }
    for row in metadata {
        if let Some(key) = row["event_id"].as_str() {
            meta_map.insert(key.to_owned(), row);
        }
    }
    Ok(links.into_iter().map(|link| {
        let key = link["link_ref"].as_str();
        let trans = key.and_then(|key| trans_map.get(key));
        let meta = key.and_then(|key| meta_map.get(key));
        let empty = || Value::String(String::new());
        let original = if trans.is_some() { field(trans, "original_text") } else { field(meta, "original_text") };
        json!({
            "event_id": link["link_ref"],
            "title": nonempty_or(field(meta, "title"), nonempty_or(link["note"].clone(), json!("未命名事件"))),
            "history": field(meta, "history"), "volume": field(meta, "volume_no"),
            "citation": field(meta, "citation"), "period": field(meta, "period"),
            "region": field(meta, "region"), "evidence": field(meta, "evidence"),
            "techniques": nonempty_or(field(meta, "techniques"), empty()),
            "operators": nonempty_or(field(meta, "operators"), empty()),
            "targets": nonempty_or(field(meta, "targets"), empty()),
            "original_text": nonempty_or(original, empty()),
            "modern_text": nonempty_or(field(trans, "modern_text"), empty()),
            "translation_status": field(trans, "status"),
        })
    }).collect())
}

const STORY_SELECT: &str = "SELECT s.*, c.slug AS channel_slug, c.name AS channel_name, c.icon AS channel_icon, c.accent_color AS channel_color FROM story s LEFT JOIN channel c ON c.id=s.channel_id";

fn detail(conn: &Connection, kind: &str, slug: &str) -> ResultValue<Value> {
    if slug.is_empty() {
        return Ok(Value::Null);
    }
    let sql = match kind {
        "figure" => "SELECT * FROM figure WHERE slug=?".to_string(),
        "story" => format!("{STORY_SELECT} WHERE s.slug=?"),
        "technique" => "SELECT * FROM technique WHERE slug=?".to_string(),
        "celestial_term" => "SELECT * FROM celestial_term WHERE slug=?".to_string(),
        "dynasty" => "SELECT * FROM dynasty_term WHERE slug=?".to_string(),
        _ => return Err(format!("未知的玄学史编辑详情类型: {kind}")),
    };
    let mut record = query_row(conn, &sql, &[text(slug)])?;
    if record.is_null() {
        return Ok(record);
    }
    let id = json_to_sql(&record["id"]);
    match kind {
        "figure" => {
            let links = query_rows(
                conn,
                "SELECT * FROM figure_link WHERE figure_id=? ORDER BY sort_order, link_ref",
                &[id],
            )?;
            let events = related_events(conn, &record["id"])?;
            record["links"] = json!(links);
            record["related_events"] = json!(events);
        }
        "story" => {
            let sources = query_rows(
                conn,
                "SELECT * FROM story_source WHERE story_id=? ORDER BY sort_order, id",
                &[id.clone()],
            )?;
            let tags = query_rows(conn, "SELECT t.* FROM story_tag st JOIN content_tag t ON t.id=st.tag_id WHERE st.story_id=?", &[id])?;
            record["sources"] = json!(sources);
            record["tags"] = json!(tags);
        }
        "technique" => {
            let links = query_rows(
                conn,
                "SELECT * FROM technique_link WHERE technique_id=? ORDER BY sort_order",
                &[id],
            )?;
            record["links"] = json!(links);
        }
        _ => {}
    }
    Ok(record)
}

pub(super) fn get_detail(kind: &str, slug: &str) -> ResultValue<Value> {
    detail(&db::editorial_conn()?, kind, slug)
}

fn stories(payload: &Value) -> ResultValue<Value> {
    let conn = db::editorial_conn()?;
    let mut clauses = Vec::new();
    let mut args = Vec::new();
    add_filter(
        &mut clauses,
        &mut args,
        "s.status",
        Some(params::str_param(payload, "status").unwrap_or_else(|| "published".into())),
    );
    add_filter(
        &mut clauses,
        &mut args,
        "c.slug",
        params::str_param(payload, "channel_slug")
            .or_else(|| params::str_param(payload, "channelSlug")),
    );
    add_filter(
        &mut clauses,
        &mut args,
        "s.dynasty",
        params::str_param(payload, "dynasty"),
    );
    add_filter(
        &mut clauses,
        &mut args,
        "s.primary_figure_slug",
        params::str_param(payload, "figure_slug")
            .or_else(|| params::str_param(payload, "figureSlug")),
    );
    add_filter(
        &mut clauses,
        &mut args,
        "s.primary_technique_slug",
        params::str_param(payload, "technique_slug")
            .or_else(|| params::str_param(payload, "techniqueSlug")),
    );
    let query = textquery::query(payload, &["search_text", "q"]);
    add_search(
        &mut clauses,
        &mut args,
        &["s.title", "s.subtitle", "s.summary", "s.body_md"],
        &query,
    );
    args.push(SqlValue::Integer(
        params::int_param(payload, "limit").unwrap_or(50),
    ));
    args.push(SqlValue::Integer(
        params::int_param(payload, "offset").unwrap_or(0),
    ));
    Ok(json!(query_rows(
        &conn,
        &format!(
            "{STORY_SELECT}{} ORDER BY s.published_at DESC, s.updated_at DESC LIMIT ? OFFSET ?",
            where_sql(&clauses)
        ),
        &args
    )?))
}

fn simple_list(
    conn: &Connection,
    table: &str,
    status: &str,
    extra: Option<String>,
) -> ResultValue<Value> {
    let mut clauses = vec!["status=?".to_string()];
    let mut args = vec![text(status)];
    if table == "technique" {
        add_filter(&mut clauses, &mut args, "category", extra);
    }
    let order = if table == "dynasty_term" {
        "(span_start IS NULL), span_start, name"
    } else {
        "name"
    };
    Ok(json!(query_rows(
        conn,
        &format!(
            "SELECT * FROM {table}{} ORDER BY {order}",
            where_sql(&clauses)
        ),
        &args
    )?))
}

pub(super) fn handle(action: &str, payload: &Value) -> ResultValue<Value> {
    match action {
        "figures" => figures(payload),
        "stories" => stories(payload),
        "figure" | "story" | "technique" | "celestial_term" | "dynasty" => get_detail(
            action,
            &params::str_param(payload, "slug").unwrap_or_default(),
        ),
        "techniques" | "celestial_terms" | "dynasties" => {
            let conn = db::editorial_conn()?;
            let table = match action {
                "techniques" => "technique",
                "celestial_terms" => "celestial_term",
                _ => "dynasty_term",
            };
            let status = params::str_param(payload, "status").unwrap_or_else(|| "published".into());
            simple_list(
                &conn,
                table,
                &status,
                params::str_param(payload, "category"),
            )
        }
        "channels" => {
            let conn = db::editorial_conn()?;
            let only_published = params::bool_param(payload, "only_published")
                .or_else(|| params::bool_param(payload, "onlyPublished"))
                .unwrap_or(true);
            let filter = if only_published {
                " WHERE c.is_published=1"
            } else {
                ""
            };
            Ok(json!(query_rows(&conn, &format!("SELECT c.*, (SELECT COUNT(*) FROM story s WHERE s.channel_id=c.id AND s.status='published') AS story_count FROM channel c{filter} ORDER BY c.sort_order, c.id"), &[])?))
        }
        _ => Err(format!("未知的玄学史编辑 action: {action}")),
    }
}

pub(super) fn editorial_stats() -> ResultValue<Value> {
    let conn = db::editorial_conn()?;
    let counts = [
        ("channels", "SELECT COUNT(*) AS n FROM channel WHERE is_published=1"),
        ("stories_published", "SELECT COUNT(*) AS n FROM story WHERE status='published'"),
        ("figures_published", "SELECT COUNT(*) AS n FROM figure WHERE status='published'"),
        ("figures_total", "SELECT COUNT(*) AS n FROM figure WHERE status IN ('published','auto')"),
        ("techniques_published", "SELECT COUNT(*) AS n FROM technique WHERE status='published'"),
        ("celestial_terms", "SELECT COUNT(*) AS n FROM celestial_term WHERE status='published'"),
        ("dynasty_terms", "SELECT COUNT(*) AS n FROM dynasty_term WHERE status='published'"),
        ("translations_published", "SELECT COUNT(*) AS n FROM translation WHERE status IN ('published','published-partial')"),
        ("daily_picks", "SELECT COUNT(*) AS n FROM daily_pick"),
    ];
    let mut result = Map::new();
    for (key, sql) in counts {
        result.insert(key.to_string(), query_row(&conn, sql, &[])?["n"].clone());
    }
    Ok(Value::Object(result))
}

pub(super) fn resolve_daily(payload: &Value) -> ResultValue<Value> {
    let conn = db::editorial_conn()?;
    let date =
        params::str_param(payload, "date_key").or_else(|| params::str_param(payload, "dateKey"));
    let mut pick = if let Some(date) = date {
        query_row(
            &conn,
            "SELECT * FROM daily_pick WHERE date_key=?",
            &[text(date)],
        )?
    } else {
        Value::Null
    };
    if pick.is_null() {
        pick = query_row(
            &conn,
            "SELECT * FROM daily_pick ORDER BY date_key DESC LIMIT 1",
            &[],
        )?;
    }
    if pick.is_null() {
        return Ok(Value::Null);
    }
    let kind = pick["pick_kind"].as_str().unwrap_or("");
    let slug = pick["pick_ref"].as_str().unwrap_or("");
    let target = match kind {
        "figure" | "story" | "technique" | "celestial_term" => detail(&conn, kind, slug)?,
        "celestial_event" => {
            super::celestial::handle("celestial_event", &json!({"event_id": slug}))?
        }
        // The reference does not resolve dynasty_term, even if a pick uses it.
        _ => Value::Null,
    };
    pick["target"] = target;
    Ok(pick)
}
