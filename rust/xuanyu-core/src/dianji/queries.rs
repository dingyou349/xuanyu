//! Exact Rust mirror of XingQue v3.16.1 `astrostudy.dianji.queries` & `prep.layers`.

use std::collections::{HashMap, HashSet};
use std::io::Read;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Instant;

use flate2::read::ZlibDecoder;
use rusqlite::{params, Connection, Row};
use serde_json::{json, Map, Value};

use super::db;

const NOTE_OPEN: char = '\u{2985}'; // ⦅
const NOTE_CLOSE: char = '\u{2986}'; // ⦆
const SNIPPET_BEFORE: usize = 36;
const SNIPPET_AFTER: usize = 60;
const SEARCH_LIMIT_MAX: usize = 200;
const DEMOTE_WINDOW: usize = 600;
const SEARCH_PER_BOOK_MAX: usize = 50;
const QUERY_MAX_LEN: usize = 60;
const ALSO_MAX: usize = 4;
const TEXTS_MAX: usize = 800;
const TEXT_WINDOW: usize = 1200;
const ERAS: [&str; 7] = [
    "先秦两汉",
    "魏晋南北朝",
    "隋唐五代",
    "宋辽金元",
    "明",
    "清",
    "年代待考",
];
const LICENSE_URL: &str = "https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans";
const SCAN_WIDTHS: [i64; 3] = [960, 1280, 1920];

fn completeness_label(code: &str) -> &str {
    match code {
        "complete" => "全本",
        "complete-as-source" => "按来源完整",
        "complete-as-anthology-witness" => "类书辑录",
        "partial" => "残本",
        "fragment" => "片段",
        "scan-only" => "影印本",
        other => other,
    }
}

fn layout_label(code: &str) -> &str {
    match code {
        "columns" => "按原书行款",
        "segments" => "按来源分段",
        "flow" => "按来源段落",
        "scan" => "影印本",
        _ => "",
    }
}

struct ProviderInfo {
    key: &'static str,
    name: &'static str,
    url: &'static str,
    license: &'static str,
    note: &'static str,
}

const PROVIDERS: [ProviderInfo; 3] = [
    ProviderInfo {
        key: "kanripo",
        name: "Kanseki Repository(漢籍リポジトリ)",
        url: "https://www.kanripo.org/",
        license: "CC BY-SA 4.0",
        note: "数字文本多以四库本、四部丛刊本等为底本,保留原书行款与页码;本库保留来源地址与获取日期。",
    },
    ProviderInfo {
        key: "wikisource",
        name: "中文维基文库",
        url: "https://zh.wikisource.org/",
        license: "CC BY-SA 4.0",
        note: "含《古今图书集成》相术、堪舆、选择诸部的转录;本库保留来源页面地址与获取日期。",
    },
    ProviderInfo {
        key: "commons",
        name: "维基共享资源(Wikimedia Commons)",
        url: "https://commons.wikimedia.org/",
        license: "公有领域",
        note: "公藏机构公开的古籍影印本(原书年代久远,属公有领域);本库只记文件名与页数,翻阅时按页取图。",
    },
];

fn provider_info(key: &str) -> Option<&'static ProviderInfo> {
    PROVIDERS.iter().find(|p| p.key == key)
}

/// Replaces non-greedy `⦅...⦆` with `（...）`, matching `prep.layers.notes_to_paren`.
pub(crate) fn notes_to_paren(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(start) = rest.find(NOTE_OPEN) {
        out.push_str(&rest[..start]);
        let after_open = &rest[start + NOTE_OPEN.len_utf8()..];
        if let Some(end) = after_open.find(NOTE_CLOSE) {
            out.push('（');
            out.push_str(&after_open[..end]);
            out.push('）');
            rest = &after_open[end + NOTE_CLOSE.len_utf8()..];
        } else {
            out.push(NOTE_OPEN);
            rest = after_open;
        }
    }
    out.push_str(rest);
    out
}

/// Removes non-greedy `⦅...⦆`, matching `prep.layers.strip_notes`.
pub(crate) fn strip_notes(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(start) = rest.find(NOTE_OPEN) {
        out.push_str(&rest[..start]);
        let after_open = &rest[start + NOTE_OPEN.len_utf8()..];
        if let Some(end) = after_open.find(NOTE_CLOSE) {
            rest = &after_open[end + NOTE_CLOSE.len_utf8()..];
        } else {
            out.push(NOTE_OPEN);
            rest = after_open;
        }
    }
    out.push_str(rest);
    out
}

/// Plain text representation of one reading block, matching `prep.layers.block_text`.
pub(crate) fn block_text(block: &Value) -> String {
    let k = block.get("k").and_then(Value::as_str).unwrap_or("");
    let t = block.get("t").and_then(Value::as_str).unwrap_or("");
    match k {
        "h" => format!("### {}", notes_to_paren(t)),
        "v" => block
            .get("lines")
            .and_then(Value::as_array)
            .map(|lines| {
                lines
                    .iter()
                    .map(|item| notes_to_paren(item.as_str().unwrap_or("")))
                    .collect::<Vec<_>>()
                    .join("\n")
            })
            .unwrap_or_default(),
        "n" => format!("（{}）", notes_to_paren(t)),
        "f" => {
            let title = if t.is_empty() { "原书图" } else { t };
            format!("〔图:{title}〕")
        }
        _ => notes_to_paren(t),
    }
}

fn unpack_blob(blob: &[u8]) -> Result<Value, String> {
    let mut decoder = ZlibDecoder::new(blob);
    let mut text = String::new();
    decoder
        .read_to_string(&mut text)
        .map_err(|e| format!("解压典籍内容失败: {e}"))?;
    serde_json::from_str(&text).map_err(|e| format!("解析典籍内容失败: {e}"))
}

type FigureRegistry = HashMap<String, HashSet<String>>;

pub fn figure_registry() -> Result<Arc<FigureRegistry>, String> {
    static CACHE: OnceLock<Mutex<Option<(PathBuf, Arc<FigureRegistry>)>>> = OnceLock::new();
    let path = db::database_path()?;
    let mut cache = CACHE
        .get_or_init(|| Mutex::new(None))
        .lock()
        .map_err(|_| "典籍图版登记不可用".to_owned())?;
    if let Some((cached_path, registry)) = cache.as_ref() {
        if cached_path == &path {
            return Ok(registry.clone());
        }
    }
    let (conn, _) = db::open_readonly()?;
    let mut stmt = conn
        .prepare("SELECT book_id, reading FROM chapter ORDER BY book_id, idx")
        .map_err(|e| format!("无法读取典籍图版登记: {e}"))?;
    let chapters = stmt
        .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, Option<Vec<u8>>>(1)?)))
        .map_err(|e| format!("无法读取典籍图版登记: {e}"))?;
    let mut registry = FigureRegistry::new();
    for chapter in chapters {
        let (book, reading) = chapter.map_err(|e| format!("无法读取典籍图版登记: {e}"))?;
        let Some(blocks) = reading
            .as_deref()
            .and_then(|blob| unpack_blob(blob).or_else(|_| serde_json::from_slice(blob).map_err(|e| e.to_string())).ok())
        else { continue };
        let Some(blocks) = blocks.as_array() else { continue };
        for block in blocks {
            if block.get("k").and_then(Value::as_str) != Some("f") {
                continue;
            }
            if let Some(img) = block.get("img").and_then(Value::as_str).filter(|img| !img.is_empty()) {
                registry.entry(book.clone()).or_default().insert(img.to_owned());
            }
        }
    }
    let registry = Arc::new(registry);
    *cache = Some((path, registry.clone()));
    Ok(registry)
}

fn parse_json_or_empty_array(raw: Option<String>) -> Value {
    raw.as_deref()
        .and_then(|s| serde_json::from_str::<Value>(s).ok())
        .filter(Value::is_array)
        .unwrap_or_else(|| Value::Array(Vec::new()))
}

struct BookSummaryRow {
    id: String,
    title: String,
    author: Option<String>,
    dynasty: Option<String>,
    era: String,
    category: String,
    completeness: Option<String>,
    char_count: i64,
    chapter_count: i64,
    provider: Option<String>,
    source_url: Option<String>,
    license: Option<String>,
    license_url: Option<String>,
    retrieved: Option<String>,
    edition: Option<String>,
    edition_note: Option<String>,
    caveats: Option<String>,
    reading_status: Option<String>,
    punctuation_status: Option<String>,
    figure_count: i64,
    missing_figure_count: i64,
    layout: String,
    scans: String,
    head_count: i64,
}

impl BookSummaryRow {
    fn from_row(r: &Row<'_>) -> rusqlite::Result<Self> {
        Ok(Self {
            id: r.get("id")?,
            title: r.get("title")?,
            author: r.get("author")?,
            dynasty: r.get("dynasty")?,
            era: r.get("era")?,
            category: r.get("category")?,
            completeness: r.get("completeness")?,
            char_count: r.get("char_count")?,
            chapter_count: r.get("chapter_count")?,
            provider: r.get("provider")?,
            source_url: r.get("source_url")?,
            license: r.get("license")?,
            license_url: r.get("license_url")?,
            retrieved: r.get("retrieved")?,
            edition: r.get("edition")?,
            edition_note: r.get("edition_note")?,
            caveats: r.get("caveats")?,
            reading_status: r.get("reading_status")?,
            punctuation_status: r.get("punctuation_status")?,
            figure_count: r.get("figure_count")?,
            missing_figure_count: r.get("missing_figure_count")?,
            layout: r.get("layout")?,
            scans: r.get::<_, Option<String>>("scans")?.unwrap_or_else(|| "[]".to_owned()),
            head_count: r.get("head_count")?,
        })
    }

    fn to_catalog_value(&self) -> Map<String, Value> {
        let scans_val = parse_json_or_empty_array(Some(self.scans.clone()));
        let scan_pages: i64 = scans_val
            .as_array()
            .map(|arr| {
                arr.iter()
                    .map(|item| item.get("pages").and_then(Value::as_i64).unwrap_or(0))
                    .sum()
            })
            .unwrap_or(0);
        let comp_str = self.completeness.as_deref().unwrap_or("");
        let mut map = Map::new();
        map.insert("id".to_owned(), Value::String(self.id.clone()));
        map.insert("title".to_owned(), Value::String(self.title.clone()));
        map.insert("author".to_owned(), opt_str(&self.author));
        map.insert("dynasty".to_owned(), opt_str(&self.dynasty));
        map.insert("era".to_owned(), Value::String(self.era.clone()));
        map.insert("category".to_owned(), Value::String(self.category.clone()));
        map.insert("completeness".to_owned(), opt_str(&self.completeness));
        map.insert(
            "completenessLabel".to_owned(),
            Value::String(completeness_label(comp_str).to_owned()),
        );
        map.insert("charCount".to_owned(), json!(self.char_count));
        map.insert("chapterCount".to_owned(), json!(self.chapter_count));
        map.insert("provider".to_owned(), opt_str(&self.provider));
        map.insert("figureCount".to_owned(), json!(self.figure_count));
        map.insert(
            "missingFigureCount".to_owned(),
            json!(self.missing_figure_count),
        );
        map.insert("layout".to_owned(), Value::String(self.layout.clone()));
        map.insert("headCount".to_owned(), json!(self.head_count));
        map.insert("scanPages".to_owned(), json!(scan_pages));
        map.insert("edition".to_owned(), opt_str(&self.edition));
        map
    }
}

fn opt_str(value: &Option<String>) -> Value {
    match value {
        Some(s) => Value::String(s.clone()),
        None => Value::Null,
    }
}

fn load_meta(conn: &Connection) -> Result<HashMap<String, String>, String> {
    let mut stmt = conn
        .prepare("SELECT key, value FROM meta")
        .map_err(|e| format!("读取典籍 meta 失败: {e}"))?;
    let rows = stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
        .map_err(|e| format!("读取典籍 meta 失败: {e}"))?;
    let mut map = HashMap::new();
    for item in rows {
        let (k, v) = item.map_err(|e| format!("读取典籍 meta 行失败: {e}"))?;
        map.insert(k, v);
    }
    Ok(map)
}

fn count_ordered<'a>(items: impl Iterator<Item = &'a str>) -> Vec<(String, i64)> {
    let mut order: Vec<String> = Vec::new();
    let mut counts: HashMap<String, i64> = HashMap::new();
    for val in items {
        let entry = counts.entry(val.to_owned()).or_insert_with(|| {
            order.push(val.to_owned());
            0
        });
        *entry += 1;
    }
    order
        .into_iter()
        .map(|name| {
            let count = counts[&name];
            (name, count)
        })
        .collect()
}

pub fn catalog() -> Result<Value, String> {
    let (conn, _) = db::open_readonly()?;
    let mut stmt = conn
        .prepare("SELECT * FROM book ORDER BY sort")
        .map_err(|e| format!("读取典籍书目失败: {e}"))?;
    let rows = stmt
        .query_map([], BookSummaryRow::from_row)
        .map_err(|e| format!("读取典籍书目失败: {e}"))?;
    let mut books_raw = Vec::new();
    for row in rows {
        books_raw.push(row.map_err(|e| format!("解析典籍书目行失败: {e}"))?);
    }
    let meta = load_meta(&conn)?;

    let categories: Vec<Value> = count_ordered(books_raw.iter().map(|b| b.category.as_str()))
        .into_iter()
        .map(|(name, count)| json!({ "name": name, "count": count }))
        .collect();

    let era_counts: HashMap<String, i64> =
        count_ordered(books_raw.iter().map(|b| b.era.as_str()))
            .into_iter()
            .collect();
    let eras: Vec<Value> = ERAS
        .iter()
        .filter_map(|&e| era_counts.get(e).map(|&c| json!({ "name": e, "count": c })))
        .collect();

    let completeness: Vec<Value> = count_ordered(
        books_raw
            .iter()
            .map(|b| b.completeness.as_deref().unwrap_or("")),
    )
    .into_iter()
    .map(|(name, count)| {
        let label = completeness_label(&name).to_owned();
        json!({ "name": name, "count": count, "label": label })
    })
    .collect();

    let providers: Vec<Value> = count_ordered(
        books_raw
            .iter()
            .map(|b| b.provider.as_deref().unwrap_or("")),
    )
    .into_iter()
    .map(|(name, count)| {
        let label = provider_info(&name)
            .map(|p| p.name.to_owned())
            .unwrap_or_else(|| name.clone());
        json!({ "name": name, "count": count, "label": label })
    })
    .collect();

    let books: Vec<Value> = books_raw
        .iter()
        .map(|b| Value::Object(b.to_catalog_value()))
        .collect();
    let total_chapters: i64 = meta
        .get("chapter_count")
        .and_then(|s| s.parse().ok())
        .unwrap_or(0);
    let total_chars: i64 = meta
        .get("char_count")
        .and_then(|s| s.parse().ok())
        .unwrap_or(0);

    Ok(json!({
        "books": books,
        "categories": categories,
        "eras": eras,
        "completeness": completeness,
        "providers": providers,
        "totals": {
            "books": books_raw.len(),
            "chapters": total_chapters,
            "chars": total_chars,
        },
        "generated": meta.get("generated").cloned().unwrap_or_default(),
    }))
}

pub fn book(book_id: &str) -> Result<Value, String> {
    let bid = book_id.trim();
    if bid.is_empty() {
        return Ok(json!({ "err": "dianji.id.required" }));
    }
    let (conn, _) = db::open_readonly()?;
    let mut stmt = conn
        .prepare("SELECT * FROM book WHERE id = ?1")
        .map_err(|e| format!("查询典籍失败: {e}"))?;
    let mut rows = stmt
        .query_map(params![bid], BookSummaryRow::from_row)
        .map_err(|e| format!("查询典籍失败: {e}"))?;
    let Some(first) = rows.next() else {
        return Ok(json!({ "err": "dianji.book.not_found" }));
    };
    let b = first.map_err(|e| format!("读取典籍详情失败: {e}"))?;

    let mut ch_stmt = conn
        .prepare("SELECT idx, title, char_count, heads, first_page FROM chapter WHERE book_id = ?1 ORDER BY idx")
        .map_err(|e| format!("读取典籍卷目失败: {e}"))?;
    let ch_rows = ch_stmt
        .query_map(params![bid], |r| {
            let idx: i64 = r.get("idx")?;
            let title: String = r.get("title")?;
            let char_count: i64 = r.get("char_count")?;
            let heads_raw: Option<String> = r.get("heads")?;
            let first_page: String = r.get::<_, Option<String>>("first_page")?.unwrap_or_default();
            Ok(json!({
                "idx": idx,
                "title": title,
                "charCount": char_count,
                "heads": parse_json_or_empty_array(heads_raw),
                "firstPage": first_page,
            }))
        })
        .map_err(|e| format!("读取典籍卷目失败: {e}"))?;
    let mut chapters = Vec::new();
    for ch in ch_rows {
        chapters.push(ch.map_err(|e| format!("解析卷目失败: {e}"))?);
    }

    let prov_key = b.provider.as_deref().unwrap_or("");
    let prov_name = provider_info(prov_key).map(|p| p.name).unwrap_or("");
    let mut out = b.to_catalog_value();
    out.insert(
        "source".to_owned(),
        json!({
            "provider": opt_str(&b.provider),
            "name": prov_name,
            "url": opt_str(&b.source_url),
            "license": opt_str(&b.license),
            "licenseUrl": opt_str(&b.license_url),
            "retrieved": opt_str(&b.retrieved),
        }),
    );
    out.insert("editionNote".to_owned(), opt_str(&b.edition_note));
    out.insert("caveats".to_owned(), parse_json_or_empty_array(b.caveats));
    out.insert("readingStatus".to_owned(), opt_str(&b.reading_status));
    out.insert(
        "punctuationStatus".to_owned(),
        opt_str(&b.punctuation_status),
    );
    out.insert(
        "layoutLabel".to_owned(),
        Value::String(layout_label(&b.layout).to_owned()),
    );
    out.insert("scans".to_owned(), parse_json_or_empty_array(Some(b.scans)));
    out.insert("chapters".to_owned(), Value::Array(chapters));
    Ok(Value::Object(out))
}

fn base_texts(base: &Value) -> Vec<String> {
    if let Some(pages) = base.get("pages").and_then(Value::as_array) {
        pages
            .iter()
            .map(|p| {
                p.get("lines")
                    .and_then(Value::as_array)
                    .map(|lines| {
                        lines
                            .iter()
                            .filter_map(Value::as_str)
                            .filter(|ln| !ln.starts_with("* "))
                            .map(|ln| ln.trim_matches(|c| c == '\u{3000}' || c == ' '))
                            .collect::<Vec<_>>()
                            .join("")
                    })
                    .unwrap_or_default()
            })
            .collect()
    } else if let Some(paras) = base.get("paras").and_then(Value::as_array) {
        paras
            .iter()
            .map(|p| p.as_str().unwrap_or("").to_owned())
            .collect()
    } else {
        Vec::new()
    }
}

pub fn chapter(book_id: &str, idx: i64, layer: &str) -> Result<Value, String> {
    let bid = book_id.trim();
    if bid.is_empty() {
        return Ok(json!({ "err": "dianji.id.required" }));
    }
    let (conn, _) = db::open_readonly()?;
    let book_row = conn.query_row(
        "SELECT id, title, chapter_count, layout FROM book WHERE id = ?1",
        params![bid],
        |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, String>(3)?,
            ))
        },
    );
    let Ok((id, book_title, chapter_count, layout)) = book_row else {
        return Ok(json!({ "err": "dianji.chapter.not_found" }));
    };

    let ch_row = conn.query_row(
        "SELECT idx, title, char_count, reading, base, heads, first_page FROM chapter WHERE book_id = ?1 AND idx = ?2",
        params![bid, idx],
        |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, Vec<u8>>(3)?,
                r.get::<_, Vec<u8>>(4)?,
                r.get::<_, Option<String>>(5)?,
                r.get::<_, Option<String>>(6)?,
            ))
        },
    );
    let Ok((ch_idx, title, char_count, reading_blob, base_blob, heads_raw, first_page)) = ch_row
    else {
        return Ok(json!({ "err": "dianji.chapter.not_found" }));
    };

    let want_reading = layer == "both" || layer == "reading" || (layer != "base");
    let want_base = layer == "both" || layer == "base";

    let mut out = Map::new();
    out.insert("bookId".to_owned(), Value::String(id));
    out.insert("bookTitle".to_owned(), Value::String(book_title));
    out.insert("idx".to_owned(), json!(ch_idx));
    out.insert("title".to_owned(), Value::String(title));
    out.insert("charCount".to_owned(), json!(char_count));
    out.insert("chapterCount".to_owned(), json!(chapter_count));
    out.insert("layout".to_owned(), Value::String(layout));
    out.insert(
        "prev".to_owned(),
        if ch_idx > 0 { json!(ch_idx - 1) } else { Value::Null },
    );
    out.insert(
        "next".to_owned(),
        if ch_idx + 1 < chapter_count {
            json!(ch_idx + 1)
        } else {
            Value::Null
        },
    );
    out.insert("outline".to_owned(), parse_json_or_empty_array(heads_raw));
    out.insert(
        "firstPage".to_owned(),
        Value::String(first_page.unwrap_or_default()),
    );

    if want_reading {
        let blocks = unpack_blob(&reading_blob)?;
        let reading: Vec<Value> = blocks
            .as_array()
            .map(|arr| arr.iter().map(|blk| Value::String(block_text(blk))).collect())
            .unwrap_or_default();
        out.insert("blocks".to_owned(), blocks);
        out.insert("reading".to_owned(), Value::Array(reading));
    }
    if want_base {
        let base_val = unpack_blob(&base_blob)?;
        let texts: Vec<Value> = base_texts(&base_val)
            .into_iter()
            .map(Value::String)
            .collect();
        out.insert("base".to_owned(), Value::Array(texts));
        if let Some(pages) = base_val.get("pages") {
            out.insert("basePages".to_owned(), pages.clone());
        }
    }

    Ok(Value::Object(out))
}

// ── In-memory reading-layer cache for fast full-text search ──

struct CachedParagraph {
    para_chars: Vec<char>,
    body_chars: Vec<char>,
    kind: String,
    no: usize,
    page: String,
    pbs: Vec<(usize, String)>,
    head: String,
    marked_chars: Vec<char>,
}

struct CachedChapter {
    book_id: String,
    idx: i64,
    title: String,
    paragraphs: Vec<CachedParagraph>,
}

struct TextCacheEntry {
    path: PathBuf,
    chapters: Arc<Vec<CachedChapter>>,
}

fn text_cache_lock() -> &'static Mutex<Option<TextCacheEntry>> {
    static CACHE: OnceLock<Mutex<Option<TextCacheEntry>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(None))
}

fn load_cached_texts(conn: &Connection, path: &PathBuf) -> Result<Arc<Vec<CachedChapter>>, String> {
    {
        let guard = text_cache_lock()
            .lock()
            .map_err(|_| "典籍检索缓存锁异常".to_owned())?;
        if let Some(entry) = guard.as_ref() {
            if &entry.path == path {
                return Ok(entry.chapters.clone());
            }
        }
    }

    let mut stmt = conn
        .prepare(
            "SELECT c.book_id, c.idx, c.title, c.reading, c.first_page \
             FROM chapter c JOIN book b ON b.id = c.book_id \
             ORDER BY b.sort, c.idx",
        )
        .map_err(|e| format!("加载典籍检索缓存失败: {e}"))?;
    let rows = stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, i64>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, Vec<u8>>(3)?,
                r.get::<_, Option<String>>(4)?,
            ))
        })
        .map_err(|e| format!("加载典籍检索缓存失败: {e}"))?;

    let mut chapters = Vec::new();
    for row in rows {
        let (book_id, idx, title, reading_blob, first_page) =
            row.map_err(|e| format!("读取典籍卷正文失败: {e}"))?;
        let blocks = unpack_blob(&reading_blob)?;
        let Some(block_arr) = blocks.as_array() else {
            continue;
        };
        let mut page = first_page.unwrap_or_default();
        let mut head = String::new();
        let mut no: usize = 0;
        let mut paragraphs = Vec::with_capacity(block_arr.len());

        for blk in block_arr {
            let mut pbs: Vec<(usize, String)> = blk
                .get("pb")
                .and_then(Value::as_array)
                .map(|arr| {
                    arr.iter()
                        .filter_map(|pair| {
                            let p = pair.as_array()?;
                            let off = p.first()?.as_u64()? as usize;
                            let pid = p.get(1)?.as_str()?.to_owned();
                            Some((off, pid))
                        })
                        .collect()
                })
                .unwrap_or_default();
            if let Some((0, pid)) = pbs.first() {
                page = pid.clone();
            }
            let k = blk.get("k").and_then(Value::as_str).unwrap_or("").to_owned();
            let raw_t = blk.get("t").and_then(Value::as_str).unwrap_or("");
            let mut t = block_text(blk);
            let marked: String;
            if k == "h" {
                t = notes_to_paren(raw_t);
                head = t.clone();
                marked = raw_t.to_owned();
            } else if k == "n" {
                marked = format!("{NOTE_OPEN}{raw_t}{NOTE_CLOSE}");
                for (off, _) in &mut pbs {
                    *off += 1;
                }
            } else if k == "v" {
                let lines: Vec<&str> = blk
                    .get("lines")
                    .and_then(Value::as_array)
                    .map(|arr| arr.iter().map(|x| x.as_str().unwrap_or("")).collect())
                    .unwrap_or_default();
                marked = lines.join("\n");
                let mut starts = Vec::with_capacity(lines.len());
                let mut acc = 0usize;
                for line in &lines {
                    starts.push(acc);
                    acc += line.chars().count() + 1;
                }
                for (off, _) in &mut pbs {
                    *off = starts.get(*off).copied().unwrap_or(acc);
                }
            } else if k == "p" {
                marked = raw_t.to_owned();
            } else {
                marked = t.clone();
            }

            let body = strip_notes(&marked)
                .replace(NOTE_OPEN, "")
                .replace(NOTE_CLOSE, "");
            let para_chars: Vec<char> = t.chars().collect();
            let body_chars: Vec<char> = body.chars().collect();
            let marked_chars: Vec<char> = marked.chars().collect();
            let next_page = pbs.last().map(|(_, pid)| pid.clone());
            let display_no = if matches!(k.as_str(), "h" | "by" | "f") {
                0
            } else {
                no += 1;
                no
            };

            paragraphs.push(CachedParagraph {
                para_chars,
                body_chars,
                kind: k,
                no: display_no,
                page: page.clone(),
                pbs,
                head: head.clone(),
                marked_chars,
            });
            if let Some(np) = next_page {
                page = np;
            }
        }
        chapters.push(CachedChapter {
            book_id,
            idx,
            title,
            paragraphs,
        });
    }

    let arc = Arc::new(chapters);
    let mut guard = text_cache_lock()
        .lock()
        .map_err(|_| "典籍检索缓存锁异常".to_owned())?;
    *guard = Some(TextCacheEntry {
        path: path.clone(),
        chapters: arc.clone(),
    });
    Ok(arc)
}

fn in_note(marked_chars: &[char], pos: usize) -> bool {
    if pos >= marked_chars.len() {
        return false;
    }
    let mut opens = 0usize;
    let mut closes = 0usize;
    for &c in &marked_chars[..=pos] {
        if c == NOTE_OPEN {
            opens += 1;
        } else if c == NOTE_CLOSE {
            closes += 1;
        }
    }
    opens > closes
}

fn body_to_marked(marked_chars: &[char], pos: usize) -> usize {
    let mut depth = 0usize;
    let mut seen = 0usize;
    for (i, &c) in marked_chars.iter().enumerate() {
        if c == NOTE_OPEN {
            depth += 1;
            continue;
        }
        if c == NOTE_CLOSE {
            depth = depth.saturating_sub(1);
            continue;
        }
        if depth == 0 {
            if seen == pos {
                return i;
            }
            seen += 1;
        }
    }
    marked_chars.len()
}

fn page_at(p: &CachedParagraph, pos: usize) -> &str {
    let mut page = p.page.as_str();
    for (off, pid) in &p.pbs {
        if *off <= pos {
            page = pid.as_str();
        }
    }
    page
}

/// Normalize queries: strip all Unicode whitespace, cap each to 60 chars, dedupe, max 8.
pub(crate) fn normalize_queries(q: &str, q_any: &[String]) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let mut push_one = |raw: &str| {
        if out.len() >= 8 {
            return;
        }
        let cleaned: String = raw
            .chars()
            .filter(|c| !c.is_whitespace())
            .take(QUERY_MAX_LEN)
            .collect();
        if !cleaned.is_empty() && !out.contains(&cleaned) {
            out.push(cleaned);
        }
    };
    push_one(q);
    for alt in q_any {
        push_one(alt);
    }
    out
}

/// Normalize `also` co-occurrence groups: up to `ALSO_MAX` unique non-empty variant groups.
pub(crate) fn normalize_also(also: &[Vec<String>]) -> Vec<Vec<String>> {
    let mut out: Vec<Vec<String>> = Vec::new();
    for group in also {
        if out.len() >= ALSO_MAX {
            break;
        }
        let Some((first, rest)) = group.split_first() else {
            continue;
        };
        let qs = normalize_queries(first, rest);
        if !qs.is_empty() && !out.contains(&qs) {
            out.push(qs);
        }
    }
    out
}

#[inline]
fn is_clause_edge(c: char) -> bool {
    c.is_whitespace()
        || matches!(
            c,
            '，' | '。'
                | '；'
                | '：'
                | '！'
                | '？'
                | '、'
                | ','
                | '.'
                | ';'
                | ':'
                | '!'
                | '?'
                | '\n'
                | '「'
                | '」'
                | '『'
                | '』'
                | '“'
                | '”'
                | '‘'
                | '’'
                | '（'
                | '）'
                | '('
                | ')'
                | '【'
                | '】'
                | '〔'
                | '〕'
                | '\u{3000}'
                | NOTE_OPEN
                | NOTE_CLOSE
        )
}

/// Truncate long paragraphs to a `TEXT_WINDOW`-char window centered around `at`,
/// snapping leading/trailing cuts to the nearest clause edge within `TEXT_WINDOW / 4` chars.
pub(crate) fn text_window_chars(chars: &[char], at: usize) -> String {
    if chars.len() <= TEXT_WINDOW {
        return chars.iter().collect();
    }
    let a = at
        .saturating_sub(TEXT_WINDOW / 2)
        .min(chars.len() - TEXT_WINDOW);
    let mut seg = &chars[a..a + TEXT_WINDOW];
    let edge = TEXT_WINDOW / 4;
    if a > 0 {
        let mut first_end: Option<usize> = None;
        let lim = edge.min(seg.len());
        let mut i = 0;
        while i < lim {
            if is_clause_edge(seg[i]) {
                let mut end = i + 1;
                while end < lim && is_clause_edge(seg[end]) {
                    end += 1;
                }
                first_end = Some(end);
                break;
            }
            i += 1;
        }
        seg = &seg[first_end.unwrap_or(lim)..];
    }
    if a + TEXT_WINDOW < chars.len() {
        let search_start = seg.len().saturating_sub(edge);
        let mut last_start: Option<usize> = None;
        let mut i = search_start;
        while i < seg.len() {
            if is_clause_edge(seg[i]) {
                last_start = Some(i);
                while i < seg.len() && is_clause_edge(seg[i]) {
                    i += 1;
                }
            } else {
                i += 1;
            }
        }
        seg = &seg[..last_start.unwrap_or(search_start)];
    }
    seg.iter().collect()
}

/// Returns true if any needle matches anywhere in `text` (with optional `\u{3000}` tolerance).
fn has_any_match(text: &[char], sorted_needles: &[Vec<char>], first_chars: &[char]) -> bool {
    for (pos, &ch) in text.iter().enumerate() {
        if !first_chars.contains(&ch) {
            continue;
        }
        for needle in sorted_needles {
            if needle[0] == ch && match_with_ideographic_space(text, pos, needle).is_some() {
                return true;
            }
        }
    }
    false
}

/// Match `needle` at `text[pos..]` allowing at most one `\u{3000}` between consecutive chars.
/// Returns `Some(end_char_idx)` on match.
#[inline]
fn match_with_ideographic_space(text: &[char], pos: usize, needle: &[char]) -> Option<usize> {
    if needle.is_empty() || pos >= text.len() || text[pos] != needle[0] {
        return None;
    }
    let mut ti = pos + 1;
    for &nc in &needle[1..] {
        if ti < text.len() && text[ti] == '\u{3000}' && nc != '\u{3000}' {
            ti += 1;
        }
        if ti >= text.len() || text[ti] != nc {
            return None;
        }
        ti += 1;
    }
    Some(ti)
}

/// Non-overlapping left-to-right matcher trying queries longest-first (equivalent to Python regex).
fn find_matches(text: &[char], sorted_needles: &[Vec<char>]) -> Vec<(usize, usize)> {
    let mut matches = Vec::new();
    let mut pos = 0usize;
    let n = text.len();
    while pos < n {
        let mut found_end: Option<usize> = None;
        let ch = text[pos];
        for needle in sorted_needles {
            if needle[0] == ch {
                if let Some(end) = match_with_ideographic_space(text, pos, needle) {
                    found_end = Some(end);
                    break;
                }
            }
        }
        if let Some(end) = found_end {
            matches.push((pos, end));
            pos = end.max(pos + 1);
        } else {
            pos += 1;
        }
    }
    matches
}

pub struct SearchParams {
    pub q: String,
    pub q_any: Vec<String>,
    pub categories: Vec<String>,
    pub eras: Vec<String>,
    pub books: Vec<String>,
    pub sort: String,
    pub body_only: bool,
    pub offset: usize,
    pub limit: usize,
    pub per_book: usize,
    pub also: Vec<Vec<String>>,
    pub texts: usize,
}

struct BookMetaLite {
    id: String,
    sort: i64,
    title: String,
    category: String,
    era: String,
    dynasty: Option<String>,
    author: Option<String>,
}

#[derive(Clone)]
struct RawHit {
    book_id: String,
    book_sort: i64,
    category: String,
    era: String,
    ch_idx: usize,
    para_idx: usize,
    start: usize,
    end: usize,
    score: f64,
}

fn era_rank(era: &str) -> usize {
    ERAS.iter().position(|&e| e == era).unwrap_or(99)
}

pub fn search(params_in: SearchParams) -> Result<Value, String> {
    let queries = normalize_queries(&params_in.q, &params_in.q_any);
    let t0 = Instant::now();
    let limit = params_in.limit.clamp(1, SEARCH_LIMIT_MAX);
    let offset = params_in.offset;
    let per_book = params_in.per_book.clamp(1, SEARCH_PER_BOOK_MAX);
    let sort = match params_in.sort.as_str() {
        "relevance" | "era" | "book" => params_in.sort.as_str(),
        _ => "relevance",
    };
    let want_texts = params_in.texts.min(TEXTS_MAX);

    if queries.is_empty() {
        return Ok(json!({
            "queries": [],
            "totalHits": 0,
            "bookHits": 0,
            "books": [],
            "hits": [],
            "facets": { "category": [], "era": [], "book": [] },
            "titleHits": [],
            "truncated": false,
            "offset": 0,
            "elapsedMs": 0,
        }));
    }

    let (conn, path) = db::open_readonly()?;
    let mut meta_stmt = conn
        .prepare("SELECT id, sort, title, category, era, dynasty, author FROM book")
        .map_err(|e| format!("读取典籍检索元信息失败: {e}"))?;
    let meta_iter = meta_stmt
        .query_map([], |r| {
            Ok(BookMetaLite {
                id: r.get("id")?,
                sort: r.get("sort")?,
                title: r.get("title")?,
                category: r.get("category")?,
                era: r.get("era")?,
                dynasty: r.get("dynasty")?,
                author: r.get("author")?,
            })
        })
        .map_err(|e| format!("读取典籍检索元信息失败: {e}"))?;
    let mut meta_rows: HashMap<String, BookMetaLite> = HashMap::new();
    for item in meta_iter {
        let m = item.map_err(|e| format!("解析典籍元信息失败: {e}"))?;
        meta_rows.insert(m.id.clone(), m);
    }

    let want_cat: HashSet<&str> = params_in.categories.iter().map(String::as_str).collect();
    let want_era: HashSet<&str> = params_in.eras.iter().map(String::as_str).collect();
    let want_book: HashSet<&str> = params_in.books.iter().map(String::as_str).collect();

    let mut sorted_needles: Vec<Vec<char>> = queries.iter().map(|s| s.chars().collect()).collect();
    sorted_needles.sort_by(|a, b| b.len().cmp(&a.len()));
    let primary_chars: Vec<char> = queries[0].chars().collect();
    // Fast prefilter: if every query has a char, check first char membership.
    let first_chars: Vec<char> = sorted_needles.iter().map(|n| n[0]).collect();

    let also_groups = normalize_also(&params_in.also);
    let also_matchers: Vec<(Vec<Vec<char>>, Vec<char>)> = also_groups
        .iter()
        .map(|group| {
            let mut needles: Vec<Vec<char>> = group.iter().map(|s| s.chars().collect()).collect();
            needles.sort_by(|a, b| b.len().cmp(&a.len()));
            let firsts: Vec<char> = needles.iter().map(|n| n[0]).collect();
            (needles, firsts)
        })
        .collect();

    let texts = load_cached_texts(&conn, &path)?;
    let mut raw: Vec<RawHit> = Vec::new();

    for (ci, ch) in texts.iter().enumerate() {
        let Some(b) = meta_rows.get(&ch.book_id) else {
            continue;
        };
        for (pi, p) in ch.paragraphs.iter().enumerate() {
            let src_chars = if params_in.body_only {
                &p.body_chars
            } else {
                &p.para_chars
            };
            if src_chars.is_empty() {
                continue;
            }
            if !src_chars.iter().any(|c| first_chars.contains(c)) {
                continue;
            }
            let found = find_matches(src_chars, &sorted_needles);
            if found.is_empty() {
                continue;
            }
            if !also_matchers.is_empty()
                && !also_matchers
                    .iter()
                    .all(|(needles, firsts)| has_any_match(src_chars, needles, firsts))
            {
                continue;
            }
            let len_bonus = (40.0 / (src_chars.len().max(40) as f64)).min(1.0);
            for (start, end) in found {
                let mut score = 1.0 + len_bonus;
                if p.kind == "h" && (params_in.body_only || !in_note(&p.marked_chars, start)) {
                    score += 3.0;
                }
                if &src_chars[start..end] == primary_chars.as_slice() {
                    score += 0.5;
                }
                raw.push(RawHit {
                    book_id: ch.book_id.clone(),
                    book_sort: b.sort,
                    category: b.category.clone(),
                    era: b.era.clone(),
                    ch_idx: ci,
                    para_idx: pi,
                    start,
                    end,
                    score,
                });
            }
        }
    }

    let keep = |x: &RawHit, skip: &str| -> bool {
        (skip == "category" || want_cat.is_empty() || want_cat.contains(x.category.as_str()))
            && (skip == "era" || want_era.is_empty() || want_era.contains(x.era.as_str()))
            && (skip == "book" || want_book.is_empty() || want_book.contains(x.book_id.as_str()))
    };

    // Group raw hits by paragraph (ch_idx, para_idx) preserving insertion order.
    let mut para_index: HashMap<(usize, usize), usize> = HashMap::new();
    let mut praw: Vec<(RawHit, usize, f64)> = Vec::new();
    for x in &raw {
        let key = (x.ch_idx, x.para_idx);
        if let Some(&idx) = para_index.get(&key) {
            praw[idx].1 += 1;
            if x.score > praw[idx].2 {
                praw[idx].2 = x.score;
            }
        } else {
            para_index.insert(key, praw.len());
            praw.push((x.clone(), 1, x.score));
        }
    }

    let mut fc: HashMap<String, usize> = HashMap::new();
    let mut fc_order: Vec<String> = Vec::new();
    let mut fe: HashMap<String, usize> = HashMap::new();
    let mut fb: HashMap<String, usize> = HashMap::new();
    for (first_hit, _, _) in &praw {
        if keep(first_hit, "category") {
            let entry = fc.entry(first_hit.category.clone()).or_insert_with(|| {
                fc_order.push(first_hit.category.clone());
                0
            });
            *entry += 1;
        }
        if keep(first_hit, "era") {
            *fe.entry(first_hit.era.clone()).or_insert(0) += 1;
        }
        if keep(first_hit, "book") {
            *fb.entry(first_hit.book_id.clone()).or_insert(0) += 1;
        }
    }

    let mut hits: Vec<&RawHit> = raw.iter().filter(|x| keep(x, "")).collect();
    let mut plist: Vec<(RawHit, usize, f64)> =
        praw.into_iter().filter(|p| keep(&p.0, "")).collect();

    match sort {
        "relevance" => {
            plist.sort_by(|a, b| {
                let sa = a.2 + 0.3 * (a.1.min(5) as f64);
                let sb = b.2 + 0.3 * (b.1.min(5) as f64);
                sb.total_cmp(&sa)
                    .then_with(|| a.0.book_sort.cmp(&b.0.book_sort))
                    .then_with(|| a.0.ch_idx.cmp(&b.0.ch_idx))
                    .then_with(|| a.0.para_idx.cmp(&b.0.para_idx))
            });
            let split_at = plist.len().min(DEMOTE_WINDOW);
            let tail = plist.split_off(split_at);
            let mut seen_page: HashMap<(usize, String), usize> = HashMap::new();
            let mut adj: Vec<(f64, (RawHit, usize, f64))> = Vec::with_capacity(plist.len());
            for p in plist {
                let ch = &texts[p.0.ch_idx];
                let para = &ch.paragraphs[p.0.para_idx];
                let mpos = if params_in.body_only {
                    body_to_marked(&para.marked_chars, p.0.start)
                } else {
                    p.0.start
                };
                let pg = page_at(para, mpos);
                let page_key = if pg.is_empty() {
                    format!("#{}", p.0.para_idx)
                } else {
                    pg.to_owned()
                };
                let entry = seen_page.entry((p.0.ch_idx, page_key)).or_insert(0);
                let n = *entry;
                *entry += 1;
                let adjusted = p.2 + 0.3 * (p.1.min(5) as f64) - 1.0 * (n as f64);
                adj.push((adjusted, p));
            }
            adj.sort_by(|a, b| {
                b.0.total_cmp(&a.0)
                    .then_with(|| a.1 .0.book_sort.cmp(&b.1 .0.book_sort))
                    .then_with(|| a.1 .0.ch_idx.cmp(&b.1 .0.ch_idx))
                    .then_with(|| a.1 .0.para_idx.cmp(&b.1 .0.para_idx))
            });
            plist = adj.into_iter().map(|(_, p)| p).collect();
            plist.extend(tail);
        }
        "era" => {
            plist.sort_by(|a, b| {
                era_rank(&a.0.era)
                    .cmp(&era_rank(&b.0.era))
                    .then_with(|| a.0.book_sort.cmp(&b.0.book_sort))
                    .then_with(|| a.0.ch_idx.cmp(&b.0.ch_idx))
                    .then_with(|| a.0.para_idx.cmp(&b.0.para_idx))
            });
        }
        _ => {
            plist.sort_by(|a, b| {
                a.0.book_sort
                    .cmp(&b.0.book_sort)
                    .then_with(|| a.0.ch_idx.cmp(&b.0.ch_idx))
                    .then_with(|| a.0.para_idx.cmp(&b.0.para_idx))
            });
        }
    }

    let make_item = |x: &RawHit| -> Map<String, Value> {
        let ch = &texts[x.ch_idx];
        let para = &ch.paragraphs[x.para_idx];
        let src_chars = if params_in.body_only {
            &para.body_chars
        } else {
            &para.para_chars
        };
        let b = &meta_rows[&x.book_id];
        let before_start = x.start.saturating_sub(SNIPPET_BEFORE);
        let after_end = (x.end + SNIPPET_AFTER).min(src_chars.len());
        let before: String = src_chars[before_start..x.start]
            .iter()
            .map(|&c| if c == '\n' { ' ' } else { c })
            .collect();
        let matched: String = src_chars[x.start..x.end].iter().collect();
        let after: String = src_chars[x.end..after_end]
            .iter()
            .map(|&c| if c == '\n' { ' ' } else { c })
            .collect();
        let mpos = if params_in.body_only {
            body_to_marked(&para.marked_chars, x.start)
        } else {
            x.start
        };
        let pg = page_at(para, mpos);
        let in_note_flag = !params_in.body_only && (para.kind == "n" || in_note(&para.marked_chars, x.start));

        let mut map = Map::new();
        map.insert("bookId".to_owned(), Value::String(x.book_id.clone()));
        map.insert("bookTitle".to_owned(), Value::String(b.title.clone()));
        map.insert("category".to_owned(), Value::String(b.category.clone()));
        map.insert("era".to_owned(), Value::String(b.era.clone()));
        map.insert("dynasty".to_owned(), opt_str(&b.dynasty));
        map.insert("author".to_owned(), opt_str(&b.author));
        map.insert("chapter".to_owned(), json!(ch.idx));
        map.insert("chapterTitle".to_owned(), Value::String(ch.title.clone()));
        map.insert("paragraph".to_owned(), json!(x.para_idx));
        map.insert(
            "head".to_owned(),
            Value::String(if para.kind != "h" { para.head.clone() } else { String::new() }),
        );
        map.insert("page".to_owned(), Value::String(pg.to_owned()));
        map.insert("inNote".to_owned(), Value::Bool(in_note_flag));
        map.insert("inHeading".to_owned(), Value::Bool(para.kind == "h"));
        map.insert("before".to_owned(), Value::String(before));
        map.insert("match".to_owned(), Value::String(matched));
        map.insert("after".to_owned(), Value::String(after));
        map
    };

    let total_paras = plist.len();
    let page_end = (offset + limit).min(total_paras);
    let page_items: Vec<Value> = if offset < total_paras {
        plist[offset..page_end]
            .iter()
            .map(|p| {
                let mut m = make_item(&p.0);
                m.insert("count".to_owned(), json!(p.1));
                Value::Object(m)
            })
            .collect()
    } else {
        Vec::new()
    };

    // Legacy grouped `books` output (matching Python queries.py lines 425-440).
    hits.sort_by(|a, b| {
        a.book_sort
            .cmp(&b.book_sort)
            .then_with(|| a.ch_idx.cmp(&b.ch_idx))
            .then_with(|| a.para_idx.cmp(&b.para_idx))
            .then_with(|| a.start.cmp(&b.start))
    });
    let mut group_order: Vec<String> = Vec::new();
    let mut group_hits: HashMap<String, usize> = HashMap::new();
    let mut group_items: HashMap<String, Vec<Value>> = HashMap::new();
    let mut returned = 0usize;
    for x in &hits {
        let count_entry = group_hits.entry(x.book_id.clone()).or_insert_with(|| {
            group_order.push(x.book_id.clone());
            0
        });
        *count_entry += 1;
        let items_entry = group_items.entry(x.book_id.clone()).or_default();
        if items_entry.len() < per_book && returned < limit {
            let it = make_item(x);
            items_entry.push(json!({
                "chapter": it["chapter"],
                "chapterTitle": it["chapterTitle"],
                "paragraph": it["paragraph"],
                "page": it["page"],
                "head": it["head"],
                "inNote": it["inNote"],
                "before": it["before"],
                "match": it["match"],
                "after": it["after"],
            }));
            returned += 1;
        }
    }
    let books_grouped: Vec<Value> = group_order
        .iter()
        .map(|bid| {
            let b = &meta_rows[bid];
            json!({
                "id": bid,
                "title": b.title,
                "category": b.category,
                "era": b.era,
                "dynasty": opt_str(&b.dynasty),
                "author": opt_str(&b.author),
                "hits": group_hits[bid],
                "items": group_items.get(bid).cloned().unwrap_or_default(),
            })
        })
        .collect();

    let mut meta_sorted: Vec<&BookMetaLite> = meta_rows.values().collect();
    meta_sorted.sort_by_key(|m| m.sort);
    let title_hits: Vec<Value> = meta_sorted
        .into_iter()
        .filter(|r| {
            let author = r.author.as_deref().unwrap_or("");
            queries
                .iter()
                .any(|qq| r.title.contains(qq.as_str()) || author.contains(qq.as_str()))
        })
        .map(|r| {
            json!({
                "id": r.id,
                "title": r.title,
                "author": opt_str(&r.author),
                "dynasty": opt_str(&r.dynasty),
                "category": r.category,
            })
        })
        .collect();

    let mut fc_vec: Vec<(String, usize)> = fc_order
        .into_iter()
        .map(|k| {
            let v = fc[&k];
            (k, v)
        })
        .collect();
    fc_vec.sort_by(|a, b| b.1.cmp(&a.1));
    let mut fb_vec: Vec<(String, usize)> = fb.into_iter().collect();
    fb_vec.sort_by(|a, b| {
        b.1.cmp(&a.1)
            .then_with(|| meta_rows[&a.0].sort.cmp(&meta_rows[&b.0].sort))
    });

    let facets = json!({
        "category": fc_vec.into_iter().map(|(k, v)| json!({ "name": k, "count": v })).collect::<Vec<_>>(),
        "era": ERAS.iter().filter_map(|&e| fe.get(e).map(|&v| json!({ "name": e, "count": v }))).collect::<Vec<_>>(),
        "book": fb_vec.into_iter().map(|(k, v)| json!({ "id": k, "title": meta_rows[&k].title, "count": v })).collect::<Vec<_>>(),
    });

    let truncated = offset + page_items.len() < total_paras;

    let mut out = Map::new();
    out.insert("queries".to_owned(), json!(queries));
    out.insert("totalHits".to_owned(), json!(hits.len()));
    out.insert("totalParas".to_owned(), json!(total_paras));
    out.insert("bookHits".to_owned(), json!(group_order.len()));
    out.insert("offset".to_owned(), json!(offset));
    out.insert("sort".to_owned(), json!(sort));
    out.insert("bodyOnly".to_owned(), json!(params_in.body_only));
    out.insert("hits".to_owned(), json!(page_items));
    out.insert("books".to_owned(), json!(books_grouped));
    out.insert("facets".to_owned(), facets);
    out.insert("titleHits".to_owned(), json!(title_hits));
    out.insert("also".to_owned(), json!(also_groups));
    out.insert("truncated".to_owned(), json!(truncated));
    if want_texts > 0 {
        let mut rel_idx: Vec<usize> = (0..plist.len()).collect();
        rel_idx.sort_by(|&ai, &bi| {
            let a = &plist[ai];
            let b = &plist[bi];
            let sa = a.2 + 0.3 * (a.1.min(5) as f64);
            let sb = b.2 + 0.3 * (b.1.min(5) as f64);
            sb.total_cmp(&sa)
                .then_with(|| a.0.book_sort.cmp(&b.0.book_sort))
                .then_with(|| a.0.ch_idx.cmp(&b.0.ch_idx))
                .then_with(|| a.0.para_idx.cmp(&b.0.para_idx))
        });
        let para_texts: Vec<Value> = rel_idx
            .into_iter()
            .take(want_texts)
            .map(|idx| {
                let x = &plist[idx].0;
                let ch = &texts[x.ch_idx];
                let para = &ch.paragraphs[x.para_idx];
                let src_chars = if params_in.body_only {
                    &para.body_chars
                } else {
                    &para.para_chars
                };
                json!({
                    "bookId": x.book_id,
                    "chapter": ch.idx,
                    "chapterTitle": ch.title,
                    "paragraph": x.para_idx,
                    "no": para.no,
                    "kind": para.kind,
                    "head": if para.kind != "h" { para.head.as_str() } else { "" },
                    "text": text_window_chars(src_chars, x.start),
                })
            })
            .collect();
        let texts_truncated = total_paras > para_texts.len();
        out.insert("paraTexts".to_owned(), Value::Array(para_texts));
        out.insert("textsTruncated".to_owned(), Value::Bool(texts_truncated));
    }
    let elapsed_ms = t0.elapsed().as_millis() as u64;
    out.insert("elapsedMs".to_owned(), json!(elapsed_ms));
    Ok(Value::Object(out))
}

pub fn about() -> Result<Value, String> {
    let (conn, _) = db::open_readonly()?;
    let mut stmt = conn
        .prepare("SELECT provider, COUNT(*) AS n FROM book GROUP BY provider")
        .map_err(|e| format!("读取典籍来源统计失败: {e}"))?;
    let rows = stmt
        .query_map([], |r| {
            Ok((r.get::<_, Option<String>>(0)?.unwrap_or_default(), r.get::<_, i64>(1)?))
        })
        .map_err(|e| format!("读取典籍来源统计失败: {e}"))?;
    let mut counts: HashMap<String, i64> = HashMap::new();
    for item in rows {
        let (k, n) = item.map_err(|e| format!("解析来源统计失败: {e}"))?;
        counts.insert(k, n);
    }
    let meta = load_meta(&conn)?;

    let providers: Vec<Value> = PROVIDERS
        .iter()
        .filter(|p| counts.get(p.key).copied().unwrap_or(0) > 0 || p.key == "kanripo" || p.key == "wikisource")
        .map(|p| {
            json!({
                "key": p.key,
                "name": p.name,
                "url": p.url,
                "license": p.license,
                "note": p.note,
                "books": counts.get(p.key).copied().unwrap_or(0),
            })
        })
        .collect();

    Ok(json!({
        "license": "CC BY-SA 4.0",
        "licenseUrl": LICENSE_URL,
        "statement": "古籍原作属公版;本库的数字文本取自下列开放来源,按「署名—相同方式共享 4.0」许可使用:转载或再加工这些文本时须署名来源,并以同样的许可共享。这一许可只针对这些文本,不涉及软件本身。影印本取自公有领域的扫描件。",
        "providers": providers,
        "readingLayerNote": "阅读层在底本上整理了版式:按原书行款转录的书还原了篇名、段落与双行小注。句读各书不同:来源自带标点的照原样按段落重排;来源没有标点的,一部分由机器初步插入句读(只加标点、不改字),一部分仍是白文;只有影印本的书正文尚未录入。每本书是哪一种,见该书详情。未经逐字人工校对,引用时请对照底本层。",
        "totals": {
            "books": meta.get("book_count").and_then(|s| s.parse::<i64>().ok()).unwrap_or(0),
            "chapters": meta.get("chapter_count").and_then(|s| s.parse::<i64>().ok()).unwrap_or(0),
            "chars": meta.get("char_count").and_then(|s| s.parse::<i64>().ok()).unwrap_or(0),
        },
        "generated": meta.get("generated").cloned().unwrap_or_default(),
    }))
}

pub fn allowed_scan_files() -> Result<HashMap<String, i64>, String> {
    let (conn, _) = db::open_readonly()?;
    let mut stmt = conn
        .prepare("SELECT scans FROM book WHERE scans != '[]'")
        .map_err(|e| format!("读取影印清单失败: {e}"))?;
    let rows = stmt
        .query_map([], |r| r.get::<_, String>(0))
        .map_err(|e| format!("读取影印清单失败: {e}"))?;
    let mut out = HashMap::new();
    for item in rows {
        let raw = item.map_err(|e| format!("读取影印清单行失败: {e}"))?;
        if let Ok(Value::Array(arr)) = serde_json::from_str::<Value>(&raw) {
            for entry in arr {
                if let Some(file) = entry.get("file").and_then(Value::as_str) {
                    if !file.is_empty() {
                        let pages = entry.get("pages").and_then(Value::as_i64).unwrap_or(1);
                        out.insert(file.to_owned(), pages);
                    }
                }
            }
        }
    }
    Ok(out)
}

pub fn snap_scan_width(width: i64) -> i64 {
    SCAN_WIDTHS
        .iter()
        .copied()
        .min_by_key(|&w| w.abs_diff(width))
        .unwrap_or(1280)
}

/// Validates a Wikimedia Commons scan request strictly against `book.scans` whitelist.
pub fn validate_scan_request(file: &str, page: i64, width: i64) -> Result<(String, i64, i64), String> {
    let clean = file.trim();
    let allowed = allowed_scan_files()?;
    let Some(&max_pages) = allowed.get(clean) else {
        return Err("dianji.scan.unknown_file".to_owned());
    };
    if page < 1 || page > max_pages {
        return Err("dianji.scan.bad_page".to_owned());
    }
    Ok((clean.to_owned(), page, snap_scan_width(width)))
}
