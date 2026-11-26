//! Test-only shim for the Tauri `universal_backend_rpc` routes used by the
//! India golden tests. Production never calls this module.
#![cfg(test)]

use serde_json::{json, Value};

pub fn universal_backend_rpc(endpoint: String, body: Option<Value>) -> Result<Value, String> {
    let p = body.unwrap_or(Value::Null);
    match endpoint.as_str() {
        "india/prashna/full" => {
            let natal_owned = if p.get("natal").is_none() {
                crate::india_kernel::compute_india_kernel(&p).ok()
            } else {
                None
            };
            let natal = p.get("natal").or(natal_owned.as_ref()).unwrap_or(&Value::Null);
            let result = crate::india_prashna::compute_india_prashna(&p, natal, "");
            Ok(json!({
                "ResultCode": 0,
                "Result": result,
                "completePrashnaAvailable": result.is_some(),
            }))
        }
        "india/prashna/parashari-page" => {
            let natal_owned = if p["withNatalMoon"] == false || p.get("natal").is_some() {
                None
            } else {
                crate::india_kernel::compute_india_kernel(&p).ok()
            };
            let natal = if p["withNatalMoon"] == false {
                None
            } else {
                p.get("natal").filter(|v| !v.is_null()).or(natal_owned.as_ref())
            };
            Ok(json!({
                "ResultCode": 0,
                "Result": crate::india_prashna_rules::parashari_horary_block(&p, natal)?,
                "completePrashnaAvailable": false,
            }))
        }
        "india/prashna/tajika-page" => Ok(json!({
            "ResultCode": 0,
            "Result": crate::india_prashna_rules::tajika_horary_block(&p)?,
            "completePrashnaAvailable": false,
        })),
        "india/rectification/rule" => {
            let method = p["method"].as_str().ok_or("rectification rule needs method")?;
            Ok(json!({
                "ResultCode": 0,
                "Result": crate::india_rectification_rules::compute_india_rectification_rule(method, &p)?,
                "completeRectificationAvailable": false,
            }))
        }
        "india/rectification/scan" => Ok(json!({
            "ResultCode": 0,
            "Result": crate::india_rectification_scan::rectify_scan(&p)?,
            "completeRectificationAvailable": true,
        })),
        "india/prashna/kp-cusps" => Ok(json!({
            "ResultCode": 0,
            "Result": crate::india_prashna_rules::kp_horary_cusps(&p)?,
            "completePrashnaAvailable": false,
        })),
        other => Err(format!("test shim: unregistered endpoint {other}")),
    }
}
