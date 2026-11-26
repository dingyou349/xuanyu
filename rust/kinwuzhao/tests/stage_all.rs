//! 全量验收：叶子 pan 的有效源请求逐字段相等（含 classic.leizhan 与 snapshot）。
mod support;

use serde_json::{Map, Value};
use support::{cases, diff, dump};

#[test]
fn all_valid_source_results() {
    let all = cases("wuzhao").into_iter().filter(|case|case["status"].as_i64()==Some(200)).collect::<Vec<_>>();
    assert_eq!(all.len(), 38, "有效金标例数");
    let mut failures: Vec<String> = Vec::new();
    let mut ok = 0;
    for case in &all {
        let id = case["id"].as_str().unwrap_or("?").to_string();
        let params = case["request"]["params"].clone();
        let empty = Map::new();
        let opts = params
            .get("options")
            .and_then(|v| v.as_object())
            .unwrap_or(&empty);
        let expected = case["response"]["result"].clone();
        match kinwuzhao::srv::pan(&params, Some(opts)) {
            Ok(got) => {
                if got == expected {
                    ok += 1;
                } else {
                    let mut d = Vec::new();
                    diff("", &got, &expected, &mut d);
                    failures.push(format!("--- {id} ({} diffs)\n{}", d.len(), d.join("\n")));
                }
            }
            Err(e) => failures.push(format!("--- {id} ERROR {e}")),
        }
    }
    if !failures.is_empty() {
        failures.insert(0, format!("{}/{} 通过", ok, all.len()));
        dump("stage_all", &failures);
    }
    assert_eq!(ok, all.len(), "全量通过 {ok}/{}", all.len());
}

#[test]
fn counts_match_reference_corpus() {
    let all = cases("wuzhao");
    assert_eq!(all.len(), 40);
    assert_eq!(all.iter().filter(|case|case["status"].as_i64()==Some(200)).count(),38);
    // Two invalid numeric-option requests are rejected by the contract layer.
    for case in &all {
        if case["status"].as_i64()==Some(200){assert!(case["response"]["result"].is_object());}
        else{assert_eq!(case["status"].as_i64(),Some(400));assert!(!case["response"]["code"].is_null());}
    }
    let _ = Value::Null;
}
