//! `aspects / immediateAsp / signAsp` 三张表对 **astrology 金标 19 例全量**逐字段验收。
//!
//! 金标形状（`result.aspects`）：
//! - `normalAsp`  = `{body: {Applicative/Separative/Exact/None/Obvious: [{id,asp,orb}]}}`
//! - `immediateAsp` = `{body: [最近分离, 最近入相]}`（数据子集）
//! - `signAsp`    = `{body: [{asp,id}]}`（键恒为 10）
#[path = "support/current_source_goldens.rs"]
mod current_source_goldens;
use kinperchart::PerChart;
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

fn assert_table(field: &str, get: fn(&PerChart) -> Result<Value, String>) {
    let cases = golden_cases("astrology");
    let ok_cases: Vec<&Value> = cases.iter().filter(|c| c["status"] == 200).collect();
    let mut checked = 0usize;
    for case in ok_cases {
        let id = case["id"].as_str().unwrap_or("?");
        let expected = &case["response"]["result"]["aspects"][field];
        if expected.is_null() {
            continue;
        }
        let pc = PerChart::new(&args_of(case)).unwrap_or_else(|e| panic!("{id}: PerChart::new {e}"));
        let actual = get(&pc).unwrap_or_else(|e| panic!("{id}: {field} {e}"));
        assert!(
            same(&actual, expected),
            "{id}: aspects.{field} 与金标不一致\n  实际={}\n  金标={}",
            serde_json::to_string(&actual).unwrap_or_default(),
            serde_json::to_string(expected).unwrap_or_default()
        );
        checked += 1;
    }
    println!("astrology: aspects.{field} {checked} 例逐字段一致");
    assert!(checked > 1, "{field} 至少要比 2 例");
}

#[test]
fn normal_aspects_match_astrology_golden() {
    assert_table("normalAsp", |pc| pc.aspects());
}

#[test]
fn immediate_aspects_match_astrology_golden() {
    assert_table("immediateAsp", |pc| pc.immediate_aspects());
}

#[test]
fn sign_aspects_match_astrology_golden() {
    assert_table("signAsp", |pc| pc.sign_aspects());
}
