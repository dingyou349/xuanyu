//! Offline Astro-Databank celebrity birth database MCP tools (`celebrity_search`, `celebrity_get`).
//!
//! Lazily decompresses `astrodata-aa.sqlite.gz` into the local cache directory on first query
//! (with atomic temp-file + rename), then opens it strictly read-only via `rusqlite`.
//! Matches the exact SQL schema and attribution policy of `web/public/astrodata/ai-celebrity-query.js`.

use std::fs::{self, File};
use std::io::{self, Read};
use std::path::{Path, PathBuf};

use flate2::read::GzDecoder;
use rusqlite::{types::Value as SqlValue, Connection, OpenFlags, Row};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::compact::{enforce_byte_budget, DEFAULT_COMPACT_MAX_BYTES};
use crate::protocol::ServerContext;

const ATTRIBUTION: &str = "出生资料来自 Astro-Databank（Astrodienst AG），仅供非商业占星研究；请保留 Rodden 评级和原页链接。简介来自维基百科（CC BY-SA 4.0），请保留原文链接。";

const SIGNS: [&str; 12] = [
    "ari", "tau", "gem", "can", "leo", "vir", "lib", "sco", "sag", "cap", "aqu", "pis",
];
const SIGNS_ZH: [&str; 12] = [
    "白羊座", "金牛座", "双子座", "巨蟹座", "狮子座", "处女座",
    "天秤座", "天蝎座", "射手座", "摩羯座", "水瓶座", "双鱼座",
];
const SIGNS_EN: [&str; 12] = [
    "aries", "taurus", "gemini", "cancer", "leo", "virgo",
    "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces",
];

pub fn definitions() -> Vec<Value> {
    vec![
        json!({
            "name": "celebrity_search",
            "description": "离线检索 Astro-Databank 名人出生与星盘数据库（支持姓名/中文译名/简介、性别、出生年份区间、Rodden 数据评级、太阳/月亮/上升星座、职业分类筛选）。返回结果可直接用于调用 chart_calculate 排盘。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "query": { "type": "string", "description": "搜索关键词（中英文姓名、出生地或生平简介）" },
                    "scope": { "type": "string", "enum": ["any", "name", "bio"], "description": "匹配范围：any（默认）、name（仅姓名）、bio（仅简介）" },
                    "gender": { "type": "string", "enum": ["male", "female", "男", "女"], "description": "性别筛选" },
                    "birth_year": { "type": "integer", "description": "精确出生年份" },
                    "birth_year_from": { "type": "integer", "description": "出生年份起始（含）" },
                    "birth_year_to": { "type": "integer", "description": "出生年份截止（含）" },
                    "rodden": {
                        "type": "array",
                        "items": { "type": "string" },
                        "description": "Rodden 评级列表（如 [\"AA\", \"A\"]）"
                    },
                    "sun": { "type": "string", "description": "太阳星座（中英文或三字母如 白羊座 / Aries / ari）" },
                    "moon": { "type": "string", "description": "月亮星座" },
                    "asc": { "type": "string", "description": "上升星座（自动限定有精确出生时间的条目）" },
                    "category": { "type": "string", "description": "分类/职业关键词（中英文）" },
                    "has_time": { "type": "boolean", "description": "是否仅看有精确出生时间的数据" },
                    "sort": { "type": "string", "enum": ["relevance", "name", "birth_asc", "birth_desc"], "description": "排序方式（默认 relevance）" },
                    "limit": { "type": "integer", "description": "返回条数（默认 10，最大 30）" },
                    "offset": { "type": "integer", "description": "分页偏移（默认 0）" }
                },
                "additionalProperties": false
            }
        }),
        json!({
            "name": "celebrity_get",
            "description": "按名人 ID（cid）或姓名获取完整的 Astro-Databank 出生时空资料（公历日期时间、时区、经纬度、Rodden 评级、日月升与维基百科简介），可直接用于精确排盘。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "id": { "type": "string", "description": "名人条目 cid（由 celebrity_search 返回）" },
                    "name": { "type": "string", "description": "精确英文或中文姓名（当未传 id 时使用）" },
                    "max_chars": { "type": "integer", "description": "简介最大字符数（默认 1500，最大 6000）" }
                },
                "additionalProperties": false
            }
        }),
    ]
}

fn normalize_sign(raw: &str) -> Result<&'static str, String> {
    let s = raw.trim().to_lowercase();
    if let Some(idx) = SIGNS.iter().position(|&v| v == s) {
        return Ok(SIGNS[idx]);
    }
    if let Some(idx) = SIGNS_EN.iter().position(|&v| v == s) {
        return Ok(SIGNS[idx]);
    }
    if let Some(idx) = SIGNS_ZH
        .iter()
        .position(|&v| v == s || v.trim_end_matches('座') == s)
    {
        return Ok(SIGNS[idx]);
    }
    Err(format!("无法识别星座 `{raw}`，请使用中文、英文或三字母缩写。"))
}

fn sign_zh(code: &str) -> String {
    match SIGNS.iter().position(|&v| v == code) {
        Some(idx) => SIGNS_ZH[idx].to_owned(),
        None => code.to_owned(),
    }
}

fn escape_like(value: &str) -> String {
    format!(
        "%{}%",
        value
            .replace('\\', "\\\\")
            .replace('%', "\\%")
            .replace('_', "\\_")
    )
}

fn clip(text: &str, max_chars: usize) -> (String, bool) {
    let total = text.chars().count();
    if total <= max_chars {
        (text.to_owned(), false)
    } else {
        (text.chars().take(max_chars).collect(), true)
    }
}

fn fingerprint_source(path: &Path) -> Result<String, String> {
    let meta = fs::metadata(path).map_err(|e| format!("无法读取名人库文件元信息: {e}"))?;
    let mut file = File::open(path).map_err(|e| format!("无法打开名人库文件: {e}"))?;
    let mut buf = vec![0u8; 64 * 1024];
    let n = file
        .read(&mut buf)
        .map_err(|e| format!("读取名人库文件头失败: {e}"))?;
    let mut hasher = Sha256::new();
    hasher.update(meta.len().to_le_bytes());
    hasher.update(&buf[..n]);
    let digest = hasher.finalize();
    Ok(digest.iter().take(6).map(|b| format!("{b:02x}")).collect())
}

/// Ensure an uncompressed readable `.sqlite` path exists (reusing cached extraction for `.gz`).
pub fn resolve_readable_sqlite(source: &Path, cache_dir: &Path) -> Result<PathBuf, String> {
    let is_gz = source
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("gz"));
    if !is_gz {
        return Ok(source.to_path_buf());
    }

    fs::create_dir_all(cache_dir)
        .map_err(|e| format!("无法创建名人库缓存目录 {}: {e}", cache_dir.display()))?;
    let fp = fingerprint_source(source)?;
    let cached = cache_dir.join(format!("astrodata-aa.{fp}.sqlite"));
    if cached.is_file() && fs::metadata(&cached).is_ok_and(|m| m.len() > 0) {
        return Ok(cached);
    }

    let tmp = cache_dir.join(format!(
        "astrodata-aa.{fp}.{}.tmp",
        uuid::Uuid::new_v4().simple()
    ));
    let extract_res = (|| -> io::Result<()> {
        let input = File::open(source)?;
        let mut decoder = GzDecoder::new(input);
        let mut output = File::create(&tmp)?;
        io::copy(&mut decoder, &mut output)?;
        output.sync_all()?;
        Ok(())
    })();

    if let Err(err) = extract_res {
        let _ = fs::remove_file(&tmp);
        return Err(format!("解压名人库缓存失败: {err}"));
    }

    if let Err(err) = fs::rename(&tmp, &cached) {
        let _ = fs::remove_file(&tmp);
        if cached.is_file() {
            return Ok(cached);
        }
        return Err(format!("写入名人库缓存失败: {err}"));
    }
    Ok(cached)
}

fn open_db(source: &Path, cache_dir: &Path) -> Result<Connection, String> {
    let db_path = resolve_readable_sqlite(source, cache_dir)?;
    let conn = Connection::open_with_flags(&db_path, OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(|e| format!("无法只读打开名人库 {}: {e}", db_path.display()))?;
    let _ = conn.execute_batch("PRAGMA query_only=ON; PRAGMA temp_store=MEMORY;");
    Ok(conn)
}

fn str_col(row: &Row<'_>, name: &str) -> String {
    row.get::<_, Option<String>>(name)
        .ok()
        .flatten()
        .unwrap_or_default()
}

fn i64_col(row: &Row<'_>, name: &str) -> Option<i64> {
    row.get::<_, Option<i64>>(name).ok().flatten()
}

fn f64_col(row: &Row<'_>, name: &str) -> Option<f64> {
    row.get::<_, Option<f64>>(name).ok().flatten()
}

fn row_to_brief(row: &Row<'_>) -> Value {
    let gender = match i64_col(row, "gender") {
        Some(1) => "男",
        Some(0) => "女",
        _ => "未知",
    };
    let has_time = i64_col(row, "has_time") == Some(1);
    let summary_src = {
        let zh = str_col(row, "summary_zh");
        if !zh.is_empty() {
            zh
        } else {
            str_col(row, "wiki_summary")
        }
    };
    let (summary, truncated) = clip(&summary_src, 120);
    let born = {
        let zh = str_col(row, "born_zh");
        if !zh.is_empty() {
            zh
        } else {
            str_col(row, "born_display")
        }
    };
    let pos = {
        let zh = str_col(row, "pos_zh");
        if !zh.is_empty() {
            zh
        } else {
            str_col(row, "pos")
        }
    };
    json!({
        "id": str_col(row, "cid"),
        "name": str_col(row, "name"),
        "nameZh": str_col(row, "name_zh"),
        "born": born,
        "birth": str_col(row, "birth_chart"),
        "pos": pos,
        "gender": gender,
        "rodden": str_col(row, "rodden"),
        "hasTime": has_time,
        "sun": sign_zh(&str_col(row, "sun")),
        "moon": sign_zh(&str_col(row, "moon")),
        "asc": if has_time { sign_zh(&str_col(row, "asc")) } else { String::new() },
        "summary": summary,
        "summaryTruncated": truncated
    })
}

pub async fn search(ctx: &ServerContext, args: &Value) -> Result<Value, String> {
    let Some(source) = ctx.paths.astrodata_path.clone() else {
        return Err("离线名人档案库（astrodata-aa.sqlite.gz）未找到，请确认资源目录完整或运行 `xuanyu-mcp doctor`。".to_owned());
    };
    let cache_dir = ctx.paths.cache_dir.clone();
    let args_owned = args.clone();

    tokio::task::spawn_blocking(move || search_blocking(&source, &cache_dir, &args_owned))
        .await
        .map_err(|e| format!("名人库检索任务异常: {e}"))?
}

fn search_blocking(source: &Path, cache_dir: &Path, args: &Value) -> Result<Value, String> {
    let conn = open_db(source, cache_dir)?;

    let mut clauses: Vec<String> = Vec::new();
    let mut params: Vec<SqlValue> = Vec::new();

    let query = args
        .get("query")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);

    if let Some(ref q) = query {
        let cols: &[&str] = match args.get("scope").and_then(Value::as_str).unwrap_or("any") {
            "name" => &["name_zh", "name", "title"],
            "bio" => &["summary_zh", "wiki_summary"],
            _ => &["name_zh", "name", "title", "pos_zh", "pos", "summary_zh", "wiki_summary"],
        };
        let pattern = escape_like(q);
        let parts: Vec<String> = cols
            .iter()
            .map(|c| {
                params.push(SqlValue::Text(pattern.clone()));
                format!("{c} LIKE ? ESCAPE '\\' COLLATE NOCASE")
            })
            .collect();
        clauses.push(format!("({})", parts.join(" OR ")));
    }

    if let Some(gender) = args.get("gender").and_then(Value::as_str) {
        let code = match gender.trim().to_ascii_lowercase().as_str() {
            "male" | "m" | "男" => 1,
            "female" | "f" | "女" => 0,
            other => return Err(format!("无效性别筛选值 `{other}`")),
        };
        clauses.push("gender = ?".to_owned());
        params.push(SqlValue::Integer(code));
    }

    for (key, op) in [
        ("birth_year", "="),
        ("birth_year_from", ">="),
        ("birth_year_to", "<="),
    ] {
        if let Some(y) = args.get(key).and_then(Value::as_i64) {
            clauses.push(format!("birth_year {op} ?"));
            params.push(SqlValue::Integer(y));
        }
    }

    if let Some(rodden) = args.get("rodden").and_then(Value::as_array) {
        let vals: Vec<String> = rodden
            .iter()
            .filter_map(Value::as_str)
            .map(|s| s.trim().to_uppercase())
            .filter(|s| !s.is_empty())
            .collect();
        if !vals.is_empty() {
            let ph = vec!["?"; vals.len()].join(",");
            clauses.push(format!("rodden IN ({ph})"));
            for v in vals {
                params.push(SqlValue::Text(v));
            }
        }
    }

    for key in ["sun", "moon", "asc"] {
        if let Some(raw_sign) = args.get(key).and_then(Value::as_str).filter(|s| !s.trim().is_empty()) {
            let code = normalize_sign(raw_sign)?;
            clauses.push(format!("{key} = ?"));
            params.push(SqlValue::Text(code.to_owned()));
            if key == "asc" {
                clauses.push("has_time = 1".to_owned());
            }
        }
    }

    if let Some(has_time) = args.get("has_time").and_then(Value::as_bool) {
        clauses.push("has_time = ?".to_owned());
        params.push(SqlValue::Integer(if has_time { 1 } else { 0 }));
    }

    if let Some(cat) = args
        .get("category")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let pat = escape_like(cat);
        clauses.push(
            "title IN (SELECT c.person_title FROM category c LEFT JOIN category_zh z ON z.en = c.category \
             WHERE c.category LIKE ? ESCAPE '\\' COLLATE NOCASE OR z.zh LIKE ? ESCAPE '\\' COLLATE NOCASE)"
                .to_owned(),
        );
        params.push(SqlValue::Text(pat.clone()));
        params.push(SqlValue::Text(pat));
    }

    let where_sql = if clauses.is_empty() {
        String::new()
    } else {
        format!(" WHERE {}", clauses.join(" AND "))
    };

    let total: i64 = conn
        .query_row(
            &format!("SELECT COUNT(*) FROM person{where_sql}"),
            rusqlite::params_from_iter(params.iter()),
            |r| r.get(0),
        )
        .map_err(|e| format!("名人库统计查询失败: {e}"))?;

    let mut row_params = params.clone();
    let sort_key = args.get("sort").and_then(Value::as_str).unwrap_or("relevance");
    let order_sql = if let (Some(ref q), "relevance") = (&query, sort_key) {
        let pat = escape_like(q);
        for _ in 0..3 {
            row_params.push(SqlValue::Text(pat.clone()));
        }
        " ORDER BY CASE WHEN (name_zh LIKE ? ESCAPE '\\' COLLATE NOCASE OR name LIKE ? ESCAPE '\\' COLLATE NOCASE OR title LIKE ? ESCAPE '\\' COLLATE NOCASE) THEN 0 ELSE 1 END, (wiki_summary <> '') DESC, name COLLATE NOCASE, id"
    } else {
        match sort_key {
            "name" => " ORDER BY name COLLATE NOCASE, id",
            "birth_asc" => " ORDER BY birth_year, name COLLATE NOCASE, id",
            "birth_desc" => " ORDER BY birth_year DESC, name COLLATE NOCASE, id",
            _ => " ORDER BY (wiki_summary <> '') DESC, name COLLATE NOCASE, id",
        }
    };

    let limit = args
        .get("limit")
        .and_then(Value::as_i64)
        .unwrap_or(10)
        .clamp(1, 30);
    let offset = args.get("offset").and_then(Value::as_i64).unwrap_or(0).max(0);
    row_params.push(SqlValue::Integer(limit));
    row_params.push(SqlValue::Integer(offset));

    let sql = format!(
        "SELECT cid, name, name_zh, title, born_display, born_zh, birth_chart, pos, pos_zh, \
         gender, rodden, sun, moon, asc, has_time, wiki_summary, summary_zh \
         FROM person{where_sql}{order_sql} LIMIT ? OFFSET ?"
    );
    let mut stmt = conn
        .prepare(&sql)
        .map_err(|e| format!("准备名人库查询失败: {e}"))?;
    let rows = stmt
        .query_map(rusqlite::params_from_iter(row_params.iter()), |row| {
            Ok(row_to_brief(row))
        })
        .map_err(|e| format!("执行名人库查询失败: {e}"))?;

    let mut items = Vec::new();
    for item in rows {
        items.push(item.map_err(|e| format!("读取名人行失败: {e}"))?);
    }

    let next_offset = if offset + (items.len() as i64) < total {
        json!(offset + (items.len() as i64))
    } else {
        Value::Null
    };

    Ok(enforce_byte_budget(
        json!({
            "attribution": ATTRIBUTION,
            "total": total,
            "offset": offset,
            "nextOffset": next_offset,
            "items": items
        }),
        DEFAULT_COMPACT_MAX_BYTES,
    ))
}

pub async fn get(ctx: &ServerContext, args: &Value) -> Result<Value, String> {
    let Some(source) = ctx.paths.astrodata_path.clone() else {
        return Err("离线名人档案库（astrodata-aa.sqlite.gz）未找到，请确认资源目录完整或运行 `xuanyu-mcp doctor`。".to_owned());
    };
    let cache_dir = ctx.paths.cache_dir.clone();
    let args_owned = args.clone();

    tokio::task::spawn_blocking(move || get_blocking(&source, &cache_dir, &args_owned))
        .await
        .map_err(|e| format!("读取名人详情任务异常: {e}"))?
}

fn get_blocking(source: &Path, cache_dir: &Path, args: &Value) -> Result<Value, String> {
    let id = args
        .get("id")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let name = args
        .get("name")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    if id.is_none() && name.is_none() {
        return Err("请至少提供 `id` 或 `name` 参数之一。".to_owned());
    }
    let max_chars = args
        .get("max_chars")
        .and_then(Value::as_u64)
        .unwrap_or(1500)
        .clamp(200, 6000) as usize;

    let conn = open_db(source, cache_dir)?;
    let (sql, query_params): (&str, Vec<SqlValue>) = if let Some(cid) = id {
        ("SELECT * FROM person WHERE cid = ? LIMIT 7", vec![SqlValue::Text(cid.to_owned())])
    } else {
        let nm = name.unwrap();
        let prefix = format!("{} (%", nm.replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_"));
        (
            "SELECT * FROM person WHERE name = ? COLLATE NOCASE OR title = ? COLLATE NOCASE OR name_zh = ? OR name_zh LIKE ? ESCAPE '\\' LIMIT 7",
            vec![
                SqlValue::Text(nm.to_owned()),
                SqlValue::Text(nm.to_owned()),
                SqlValue::Text(nm.to_owned()),
                SqlValue::Text(prefix),
            ],
        )
    };

    let mut stmt = conn
        .prepare(sql)
        .map_err(|e| format!("准备名人详情查询失败: {e}"))?;
    let mut rows = stmt
        .query(rusqlite::params_from_iter(query_params.iter()))
        .map_err(|e| format!("查询名人详情失败: {e}"))?;

    let mut briefs = Vec::new();
    let mut first_detail: Option<Value> = None;

    while let Some(row) = rows
        .next()
        .map_err(|e| format!("读取名人记录失败: {e}"))?
    {
        briefs.push(row_to_brief(row));
        if first_detail.is_none() {
            let summary_src = {
                let zh = str_col(row, "summary_zh");
                if !zh.is_empty() { zh } else { str_col(row, "wiki_summary") }
            };
            let (summary, summary_truncated) = clip(&summary_src, max_chars);
            let has_time = i64_col(row, "has_time") == Some(1);
            let title = str_col(row, "title");
            first_detail = Some(json!({
                "found": true,
                "attribution": ATTRIBUTION,
                "id": str_col(row, "cid"),
                "name": str_col(row, "name"),
                "nameZh": str_col(row, "name_zh"),
                "title": title,
                "born": {
                    "display": str_col(row, "born_display"),
                    "zh": str_col(row, "born_zh"),
                    "birthChart": str_col(row, "birth_chart"),
                    "year": i64_col(row, "birth_year"),
                    "zone": str_col(row, "zone"),
                    "lat": f64_col(row, "lat"),
                    "lon": f64_col(row, "lon"),
                    "pos": str_col(row, "pos"),
                    "posZh": str_col(row, "pos_zh"),
                    "hasTime": has_time
                },
                "gender": match i64_col(row, "gender") { Some(1) => "male", Some(0) => "female", _ => "unknown" },
                "rodden": str_col(row, "rodden"),
                "sun": sign_zh(&str_col(row, "sun")),
                "moon": sign_zh(&str_col(row, "moon")),
                "asc": if has_time { sign_zh(&str_col(row, "asc")) } else { String::new() },
                "adbUrl": str_col(row, "adb_url"),
                "wikiUrl": str_col(row, "wiki_url"),
                "summary": summary,
                "summaryTruncated": summary_truncated
            }));
        }
    }

    if briefs.is_empty() {
        return Ok(json!({
            "found": false,
            "candidates": [],
            "attribution": ATTRIBUTION
        }));
    }
    if briefs.len() > 1 {
        let truncated = briefs.len() > 6;
        briefs.truncate(6);
        return Ok(json!({
            "found": false,
            "candidates": briefs,
            "candidatesTruncated": truncated,
            "attribution": ATTRIBUTION
        }));
    }

    let mut detail = first_detail.unwrap();
    if let Some(title) = detail.get("title").and_then(Value::as_str).map(str::to_owned) {
        if let Ok(mut cstmt) = conn.prepare(
            "SELECT c.category, z.zh FROM category c LEFT JOIN category_zh z ON z.en = c.category WHERE c.person_title = ? LIMIT 30",
        ) {
            if let Ok(crows) = cstmt.query_map([title], |r| {
                let en: String = r.get(0)?;
                let zh: Option<String> = r.get(1)?;
                Ok(json!({ "en": en, "zh": zh.unwrap_or_default() }))
            }) {
                let cats: Vec<Value> = crows.filter_map(Result::ok).collect();
                if let Some(obj) = detail.as_object_mut() {
                    obj.insert("categories".into(), Value::Array(cats));
                }
            }
        }
    }

    Ok(enforce_byte_budget(detail, DEFAULT_COMPACT_MAX_BYTES))
}
