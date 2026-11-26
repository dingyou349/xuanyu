//! Reference samples come from the local 星阙 3.13.2 `/taiyi/pan` with
//! `enableGameTheory: true`. They cover multiple dates, 计类 and 积年法.
use serde_json::Value;

#[test]
fn game_reports_follow_reference_raw_pan() {
    let fixture: Value = serde_json::from_str(include_str!("game_theory_reference_v3132.json")).unwrap();
    for (index, case) in fixture["cases"].as_array().unwrap().iter().enumerate() {
        let actual = kintaiyi::game_theory::analyze(&case["raw"]).expect("game LP must solve");
        let expected = &case["expected"];
        for field in ["主方最優純策略", "客方最優純策略", "主方勝率判斷", "古法推主客相闗", "太乙局數摘要", "太乙落宮", "八宮旺衰狀態"] {
            assert_eq!(actual[field], expected[field], "case {index}, {field}");
        }
        for field in ["主方均衡策略", "客方均衡策略", "支付矩陣"] {
            fn compare(actual: &Value, expected: &Value, context: &str) {
                if let (Some(a), Some(e)) = (actual.as_f64(), expected.as_f64()) {
                    assert!((a - e).abs() < 0.00011, "{context}: {a} != {e}");
                } else {
                    let (a, e) = (actual.as_array().unwrap(), expected.as_array().unwrap());
                    assert_eq!(a.len(), e.len(), "{context}");
                    for (a, e) in a.iter().zip(e) { compare(a, e, context); }
                }
            }
            compare(&actual[field], &expected[field], &format!("case {index}, {field}"));
        }
        assert!((actual["博弈均衡值"].as_f64().unwrap() - expected["博弈均衡值"].as_f64().unwrap()).abs() < 0.00011, "case {index}");
        assert_eq!(actual["LP最大勝率"]["建議文字"], expected["LP最大勝率"]["建議文字"], "case {index}, suggestion");
    }
}
