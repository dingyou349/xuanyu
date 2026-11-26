//! Celestial-event queries over the complete, read-only reference database.

use std::collections::{BTreeMap, HashMap, HashSet};

use rusqlite::{params_from_iter, Connection};
use serde_json::{json, Map, Value};

use super::{db, fmt, omen, params, period, textquery};

fn string<'a>(row: &'a Value, key: &str) -> &'a str {
    row.get(key).and_then(Value::as_str).unwrap_or("")
}

fn field(row: &Value, key: &str) -> Value {
    row.get(key).cloned().unwrap_or(Value::Null)
}

fn truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(v) => *v,
        Value::Number(n) => n.as_f64().is_some_and(|v| v != 0.0),
        Value::String(s) => !s.is_empty(),
        Value::Array(a) => !a.is_empty(),
        Value::Object(o) => !o.is_empty(),
    }
}

fn choose(row: &Value, keys: &[&str]) -> Value {
    keys.iter()
        .map(|key| field(row, key))
        .find(truthy)
        .unwrap_or_else(|| Value::String(String::new()))
}

fn modern_year(date: &str) -> Option<i32> {
    let digits = date.strip_prefix('-').unwrap_or(date);
    let end = digits.find('-')?;
    if end == 0 || end > 5 || !digits[..end].bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let year = digits[..end].parse::<i32>().ok()?;
    Some(if date.starts_with('-') { -year } else { year })
}

fn effective_year(row: &Value) -> Option<i32> {
    let hint = modern_year(string(row, "modern_date"));
    period::date_phrase_to_year(row.get("date_phrase").and_then(Value::as_str), hint)
        .or_else(|| {
            row.get("year")
                .and_then(Value::as_i64)
                .and_then(|n| i32::try_from(n).ok())
        })
        .or(hint)
}

fn effective_dynasty(stored: &str, year: Option<i32>) -> Option<&str> {
    if stored.is_empty() {
        return period::year_to_macro(year);
    }
    let Some(year) = year else {
        return Some(stored);
    };
    if let Some((_, start, end)) = period::all_macros()
        .iter()
        .find(|(name, _, _)| *name == stored)
    {
        if (*start - 1..=*end + 1).contains(&year) {
            return Some(stored);
        }
        return period::year_to_macro(Some(year)).or(Some(stored));
    }
    Some(stored)
}

fn normalize(row: &Value) -> Value {
    let year = effective_year(row);
    let source = string(row, "source");
    let event_id = if string(row, "event_id").is_empty() {
        let raw_source = row.get("source").and_then(Value::as_str).unwrap_or("None");
        let raw_index = match row.get("row_index") {
            None | Some(Value::Null) => "None".to_owned(),
            Some(value) => value.to_string(),
        };
        format!("{raw_source}-{raw_index}")
    } else {
        string(row, "event_id").to_owned()
    };
    let modern = string(row, "modern_date");
    let display = if string(row, "modern_date_disp").is_empty() && !modern.is_empty() {
        fmt::fmt_modern(modern, string(row, "modern_precision"))
    } else {
        string(row, "modern_date_disp").to_owned()
    };
    let omen_text = if string(row, "omen").is_empty() {
        string(row, "omen_raw")
    } else {
        string(row, "omen")
    };
    json!({
        "event_id": event_id,
        "source": source,
        "source_label": string(row, "source_label"),
        "source_file": string(row, "source_file"),
        "row_index": row.get("row_index").and_then(Value::as_i64).unwrap_or(0),
        "history": field(row, "history"),
        "volume_no": field(row, "volume_no"),
        "paragraph_no": field(row, "paragraph_no"),
        "citation": field(row, "citation"),
        "date_phrase": field(row, "date_phrase"),
        "era": field(row, "era"),
        "julian_date": field(row, "julian_date"),
        "year": year,
        "dynasty": effective_dynasty(string(row, "dynasty"), year),
        "omen_raw": string(row, "omen_raw"),
        "omen": omen::fold_to_canonical(omen_text),
        "subject": field(row, "subject"),
        "action": field(row, "action"),
        "target": field(row, "target"),
        "original": string(row, "original"),
        "interpretation": string(row, "interpretation"),
        "modern": string(row, "modern"),
        "modern_date": string(row, "modern_date"),
        "modern_date_disp": display,
        "modern_precision": string(row, "modern_precision"),
        "has_crosswalk": row.get("has_crosswalk").is_some_and(truthy),
        "day_delta": field(row, "day_delta"),
        "routing_theme": field(row, "routing_theme"),
        "in_chapter": row.get("in_chapter").is_some_and(truthy),
    })
}

fn query_rows(conn: &Connection, sql: &str, args: &[String]) -> Result<Vec<Value>, String> {
    let mut statement = conn
        .prepare(sql)
        .map_err(|e| format!("天象数据库查询失败: {e}"))?;
    let rows = statement
        .query_map(params_from_iter(args.iter()), db::row_to_value)
        .map_err(|e| format!("天象数据库查询失败: {e}"))?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("天象数据库读取失败: {e}"))
}

fn load_events(conn: &Connection) -> Result<Vec<Value>, String> {
    let mut events: Vec<Value> = query_rows(
        conn,
        concat!(
            "SELECT event_id, source, source_label, source_file, row_index, history, volume_no, ",
            "paragraph_no, citation, date_phrase, era, julian_date, year, dynasty, omen_raw, ",
            "omen, subject, action, target, original, interpretation, modern, modern_date, ",
            "modern_date_disp, modern_precision, has_crosswalk, day_delta, routing_theme, ",
            "in_chapter FROM celestial_event ORDER BY year, source_file, row_index"
        ),
        &[],
    )?
    .iter()
    .map(normalize)
    .collect();
    // The database's year is historical and can be wrong.  The sort is stable
    // so rows with identical corrected keys preserve the original SQL order.
    events.sort_by(|a, b| {
        let ay = a["year"].as_i64();
        let by = b["year"].as_i64();
        ay.is_none()
            .cmp(&by.is_none())
            .then_with(|| ay.unwrap_or(0).cmp(&by.unwrap_or(0)))
            .then_with(|| string(a, "source_file").cmp(string(b, "source_file")))
            .then_with(|| a["row_index"].as_i64().cmp(&b["row_index"].as_i64()))
    });
    Ok(events)
}

/// Counter.most_common() preserves first occurrence order when counts tie.
#[derive(Default)]
struct Frequency {
    values: Vec<(String, usize)>,
    index: HashMap<String, usize>,
}

impl Frequency {
    fn add(&mut self, key: &str) {
        if let Some(&index) = self.index.get(key) {
            self.values[index].1 += 1;
        } else {
            self.index.insert(key.to_owned(), self.values.len());
            self.values.push((key.to_owned(), 1));
        }
    }

    fn get(&self, key: &str) -> usize {
        self.index.get(key).map_or(0, |&index| self.values[index].1)
    }

    fn most_common(&self, limit: usize) -> Value {
        let mut values: Vec<_> = self.values.iter().collect();
        values.sort_by(|a, b| b.1.cmp(&a.1));
        Value::Array(
            values
                .into_iter()
                .take(limit)
                .map(|(key, n)| json!([key, n]))
                .collect(),
        )
    }
}

fn decade(year: i64) -> i64 {
    year.div_euclid(10) * 10
}

fn summarize_events(events: &[&Value]) -> Value {
    let mut by_source = Frequency::default();
    let mut by_history = Frequency::default();
    let mut by_dynasty = Frequency::default();
    let mut by_omen = Frequency::default();
    let mut by_decade = BTreeMap::<i64, usize>::new();
    let mut matrix = HashMap::<(String, String), usize>::new();
    let mut with_year = 0;
    let mut has_crosswalk = 0;
    let mut in_chapter = 0;
    for event in events {
        let source = string(event, "source_label");
        let history = string(event, "history");
        let dynasty = string(event, "dynasty");
        let label = string(event, "omen");
        if !source.is_empty() {
            by_source.add(source);
        }
        if !history.is_empty() {
            by_history.add(history);
        }
        if !dynasty.is_empty() {
            by_dynasty.add(dynasty);
        }
        by_omen.add(label);
        if let Some(year) = event["year"].as_i64() {
            with_year += 1;
            *by_decade.entry(decade(year)).or_default() += 1;
        }
        if event["has_crosswalk"].as_bool().unwrap_or(false) {
            has_crosswalk += 1;
        }
        if event["in_chapter"].as_bool().unwrap_or(false) {
            in_chapter += 1;
        }
        if !dynasty.is_empty() && !label.is_empty() && label != "未分类" {
            *matrix
                .entry((dynasty.to_owned(), label.to_owned()))
                .or_default() += 1;
        }
    }
    let macro_order: Vec<_> = period::all_macros()
        .iter()
        .map(|(name, _, _)| *name)
        .filter(|name| by_dynasty.get(name) != 0)
        .collect();
    let omen_order: Vec<_> = omen::CANONICAL_LABELS
        .iter()
        .copied()
        .filter(|label| *label != "其他" && by_omen.get(label) != 0)
        .collect();
    let matrix_rows: Vec<_> = macro_order
        .iter()
        .map(|name| {
            let cells: Vec<_> = omen_order.iter().map(|label| json!({
            "omen": label,
            "n": matrix.get(&(name.to_string(), label.to_string())).copied().unwrap_or(0),
        })).collect();
            json!({"macro": name, "total": by_dynasty.get(name), "cells": cells})
        })
        .collect();
    json!({
        "total": events.len(), "with_year": with_year,
        "has_crosswalk": has_crosswalk, "in_chapter": in_chapter,
        "by_source": by_source.most_common(usize::MAX),
        "by_history": by_history.most_common(usize::MAX),
        "by_dynasty": macro_order.iter().map(|m| json!([m, by_dynasty.get(m)])).collect::<Vec<_>>(),
        "by_omen": by_omen.most_common(usize::MAX),
        "by_decade": by_decade.iter().map(|(d, n)| json!([d, n])).collect::<Vec<_>>(),
        "matrix_rows": matrix_rows,
        "matrix_omens": omen_order,
        "max_decade_n": by_decade.values().copied().max().unwrap_or(1),
        "max_cell": matrix.values().copied().max().unwrap_or(1),
    })
}

pub(super) fn summarize() -> Result<Value, String> {
    let conn = db::public_conn()?;
    let events = load_events(&conn)?;
    Ok(summarize_events(&events.iter().collect::<Vec<_>>()))
}

fn list_events(payload: &Value) -> Result<Value, String> {
    let conn = db::public_conn()?;
    let all = load_events(&conn)?;
    let dynasty = params::str_param(payload, "dynasty");
    let omen_filter = params::str_param(payload, "omen");
    let history = params::str_param(payload, "history");
    let source = params::str_param(payload, "source");
    let year_from =
        params::int_param(payload, "year_from").or_else(|| params::int_param(payload, "yearFrom"));
    let year_to =
        params::int_param(payload, "year_to").or_else(|| params::int_param(payload, "yearTo"));
    let crosswalk = params::bool_param(payload, "has_crosswalk")
        .or_else(|| params::bool_param(payload, "hasCrosswalk"));
    let chapter = params::bool_param(payload, "in_chapter")
        .or_else(|| params::bool_param(payload, "inChapter"));
    let terms = textquery::query(payload, &["keyword", "q"]);
    let any_filter = dynasty.is_some()
        || omen_filter.is_some()
        || history.is_some()
        || source.is_some()
        || year_from.is_some()
        || year_to.is_some()
        || crosswalk.is_some()
        || chapter.is_some()
        || !terms.is_empty();
    let filtered: Vec<_> = all
        .iter()
        .filter(|event| {
            if dynasty
                .as_ref()
                .is_some_and(|v| string(event, "dynasty") != v)
                || omen_filter
                    .as_ref()
                    .is_some_and(|v| string(event, "omen") != v)
                || history
                    .as_ref()
                    .is_some_and(|v| string(event, "history") != v)
                || source
                    .as_ref()
                    .is_some_and(|v| string(event, "source_label") != v)
                || year_from.is_some_and(|v| event["year"].as_i64().is_none_or(|y| y < v))
                || year_to.is_some_and(|v| event["year"].as_i64().is_none_or(|y| y > v))
                || crosswalk.is_some_and(|v| event["has_crosswalk"].as_bool() != Some(v))
                || chapter.is_some_and(|v| event["in_chapter"].as_bool() != Some(v))
            {
                return false;
            }
            if !terms.is_empty() {
                let hay = [
                    "original",
                    "interpretation",
                    "date_phrase",
                    "subject",
                    "action",
                    "target",
                    "omen_raw",
                ]
                .map(|key| string(event, key))
                .join(" ");
                if !textquery::hits(&hay, &terms) {
                    return false;
                }
            }
            true
        })
        .collect();
    let page = params::int_param(payload, "page").unwrap_or(1).max(1);
    let requested_size = params::int_param(payload, "page_size")
        .or_else(|| params::int_param(payload, "pageSize"))
        .unwrap_or(30);
    let page_size = if requested_size == 0 {
        30
    } else {
        requested_size.clamp(1, 200)
    };
    let total = filtered.len();
    let pages = (total + page_size as usize - 1) / page_size as usize;
    let start =
        usize::try_from(page.saturating_sub(1).saturating_mul(page_size)).unwrap_or(usize::MAX);
    let selected: Vec<_> = filtered
        .iter()
        .skip(start)
        .take(page_size as usize)
        .copied()
        .collect();
    Ok(json!({
        "events": selected, "total": total, "page": page, "page_size": page_size, "pages": pages,
        "global_summary": summarize_events(&all.iter().collect::<Vec<_>>()),
        "filtered_summary": if any_filter { summarize_events(&filtered) } else { Value::Null },
        "omen_labels": omen::CANONICAL_LABELS,
    }))
}

fn event(payload: &Value) -> Result<Value, String> {
    let id = params::str_param(payload, "event_id").or_else(|| params::str_param(payload, "id"));
    let Some(id) = id else { return Ok(Value::Null) };
    let conn = db::public_conn()?;
    Ok(load_events(&conn)?
        .into_iter()
        .find(|e| string(e, "event_id") == id)
        .unwrap_or(Value::Null))
}

fn microchronology(payload: &Value) -> Result<Value, String> {
    let conn = db::public_conn()?;
    // Validate the deferred columns even for limit=0 so a damaged/incomplete
    // table never looks like a valid empty response.
    conn.prepare("SELECT original, interpretation, modern FROM celestial_event LIMIT 0")
        .map_err(|e| format!("天象数据库查询失败: {e}"))?;
    let history = params::str_param(payload, "history");
    let omen_filter = params::str_param(payload, "omen_type")
        .or_else(|| params::str_param(payload, "omenType"))
        .or_else(|| params::str_param(payload, "omen"));
    let canonical = omen_filter.as_deref().filter(|v| omen::is_canonical(v));
    let requested_decade = params::int_param(payload, "decade");
    let limit = params::int_param(payload, "limit")
        .map(|n| usize::try_from(n.max(0)).unwrap_or(usize::MAX));
    let mut where_parts = Vec::new();
    let mut args = Vec::new();
    if let Some(history) = history.as_ref() {
        where_parts.push("history=?");
        args.push(history.clone());
    }
    if let Some(value) = omen_filter.as_ref().filter(|_| canonical.is_none()) {
        where_parts.push("(omen LIKE ? OR omen_raw LIKE ? OR original LIKE ?)");
        args.extend(std::iter::repeat_n(format!("%{value}%"), 3));
    }
    // The three long text columns are fetched only for the rows actually
    // returned. rowid, unlike event_id, identifies duplicate-source rows.
    let mut sql = concat!(
        "SELECT rowid AS _rid, event_id, source_file, row_index, history, volume_no, ",
        "paragraph_no, date_phrase, era, julian_date, year, dynasty, omen, omen_raw, ",
        "subject, action, target, modern_date, modern_date_disp, modern_precision, ",
        "routing_theme FROM celestial_event"
    )
    .to_owned();
    if !where_parts.is_empty() {
        sql.push_str(&format!(" WHERE {}", where_parts.join(" AND ")));
    }
    sql.push_str(" ORDER BY year IS NULL, year, modern_date, history, row_index");
    let rows = query_rows(&conn, &sql, &args)?;
    let mut by_history = Frequency::default();
    let mut by_omen = Frequency::default();
    let mut by_decade = BTreeMap::<i64, usize>::new();
    let mut decade_omens = BTreeMap::<i64, HashMap<String, usize>>::new();
    let mut with_year = 0;
    let mut hits = Vec::new();
    for row in rows {
        let year = effective_year(&row);
        let raw_label = if string(&row, "omen").is_empty() {
            string(&row, "omen_raw")
        } else {
            string(&row, "omen")
        };
        let label = omen::fold_to_canonical(raw_label);
        if canonical.is_some_and(|v| v != label) {
            continue;
        }
        if requested_decade.is_some_and(|d| {
            year.is_none_or(|y| {
                let delta = i128::from(y) - i128::from(d);
                !(0..10).contains(&delta)
            })
        }) {
            continue;
        }
        if !string(&row, "history").is_empty() {
            by_history.add(string(&row, "history"));
        }
        if !label.is_empty() {
            by_omen.add(label);
        }
        // The reference micro summary uses `if year` (therefore excludes zero).
        if let Some(year) = year.filter(|year| *year != 0) {
            with_year += 1;
            let d = decade(i64::from(year));
            *by_decade.entry(d).or_default() += 1;
            *decade_omens
                .entry(d)
                .or_default()
                .entry(label.to_owned())
                .or_default() += 1;
        }
        hits.push((row, year, label));
    }
    let total = hits.len();
    // Stable re-sort only by effective year; same-year order stays as SQL returned it.
    hits.sort_by_key(|(_, year, _)| (year.is_none(), year.unwrap_or(0)));
    let kept: Vec<_> = hits.iter().take(limit.unwrap_or(usize::MAX)).collect();
    let row_ids: Vec<_> = kept
        .iter()
        .filter_map(|(row, _, _)| row["_rid"].as_i64())
        .collect();
    let mut texts = HashMap::<i64, Value>::new();
    for ids in row_ids.chunks(400) {
        let placeholders = std::iter::repeat_n("?", ids.len())
            .collect::<Vec<_>>()
            .join(",");
        let sql = format!(
            "SELECT rowid AS _rid, original, interpretation, modern FROM celestial_event WHERE rowid IN ({placeholders})"
        );
        let args: Vec<_> = ids.iter().map(ToString::to_string).collect();
        for row in query_rows(&conn, &sql, &args)? {
            if let Some(id) = row["_rid"].as_i64() {
                texts.insert(id, row);
            }
        }
    }
    let events: Vec<_> = kept
        .into_iter()
        .map(|(row, year, label)| {
            let text = row["_rid"].as_i64().and_then(|id| texts.get(&id));
            let title = if truthy(&field(row, "date_phrase")) {
                field(row, "date_phrase")
            } else if truthy(&field(row, "modern_date_disp")) {
                field(row, "modern_date_disp")
            } else {
                field(row, "event_id")
            };
            json!({
                "event_id": field(row, "event_id"),
                "history": field(row, "history"),
                "volume_no": field(row, "volume_no"),
                "paragraph_no": field(row, "paragraph_no"),
                "period": effective_dynasty(string(row, "dynasty"), *year),
                "title": title,
                "original": text.map(|t| field(t, "original")).unwrap_or(Value::Null),
                "year": year,
                "date_phrase": field(row, "date_phrase"),
                "era": choose(row, &["era", "modern_date_disp"]),
                "omen": label,
                "omen_raw": string(row, "omen_raw"),
                "interpretation": text.map(|t| choose(t, &["interpretation", "modern"]))
                    .unwrap_or_else(|| Value::String(String::new())),
                "routing_theme": string(row, "routing_theme"),
                "subject": string(row, "subject"),
                "target": string(row, "target"),
                "modern_date_disp": string(row, "modern_date_disp"),
                "julian_date": string(row, "julian_date"),
                "modern_precision": string(row, "modern_precision"),
            })
        })
        .collect();
    let decade_omens: Map<String, Value> = decade_omens
        .into_iter()
        .map(|(d, counts)| (d.to_string(), json!(counts)))
        .collect();
    Ok(json!({
        "events": events,
        "summary": {
            "by_history": by_history.most_common(usize::MAX),
            "by_omen": by_omen.most_common(30),
            "by_decade": by_decade.iter().map(|(d, n)| json!([d, n])).collect::<Vec<_>>(),
            "decade_omens": decade_omens,
            "total": total, "with_year": with_year,
        }
    }))
}

fn decade_omens() -> Result<Value, String> {
    let conn = db::public_conn()?;
    let events = load_events(&conn)?;
    let mut by_decade = BTreeMap::<i64, HashMap<String, usize>>::new();
    let mut totals = Frequency::default();
    for event in &events {
        if let Some(year) = event["year"].as_i64() {
            let label = string(event, "omen");
            *by_decade
                .entry(decade(year))
                .or_default()
                .entry(label.to_owned())
                .or_default() += 1;
            totals.add(label);
        }
    }
    let decades: Vec<_> = by_decade.keys().copied().collect();
    let labels: Vec<_> = omen::CANONICAL_LABELS
        .iter()
        .copied()
        .filter(|v| *v != "其他" && totals.get(v) != 0)
        .collect();
    let series: Vec<_> = labels.iter().map(|label| json!({
        "omen": label,
        "data": decades.iter().map(|d| by_decade[d].get(*label).copied().unwrap_or(0)).collect::<Vec<_>>(),
    })).collect();
    Ok(json!({"decades": decades, "omens": labels, "series": series}))
}

fn term_profile(payload: &Value) -> Result<Value, String> {
    let label = params::str_param(payload, "omen")
        .or_else(|| params::str_param(payload, "label"))
        .unwrap_or_default();
    let conn = db::public_conn()?;
    let all = load_events(&conn)?;
    let events: Vec<_> = all
        .iter()
        .filter(|event| string(event, "omen") == label)
        .collect();
    if events.is_empty() {
        return Ok(json!({"total": 0, "samples": []}));
    }
    let mut by_history = Frequency::default();
    let mut by_dynasty = Frequency::default();
    let mut by_source = Frequency::default();
    let mut raw_variants = Frequency::default();
    let mut by_decade = BTreeMap::<i64, usize>::new();
    let mut with_year = 0;
    let mut in_chapter = 0;
    let mut with_crosswalk = 0;
    let mut earliest = None::<i64>;
    let mut latest = None::<i64>;
    for event in &events {
        let history = string(event, "history");
        let dynasty = string(event, "dynasty");
        let source = string(event, "source_label");
        let raw = string(event, "omen_raw");
        if !history.is_empty() {
            by_history.add(history);
        }
        if !dynasty.is_empty() {
            by_dynasty.add(dynasty);
        }
        if !source.is_empty() {
            by_source.add(source);
        }
        if !raw.is_empty() {
            raw_variants.add(raw.trim());
        }
        if let Some(year) = event["year"].as_i64() {
            with_year += 1;
            *by_decade.entry(decade(year)).or_default() += 1;
            earliest = Some(earliest.map_or(year, |old| old.min(year)));
            latest = Some(latest.map_or(year, |old| old.max(year)));
        }
        if event["in_chapter"].as_bool().unwrap_or(false) {
            in_chapter += 1;
        }
        if event["has_crosswalk"].as_bool().unwrap_or(false) {
            with_crosswalk += 1;
        }
    }
    let mut seen = HashSet::new();
    let mut unique: Vec<_> = events
        .iter()
        .copied()
        .filter(|event| {
            let original = string(event, "original");
            !original.is_empty()
                && seen.insert((
                    string(event, "history").to_owned(),
                    string(event, "date_phrase").to_owned(),
                    original.chars().take(40).collect::<String>(),
                ))
        })
        .collect();
    unique.sort_by_key(|event| {
        (
            !event["in_chapter"].as_bool().unwrap_or(false),
            !event["has_crosswalk"].as_bool().unwrap_or(false),
            -event["year"].as_i64().filter(|y| *y != 0).unwrap_or(-9999),
        )
    });
    let mut count = HashMap::<String, usize>::new();
    let mut picked = Vec::new();
    let mut leftover = Vec::new();
    for event in unique {
        let macro_name = string(event, "dynasty");
        let count = count
            .entry(
                if macro_name.is_empty() {
                    "_"
                } else {
                    macro_name
                }
                .to_owned(),
            )
            .or_default();
        if *count < 4 {
            picked.push(event);
            *count += 1;
        } else {
            leftover.push(event);
        }
        if picked.len() >= 24 {
            break;
        }
    }
    if picked.len() < 24 {
        picked.extend(leftover.into_iter().take(24 - picked.len()));
    }
    Ok(json!({
        "omen": label, "total": events.len(), "with_year": with_year,
        "in_chapter": in_chapter, "with_crosswalk": with_crosswalk,
        "earliest_year": earliest, "latest_year": latest,
        "by_history": by_history.most_common(usize::MAX),
        "by_dynasty": period::all_macros().iter().filter_map(|(name, _, _)| {
            let n = by_dynasty.get(name); (n != 0).then(|| json!([name, n]))
        }).collect::<Vec<_>>(),
        "by_decade": by_decade.iter().map(|(d, n)| json!([d, n])).collect::<Vec<_>>(),
        "by_source": by_source.most_common(usize::MAX),
        "raw_variants": raw_variants.most_common(20),
        "max_decade_n": by_decade.values().copied().max().unwrap_or(1),
        "samples": picked,
    }))
}

pub(super) fn handle(action: &str, payload: &Value) -> Result<Value, String> {
    match action {
        "celestial" => list_events(payload),
        "celestial_event" => event(payload),
        "microchronology" => microchronology(payload),
        "decade_omens" => decade_omens(),
        "celestial_term_profile" => term_profile(payload),
        _ => Err(format!("未知天象 action: {action}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn fixture_database(path: &std::path::Path, id: &str) -> Connection {
        let conn = Connection::open(path).unwrap();
        conn.execute_batch(concat!(
            "CREATE TABLE celestial_event (event_id TEXT, source TEXT, source_label TEXT, ",
            "source_file TEXT, row_index INTEGER, history TEXT, volume_no TEXT, paragraph_no TEXT, ",
            "citation TEXT, date_phrase TEXT, era TEXT, julian_date TEXT, year INTEGER, dynasty TEXT, ",
            "omen_raw TEXT, omen TEXT, subject TEXT, action TEXT, target TEXT, original TEXT, ",
            "interpretation TEXT, modern TEXT, modern_date TEXT, modern_date_disp TEXT, ",
            "modern_precision TEXT, has_crosswalk INTEGER, day_delta INTEGER, routing_theme TEXT, ",
            "in_chapter INTEGER)"
        )).unwrap();
        conn.execute(
            "INSERT INTO celestial_event (event_id, year, omen) VALUES (?1, 1000, '日食')",
            [id],
        )
        .unwrap();
        conn
    }

    #[test]
    fn celestial_reload_observes_another_database_and_file_replacement() {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir =
            std::env::temp_dir().join(format!("horosa-celestial-{}-{nonce}", std::process::id()));
        std::fs::create_dir(&dir).unwrap();
        let first = dir.join("first.sqlite");
        let second = dir.join("second.sqlite");
        {
            let conn = fixture_database(&first, "first");
            assert_eq!(load_events(&conn).unwrap()[0]["event_id"], "first");
        }
        {
            let conn = fixture_database(&second, "second");
            assert_eq!(load_events(&conn).unwrap()[0]["event_id"], "second");
        }
        {
            let conn = Connection::open(&first).unwrap();
            assert_eq!(load_events(&conn).unwrap()[0]["event_id"], "first");
        }
        {
            let conn = Connection::open(&first).unwrap();
            // Grow the file, making the metadata change deterministic even on
            // filesystems with coarse modification-time precision.
            conn.execute(
                "UPDATE celestial_event SET event_id='updated', original=?1",
                ["x".repeat(20_000)],
            )
            .unwrap();
            assert_eq!(load_events(&conn).unwrap()[0]["event_id"], "updated");
        }
        std::fs::write(&first, b"not a SQLite database").unwrap();
        {
            let conn = Connection::open(&first).unwrap();
            assert!(
                load_events(&conn).is_err(),
                "replacement by a damaged file must fail"
            );
        }
        std::fs::remove_file(&first).unwrap();
        std::fs::remove_file(&second).unwrap();
        std::fs::remove_dir(&dir).unwrap();
    }
}
