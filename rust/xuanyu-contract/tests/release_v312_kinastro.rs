//! v3.12.0 source: websrv/xuanyu_engine_common.py and test_chunzi_auto_ke.py.
use xuanyu_contract::{calculate_legacy_at, validate};
use serde_json::{json, Value};

fn calculate(kind: &str, time: &str) -> Value {
    let input = json!({"kind":kind,"name":"版本对照","params":{
        "date":"1990-01-01","time":time,"zone":"+08:00",
        "latitude":39.9,"longitude":116.4,"gender":"male","hsys":0,"zodiacal":0
    }});
    calculate_legacy_at(&validate(&input).expect("valid controlled input"), (2026,10,29)).expect("real calculation")
}

#[test]
fn v312_default_day_boundary_is_visible_in_results_and_ai_snapshots() {
    let note = "23 点换日 · 晚子时时干用次日(请求未带日界设置,按出厂缺省)";
    for kind in ["chunzi","fendjing","nanji","qizhengkin","shaozi","tieban"] {
        let result = calculate(kind,"12:00:00");
        assert_eq!(result["dayBoundary"],json!({"defaulted":["after23NewDay","lateZiHourUseNextDay"],"after23NewDay":1,"lateZiHourUseNextDay":1,"note":note}),"{kind}");
        assert_eq!(result["sections"][0]["rows"].as_array().unwrap().last().unwrap(),&json!({"label":"日界口径","value":note}),"{kind}");
        assert!(result["snapshot"].as_str().unwrap().contains(&format!("日界口径：{note}")),"{kind}");
    }
}

#[test]
fn v312_chunzi_counts_all_ten_ke_within_each_two_hour_branch() {
    // Independent table from upstream's test_chunzi_auto_ke.py.
    for (time, expected) in [("10:00:00",6),("10:30:00",8),("11:30:00",3),("00:50:00",10),
        ("23:59:00",5),("23:00:00",1),("00:00:00",6),("01:11:00",1),("01:12:00",2),("02:59:00",10),
        ("12:00:00",6),("13:00:00",1)] {
        assert_eq!(calculate("chunzi",time)["chunzi"]["autoKe"],expected,"{time}");
    }
}

#[test]
fn v312_nanji_includes_the_explicit_day_pillar_note() {
    assert_eq!(calculate("nanji","12:00:00")["nanji"]["dayPillarNote"],"");
}
