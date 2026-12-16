//! 用 **astrology 金标**（旧 Spring BFF 与参考 Python 核心录制）逐字段核对
//! kinperchart 的「非 chart 段」getter：
//! `receptions`（getReceptions）、`mutuals`（getMutuals）、`declParallel`（getParallel）。
//!
//! 核对全部现有输入，赤纬平行按 v3.15.0 参考源复录。
#[path = "support/current_source_goldens.rs"]
mod current_source_goldens;
#[path = "../../xuanyu-western/src/western_v315_fixture.rs"]
mod v315_fixture;
use current_source_goldens::{golden_cases, request_args_of as args_of, same};
use kinperchart::PerChart;
use serde_json::Value;

fn assert_all_cases(kind: &str, field: &str, get: fn(&PerChart) -> Result<Value, String>) {
    let cases = golden_cases(kind);
    let ok_cases: Vec<&Value> = cases.iter().filter(|c| c["status"] == 200).collect();
    assert!(ok_cases.len() > 1, "{kind} 金标应有多例");
    let mut checked = 0usize;
    for case in ok_cases {
        let id = case["id"].as_str().unwrap_or("?");
        let expected = &case["response"]["result"][field];
        if expected.is_null() {
            continue;
        }
        let pc = PerChart::new(&args_of(case)).unwrap_or_else(|e| panic!("{kind}/{id}: PerChart::new {e}"));
        let actual = get(&pc).unwrap_or_else(|e| panic!("{kind}/{id}: getter {e}"));
        assert!(
            same(&actual, expected),
            "{kind}/{id}: {field} 与金标不一致\n  实际={}\n  金标={}",
            serde_json::to_string(&actual).unwrap_or_default(),
            serde_json::to_string(expected).unwrap_or_default()
        );
        checked += 1;
    }
    println!("{kind}: {field} {checked} 例逐字段一致");
    assert!(checked > 1, "{kind}/{field} 至少要比 2 例");
}

#[test]
fn receptions_match_astrology_golden() {
    assert_all_cases("astrology", "receptions", |pc| pc.receptions());
}

#[test]
fn mutuals_match_astrology_golden() {
    assert_all_cases("astrology", "mutuals", |pc| pc.mutuals());
}

#[test]
fn decl_parallel_matches_astrology_golden() {
    let cases = golden_cases("astrology");
    let source = v315_fixture::data()["natal"].as_array().unwrap();
    assert_eq!(cases.len(), source.len());
    for (case, expected) in cases.iter().zip(source) {
        assert_eq!(case["status"], 200);
        assert_eq!(case["id"], expected["id"]);
        let input = args_of(case);
        assert!(same(&input, &expected["request"]), "{} reference request", case["id"]);
        assert_eq!(
            case["response"]["result"]["declParallel"]["contraParallel"],
            expected["declParallel"]["contraParallel"],
            "{} contraparallel provenance",
            case["id"],
        );
        let actual = PerChart::new(&input).unwrap().decl_parallel().unwrap();
        assert_eq!(actual, expected["declParallel"], "{} declination relations", case["id"]);
    }
}

/// 形状诊断（非验收项）：`aspects` 金标是按 body 分组的 dict，当前引擎给数组。
#[test]
fn aspects_shape_diagnostic() {
    let cases = golden_cases("astrology");
    let case = cases.iter().find(|c| c["status"] == 200).expect("200 case");
    let expected = &case["response"]["result"]["aspects"];
    let pc = PerChart::new(&args_of(case)).expect("PerChart::new");
    let actual = pc.aspects().expect("aspects");
    println!(
        "金标 aspects.normalAsp 顶层键（前 6）：{:?}",
        expected["normalAsp"].as_object().map(|m| m.keys().take(6).cloned().collect::<Vec<_>>())
    );
    println!(
        "金标 Sun 分组键：{:?}",
        expected["normalAsp"]["Sun"].as_object().map(|m| m.keys().cloned().collect::<Vec<_>>())
    );
    println!(
        "当前 aspects 顶层键（前 6）：{:?}",
        actual.as_object().map(|m| m.keys().take(6).cloned().collect::<Vec<_>>())
    );
    assert!(expected["normalAsp"].is_object(), "金标 aspects.normalAsp 必须是 object");
}
