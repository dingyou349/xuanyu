//! 金标验收辅助（**仅测试编译**）：每个 \`contract/<kind>.rs\` 的 tests 里一行
//! \`crate::goldens::assert_kind("<kind>")\` 就能把契约输出与
//! \`rust/server-rs/tests/goldens/<kind>.json.gz\` 逐字段比对。
//!
//! 口径与 \`rust/server-rs/tests/bff_goldens.rs\` **完全同一份**（同一金标、同一回放日、
//! 同一相等判定、全部字段相等判定）：
//! - 走**唯一分派表** \`crate::calculate_legacy_at(v, REPLAY_TODAY)\`，不另设实现入口；
//! - 回放日固定 \`REPLAY_TODAY\`，并逐 kind 断言金标 \`generatedAt\`（UTC）换算到 +08:00
//!   等于它 —— 金标重录后不改常量会直接红，不会静默漂移；
//! - 对象键集合必须相同（顺序无关）；数组长度与元素必须相同；
//! - 数值按 IEEE-754 f64 相等（只把 \`-0.0 == 0.0\`、\`1 == 1.0\` 视为同一值，属序列化伪差）；
//! - 字符串精确相等；\`calculatedAt\` / \`coreVersion\` 不参与比较（金标录制时已剥离）；
//! - 非 200 用例比对错误类别：400 → \`InvalidInput\`，500 → \`Engine\`；
//!   **请求校验先于实现**（\`validate\` 拒绝本身就是 400 用例的正确结果）；
//! - 月历全部字段按实际最终回包比较，月末日缓存与递归预取由产品实现。
#![cfg(test)]

#[path = "goldens_current_source.rs"]
mod current_source;

use super::{calculate_legacy_at, validate, ContractError};
use serde_json::{json, Value};
use std::io::Read;
use std::path::PathBuf;

/// 回放日（+08:00 的本地日期），与 \`rust/server-rs/tests/bff_goldens.rs\` 的
/// \`REPLAY_TODAY\` 同值同语义；金标重录必须同步改这两处（\`assert_kind\` 会断言）。
pub const REPLAY_TODAY: (i64, i64, i64) = (2026, 10, 23);

fn goldens_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("server-rs")
        .join("tests")
        .join("goldens")
}

fn load_golden(kind: &str) -> Value {
    let path = goldens_dir().join(format!("{kind}.json.gz"));
    let mut text = String::new();
    flate2::read::GzDecoder::new(
        std::fs::File::open(&path).unwrap_or_else(|e| panic!("打开金标 {path:?} 失败: {e}")),
    )
    .read_to_string(&mut text)
    .expect("gunzip golden");
    serde_json::from_str(&text).expect("golden json")
}

/// 某 kind 的全部金标用例（每个 \`case\` 形如 \`{id, request, status, response}\`）。
pub fn cases(kind: &str) -> Vec<Value> {
    let mut golden = load_golden(kind);
    current_source::apply(kind, &mut golden);
    golden["cases"].as_array().expect("cases").clone()
}

/// Howard Hinnant 的 civil↔days 算法（只用于 \`generatedAt\` 的 UTC→+08 日期换算）。
fn days_from_civil(year: i64, month: i64, day: i64) -> i64 {
    let year = if month <= 2 { year - 1 } else { year };
    let era = if year >= 0 { year } else { year - 399 } / 400;
    let yoe = year - era * 400;
    let mp = (month + 9) % 12;
    let doy = (153 * mp + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe - 719468
}

fn civil_from_days(days: i64) -> (i64, i64, i64) {
    let z = days + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let year = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    (if month <= 2 { year + 1 } else { year }, month, day)
}

/// 金标 \`generatedAt\`（形如 \`2026-10-22T18:34:38.361225+00:00\`）→ 北京时间的日期。
fn golden_today(iso: &str) -> Option<(i64, i64, i64)> {
    let (date, rest) = iso.split_once('T')?;
    let mut parts = date.split('-');
    let year: i64 = parts.next()?.parse().ok()?;
    let month: i64 = parts.next()?.parse().ok()?;
    let day: i64 = parts.next()?.parse().ok()?;
    let hour: i64 = rest.get(0..2)?.parse().ok()?;
    Some(civil_from_days(
        days_from_civil(year, month, day) + (hour + 8) / 24,
    ))
}

fn same_number(a: &Value, b: &Value) -> bool {
    let num = |v: &Value| v.as_f64().or_else(|| v.to_string().parse::<f64>().ok());
    match (num(a), num(b)) {
        (Some(x), Some(y)) => x == y || (x == 0.0 && y == 0.0),
        _ => false,
    }
}

fn compare(
    expected: &Value,
    actual: &Value,
    path: &str,
    out: &mut Vec<String>,
) {
    if out.len() >= 12 {
        return;
    }
    match (expected, actual) {
        (Value::Object(e), Value::Object(a)) => {
            for (key, value) in e {
                match a.get(key) {
                    Some(found) => compare(value, found, &format!("{path}/{key}"), out),
                    None => out.push(format!("{path}/{key}: 缺失（金标 {}）", brief(value))),
                }
            }
            for key in a.keys().filter(|k| !e.contains_key(*k)) {
                out.push(format!("{path}/{key}: 多余 {}", brief(&a[key])));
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
        _ => out.push(format!("{path}: {} != 金标 {}", brief(actual), brief(expected))),
    }
}

fn brief(v: &Value) -> String {
    let text = v.to_string();
    if text.chars().count() > 100 {
        format!("{}…", text.chars().take(100).collect::<String>())
    } else {
        text
    }
}


/// 用金标校验某个 kind（内部一律走 \`crate::calculate_legacy_at\`，与 server-rs 同一分派表）。
pub fn assert_kind(kind: &str) {
    let mut golden = load_golden(kind);
    current_source::apply(kind, &mut golden);
    let all = golden["cases"].as_array().expect("cases").clone();
    let recorded = golden.get("replayAt").unwrap_or(&golden["generatedAt"])
        .as_str()
        .and_then(golden_today)
        .unwrap_or_else(|| panic!("{kind}: 金标缺 generatedAt 或无法解析"));
    assert_eq!(
        recorded, REPLAY_TODAY,
        "{kind}: 金标录制日 {recorded:?} != REPLAY_TODAY {REPLAY_TODAY:?} —— 回放日必须与录制日同日（金标重录后同步改 REPLAY_TODAY）"
    );

    let mut failures: Vec<String> = Vec::new();
    let mut passed = 0;
    for case in &all {
        let id = case["id"].as_str().unwrap_or("?").to_string();
        let status = case["status"].as_i64().unwrap_or(0);
        let request = &case["request"];
        // 与 server-rs 的 calculate_at 同序：先 validate，再进分派表。
        let actual = match validate(request) {
            Ok(validated) => calculate_legacy_at(&validated, REPLAY_TODAY),
            Err(error) => Err(error),
        };
        if status == 200 {
            match actual {
                Ok(value) => {
                    let golden_response = &case["response"];
                    let actual_response = json!({ "result": value });
                    let mut diffs = Vec::new();
                    compare(
                        &golden_response["result"],
                        &actual_response["result"],
                        "/result",
                        &mut diffs,
                    );
                    if diffs.is_empty() {
                        passed += 1;
                    } else {
                        failures.push(format!("{id}: {} 处差异", diffs.len()));
                        failures.extend(diffs.into_iter().map(|line| format!("    {line}")));
                    }
                }
                Err(error) => failures.push(format!("{id}: 期望 200，实际错误 {error:?}")),
            }
        } else {
            let expected_code = &case["response"]["code"];
            let want_400 = status == 400 || expected_code.as_str() == Some("INVALID_INPUT");
            let ok = match (&actual, want_400) {
                (Err(ContractError::InvalidInput), true) => true,
                (Err(ContractError::Engine(_)), false) => true,
                _ => false,
            };
            if ok {
                passed += 1;
            } else {
                failures.push(format!(
                    "{id}: 期望 {}（{}），实际 {:?}",
                    status,
                    expected_code,
                    actual.map(|_| "Ok(result)".to_string())
                ));
            }
        }
    }

    if !failures.is_empty() {
        for line in failures.iter().take(40) {
            println!("{line}");
        }
        panic!("{kind}: {passed}/{} 例通过", all.len());
    }
    println!("{kind}: {passed}/{} 例逐字段一致", all.len());
}
