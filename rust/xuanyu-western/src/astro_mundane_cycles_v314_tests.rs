use serde_json::{json, Value};
use std::sync::OnceLock;

fn reference() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| {
        serde_json::from_str(include_str!("../test-data/mundane-cycles-v314.json")).unwrap()
    })
}
fn compare(path: &str, expected: &Value, actual: &Value) {
    match expected {
        Value::Number(n) => {
            let a = actual
                .as_f64()
                .unwrap_or_else(|| panic!("{path}: expected number, found {actual}"));
            assert!(
                (a - n.as_f64().unwrap()).abs() < 1e-7,
                "{path}: {a} versus {n}"
            );
        }
        Value::Array(rows) => {
            let values = actual
                .as_array()
                .unwrap_or_else(|| panic!("{path}: missing rows"));
            assert_eq!(rows.len(), values.len(), "{path}: row count");
            for (index, (e, a)) in rows.iter().zip(values).enumerate() {
                compare(&format!("{path}/{index}"), e, a);
            }
        }
        Value::Object(fields) => {
            let values = actual
                .as_object()
                .unwrap_or_else(|| panic!("{path}: missing object {actual}"));
            assert_eq!(
                fields.keys().collect::<std::collections::BTreeSet<_>>(),
                values.keys().collect::<std::collections::BTreeSet<_>>(),
                "{path}: fields"
            );
            for (key, value) in fields {
                compare(&format!("{path}/{key}"), value, &actual[key]);
            }
        }
        _ => assert_eq!(expected, actual, "{path}"),
    }
}
fn table_cases(tables: &[&str]) {
    for case in reference()["cases"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|c| tables.contains(&c["result"]["table"].as_str().unwrap()))
    {
        let name = case["name"].as_str().unwrap();
        let actual =
            crate::astro_direction_swiss_original::calculate("mundanecycles", &case["params"])
                .expect(name);
        compare(name, &case["result"], &actual);
    }
}

#[test]
fn mundane_v314_all_arithmetic_rows_preserve_python_floor_and_negative_years() {
    for case in reference()["arithmetic"].as_array().unwrap() {
        for kind in ["thousands", "world", "dawrA", "dawrB", "hijra", "change"] {
            compare(
                &format!("{kind}/{}", case["year"]),
                &case[kind],
                &super::arithmetic(kind, case["year"].as_i64().unwrap()),
            );
        }
    }
    table_cases(&["thousands", "worldYears", "dawr", "era"]);
}
#[test]
fn mundane_v314_range_swaps_caps_and_integer_options_match_reference() {
    for case in reference()["ranges"].as_array().unwrap() {
        let (start, end) = super::year_range(&case["params"], case["targetYear"].as_i64().unwrap());
        compare("range", &case["result"], &json!([start, end]));
    }
}
#[test]
fn mundane_v314_conjunctions_means_flood_turns_and_firdaria_match_reference() {
    table_cases(&["conjunctions", "meanConjunctions", "turns", "firdaria"]);
}
#[test]
fn mundane_v314_all_profection_rates_anchors_and_classic_branches_match_reference() {
    table_cases(&["profections"]);
}
#[test]
fn mundane_v314_parts_and_four_annual_revolutions_match_reference() {
    table_cases(&["parts", "revolution"]);
}
#[test]
fn mundane_v314_weather_and_metonic_families_match_complete_reference_events() {
    table_cases(&["weather", "lunations"]);
}
#[test]
fn mundane_v314_weather_conditions_term_boundaries_and_phase_roots_match_reference() {
    let ep = xuanyu_ephe::EphemerisSession::new(None).unwrap();
    for case in reference()["phases"].as_array().unwrap() {
        let actual = super::events::phase_time(
            &ep,
            case["phase"].as_f64().unwrap(),
            case["jd"].as_f64().unwrap(),
        )
        .unwrap();
        compare("phase root", &case["result"], &json!(actual));
    }
    for case in reference()["terms"].as_array().unwrap() {
        assert_eq!(
            super::weather::term(case["lon"].as_f64().unwrap()),
            case["lord"].as_str().unwrap(),
            "{case}"
        );
    }
    for case in reference()["weatherConditions"].as_array().unwrap() {
        let actual = super::weather::conditions(
            &ep,
            case["planet"].as_str().unwrap(),
            case["jd"].as_f64().unwrap(),
            case["lat"].as_f64().unwrap(),
            case["lon"].as_f64().unwrap(),
            case["armc"].as_f64().unwrap(),
            case["classic"].as_bool().unwrap(),
        )
        .unwrap();
        compare("weather conditions", &case["result"], &actual);
    }
}
#[test]
fn mundane_v314_all_four_direction_keys_reuse_complete_native_arcs() {
    table_cases(&["directions"]);
}
#[test]
fn mundane_v314_nested_options_coordinates_and_chartless_semantics_are_preserved() {
    let case = reference()["cases"]
        .as_array()
        .unwrap()
        .iter()
        .find(|c| c["name"] == "parts-improved")
        .unwrap();
    let mut params = case["params"].clone();
    let fields = params.as_object_mut().unwrap();
    let lat = fields.remove("lat").unwrap();
    let lon = fields.remove("lon").unwrap();
    fields.insert("latitude".into(), lat);
    fields.insert("longitude".into(), lon);
    let actual = crate::astro_direction_swiss_original::calculate(
        "mundanecycles",
        &json!({"options":params}),
    )
    .unwrap();
    compare("nested", &case["result"], &actual);
    for invalid in [
        json!({"date":"invalid"}),
        json!({"date":"1582/10/10"}),
        json!({"date":"2000/01/01","lat":91}),
        json!({"table":"thousands","startYear":1e308}),
    ] {
        assert!(
            crate::astro_direction_swiss_original::calculate("mundanecycles", &invalid).is_err(),
            "{invalid}"
        );
    }
}

#[test]
fn mundane_v314_shared_frames_match_independent_calendar_and_axis_witnesses() {
    for case in reference()["frames"].as_array().unwrap() {
        let mut params = case["params"].clone();
        params["zodiacal"] = json!(0);
        let natal = crate::astro_engine::compute_western_chart(&params).unwrap();
        let ep = xuanyu_ephe::EphemerisSession::new(None).unwrap();
        let frame = super::super::frame(&params, &ep, &natal).unwrap();
        let mut points = serde_json::Map::new();
        for point in &frame.points {
            points.insert(
                point.id.to_string(),
                json!({"lon":point.lon,"lat":point.lat,"speed":point.speed}),
            );
        }
        let actual = json!({"jd":frame.jd,"targetJd":frame.target_jd,"phi":frame.phi,
            "geolon":xuanyu_ephe::chart_parameters::coordinate(params.get("lon"),0.,180.).unwrap(),
            "armc":frame.armc,"epsTrue":frame.eps_true,"epsMean":frame.eps_mean,"points":points});
        compare(case["name"].as_str().unwrap(), &case["result"], &actual);
    }
}

#[test]
fn mundane_v314_invalid_target_types_and_unbounded_target_years_fail_before_enumeration() {
    for params in [
        json!({"table":"turns","targetDate":17}),
        json!({"table":"turns","targetDate":"1000001/01/01"}),
    ] {
        assert!(
            crate::astro_direction_swiss_original::calculate("mundanecycles", &params).is_err(),
            "{params}"
        );
    }
}
