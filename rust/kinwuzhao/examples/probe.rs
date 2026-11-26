//! 探针：打印 horosa-bazi 共享历法对本 crate 可见的输出（仅开发期手工运行）。
use serde_json::json;

fn main() {
    for (y, m, d, h, mi) in [
        (1990, 1, 1, 12, 0),
        (1984, 2, 4, 23, 30),
        (1955, 12, 22, 23, 59),
        (2024, 6, 21, 5, 51),
    ] {
        let p = json!({
            "date": format!("{y:04}-{m:02}-{d:02}"),
            "time": format!("{h:02}:{mi:02}:00"),
            "zone": "+08:00",
        });
        let v = horosa_bazi::bazi_lunar::compute_ui_calendar(&p);
        match v {
            Ok(v) => {
                println!(
                    "== {y}-{m:02}-{d:02} {h:02}:{mi:02}\npillars={}\nlunar={}\nnongli={}",
                    v["pillars"], v["lunar"], v["nongli"]["農曆"] // 可能不存在，仅探测
                );
            }
            Err(e) => println!("== {y}-{m:02}-{d:02} ERR {e}"),
        }
        let t = horosa_bazi::traditional_solar_terms::compute_solar_terms(
            &json!({"year": y, "zone": "+08:00"}),
        );
        if let Ok(t) = t {
            for term in t["fenzhi"]["terms"].as_array().cloned().unwrap_or_default() {
                let name = term["jieqi"].as_str().unwrap_or("");
                if ["立春", "驚蟄", "惊蛰", "穀雨", "谷雨", "冬至", "夏至"].contains(&name) {
                    println!("  term {} {}", name, term["time"]);
                }
            }
        }
    }
}
