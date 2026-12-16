use xuanyu_contract::{calculate_legacy, validate};
use serde_json::{json, Value};

// The fixture comes from the installed Java /ziwei/birth for synthetic births.
// Replacing the Java-compatible route with the local JS chart, or dropping the
// clock/day-boundary options, must change at least one of these observations.
#[test]
fn ziwei_java_birth_keeps_day_boundary_leap_and_patterns() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../web/tests/fixtures/ai-ziwei-java-compat-v313.json"
    )).unwrap();
    for case in fixture["cases"].as_array().unwrap() {
        let source = &case["request"];
        let id = case["id"].as_str().unwrap();
        let mut options = json!({ "timeAlg":source["timeAlg"],
            "after23NewDay":source["after23NewDay"] == 1,
            "lateZiHourUseNextDay":source["lateZiHourUseNextDay"] == 1 });
        if let Some(table) = source.get("sihua") {
            options["sihua"] = json!(table.to_string());
        }
        let request = json!({"kind":"ziwei", "name":"测试", "params":{
            "date": source["date"], "time": source["time"], "zone": source["zone"],
            "latitude":31.2, "longitude":if id == "solar-cross-day" { 100.0 } else { 121.5 },
            "gender":if source["gender"] == 0 { "female" } else { "male" },
            "options": options
        }});
        let validated = validate(&request).unwrap_or_else(|e| panic!("{id} validation: {e:?}"));
        let result = calculate_legacy(&validated).unwrap_or_else(|e| panic!("{id} calculation: {e:?}"));
        let expected = &case["expected"];
        let chart = &result["chart"];
        for key in ["lifeHouseIndex", "bodyHouseIndex", "ziweiIndex", "wuxingJu"] {
            assert_eq!(chart[key], expected[key], "{id}: {key}");
        }
        for key in ["monthInt", "dayInt", "leap", "time"] {
            assert_eq!(chart["nongli"][key], expected["nongli"][key], "{id}: nongli.{key}");
        }
        for key in ["year", "month", "day", "time"] {
            assert_eq!(chart["bazi"]["bazi"][key]["ganzi"], expected["pillars"][key], "{id}: {key} pillar");
        }
        for (index, house) in chart["houses"].as_array().unwrap().iter().enumerate() {
            for key in ["name", "ganzi"] {
                assert_eq!(house[key], expected["houses"][index][key], "{id}: house {index} {key}");
            }
            for key in ["starsMain", "starsAssist", "starsOthersGood", "starsOthersBad"] {
                let names: Vec<Value> = house[key].as_array().unwrap().iter()
                    .map(|star| star["name"].clone()).collect();
                assert_eq!(Value::Array(names), expected["houses"][index][key], "{id}: house {index} {key}");
            }
            let year_sihua: Vec<Value> = ["starsMain", "starsAssist", "starsEvil", "starsOthersGood", "starsOthersBad", "starsSmall"]
                .iter().flat_map(|key| house[key].as_array().unwrap().iter())
                .filter(|star| star["sihua"].as_str().is_some_and(|s| !s.is_empty()))
                .map(|star| json!({"name":star["name"], "sihua":star["sihua"]})).collect();
            assert_eq!(Value::Array(year_sihua), expected["houses"][index]["yearSihua"], "{id}: house {index} sihua");
            let reverse: Vec<Value> = ["starsMain", "starsAssist", "starsEvil", "starsOthersGood", "starsOthersBad", "starsSmall"]
                .iter().flat_map(|key| house[key].as_array().unwrap().iter())
                .filter(|star| star["sihuaGan"].is_object())
                .map(|star| json!({"name":star["name"], "sihuaGan":star["sihuaGan"]})).collect();
            assert_eq!(Value::Array(reverse), expected["houses"][index]["reverseSihua"], "{id}: house {index} reverse sihua");
        }
        let patterns: Vec<Value> = result["patterns"].as_array().unwrap().iter()
            .map(|p| json!({"name":p["name"], "broken":p["broken"]})).collect();
        assert_eq!(Value::Array(patterns), expected["patterns"], "{id}: patterns");
    }
}

#[test]
fn ziwei_sihua_accepts_empty_overrides_and_rejects_malformed_tables() {
    let mut request = json!({"kind":"ziwei", "name":"测试", "params": {
        "date":"1990-05-18", "time":"16:30:25", "zone":"+08:00",
        "latitude":31.2, "longitude":121.5, "gender":"female",
        "options": {"timeAlg":1}
    }});
    let default_result = calculate_legacy(&validate(&request).unwrap()).unwrap();
    assert_eq!(default_result["chart"]["timeAlg"], 1);
    assert_eq!(default_result["chart"]["nongli"]["birth"], "1990-05-18 16:30:25");
    assert_eq!(default_result["chart"]["nongli"]["jdn"], json!(2448029.8544560187));

    // Installed Java /ziwei/birth returns the same full Result with either
    // no override or an empty object, which adds nothing to the default table.
    request["params"]["options"]["sihua"] = json!("{}");
    let empty_result = calculate_legacy(&validate(&request).unwrap()).unwrap();
    assert!(empty_result == default_result, "empty and omitted four-transformation tables produced different charts");

    request["params"]["options"]["sihua"] = json!("{\"甲\":[\"廉贞\",\"破军\",\"武曲\",\"太阳\"]}");
    let partial_result = calculate_legacy(&validate(&request).unwrap()).unwrap();
    assert!(partial_result == default_result, "restating the default 甲 row changed the chart");

    // The contract still requires four stars for every supplied stem.
    for raw in ["not json", "[]", "{\"庚\":[\"太阳\"]}"] {
        request["params"]["options"]["sihua"] = json!(raw);
        assert!(validate(&request).is_err(), "invalid table was accepted: {raw}");
    }
}
