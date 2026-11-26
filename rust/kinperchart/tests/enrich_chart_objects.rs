//! `enrich_chart_objects(base, chart, params)` 的 19 键金标验收（solararc + profection）。
//!
//! 金标 `result.chart.objects[*]` 是 Python 富化后的形状（52/51 键）；本 crate 目标 = 在目标盘
//! objects 上补齐 19 键，故只逐字段比对这 19 个键。
#[path = "support/current_source_goldens.rs"]
mod current_source_goldens;
use kinperchart::{enrich_chart_objects, PerChart};
use serde_json::Value;

fn golden_cases(kind: &str) -> Vec<Value> {
    current_source_goldens::load(kind)["cases"].as_array().expect("cases").clone()
}

fn args_of(case: &Value) -> Value {
    let p = &case["request"]["params"];
    serde_json::json!({
        "date": p["date"], "time": p["time"], "zone": p["zone"],
        "lat": p["latitude"], "lon": p["longitude"],
        "hsys": p["hsys"], "zodiacal": p["zodiacal"],
    })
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

const KEYS19: [&str; 19] = [
    "oobMode", "wholeSignHouse", "joy", "joyHouse", "ofSect", "feral", "apogeeDir", "numberTrend",
    "lightTrend", "ruleHouses", "exaltHouse", "score", "dignities", "selfDignity", "isPeregrining",
    "governSign", "governPlanets", "isVOC", "moonPhase",
];

fn check_kind(kind: &str) {
    let cases = golden_cases(kind);
    let mut checked = 0usize;
    for case in cases.iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let params = &case["request"]["params"];
        let pc = PerChart::new(&args_of(case)).unwrap_or_else(|e| panic!("{id}: new {e}"));
        // 19 键里的整宫制/尊贵等都在「旋转前」算好（Python `setupPlanets` 早于派生旋转），
        // 因此这里对**本命 base 盘**富化，再与金标（旋转后 lon + 旋转前派生值）逐字段比。
        let enriched = enrich_chart_objects(&pc, pc.chart(), params).unwrap_or_else(|e| panic!("{id}: {e}"));
        let golden = case["response"]["result"]["chart"]["objects"].as_array().expect("golden objects");
        for g in golden {
            let gid = g["id"].as_str().unwrap_or("?");
            let Some(m) = enriched.iter().find(|o| o["id"].as_str() == Some(gid)) else {
                panic!("{id}: 缺少 {gid}")
            };
            for key in KEYS19 {
                if g.get(key).is_none() {
                    continue;
                }
                let got = m.get(key).unwrap_or(&Value::Null);
                assert!(
                    same(got, &g[key]),
                    "{kind}/{id}/{gid}: {key} 与金标不一致\n  实际={got}\n  金标={}",
                    g[key]
                );
            }
            checked += 1;
        }
    }
    println!("{kind}: enrich_chart_objects 19 键 × {checked} 个星体逐字段一致");
    assert!(checked > 20);
}

#[test]
fn enrich_chart_objects_matches_solararc_golden() {
    check_kind("solararc");
}

#[test]
fn enrich_chart_objects_matches_profection_golden() {
    check_kind("profection");
}
