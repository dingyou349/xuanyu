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
fn seeded_cast_methods_match_reference_and_keep_their_provenance() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/geomancy-cast-methods-v3132.json")).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 10);
    for case in cases {
        let id = case["id"].as_str().unwrap();
        let mut options = case["options"].as_object().unwrap().clone();
        options.insert("question".into(), json!("audit"));
        let valid = validate(&request(options)).unwrap_or_else(|e| panic!("{id}: {e:?}"));
        let result = calculate_legacy(&valid).unwrap_or_else(|e| panic!("{id}: {e:?}"));
        let reading = &result["reading"];
        let actual = json!({
            "seed":reading["seed"], "castMethod":reading["settings"]["cast_method"],
            "castNumbers":reading["settings"]["cast_numbers"],
            "figures16":reading["figures16"].as_array().unwrap().iter().map(|f| json!({"nameEn":f["nameEn"],"dots":f["dots"]})).collect::<Vec<_>>(),
            "ascendantFigure":reading["ascendantFigure"]["nameEn"], "ascendantSign":reading["ascendantSign"],
        });
        assert_eq!(actual, case["expected"], "{id}");
    }
}

#[test]
fn entropy_cast_records_replay_through_the_normal_contract() {
    let options = json!({"castMethod":"dice","ascSource":"fresh_points","houseProjection":"astro_bytwelves",
        "planetaryChart":true});
    let valid = validate(&request(options.as_object().unwrap().clone())).unwrap();
    let result = calculate_legacy(&valid).unwrap();
    let seed = result["reading"]["seed"].as_str().unwrap();
    assert_eq!(seed.len(), 388);
    assert!(seed.starts_with("tr1-"));
    let mut replay = options.as_object().unwrap().clone();
    replay.insert("seed".into(), json!(seed));
    let valid = validate(&request(replay)).unwrap();
    assert_eq!(calculate_legacy(&valid).unwrap(), result);
}

#[test]
fn cast_method_validation_and_python_arguments_preserve_intent() {
    for options in [json!({"castMethod":"unknown"}), json!({"castMethod":"numbers"}),
        json!({"castMethod":"time", "castNumbers":"1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16"})] {
        assert!(validate(&request(options.as_object().unwrap().clone())).is_err(), "accepted {options}");
    }
    let time = validate(&request(json!({"seed":0,"castMethod":"time"}).as_object().unwrap().clone())).unwrap();
    let time_args = map_arguments(&time);
    assert_eq!(time_args["castMethod"], "time");
    assert_eq!(time_args["timeSeed"], 0);
    assert!(time_args.get("seed").is_none());
    let dice = validate(&request(json!({"seed":0,"castMethod":"dice"}).as_object().unwrap().clone())).unwrap();
    let dice_args = map_arguments(&dice);
    assert_eq!(dice_args["castMethod"], "dice");
    // The reference uses Python's `seed or manualSeed`; string zero remains explicit.
    assert_eq!(dice_args["seed"], "0");
}
