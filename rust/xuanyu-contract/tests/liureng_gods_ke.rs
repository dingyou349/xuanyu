use xuanyu_contract::{calculate_legacy, find_module, kinds::a_java_native::liureng_gods, validate, Validated};
use flate2::read::GzDecoder;
use serde_json::{json, Value};
use std::io::Read;

fn request(options: Value) -> Validated {
    Validated {
        module: find_module("liureng-gods").unwrap(),
        params: json!({"date":"1990-05-18","time":"12:30:00", "zone":"+08:00",
            "latitude":30.0,"longitude":120.0,"gender":"male"}),
        options: options.as_object().cloned().unwrap_or_default(),
    }
}

#[test]
fn source_with_yue_and_daylight_has_four_lessons() {
    let got =
        liureng_gods::legacy(&request(json!({"yue":"子","isDiurnal":true,"timeAlg":1}))).unwrap();
    let board = &got["liureng"]["keCuang"];
    assert!(
        board.is_object(),
        "the original endpoint computes keCuang when both inputs exist"
    );
    assert_eq!(
        board["downZi"],
        json!(["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"])
    );
    assert_eq!(board["upZi"].as_array().unwrap().len(), 12);
    assert_eq!(board["houseTianJiang"].as_array().unwrap().len(), 12);
    assert_eq!(board["ke"].as_array().unwrap().len(), 4);
}

#[test]
fn source_only_one_argument_leaves_the_board_absent() {
    for opts in [
        json!({"yue":"子","timeAlg":1}),
        json!({"isDiurnal":true,"timeAlg":1}),
    ] {
        let got = liureng_gods::legacy(&request(opts)).unwrap();
        assert!(got["liureng"]["keCuang"].is_null());
    }
}

#[test]
fn source_invalid_yue_is_only_used_when_daylight_is_present() {
    let without_daylight = liureng_gods::legacy(&request(json!({"yue":"invalid","timeAlg":1})))
        .expect("a lone yue is ignored by the reference");
    assert!(without_daylight["liureng"]["keCuang"].is_null());

    let empty = liureng_gods::legacy(&request(json!({"yue":"","isDiurnal":true,"timeAlg":1})))
        .expect("an empty yue leaves the reference board absent");
    assert!(empty["liureng"]["keCuang"].is_null());

    assert!(liureng_gods::legacy(&request(json!({
        "yue":"invalid", "isDiurnal":true,"timeAlg":1
    })))
    .is_err(), "an unrecognized yue cannot produce a fabricated board");
}

#[test]
fn complete_board_matches_recorded_java_months_hours_and_day_stems() {
    let mut text = String::new();
    GzDecoder::new(&include_bytes!("../test-data/backend-liureng-gods-original.json.gz")[..])
        .read_to_string(&mut text)
        .unwrap();
    let fixture: Value = serde_json::from_str(&text).unwrap();
    let cases = fixture["cases"].as_array().unwrap();
    assert_eq!(cases.len(), 81, "retain the complete recorded fixture");

    let mut compared = 0;
    let mut rejected = 0;
    for case in cases {
        let input = &case["request"];
        let id = case["id"].as_str().unwrap();
        // This test targets the typed contract; missing base fields and Java
        // coercions for numeric/string booleans belong to the flat API tests.
        if ["date", "time", "zone", "lat", "lon"]
            .iter()
            .any(|key| input.get(*key).is_none())
            || input.get("yue").is_some_and(|v| !v.is_null() && !v.is_string())
            || input.get("isDiurnal").is_some_and(|v| !v.is_null() && !v.is_boolean())
        {
            continue;
        }
        let mut params = json!({
            "date": input["date"], "time": input["time"], "zone": input["zone"],
            "latitude": 30.0, "longitude": 120.0,
            "gender": if input["gender"] == json!(0) { "female" } else { "male" },
        });
        // `legacy` consumes the normalized options map, as it does after
        // validation in the contract service and native bridge.
        let mut options = serde_json::Map::new();
        for key in ["timeAlg", "yue", "isDiurnal"] {
            if let Some(value) = input.get(key).filter(|value| !value.is_null()) {
                options.insert(key.to_owned(), value.clone());
            }
        }
        for key in ["after23NewDay", "lateZiHourUseNextDay"] {
            if let Some(value) = input.get(key).and_then(Value::as_i64) {
                options.insert(key.to_owned(), json!(value == 1));
            }
        }
        // No effective options are carried in `params` here; engine_params
        // fills them from the normalized map just as the public API does.
        params.as_object_mut().unwrap().remove("options");
        let valid = Validated { module: find_module("liureng-gods").unwrap(), params, options };
        let expected: Value = serde_json::from_str(case["responseJson"].as_str().unwrap()).unwrap();
        assert_eq!(expected["ResultCode"], case["code"], "{id}: recorded status");
        let actual = liureng_gods::legacy(&valid);
        if case["code"] != 0 {
            assert!(actual.is_err(), "{id}: invalid month general must fail");
            rejected += 1;
        } else {
            let actual = actual.unwrap_or_else(|error| panic!("{id}: {error:?}"));
            assert_eq!(actual["liureng"]["keCuang"], expected["Result"]["liureng"]["keCuang"], "{id}: complete four-lessons board");
            assert_eq!(actual["liureng"]["nongli"], expected["Result"]["liureng"]["nongli"], "{id}: lunar record at the selected clock");
            compared += 1;
        }
    }
    assert_eq!((compared, rejected), (69, 2));
}

#[test]
fn validated_kind_preserves_optional_month_general_and_daylight() {
    let make_request = |options| json!({
        "kind": "liureng-gods", "name": "test",
        "params": {"date": "1990-05-18", "time": "12:30:00", "zone": "+08:00",
            "latitude": 30.0, "longitude": 120.0, "gender": "male", "options": options}
    });
    let empty = validate(&make_request(json!({}))).unwrap();
    assert!(!empty.options.contains_key("yue"));
    assert!(!empty.options.contains_key("isDiurnal"));
    assert!(calculate_legacy(&empty).unwrap()["liureng"]["keCuang"].is_null());

    for options in [json!({"yue": "子"}), json!({"isDiurnal": false})] {
        let input = validate(&make_request(options)).unwrap();
        assert!(calculate_legacy(&input).unwrap()["liureng"]["keCuang"].is_null());
    }
    for daylight in [true, false] {
        let input = validate(&make_request(json!({"yue":"子", "isDiurnal":daylight}))).unwrap();
        assert_eq!(input.options["yue"], "子");
        assert_eq!(input.options["isDiurnal"], daylight);
        assert!(calculate_legacy(&input).unwrap()["liureng"]["keCuang"].is_object());
    }
    assert!(validate(&make_request(json!({"yue": 1}))).is_err());
    assert!(validate(&make_request(json!({"isDiurnal": "false"}))).is_err());
}
