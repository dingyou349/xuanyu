//! `aspects / immediateAsp / signAsp` 三张表对 **astrology 金标 19 例全量**逐字段验收。
//!
//! 金标形状（`result.aspects`）：
//! - `normalAsp`  = `{body: {Applicative/Separative/Exact/None/Obvious: [{id,asp,orb}]}}`
//! - `immediateAsp` = `{body: [最近分离, 最近入相]}`（数据子集）
//! - `signAsp`    = `{body: [{asp,id}]}`（键恒为 10）
#[path = "support/current_source_goldens.rs"]
mod current_source_goldens;
use current_source_goldens::{golden_cases, request_args_of as args_of, same};
use kinperchart::PerChart;
use serde_json::Value;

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
