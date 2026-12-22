//! Calendar, true solar time, lunar date, and 24 solar terms tools.

use serde_json::{json, Value};

use crate::compact::{enforce_byte_budget, DetailMode};
use crate::tools::chart::{normalize_date, normalize_time, normalize_zone};

pub fn definitions() -> Vec<Value> {
    vec![
        json!({
            "name": "calendar_query",
            "description": "查询精确农历、公历互转、四柱干支、真太阳时、儒略日与月历信息（离线高精度历算）。mode=\"day\" 查单日详历，mode=\"month\" 查整月历法。",
            "inputSchema": {
                "type": "object",
                "required": ["date"],
                "properties": {
                    "mode": {
                        "type": "string",
                        "enum": ["day", "month"],
                        "description": "查询模式：day（单日详历与真太阳时，默认）或 month（整月日历）"
                    },
                    "date": {
                        "type": "string",
                        "description": "公历日期，格式 YYYY-MM-DD"
                    },
                    "time": {
                        "type": "string",
                        "description": "时间 HH:MM:SS（省略默认 12:00:00）"
                    },
                    "zone": {
                        "type": "string",
                        "description": "时区 ±HH:MM（省略默认 +08:00）"
                    },
                    "latitude": {
                        "type": "number",
                        "description": "纬度（默认 39.9042）"
                    },
                    "longitude": {
                        "type": "number",
                        "description": "经度（默认 116.4074，影响真太阳时）"
                    }
                },
                "additionalProperties": false
            }
        }),
        json!({
            "name": "calendar_jieqi",
            "description": "使用 Swiss Ephemeris 精算指定年份全年二十四节气精确交节时刻（精确到秒，支持任意公历年份与时区）。",
            "inputSchema": {
                "type": "object",
                "required": ["year"],
                "properties": {
                    "year": {
                        "type": "integer",
                        "description": "公历年份（如 2026；历史公元前年份用负数，不含公元 0 年）"
                    },
                    "zone": {
                        "type": "string",
                        "description": "时区偏移 ±HH:MM（默认 +08:00）"
                    },
                    "latitude": {
                        "type": "number",
                        "description": "纬度（默认 39.9042）"
                    },
                    "longitude": {
                        "type": "number",
                        "description": "经度（默认 116.4074）"
                    },
                    "south": {
                        "type": "boolean",
                        "description": "是否按南半球节气对调（默认 false）"
                    }
                },
                "additionalProperties": false
            }
        }),
    ]
}

pub async fn query(args: &Value) -> Result<Value, String> {
    let mode = args
        .get("mode")
        .and_then(Value::as_str)
        .map(str::trim)
        .unwrap_or("day");
    let kind = match mode {
        "month" => "calendar",
        _ => "nongli",
    };

    let raw_date = args
        .get("date")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or("缺少必填参数 `date`（格式 YYYY-MM-DD）")?;
    let request = json!({
        "kind": kind,
        "name": "",
        "params": {
            "date": normalize_date(raw_date),
            "time": normalize_time(args.get("time").and_then(Value::as_str)),
            "zone": normalize_zone(args.get("zone").and_then(Value::as_str)),
            "latitude": args.get("latitude").and_then(Value::as_f64).unwrap_or(39.9042),
            "longitude": args.get("longitude").and_then(Value::as_f64).unwrap_or(116.4074),
            "gender": "male",
            "hsys": 0,
            "zodiacal": 0
        }
    });

    let (status, body) = tokio::task::spawn_blocking(move || xuanyu_service::calculate(&request))
        .await
        .map_err(|e| format!("历法计算任务异常: {e}"))?;

    if status != 200 {
        let msg = body
            .get("message")
            .and_then(Value::as_str)
            .unwrap_or("历法参数不正确");
        return Err(format!("历法查询失败（HTTP {status}）：{msg}"));
    }

    let result = enforce_byte_budget(
        body.get("result").cloned().unwrap_or(Value::Null),
        DetailMode::Compact.byte_budget(),
    );
    Ok(json!({
        "mode": mode,
        "params": body.get("params").cloned().unwrap_or(Value::Null),
        "result": result
    }))
}

pub async fn jieqi(args: &Value) -> Result<Value, String> {
    let year = args
        .get("year")
        .and_then(Value::as_i64)
        .ok_or("缺少必填整数参数 `year`（例如 2026）")?;
    if year == 0 {
        return Err("历史公历不含公元 0 年，请使用 -1 表示公元前 1 年".to_owned());
    }
    let zone = normalize_zone(args.get("zone").and_then(Value::as_str));
    let lat = args.get("latitude").and_then(Value::as_f64).unwrap_or(39.9042);
    let lon = args.get("longitude").and_then(Value::as_f64).unwrap_or(116.4074);
    let south = args.get("south").and_then(Value::as_bool).unwrap_or(false);

    let req = json!({
        "endpoint": "jieqi/24-real-swiss",
        "params": {
            "year": year,
            "zone": zone,
            "lat": xuanyu_contract::java_direction(lat, true),
            "lon": xuanyu_contract::java_direction(lon, false),
            "south": south
        }
    });

    let (status, body) = tokio::task::spawn_blocking(move || {
        xuanyu_contract::predictive_rpc::calculate(
            &req,
            xuanyu_contract::local_today_pub,
            || chrono::Utc::now().naive_utc(),
        )
    })
    .await
    .map_err(|e| format!("节气精算任务异常: {e}"))?;

    if status != 200 {
        let msg = body
            .get("message")
            .or_else(|| body.get("Result"))
            .and_then(Value::as_str)
            .unwrap_or("节气计算失败");
        return Err(format!("节气查询失败（HTTP {status}）：{msg}"));
    }

    Ok(enforce_byte_budget(body, DetailMode::Compact.byte_budget()))
}
