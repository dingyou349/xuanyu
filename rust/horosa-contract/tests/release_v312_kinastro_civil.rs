//! Complete source results for Julian leap day and signed BCE input.
use flate2::read::GzDecoder;
use horosa_contract::{calculate_legacy_at,validate};
use serde_json::{json, Value};
use std::io::Read;
#[path = "support/kinastro_civil_current_source.rs"]
mod kinastro_civil_current_source;
#[path = "support/kinastro_timezone_current_source.rs"]
mod kinastro_timezone_current_source;
#[path = "support/kin_calendar_current_source.rs"]
mod kin_calendar_current_source;
#[path = "support/xianqin_v315_projection.rs"]
mod xianqin_v315_projection;

fn differences(expected:&Value,actual:&Value,path:&str,rows:&mut Vec<String>){
    if rows.len()>=30{return;}
    match (expected,actual){
        (Value::Number(left),Value::Number(right)) if left.as_f64()==right.as_f64()=>{},
        (Value::Object(left),Value::Object(right))=>{
            for (key,value)in left{if let Some(actual)=right.get(key){differences(value,actual,&format!("{path}/{key}"),rows);}else{rows.push(format!("{path}/{key}: missing field"));}}
            for key in right.keys(){if !left.contains_key(key){rows.push(format!("{path}/{key}: unexpected field"));}}
        },
        (Value::Array(left),Value::Array(right))=>{
            if left.len()!=right.len(){rows.push(format!("{path}: length {} vs {}",left.len(),right.len()));}
            for(index,(left,right))in left.iter().zip(right).enumerate(){differences(left,right,&format!("{path}/{index}"),rows);}
        },
        _ if expected!=actual=>rows.push(format!("{path}: {expected} vs {actual}")),
        _=>{}
    }
}
fn check(kind:&str){
    let bytes=if matches!(kind,"wuzhao"|"wangji"){include_bytes!("data/v312-wuzhao-wangji-civil.json.gz").as_slice()}else{include_bytes!("data/v312-kinastro-civil.json.gz").as_slice()};
    let mut raw=String::new();GzDecoder::new(bytes).read_to_string(&mut raw).unwrap();
    let fixture:Value=serde_json::from_str(&raw).unwrap();
    assert_eq!(fixture["sourceRelease"],"v3.12.0");
    let cases=fixture["cases"].as_array().unwrap().iter().filter(|case|case["request"]["kind"]==kind).collect::<Vec<_>>();
    assert!(cases.len()>=2,"{kind}: missing independent source coverage");
    for case in cases{
        let input=validate(&case["request"]).unwrap();let actual=calculate_legacy_at(&input,(2026,10,29)).unwrap_or_else(|error|panic!("{}: {error:?}",case["id"]));
        let mut expected=case["result"].clone();
        kinastro_civil_current_source::apply(case,&mut expected);
        kinastro_timezone_current_source::apply_civil(case,&mut expected);
        kin_calendar_current_source::apply(kind,&mut expected);
        if kind=="xianqin"{
            xianqin_v315_projection::apply("civil",case["id"].as_str().unwrap(),&case["request"]["params"],&mut expected);
        }
        if kind=="qizhengkin"{
            kinastro_timezone_current_source::apply_qizheng_rule_projection(&mut expected);
            kinastro_timezone_current_source::apply_qizheng_daxian_v315(&mut expected);
        }
        if actual!=expected{
            let mut rows=Vec::new();differences(&expected,&actual,"",&mut rows);
            assert!(rows.is_empty(),"{} whole source result mismatch:\n{}",case["id"],rows.join("\n"));
        }
    }
}
macro_rules! kind_test{($name:ident,$kind:literal)=>{#[test]fn $name(){check($kind);}};}
kind_test!(civil_chunzi,"chunzi");kind_test!(civil_fendjing,"fendjing");kind_test!(civil_nanji,"nanji");
kind_test!(civil_qizhengkin,"qizhengkin");kind_test!(civil_shaozi,"shaozi");kind_test!(civil_tieban,"tieban");
kind_test!(civil_beiji,"beiji");kind_test!(civil_xianqin,"xianqin");
kind_test!(civil_wuzhao,"wuzhao");kind_test!(civil_wangji,"wangji");

fn calculate(kind: &str, date: &str, time: &str, options: Value) -> Value {
    let request = json!({"kind":kind, "name":"历法边界", "params":{
        "date":date, "time":time, "zone":"+08:00",
        "latitude":39.9, "longitude":116.4, "gender":"male", "options":options
    }});
    calculate_legacy_at(&validate(&request).unwrap(), (2026, 11, 24)).unwrap()
}

// Expectations below were recorded by invoking the v3.15.0 Python
// controllers at b4c252f0 with synthetic civil inputs.
#[test]
fn huangji_cycle_year_follows_lunar_new_year() {
    for (date, lunar_year, month, shi, pillars, term) in [
        ("1990-01-01", 1989, 12, 2301, ["己巳", "丙子", "丙寅", "甲午", "甲子"], "冬至"),
        ("2013-01-03", 2012, 11, 2301, ["壬辰", "壬子", "己巳", "庚午", "甲子"], "冬至"),
        ("2013-02-08", 2012, 12, 2301, ["癸巳", "甲寅", "乙巳", "壬午", "甲子"], "立春"),
        ("2013-02-10", 2013, 1, 2302, ["癸巳", "甲寅", "丁未", "丙午", "甲子"], "立春"),
    ] {
        let pan = calculate("wangji", date, "12:00:00", json!({}));
        assert_eq!(pan["raw"]["日期"], format!("{date} 12:00"));
        assert_eq!(pan["raw"]["干支"], json!(pillars), "{date}");
        assert_eq!(pan["raw"]["世"], shi, "{date}");
        assert_eq!(pan["lunarDate"]["year"], lunar_year, "{date}");
        assert_eq!(pan["lunarDate"]["month"], month, "{date}");
        assert_eq!(pan["solarTerm"], term, "{date}");
        assert!(
            pan["fullText"].as_str().unwrap().contains(&format!("節氣︰{term}")),
            "{date}"
        );
    }
}

#[test]
fn kin_year_and_month_pillars_follow_the_wall_clock_at_lichun() {
    for (date, time, pillars, wuzhao_term) in [
        ("2024-02-03", "23:30:00", ["癸卯", "乙丑", "戊戌", "壬子"], "大寒"),
        ("2024-02-04", "16:25:00", ["癸卯", "乙丑", "戊戌", "庚申"], "大寒"),
        ("2024-02-04", "16:26:00", ["甲辰", "丙寅", "戊戌", "庚申"], "大寒"),
    ] {
        let wangji = calculate("wangji", date, time, json!({}));
        let wuzhao = calculate("wuzhao", date, time, json!({}));
        let taiyi = calculate("taiyi", date, time, json!({"style":0}));
        assert_eq!(wangji["raw"]["干支"].as_array().unwrap()[..4], json!(pillars).as_array().unwrap()[..], "皇极 {date} {time}");
        assert_eq!(wuzhao["ganzhi"]["raw"].as_array().unwrap()[..4], json!(pillars).as_array().unwrap()[..], "五兆 {date} {time}");
        assert_eq!(wuzhao["solarTerm"], wuzhao_term, "{date} {time}");
        for (key, expected) in ["year", "month", "day", "time"].into_iter().zip(pillars) {
            assert_eq!(taiyi["ganzhi"][key], expected, "太乙 {date} {time} {key}");
        }
    }
}

#[test]
fn shenyishu_uses_the_entered_minute_with_auto_hours() {
    for (date, time, options, total, pillars) in [
        ("2024-02-03", "23:30:00", json!({}), 671, ["癸卯", "乙丑", "戊戌", "壬子"]),
        ("2024-02-04", "16:25:00", json!({}), 665, ["癸卯", "乙丑", "戊戌", "庚申"]),
        ("2024-02-04", "16:26:00", json!({}), 487, ["甲辰", "丙寅", "戊戌", "庚申"]),
        ("2024-02-04", "16:27:00", json!({"hourSource":"manual","manualHour":16}), 665, ["癸卯", "乙丑", "戊戌", "庚申"]),
        ("2024-03-05", "10:21:00", json!({}), 307, ["甲辰", "丙寅", "戊辰", "丁巳"]),
        ("2024-03-05", "10:22:00", json!({}), 339, ["甲辰", "丁卯", "戊辰", "丁巳"]),
    ] {
        let pan = calculate("shenyishu", date, time, options);
        assert_eq!(pan["timeStr"], time);
        assert_eq!(pan["shenyishu"]["total"], total, "{date} {time}");
        for (pillar, expected) in pan["shenyishu"]["pillars"].as_array().unwrap().iter().zip(pillars) {
            assert_eq!(pillar["ganzhi"], expected, "{date} {time}");
        }
    }
}

#[test]
fn shaozi_yuanhui_uses_the_civil_birth_year_and_year_pillar() {
    for (date, options, year) in [
        ("1990-05-17", json!({}), 1990),
        ("1990-01-20", json!({"yearGz":"己巳"}), 1989),
        ("1990-05-17", json!({"yearGz":"甲子"}), 1990),
        ("1990-05-17", json!({"yearGz":"辛未"}), 1991),
    ] {
        let pan = calculate("shaozi", date, "08:30:00", options);
        assert_eq!(pan["full"]["yuanhui"]["birth_year"], year);
        assert_eq!(pan["full"]["yuanhui"]["cycles"]["birth_year"], year);
        let section = pan["sections"].as_array().unwrap().iter()
            .find(|section| section["title"] == "元会运世").unwrap();
        assert_eq!(section["rows"], json!([
            {"label":"出生年", "value":year.to_string()},
            {"label":"元会运世", "value":"第1元 · 第1会 · 第3运 · 第9世"},
            {"label":"人生阶段", "value":"中晚年（收获期） - 成果展现、社会地位稳固"},
            {"label":"时代阶段", "value":"上升发展期"}
        ]));
    }
}
