//! The three Python scan services share a thin HTTP shell, while retaining
//! their own engines, condition catalogues and structured errors.
use serde_json::{json, Value};

pub(super) fn supported(endpoint: &str) -> bool {
    matches!(endpoint,
        "reference/python/electionscan/scan" | "reference/python/electionscan/explain"
        | "reference/python/electionscan/conditiontypes"
        | "reference/python/indiaelectionscan/scan" | "reference/python/indiaelectionscan/explain"
        | "reference/python/indiaelectionscan/conditiontypes"
        | "reference/python/qizhengelectionscan/scan" | "reference/python/qizhengelectionscan/explain"
        | "reference/python/qizhengelectionscan/conditiontypes")
}

pub(super) fn calculate(endpoint: &str, params: &Value) -> Value {
    // `_payload` copies only a JSON dictionary; every other JSON type becomes
    // an empty dictionary before the controller invokes the algorithm.
    let empty = json!({});
    let params = if params.is_object() { params } else { &empty };
    let action = endpoint.strip_prefix("reference/python/").unwrap();
    let (family, method) = action.split_once('/').unwrap();
    if method == "scan" && super::truthy(params.get("ping")) {
        return json!({"ResultCode":0,"Result":"ok"});
    }
    let result = match (family, method) {
        ("electionscan", "scan") => horosa_western::election_scan_engine::scan(params)
            .unwrap_or_else(|error| error),
        ("electionscan", "explain") => horosa_western::election_scan_engine::explain(params)
            .unwrap_or_else(|error| error),
        ("electionscan", "conditiontypes") => horosa_western::election_scan_engine::conditiontypes(),
        ("indiaelectionscan", "scan") => horosa_india::india_election_scan::scan(params),
        ("indiaelectionscan", "explain") => horosa_india::india_election_scan::explain_at(params),
        ("indiaelectionscan", "conditiontypes") => horosa_india::india_election_scan::conditiontypes(),
        ("qizhengelectionscan", "scan") => horosa_qizheng::qizheng_scan_api::scan(params),
        ("qizhengelectionscan", "explain") => horosa_qizheng::qizheng_scan_api::explain(params),
        ("qizhengelectionscan", "conditiontypes") => horosa_qizheng::qizheng_scan_api::conditiontypes(),
        _ => unreachable!("supported scan endpoint"),
    };
    let result = if result["err"] == "internal" {
        // Python catches an escaping exception at the service boundary and
        // hides its implementation detail with this method-specific message.
        json!({"err":"internal","detail":format!("{method} failed")})
    } else { result };
    json!({"ResultCode":if super::truthy(result.get("err")) { -1 } else { 0 },"Result":result})
}
