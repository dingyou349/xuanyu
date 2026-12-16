//! 中国玄学史 Rust 后端：所有结果来自只读的公开层和编辑层数据库。

mod celestial;
mod db;
mod editorial;
mod fmt;
mod omen;
mod params;
mod period;
mod queries;
mod search;
mod summary;
mod textquery;

use serde_json::Value;

/// 核心事件排序比较规则（真实上游排序规则的 1:1 实现，无任何数据本身）：
/// ORDER BY CASE tradition WHEN '正史' THEN 0 ELSE 1 END, history, volume_no, event_id
pub fn compare_events(a: &Value, b: &Value) -> std::cmp::Ordering {
    let trad_a = if a["tradition"].as_str().unwrap_or("正史") == "正史" {
        0
    } else {
        1
    };
    let trad_b = if b["tradition"].as_str().unwrap_or("正史") == "正史" {
        0
    } else {
        1
    };
    if trad_a != trad_b {
        return trad_a.cmp(&trad_b);
    }

    let hist_a = a["history"].as_str().unwrap_or("");
    let hist_b = b["history"].as_str().unwrap_or("");
    if hist_a != hist_b {
        return hist_a.cmp(hist_b);
    }

    let vol_a = a["volume_no"].to_string();
    let vol_b = b["volume_no"].to_string();
    if vol_a != vol_b {
        return vol_a.cmp(&vol_b);
    }

    let id_a = a["event_id"].as_str().unwrap_or("");
    let id_b = b["event_id"].as_str().unwrap_or("");
    id_a.cmp(id_b)
}

/// 明确报告不可用的计算或未知 action，不返回伪成功信封。
fn xuanshi_unavailable(action: &str, detail: &str) -> String {
    format!(
        "玄学史 Rust 原生后端暂不可用：action `{action}` {detail}（not available；拒绝以编造数据冒充真实结果）"
    )
}

/// 处理中国玄学史核心 RPC 分发。
///
/// 名称兼容服务端的下划线和客户端的连字符；数据缺失或查询失败向调用方报错。
pub fn handle_xuanshi_rpc(action: &str, payload: &Value) -> Result<Value, String> {
    if !payload.is_object() {
        return Err("玄学史请求必须是 JSON 对象".to_owned());
    }
    textquery::validate(payload)?;
    let norm = action.replace('-', "_");
    match norm.as_str() {
        "summary" => summary::handle(),
        "events" | "event" | "map" | "persons_graph" | "timeline" | "facets" | "events_meta" => {
            queries::handle(&norm, payload)
        }
        "celestial"
        | "celestial_event"
        | "microchronology"
        | "decade_omens"
        | "celestial_term_profile" => celestial::handle(&norm, payload),
        "figures" | "figure" | "techniques" | "technique" | "celestial_terms"
        | "celestial_term" | "dynasties" | "dynasty" | "stories" | "story" | "channels" => {
            editorial::handle(&norm, payload)
        }
        "search" => search::handle(payload),
        "daily" => editorial::resolve_daily(payload),
        _ => Err(xuanshi_unavailable(&norm, "未知 action")),
    }
}

/// 处理星盘及技法算力 Envelope RPC。
///
/// 严禁造假契约：曾经的 calc|chart 分支会回吐一个没有盘面的"成功"信封
/// （只有 chartId 与引擎标记），allowedcharts 分支则宣称十种盘式全部可用——
/// 二者均已删除。真正的原生排盘由 lib.rs 的 chart_rpc 按技法路由到各引擎；
/// 其余 action 在此一律 fail-closed，不产生任何伪盘面。
pub fn handle_chart_rpc(action: &str, _payload: &Value) -> Result<Value, String> {
    Err(xuanshi_unavailable(
        action,
        "未实现该 action：本模块不提供排盘计算，请使用已接入的原生排盘引擎通道",
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// 结果来自参考服务对其原始 SQLite 数据库的实测；不可用时应返回错误。
    #[test]
    fn reference_summary_uses_both_real_databases() {
        let result = handle_xuanshi_rpc("summary", &json!({})).unwrap();
        assert_eq!(result["counts"]["map_points"], 48);
        assert_eq!(result["counts"]["person_nodes"], 2243);
        assert_eq!(result["editorial"]["figures_total"], 3450);
        assert_eq!(
            result["event_facets"]["histories"]
                .as_array()
                .unwrap()
                .len(),
            177
        );
        assert_eq!(result["period_macros"].as_array().unwrap().len(), 23);
        assert_eq!(result["omen_labels"].as_array().unwrap().len(), 14);
        assert_eq!(
            result["health"],
            json!({"public_data_exists": true, "editorial_exists": true})
        );
        assert!(result["celestial_summary"].is_object());
    }

    #[test]
    fn reference_search_returns_ranked_event_cards() {
        let result = handle_xuanshi_rpc("search", &json!({"q": "诸葛亮", "limit": 2})).unwrap();
        let items = result.as_array().unwrap();
        assert_eq!(items.len(), 2);
        assert_eq!(items[0]["event_id"], "SANGUO-NET-008");
        assert_eq!(items[1]["event_id"], "SANGUO-040");
        assert_eq!(items[1]["paragraph_no"], 35);
        assert!(items[0]["modern_text"].as_str().unwrap().contains("诸葛亮"));
        assert_eq!(
            handle_xuanshi_rpc("search", &json!({"q": "  "})).unwrap(),
            json!([])
        );
    }

    #[test]
    fn reference_daily_falls_back_to_latest_for_unknown_date() {
        let result = handle_xuanshi_rpc("daily", &json!({"date_key": "2000-01-01"})).unwrap();
        assert_eq!(result["date_key"], "2026-06-01");
        assert_eq!(result["pick_kind"], "dynasty_term");
        assert!(result["target"].is_null());
    }

    #[test]
    fn rpc_rejects_non_object_payloads() {
        // The core API takes a Value explicitly. A caller that wants default
        // parameters must pass {}, while JSON null is an invalid payload.
        for payload in [json!(null), json!(false), json!(42), json!("invalid"), json!([])] {
            let result = handle_xuanshi_rpc("search", &payload);
            assert!(result.is_err(), "non-object payload {payload} returned {result:?}");
        }
        assert_eq!(handle_xuanshi_rpc("search", &json!({})).unwrap(), json!([]));
    }

    #[test]
    fn unknown_xuanshi_action_is_an_error() {
        assert!(handle_xuanshi_rpc("not-an-action", &json!({})).is_err());
    }

    /// chart_rpc 的 calc|chart 分支曾经回吐没有盘面的伪成功信封，
    /// allowedcharts 分支曾经宣称十种盘式全部可用。二者都必须 fail-closed。
    #[test]
    fn chart_rpc_never_returns_fake_envelopes() {
        for action in ["calc", "chart", "allowedcharts", "unknown-action"] {
            match handle_chart_rpc(action, &json!({"kind": "bazi", "params": {}})) {
                Ok(v) => {
                    panic!("chart_rpc action `{action}` 必须返回错误而不是伪成功信封，实际返回 {v}")
                }
                Err(e) => assert!(!e.is_empty()),
            }
        }
    }

    /// 编造数据不得残留：源码中不得再出现写死的 counts / 朝代 facets / daily 精选字面量。
    /// 用 concat! 拼接检查串，避免测试自身把这串字面量写回被检查的源码。
    #[test]
    fn fabricated_literals_are_removed_from_source() {
        let source = include_str!("xuanshi.rs");
        let banned: [&str; 8] = [
            concat!("792", "1"),
            concat!("2719", "6"),
            concat!("16", "66"),
            concat!("625", "5"),
            concat!("2669", "7"),
            concat!("丙午年九月", "初一"),
            concat!("太史公论", "天官书"),
            concat!("isNative", "Rust"),
        ];
        for item in banned {
            assert!(
                !source.contains(item),
                "xuanshi.rs 中仍有编造数据字面量残留（{item}）"
            );
        }
    }
}
