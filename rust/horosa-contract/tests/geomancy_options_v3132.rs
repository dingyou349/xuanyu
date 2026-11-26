use horosa_contract::{calculate_legacy, validate};
use serde_json::{json, Map, Value};

fn request(options: Map<String, Value>) -> Value {
    json!({"kind":"geomancy", "name":"audit", "params":{
        "date":"1990-01-01", "time":"12:00:00", "zone":"+08:00",
        "latitude":31.2333333333, "longitude":121.4666666667,
        "gender":"male", "hsys":0, "zodiacal":0, "options":options
    }})
}

fn projection(reading: &Value) -> Value {
    let figures: Vec<Value> = reading["figures16"].as_array().unwrap().iter()
        .map(|f| json!({"nameEn":f["nameEn"], "dots":f["dots"]})).collect();
    let houses: Vec<Value> = reading["houses"].as_array().unwrap().iter()
        .map(|h| json!({"house":h["house"], "nameEn":h["figure"]["nameEn"], "roles":h["roles"]})).collect();
    let technique = &reading["technique"];
    let parity = &technique["reconciler_parity"];
    let recon_parity = if parity.is_null() { Value::Null } else {
        json!({"figure":parity["figure"], "points":parity["points"], "parity":parity["parity"],
            "code":parity["code"], "tradition_note":parity["tradition_note"]})
    };
    let buyut = &reading["buyut"];
    let buyut = if buyut.is_null() { Value::Null } else {
        json!({"read_order":buyut["read_order"], "daira_order":buyut["daira_order"],
            "overview":buyut["overview"].as_array().unwrap().iter().map(|item| json!({
                "role":item["role"], "figure":{"int":item["figure"]["int"],
                "latin":item["figure"]["latin"], "bits":item["figure"]["bits"],
                "number":{"system":item["figure"]["number"]["system"],
                    "value":item["figure"]["number"]["value"]},
                "display_name":item["figure"]["display_name"],
                "names_system":item["figure"]["names_system"]}
            })).collect::<Vec<Value>>()})
    };
    json!({
        "buyut":buyut, "planetPlacement":reading["planetPlacement"],
        "profileId":reading["profileId"], "seed":reading["seed"], "question":reading["question"],
        "questionType":reading["questionType"], "primaryHouse":reading["primaryHouse"],
        "zodiacSystem":reading["zodiacSystem"], "readingScope":reading["readingScope"],
        "haltedOnFirstMother":reading["haltedOnFirstMother"], "settings":reading["settings"],
        "figures16":figures, "houses":houses, "judge":reading["judge"]["nameEn"],
        "reconciler":reading["reconciler"]["nameEn"], "ascendantSign":reading["ascendantSign"],
        "ascendantFigure":reading["ascendantFigure"]["nameEn"],
        "astroErection": {"asc_source":reading["astroErection"]["asc_source"],
            "figure":reading["astroErection"]["figure"], "sign":reading["astroErection"]["sign"],
            "house_system":reading["astroErection"]["house_system"],
            "degenerate_to_whole_sign":reading["astroErection"]["degenerate_to_whole_sign"],
            "signs":reading["astroErection"]["signs"].as_array().unwrap().iter().map(|x|
                json!({"house":x["house"], "sign":x["sign"]})).collect::<Vec<Value>>()},
        "technique": {"perfection":technique["perfection"], "aspect":technique["aspect"],
            "prohibition":technique["prohibition"], "points_parity":technique["points_parity"],
            "court_verdict":technique["court_verdict"], "reconciler_parity":recon_parity}
    })
}

#[test]
fn explicit_options_and_followed_presets_match_v3132_oracle() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/geomancy-options-v3132.json")).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 37);
    for case in cases {
        let id = case["id"].as_str().unwrap();
        let mut options = json!({"seed":19900101, "question":"audit"}).as_object().unwrap().clone();
        options.extend(case["options"].as_object().unwrap().clone());
        let validated = validate(&request(options)).unwrap_or_else(|error| panic!("{id}: request rejected: {error:?}"));
        let result = calculate_legacy(&validated).unwrap_or_else(|error| panic!("{id}: compute failed: {error:?}"));
        let actual = projection(&result["reading"]);
        for (key, expected) in case["expected"].as_object().unwrap() {
            assert_eq!(&actual[key], expected, "{id}: {key}");
        }
    }
}

#[test]
fn unsupported_or_invalid_overrides_fail_closed() {
    for options in [
        json!({"questionType":"unknown"}), json!({"quesitedHouse":0}), json!({"quesitedHouse":13}),
        json!({"direction":"sideways"}), json!({"reconciler":"false"}),
        json!({"castNumbers":"1 2 3"}), json!({"ascSource":"unknown_chart"}),
        json!({"houseProjection":"unknown_projection"}), json!({"tradition":"unknown_tradition"}),
        json!({"castNumbers":"1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 0"}),
        json!({"castNumbers":"1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 typo"}),
    ] {
        assert!(validate(&request(options.as_object().unwrap().clone())).is_err(), "accepted {options}");
    }
}

#[test]
fn options_are_forwarded_without_overwriting_explicit_values() {
    let input = json!({"seed":19, "questionType":"health", "direction":"RTL", "reconciler":false});
    let validated = validate(&request(input.as_object().unwrap().clone())).unwrap();
    let args = horosa_contract::map_arguments(&validated);
    assert_eq!(args["questionType"], "health");
    assert_eq!(args["direction"], "RTL");
    assert_eq!(args["reconciler"], false);
    assert_eq!(args["castMethod"], "manual");
}
