use xuanyu_ephe::EphemerisSession;
use serde_json::{json, Value};
use std::sync::OnceLock;

fn reference() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| {
        serde_json::from_str(include_str!("../test-data/babylon-tables-v314.json")).unwrap()
    })
}
fn compare(path: &str, expected: &Value, actual: &Value) {
    match expected {
        Value::Number(n) => {
            let a = actual
                .as_f64()
                .unwrap_or_else(|| panic!("{path} missing number: {actual}"));
            assert!(
                (a - n.as_f64().unwrap()).abs() < 1e-7,
                "{path}: {a} versus {n}"
            );
        }
        Value::Array(rows) => {
            let values = actual
                .as_array()
                .unwrap_or_else(|| panic!("{path} missing array"));
            assert_eq!(rows.len(), values.len(), "{path} row count");
            for (index, (e, a)) in rows.iter().zip(values).enumerate() {
                compare(&format!("{path}/{index}"), e, a);
            }
        }
        Value::Object(fields) => {
            let values = actual
                .as_object()
                .unwrap_or_else(|| panic!("{path} missing object: {actual}"));
            assert_eq!(
                fields.keys().collect::<std::collections::BTreeSet<_>>(),
                values.keys().collect::<std::collections::BTreeSet<_>>(),
                "{path} fields"
            );
            for (key, value) in fields {
                compare(&format!("{path}/{key}"), value, &actual[key]);
            }
        }
        _ => assert_eq!(expected, actual, "{path}"),
    }
}

#[test]
fn babylon_all_four_sky_tables_match_v314_reference() {
    for case in reference()["cases"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let actual =
            crate::astro_direction_swiss_original::calculate("babylontables", &case["params"])
                .expect(name);
        compare(name, &case["result"], &actual);
    }
}

#[test]
fn babylon_path_boundaries_beru_ties_and_precession_match_reference() {
    use crate::astro_babylon_tables_v314 as kernel;
    for case in reference()["paths"].as_array().unwrap() {
        let (path, margin) = kernel::path_of(case["decl"].as_f64().unwrap());
        compare(
            "path",
            &json!([case["path"], case["margin"]]),
            &json!([path, margin]),
        );
    }
    for case in reference()["beru"].as_array().unwrap() {
        compare(
            "beru",
            &case["result"],
            &kernel::beru(case["degree"].as_f64().unwrap()),
        );
    }
    for case in reference()["precession"].as_array().unwrap() {
        let (ra, decl) = kernel::precess(
            case["ra"].as_f64().unwrap(),
            case["decl"].as_f64().unwrap(),
            case["jd"].as_f64().unwrap(),
        );
        compare("precession", &case["result"], &json!([ra, decl]));
    }
}

#[test]
fn babylon_four_heliacal_events_preserve_reference_flags_and_old_precision() {
    let ep = EphemerisSession::new(None).unwrap();
    let triple = |value: &Value| {
        [
            value[0].as_f64().unwrap(),
            value[1].as_f64().unwrap(),
            value[2].as_f64().unwrap(),
        ]
    };
    for case in reference()["heliacal"].as_array().unwrap() {
        let jd = case["jd"].as_f64().unwrap();
        let geo = triple(&case["geo"]);
        let atmo = [
            case["atmo"][0].as_f64().unwrap(),
            case["atmo"][1].as_f64().unwrap(),
            case["atmo"][2].as_f64().unwrap(),
            case["atmo"][3].as_f64().unwrap(),
        ];
        let observer = [26., 1., 0., 0., 0., 0.];
        let planet = case["planet"].as_str().unwrap();
        let event = case["event"].as_i64().unwrap() as i32;
        let flags = case["flags"].as_i64().unwrap() as i32;
        let actual = ep
            .heliacal_event(jd, geo, atmo, observer, planet, event, flags)
            .unwrap();
        compare(
            &format!("{planet}/{event}/{flags}"),
            &case["result"],
            &json!(actual),
        );
        if flags == 258 {
            compare(
                "legacy",
                &case["result"],
                &json!(ep
                    .heliacal_visibility(jd, geo, atmo, observer, planet, event)
                    .unwrap()),
            );
        }
    }
    assert!(ep
        .heliacal_event(
            2440000.,
            [0., 0., 0.],
            [1013., 15., 40., 0.],
            [26., 1., 0., 0., 0., 0.],
            "Mars",
            4,
            2
        )
        .is_err());
}

#[test]
fn babylon_coordinates_and_nested_fields_preserve_birth_and_invalid_input_is_rejected() {
    let case = &reference()["cases"][2];
    let mut params = case["params"].clone();
    let fields = params.as_object_mut().unwrap();
    let lat = fields.remove("lat").unwrap();
    let lon = fields.remove("lon").unwrap();
    fields.insert("latitude".into(), lat);
    fields.insert("longitude".into(), lon);
    let actual = crate::astro_direction_swiss_original::calculate(
        "babylontables",
        &json!({"options":params}),
    )
    .unwrap();
    compare("aliases", &case["result"], &actual);
    for invalid in [
        json!({}),
        json!({"date":"invalid"}),
        json!({"date":"2000/02/31"}),
        json!({"date":"2000/01/01","lat":91}),
    ] {
        assert!(
            crate::astro_babylon_tables_v314::calculate(&invalid).is_err(),
            "{invalid}"
        );
    }
}
