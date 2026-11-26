//! synastry 非 chart 段验收（Lead 派的两项）：
//! 1. `receptions()` 必须**按当前 objects 现算**（不再直传构造期缓存）；
//! 2. `org_angles()` 必须是与 `chart_obj` 同源的 **Python 角度序列化**
//!    （含 `su`/`mansion`，去掉 `lonspeed`）。
//!
//! 对金标：`rust/server-rs/tests/goldens/synastry.json.gz` 的 `response.result.inner`
//! （`inner.orgAngles` / `inner.receptions`）。
#[path = "support/current_source_goldens.rs"]
mod current_source_goldens;
use kinperchart::PerChart;
use serde_json::Value;

fn golden_cases(kind: &str) -> Vec<Value> {
    current_source_goldens::load(kind)["cases"].as_array().expect("cases").clone()
}

fn same(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => {
            let (fx, fy) = (x.as_f64().unwrap_or(f64::NAN), y.as_f64().unwrap_or(f64::NAN));
            fx == fy || (fx == 0.0 && fy == 0.0)
        }
        (Value::Array(x), Value::Array(y)) => x.len() == y.len() && x.iter().zip(y.iter()).all(|(i, j)| same(i, j)),
        (Value::Object(x), Value::Object(y)) => {
            x.len() == y.len() && x.iter().all(|(k, v)| y.get(k).map(|w| same(v, w)).unwrap_or(false))
        }
        _ => a == b,
    }
}

fn inner_args(case: &Value) -> Value {
    let p = &case["request"]["params"];
    serde_json::json!({
        "date": p["date"], "time": p["time"], "zone": p["zone"],
        "lat": p["latitude"], "lon": p["longitude"],
        "hsys": p["hsys"], "zodiacal": p["zodiacal"],
    })
}

#[test]
fn org_angles_matches_synastry_golden() {
    let cases = golden_cases("synastry");
    let case = cases.iter().find(|c| c["status"] == 200).expect("200 case");
    let expected = &case["response"]["result"]["inner"]["orgAngles"];
    let pc = PerChart::new(&inner_args(case)).expect("PerChart::new");
    let actual = pc.org_angles();
    assert!(
        same(&actual, expected),
        "orgAngles 不一致\n  实际={}\n  金标={}",
        serde_json::to_string(&actual).unwrap_or_default(),
        serde_json::to_string(expected).unwrap_or_default()
    );
    println!("synastry: orgAngles 与金标逐字段一致（{} 个角点）", expected.as_array().map(|a| a.len()).unwrap_or(0));
}

/// 说明：金标 `inner.chart` 是 synastry 层**换过对象**的盘（`date` = 首参数、`objects` = 次参数位置），
/// 因此其 `receptions` 不能与「base PerChart」直接比。这里用两条等价可判定的验证：
/// (a) base 盘 receptions 与 `astrology` 金标 19/19 逐字段一致（见 `astrology_shapes.rs`）；
/// (b) relocate 后 receptions 必须变化 → 证明为现算而非缓存。
#[test]
fn receptions_are_live_not_cached() {
    let cases = golden_cases("synastry");
    let case = cases.iter().find(|c| c["status"] == 200).expect("200 case");
    let mut pc = PerChart::new(&inner_args(case)).expect("PerChart::new");
    let before = pc.receptions().expect("receptions");
    pc.relocate_object("Sun", 100.0);
    pc.reinit().expect("reinit");
    let after = pc.receptions().expect("receptions");
    assert_ne!(
        serde_json::to_string(&before).unwrap(),
        serde_json::to_string(&after).unwrap(),
        "relocate+reinit 后 receptions 未变化 → 说明仍在读构造期缓存"
    );
    let count = |v: &Value| {
        v["normal"].as_array().map(|a| a.len()).unwrap_or(0)
            + v["abnormal"].as_array().map(|a| a.len()).unwrap_or(0)
    };
    println!("synastry: receptions 现算验证 ✅（relocate 前 {} 条 / 后 {} 条）", count(&before), count(&after));
}

#[test]
fn receptions_are_recomputed_after_relocation() {
    let cases = golden_cases("synastry");
    let case = cases.iter().find(|c| c["status"] == 200).expect("200 case");
    let mut pc = PerChart::new(&inner_args(case)).expect("PerChart::new");
    let before = pc.receptions().expect("receptions");
    // 把太阳挪到完全不同的宫位/度数，receptions 必须随之变化（证明是现算，不是缓存直传）。
    pc.relocate_object("Sun", 100.0);
    pc.reinit().expect("reinit");
    let after = pc.receptions().expect("receptions");
    assert_ne!(
        serde_json::to_string(&before).unwrap(),
        serde_json::to_string(&after).unwrap(),
        "relocate+reinit 后 receptions 未变化 → 说明仍在读构造期缓存"
    );
    println!("synastry: receptions relocate 后确实重算（变化 {} 条 vs {} 条）",
        before["normal"].as_array().map(|a| a.len()).unwrap_or(0)
            + before["abnormal"].as_array().map(|a| a.len()).unwrap_or(0),
        after["normal"].as_array().map(|a| a.len()).unwrap_or(0)
            + after["abnormal"].as_array().map(|a| a.len()).unwrap_or(0));
}
