//! Test-only shim replacing the Tauri RPC/router wrappers that the original
//! shell tests used. Production code never calls this module; it exists so the
//! qimen crate can keep its rich golden tests without depending on the shell.
#![cfg(test)]

use serde_json::{json, Value};

pub fn calculate_chart(kind: String, name: String, params: Value) -> Result<Value, String> {
    let result = match kind.as_str() {
        "qimen" => crate::qimen_native_pan::full_birth(&params)?,
        other => return Err(format!("test shim: unsupported kind {other}")),
    };
    Ok(json!({
        "kind": kind,
        "name": name,
        "params": params,
        "coreVersion": "test-shim",
        "result": result,
        "calculatedAt": "2000-01-01T00:00:00+00:00",
    }))
}

pub fn universal_backend_rpc(endpoint: String, body: Option<Value>) -> Result<Value, String> {
    let body = body.unwrap_or(Value::Null);
    match endpoint.as_str() {
        "dunjia/fa-p1-original-native" => Ok(json!({
            "ResultCode": 0,
            "Result": crate::qimen_fa_p1_original::compute(&body)?,
            "fullQimenModuleAvailable": false,
        })),
        "dunjia/native-five-families-composed" => Ok(json!({
            "ResultCode": 0,
            "Result": crate::qimen_native_planes::from_source_calendar(&body)?,
            "nativeFivePublicFamiliesYuanJuAndNinePalacesAvailable": true,
            "fullQimenModuleAvailable": false,
        })),
        "dunjia/native-nine-planes" => Ok(json!({
            "ResultCode": 0,
            "Result": crate::qimen_native_planes::calculate(&body)?,
            "nativeNinePalaceCoreAvailable": true,
            "fullQimenModuleAvailable": false,
        })),
        "dunjia/settings-source-native" => Ok(json!({
            "ResultCode": 0,
            "Result": crate::qimen_settings_source::rpc(&body)?,
            "fullQimenModuleAvailable": false,
        })),
        "dunjia/native-five-families-from-birth" => Ok(json!({
            "ResultCode": 0,
            "Result": crate::qimen_native_birth::calculate_birth(&body)?,
            "nativeFiveFamiliesBirthToJuAndNinePalaces": true,
            "fullQimenModuleAvailable": false,
        })),
        other => Err(format!("test shim: unregistered endpoint {other}")),
    }
}
