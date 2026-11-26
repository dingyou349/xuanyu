use horosa_western::astro_direction_swiss_original::calculate;
use serde_json::Value;

fn by_id<'a>(rows: &'a [Value], id: &str) -> &'a Value {
    rows.iter().find(|row| row["id"] == id).unwrap_or_else(|| panic!("missing {id}"))
}

#[test]
fn draconic_house_modes_match_v3132_reference_and_fallback() {
    let oracle: Value = serde_json::from_str(include_str!("../test-data/draconic-houses-v3132.json")).unwrap();
    for case in oracle["cases"].as_array().unwrap() {
        let params = &case["params"];
        let expected = &case["expected"];
        let label = format!("{} hsys={} mode={}", params["date"], params["hsys"], params["draconicHouses"]);
        let actual = calculate("draconic", params).unwrap_or_else(|err| panic!("{label}: {err}"));
        assert_eq!(actual["chart"]["params"]["draconicHouses"], expected["draconicHouses"], "{label}");
        assert!((actual["nodeLon"].as_f64().unwrap() - expected["nodeLon"].as_f64().unwrap()).abs() < 0.0001, "{label} node");
        let body = &actual["chart"]["chart"];
        let houses = body["houses"].as_array().unwrap();
        let expected_order: Vec<_> = expected["houses"].as_array().unwrap().iter().map(|house| house["id"].as_str().unwrap()).collect();
        let actual_order: Vec<_> = houses.iter().map(|house| house["id"].as_str().unwrap()).collect();
        assert_eq!(actual_order, expected_order, "{label} house ordering");
        for expected_house in expected["houses"].as_array().unwrap() {
            let id = expected_house["id"].as_str().unwrap();
            let house = by_id(houses, id);
            for key in ["lon", "size"] {
                let actual = house[key].as_f64().unwrap();
                let expected = expected_house[key].as_f64().unwrap();
                assert!((actual - expected).abs() < 0.0001, "{label} {id}.{key}: {actual} != {expected}");
            }
            assert_eq!(house.get("hsysDerived"), expected_house.get("hsysDerived"), "{label} {id} hsysDerived");
            assert_eq!(house["hsys"], expected_house["hsys"], "{label} {id}.hsys");
            for key in ["ruler", "exalt", "planets"] {
                assert_eq!(house[key], expected_house[key], "{label} {id}.{key}");
            }
        }
        let objects = body["objects"].as_array().unwrap();
        for id in ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "North Node", "Asc", "MC"] {
            let expected_object = by_id(expected["objects"].as_array().unwrap(), id);
            let object = by_id(objects, id);
            let actual = object["lon"].as_f64().unwrap();
            let expected = expected_object["lon"].as_f64().unwrap();
            assert!((actual - expected).abs() < 0.0001, "{label} {id}.lon: {actual} != {expected}");
            assert_eq!(object["house"], expected_object["house"], "{label} {id}.house");
        }
        if params["draconicHouses"] == "whole" {
            for invalid in [Value::Null, Value::String("invalid".into())] {
                let mut fallback = params.clone();
                if invalid.is_null() { fallback.as_object_mut().unwrap().remove("draconicHouses"); }
                else { fallback["draconicHouses"] = invalid; }
                let fallback = calculate("draconic", &fallback).unwrap();
                assert_eq!(fallback["chart"]["params"]["draconicHouses"], "whole", "{label} fallback");
                let fallback_houses = fallback["chart"]["chart"]["houses"].as_array().unwrap();
                for house in houses {
                    assert_eq!(by_id(fallback_houses, house["id"].as_str().unwrap())["lon"], house["lon"], "{label} fallback");
                }
            }
        }
    }
}
