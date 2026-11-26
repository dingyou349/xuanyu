//! 阶段 C 验收：整盘装配（normalize/sections/classic/snapshot）逐例对照金标。
//!
//! `leizhan` 由 `stage_all.rs` 单独全量比对；此处剪掉 `snapshot` 与 `leizhan` 路径，
//! 只比对阶段 C 的其余全部字段（便于把装配层与类占层的问题分开定位）。
mod support;

use serde_json::{Map, Value};
use support::{cases, diff, dump};

fn prune(v: &Value) -> Value {
    let mut v = v.clone();
    if let Some(o) = v.as_object_mut() {
        o.remove("snapshot");
        if let Some(c) = o.get_mut("classic").and_then(|c| c.as_object_mut()) {
            c.remove("leizhan");
            c.remove("leizhanOrder");
        }
        if let Some(secs) = o.get_mut("sections").and_then(|s| s.as_array_mut()) {
            secs.retain(|s| s.get("key").and_then(|k| k.as_str()) != Some("leizhan"));
        }
    }
    v
}

#[test]
fn stage_c_all() {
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
        let expected = prune(&case["response"]["result"]);
        match kinwuzhao::srv::pan(&params, Some(opts)) {
            Ok(got) => {
                let got = prune(&got);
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
        dump("stage_c", &failures);
    }
    assert_eq!(ok, all.len(), "阶段 C 通过 {ok}/{}", all.len());
}
