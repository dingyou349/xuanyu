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
fn turns_and_reconciler_match_reference() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/geomancy-turned-v3132.json")).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 38);
    for case in cases {
        let id = case["id"].as_str().unwrap();
        let mut options = case["options"].as_object().unwrap().clone();
        options.insert("question".into(), json!("audit"));
        let valid = validate(&request(options)).unwrap_or_else(|e| panic!("{id}: {e:?}"));
        assert_eq!(map_arguments(&valid)["turnTo"], case["options"]["turnTo"], "{id}");
        let result = calculate_legacy(&valid).unwrap_or_else(|e| panic!("{id}: {e:?}"));
        let r = &result["reading"];
        let actual = json!({"derived":r["derived"], "reconciler":r["reconciler"],
            "reconHouse":r["settings"]["reconciler_house"], "reconCoincides":r["settings"]["reconciler_modes_coincide"],
            "reconParity":r["technique"]["reconciler_parity"], "tenancy":r["technique"]["tenancy"]});
        assert_eq!(actual, case["expected"], "{id}");
    }
}

#[test]
fn absent_turn_is_unmodified_and_invalid_turns_fail_closed() {
    let valid = validate(&request(Map::new())).unwrap();
    let reading = calculate_legacy(&valid).unwrap();
    assert!(reading["reading"].get("derived").is_none());
    for turn in [json!(0),json!(13),json!(-1),json!(1.5),json!("7")] {
        let options = json!({"turnTo":turn});
        assert!(validate(&request(options.as_object().unwrap().clone())).is_err(), "accepted {options}");
    }
}
