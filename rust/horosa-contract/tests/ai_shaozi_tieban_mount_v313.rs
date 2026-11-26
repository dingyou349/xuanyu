//! Complete synthetic AI-mount snapshots captured from the v3.13.2 reference.
use horosa_contract::{calculate_legacy_at, validate};
use serde_json::{json, Value};

#[path = "support/kin_calendar_current_source.rs"]
mod kin_calendar_current_source;

fn fixture() -> Value {
    serde_json::from_str(include_str!("../../../web/tests/fixtures/ai-shaozi-tieban-mount-v313-oracle.json")).unwrap()
}

fn calculate(case: &Value) -> Result<Value, horosa_contract::ContractError> {
    let kind = case["kind"].as_str().unwrap();
    let source = &case["params"];
    let mut options = case["options"].as_object().unwrap().clone();
    for key in ["after23NewDay", "lateZiHourUseNextDay"] {
        if let Some(value) = options.get_mut(key) { *value = json!(value.as_i64().unwrap() == 1); }
    }
    options.insert(format!("{kind}Sex"), source["gender"].clone());
    let request = json!({"kind":kind, "name":"AI 对照", "params":{
        "date":source["date"], "time":source["time"], "zone":source["zone"],
        "latitude":source["latitude"], "longitude":source["longitude"], "gender":source["gender"], "options":options}});
    let v = validate(&request)?;
    calculate_legacy_at(&v, (2026, 11, 10))
}


fn current_reference_case(case: &Value) -> Value {
    let fixture=fixture();
    let index=fixture["cases"].as_array().unwrap().iter().position(|entry| entry==case).unwrap();
    let evidence: Value=serde_json::from_str(include_str!("../test-data/shusuan-domain-term-overlays.json")).unwrap();
    let entry=&evidence["aiMountCases"][index];
    assert_eq!(entry["kind"],case["kind"]);
    assert_eq!(entry["options"],case["options"]);
    for key in ["date","time","zone","gender"] { assert_eq!(entry["params"][key],case["params"][key]); }
    for key in ["latitude","longitude"] { assert_eq!(entry["params"][key].as_f64(),case["params"][key].as_f64()); }
    let mut expected=case.clone();
    for patch in entry["overlays"].as_array().unwrap() {
        let before=patch["before"].as_str().unwrap();
        let after=patch["after"].as_str().unwrap();
        assert_ne!(before,after);
        assert_eq!(before.chars().count(),after.chars().count());
        assert!(before.chars().zip(after.chars()).all(|(a,b)|a==b||(a=='干'&&b=='乾')));
        let pointer=patch["path"].as_str().unwrap().strip_prefix("/result").unwrap();
        let value=if pointer=="/snapshot" { &mut expected["snapshot"] } else { expected["pan"].pointer_mut(pointer).unwrap() };
        assert_eq!(value.as_str(),Some(before));
        *value=json!(after);
    }
    let kind = expected["kind"].as_str().unwrap().to_owned();
    expected["pan"]["snapshot"] = expected["snapshot"].clone();
    kin_calendar_current_source::apply(&kind, &mut expected["pan"]);
    expected["snapshot"] = expected["pan"]["snapshot"].take();
    expected
}

fn assert_case(case: &Value) {
    let original=case;
    let current=current_reference_case(original);
    let case=&current;
    let kind = case["kind"].as_str().unwrap();
    let actual = calculate(original).unwrap_or_else(|e| panic!("{kind} {} failed: {e:?}", case["options"]));
    for key in ["technique", "dateStr", "timeStr", "gender", "dayBoundary", "pillars"] {
        assert_eq!(actual[key], case["pan"][key], "{kind} {} metadata {key}", case["options"]);
    }
    let reference = case["pan"]["sections"].as_array().unwrap();
    let local = actual["sections"].as_array().unwrap();
    assert_eq!(local.len(), reference.len(), "{kind} {} section count", case["options"]);
    for (got, expected) in local.iter().zip(reference) {
        assert_eq!(got, expected, "{kind} {} section {}", case["options"], expected["title"]);
    }
    if kind == "tieban" {
        for key in ["method", "raw", "dayun", "dbInfo"] {
            assert_eq!(actual["tieban"][key], case["pan"]["tieban"][key], "{kind} {} result {key}", case["options"]);
        }
    }
    assert_eq!(actual["snapshot"], case["snapshot"], "{kind} {} complete snapshot", case["options"]);
}

#[test]
fn shaozi_matches_full_reference_for_sex_boundary_and_key_options() {
    for case in fixture()["cases"].as_array().unwrap().iter().filter(|case| case["kind"] == "shaozi") { assert_case(case); }
}

#[test]
fn tieban_kunji_matches_full_reference_for_sex_boundary_and_dayun_options() {
    for case in fixture()["cases"].as_array().unwrap().iter().filter(|case| case["kind"] == "tieban" && case["options"]["method"] != "suanpan") { assert_case(case); }
}

#[test]
fn tieban_suanpan_matches_full_reference_for_both_sexes() {
    for case in fixture()["cases"].as_array().unwrap().iter().filter(|case| case["kind"] == "tieban" && case["options"]["method"] == "suanpan") { assert_case(case); }
}

