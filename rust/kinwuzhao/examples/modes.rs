//! 探针：打印任一模式的 `shifaDetail` 与 `raw` 形状。
use serde_json::{json, Map, Value};

fn main() {
    let params = json!({"date":"1990-01-01","time":"12:00:00","zone":"+08:00"});
    let mut opts = Map::new();
    for (k, v) in [
        ("mode", json!("dunhuang")),
        ("castSeed", json!(12345)),
        ("number", json!(0)),
    ] {
        opts.insert(k.into(), v);
    }
    let out = kinwuzhao::srv::pan(&params, Some(&opts)).expect("pan");
    let mut s = String::new();
    s.push_str("shifaDetail:\n");
    s.push_str(&serde_json::to_string_pretty(&out["shifaDetail"]).unwrap());
    s.push_str("\n\nraw keys:\n");
    s.push_str(&serde_json::to_string_pretty(&out["raw"]).unwrap());
    s.push_str("\n\nzhaoNums:\n");
    s.push_str(&serde_json::to_string_pretty(&out["zhaoNums"]).unwrap());
    let _ = Value::Null;
    std::fs::write(
        std::env::temp_dir().join("wz_modes_probe.txt"),
        s.as_bytes(),
    )
    .unwrap();
}
