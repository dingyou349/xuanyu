//! 调试探针（非交付物）：把 `srv::pan` 的完整输出按例 dump 成 JSON，便于与金标逐段对照。
//!
//! 用法：`cargo run --example dump_pan -- <out.json>`（读金标前 32 例的 request.params）。
use std::io::Read;

use serde_json::{Map, Value};

fn cases() -> Vec<Value> {
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap()
        .join("server-rs")
        .join("tests")
        .join("goldens")
        .join("wuzhao.json.gz");
    let file = std::fs::File::open(&path).unwrap();
    let mut gz = flate2::read::GzDecoder::new(file);
    let mut text = String::new();
    gz.read_to_string(&mut text).unwrap();
    let v: Value = serde_json::from_str(&text).unwrap();
    v["cases"].as_array().cloned().unwrap_or_default()
}

fn main() {
    let out = std::env::args().nth(1).unwrap_or_else(|| {
        std::env::temp_dir()
            .join("wuzhao_ours.json")
            .to_string_lossy()
            .into_owned()
    });
    let mut map = Map::new();
    for case in cases() {
        let id = case["id"].as_str().unwrap_or("?").to_string();
        let params = case["request"]["params"].clone();
        let empty = Map::new();
        let opts = params.get("options").and_then(|v| v.as_object()).unwrap_or(&empty);
        match kinwuzhao::srv::pan(&params, Some(opts)) {
            Ok(v) => {
                map.insert(id, v);
            }
            Err(e) => {
                map.insert(id, Value::String(format!("ERROR {e}")));
            }
        }
    }
    std::fs::write(&out, serde_json::to_string_pretty(&Value::Object(map)).unwrap()).unwrap();
    println!("wrote {out}");
}
