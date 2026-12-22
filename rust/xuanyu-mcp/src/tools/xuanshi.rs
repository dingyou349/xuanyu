//! XuanShi (中国玄学史) offline historical database MCP tools.

use serde_json::{json, Value};

use crate::compact::{enforce_byte_budget, DEFAULT_COMPACT_MAX_BYTES};

pub fn definitions() -> Vec<Value> {
    vec![
        json!({
            "name": "xuanshi_summary",
            "description": "获取中国玄学史总览（正史/野载条目统计、历史人物数、23 朝代分期、天象大典统计与数据健康状态）。",
            "inputSchema": {
                "type": "object",
                "properties": {},
                "additionalProperties": false
            }
        }),
        json!({
            "name": "xuanshi_search",
            "description": "检索中国玄学史中的正史玄学与野载玄学事件、历史术士人物、天象异变记载（离线本地库，含原文与白话译文）。",
            "inputSchema": {
                "type": "object",
                "required": ["q"],
                "properties": {
                    "q": {
                        "type": "string",
                        "description": "检索关键词（如 诸葛亮、荧惑守心、京房、郭璞、管辂、彗星）"
                    },
                    "limit": {
                        "type": "integer",
                        "description": "返回条数上限（默认 15，最大 40）"
                    }
                },
                "additionalProperties": false
            }
        }),
        json!({
            "name": "xuanshi_query",
            "description": "调用中国玄学史任意专题查询 action：events（事件筛选）、event（单条事件）、figures/figure（人物列传）、techniques/technique（词条百科）、dynasties/dynasty（朝代详情）、stories/story（故事专题）、celestial/celestial_event/microchronology/decade_omens/celestial_terms/celestial_term/celestial_term_profile（星象大典与天象微年表）、map（玄学地图）、persons_graph（人物关系）、timeline（朝代时间轴）、daily（每日一典）、facets（筛选维度）。",
            "inputSchema": {
                "type": "object",
                "required": ["action"],
                "properties": {
                    "action": {
                        "type": "string",
                        "description": "玄学史查询 action 名（如 events, figures, figure, stories, celestial, timeline, map, daily）"
                    },
                    "payload": {
                        "type": "object",
                        "description": "传给该 action 的筛选/ID 参数对象（省略默认 {}）"
                    }
                },
                "additionalProperties": false
            }
        }),
    ]
}

pub async fn summary() -> Result<Value, String> {
    let raw = tokio::task::spawn_blocking(|| {
        xuanyu_core::xuanshi::handle_xuanshi_rpc("summary", &json!({}))
    })
    .await
    .map_err(|e| format!("读取玄学史总览异常: {e}"))??;
    Ok(enforce_byte_budget(raw, DEFAULT_COMPACT_MAX_BYTES))
}

pub async fn search(args: &Value) -> Result<Value, String> {
    let q = args
        .get("q")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or("缺少检索关键词 `q`")?
        .to_owned();
    let limit = args
        .get("limit")
        .and_then(Value::as_i64)
        .unwrap_or(15)
        .clamp(1, 40);

    let raw = tokio::task::spawn_blocking(move || {
        xuanyu_core::xuanshi::handle_xuanshi_rpc("search", &json!({ "q": q, "limit": limit }))
    })
    .await
    .map_err(|e| format!("玄学史检索异常: {e}"))??;

    Ok(enforce_byte_budget(
        json!({
            "count": raw.as_array().map(Vec::len).unwrap_or(0),
            "items": raw
        }),
        DEFAULT_COMPACT_MAX_BYTES,
    ))
}

pub async fn query(args: &Value) -> Result<Value, String> {
    let action = args
        .get("action")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or("缺少必填参数 `action`")?
        .to_owned();
    let payload = args.get("payload").cloned().unwrap_or_else(|| json!({}));
    if !payload.is_object() {
        return Err("`payload` 必须是 JSON 对象".to_owned());
    }

    let action_copy = action.clone();
    let raw = tokio::task::spawn_blocking(move || {
        xuanyu_core::xuanshi::handle_xuanshi_rpc(&action, &payload)
    })
    .await
    .map_err(|e| format!("玄学史专题查询异常: {e}"))??;

    Ok(enforce_byte_budget(
        json!({
            "action": action_copy,
            "data": raw
        }),
        DEFAULT_COMPACT_MAX_BYTES,
    ))
}
