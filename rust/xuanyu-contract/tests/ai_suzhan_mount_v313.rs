use xuanyu_contract::kinds::c_python_core::astrology::astrology_flat;
use serde_json::{json, Value};

#[test]
fn late_zi_day_and_hour_switches_match_reference_chart() {
    let oracle: Value = serde_json::from_str(include_str!(
        "../../../web/tests/fixtures/ai-suzhan-mount-v313-oracle.json"
    )).unwrap();
    let case = oracle["cases"].as_array().unwrap().iter()
        .find(|case| case["id"] == "split-late-zi").unwrap();
    let mut params = case["input"].clone();
    params["guolaoLifeMode"] = json!("asc");
    let actual = astrology_flat(&params).unwrap();
    assert_eq!(actual.pointer("/chart/nongli/bazi/day/ganzi"), Some(&json!("丙子")));
    assert_eq!(actual.pointer("/chart/nongli/bazi/time/ganzi"),
        case.pointer("/chart/nongli/bazi/time/ganzi"));
    assert_eq!(actual["chart"]["houses"].as_array().unwrap().len(), 12);
    assert_eq!(actual["chart"]["fixedStarSu28"].as_array().unwrap().len(), 28);
    if std::env::var_os("XUANYU_SUZHAN_DUMP").is_some() {
        println!("SUZHAN_RESULT:{}", actual);
    }
}
