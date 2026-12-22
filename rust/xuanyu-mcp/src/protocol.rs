//! MCP (2025-11-25 / 2025-06-18 / 2025-03-26 / 2024-11-05) JSON-RPC 2.0 over stdio.
//!
//! Strictly writes ONLY valid JSON-RPC frames to stdout. All diagnostics go to stderr.
//! Supports both newline-delimited JSON (standard MCP stdio) and `Content-Length:` framing.

use std::io::{self, BufRead, Write};
use std::sync::Arc;

use serde_json::{json, Value};

use crate::paths::ResolvedPaths;
use crate::{prompts, resources, tools};

pub const PROTOCOL_VERSION: &str = "2025-11-25";
const SUPPORTED_VERSIONS: &[&str] = &["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

const SERVER_INSTRUCTIONS: &str = "你是玄语（Xuanyu）本地离线排盘、术数典籍、中国玄学史、名人星盘库与本地档案 MCP 服务。\
凡涉及四柱八字、紫微斗数、西方占星、合盘/推运、奇门遁甲、大六壬、太乙、六爻、印占、七政四余、金口诀、易数、塔罗、风水、农历节气/真太阳时、典籍引文、玄学史考据、名人出生星盘或用户本地档案查询时，必须调用本服务工具获取精确结果，严禁心算干支星位或编造古籍原文。\
排盘默认返回精简完整数据（detail=compact）；仅在需要完整底层明细时传 detail=full。";

#[derive(Clone)]
pub struct ServerContext {
    pub paths: Arc<ResolvedPaths>,
    pub storage: Option<xuanyu_service::storage::Storage>,
    pub read_only: bool,
}

impl ServerContext {
    pub async fn initialize(paths: ResolvedPaths, read_only: bool) -> Self {
        let storage = match xuanyu_service::storage::Storage::open_at(paths.archive_db.clone()).await
        {
            Ok(store) => Some(store),
            Err(err) => {
                eprintln!(
                    "[xuanyu-mcp] 警告：本机档案库未能打开（{}），排盘/典籍/玄学史/名人库功能不受影响",
                    err
                );
                None
            }
        };
        Self {
            paths: Arc::new(paths),
            storage,
            read_only,
        }
    }

    pub fn with_storage(
        paths: ResolvedPaths,
        storage: Option<xuanyu_service::storage::Storage>,
        read_only: bool,
    ) -> Self {
        Self {
            paths: Arc::new(paths),
            storage,
            read_only,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Framing {
    LineDelimited,
    ContentLength,
}

/// Read one JSON-RPC message from a buffered reader, auto-detecting line-delimited
/// JSON versus LSP-style `Content-Length` framing.
pub fn read_frame<R: BufRead>(reader: &mut R) -> io::Result<Option<(String, Framing)>> {
    loop {
        let mut line = String::new();
        let n = reader.read_line(&mut line)?;
        if n == 0 {
            return Ok(None);
        }
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        if trimmed.starts_with('{') || trimmed.starts_with('[') {
            return Ok(Some((trimmed.to_owned(), Framing::LineDelimited)));
        }
        if let Some(len_str) = strip_header_ci(trimmed, "content-length:") {
            let content_len: usize = len_str.trim().parse().map_err(|_| {
                io::Error::new(io::ErrorKind::InvalidData, "invalid Content-Length header")
            })?;
            loop {
                let mut hdr = String::new();
                let h = reader.read_line(&mut hdr)?;
                if h == 0 || hdr.trim().is_empty() {
                    break;
                }
            }
            let mut buf = vec![0u8; content_len];
            reader.read_exact(&mut buf)?;
            let body = String::from_utf8(buf).map_err(|_| {
                io::Error::new(io::ErrorKind::InvalidData, "non-UTF8 Content-Length body")
            })?;
            return Ok(Some((body, Framing::ContentLength)));
        }
        return Ok(Some((trimmed.to_owned(), Framing::LineDelimited)));
    }
}

fn strip_header_ci<'a>(line: &'a str, prefix_lower: &str) -> Option<&'a str> {
    if line.len() >= prefix_lower.len()
        && line[..prefix_lower.len()].eq_ignore_ascii_case(prefix_lower)
    {
        Some(&line[prefix_lower.len()..])
    } else {
        None
    }
}

pub fn write_frame<W: Write>(writer: &mut W, payload: &Value, framing: Framing) -> io::Result<()> {
    let text = serde_json::to_string(payload)
        .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
    match framing {
        Framing::LineDelimited => {
            writer.write_all(text.as_bytes())?;
            writer.write_all(b"\n")?;
        }
        Framing::ContentLength => {
            let header = format!("Content-Length: {}\r\n\r\n", text.len());
            writer.write_all(header.as_bytes())?;
            writer.write_all(text.as_bytes())?;
        }
    }
    writer.flush()
}

pub fn jsonrpc_result(id: Value, result: Value) -> Value {
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "result": result
    })
}

pub fn jsonrpc_error(
    id: Value,
    code: i64,
    message: impl Into<String>,
    data: Option<Value>,
) -> Value {
    let mut err = serde_json::Map::new();
    err.insert("code".into(), json!(code));
    err.insert("message".into(), Value::String(message.into()));
    if let Some(d) = data {
        err.insert("data".into(), d);
    }
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "error": Value::Object(err)
    })
}

/// Handle a single decoded JSON-RPC request value.
pub async fn dispatch_message(ctx: &ServerContext, raw: &str) -> Option<Value> {
    let msg: Value = match serde_json::from_str(raw) {
        Ok(v) => v,
        Err(err) => {
            return Some(jsonrpc_error(
                Value::Null,
                -32700,
                format!("Parse error: {err}"),
                None,
            ));
        }
    };

    let Some(obj) = msg.as_object() else {
        return Some(jsonrpc_error(
            Value::Null,
            -32600,
            "Invalid Request: expected JSON object",
            None,
        ));
    };

    let id = obj.get("id").cloned();
    let method = match obj.get("method").and_then(Value::as_str) {
        Some(m) => m,
        None => {
            return id.map(|req_id| {
                jsonrpc_error(req_id, -32600, "Invalid Request: missing method", None)
            });
        }
    };

    let params = obj.get("params").cloned().unwrap_or_else(|| json!({}));

    let Some(req_id) = id else {
        return None;
    };

    match method {
        "initialize" => {
            let requested = params
                .get("protocolVersion")
                .and_then(Value::as_str)
                .unwrap_or(PROTOCOL_VERSION);
            let negotiated = if SUPPORTED_VERSIONS.contains(&requested) {
                requested
            } else {
                PROTOCOL_VERSION
            };
            Some(jsonrpc_result(
                req_id,
                json!({
                    "protocolVersion": negotiated,
                    "capabilities": {
                        "tools": { "listChanged": false },
                        "resources": { "subscribe": false, "listChanged": false },
                        "prompts": { "listChanged": false }
                    },
                    "serverInfo": {
                        "name": "xuanyu-mcp",
                        "title": "玄语本地离线排盘与古籍引擎",
                        "version": env!("CARGO_PKG_VERSION")
                    },
                    "instructions": SERVER_INSTRUCTIONS,
                    "_meta": {
                        "xuanyu": {
                            "readOnly": ctx.read_only,
                            "mcpAppsReserved": true
                        }
                    }
                }),
            ))
        }
        "ping" => Some(jsonrpc_result(req_id, json!({}))),
        "tools/list" => Some(jsonrpc_result(
            req_id,
            json!({ "tools": tools::list_tool_definitions(ctx.read_only) }),
        )),
        "tools/call" => {
            let Some(name) = params.get("name").and_then(Value::as_str) else {
                return Some(jsonrpc_error(
                    req_id,
                    -32602,
                    "Invalid params: tools/call requires string field `name`",
                    None,
                ));
            };
            let arguments = params
                .get("arguments")
                .cloned()
                .unwrap_or_else(|| json!({}));
            if !arguments.is_object() {
                return Some(jsonrpc_error(
                    req_id,
                    -32602,
                    "Invalid params: `arguments` must be a JSON object",
                    None,
                ));
            }
            let result = tools::call_tool(ctx, name, arguments).await;
            Some(jsonrpc_result(req_id, result))
        }
        "resources/list" => Some(jsonrpc_result(
            req_id,
            json!({ "resources": resources::list_resources() }),
        )),
        "resources/templates/list" => Some(jsonrpc_result(
            req_id,
            json!({ "resourceTemplates": [] }),
        )),
        "resources/read" => {
            let Some(uri) = params.get("uri").and_then(Value::as_str) else {
                return Some(jsonrpc_error(
                    req_id,
                    -32602,
                    "Invalid params: resources/read requires string field `uri`",
                    None,
                ));
            };
            match resources::read_resource(ctx, uri).await {
                Ok(contents) => Some(jsonrpc_result(req_id, json!({ "contents": contents }))),
                Err(msg) => Some(jsonrpc_error(req_id, -32002, msg, None)),
            }
        }
        "prompts/list" => Some(jsonrpc_result(
            req_id,
            json!({ "prompts": prompts::list_prompts() }),
        )),
        "prompts/get" => {
            let Some(name) = params.get("name").and_then(Value::as_str) else {
                return Some(jsonrpc_error(
                    req_id,
                    -32602,
                    "Invalid params: prompts/get requires string field `name`",
                    None,
                ));
            };
            let arguments = params
                .get("arguments")
                .cloned()
                .unwrap_or_else(|| json!({}));
            match prompts::get_prompt(name, &arguments) {
                Ok(prompt) => Some(jsonrpc_result(req_id, prompt)),
                Err(msg) => Some(jsonrpc_error(req_id, -32602, msg, None)),
            }
        }
        other => Some(jsonrpc_error(
            req_id,
            -32601,
            format!("Method not found: {other}"),
            None,
        )),
    }
}

/// Run the blocking stdio read loop on the current Tokio runtime.
pub async fn serve_stdio(ctx: ServerContext) -> Result<(), String> {
    let stdin = io::stdin();
    let stdout = io::stdout();
    let mut reader = io::BufReader::new(stdin.lock());
    let mut writer = io::BufWriter::new(stdout.lock());

    loop {
        let frame = match read_frame(&mut reader) {
            Ok(Some(f)) => f,
            Ok(None) => break,
            Err(err) => {
                eprintln!("[xuanyu-mcp] 读取 stdin 失败: {err}");
                break;
            }
        };
        let (raw, framing) = frame;
        if let Some(response) = dispatch_message(&ctx, &raw).await {
            if let Err(err) = write_frame(&mut writer, &response, framing) {
                if err.kind() == io::ErrorKind::BrokenPipe {
                    break;
                }
                return Err(format!("写入 stdout 失败: {err}"));
            }
        }
    }
    Ok(())
}
