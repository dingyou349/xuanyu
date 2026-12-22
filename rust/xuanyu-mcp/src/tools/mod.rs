//! MCP tool registry, standard tool annotations, and unified dispatcher.

pub mod archive;
pub mod calendar;
pub mod celebrity;
pub mod chart;
pub mod dianji;
pub mod xuanshi;

use serde_json::{json, Value};

use crate::protocol::ServerContext;

fn attach_annotations(mut tool: Value, read_only: bool) -> Value {
    let name = tool
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_owned();
    let is_write = name == "archive_save";
    let annotations = if is_write {
        json!({
            "readOnlyHint": false,
            "destructiveHint": false,
            "idempotentHint": false,
            "openWorldHint": false
        })
    } else {
        json!({
            "readOnlyHint": true,
            "destructiveHint": false,
            "idempotentHint": true,
            "openWorldHint": false
        })
    };
    if let Some(obj) = tool.as_object_mut() {
        obj.insert("annotations".into(), annotations);
        if is_write && read_only {
            if let Some(desc) = obj.get("description").and_then(Value::as_str) {
                obj.insert(
                    "description".into(),
                    Value::String(format!("[当前处于 --read-only 只读模式，写入已禁用] {desc}")),
                );
            }
        }
    }
    tool
}

pub fn list_tool_definitions(read_only: bool) -> Value {
    let mut defs = Vec::new();
    defs.extend(chart::definitions());
    defs.extend(calendar::definitions());
    defs.extend(dianji::definitions());
    defs.extend(xuanshi::definitions());
    defs.extend(celebrity::definitions());
    defs.extend(archive::definitions());
    Value::Array(
        defs.into_iter()
            .map(|t| attach_annotations(t, read_only))
            .collect(),
    )
}

pub fn ok_json(value: Value) -> Value {
    let text = serde_json::to_string_pretty(&value).unwrap_or_else(|_| value.to_string());
    let structured = if value.is_object() {
        value
    } else {
        json!({ "data": value })
    };
    json!({
        "content": [{ "type": "text", "text": text }],
        "structuredContent": structured,
        "isError": false
    })
}

pub fn err_text(message: impl Into<String>) -> Value {
    json!({
        "content": [{ "type": "text", "text": message.into() }],
        "isError": true
    })
}

pub async fn call_tool_raw(ctx: &ServerContext, name: &str, args: Value) -> Result<Value, String> {
    match name {
        // Chart & predictive calculation
        "chart_list_techniques" => chart::list_techniques(&args),
        "chart_calculate" => chart::calculate(&args).await,
        "chart_calculate_batch" => chart::calculate_batch(&args).await,
        "chart_predict_native" => chart::predict_native(&args).await,
        // Calendar & solar terms
        "calendar_query" => calendar::query(&args).await,
        "calendar_jieqi" => calendar::jieqi(&args).await,
        // DianJi classical library
        "dianji_catalog" => dianji::catalog(&args).await,
        "dianji_search" => dianji::search(&args).await,
        "dianji_book" => dianji::book(&args).await,
        "dianji_chapter" => dianji::chapter(&args).await,
        // XuanShi history library
        "xuanshi_summary" => xuanshi::summary().await,
        "xuanshi_search" => xuanshi::search(&args).await,
        "xuanshi_query" => xuanshi::query(&args).await,
        // Astro-Databank offline celebrity library
        "celebrity_search" => celebrity::search(ctx, &args).await,
        "celebrity_get" => celebrity::get(ctx, &args).await,
        // Local archives & birth profiles
        "archive_list" => archive::list(ctx, &args).await,
        "archive_get" => archive::get(ctx, &args).await,
        "archive_save" => archive::save(ctx, &args).await,
        "profile_list" => archive::list_profiles(ctx).await,
        other => Err(format!(
            "未知工具 `{other}`。可调用 `tools/list` 或 `xuanyu-mcp tools` 查看玄语提供的全部工具。"
        )),
    }
}

pub async fn call_tool(ctx: &ServerContext, name: &str, args: Value) -> Value {
    match call_tool_raw(ctx, name, args).await {
        Ok(value) => ok_json(value),
        Err(msg) => err_text(msg),
    }
}
