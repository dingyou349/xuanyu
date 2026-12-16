//! Synthetic reference samples for the Jinkou workbench contract.
use serde_json::{json, Value};

fn calculate(date: &str, time: &str, options: Value) -> Value {
    let request = json!({"kind":"jinkou", "name":"test", "params":{
        "date":date, "time":time, "zone":"+08:00", "latitude":30.0,
        "longitude":120.0, "gender":"male", "options":options
    }});
    let validated = xuanyu_contract::validate(&request).expect("valid options");
    xuanyu_contract::calculate_legacy(&validated).expect("Jinkou result")
}

#[test]
fn reference_manual_branches_and_late_zi_boundaries() {
    // /jinkou/pan 3.13.2, 1990-01-01 23:30 +08, synthetic chart.
    let default = calculate("1990-01-01", "23:30:00", json!({}));
    assert_eq!(default["ganzhi"], json!({"year":"己巳","month":"丙子","day":"丁卯","time":"庚子"}));
    assert_eq!(default["difen"], "子");
    let midnight = calculate("1990-01-01", "23:30:00", json!({"after23NewDay":false,"lateZiHourUseNextDay":false}));
    assert_eq!(midnight["ganzhi"]["day"], "丙寅");
    assert_eq!(midnight["ganzhi"]["time"], "戊子");
    let rolled = calculate("1990-01-01", "23:30:00", json!({"after23NewDay":true,"lateZiHourUseNextDay":false}));
    assert_eq!(rolled["ganzhi"], default["ganzhi"]);
    let next_day_stem = calculate("1990-01-01", "23:30:00", json!({"after23NewDay":false,"lateZiHourUseNextDay":true}));
    assert_eq!(next_day_stem["ganzhi"], json!({"year":"己巳","month":"丙子","day":"丙寅","time":"庚子"}));
    let manual = calculate("1990-01-01", "23:30:00", json!({"difen":"午","yuejiang":"亥","zhanshi":"申"}));
    assert_eq!(manual["difen"], "午");
    assert_eq!(manual["yuejiang"], "亥");
    assert_eq!(manual["zhanshi"], "申");
    let positions: Vec<&str> = manual["rows"].as_array().unwrap().iter()
        .map(|row| row["ganZhi"].as_str().unwrap()).collect();
    assert_eq!(positions, ["丙", "戊申", "己酉", "午"]);
}

#[test]
fn reference_rollover_on_eve_of_lichun_uses_the_rolled_day_for_all_pillars() {
    // Live reference v3.16.1 (3ce47211) /jinkou/pan, 2024-02-03 23:30 +08, with 23:00 rollover
    // (year/month follow exact Lichun instant 2024-02-04 16:27, while day/time roll over).
    let chart = calculate("2024-02-03", "23:30:00", json!({"after23NewDay":true,"lateZiHourUseNextDay":false}));
    assert_eq!(chart["ganzhi"], json!({"year":"癸卯","month":"乙丑","day":"戊戌","time":"壬子"}));
}

#[test]
fn reference_year_above_9999_uses_the_extended_calendar() {
    let chart = xuanyu_contract::mancy_reference_api::calculate("jinkou", &json!({
        "year":10000,"month":1,"day":1,"hour":23,"minute":30,"zone":"+08:00",
        "after23NewDay":1,"lateZiHourUseNextDay":0,
    })).unwrap();
    assert_eq!(chart["ganzhi"], json!({"year":"己亥","month":"丁丑","day":"己未","time":"壬子"}));
}

#[test]
fn reference_echoes_display_metadata_and_defaults_the_unrecognized_branch() {
    let mut input = json!({"year": 1990, "month": 1, "day": 1, "hour": 12, "difen": "auto"});
    let chart = xuanyu_contract::mancy_reference_api::calculate("jinkou", &input).unwrap();
    assert_eq!(chart["dateStr"], "");
    assert_eq!(chart["timeStr"], "");
    assert_eq!(chart["difen"], "子");

    input["date"] = json!("原输入日期");
    input["time"] = Value::Null;
    input["realSunTime"] = json!("1990-01-01 11:55:00");
    input["jiedelta"] = json!(4);
    let echoed = xuanyu_contract::mancy_reference_api::calculate("jinkou", &input).unwrap();
    assert_eq!(echoed["dateStr"], input["date"]);
    assert_eq!(echoed["timeStr"], input["time"]);
    assert_eq!(echoed["realSunTime"], input["realSunTime"]);
    assert_eq!(echoed["jiedelta"], input["jiedelta"]);
    assert_eq!(echoed["ganzhi"], chart["ganzhi"]);
}

#[test]
fn auto_uses_calculation_hour_and_true_solar_uses_the_solar_moment() {
    let direct = calculate("1990-01-01", "12:00:00", json!({"difen":"auto","yuejiang":"auto","zhanshi":"auto"}));
    let hour_branch = direct["ganzhi"]["time"].as_str().unwrap().chars().nth(1).unwrap().to_string();
    assert_eq!(direct["difen"], hour_branch);
    let solar = calculate("1990-01-01", "12:00:00", json!({"difen":"auto","timeBasis":"trueSolar"}));
    let moment = solar["realSunTime"].as_str().unwrap();
    let (date,time) = moment.split_once(' ').expect("solar moment");
    let replay = calculate(date,time,json!({"difen":"auto"}));
    assert_eq!(solar["raw"], replay["raw"]);
    assert_eq!(solar["ganzhi"], replay["ganzhi"]);
}
