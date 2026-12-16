//! Event, map, co-occurrence and timeline queries from the original service.
use super::{db, params, period, textquery};
use rusqlite::Connection;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};

const ZHENGSHI: &str = "正史";
const YEZAI: &str = "野载";
// Explicit projection makes missing columns an error even when the table is
// empty. Existing columns containing SQL NULL retain reference fallbacks.
const EVENT_COLUMNS: &str = "event_id, tradition, corpus, genre, history, volume_no, citation, title, period, region, dynasty, operators, targets, techniques, trigger, procedure, outcome, evidence, original_text, version_risk, reliability_note, cross_ref, paragraph_no";
const DYNASTY_GROUPS: &[(&str, &str)] = &[
    ("先秦两汉", "☰"),
    ("东汉", "☱"),
    ("三国", "☲"),
    ("两晋", "☴"),
    ("南北朝", "☷"),
    ("隋", "☵"),
    ("唐", "☉"),
    ("五代", "☶"),
    ("宋", "☯"),
    ("辽金", "☋"),
    ("元", "☄"),
    ("明", "☽"),
];
const CORPUS_GROUPS: &[(&str, &str)] = &[
    ("志怪笔记", "☲"),
    ("道教神仙", "☯"),
    ("佛教神异", "卍"),
    ("占书天象", "☄"),
];

fn string<'a>(v: &'a Value, key: &str) -> &'a str {
    v.get(key).and_then(Value::as_str).unwrap_or("")
}
fn tradition(event: &Value) -> &str {
    match string(event, "tradition") {
        "" => ZHENGSHI,
        v => v,
    }
}
fn query_rows(conn: &Connection, sql: &str) -> Result<Vec<Value>, String> {
    let mut stmt = conn
        .prepare(sql)
        .map_err(|e| format!("玄学史查询失败: {e}"))?;
    let rows = stmt
        .query_map([], db::row_to_value)
        .map_err(|e| format!("玄学史查询失败: {e}"))?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("玄学史读取失败: {e}"))
}
fn paragraph(citation: &str) -> Option<i64> {
    for (index, _) in citation.match_indices('段') {
        let after = citation[index + '段'.len_utf8()..].trim_start();
        let number: String = after.chars().take_while(|c| c.is_ascii_digit()).collect();
        if let Ok(value) = number.parse() {
            return Some(value);
        }
    }
    None
}
fn split_terms(value: &str) -> Vec<String> {
    let mut result = Vec::new();
    for term in value
        .split([';', '；', '、', ','])
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        if !result.iter().any(|old| old == term) {
            result.push(term.to_owned());
        }
    }
    result
}

/// Load every original event in upstream order and inject published translations.
pub(super) fn load_events() -> Result<Vec<Value>, String> {
    let public = db::public_conn()?;
    let editorial = db::editorial_conn()?;
    let mut events = query_rows(&public, &format!("SELECT {EVENT_COLUMNS} FROM xuanxue_event ORDER BY CASE tradition WHEN '正史' THEN 0 ELSE 1 END, history, volume_no, event_id"))?;
    let translations = query_rows(&editorial, "SELECT source_ref, modern_text, annotation FROM translation WHERE source_kind='event_card' AND status='published'")?;
    let by_ref: HashMap<&str, &Value> = translations
        .iter()
        .map(|v| (string(v, "source_ref"), v))
        .collect();
    for event in &mut events {
        let id = string(event, "event_id").to_owned();
        let no = paragraph(string(event, "citation"));
        let obj = event.as_object_mut().ok_or("无效的玄学史事件行")?;
        obj.entry("modern_text").or_insert_with(|| json!(""));
        obj.insert("reading".into(), json!(""));
        obj.insert("dianjing".into(), json!(""));
        obj.insert("mifa".into(), json!(""));
        obj.insert("paragraph_no_parsed".into(), json!(no));
        if let Some(translation) = by_ref.get(id.as_str()) {
            let annotation: Value = serde_json::from_str(string(translation, "annotation"))
                .unwrap_or_else(|_| json!({}));
            obj.insert(
                "modern_text".into(),
                json!(string(translation, "modern_text")),
            );
            for key in ["reading", "dianjing", "mifa"] {
                obj.insert(
                    key.into(),
                    annotation.get(key).cloned().unwrap_or_else(|| json!("")),
                );
            }
        }
    }
    Ok(events)
}

pub(super) fn event_card(event: &Value) -> Value {
    let mut result = Map::new();
    result.insert(
        "event_id".into(),
        event.get("event_id").cloned().unwrap_or(Value::Null),
    );
    result.insert("tradition".into(), json!(tradition(event)));
    result.insert(
        "corpus".into(),
        json!(if string(event, "corpus").is_empty() {
            "24histories"
        } else {
            string(event, "corpus")
        }),
    );
    for key in [
        "genre",
        "history",
        "volume_no",
        "citation",
        "title",
        "period",
        "region",
        "dynasty",
        "operators",
        "targets",
        "techniques",
        "trigger",
        "procedure",
        "outcome",
        "evidence",
        "original_text",
        "version_risk",
        "reliability_note",
        "cross_ref",
        "modern_text",
        "reading",
        "dianjing",
        "mifa",
    ] {
        let value = event
            .get(key)
            .filter(|v| !v.is_null() && *v != &json!(""))
            .cloned()
            .unwrap_or_else(|| json!(""));
        result.insert(key.into(), value);
    }
    result.insert(
        "paragraph_no".into(),
        event
            .get("paragraph_no_parsed")
            .cloned()
            .unwrap_or(Value::Null),
    );
    Value::Object(result)
}

#[derive(Clone, Default)]
struct Filter {
    tradition: Option<String>,
    dynasty: Vec<String>,
    technique: Vec<String>,
    history: Vec<String>,
    evidence: Option<String>,
    query: textquery::QueryTerms,
}
fn list_with_fallback(payload: &Value, plural: &str, singular: &str) -> Vec<String> {
    params::list_param(payload, plural)
        .or_else(|| params::str_param(payload, singular).map(|s| vec![s]))
        .unwrap_or_default()
}
impl Filter {
    fn events(payload: &Value) -> Self {
        Self {
            tradition: params::str_param(payload, "tradition"),
            dynasty: list_with_fallback(payload, "dynasties", "dynasty"),
            technique: list_with_fallback(payload, "techniques", "technique"),
            history: list_with_fallback(payload, "histories", "history"),
            evidence: params::str_param(payload, "evidence"),
            query: textquery::query(payload, &["q", "query"]),
        }
    }
    fn facets(payload: &Value) -> Self {
        Self {
            tradition: Some(selected_tradition(payload).to_owned()),
            dynasty: params::list_param(payload, "dynasty").unwrap_or_default(),
            technique: params::list_param(payload, "technique").unwrap_or_default(),
            history: params::list_param(payload, "history").unwrap_or_default(),
            evidence: params::str_param(payload, "evidence"),
            query: textquery::query(payload, &["q"]),
        }
    }
    fn matches(&self, event: &Value) -> bool {
        if self
            .tradition
            .as_deref()
            .is_some_and(|t| t != tradition(event))
        {
            return false;
        }
        if !self.dynasty.is_empty()
            && !self
                .dynasty
                .iter()
                .any(|x| x == string(event, "dynasty").trim())
        {
            return false;
        }
        if !self.history.is_empty() && !self.history.iter().any(|x| x == string(event, "history")) {
            return false;
        }
        if self
            .evidence
            .as_deref()
            .is_some_and(|e| e != string(event, "evidence"))
        {
            return false;
        }
        if !self.technique.is_empty()
            && !string(event, "techniques")
                .split(';')
                .map(str::trim)
                .any(|t| self.technique.iter().any(|x| x == t))
        {
            return false;
        }
        if !self.query.is_empty() {
            let hay = [
                "title",
                "original_text",
                "modern_text",
                "reading",
                "operators",
                "targets",
                "techniques",
                "history",
            ]
            .iter()
            .map(|key| string(event, key))
            .collect::<Vec<_>>()
            .join(" ");
            if !textquery::hits(&hay, &self.query) {
                return false;
            }
        }
        true
    }
}

pub(super) fn filter_events(events: &[Value], payload: &Value) -> Vec<Value> {
    let filter = Filter::events(payload);
    events
        .iter()
        .filter(|event| filter.matches(event))
        .cloned()
        .collect()
}
fn list_events(payload: &Value) -> Result<Value, String> {
    let events = load_events()?;
    let mut filter = Filter::events(payload);
    // `/events` accepts `q` only; `/search` additionally accepts `query`.
    filter.query = textquery::query(payload, &["q"]);
    let hits: Vec<&Value> = events.iter().filter(|e| filter.matches(e)).collect();
    let total = hits.len();
    let page = params::int_param(payload, "page")
        .filter(|v| *v != 0)
        .unwrap_or(1)
        .max(1) as usize;
    let page_size = params::int_param(payload, "page_size")
        .or_else(|| params::int_param(payload, "pageSize"))
        .filter(|v| *v != 0)
        .unwrap_or(30)
        .clamp(1, 200) as usize;
    let start = page.saturating_sub(1).saturating_mul(page_size);
    let items: Vec<Value> = hits
        .iter()
        .skip(start)
        .take(page_size)
        .map(|e| event_card(e))
        .collect();
    Ok(
        json!({"items":items,"total":total,"page":page,"page_size":page_size,"pages":total.div_ceil(page_size)}),
    )
}

fn get_event(payload: &Value) -> Result<Value, String> {
    let id = params::str_param(payload, "event_id")
        .or_else(|| params::str_param(payload, "id"))
        .unwrap_or_default();
    if id.is_empty() {
        return Ok(Value::Null);
    }
    let events = load_events()?;
    let by_id: HashMap<&str, &Value> = events.iter().map(|e| (string(e, "event_id"), e)).collect();
    let Some(event) = by_id.get(id.as_str()).copied() else {
        return Ok(Value::Null);
    };
    let mut card = event_card(event);
    let mut related = Vec::new();
    let mut seen = HashSet::from([id.clone()]);
    for ref_id in split_terms(string(event, "cross_ref")) {
        if let Some(other) = by_id.get(ref_id.as_str()) {
            if seen.insert(ref_id) {
                related.push(event_card(other));
            }
        }
    }
    if related.len() < 8 {
        for other in &events {
            if related.len() >= 8 {
                break;
            }
            let oid = string(other, "event_id");
            if !seen.contains(oid)
                && !string(other, "history").is_empty()
                && string(other, "history") == string(event, "history")
                && !string(other, "volume_no").is_empty()
                && string(other, "volume_no") == string(event, "volume_no")
            {
                related.push(event_card(other));
                seen.insert(oid.to_owned());
            }
        }
    }
    let mut same_dyn = Vec::new();
    let mut same_hist = Vec::new();
    for other in &events {
        if string(other, "event_id") == id {
            continue;
        }
        if same_dyn.len() < 6
            && !string(event, "dynasty").is_empty()
            && string(other, "dynasty") == string(event, "dynasty")
            && tradition(other) == tradition(event)
        {
            same_dyn.push(event_card(other));
        }
        if same_hist.len() < 6
            && !string(event, "history").is_empty()
            && string(other, "history") == string(event, "history")
        {
            same_hist.push(event_card(other));
        }
        if same_dyn.len() >= 6 && same_hist.len() >= 6 {
            break;
        }
    }
    let obj = card.as_object_mut().unwrap();
    obj.insert("related".into(), json!(related));
    obj.insert("same_dyn".into(), json!(same_dyn));
    obj.insert("same_hist".into(), json!(same_hist));
    Ok(card)
}

#[derive(Default)]
struct Counts {
    entries: Vec<(String, usize)>,
    index: HashMap<String, usize>,
}
impl Counts {
    fn add(&mut self, name: &str) {
        if let Some(i) = self.index.get(name).copied() {
            self.entries[i].1 += 1;
        } else {
            self.index.insert(name.to_owned(), self.entries.len());
            self.entries.push((name.to_owned(), 1));
        }
    }
    fn get(&self, name: &str) -> usize {
        self.index
            .get(name)
            .map(|i| self.entries[*i].1)
            .unwrap_or(0)
    }
    fn sorted(&self) -> Vec<(String, usize)> {
        let mut result = self.entries.clone();
        result.sort_by(|a, b| b.1.cmp(&a.1));
        result
    }
}
pub(super) fn event_facets() -> Result<Value, String> {
    let events = load_events()?;
    let (mut dyns, mut histories, mut techniques, mut traditions) = (
        Counts::default(),
        Counts::default(),
        Counts::default(),
        Counts::default(),
    );
    for e in &events {
        if !string(e, "dynasty").is_empty() {
            dyns.add(string(e, "dynasty"));
        }
        if !string(e, "history").is_empty() {
            histories.add(string(e, "history"));
        }
        traditions.add(tradition(e));
        for term in string(e, "techniques")
            .split(';')
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            techniques.add(term);
        }
    }
    Ok(
        json!({"dynasties":dyns.sorted(),"histories":histories.sorted(),"techniques":techniques.sorted().into_iter().take(40).collect::<Vec<_>>(),"traditions":traditions.sorted()}),
    )
}
fn selected_tradition(payload: &Value) -> &'static str {
    if params::str_param(payload, "tradition").as_deref() == Some(YEZAI) {
        YEZAI
    } else {
        ZHENGSHI
    }
}
fn tabs(events: &[Value]) -> Value {
    let count = |t| events.iter().filter(|e| tradition(e) == t).count();
    json!([{"key":ZHENGSHI,"label":"正史玄学","count":count(ZHENGSHI)}, {"key":YEZAI,"label":"野载玄学","count":count(YEZAI)}])
}
fn facets(payload: &Value) -> Result<Value, String> {
    let events = load_events()?;
    let selected = selected_tradition(payload);
    let scoped: Vec<&Value> = events.iter().filter(|e| tradition(e) == selected).collect();
    let groups = if selected == ZHENGSHI {
        DYNASTY_GROUPS
    } else {
        CORPUS_GROUPS
    };
    let (mut dyns, mut techs, mut hists) =
        (Counts::default(), Counts::default(), Counts::default());
    for e in &scoped {
        let d = string(e, "dynasty").trim();
        if !d.is_empty() {
            dyns.add(d);
        }
        let h = string(e, "history");
        if !h.is_empty() {
            hists.add(h);
        }
        for t in string(e, "techniques")
            .split(';')
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            techs.add(t);
        }
    }
    let mut dyn_names: Vec<String> = groups
        .iter()
        .filter(|(name, _)| dyns.get(name) > 0)
        .map(|(name, _)| (*name).to_owned())
        .collect();
    let mut extra: Vec<(String, usize)> = dyns
        .sorted()
        .into_iter()
        .filter(|(name, _)| !dyn_names.contains(name))
        .collect();
    extra.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    dyn_names.extend(extra.into_iter().map(|(name, _)| name));
    let filter = Filter::facets(payload);
    let option_counts = |names: Vec<String>, dim: &str| -> Vec<Value> {
        names
            .into_iter()
            .map(|name| {
                let mut f = filter.clone();
                match dim {
                    "dynasty" => f.dynasty = vec![name.clone()],
                    "technique" => f.technique = vec![name.clone()],
                    "history" => f.history = vec![name.clone()],
                    _ => f.evidence = Some(name.clone()),
                }
                json!({"name":name,"count":events.iter().filter(|e| f.matches(e)).count()})
            })
            .collect()
    };
    Ok(
        json!({"tradition":selected,"traditions":tabs(&events),"options":{
        "dynasty":option_counts(dyn_names,"dynasty"),
        "technique":option_counts(techs.sorted().into_iter().take(24).map(|(n,_)| n).collect(),"technique"),
        "history":option_counts(hists.sorted().into_iter().map(|(n,_)| n).collect(),"history"),
        "evidence":option_counts(vec!["高".into(),"中".into(),"低".into()],"evidence")},
        "totals":{"xuanxue_events":events.iter().filter(|e| filter.matches(e)).count(),"corpus_paragraphs":0}}),
    )
}
fn events_meta(payload: &Value) -> Result<Value, String> {
    let events = load_events()?;
    let selected = selected_tradition(payload);
    let scoped: Vec<&Value> = events.iter().filter(|e| tradition(e) == selected).collect();
    let groups = if selected == ZHENGSHI {
        DYNASTY_GROUPS
    } else {
        CORPUS_GROUPS
    };
    let mut dyns: HashMap<String, Vec<&Value>> = HashMap::new();
    for e in &scoped {
        let d = string(e, "dynasty").trim();
        if !d.is_empty() {
            dyns.entry(d.to_owned()).or_default().push(e);
        }
    }
    let mut order: Vec<String> = groups
        .iter()
        .filter(|(name, _)| dyns.contains_key(*name))
        .map(|(name, _)| (*name).to_owned())
        .collect();
    let mut extra: Vec<String> = dyns
        .keys()
        .filter(|key| !order.contains(key))
        .cloned()
        .collect();
    extra.sort();
    order.extend(extra);
    let mut all = Vec::new();
    for name in order {
        let rows = &dyns[&name];
        let mut histories = Counts::default();
        for e in rows {
            let h = string(e, "history");
            if !h.is_empty() {
                histories.add(h);
            }
        }
        let icon = groups
            .iter()
            .find(|(n, _)| *n == name)
            .map(|(_, icon)| *icon)
            .unwrap_or("");
        all.push(json!({"name":name,"icon":icon,"count":rows.len(),"histories":histories.sorted().into_iter().map(|(name,count)| json!({"name":name,"count":count})).collect::<Vec<_>>()}));
    }
    let histories: HashSet<&str> = scoped
        .iter()
        .map(|e| string(e, "history"))
        .filter(|v| !v.is_empty())
        .collect();
    Ok(
        json!({"tradition":selected,"stats":{"total":scoped.len(),"translated":scoped.iter().filter(|e| !string(e,"modern_text").trim().is_empty()).count(),"dynasties":all.len(),"histories":histories.len()},"all_dynasties":all,"tradition_tabs":tabs(&events)}),
    )
}

fn map_bucket(period: &str) -> Option<&'static str> {
    Some(match period {
        "西周" | "春秋" | "战国" | "秦" | "西汉" | "新莽" => "先秦两汉",
        "东汉" => "东汉",
        "三国" => "三国",
        "西晋" | "东晋" => "两晋",
        "十六国" | "南朝" | "北朝" => "南北朝",
        "隋" => "隋",
        "唐" => "唐",
        "五代" => "五代",
        "北宋" | "南宋" => "宋",
        "辽" | "金" | "西夏" => "辽金",
        "元" => "元",
        "明" => "明",
        _ => return None,
    })
}
fn json_column(row: &Value, key: &str, fallback: Value) -> Result<Value, String> {
    let data = string(row, key);
    if data.is_empty() {
        return Ok(fallback);
    }
    serde_json::from_str(data).map_err(|e| format!("玄学史数据字段 {key} 无效: {e}"))
}
fn map_points(payload: &Value) -> Result<Value, String> {
    let conn = db::public_conn()?;
    let rows = query_rows(&conn, "SELECT modern, lng, lat, count, ancient_names_json, by_period_json, by_history_json FROM map_point ORDER BY count DESC")?;
    let filter = params::str_param(payload, "period");
    let mut want = Vec::new();
    if let Some(p) = filter.as_deref() {
        want.push(p);
        if let Some(bucket) = map_bucket(p) {
            if bucket != p {
                want.push(bucket);
            }
        }
    }
    let mut points: Vec<Value> = Vec::new();
    for row in rows {
        let periods = json_column(&row, "by_period_json", json!({}))?;
        let mut count = row.get("count").cloned().unwrap_or(Value::Null);
        if !want.is_empty() {
            let mut found = false;
            let mut maximum = 0;
            for key in &want {
                if let Some(value) = periods.get(*key) {
                    if value.as_i64().unwrap_or(0) != 0 {
                        found = true;
                    }
                    maximum = maximum.max(value.as_i64().unwrap_or(0));
                }
            }
            if !found {
                continue;
            }
            count = json!(maximum);
        }
        points.push(json!({"modern":row.get("modern"),"lng":row.get("lng"),"lat":row.get("lat"),"count":count,
            "count_all":row.get("count"),"ancient_names":json_column(&row,"ancient_names_json",json!([]))?,
            "by_period":periods,"by_history":json_column(&row,"by_history_json",json!({}))?}));
    }
    if !want.is_empty() {
        points.sort_by_key(|p| std::cmp::Reverse(p["count"].as_i64().unwrap_or(0)));
    }
    Ok(json!({"total":points.len(),"points":points}))
}

fn persons_graph(payload: &Value) -> Result<Value, String> {
    let conn = db::editorial_conn()?;
    let limit = params::int_param(payload, "top_n")
        .or_else(|| params::int_param(payload, "topN"))
        .unwrap_or(70);
    let min_weight = params::int_param(payload, "min_weight")
        .or_else(|| params::int_param(payload, "minWeight"))
        .unwrap_or(2);
    let mut stmt = conn.prepare("WITH fe AS (SELECT DISTINCT fl.link_ref AS ref, f.name AS name FROM figure_link fl JOIN figure f ON fl.figure_id = f.id WHERE fl.link_kind = 'event' AND f.name IS NOT NULL AND f.name <> '') SELECT a.name AS n1, b.name AS n2, COUNT(*) AS w FROM fe a JOIN fe b ON a.ref = b.ref AND a.name < b.name GROUP BY a.name, b.name HAVING w >= ? ORDER BY w DESC")
        .map_err(|e| format!("玄学史人物图查询失败: {e}"))?;
    let rows = stmt
        .query_map([min_weight], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
            ))
        })
        .map_err(|e| format!("玄学史人物图查询失败: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("玄学史人物图读取失败: {e}"))?;
    let mut degree: HashMap<String, i64> = HashMap::new();
    let mut names = Vec::new();
    for (a, b, w) in &rows {
        for n in [a, b] {
            if !degree.contains_key(n) {
                names.push(n.clone());
            }
            *degree.entry(n.clone()).or_default() += w;
        }
    }
    names.sort_by_key(|name| std::cmp::Reverse(degree[name]));
    let end = if limit >= 0 {
        (limit as usize).min(names.len())
    } else {
        names
            .len()
            .saturating_sub(limit.unsigned_abs().min(usize::MAX as u64) as usize)
    };
    let allowed: HashSet<&str> = names[..end].iter().map(String::as_str).collect();
    let mut used = HashSet::new();
    let mut edges = Vec::new();
    for (a, b, w) in &rows {
        if allowed.contains(a.as_str()) && allowed.contains(b.as_str()) {
            edges.push(json!({"source":a,"target":b,"weight":w}));
            used.insert(a.as_str());
            used.insert(b.as_str());
        }
    }
    let mut used: Vec<&str> = used.into_iter().collect();
    used.sort_by(|a, b| degree[*b].cmp(&degree[*a]).then_with(|| a.cmp(b)));
    let nodes: Vec<Value> = used
        .into_iter()
        .map(|name| json!({"id":name,"weight":degree[name]}))
        .collect();
    Ok(json!({"nodes":nodes,"edges":edges}))
}

fn event_period(event: &Value) -> Option<period::PeriodSpec> {
    period::classify_period(Some(string(event, "period")))
        .or_else(|| period::classify_period(Some(string(event, "dynasty"))))
}
fn timeline(payload: &Value) -> Result<Value, String> {
    let conn = db::public_conn()?;
    let rows = query_rows(
        &conn,
        &format!("SELECT {EVENT_COLUMNS} FROM xuanxue_event ORDER BY event_id"),
    )?;
    if let Some(macro_name) = params::str_param(payload, "macro") {
        let limit = params::int_param(payload, "limit").unwrap_or(80);
        let mut out = Vec::new();
        for row in &rows {
            if event_period(row).map(|spec| spec.macro_name) != Some(macro_name.as_str()) {
                continue;
            }
            let display_period = [
                string(row, "period"),
                string(row, "dynasty"),
                macro_name.as_str(),
            ]
            .into_iter()
            .find(|v| !v.is_empty())
            .unwrap_or("");
            let mut item = Map::new();
            for key in [
                "event_id",
                "tradition",
                "history",
                "volume_no",
                "title",
                "original_text",
                "evidence",
                "techniques",
            ] {
                item.insert(key.into(), row.get(key).cloned().unwrap_or(Value::Null));
            }
            item.insert("period".into(), json!(display_period));
            out.push(Value::Object(item));
            if out.len() as i64 >= limit {
                break;
            }
        }
        return Ok(json!({"drilldown":out}));
    }
    let mut macro_counts = Counts::default();
    let mut tech_counts = Counts::default();
    let mut matrix: HashMap<&str, Counts> = HashMap::new();
    let mut classified = 0;
    for row in &rows {
        let Some(spec) = event_period(row) else {
            continue;
        };
        classified += 1;
        macro_counts.add(spec.macro_name);
        let mut terms = split_terms(string(row, "techniques"));
        if terms.is_empty() {
            terms.push("未分类".into());
        }
        for term in terms.iter().take(4) {
            tech_counts.add(term);
            matrix.entry(spec.macro_name).or_default().add(term);
        }
    }
    let top: Vec<String> = tech_counts
        .sorted()
        .into_iter()
        .take(12)
        .map(|(name, _)| name)
        .collect();
    let mut series = Vec::new();
    let mut result_matrix = Vec::new();
    for (index, (name, start, end)) in period::all_macros().iter().enumerate() {
        let count = macro_counts.get(name);
        if count == 0 {
            continue;
        }
        series.push(json!({"macro":name,"sort_order":index,"span_start":start,"span_end":end,"total":count}));
        let mut entry = Map::new();
        entry.insert("macro".into(), json!(name));
        let mut remaining = count as i64;
        for tech in &top {
            let n = matrix.get(name).map(|m| m.get(tech)).unwrap_or(0);
            remaining -= n as i64;
            entry.insert(tech.clone(), json!(n));
        }
        entry.insert("其他".into(), json!(remaining.max(0)));
        result_matrix.push(Value::Object(entry));
    }
    Ok(
        json!({"total":rows.len(),"classified":classified,"unclassified":rows.len()-classified,"series":series,"matrix":result_matrix,"top_techs":top}),
    )
}

pub(super) fn handle(action: &str, payload: &Value) -> Result<Value, String> {
    match action {
        "events" => list_events(payload),
        "event" => get_event(payload),
        "facets" => facets(payload),
        "events_meta" => events_meta(payload),
        "map" => map_points(payload),
        "persons_graph" => persons_graph(payload),
        "timeline" => timeline(payload),
        _ => Err(format!("玄学史事件 action 未实现: {action}")),
    }
}
