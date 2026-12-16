use xuanyu_contract::{calculate_legacy, validate};
use serde_json::{json, Map, Value};

fn request(options: Map<String, Value>) -> Value {
    json!({"kind":"geomancy", "name":"audit", "params":{
        "date":"1990-01-01", "time":"12:00:00", "zone":"+08:00",
        "latitude":31.2333333333, "longitude":121.4666666667,
        "gender":"male", "hsys":0, "zodiacal":0, "options":options
    }})
}

#[test]
fn sikidy_cast_matches_reference_after_all_rng_consumers() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/geomancy-sikidy-v3132.json")).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 17);
    let mut saw_red = false;
    for case in cases {
        let id = case["id"].as_str().unwrap();
        let mut options = case["options"].as_object().unwrap().clone();
        options.insert("question".into(), json!("audit"));
        let valid = validate(&request(options)).unwrap_or_else(|e| panic!("{id}: {e:?}"));
        let result = calculate_legacy(&valid).unwrap_or_else(|e| panic!("{id}: {e:?}"));
        let reading = &result["reading"];
        let actual = json!({"sikidy":reading.get("sikidy").unwrap_or(&Value::Null),
            "settings":{"chart_mode":reading["settings"]["chart_mode"],"mark_style":reading["settings"]["mark_style"]},
            "figures16":reading["figures16"].as_array().unwrap().iter()
                .map(|f| json!({"nameEn":f["nameEn"],"dots":f["dots"]})).collect::<Vec<_>>()});
        assert_eq!(actual, case["expected"], "{id}");
        saw_red |= reading["sikidy"]["red_sikidy"] == true;
    }
    assert!(saw_red, "reference cases include red Sikidy");
}
