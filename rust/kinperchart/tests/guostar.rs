//! `guo_star_sect()`（Phase-4）对金标逐字段验收：
//! `astrology` 19 例的 `result.guoStarSect`（`{houses: [27 宿]}`）整段相等。
//!
//! 判定同 `bff_goldens.rs`：键集合/数组长度/字符串精确、数值 f64 相等（仅 `-0.0==0.0`），无容差。
#[path = "support/current_source_goldens.rs"]
mod current_source_goldens;
use kinperchart::PerChart;
use serde_json::Value;

fn goldens(kind: &str) -> Value {
    current_source_goldens::load(kind)
}

fn direction(value: f64, lat: bool) -> String {
    let minutes = (value.abs() * 60.0).round() as i64;
    let suffix = if lat {
        if value < 0.0 {
            "s"
        } else {
            "n"
        }
    } else if value < 0.0 {
        "w"
    } else {
        "e"
    };
    format!("{}{}{:02}", minutes / 60, suffix, minutes % 60)
}

fn args_of(params: &Value) -> Value {
    let lat = params["latitude"].as_f64().unwrap_or(0.0);
    let lon = params["longitude"].as_f64().unwrap_or(0.0);
    serde_json::json!({
        "date": params["date"].clone(),
        "time": params["time"].clone(),
        "zone": params["zone"].clone(),
        "lat": direction(lat, true),
        "lon": direction(lon, false),
        "gender": params["gender"].as_str() == Some("male"),
        "hsys": params["hsys"].as_i64().unwrap_or(0),
        "zodiacal": params["zodiacal"].as_i64().unwrap_or(0),
        "ad": 1,
    })
}

fn same_number(a: &Value, b: &Value) -> bool {
    match (a.as_f64(), b.as_f64()) {
        (Some(x), Some(y)) => x == y || (x == 0.0 && y == 0.0),
        _ => false,
    }
}

fn compare(expected: &Value, actual: &Value, path: &str, out: &mut Vec<String>) {
    if out.len() >= 40 {
        return;
    }
    match (expected, actual) {
        (Value::Object(e), Value::Object(a)) => {
            for (key, value) in e {
                match a.get(key) {
                    Some(found) => compare(value, found, &format!("{path}/{key}"), out),
                    None => out.push(format!("{path}/{key}: 缺失")),
                }
            }
            for key in a.keys().filter(|k| !e.contains_key(*k)) {
                out.push(format!("{path}/{key}: 多余"));
            }
        }
        (Value::Array(e), Value::Array(a)) => {
            if e.len() != a.len() {
                out.push(format!("{path}: 长度 {} != 金标 {}", a.len(), e.len()));
            }
            for (index, (left, right)) in e.iter().zip(a.iter()).enumerate() {
                compare(left, right, &format!("{path}/{index}"), out);
            }
        }
        (Value::Number(_), Value::Number(_)) => {
            if !same_number(expected, actual) {
                out.push(format!("{path}: {actual} != 金标 {expected}"));
            }
        }
        _ if expected == actual => {}
        _ => out.push(format!("{path}: {actual} != 金标 {expected}")),
    }
}

#[test]
fn astrology_guo_star_sect_matches_golden_all_cases() {
    let golden = goldens("astrology");
    let mut failures = Vec::new();
    let mut passed = 0;
    // 金标库 2026-10-23 由 779 例扩到 1,168 例后，astrology 的 200 例从 19 涨到 25。
    // 按「实际 status==200 的例数」判满额，避免以后再扩库时写死数字。
    let mut expected_cases = 0usize;
    for case in golden["cases"].as_array().expect("cases") {
        if case["status"].as_i64() != Some(200) {
            continue;
        }
        expected_cases += 1;
        let id = case["id"].as_str().unwrap_or("?");
        let args = args_of(&case["request"]["params"]);
        let chart = match PerChart::new(&args) {
            Ok(chart) => chart,
            Err(error) => {
                failures.push(format!("{id}: PerChart::new 失败 {error}"));
                continue;
            }
        };
        let expected = &case["response"]["result"]["guoStarSect"];
        match chart.guo_star_sect() {
            Ok(actual) => {
                let mut diffs = Vec::new();
                compare(expected, &actual, "", &mut diffs);
                if diffs.is_empty() {
                    passed += 1;
                } else {
                    failures.push(format!("{id}: {} 处差异", diffs.len()));
                    failures.extend(diffs.into_iter().map(|line| format!("    {line}")));
                }
            }
            Err(error) => failures.push(format!("{id}: guo_star_sect() 失败 {error}")),
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
    assert_eq!(passed, expected_cases, "astrology guoStarSect 用例数");
    println!("astrology guoStarSect: {passed}/{expected_cases} 例逐字段一致");
}
