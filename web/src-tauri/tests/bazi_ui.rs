use xuanyu_bazi::{bazi_lunar, bazi_ui};
use serde_json::Value;

fn oracle()->Value {
    use sha2::{Digest,Sha256};
    let old=include_bytes!("../test-data/bazi-ui-oracle.json");
    let bytes=include_bytes!("../test-data/bazi-ui-current-source-oracle.json");
    assert_eq!(Sha256::digest(old).iter().map(|b|format!("{b:02x}")).collect::<String>(),"8f29141b6021ed5ae39d60253262c0a7a526e83b5f86345298877a72279768fe");
    assert_eq!(Sha256::digest(bytes).iter().map(|b|format!("{b:02x}")).collect::<String>(),"385894723e6da4ec8408fc1f176f808b15808f66647b18646cac82d132513240");
    let old:Value=serde_json::from_slice(old).unwrap();let current:Value=serde_json::from_slice(bytes).unwrap();
    for (group,count) in [("cases",393),("metadataCases",396),("helperCases",48)] {
        let a=old[group].as_array().unwrap();let b=current[group].as_array().unwrap();assert_eq!(a.len(),count);assert_eq!(b.len(),count);
        for (a,b) in a.iter().zip(b) {for key in ["id","params","opts","currentYear","method"] {assert_eq!(a.get(key),b.get(key),"current source input changed: {group} {key}");}}
    }
    current
}

fn unpack(nodes: &[Value], index: usize) -> Value {
    let node = &nodes[index];
    if let Some(atom) = node.get("atom") {
        return atom.clone();
    }
    if let Some(array) = node.get("array").and_then(Value::as_array) {
        return Value::Array(
            array
                .iter()
                .map(|index| unpack(nodes, index.as_u64().unwrap() as usize))
                .collect(),
        );
    }
    Value::Object(
        node["object"]
            .as_array()
            .unwrap()
            .iter()
            .map(|row| {
                (
                    row[0].as_str().unwrap().to_owned(),
                    unpack(nodes, row[1].as_u64().unwrap() as usize),
                )
            })
            .collect(),
    )
}
fn compare(actual: &Value, expected: &Value, path: &str) {
    match (actual, expected) {
        (Value::Object(got), Value::Object(want)) => {
            assert_eq!(got.len(), want.len(), "{path} field count: actual={:?} expected={:?}",got.keys().collect::<Vec<_>>(),want.keys().collect::<Vec<_>>());
            for (key, value) in want {
                compare(
                    got.get(key)
                        .unwrap_or_else(|| panic!("{path}/{key} missing")),
                    value,
                    &format!("{path}/{key}"),
                );
            }
        }
        (Value::Array(got), Value::Array(want)) => {
            assert_eq!(got.len(), want.len(), "{path} array length");
            for (i, (got, want)) in got.iter().zip(want).enumerate() {
                compare(got, want, &format!("{path}/{i}"));
            }
        }
        (Value::Number(got), Value::Number(want)) => {
            let (got, want) = (got.as_f64().unwrap(), want.as_f64().unwrap());
            assert!((got - want).abs() < 1e-8, "{path}: {got} != {want}");
        }
        _ => assert_eq!(actual, expected, "{path}"),
    }
}
// Native desktop consumers also receive these documented shared-Bazi fields.
// They were present before this current-source recording; project only this
// explicit extension set, then compare every reference field and key exactly.
fn project_native_extensions(actual: &mut Value, expected: &Value, params: &Value) {
    if let Some(bazi) = actual.get_mut("bazi") {
        for key in ["timeOffset","timeOffsetJDN","nongliMonth","timezi","ad",
                    "adjustJieqi","season","directTimeJdn","directAge"] {
            assert!(expected["bazi"].get(key).is_none(),"extension became a reference field: {key}");
            assert!(bazi.as_object_mut().unwrap().remove(key).is_some(),"native extension missing: {key}");
        }
        for item in bazi["direction"].as_array_mut().unwrap() {
            assert!(item.as_object_mut().unwrap().remove("gong12God").is_some());
        }
        project_native_extensions(&mut bazi["fourColumns"], &expected["bazi"]["fourColumns"],params);
    } else {
        assert!(expected.get("tianyiSchool").is_none());
        assert_eq!(actual.as_object_mut().unwrap().remove("tianyiSchool"),
            Some(Value::String(if params["tianyiSchool"]=="ziping" {"ziping"} else {"xieji"}.into())));
    }
}
#[test]
fn original_full_bazi_ui_result_matches_every_source_field() {
    let oracle = oracle();
    let nodes = oracle["nodes"].as_array().unwrap();
    let mut count = 0;
    let mut failures=Vec::new();
    for case in oracle["cases"].as_array().unwrap() {
        let outcome=std::panic::catch_unwind(|| {
        let actual = bazi_ui::compute_bazi_ui_at_year(
            &case["params"],
            case["currentYear"].as_i64().unwrap() as i32,
        );
        if let Some(expected) = case.get("error") {
            assert_eq!(
                actual.unwrap_err(),
                expected.as_str().unwrap(),
                "{}",
                case["id"]
            );
        } else {
            let expected = unpack(nodes, case["expectedRef"].as_u64().unwrap() as usize);
            let mut actual=actual.unwrap_or_else(|error|panic!("{}: {error}",case["id"]));
            project_native_extensions(&mut actual,&expected,&case["params"]);
            compare(&actual,&expected,case["id"].as_str().unwrap());
        }
        });
        if outcome.is_err() {failures.push(case["id"].as_str().unwrap());}
        count += 1;
        if count%50==0 {eprintln!("Bazi UI current source: {count}/393");}
    }
    assert_eq!(count, 393);
    assert!(failures.is_empty(),"current-source Bazi UI mismatches: {failures:?}");
}

#[test]
fn original_bazi_ui_metadata_phases_palaces_relations_and_ordered_gods() {
    let oracle = oracle();
    let nodes = oracle["nodes"].as_array().unwrap();
    for case in oracle["metadataCases"].as_array().unwrap() {
        let mut params = case["params"].clone();
        params
            .as_object_mut()
            .unwrap()
            .extend(case["opts"].as_object().unwrap().clone());
        let calendar = bazi_lunar::compute_ui_calendar(&params).unwrap();
        let mut actual = bazi_ui::compute_ui_four_columns(&calendar, &params).unwrap();
        let expected = unpack(nodes, case["expectedRef"].as_u64().unwrap() as usize);
        project_native_extensions(&mut actual,&expected,&params);
        compare(&actual, &expected, case["id"].as_str().unwrap());
    }
    assert_eq!(oracle["metadataCases"].as_array().unwrap().len(), 396);
}

#[test]
fn original_bazi_ui_flow_days_hours_months_and_twenty_eight_stars() {
    let oracle = oracle();
    let nodes = oracle["nodes"].as_array().unwrap();
    for case in oracle["helperCases"].as_array().unwrap() {
        let p = &case["params"];
        let n = |field: &str| p[field].as_i64().unwrap_or(0) as i32;
        let gan = p["dayGan"].as_str().unwrap_or("");
        let actual = match case["method"].as_str().unwrap() {
            "flowDays" => Ok(bazi_ui::build_flow_days(n("year"), n("month"), gan)),
            "flowHours" => Ok(bazi_ui::build_flow_hours(
                n("year"),
                n("month"),
                n("day"),
                gan,
            )),
            "flowMonths" => {
                let birth = if p["birthMonth"].is_null() {
                    None
                } else {
                    Some(
                        serde_json::json!({"year":n("year"),"month":n("birthMonth"),"day":n("birthDay")}),
                    )
                };
                bazi_ui::build_flow_months_by_year(n("year"), birth.as_ref(), gan)
            }
            "starCharger" => Ok(bazi_ui::build_star_charger_for_year(
                n("year"),
                n("birthMonth"),
                n("birthDay"),
            )),
            other => panic!("Unknown source helper {other}"),
        };
        if let Some(error) = case.get("error") {
            assert_eq!(actual.unwrap_err(), error.as_str().unwrap());
        } else {
            let expected = unpack(nodes, case["expectedRef"].as_u64().unwrap() as usize);
            compare(&actual.unwrap(), &expected, case["id"].as_str().unwrap());
        }
    }
    assert_eq!(oracle["helperCases"].as_array().unwrap().len(), 48);
}

#[test]
fn original_bazi_ui_invalid_request_shapes_keep_source_errors() {
    let oracle = oracle();
    let mut count = 0;
    for case in oracle["cases"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|case| case["id"].as_str().unwrap().starts_with("shape-"))
    {
        let actual = bazi_ui::compute_bazi_ui_at_year(&case["params"], 2026).unwrap_err();
        assert_eq!(actual, case["error"].as_str().unwrap(), "{}", case["id"]);
        count += 1;
    }
    assert_eq!(count, 7);
}
