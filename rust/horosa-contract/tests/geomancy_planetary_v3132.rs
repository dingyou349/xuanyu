use horosa_contract::{calculate_legacy, map_arguments, validate};
use serde_json::{json, Map, Value};

fn request(options: Map<String, Value>) -> Value {
    json!({"kind":"geomancy", "name":"audit", "params":{
        "date":"1990-01-01", "time":"12:00:00", "zone":"+08:00",
        "latitude":31.2333333333, "longitude":121.4666666667,
        "gender":"male", "hsys":0, "zodiacal":0, "options":options
    }})
}

#[test]
fn planetary_chart_matches_reference_for_seed_tables_and_optional_stars() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/geomancy-planetary-v3132.json")).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 38);
    for case in cases {
        let id = case["id"].as_str().unwrap();
        let mut options = case["options"].as_object().unwrap().clone();
        options.insert("question".into(), json!("audit"));
        let valid = validate(&request(options)).unwrap_or_else(|e| panic!("{id}: {e:?}"));
        let mapped = map_arguments(&valid);
        for key in ["planetaryChart", "planetaryChartZodiac", "planetaryChartNodes", "planetaryChartExtras"] {
            assert_eq!(mapped[key], case["options"][key], "{id}: {key} mapping");
        }
        let result = calculate_legacy(&valid).unwrap_or_else(|e| panic!("{id}: {e:?}"));
        let r = &result["reading"];
        let actual = json!({"planetaryChart":r.get("planetaryChart").unwrap_or(&Value::Null),
            "settings": {"planetary_chart":r["settings"]["planetary_chart"],
                "planetary_chart_zodiac":r["settings"]["planetary_chart_zodiac"],
                "planetary_chart_nodes":r["settings"]["planetary_chart_nodes"],
                "planetary_chart_extras":r["settings"]["planetary_chart_extras"]},
            "figures16":r["figures16"].as_array().unwrap().iter()
                .map(|f| json!({"nameEn":f["nameEn"],"dots":f["dots"]})).collect::<Vec<_>>()});
        assert_eq!(actual, case["expected"], "{id}");
    }
}

#[test]
fn planetary_options_reject_invalid_values_and_off_preserves_default_output() {
    for options in [json!({"planetaryChart":"true"}),json!({"planetaryChartNodes":1}),
        json!({"planetaryChartExtras":"yes"}),json!({"planetaryChartZodiac":"planetary"})] {
        assert!(validate(&request(options.as_object().unwrap().clone())).is_err(), "accepted {options}");
    }
    let plain = calculate_legacy(&validate(&request(json!({"seed":42}).as_object().unwrap().clone())).unwrap()).unwrap();
    let off = calculate_legacy(&validate(&request(json!({"seed":42,"planetaryChart":false}).as_object().unwrap().clone())).unwrap()).unwrap();
    assert_eq!(plain, off);
    assert!(off["reading"].get("planetaryChart").is_none());
}
