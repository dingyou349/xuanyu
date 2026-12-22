//! Local archive & birth profile tools sharing SQLite (`xuanyu.db`) with the desktop app.

use serde_json::{json, Map, Value};
use xuanyu_service::storage::archives::ArchiveListQuery;

use crate::compact::{enforce_byte_budget, shape_chart_result, DetailMode, DEFAULT_COMPACT_MAX_BYTES};
use crate::protocol::ServerContext;
use crate::tools::chart::{
    normalize_date, normalize_gender, normalize_kind, normalize_time, normalize_zone,
};

pub fn definitions() -> Vec<Value> {
    vec![
        json!({
            "name": "archive_list",
            "description": "查询本机玄语档案库中的命盘与事盘记录（与玄语桌面客户端共享本地 SQLite）。返回摘要列表（不含完整盘面明细），可按关键词、技法、分组、标签筛选。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "search": { "type": "string", "description": "按名称、备注或技法模糊搜索" },
                    "kind": { "type": "string", "description": "按技法筛选（如 bazi, ziwei, astrology, qimen）" },
                    "record_type": { "type": "string", "enum": ["chart", "case"], "description": "档案类型：chart（命盘）或 case（事盘）" },
                    "group": { "type": "string", "description": "按分组名筛选" },
                    "tags": { "type": "array", "items": { "type": "string" }, "description": "按标签筛选（需同时包含）" },
                    "pinned": { "type": "boolean", "description": "仅看置顶/非置顶" },
                    "trash": { "type": "boolean", "description": "是否查看回收站（默认 false）" },
                    "limit": { "type": "integer", "description": "返回条数（默认 20，最大 100）" },
                    "offset": { "type": "integer", "description": "分页偏移（默认 0）" }
                },
                "additionalProperties": false
            }
        }),
        json!({
            "name": "archive_get",
            "description": "按档案 ID 读取本机玄语档案的详细内容（包括备注、排盘参数与盘面结果）。默认返回 compact 精简盘面。",
            "inputSchema": {
                "type": "object",
                "required": ["id"],
                "properties": {
                    "id": { "type": "string", "description": "档案 UUID（通过 archive_list 获取）" },
                    "detail": {
                        "type": "string",
                        "enum": ["compact", "full"],
                        "description": "盘面粒度：compact（默认）或 full"
                    }
                },
                "additionalProperties": false
            }
        }),
        json!({
            "name": "archive_save",
            "description": "将排盘结果新增保存到本机玄语档案库（保存后可在玄语桌面客户端直接查看与复盘）。只需提供 name、kind 与排盘时间地点参数，本工具自动用原生 Rust 引擎实算完整结果后规范入库；不会修改或删除任何现有档案。",
            "inputSchema": {
                "type": "object",
                "required": ["name", "kind", "date"],
                "properties": {
                    "name": { "type": "string", "description": "档案标题（1~80 字，如 张三·八字命盘）" },
                    "kind": { "type": "string", "description": "主排盘技法 kind（如 bazi, ziwei, astrology, qimen）" },
                    "date": { "type": "string", "description": "公历日期 YYYY-MM-DD" },
                    "time": { "type": "string", "description": "时间 HH:MM:SS（默认 12:00:00）" },
                    "zone": { "type": "string", "description": "时区 ±HH:MM（默认 +08:00）" },
                    "latitude": { "type": "number", "description": "纬度（默认 39.9042）" },
                    "longitude": { "type": "number", "description": "经度（默认 116.4074）" },
                    "gender": { "type": "string", "enum": ["male", "female", "男", "女"], "description": "性别（默认 male）" },
                    "hsys": { "type": "integer", "description": "宫位制（默认 0）" },
                    "zodiacal": { "type": "integer", "enum": [0, 1], "description": "黄道制（默认 0）" },
                    "options": { "type": "object", "description": "可选技法专属选项" },
                    "record_type": { "type": "string", "enum": ["chart", "case"], "description": "档案类型（默认 chart）" },
                    "notes": { "type": "string", "description": "文字批注或背景说明（可选）" },
                    "tags": { "type": "array", "items": { "type": "string" }, "description": "标签数组（可选）" },
                    "group": { "type": "string", "description": "分组名称（可选）" },
                    "pinned": { "type": "boolean", "description": "是否置顶（默认 false）" },
                    "client_save_id": { "type": "string", "description": "可选幂等保存 ID，防止重复入库" }
                },
                "additionalProperties": false
            }
        }),
        json!({
            "name": "profile_list",
            "description": "列出本机玄语保存的常用生辰资料（如“我的命盘”及亲友出生时间地点），便于用户直接按称呼排盘而无需重复输入生辰。",
            "inputSchema": {
                "type": "object",
                "properties": {},
                "additionalProperties": false
            }
        }),
    ]
}

fn require_storage(ctx: &ServerContext) -> Result<&xuanyu_service::storage::Storage, String> {
    ctx.storage.as_ref().ok_or_else(|| {
        format!(
            "本机档案库不可用（路径：{}）。请先检查 `xuanyu-mcp doctor` 或确认 XUANYU_DATA_DIR 权限。",
            ctx.paths.archive_db.display()
        )
    })
}

pub async fn list(ctx: &ServerContext, args: &Value) -> Result<Value, String> {
    let storage = require_storage(ctx)?;
    let tags = args
        .get("tags")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(Value::as_str)
                .map(str::to_owned)
                .collect()
        })
        .unwrap_or_default();

    let query = ArchiveListQuery {
        search: args
            .get("search")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_owned(),
        record_type: args
            .get("record_type")
            .and_then(Value::as_str)
            .map(str::to_owned),
        kind: args
            .get("kind")
            .and_then(Value::as_str)
            .map(normalize_kind)
            .map(str::to_owned),
        trash: args.get("trash").and_then(Value::as_bool).unwrap_or(false),
        tags,
        group: args.get("group").and_then(Value::as_str).map(str::to_owned),
        pinned: args.get("pinned").and_then(Value::as_bool),
        limit: args
            .get("limit")
            .and_then(Value::as_i64)
            .unwrap_or(20)
            .clamp(1, 100),
        offset: args.get("offset").and_then(Value::as_i64).unwrap_or(0).max(0),
    };

    let (items, total) = storage
        .list_archives(&query)
        .await
        .map_err(|e| format!("查询档案列表失败: {e}"))?;

    Ok(enforce_byte_budget(
        json!({
            "dbPath": ctx.paths.archive_db.display().to_string(),
            "total": total,
            "returned": items.len(),
            "items": items
        }),
        DEFAULT_COMPACT_MAX_BYTES,
    ))
}

pub async fn get(ctx: &ServerContext, args: &Value) -> Result<Value, String> {
    let storage = require_storage(ctx)?;
    let id = args
        .get("id")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or("缺少必填参数 `id`")?;
    let detail = DetailMode::from_arg(args.get("detail").and_then(Value::as_str));

    let mut record = storage
        .get_archive(id)
        .await
        .map_err(|e| format!("读取档案 `{id}` 失败: {e}"))?;

    let kind = record
        .get("kind")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_owned();
    if let Some(chart_obj) = record.get_mut("chart").and_then(Value::as_object_mut) {
        if let Some(res) = chart_obj.remove("result") {
            let shaped = shape_chart_result(&kind, res, detail);
            chart_obj.insert("result".into(), shaped);
        }
    }

    Ok(enforce_byte_budget(record, detail.byte_budget()))
}

pub async fn save(ctx: &ServerContext, args: &Value) -> Result<Value, String> {
    if ctx.read_only {
        return Err("当前 xuanyu-mcp 以严格只读模式（--read-only）启动，已禁用 archive_save 写入操作。".to_owned());
    }
    let storage = require_storage(ctx)?;

    let name = args
        .get("name")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or("缺少必填参数 `name`（档案名称）")?
        .to_owned();
    let raw_kind = args
        .get("kind")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or("缺少必填参数 `kind`")?;
    let kind = normalize_kind(raw_kind).to_owned();
    let raw_date = args
        .get("date")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or("缺少必填参数 `date`")?;

    let mut calc_params = Map::new();
    calc_params.insert("date".into(), json!(normalize_date(raw_date)));
    calc_params.insert(
        "time".into(),
        json!(normalize_time(args.get("time").and_then(Value::as_str))),
    );
    calc_params.insert(
        "zone".into(),
        json!(normalize_zone(args.get("zone").and_then(Value::as_str))),
    );
    calc_params.insert(
        "latitude".into(),
        json!(args.get("latitude").and_then(Value::as_f64).unwrap_or(39.9042)),
    );
    calc_params.insert(
        "longitude".into(),
        json!(args.get("longitude").and_then(Value::as_f64).unwrap_or(116.4074)),
    );
    calc_params.insert(
        "gender".into(),
        json!(normalize_gender(args.get("gender").and_then(Value::as_str))),
    );
    calc_params.insert(
        "hsys".into(),
        json!(args.get("hsys").and_then(Value::as_i64).unwrap_or(0)),
    );
    calc_params.insert(
        "zodiacal".into(),
        json!(args.get("zodiacal").and_then(Value::as_i64).unwrap_or(0)),
    );
    if let Some(opts) = args.get("options") {
        if opts.is_object() {
            calc_params.insert("options".into(), opts.clone());
        }
    }

    let calc_req = json!({
        "kind": kind,
        "name": name,
        "params": Value::Object(calc_params)
    });

    // Compute authoritative full chart envelope so desktop app opens the saved archive seamlessly.
    let (status, chart_envelope) =
        tokio::task::spawn_blocking(move || xuanyu_service::calculate(&calc_req))
            .await
            .map_err(|e| format!("保存前排盘计算异常: {e}"))?;

    if status != 200 {
        let msg = chart_envelope
            .get("message")
            .and_then(Value::as_str)
            .unwrap_or("参数校验未通过");
        return Err(format!("排盘失败，未写入档案（HTTP {status}）：{msg}"));
    }

    let mut payload = Map::new();
    payload.insert("name".into(), json!(name));
    payload.insert("kind".into(), json!(kind));
    payload.insert(
        "recordType".into(),
        json!(args
            .get("record_type")
            .and_then(Value::as_str)
            .unwrap_or("chart")),
    );
    payload.insert(
        "notes".into(),
        json!(args.get("notes").and_then(Value::as_str).unwrap_or("")),
    );
    payload.insert(
        "group".into(),
        json!(args.get("group").and_then(Value::as_str).unwrap_or("")),
    );
    payload.insert(
        "pinned".into(),
        json!(args.get("pinned").and_then(Value::as_bool).unwrap_or(false)),
    );
    if let Some(tags) = args.get("tags") {
        payload.insert("tags".into(), tags.clone());
    }
    if let Some(cid) = args.get("client_save_id").and_then(Value::as_str) {
        payload.insert("clientSaveId".into(), json!(cid));
    }
    payload.insert("chart".into(), chart_envelope);

    let saved = storage
        .create_archive(&Value::Object(payload))
        .await
        .map_err(|e| format!("保存档案失败: {e}"))?;

    Ok(json!({
        "saved": true,
        "id": saved.get("id").cloned().unwrap_or(Value::Null),
        "name": saved.get("name").cloned().unwrap_or(Value::Null),
        "kind": saved.get("kind").cloned().unwrap_or(Value::Null),
        "recordType": saved.get("recordType").cloned().unwrap_or(Value::Null),
        "createdAt": saved.get("createdAt").cloned().unwrap_or(Value::Null),
        "dbPath": ctx.paths.archive_db.display().to_string()
    }))
}

pub async fn list_profiles(ctx: &ServerContext) -> Result<Value, String> {
    let storage = require_storage(ctx)?;
    let profiles = storage
        .list_profiles()
        .await
        .map_err(|e| format!("读取生辰资料失败: {e}"))?;
    Ok(enforce_byte_budget(
        json!({
            "count": profiles.len(),
            "profiles": profiles
        }),
        DEFAULT_COMPACT_MAX_BYTES,
    ))
}
