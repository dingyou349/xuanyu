use horosa_contract::{calculate_legacy, validate};
use serde_json::{json, Map, Value};

fn request(options: Map<String, Value>) -> Value {
    json!({"kind":"geomancy", "name":"audit", "params":{
        "date":"1990-01-01", "time":"12:00:00", "zone":"+08:00",
        "latitude":31.2333333333, "longitude":121.4666666667,
        "gender":"male", "hsys":0, "zodiacal":0, "options":options
    }})
}

#[test]
fn ifa_structural_comparison_matches_reference_without_geometric_interpretation() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/geomancy-ifa-v3132.json")).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 19);
    let mut saw_meji = false;
    let mut saw_pair = false;
    for case in cases {
        let id = case["id"].as_str().unwrap();
        let mut options = case["options"].as_object().unwrap().clone();
        options.insert("question".into(), json!("audit"));
        let valid = validate(&request(options)).unwrap_or_else(|e| panic!("{id}: {e:?}"));
        let result = calculate_legacy(&valid).unwrap_or_else(|e| panic!("{id}: {e:?}"));
        let reading = &result["reading"];
        let actual = json!({"ifa":reading.get("ifa").unwrap_or(&Value::Null),
            "culturalNotice":reading.get("culturalNotice").unwrap_or(&Value::Null),
            "structuralOnly":reading.get("structuralOnly").unwrap_or(&Value::Null),"technique":reading["technique"],
            "settings":{"chart_mode":reading["settings"]["chart_mode"],"mark_style":reading["settings"]["mark_style"],
                "direction":reading["settings"]["direction"],"reconciler":reading["settings"]["reconciler"],
                "names_system":reading["settings"]["names_system"]},
            "figures16":reading["figures16"].as_array().unwrap().iter()
                .map(|f| json!({"nameEn":f["nameEn"],"dots":f["dots"]})).collect::<Vec<_>>()});
        assert_eq!(actual, case["expected"], "{id}");
        saw_meji |= reading["ifa"]["is_meji"] == true;
        saw_pair |= reading["ifa"]["is_meji"] == false;
    }
    assert!(saw_meji && saw_pair, "reference cases include Meji and paired forms");
}
