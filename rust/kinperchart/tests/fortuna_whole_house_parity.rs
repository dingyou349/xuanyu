//! Captured from the installed 3.13 given-year result at 2027-01-01 11:37:37.
//! Jupiter and the Moon lie in the last five degrees of their signs; they
//! must remain in their actual whole-sign houses, including in house sieges.
use kinperchart::PerChart;
use serde_json::{json, Value};

fn chart() -> PerChart {
    PerChart::new(&json!({
        "date": "2027-01-01", "time": "11:37:37", "zone": "+08:00",
        "lat": 30.0, "lon": 120.0, "hsys": 24, "zodiacal": 0,
        "strongRecption": true
    })).expect("build real Fortuna whole-sign chart")
}

fn house<'a>(chart: &'a Value, id: &str) -> &'a Value {
    chart["houses"].as_array().expect("houses").iter()
        .find(|house| house["id"] == id).expect("house exists")
}

#[test]
fn fortuna_houses_use_whole_sign_boundaries() {
    let chart = chart().chart_obj().expect("serialize chart");
    assert_eq!(house(&chart, "House1")["lon"], 270.0);
    for house in chart["houses"].as_array().unwrap() {
        assert_eq!(house["hsys"], "Whole Sign", "{}", house["id"]);
    }
    for (id, expected) in [
        ("House8", json!(["Jupiter"])),
        ("House9", json!(["Mars"])),
        ("House10", json!(["Moon"])),
        ("House11", json!(["Venus"])),
    ] {
        assert_eq!(house(&chart, id)["planets"], expected, "{id}");
    }
}

#[test]
fn fortuna_siege_uses_the_same_whole_sign_placements() {
    let houses = chart().surround().expect("surround")["houses"].clone();
    assert!(houses.get("House10").is_none(), "{houses}");
    assert_eq!(houses["House12"][0]["id"], "Venus");
    assert_eq!(houses["House12"][1]["id"], "Mercury");
}
