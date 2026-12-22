//! Read-only MCP Resources exposed by `xuanyu-mcp`.

use serde_json::{json, Value};

use crate::compact::{enforce_byte_budget, DEFAULT_COMPACT_MAX_BYTES};
use crate::protocol::ServerContext;

pub fn list_resources() -> Value {
    json!([
        {
            "uri": "xuanyu://techniques",
            "name": "玄语技法目录",
            "description": "全部 40 种核心契约排盘技法与常用扩展原生端点的参数规范清单",
            "mimeType": "application/json"
        },
        {
            "uri": "xuanyu://dianji/catalog",
            "name": "术数典籍馆总目",
            "description": "186+ 部术数古籍书目索引（书名、朝代、作者、分类、卷数）",
            "mimeType": "application/json"
        },
        {
            "uri": "xuanyu://xuanshi/summary",
            "name": "中国玄学史总览",
            "description": "正史/野史条目统计、人物与天象大典概览及可用检索维度",
            "mimeType": "application/json"
        },
        {
            "uri": "xuanyu://archives/recent",
            "name": "最近保存的命盘档案",
            "description": "本机玄语档案库中最近更新的 20 条档案摘要（不含完整盘面明细）",
            "mimeType": "application/json"
        }
    ])
}

pub async fn read_resource(ctx: &ServerContext, uri: &str) -> Result<Value, String> {
    let payload = match uri {
        "xuanyu://techniques" => crate::tools::chart::techniques_summary_value(),
        "xuanyu://dianji/catalog" => {
            let raw = tokio::task::spawn_blocking(|| {
                xuanyu_core::dianji::handle_dianji_rpc("catalog", &json!({}))
            })
            .await
            .map_err(|e| format!("读取典籍目录失败: {e}"))??;
            enforce_byte_budget(raw, DEFAULT_COMPACT_MAX_BYTES)
        }
        "xuanyu://xuanshi/summary" => {
            let raw = tokio::task::spawn_blocking(|| {
                xuanyu_core::xuanshi::handle_xuanshi_rpc("summary", &json!({}))
            })
            .await
            .map_err(|e| format!("读取玄学史总览失败: {e}"))??;
            enforce_byte_budget(raw, DEFAULT_COMPACT_MAX_BYTES)
        }
        "xuanyu://archives/recent" => {
            let Some(ref storage) = ctx.storage else {
                return Err("本机档案库当前不可用".to_owned());
            };
            let query = xuanyu_service::storage::archives::ArchiveListQuery {
                limit: 20,
                offset: 0,
                ..Default::default()
            };
            let (items, total) = storage
                .list_archives(&query)
                .await
                .map_err(|e| format!("读取最近档案失败: {e}"))?;
            json!({ "total": total, "items": items })
        }
        other => return Err(format!("未知资源 URI: {other}")),
    };

    let text = serde_json::to_string_pretty(&payload)
        .map_err(|e| format!("序列化资源失败: {e}"))?;
    Ok(json!([{
        "uri": uri,
        "mimeType": "application/json",
        "text": text
    }]))
}
