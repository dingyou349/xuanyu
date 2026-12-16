//! Final Java and Python eastern protocols. These names preserve the source
//! envelopes without changing the stricter workbench input and error contracts.
use serde_json::{json, Value};

pub(super) fn supported(endpoint: &str) -> bool {
    endpoint.strip_prefix("reference/").and_then(|tail| tail.split_once('/'))
        .is_some_and(|(language, action)| match language {
            "python" => matches!(action,
                "beiji/pan" | "chunzi/pan" | "fendjing/pan" | "geomancy/reading"
                | "jingjue/pan" | "jinkou/pan" | "nanji/pan" | "shaozi/pan"
                | "shenyishu/pan" | "taixuan/pan" | "taiyi/pan" | "tieban/pan"
                | "wangji/pan" | "wuzhao/pan" | "xianqin/pan" | "qizhengkin/pan"
                | "qimen/pan" | "cetian/pan" | "cetian/texts"
                | "qizhengelection/pan" | "qizhengelection/eclipses"
                | "qizhengelection/azimuthsearch"),
            "java" => matches!(action,
                "common/inversebazi" | "common/gong12" | "common/gong12gods"
                | "bazi/birth" | "bazi/direct" | "ziwei/birth" | "ziwei/luck"
                | "ziwei/rules" | "liureng/gods" | "liureng/runyear" | "qizheng/moira"),
            _ => false,
        })
}

fn python(action: &str, params: &Value) -> Value {
    let result = match action {
        "qimen/pan" => crate::qimen_reference_api::calculate(params),
        "cetian/pan" => crate::cetian_reference_api::calculate(params),
        "cetian/texts" => xuanyu_cnyibu::cetian_texts::texts(),
        "qizhengelection/pan" => xuanyu_ephe::with_reference_ephemeris_request(
            xuanyu_ephe::ReferenceEphemerisPolicy::RawWorker,
            || xuanyu_qizheng::qizheng_election_state::pan(params),
        ),
        "qizhengelection/eclipses" => xuanyu_qizheng::qizheng_election_state::eclipses(params),
        "qizhengelection/azimuthsearch" => xuanyu_qizheng::qizheng_election_state::azimuth_search(params),
        _ => crate::mancy_reference_api::calculate(action.split('/').next().unwrap(), params),
    };
    match result {
        Ok(value) => {
            if action == "taiyi/pan"
                && value.get("reason").and_then(Value::as_str) == Some(kintaiyi::ACCUM_BEFORE_EPOCH_REASON)
            {
                json!({
                    "ResultCode": 1,
                    "Result": value.get("Result").cloned().unwrap_or_else(|| json!("")),
                    "reason": kintaiyi::ACCUM_BEFORE_EPOCH_REASON,
                })
            } else {
                json!({"ResultCode":0,"Result":value})
            }
        }
        Err(_) => {
            let kind = action.split('/').next().unwrap();
            let (code, message) = match action {
                "jinkou/pan" => (1, "jinkou param error".to_owned()),
                "taiyi/pan" => (1, "taiyi param error".to_owned()),
                "qizhengkin/pan" => (-1, "qizheng kinastro calculation failed".to_owned()),
                "qizhengelection/pan" => (-1, "qizheng election calculation failed".to_owned()),
                "qizhengelection/eclipses" => (-1, "eclipse search failed".to_owned()),
                "qizhengelection/azimuthsearch" => (-1, "azimuth search failed".to_owned()),
                _ => (-1, format!("{kind} calculation failed")),
            };
            json!({"ResultCode":code,"Result":message})
        }
    }
}

fn java(action: &str, params: &Value) -> Result<Value, String> {
    let java_value = super::sky_protocol::java_value;
    let civil_base = match action {
        "bazi/birth" | "bazi/direct" => Some(600000),
        "ziwei/birth" | "ziwei/luck" | "liureng/gods" | "liureng/runyear" => Some(800000),
        _ => None,
    };
    if let Some(base) = civil_base {
        for (index, key) in ["date", "time", "zone", "lat", "lon"].iter().enumerate() {
            if java_value(params, key).is_none() {
                return Err(super::java_final_error(base + index as i64 + 1, &format!("miss.{key}")));
            }
        }
    }
    let result = match action {
        "bazi/birth" => astrostudycn::bazi_birth::legacy(params),
        "bazi/direct" => astrostudycn::bazi::reference_direct(params),
        "ziwei/birth" => astrostudycn::ziwei::reference_birth(params),
        "ziwei/luck" => astrostudycn::ziwei_luck::legacy(params, java_value(params, "target")),
        "ziwei/rules" => astrostudycn::ziwei_rules::rules(),
        "common/inversebazi" => xuanyu_bazi::inverse_bazi::inverse_bazi(params),
        "common/gong12" => {
            let text = java_value(params, "干支").map(|value| match value {
                Value::String(value) => value.clone(),
                Value::Array(values) if values.is_empty() => String::new(),
                _ => value.to_string(),
            }).unwrap_or_default();
            if text.is_empty() { return Err(super::java_final_error(3333001, "miss.gan.zi")); }
            xuanyu_bazi::auxiliary_gong12::gong12_query(&text).map(|mut value| {
                if let Some(map) = value.as_object_mut() { map.remove("basis"); }
                json!({"gong12":value})
            })
        }
        "common/gong12gods" => xuanyu_bazi::auxiliary_gong12::gong12_catalog().map(|value| json!({
            "stars":value["stars"],"starSu":value["starSu"],"starTypeSu":value["starTypeSu"]
        })),
        "liureng/gods" => crate::liureng_gods_reference_api::calculate(params),
        "liureng/runyear" => xuanyu_cnyibu::liureng_runyear::compute(params),
        "qizheng/moira" => {
            let Some(chart) = java_value(params, "chartObj").filter(|value| value.is_object()) else {
                return Err(super::java_final_error(100101, "miss.qizheng.chartObj"));
            };
            let empty = json!({});
            let get_map = |key| java_value(params, key).filter(|value| value.is_object()).unwrap_or(&empty);
            xuanyu_qizheng::qizheng_moira::analyze(chart, get_map("params"),
                Some(get_map("transitChartObj")), Some(get_map("transitParams")))
        }
        _ => unreachable!("only explicitly named eastern protocols are supported"),
    };
    result.map(|value| json!({"ResultCode":0,"Result":value})).map_err(|message| {
        if action == "bazi/direct" && message.starts_with("Invalid date") {
            // PaiBaZiController receives this rejection from its Python calendar call.
            return super::java_final_error(200001, "param error");
        }
        let code = if action == "liureng/runyear" && message == "miss.gua.yearganzi" { 800006 } else { 9999 };
        let message = if action == "liureng/gods" && message.starts_with("liureng-gods: invalid yue ") {
            "Cannot invoke \"java.lang.Integer.intValue()\" because the return value of \"java.util.Map.get(Object)\" is null"
        } else { &message };
        super::java_final_error(code, message)
    })
}

pub(super) fn calculate(endpoint: &str, params: &Value) -> Result<Value, String> {
    let (language, action) = endpoint.strip_prefix("reference/").unwrap().split_once('/').unwrap();
    if language == "python" { Ok(python(action, params)) } else { java(action, params) }
}
