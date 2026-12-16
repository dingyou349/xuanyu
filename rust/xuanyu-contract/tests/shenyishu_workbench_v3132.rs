//! Synthetic same-day options sampled from the 星阙 3.13.2 reference service.
use serde_json::{json, Value};

fn calculate(options: Value) -> Value {
    let request = json!({"kind":"shenyishu", "name":"test", "params":{
        "date":"1990-01-01", "time":"12:00:00", "zone":"+08:00",
        "latitude":30.0, "longitude":120.0, "gender":"male", "options":options
    }});
    let validated = xuanyu_contract::validate(&request).expect("valid options");
    xuanyu_contract::calculate_legacy(&validated).expect("ShenYiShu result")
}

#[test]
fn manual_hour_and_season_match_reference_and_preserve_source_time() {
    let auto = calculate(json!({}));
    assert_eq!(auto["shenyishu"]["total"], 199);
    assert_eq!(auto["season"], "冬");
    let manual = calculate(json!({"hourSource":"manual", "manualHour":3, "seasonSource":"manual", "manualSeason":"夏"}));
    assert_eq!(manual["hour"], 3);
    assert_eq!(manual["timeStr"], "12:00:00");
    assert_eq!(manual["season"], "夏");
    assert_eq!(manual["shenyishu"]["total"], 216);
    assert_eq!(manual["shenyishu"]["pillars"][3]["ganzhi"], "庚寅");
    assert_eq!(manual["sections"][0]["rows"][2]["value"], "手动小时");
    let late = calculate(json!({"hourSource":"manual", "manualHour":23}));
    assert_eq!(late["shenyishu"]["total"], 188);
    assert_eq!(late["shenyishu"]["pillars"][2]["ganzhi"], "丁卯");
}
