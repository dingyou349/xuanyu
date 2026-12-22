//! DianJi (术数典籍馆) offline classical library MCP tools.

use serde_json::{json, Value};

use crate::compact::{enforce_byte_budget, DEFAULT_COMPACT_MAX_BYTES};

pub fn definitions() -> Vec<Value> {
    vec![
        json!({
            "name": "dianji_catalog",
            "description": "浏览术数典籍馆 186+ 部古籍书目（含《渊海子平》《三命通会》《紫微斗数全书》《滴天髓》《奇门遁甲统宗》《大六壬指南》等）。支持按分类、朝代或关键词筛选。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "q": {
                        "type": "string",
                        "description": "可选：按书名、作者或简介关键词筛选"
                    },
                    "category": {
                        "type": "string",
                        "description": "可选：按术数分类筛选（如 八字、紫微斗数、奇门遁甲、大六壬、七政四余、风水、易学 等）"
                    },
                    "era": {
                        "type": "string",
                        "description": "可选：按朝代筛选（如 唐、宋、明、清）"
                    },
                    "limit": {
                        "type": "integer",
                        "description": "返回条目上限（默认 50，最大 200）"
                    }
                },
                "additionalProperties": false
            }
        }),
        json!({
            "name": "dianji_search",
            "description": "在术数典籍馆全部古籍中进行离线全文检索（FTS5），返回命中片段、出处书名、卷章编号，用于精准考据与引经据典。",
            "inputSchema": {
                "type": "object",
                "required": ["q"],
                "properties": {
                    "q": {
                        "type": "string",
                        "description": "检索关键词（如 伤官见官、杀破狼、伏吟、驿马、调候）"
                    },
                    "categories": {
                        "type": "array",
                        "items": { "type": "string" },
                        "description": "可选：限定术数分类列表"
                    },
                    "books": {
                        "type": "array",
                        "items": { "type": "string" },
                        "description": "可选：限定书目 id 列表"
                    },
                    "eras": {
                        "type": "array",
                        "items": { "type": "string" },
                        "description": "可选：限定朝代列表"
                    },
                    "body_only": {
                        "type": "boolean",
                        "description": "是否仅检索正文（默认 false）"
                    },
                    "limit": {
                        "type": "integer",
                        "description": "最大返回条数（默认 12，最大 40）"
                    },
                    "per_book": {
                        "type": "integer",
                        "description": "每部书最多返回条数（默认 3）"
                    }
                },
                "additionalProperties": false
            }
        }),
        json!({
            "name": "dianji_book",
            "description": "获取单部术数古籍的完整元数据与卷章目录（通过 dianji_catalog 或 dianji_search 获取书籍 id）。",
            "inputSchema": {
                "type": "object",
                "required": ["id"],
                "properties": {
                    "id": {
                        "type": "string",
                        "description": "典籍 ID"
                    }
                },
                "additionalProperties": false
            }
        }),
        json!({
            "name": "dianji_chapter",
            "description": "按典籍 ID 与章节序号阅读古籍原文。超长章节支持通过 offset_chars / max_chars 分段完整翻阅。",
            "inputSchema": {
                "type": "object",
                "required": ["id"],
                "properties": {
                    "id": {
                        "type": "string",
                        "description": "典籍 ID"
                    },
                    "idx": {
                        "type": "integer",
                        "description": "章节索引（从 0 开始，默认 0）"
                    },
                    "layer": {
                        "type": "string",
                        "enum": ["reading", "source"],
                        "description": "文本层：reading（点校阅读版，默认）或 source（底本原文）"
                    },
                    "offset_chars": {
                        "type": "integer",
                        "description": "可选：正文字符起始偏移（用于长章节续读，默认 0）"
                    },
                    "max_chars": {
                        "type": "integer",
                        "description": "可选：单次返回最大正文字符数（默认 6000，最大 20000）"
                    }
                },
                "additionalProperties": false
            }
        }),
    ]
}

pub async fn catalog(args: &Value) -> Result<Value, String> {
    let q = args
        .get("q")
        .and_then(Value::as_str)
        .map(|s| s.trim().to_lowercase())
        .unwrap_or_default();
    let category = args
        .get("category")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);
    let era = args
        .get("era")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);
    let limit = args
        .get("limit")
        .and_then(Value::as_u64)
        .unwrap_or(50)
        .clamp(1, 200) as usize;

    let raw = tokio::task::spawn_blocking(|| {
        xuanyu_core::dianji::handle_dianji_rpc("catalog", &json!({}))
    })
    .await
    .map_err(|e| format!("读取典籍目录异常: {e}"))??;

    let Some(books) = raw.get("books").and_then(Value::as_array) else {
        return Ok(enforce_byte_budget(raw, DEFAULT_COMPACT_MAX_BYTES));
    };

    let filtered: Vec<Value> = books
        .iter()
        .filter(|b| {
            if let Some(ref cat) = category {
                let bcat = b.get("category").and_then(Value::as_str).unwrap_or("");
                if !bcat.contains(cat.as_str()) {
                    return false;
                }
            }
            if let Some(ref e) = era {
                let bera = b.get("era").and_then(Value::as_str).unwrap_or("");
                if !bera.contains(e.as_str()) {
                    return false;
                }
            }
            if !q.is_empty() {
                let hay = format!(
                    "{} {} {} {}",
                    b.get("title").and_then(Value::as_str).unwrap_or(""),
                    b.get("author").and_then(Value::as_str).unwrap_or(""),
                    b.get("id").and_then(Value::as_str).unwrap_or(""),
                    b.get("summary").and_then(Value::as_str).unwrap_or(""),
                )
                .to_lowercase();
                if !hay.contains(&q) {
                    return false;
                }
            }
            true
        })
        .map(|b| {
            json!({
                "id": b.get("id").cloned().unwrap_or(Value::Null),
                "title": b.get("title").cloned().unwrap_or(Value::Null),
                "category": b.get("category").cloned().unwrap_or(Value::Null),
                "era": b.get("era").cloned().unwrap_or(Value::Null),
                "author": b.get("author").cloned().unwrap_or(Value::Null),
                "chapters": b.get("chapters").or_else(|| b.get("chapter_count")).cloned().unwrap_or(Value::Null),
                "chars": b.get("chars").or_else(|| b.get("char_count")).cloned().unwrap_or(Value::Null),
            })
        })
        .collect();

    let matched = filtered.len();
    let items: Vec<Value> = filtered.into_iter().take(limit).collect();

    Ok(json!({
        "totalBooks": books.len(),
        "matched": matched,
        "returned": items.len(),
        "categories": raw.get("categories").cloned().unwrap_or(Value::Null),
        "books": items
    }))
}

pub async fn search(args: &Value) -> Result<Value, String> {
    let q = args
        .get("q")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or("缺少检索关键词 `q`")?;
    let limit = args
        .get("limit")
        .and_then(Value::as_i64)
        .unwrap_or(12)
        .clamp(1, 40);
    let per_book = args
        .get("per_book")
        .and_then(Value::as_i64)
        .unwrap_or(3)
        .clamp(1, 10);

    let mut payload = serde_json::Map::new();
    payload.insert("q".into(), json!(q));
    payload.insert("limit".into(), json!(limit));
    payload.insert("per_book".into(), json!(per_book));
    for key in ["categories", "books", "eras", "body_only"] {
        if let Some(v) = args.get(key) {
            payload.insert(key.into(), v.clone());
        }
    }

    let raw = tokio::task::spawn_blocking(move || {
        xuanyu_core::dianji::handle_dianji_rpc("search", &Value::Object(payload))
    })
    .await
    .map_err(|e| format!("典籍检索异常: {e}"))??;

    Ok(enforce_byte_budget(raw, DEFAULT_COMPACT_MAX_BYTES))
}

pub async fn book(args: &Value) -> Result<Value, String> {
    let id = args
        .get("id")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or("缺少必填参数 `id`")?
        .to_owned();

    let raw = tokio::task::spawn_blocking(move || {
        xuanyu_core::dianji::handle_dianji_rpc("book", &json!({ "id": id }))
    })
    .await
    .map_err(|e| format!("读取典籍信息异常: {e}"))??;

    Ok(enforce_byte_budget(raw, DEFAULT_COMPACT_MAX_BYTES))
}

pub async fn chapter(args: &Value) -> Result<Value, String> {
    let id = args
        .get("id")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or("缺少必填参数 `id`")?
        .to_owned();
    let idx = args.get("idx").and_then(Value::as_i64).unwrap_or(0).max(0);
    let layer = args
        .get("layer")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("reading")
        .to_owned();
    let offset_chars = args
        .get("offset_chars")
        .and_then(Value::as_u64)
        .unwrap_or(0) as usize;
    let max_chars = args
        .get("max_chars")
        .and_then(Value::as_u64)
        .unwrap_or(6000)
        .clamp(200, 20000) as usize;

    let mut raw = tokio::task::spawn_blocking(move || {
        xuanyu_core::dianji::handle_dianji_rpc(
            "chapter",
            &json!({ "id": id, "idx": idx, "layer": layer }),
        )
    })
    .await
    .map_err(|e| format!("读取典籍章节异常: {e}"))??;

    // Slice body text cleanly by character window so AI can paginate long chapters deterministically.
    if let Some(obj) = raw.as_object_mut() {
        for text_key in ["text", "content", "body"] {
            if let Some(full_text) = obj.get(text_key).and_then(Value::as_str).map(str::to_owned) {
                let total_chars = full_text.chars().count();
                if offset_chars > 0 || total_chars > max_chars {
                    let slice: String = full_text
                        .chars()
                        .skip(offset_chars)
                        .take(max_chars)
                        .collect();
                    let returned_chars = slice.chars().count();
                    let next_offset = offset_chars + returned_chars;
                    obj.insert(text_key.into(), Value::String(slice));
                    obj.insert(
                        "_pagination".into(),
                        json!({
                            "totalChars": total_chars,
                            "offsetChars": offset_chars,
                            "returnedChars": returned_chars,
                            "hasMore": next_offset < total_chars,
                            "nextOffsetChars": if next_offset < total_chars { json!(next_offset) } else { Value::Null }
                        }),
                    );
                }
                break;
            }
        }
    }

    Ok(enforce_byte_budget(raw, 48 * 1024))
}
