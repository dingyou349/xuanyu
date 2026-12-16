//! Synthetic request samples checked against the v3.13.2 reference service.
use xuanyu_contract::{calculate_legacy_at, validate};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

fn request(kind: &str, options: Value) -> Value {
    json!({"kind":kind,"name":"对照","params":{
        "date":"1990-01-01","time":"12:00:00","zone":"+08:00",
        "latitude":30.0,"longitude":120.0,"gender":"male","options":options
    }})
}
fn calculate(kind: &str, options: Value) -> Value {
    calculate_legacy_at(&validate(&request(kind,options)).unwrap(),(2026,11,6)).unwrap()
}

#[test]
fn shaozi_ke_and_key_control_real_result_and_snapshot() {
    let enabled=calculate("shaozi",json!({"ke":"三刻","useKey":true}));
    assert_eq!(enabled["ke"],"三刻");
    assert_eq!(enabled["full"]["input"]["ke"],"午三");
    assert_eq!(enabled["full"]["key"]["名稱"],"震 泰爻");
    assert!(enabled["snapshot"].as_str().unwrap().contains("刻数：三刻"));
    let disabled=calculate("shaozi",json!({"ke":"七刻","useKey":false}));
    assert_eq!(disabled["full"]["input"]["ke"],"午七");
    assert!(disabled["full"].get("key").is_none());
    assert!(disabled["snapshot"].as_str().unwrap().contains("64钥匙细调：关闭"));
    assert!(validate(&request("shaozi",json!({"ke":"九刻"}))).is_err());
}

#[test]
fn fendjing_manual_stems_select_real_two_gan_table_and_auto_ignores_them() {
    let manual=calculate("fendjing",json!({"stemOverride":true,"yearStem":"甲","hourStem":"乙"}));
    assert_eq!(manual["fendjing"]["twoGanKey"],"甲乙");
    assert_eq!(manual["fendjing"]["minggeName"],"流水鸳鸯格");
    assert_eq!(manual["fendjing"]["stemOverride"],true);
    assert!(manual["snapshot"].as_str().unwrap().contains("手动指定"));
    let automatic=calculate("fendjing",json!({"stemOverride":false,"yearStem":"甲","hourStem":"乙"}));
    assert_eq!(automatic["fendjing"]["twoGanKey"],"己甲");
    assert_eq!(automatic["fendjing"]["stemOverride"],false);
    assert!(validate(&request("fendjing",json!({"stemOverride":true,"yearStem":"天"}))).is_err());
}

#[test]
fn nanji_options_drive_queries_and_manual_pillars() {
    let selected=calculate("nanji",json!({"nanjiSection":"午部","nanjiJianchu":"執","nanjiXiu":"井",
        "nanjiPasswordCode":"跳重","nanjiChart":6,"nanjiPalace":"亥","nanjiDegree":0.0}));
    assert_eq!(selected["nanji"]["query"]["code"],"执井");
    assert_eq!(selected["nanji"]["query"]["count"],1);
    assert_eq!(selected["nanji"]["password"]["meaning"],"克夫");
    assert_eq!(selected["nanji"]["divine"]["chart"],6);
    assert_eq!(selected["nanji"]["divine"]["palace"],"亥");
    assert_eq!(selected["nanji"]["divine"]["degree"],0.0);
    let manual=calculate("nanji",json!({"nanjiMode":"manual","nanjiLunarYear":2000,"nanjiSolarMonth":4,
        "nanjiHourZhi":"卯","nanjiAfterLichun":false,"nanjiDayGan":"甲","nanjiDayZhi":"子"}));
    assert_eq!(manual["nanji"]["modeLabel"],"手动古法");
    assert_eq!(manual["nanji"]["fourPillars"]["year"],"己卯");
    assert_eq!(manual["nanji"]["fourPillars"]["month"],"己巳");
    assert_eq!(manual["nanji"]["fourPillars"]["day"],"甲子");
    assert_eq!(manual["nanji"]["fourPillars"]["hour"],"丁卯");
    let invalid=calculate("nanji",json!({"nanjiMode":"manual","nanjiDayGan":"甲","nanjiDayZhi":"丑"}));
    assert_eq!(invalid["nanji"]["fourPillars"]["day"],"甲日");
    assert_eq!(invalid["nanji"]["dayPillarNote"], "日支“丑”与日干“甲”阴阳不合(六十甲子无此柱),未用");
    let only_branch=calculate("nanji",json!({"nanjiMode":"manual","nanjiDayZhi":"丑"}));
    assert_eq!(only_branch["nanji"]["fourPillars"]["day"], "丙寅");
    assert_eq!(only_branch["nanji"]["dayPillarNote"], "日支“丑”与日干“丙”阴阳不合(六十甲子无此柱),未用,按本命日支");
    let only_stem=calculate("nanji",json!({"nanjiMode":"manual","nanjiDayGan":"乙"}));
    assert_eq!(only_stem["nanji"]["fourPillars"]["day"], "乙日");
    assert_eq!(only_stem["nanji"]["dayPillarNote"], "本命日支“寅”与所选日干“乙”阴阳不合,日支未定");
    assert!(validate(&request("nanji",json!({"nanjiDegree":30.5}))).is_err());
}

#[test]
fn nanji_reference_password_is_preserved_across_workbench_and_compatibility_apis() {
    let options = json!({"nanjiPasswordCode":"花牌同乾"});
    let legacy = calculate("nanji", options.clone());
    let reference = xuanyu_contract::mancy_reference_api::calculate("nanji", &json!({
        "date":"1990-01-01", "time":"12:00:00", "zone":"+08:00", "gender":"male",
        "nanjiPasswordCode":"花牌同乾"
    })).unwrap();
    assert_eq!(legacy["nanji"]["password"]["all"][7]["code"], "花牌同乾");
    assert_eq!(legacy["nanji"]["password"]["code"], "花牌同乾");
    assert_eq!(legacy["nanji"]["divine"]["extraCode"], "花牌同乾");
    assert_eq!(legacy["capabilities"]["passwords"][7]["label"], "花牌同乾");
    assert_eq!(reference["nanji"]["password"]["all"][7]["code"], "花牌同乾");
    assert_eq!(reference["nanji"]["password"]["code"], "花牌同乾");
    assert_eq!(reference["nanji"]["divine"]["extraCode"], "花牌同乾");

    let invalid = xuanyu_contract::mancy_reference_api::calculate("nanji", &json!({
        "date":"1990-01-01", "time":"12:00:00", "zone":"+08:00", "gender":"male",
        "nanjiMode":"manual", "nanjiDayGan":"甲", "nanjiDayZhi":"丑"
    })).unwrap();
    assert_eq!(invalid["nanji"]["dayPillarNote"], "日支“丑”与日干“甲”阴阳不合(六十甲子无此柱),未用");
}

#[test]
fn nanji_reference_password_accepts_known_simplified_aliases() {
    for (field, code, meaning) in [
        ("nanjiPasswordCode", "财胜局", "流年财运"),
        ("passwordCode", "则要荆茨", "出生时刻，妻子及其五行"),
        ("passwordCode", "海异山同", "同父异母，东方南方为大运"),
        // The reference's limited character map does not convert 脱 to 脫.
        ("nanjiPasswordCode", "将脱这际", "此密码手稿未公开，需自行参悟十八星图。"),
    ] {
        let mut input = json!({"date":"1990-01-01", "time":"12:00:00", "zone":"+08:00", "gender":"male"});
        input[field] = json!(code);
        let result = xuanyu_contract::mancy_reference_api::calculate("nanji", &input).unwrap();
        assert_eq!(result["nanji"]["password"]["code"], code, "{field}={code}");
        assert_eq!(result["nanji"]["password"]["meaning"], meaning, "{field}={code}");
        assert_eq!(result["nanji"]["divine"]["extraCode"], code, "{field}={code}");
    }
    let mut input = json!({"date":"1990-01-01", "time":"12:00:00", "zone":"+08:00", "gender":"male",
        "nanjiPasswordCode":"跳重", "passwordCode":"财胜局"});
    let result = xuanyu_contract::mancy_reference_api::calculate("nanji", &input).unwrap();
    assert_eq!(result["nanji"]["password"]["meaning"], "克夫");
    input["nanjiPasswordCode"] = json!("");
    let result = xuanyu_contract::mancy_reference_api::calculate("nanji", &input).unwrap();
    assert_eq!(result["nanji"]["password"]["meaning"], "流年财运");
    assert!(validate(&request("nanji", json!({"nanjiPasswordCode":"财胜局"}))).is_err());
    assert_eq!(calculate("nanji", json!({"nanjiPasswordCode":"財勝局"}))["nanji"]["password"]["meaning"], "流年财运");
}

#[test]
fn chunzi_workbench_preserves_gender_and_search_options() {
    // Reference /chunzi/pan with the same synthetic date and inputs.
    let output = calculate("chunzi", json!({
        "chunziSex":"female", "chunziKeMode":"manual", "chunziKe":8,
        "chunziLunarMode":"manual", "chunziLunarMonth":5, "chunziLunarDay":12,
        "chunziResultLimit":10, "chunziMansion":"虛", "chunziHourBranch":"卯",
        "chunziLookupCode":"毕龙6巳、室巨9未", "chunziKeyword":"妻宫", "chunziTags":"先去父,石皮"
    }));
    let c = &output["chunzi"];
    assert_eq!(c["genderLabel"], "坤造");
    assert_eq!(c["keValue"], 8);
    assert_eq!(c["lunarText"], "5月12日");
    assert_eq!(c["resultLimit"], 10);
    assert_eq!(c["search"]["lookupResults"]["count"], 2);
    assert_eq!(c["search"]["lookupResults"]["results"][0]["code"], "毕龙6巳");
    assert_eq!(c["search"]["keyword"]["count"], 10);
    assert_eq!(c["search"]["keyword"]["results"][0]["code"], "女土9巳");
    assert_eq!(c["search"]["tags"]["count"], 8);
    assert_eq!(c["search"]["mansion"]["mansion"], "虚");
    assert_eq!(c["search"]["hour"]["branch"], "卯");
    let off = calculate("chunzi", json!({"chunziSex":"male", "chunziKeMode":"none", "chunziLunarMode":"none"}));
    assert_eq!(off["chunzi"]["keValue"], Value::Null);
    assert_eq!(off["chunzi"]["lunarText"], "不取");
    assert_eq!(off["chunzi"]["monthDayCodes"].as_array().unwrap().len(), 0);
    assert!(validate(&request("chunzi",json!({"chunziLunarMonth":13}))).is_err());
}

#[test]
fn chunzi_spouse_explanation_follows_reference_for_wife_is_zodiac() {
    let output = calculate("chunzi", json!({"chunziMansion":"亢"}));
    let item = output["chunzi"]["search"]["mansion"]["results"]
        .as_array().unwrap().iter().find(|item| item["code"] == "亢土18未").unwrap();
    assert!(item["verse"].as_str().unwrap().contains("妻是属羊"));
    assert_eq!(item["explain"]["spouse_zodiac"], Value::Null);
}

#[test]
fn automatic_modes_ignore_valid_inactive_manual_fields() {
    let beiji = calculate("beiji", json!({"beijiKeMode":"auto"}));
    let beiji_with_manual = calculate("beiji", json!({"beijiKeMode":"auto", "beijiKe":1}));
    assert_eq!(beiji_with_manual["beiji"], beiji["beiji"]);

    let nanji = calculate("nanji", json!({"nanjiMode":"solar"}));
    let nanji_with_manual = calculate("nanji", json!({
        "nanjiMode":"solar", "nanjiLunarYear":2000, "nanjiSolarMonth":4,
        "nanjiAfterLichun":false, "nanjiDayGan":"甲", "nanjiDayZhi":"子", "nanjiHourZhi":"卯"
    }));
    assert_eq!(nanji_with_manual["nanji"], nanji["nanji"]);

    for mode in ["auto", "none"] {
        let chunzi = calculate("chunzi", json!({"chunziKeMode":mode, "chunziLunarMode":mode}));
        let chunzi_with_manual = calculate("chunzi", json!({
            "chunziKeMode":mode, "chunziKe":1, "chunziLunarMode":mode,
            "chunziLunarMonth":5, "chunziLunarDay":12
        }));
        assert_eq!(chunzi_with_manual["chunzi"], chunzi["chunzi"], "{mode}");
    }
}

#[test]
fn beiji_workbench_uses_manual_ke_and_search() {
    // Reference /beiji/pan with the same synthetic date and inputs.
    let output=calculate("beiji",json!({"beijiSex":"female","beijiKeMode":"manual","beijiKe":1,
        "beijiLookupCode":"1111","beijiKeyword":"姻緣"}));
    let b=&output["beiji"];
    assert_eq!(output["gender"],"女");
    assert_eq!(b["keValue"],1);
    assert_eq!(b["autoKeValue"],5);
    assert_eq!(b["colIndex"],2);
    assert_eq!(b["dayun"][0]["direction"],"顺");
    assert_eq!(b["search"]["lookup"]["code"],"1111");
    assert_eq!(b["search"]["count"],69);
    assert_eq!(b["search"]["results"][0]["code"],"1286");
    assert!(output["sections"].as_array().unwrap().iter().any(|s| s["title"]=="条文检索"));
    assert!(validate(&request("beiji",json!({"beijiKe":9}))).is_err());
}

#[test]
fn main_shaozi_manual_pillars_drive_the_four_digit_chart() {
    let output = calculate("shaozi", json!({"yearGz":"甲子","monthGz":"丙寅","dayGz":"甲子","hourGz":"甲子"}));
    assert_eq!(output["pillarOverride"], true);
    for (index, expected) in ["甲子", "丙寅", "甲子", "甲子"].iter().enumerate() {
        assert_eq!(output["pillars"][index]["ganzhi"], *expected);
    }
    assert_ne!(output["shaozi"], calculate("shaozi", json!({}))["shaozi"]);
}

#[test]
fn main_tieban_accepts_complete_witness_and_period_options() {
    let output = calculate("tieban", json!({"method":"kunji","startAge":0,"dayunSteps":12,
        "fatherBirthYear":1960,"motherBirthYear":1962,"siblingsInfo":"兄弟二人",
        "maritalStatus":"已婚","childrenInfo":"一子一女","yearGz":"甲子"}));
    assert_eq!(output["startAge"], 0);
    assert_eq!(output["dayunSteps"], 12);
    assert_eq!(output["pillars"][0]["ganzhi"], "甲子");
    assert_eq!(output["tieban"]["witness"]["siblingsInfo"], "兄弟二人");
    assert_eq!(output["tieban"]["witness"]["maritalStatus"], "已婚");
    assert_eq!(output["tieban"]["witness"]["childrenInfo"], "一子一女");
    assert_eq!(output["tieban"]["dayun"].as_array().unwrap().len(), 12);
}

#[test]
fn main_tieban_high_years_follow_the_reference_datetime_boundary() {
    let fields = [
        ("fatherBirthYear", "父亲生年"),
        ("fatherDeathYear", "父亲卒年"),
        ("motherBirthYear", "母亲生年"),
        ("motherDeathYear", "母亲卒年"),
    ];
    let plain = calculate("tieban", json!({"method":"kunji"}));
    for year in [10000, 16799] {
        let mut options = json!({"method":"kunji"});
        for (key, _) in fields {
            options[key] = json!(year);
        }
        let result = calculate("tieban", options);
        for key in ["raw", "kunji", "dayun"] {
            assert_eq!(result["tieban"][key], plain["tieban"][key], "{year}: {key}");
        }

        let witness = result["sections"].as_array().unwrap().iter()
            .find(|section| section["title"] == "六亲佐证").unwrap();
        let year = year.to_string();
        for (key, label) in fields {
            assert_eq!(result["tieban"]["witness"][key], year);
            assert!(witness["rows"].as_array().unwrap().iter()
                .any(|row| row["label"] == label && row["value"] == year));
            assert!(result["snapshot"].as_str().unwrap().contains(&format!("{label}：{year}")));
        }
    }

    let calendar_year = calculate("tieban", json!({"method":"kunji","fatherBirthYear":9999}));
    assert_ne!(calendar_year["tieban"]["kunji"]["ke"], plain["tieban"]["kunji"]["ke"]);
    assert!(validate(&request("tieban", json!({"fatherBirthYear":16800}))).is_err());
}

#[test]
fn current_workbench_preserves_qian_as_a_domain_term() {
    let shaozi=calculate("shaozi",json!({}));
    assert!(shaozi["snapshot"].as_str().unwrap().contains("时位：1（乾）"));
    let beiji=calculate("beiji",json!({}));
    assert!(!beiji["snapshot"].as_str().unwrap().contains("干宫"));
}

#[test]
fn beiji_timezone_labels_follow_the_direct_reference_helper() {
    // This fixture executes the current Python formatter itself. It is a
    // helper-level source probe, not nine independent HTTP recordings.
    let bytes = include_bytes!("../test-data/kinastro-timezone-helper-current-source.json");
    assert_eq!(format!("{:x}", Sha256::digest(bytes)), "893a8a7bdb91819a14ff0bd798c6e888ede4447920fdfeddad181e24a2224e2b");
    let source: Value = serde_json::from_slice(bytes).unwrap();
    assert_eq!(source["git"]["head"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
    let cases = source["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 9);
    for case in cases {
        let zone = case["input"].as_str().unwrap();
        let mut input = request("beiji", json!({}));
        input["params"]["zone"] = json!(zone);
        let output = calculate_legacy_at(&validate(&input).unwrap(), (2026,11,6)).unwrap();
        assert_eq!(output["timezone"].as_f64(), case["numericHours"].as_f64(), "numeric timezone for {zone}");
        assert_eq!(output["timezoneText"], case["label"], "timezone label for {zone}");
        assert_eq!(output["sections"][0]["rows"][2]["value"], case["label"], "timezone row for {zone}");
        let line = format!("时区：{}", case["label"].as_str().unwrap());
        assert!(output["snapshot"].as_str().unwrap().lines().any(|value| value == line), "timezone snapshot for {zone}");
    }
}

#[test]
fn suanpan_dayun_keeps_zero_age_and_verse_numbers_in_sections_and_text() {
    let output = calculate("tieban", json!({"method":"suanpan","startAge":0,"dayunSteps":12}));
    let section = output["sections"].as_array().unwrap().iter().find(|s| s["title"] == "大运").unwrap();
    let rows = section["rows"].as_array().unwrap();
    assert_eq!(rows.len(),12);
    assert_eq!(rows[0]["label"],"0岁");
    assert!(rows[0]["value"].as_str().unwrap().starts_with("2030｜"));
    assert_eq!(rows[11]["label"],"110岁");
    assert!(rows[11]["value"].as_str().unwrap().starts_with("2140｜"));
    let text=output["snapshot"].as_str().unwrap();
    assert!(text.contains("0岁") && text.contains("2030｜"));
    assert!(text.contains("110岁") && text.contains("2140｜"));
}

#[test]
fn impossible_ganzhi_overrides_are_rejected_but_empty_or_non_ganzhi_fall_back() {
    for kind in ["shaozi","tieban"] {
        for field in ["yearGz","monthGz","dayGz","hourGz"] {
            let mut options=json!({});
            options[field]=json!("甲丑");
            assert!(validate(&request(kind,options)).is_err(),"{kind} {field} accepted impossible pair");
            for allowed in ["甲子","乙丑","","坏柱"] {
                let mut options=json!({});
                options[field]=json!(allowed);
                assert!(validate(&request(kind,options)).is_ok(),"{kind} {field} rejected {allowed}");
            }
        }
    }
}
