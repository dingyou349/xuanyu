// The temporary path import permits testing this independent module before
// its library/service entry points are wired by the integrating agent.
use xuanyu_bazi::{bazi_calendar, calendar_engine, java_lunar};
#[path = "../src/inverse_bazi.rs"]
mod inverse_bazi;

use chrono::Datelike;
use serde_json::{json, Value};

fn fixture() -> Value {
    serde_json::from_str(include_str!(
        "../test-data/backend-inverse-bazi-original.json"
    ))
    .unwrap()
}

#[test]
fn original_candidates_match_reference_responses() {
    for case in fixture()["cases"].as_array().unwrap() {
        let Some(expected) = case.get("expected") else {
            continue;
        };
        let name = case["id"].as_str().unwrap();
        let actual = inverse_bazi::inverse_bazi(&case["request"])
            .unwrap_or_else(|err| panic!("{name}: unexpected error: {err}"));
        assert_eq!(&actual, expected, "{name}");
    }
}

#[test]
fn invalid_pillars_report_original_error() {
    for case in fixture()["cases"].as_array().unwrap() {
        let Some(expected) = case.get("error") else {
            continue;
        };
        let name = case["id"].as_str().unwrap();
        let actual = inverse_bazi::inverse_bazi(&case["request"]).unwrap_err();
        assert_eq!(actual, expected["Result"].as_str().unwrap(), "{name}");
    }
}

#[test]
fn omitted_and_null_start_year_use_current_local_year() {
    let mut params = json!({"Year":"丙申", "Month":"丙申", "Date":"丙寅", "Time":"丙申"});
    let omitted = inverse_bazi::inverse_bazi(&params).unwrap();
    params["FromYear"] = json!(null);
    let null = inverse_bazi::inverse_bazi(&params).unwrap();
    params["FromYear"] = json!(chrono::Local::now().year());
    let explicit = inverse_bazi::inverse_bazi(&params).unwrap();
    assert_eq!(omitted, explicit);
    assert_eq!(null, explicit);
}
