//! Dev tool: print the legacy-contract `result` for every request in a golden file.
//! Usage: cargo run --example dump_legacy -- <golden.json.gz> <out.json>
use std::io::Read;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let mut text = String::new();
    flate2::read::GzDecoder::new(std::fs::File::open(&args[1]).unwrap())
        .read_to_string(&mut text)
        .unwrap();
    let golden: serde_json::Value = serde_json::from_str(&text).unwrap();
    let mut out = serde_json::Map::new();
    for case in golden["cases"].as_array().unwrap() {
        let id = case["id"].as_str().unwrap().to_string();
        let value = match horosa_engine::contract::validate(&case["request"]) {
            Ok(v) => match horosa_engine::contract::calculate_legacy_at(&v, (2026, 10, 19)) {
                Ok(r) => r,
                Err(e) => serde_json::json!({"_error": format!("{e:?}")}),
            },
            Err(e) => serde_json::json!({"_error": format!("{e:?}")}),
        };
        out.insert(id, value);
    }
    std::fs::write(&args[2], serde_json::to_string(&out).unwrap()).unwrap();
}
